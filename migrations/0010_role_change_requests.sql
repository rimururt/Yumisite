
-- YUMISITE — SOLICITAÇÕES DE ALTERAÇÃO DE CARGOS

CREATE TABLE IF NOT EXISTS role_change_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_type TEXT NOT NULL
    CHECK (request_type IN ('create', 'update', 'delete')),
  role_key TEXT NOT NULL,
  request_data TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pendente'
    CHECK (status IN ('pendente', 'aprovada', 'rejeitada')),
  requested_by TEXT NOT NULL,
  reviewed_by TEXT,
  review_note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_role_requests_status
ON role_change_requests(status, created_at);

CREATE INDEX IF NOT EXISTS idx_role_requests_author
ON role_change_requests(requested_by, created_at);

-- Permitir que Administradores do Site solicitem alterações.
INSERT OR IGNORE INTO admin_role_permissions (
  role_key,
  permission_key
)
SELECT 'admin_site', 'roles.request'
WHERE EXISTS (
  SELECT 1
  FROM admin_roles
  WHERE role_key = 'admin_site'
);
