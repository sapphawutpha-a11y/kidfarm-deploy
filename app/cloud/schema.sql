-- Mae Ploy's Chicken Farm — Cloudflare D1 schema (Phase 3.4)
-- Apply:  npx wrangler d1 execute mae-ploy-db --remote --file=cloud/schema.sql
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  pass_hash TEXT NOT NULL,          -- base64 PBKDF2-SHA256
  pass_salt TEXT NOT NULL,          -- base64 16 bytes
  pass_iter INTEGER NOT NULL,
  recovery_hash TEXT,               -- base64 PBKDF2-SHA256 of 12-char recovery code
  recovery_salt TEXT,               -- base64 16 bytes
  created_at TEXT NOT NULL
);
-- Existing D1 migration (run once if upgrading from 3.4-4.3):
-- ALTER TABLE users ADD COLUMN recovery_hash TEXT;
-- ALTER TABLE users ADD COLUMN recovery_salt TEXT;
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,      -- SHA-256 of the cookie token (raw token never stored)
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL       -- unix ms
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS saves (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  rev INTEGER NOT NULL,             -- optimistic concurrency: client must send the rev it last saw
  data TEXT NOT NULL,               -- serialized save JSON (same format as Export)
  game_day INTEGER,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS login_attempts (
  key TEXT PRIMARY KEY,             -- 'u:<username>' or 'ip:<address>'
  fails INTEGER NOT NULL,
  first_at INTEGER NOT NULL         -- unix ms of first failure in the window
);
