-- Claim flow details (TECHNICAL_FRAMEWORK_ES §6.1). The phone polls with a
-- request secret; the device session is created once, at the first poll after
-- approval, so the session secret never sits in the database in clear.
ALTER TABLE claim_request
  ADD COLUMN request_secret_hash bytea NOT NULL UNIQUE CHECK (octet_length(request_secret_hash) = 32),
  ADD COLUMN delivered_at timestamptz,
  ADD COLUMN privacy_accepted_at timestamptz NOT NULL,
  ADD COLUMN language text NOT NULL CHECK (language IN ('es', 'en')),
  ADD COLUMN whatsapp_optin boolean NOT NULL DEFAULT false;
CREATE INDEX claim_request_token_idx ON claim_request (claim_token_id);
CREATE INDEX device_access_idx ON device (access_id);
CREATE UNIQUE INDEX companion_access_one_active ON companion_access (contact_id) WHERE revoked_at IS NULL;
