-- Banco D1 do Lúnea: usuários (login Google ou Apple), sessões e cópia dos dados do app.
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,          -- "sub" do Google, ou "apple:<sub>" para contas Apple
  email TEXT NOT NULL,
  name TEXT,
  picture TEXT,
  created_at INTEGER NOT NULL,
  last_login INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,  -- SHA-256 do token do cookie
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS user_data (
  user_id TEXT PRIMARY KEY,
  data TEXT NOT NULL,           -- JSON {settings, entries, deleted}
  updated_at INTEGER NOT NULL
);
-- Login com a Apple: refresh token guardado só para revogar o acesso quando a conta é excluída (exigência da App Store).
CREATE TABLE IF NOT EXISTS apple_tokens (
  user_id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  refresh_token TEXT NOT NULL
);
