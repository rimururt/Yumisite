INSERT OR IGNORE INTO admin_role_permissions (
  role_key,
  permission_key
)
VALUES
  ('admin_site', 'roles.request'),
  ('desenvolvedor', 'roles.request'),
  ('fundador', 'roles.request');