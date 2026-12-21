
-- YUMISITE — MIGRAÇÃO 0003
-- ARMAZENAMENTO DAS CONFIGURAÇÕES DO SITE

CREATE TABLE IF NOT EXISTS site_settings (
  setting_key TEXT PRIMARY KEY,
  setting_value TEXT NOT NULL DEFAULT '',
  updated_by TEXT,
  updated_at TEXT NOT NULL DEFAULT (
    strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  )
);

CREATE INDEX IF NOT EXISTS idx_site_settings_updated
ON site_settings(updated_at);
