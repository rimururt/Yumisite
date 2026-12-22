
-- YUMISITE — HISTÓRICO DE CONTROLE DA YUMIBOT

CREATE TABLE IF NOT EXISTS bot_control_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id TEXT NOT NULL,
  actor_username TEXT NOT NULL,
  action TEXT NOT NULL
    CHECK (action IN ('start', 'stop', 'restart')),
  status TEXT NOT NULL
    CHECK (status IN ('success', 'error')),
  details TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_bot_control_logs_created
ON bot_control_logs(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bot_control_logs_actor
ON bot_control_logs(actor_id);
