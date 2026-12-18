
-- YUMISITE — MIGRAÇÃO 0002
-- Índices adicionais para tabelas administrativas e logs.
--
-- As tabelas e os cargos já existem no banco D1.
-- Esta migração NÃO recria tabelas nem altera a matriz de permissões existente.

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
