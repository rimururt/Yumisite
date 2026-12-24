
CREATE UNIQUE INDEX idx_unique_pending_role_request
ON role_change_requests(role_key)
WHERE status = 'pendente';
