-- YUMISITE — MIGRAÇÃO 0009
-- CONFIGURAÇÃO DO MODO DE MANUTENÇÃO

CREATE TABLE IF NOT EXISTS site_maintenance (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  enabled INTEGER NOT NULL DEFAULT 0
    CHECK (enabled IN (0, 1)),
  message TEXT NOT NULL DEFAULT
    'Estamos realizando uma manutenção. Voltaremos em breve.',
  updated_by TEXT,
  updated_by_username TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO site_maintenance (
  id,
  enabled
) VALUES (
  1,
  0
);