ALTER TABLE staff_user
  DROP CONSTRAINT staff_user_credential_pair,
  DROP CONSTRAINT staff_user_username_uq,
  DROP COLUMN locked_until,
  DROP COLUMN failed_logins,
  DROP COLUMN password_hash,
  DROP COLUMN username;
