CREATE TABLE dashboard_login_account (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  user_id TEXT NOT NULL,
  email TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE dashboard_login_session (
  token_hash TEXT PRIMARY KEY,
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX dashboard_login_session_expiration ON dashboard_login_session (expires);
--> statement-breakpoint
CREATE TABLE dashboard_login_attempt (
  client_hash TEXT PRIMARY KEY,
  bucket INTEGER NOT NULL,
  attempts INTEGER NOT NULL
);
