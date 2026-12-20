-- YUMISITE — MIGRAÇÃO 0004
-- AUTENTICAÇÃO PÚBLICA DISCORD

PRAGMA foreign_keys = ON;

-- ESTADOS DO LOGIN PÚBLICO

CREATE TABLE IF NOT EXISTS public_oauth_states (
  state_hash TEXT PRIMARY KEY,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- SESSÕES DOS USUÁRIOS PÚBLICOS

CREATE TABLE IF NOT EXISTS public_sessions (
  token_hash TEXT PRIMARY KEY,
  discord_id TEXT NOT NULL,
  username TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ÍNDICES

CREATE INDEX IF NOT EXISTS idx_public_oauth_states_expiry
ON public_oauth_states(expires_at);

CREATE INDEX IF NOT EXISTS idx_public_sessions_user
ON public_sessions(discord_id);

CREATE INDEX IF NOT EXISTS idx_public_sessions_expiry
ON public_sessions(expires_at);