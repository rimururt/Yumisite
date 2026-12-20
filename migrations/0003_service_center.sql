
-- YUMISITE — MIGRAÇÃO 0003
-- CENTRAL DE ATENDIMENTO

PRAGMA foreign_keys = ON;

-- ATENDIMENTOS

CREATE TABLE IF NOT EXISTS service_tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,

  protocol TEXT NOT NULL UNIQUE,

  category TEXT NOT NULL CHECK (
    category IN (
      'feedback',
      'denuncia',
      'suporte',
      'sugestao'
    )
  ),

  title TEXT NOT NULL,
  description TEXT NOT NULL,

  author_discord_id TEXT,
  author_name TEXT NOT NULL,

  status TEXT NOT NULL DEFAULT 'aberto' CHECK (
    status IN (
      'aberto',
      'em_analise',
      'aguardando_usuario',
      'resolvido',
      'arquivado'
    )
  ),

  priority TEXT NOT NULL DEFAULT 'normal' CHECK (
    priority IN ('baixa', 'normal', 'alta', 'urgente')
  ),

  assigned_to TEXT,

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  closed_at TEXT
);

-- MENSAGENS E OBSERVAÇÕES

CREATE TABLE IF NOT EXISTS service_ticket_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,

  ticket_id INTEGER NOT NULL,

  author_discord_id TEXT,
  author_name TEXT NOT NULL,

  message TEXT NOT NULL,

  visibility TEXT NOT NULL DEFAULT 'publica' CHECK (
    visibility IN ('publica', 'interna')
  ),

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

  FOREIGN KEY (ticket_id)
    REFERENCES service_tickets(id)
    ON DELETE CASCADE
);

-- HISTÓRICO DE ALTERAÇÕES

CREATE TABLE IF NOT EXISTS service_ticket_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,

  ticket_id INTEGER NOT NULL,

  actor_discord_id TEXT,
  action TEXT NOT NULL,
  details TEXT,

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

  FOREIGN KEY (ticket_id)
    REFERENCES service_tickets(id)
    ON DELETE CASCADE
);

-- ÍNDICES

CREATE INDEX IF NOT EXISTS idx_service_tickets_status
ON service_tickets(status);

CREATE INDEX IF NOT EXISTS idx_service_tickets_category
ON service_tickets(category);

CREATE INDEX IF NOT EXISTS idx_service_tickets_created
ON service_tickets(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_service_tickets_assigned
ON service_tickets(assigned_to);

CREATE INDEX IF NOT EXISTS idx_service_messages_ticket
ON service_ticket_messages(ticket_id, created_at);

CREATE INDEX IF NOT EXISTS idx_service_history_ticket
ON service_ticket_history(ticket_id, created_at);
