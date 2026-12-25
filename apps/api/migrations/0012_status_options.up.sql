-- A status admits only the places and delays that make sense with it ("En quirófano" must not
-- carry "ven ahora al mostrador"). 'any' keeps the old behaviour for existing catalogues.
ALTER TABLE catalog_status
  ADD COLUMN place_policy text NOT NULL DEFAULT 'any' CHECK (place_policy IN ('none', 'listed', 'any')),
  ADD COLUMN delay_policy text NOT NULL DEFAULT 'any' CHECK (delay_policy IN ('none', 'any'));

CREATE TABLE status_place (
  status_id       uuid NOT NULL REFERENCES catalog_status(id) ON DELETE CASCADE,
  place_option_id uuid NOT NULL REFERENCES variable_option(id) ON DELETE CASCADE,
  PRIMARY KEY (status_id, place_option_id)
);
