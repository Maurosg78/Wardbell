-- Proof of possession of the device key (ADR 0011): every companion request carries a
-- signature with a one-time nonce. The nonces are kept briefly so that a captured request
-- cannot be replayed.
CREATE TABLE device_proof_nonce (
  device_id uuid NOT NULL REFERENCES device(id) ON DELETE CASCADE,
  nonce     text NOT NULL CHECK (char_length(nonce) BETWEEN 16 AND 64),
  seen_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (device_id, nonce)
);
CREATE INDEX device_proof_nonce_seen_idx ON device_proof_nonce (seen_at);
