-- Usage daily aggregates (refreshed hourly via pg_cron)
CREATE TABLE usage_daily (
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  date date NOT NULL,
  emails_generated int NOT NULL DEFAULT 0,
  signals_researched int NOT NULL DEFAULT 0,
  calls_completed int NOT NULL DEFAULT 0,
  tokens_in bigint NOT NULL DEFAULT 0,
  tokens_out bigint NOT NULL DEFAULT 0,
  active_users int NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, date)
);

CREATE INDEX idx_usage_daily_tenant_date ON usage_daily (tenant_id, date DESC);

ALTER TABLE usage_daily ENABLE ROW LEVEL SECURITY;

CREATE POLICY "usage_daily_tenant_read" ON usage_daily
  FOR SELECT USING (tenant_id = ((auth.jwt() ->> 'tenant_id')::uuid));
