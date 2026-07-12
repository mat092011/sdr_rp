-- Allow users to survive their tenant being deleted: they become "unassigned"
-- (tenant_id NULL) instead of being cascade-deleted. A super-admin can later
-- re-assign them, and until then they see a "workspace no longer exists" screen.
ALTER TABLE users ALTER COLUMN tenant_id DROP NOT NULL;

ALTER TABLE users DROP CONSTRAINT users_tenant_id_fkey;

ALTER TABLE users ADD CONSTRAINT users_tenant_id_fkey
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE SET NULL;
