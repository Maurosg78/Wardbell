-- Hito A: individual staff sessions on the clinic tablet (PROVISIONAL, pending the
-- security review and the clinic DPO: how real staff identity is established).
-- Bearer secrets are stored only as SHA-256 hashes.
CREATE TABLE staff_enrollment (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id    uuid NOT NULL REFERENCES staff_user(id) ON DELETE CASCADE,
  issued_by   uuid NOT NULL REFERENCES staff_user(id),
  code_hash   bytea NOT NULL UNIQUE CHECK (octet_length(code_hash) = 32),
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz
);

CREATE TABLE staff_session (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id      uuid NOT NULL REFERENCES staff_user(id) ON DELETE CASCADE,
  token_hash    bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
  created_at    timestamptz NOT NULL,
  last_seen_at  timestamptz NOT NULL,
  expires_at    timestamptz NOT NULL,
  revoked_at    timestamptz
);
CREATE INDEX staff_session_staff_idx ON staff_session (staff_id);
-- The invariant "one live session per person" is enforced by the database too.
CREATE UNIQUE INDEX staff_session_one_active ON staff_session (staff_id) WHERE revoked_at IS NULL;
