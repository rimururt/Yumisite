
-- YUMISITE — MIGRAÇÃO 0002
-- Tabelas administrativas, permissões e logs

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS admin_users (
    discord_id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    role TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1
        CHECK (active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS admin_roles (
    role_key TEXT PRIMARY KEY,
    display_name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_user_roles (
    discord_id TEXT NOT NULL,
    role_key TEXT NOT NULL,
    assigned_by TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),

    PRIMARY KEY (discord_id, role_key),

    FOREIGN KEY (discord_id)
        REFERENCES admin_users(discord_id)
        ON DELETE CASCADE,

    FOREIGN KEY (role_key)
        REFERENCES admin_roles(role_key)
);

CREATE TABLE IF NOT EXISTS admin_role_permissions (
    role_key TEXT NOT NULL,
    permission_key TEXT NOT NULL,

    PRIMARY KEY (role_key, permission_key),

    FOREIGN KEY (role_key)
        REFERENCES admin_roles(role_key)
        ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS admin_sessions (
    token_hash TEXT PRIMARY KEY,
    discord_id TEXT NOT NULL,
    role TEXT NOT NULL,
    expires_at TEXT NOT NULL,

    FOREIGN KEY (discord_id)
        REFERENCES admin_users(discord_id)
        ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_id TEXT NOT NULL,
    action TEXT NOT NULL,
    target_id TEXT,
    details TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS oauth_states (
    state_hash TEXT PRIMARY KEY,
    expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS yumi_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tipo TEXT NOT NULL,
    evento TEXT NOT NULL,
    origem TEXT NOT NULL,
    guild_id TEXT,
    guild_nome TEXT,
    usuario_id TEXT,
    usuario_nome TEXT,
    detalhes TEXT NOT NULL,
    criado_em TEXT NOT NULL DEFAULT (datetime('now'))
);

-- CARGOS

INSERT OR IGNORE INTO admin_roles VALUES
('fundador', 'Fundador'),
('desenvolvedor', 'Desenvolvedor'),
('admin_site', 'Administrador do Site'),
('moderador', 'Moderador'),
('suporte', 'Suporte');

-- PERMISSÕES

INSERT OR IGNORE INTO admin_role_permissions VALUES
('fundador', 'team.manage'),
('fundador', 'roles.assign'),
('fundador', 'logs.view'),

('desenvolvedor', 'team.manage'),
('desenvolvedor', 'logs.view'),

('admin_site', 'team.manage'),
('admin_site', 'logs.view'),

('moderador', 'logs.view');

-- ÍNDICES

CREATE INDEX IF NOT EXISTS idx_admin_sessions_user
ON admin_sessions(discord_id);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_expiry
ON admin_sessions(expires_at);

CREATE INDEX IF NOT EXISTS idx_admin_user_roles_role
ON admin_user_roles(role_key);

CREATE INDEX IF NOT EXISTS idx_admin_audit_actor
ON admin_audit_logs(actor_id);

CREATE INDEX IF NOT EXISTS idx_yumi_logs_id
ON yumi_logs(id DESC);

CREATE INDEX IF NOT EXISTS idx_oauth_states_expiry
ON oauth_states(expires_at);
