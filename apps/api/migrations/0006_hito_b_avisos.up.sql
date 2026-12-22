-- Hito B (PROVISIONAL, config invented until clinics review it; D-008/D-022).
-- Places say where to go, why and whether to go now. Delays keep a plain label.
ALTER TABLE variable_option
  ADD COLUMN directions_es text CHECK (char_length(directions_es) BETWEEN 1 AND 120),
  ADD COLUMN directions_en text CHECK (char_length(directions_en) BETWEEN 1 AND 120),
  ADD COLUMN purpose_es    text CHECK (char_length(purpose_es) BETWEEN 1 AND 120),
  ADD COLUMN purpose_en    text CHECK (char_length(purpose_en) BETWEEN 1 AND 120),
  ADD COLUMN go_now        boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT variable_option_place_only
    CHECK (variable = 'place' OR (directions_es IS NULL AND directions_en IS NULL
      AND purpose_es IS NULL AND purpose_en IS NULL AND NOT go_now));

-- Staff reminder when a case has no new notice for too long (never sent to companions).
ALTER TABLE clinic
  ADD COLUMN stale_after_minutes integer NOT NULL DEFAULT 30
    CHECK (stale_after_minutes BETWEEN 5 AND 240);
