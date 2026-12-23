-- Credential of a nursing-station screen (ADR 0008, PROVISIONAL). It lets a
-- locked console read ONE number (pending Bells of its own clinic) and nothing
-- else. Bearer secrets are stored only as SHA-256 hashes. The administrator
-- creates the station and hands over a one-use pairing code; the screen
-- exchanges it for the station token. Revocable at any time.
CREATE TABLE station (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id          uuid NOT NULL REFERENCES clinic(id),
  name               text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  pairing_hash       bytea UNIQUE CHECK (octet_length(pairing_hash) = 32),
  pairing_expires_at timestamptz,
  token_hash         bytea UNIQUE CHECK (octet_length(token_hash) = 32),
  token_expires_at   timestamptz,
  created_by         uuid NOT NULL REFERENCES staff_user(id),
  created_at         timestamptz NOT NULL DEFAULT now(),
  paired_at          timestamptz,
  revoked_at         timestamptz,
  CONSTRAINT station_token_pair CHECK ((token_hash IS NULL) = (token_expires_at IS NULL)),
  CONSTRAINT station_pairing_pair CHECK ((pairing_hash IS NULL) = (pairing_expires_at IS NULL))
);
CREATE INDEX station_clinic_idx ON station (clinic_id);
