-- Two-phase hand-over of the patient authorisation to the clinic (F-10).
-- A case may be purged only after the clinic confirms durable receipt of the
-- exact payload it was given (matching SHA-256), recorded with who confirmed.
CREATE TABLE authorization_export (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id        uuid NOT NULL REFERENCES patient_case(id) ON DELETE CASCADE,
  payload_hash   bytea NOT NULL CHECK (octet_length(payload_hash) = 32),
  prepared_by    uuid NOT NULL REFERENCES staff_user(id),
  prepared_at    timestamptz NOT NULL,
  received_by    uuid REFERENCES staff_user(id),
  received_at    timestamptz,
  CHECK ((received_by IS NULL) = (received_at IS NULL))
);
CREATE INDEX authorization_export_case_idx ON authorization_export (case_id);
ALTER TABLE patient_authorization DROP COLUMN exported_at;
