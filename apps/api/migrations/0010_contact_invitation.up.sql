-- Minimum-friction access for the companion (PROVISIONAL, pending the DPO).
-- The patient authorises a named person; that person opens a neutral SMS link,
-- types the patient's first name and accepts or declines. See the design note
-- "cómo dar acceso al acompañante" and ADR 0010.
--
-- name_enc / known_as_enc: personal data of the contact and the patient's pet name,
-- encrypted with the case key like the phone. NULL only for rows created before this
-- migration.
ALTER TABLE contact
  ADD COLUMN name_enc     bytea,
  ADD COLUMN known_as_enc bytea,
  ADD COLUMN declined_at  timestamptz;

-- Failed first-name attempts on one invitation (three, then the link is cancelled).
ALTER TABLE claim_token ADD COLUMN name_attempts smallint NOT NULL DEFAULT 0;

-- How the patient gave the authorisation and which employee attended. Rows made by staff
-- before this change keep 'staff_recorded'.
ALTER TABLE patient_authorization
  ADD COLUMN channel     text NOT NULL DEFAULT 'staff_recorded'
             CHECK (channel IN ('tablet', 'link', 'staff_recorded')),
  ADD COLUMN attended_by uuid REFERENCES staff_user(id);

-- What Admission must look at: a contact who said no, or three wrong names.
CREATE TABLE admission_alert (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id   uuid NOT NULL REFERENCES clinic(id),
  case_id     uuid NOT NULL REFERENCES patient_case(id) ON DELETE CASCADE,
  contact_id  uuid NOT NULL REFERENCES contact(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('declined', 'name_failed')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  seen_at     timestamptz,
  seen_by     uuid REFERENCES staff_user(id),
  CHECK ((seen_at IS NULL) = (seen_by IS NULL))
);
CREATE INDEX admission_alert_open_idx ON admission_alert (clinic_id) WHERE seen_at IS NULL;
