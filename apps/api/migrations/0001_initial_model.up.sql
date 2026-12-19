-- WardBell prototype data model (TECHNICAL_FRAMEWORK_ES §5.1). Invented data only.
-- Classification per column: I = identifies a person, S = health-revealing, T = technical, C = config.
-- Every I/S value is stored encrypted with the case key (columns ending in _enc).

CREATE TABLE clinic (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name                     text NOT NULL,                       -- C
  unit_name                text NOT NULL,                       -- C
  contact_phone            text NOT NULL,                       -- C (clinic switchboard, not a person)
  access_ttl_minutes       integer NOT NULL DEFAULT 240          -- D-014: 4 h default, clinic may only shorten
                           CHECK (access_ttl_minutes BETWEEN 1 AND 240),
  bell_enabled             boolean NOT NULL DEFAULT false,       -- D-005
  whatsapp_enabled         boolean NOT NULL DEFAULT false,       -- D-013 / RT-13: off until the clinic DPO approves
  created_at               timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE catalog_status (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id   uuid NOT NULL REFERENCES clinic(id) ON DELETE CASCADE,
  code        text NOT NULL CHECK (code ~ '^[a-z0-9_]{2,40}$'),
  kind        text NOT NULL CHECK (kind IN ('info', 'action')),  -- action = needs "On my way" (F-07)
  label_es    text NOT NULL CHECK (char_length(label_es) BETWEEN 1 AND 120),
  label_en    text NOT NULL CHECK (char_length(label_en) BETWEEN 1 AND 120),
  sort_order  integer NOT NULL,
  active      boolean NOT NULL DEFAULT true,
  UNIQUE (clinic_id, code)
);

CREATE TABLE variable_option (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id   uuid NOT NULL REFERENCES clinic(id) ON DELETE CASCADE,
  variable    text NOT NULL CHECK (variable IN ('place', 'delay')),  -- D-008
  code        text NOT NULL CHECK (code ~ '^[a-z0-9_]{2,40}$'),
  label_es    text NOT NULL CHECK (char_length(label_es) BETWEEN 1 AND 80),
  label_en    text NOT NULL CHECK (char_length(label_en) BETWEEN 1 AND 80),
  sort_order  integer NOT NULL,
  active      boolean NOT NULL DEFAULT true,
  UNIQUE (clinic_id, variable, code)
);

CREATE TABLE staff_user (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id         uuid NOT NULL REFERENCES clinic(id) ON DELETE CASCADE,
  role              text NOT NULL CHECK (role IN ('admission', 'nurse', 'desk', 'clinic_admin')),
  display_name      text NOT NULL,                                -- I (staff, no health data)
  active            boolean NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE workstation (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id         uuid NOT NULL REFERENCES clinic(id) ON DELETE CASCADE,
  label             text NOT NULL,                                -- C
  last_session_at   timestamptz                                   -- T
);

CREATE TABLE patient_case (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id          uuid NOT NULL REFERENCES clinic(id) ON DELETE RESTRICT,
  public_code        text NOT NULL CHECK (public_code ~ '^[A-HJ-NP-Z2-9]{4}$'),  -- shown in the web; never a credential
  first_name_enc     bytea NOT NULL,                              -- I+S
  last_initial_enc   bytea NOT NULL,                              -- I+S
  state              text NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'discharged')),
  created_by         uuid NOT NULL REFERENCES staff_user(id),
  created_at         timestamptz NOT NULL DEFAULT now(),
  discharged_at      timestamptz,
  access_expires_at  timestamptz,
  CHECK ((state = 'open') = (discharged_at IS NULL)),
  CHECK ((discharged_at IS NULL) = (access_expires_at IS NULL))
);
-- Public codes only need to be unique among the clinic's live cases.
CREATE UNIQUE INDEX patient_case_public_code_uq ON patient_case (clinic_id, public_code);
CREATE INDEX patient_case_expiry_idx ON patient_case (access_expires_at) WHERE access_expires_at IS NOT NULL;

