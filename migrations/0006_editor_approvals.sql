
-- YUMISITE — MIGRAÇÃO 0006
-- Sistema de aprovação de alterações do site

CREATE TABLE IF NOT EXISTS site_change_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,

  change_type TEXT NOT NULL,

  change_data TEXT NOT NULL,

  status TEXT NOT NULL DEFAULT 'pendente'
    CHECK (status IN ('pendente', 'aprovada', 'rejeitada')),

  submitted_by TEXT NOT NULL,

  reviewed_by TEXT,

  review_note TEXT,

  created_at TEXT NOT NULL DEFAULT (
    strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  ),

  reviewed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_site_change_requests_status
ON site_change_requests(status);

CREATE INDEX IF NOT EXISTS idx_site_change_requests_created
ON site_change_requests(created_at);

CREATE INDEX IF NOT EXISTS idx_site_change_requests_submitter
ON site_change_requests(submitted_by);
