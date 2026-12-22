-- Staff sign-in with user name and password for the shared nursing-station
-- tablet or PC (ADR 0006, PROVISIONAL). Accounts are created beforehand by a
-- clinic administrator; the person sets the password with a one-use code.
ALTER TABLE staff_user
  ADD COLUMN username        text CHECK (username ~ '^[a-z0-9][a-z0-9._-]{2,39}$'),
  ADD COLUMN password_hash   text CHECK (char_length(password_hash) BETWEEN 40 AND 300),
  ADD COLUMN failed_logins   integer NOT NULL DEFAULT 0 CHECK (failed_logins >= 0),
  ADD COLUMN locked_until    timestamptz,
  ADD CONSTRAINT staff_user_username_uq UNIQUE (username),
  ADD CONSTRAINT staff_user_credential_pair CHECK ((username IS NULL) = (password_hash IS NULL));