-- Data key of each case, wrapped by the clinic key. Destroying this row is the
-- cryptographic purge (RT-07): every *_enc column of the case becomes unreadable.
CREATE TABLE case_key (
  case_id      uuid PRIMARY KEY REFERENCES patient_case(id) ON DELETE CASCADE,
  key_version  integer NOT NULL,
  wrapped_key  bytea NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE patient_authorization (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id             uuid NOT NULL REFERENCES patient_case(id) ON DELETE CASCADE,
  granted_by_enc      bytea NOT NULL,                           -- I+S: who authorises (patient or legal rep.)
  text_version        text NOT NULL,                            -- version of the authorisation text shown
  granted_at          timestamptz NOT NULL DEFAULT now(),
  revoked_at          timestamptz,
  exported_at         timestamptz                               -- handed to the clinic before purge (F-10)
);
CREATE UNIQUE INDEX patient_authorization_one_active
  ON patient_authorization (case_id) WHERE revoked_at IS NULL;

CREATE TABLE contact (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id               uuid NOT NULL REFERENCES patient_case(id) ON DELETE CASCADE,
  role                  text NOT NULL CHECK (role IN ('primary', 'secondary')),   -- D-017
  phone_enc             bytea NOT NULL,                         -- I+S
  language              text NOT NULL DEFAULT 'es' CHECK (language IN ('es', 'en')),  -- D-012
  companion_consent_at  timestamptz,
  whatsapp_optin_at     timestamptz,
  created_at            timestamptz NOT NULL DEFAULT now(),
  removed_at            timestamptz
);
CREATE UNIQUE INDEX contact_one_primary ON contact (case_id) WHERE role = 'primary' AND removed_at IS NULL;
CREATE INDEX contact_case_idx ON contact (case_id);

-- At most 1 primary + 2 secondary active contacts per case (D-017).
CREATE FUNCTION contact_limit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.removed_at IS NULL AND (
       SELECT count(*) FROM contact
        WHERE case_id = NEW.case_id AND removed_at IS NULL AND id <> NEW.id) >= 3 THEN
    RAISE EXCEPTION 'contact limit reached for case' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER contact_limit_trg BEFORE INSERT OR UPDATE ON contact
  FOR EACH ROW EXECUTE FUNCTION contact_limit();

-- One-time claim token from a QR or invitation (D-018). Only the SHA-256 hash is stored.
CREATE TABLE claim_token (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id           uuid NOT NULL REFERENCES patient_case(id) ON DELETE CASCADE,
  contact_id        uuid NOT NULL REFERENCES contact(id) ON DELETE CASCADE,
  kind              text NOT NULL CHECK (kind IN ('qr', 'invite')),
  token_hash        bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
  state             text NOT NULL DEFAULT 'issued'
                    CHECK (state IN ('issued', 'pending_approval', 'used', 'expired', 'cancelled')),
  expires_at        timestamptz NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- A device asking to use a claim token; the staff approves the one whose short code matches.
CREATE TABLE claim_request (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_token_id    uuid NOT NULL REFERENCES claim_token(id) ON DELETE CASCADE,
  device_public_key text NOT NULL,                                -- T: non-exportable WebCrypto key (JWK)
  short_code_hash   bytea NOT NULL CHECK (octet_length(short_code_hash) = 32),
  state             text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'approved', 'rejected')),
  created_at        timestamptz NOT NULL DEFAULT now(),
  decided_at        timestamptz,
  decided_by        uuid REFERENCES staff_user(id)
);

-- Companion access: separate credential from the claim token (RT-05).
CREATE TABLE companion_access (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id    uuid NOT NULL REFERENCES contact(id) ON DELETE CASCADE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  revoked_at    timestamptz
);

CREATE TABLE device (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  access_id        uuid NOT NULL REFERENCES companion_access(id) ON DELETE CASCADE,
  public_key       text NOT NULL,                                 -- T
  session_hash     bytea NOT NULL UNIQUE CHECK (octet_length(session_hash) = 32),
  created_at       timestamptz NOT NULL DEFAULT now(),
  last_seen_at     timestamptz,
  revoked_at       timestamptz
);

CREATE TABLE status_event (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id            uuid NOT NULL REFERENCES patient_case(id) ON DELETE CASCADE,
  catalog_status_id  uuid NOT NULL REFERENCES catalog_status(id),
  place_option_id    uuid REFERENCES variable_option(id),
  delay_option_id    uuid REFERENCES variable_option(id),
  author_id          uuid NOT NULL REFERENCES staff_user(id),
  created_at         timestamptz NOT NULL DEFAULT now(),
  undone_at          timestamptz                                  -- F-06: 5 s undo
);
CREATE INDEX status_event_case_idx ON status_event (case_id, created_at);

CREATE TABLE bell_request (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id           uuid NOT NULL REFERENCES patient_case(id) ON DELETE CASCADE,
  contact_id        uuid NOT NULL REFERENCES contact(id) ON DELETE CASCADE,
  requested_at      timestamptz NOT NULL DEFAULT now(),
  answered_at       timestamptz,
  answered_by       uuid REFERENCES staff_user(id),
  answer_event_id   uuid REFERENCES status_event(id)
);

CREATE TABLE notification_attempt (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id    uuid NOT NULL REFERENCES contact(id) ON DELETE CASCADE,
  channel       text NOT NULL CHECK (channel IN ('whatsapp', 'sms', 'fake')),
  provider_ref  text,
  result        text NOT NULL CHECK (result IN ('queued', 'sent', 'delivered', 'failed')),
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- Append-only, pseudonymised audit trail (RT-10). Survives purge; never holds names, phones or statuses.
CREATE TABLE audit_event (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  occurred_at   timestamptz NOT NULL DEFAULT now(),
  clinic_id     uuid,
  event_type    text NOT NULL CHECK (event_type ~ '^[a-z]+(\.[a-z_]+)+$'),
  actor_pseudo  text,
  case_pseudo   text,
  details       jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX audit_event_case_idx ON audit_event (case_pseudo, occurred_at);

CREATE FUNCTION audit_event_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_event is append-only' USING ERRCODE = 'insufficient_privilege';
END $$;
CREATE TRIGGER audit_event_no_update BEFORE UPDATE OR DELETE ON audit_event
  FOR EACH ROW EXECUTE FUNCTION audit_event_append_only();
CREATE TRIGGER audit_event_no_truncate BEFORE TRUNCATE ON audit_event
  FOR EACH STATEMENT EXECUTE FUNCTION audit_event_append_only();
