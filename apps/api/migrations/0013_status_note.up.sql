-- Optional short note written by staff with a status (D-036). Encrypted with the case key like
-- every other personal field; shown only inside the companion page, never in the SMS.
ALTER TABLE status_event ADD COLUMN note_enc bytea;
