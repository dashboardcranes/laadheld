CREATE TABLE analytics_sessions (
  token_hash TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX analytics_session_expiry ON analytics_sessions (expires_at);

CREATE TABLE analytics_login_limits (
  bucket INTEGER PRIMARY KEY,
  attempts INTEGER NOT NULL
);
