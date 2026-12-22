ALTER TABLE clinic DROP COLUMN stale_after_minutes;
ALTER TABLE variable_option
  DROP CONSTRAINT variable_option_place_only,
  DROP COLUMN go_now,
  DROP COLUMN purpose_en,
  DROP COLUMN purpose_es,
  DROP COLUMN directions_en,
  DROP COLUMN directions_es;
