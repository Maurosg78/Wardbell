ALTER TABLE patient_authorization ADD COLUMN exported_at timestamptz;
DROP TABLE authorization_export;
