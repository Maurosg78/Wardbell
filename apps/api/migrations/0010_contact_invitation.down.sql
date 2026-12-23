DROP TABLE admission_alert;
ALTER TABLE patient_authorization DROP COLUMN attended_by, DROP COLUMN channel;
ALTER TABLE claim_token DROP COLUMN name_attempts;
ALTER TABLE contact DROP COLUMN declined_at, DROP COLUMN known_as_enc, DROP COLUMN name_enc;
