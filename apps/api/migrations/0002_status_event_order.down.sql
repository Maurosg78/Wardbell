DROP INDEX status_event_case_idx;
ALTER TABLE status_event DROP COLUMN seq;
CREATE INDEX status_event_case_idx ON status_event (case_id, created_at);
