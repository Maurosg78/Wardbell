-- Stable timeline order: two statuses can share a timestamp (fast taps, clock
-- resolution). A monotonic sequence breaks ties in insertion order.
ALTER TABLE status_event ADD COLUMN seq bigint GENERATED ALWAYS AS IDENTITY;
DROP INDEX status_event_case_idx;
CREATE INDEX status_event_case_idx ON status_event (case_id, created_at, seq);
