-- Hito B, Campana (F-08, D-005/D-006). At most one unanswered request per case.
CREATE UNIQUE INDEX bell_request_one_pending ON bell_request (case_id) WHERE answered_at IS NULL;
CREATE INDEX bell_request_case_idx ON bell_request (case_id, requested_at);
