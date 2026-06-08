-- Apollo.io integration (MVP: import leads -> research)

-- 1. Per-tenant Apollo API key (encrypted, AES-256-GCM via gateway encryption.ts)
ALTER TABLE tenant_ai_keys ADD COLUMN IF NOT EXISTS apollo_key_enc text;

-- 2. Imported Apollo leads, scoped to a campaign.
--    There is no per-campaign contact list today (research keys off a company
--    string); this is the lightweight store for imported Apollo people.
CREATE TABLE IF NOT EXISTS campaign_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  apollo_person_id text,            -- Apollo link, used for dedup + future writeback
  full_name text,
  title text,
  company text,
  company_domain text,
  linkedin_url text,
  location text,
  raw jsonb NOT NULL DEFAULT '{}',  -- raw Apollo person object for future use
  research_run_id uuid REFERENCES research_runs(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE campaign_leads ENABLE ROW LEVEL SECURITY;

-- Mirror the campaigns RLS pattern: tenant-scoped read; inserts go through the
-- gateway service role (bypasses RLS).
CREATE POLICY "users_own_campaign_leads"
  ON campaign_leads FOR ALL
  USING (tenant_id = (auth.jwt() ->> 'tenant_id')::uuid);

CREATE INDEX campaign_leads_campaign_id_idx ON campaign_leads (campaign_id);
CREATE INDEX campaign_leads_tenant_id_idx ON campaign_leads (tenant_id);

-- Dedup the same Apollo person within a campaign on re-import.
CREATE UNIQUE INDEX campaign_leads_campaign_person_uniq
  ON campaign_leads (campaign_id, apollo_person_id)
  WHERE apollo_person_id IS NOT NULL;

-- 3. Allow the new usage event/feature. The original CHECK (0005) was never
--    extended, so event types already used in code (sequence_generated,
--    campaign_chat) were being silently dropped by track(). Realign both
--    constraints with the values the code actually emits and add Apollo's.
ALTER TABLE usage_events DROP CONSTRAINT IF EXISTS usage_events_event_type_check;
ALTER TABLE usage_events ADD CONSTRAINT usage_events_event_type_check CHECK (
  event_type IN (
    'email_generated', 'sequence_generated', 'signal_researched',
    'call_started', 'call_turn', 'call_completed',
    'transcription', 'tts_generated', 'campaign_chat',
    'leads_imported'
  )
);

ALTER TABLE usage_events DROP CONSTRAINT IF EXISTS usage_events_feature_check;
ALTER TABLE usage_events ADD CONSTRAINT usage_events_feature_check CHECK (
  feature IN ('generate', 'sequences', 'research', 'train', 'campaign', 'apollo')
);
