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

-- Deactivating a person ends their sessions and cancels their unused codes at once,
-- whoever does it and whether or not anyone resolves the session in between. A later
-- reactivation never brings an old cookie back to life.
CREATE FUNCTION staff_deactivated() RETURNS trigger AS $$
BEGIN
  IF OLD.active AND NOT NEW.active THEN
    UPDATE staff_session SET revoked_at = now() WHERE staff_id = NEW.id AND revoked_at IS NULL;
    UPDATE staff_enrollment SET used_at = now() WHERE staff_id = NEW.id AND used_at IS NULL;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER staff_user_deactivated AFTER UPDATE OF active ON staff_user
  FOR EACH ROW EXECUTE FUNCTION staff_deactivated();
