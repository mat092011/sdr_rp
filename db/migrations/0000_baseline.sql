-- Consolidated baseline derived from supabase/migrations/0001_tenants.sql through 0043_coach_system_v2.sql.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE public.tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text UNIQUE NOT NULL,
  plan text NOT NULL DEFAULT 'demo'
    CHECK (plan IN ('demo', 'starter', 'pro', 'enterprise')),
  is_active boolean NOT NULL DEFAULT true,
  demo_expires_at timestamptz,
  max_users int NOT NULL DEFAULT 5,
  settings jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  about text DEFAULT NULL
);

CREATE TABLE public.users (
  id uuid PRIMARY KEY,
  tenant_id uuid,
  email text NOT NULL,
  full_name text,
  role text NOT NULL DEFAULT 'user'
    CHECK (role IN ('owner', 'admin', 'user', 'superadmin')),
  is_active boolean NOT NULL DEFAULT true,
  last_seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  about_me text DEFAULT NULL,
  language text NOT NULL DEFAULT 'en'
    CONSTRAINT users_language_check CHECK (language IN ('en', 'de', 'ru', 'uk')),
  CONSTRAINT users_tenant_id_fkey
    FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE SET NULL
);

CREATE INDEX idx_users_tenant_id ON public.users (tenant_id);
CREATE INDEX idx_users_email ON public.users (email);

CREATE TABLE public.tenant_ai_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE UNIQUE,
  openai_key_enc text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  apollo_key_enc text,
  chat_base_url text,
  chat_api_key_enc text
);

CREATE TABLE public.usage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  event_type text NOT NULL
    CONSTRAINT usage_events_event_type_check CHECK (
      event_type IN (
        'email_generated', 'sequence_generated', 'signal_researched',
        'call_started', 'call_turn', 'call_completed',
        'transcription', 'tts_generated', 'campaign_chat',
        'leads_imported', 'assistant_session_started', 'assistant_turn'
      )
    ),
  feature text NOT NULL
    CONSTRAINT usage_events_feature_check CHECK (
      feature IN ('generate', 'sequences', 'research', 'train', 'campaign', 'apollo', 'assistant')
    ),
  tokens_in int NOT NULL DEFAULT 0,
  tokens_out int NOT NULL DEFAULT 0,
  ai_provider text,
  ai_model text,
  metadata jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_usage_events_tenant_date
  ON public.usage_events (tenant_id, created_at DESC);
CREATE INDEX idx_usage_events_tenant_type
  ON public.usage_events (tenant_id, event_type, created_at DESC);
CREATE INDEX idx_usage_events_user
  ON public.usage_events (user_id, created_at DESC);

CREATE TABLE public.usage_daily (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  date date NOT NULL,
  emails_generated int NOT NULL DEFAULT 0,
  signals_researched int NOT NULL DEFAULT 0,
  calls_completed int NOT NULL DEFAULT 0,
  tokens_in bigint NOT NULL DEFAULT 0,
  tokens_out bigint NOT NULL DEFAULT 0,
  active_users int NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, date)
);

CREATE INDEX idx_usage_daily_tenant_date
  ON public.usage_daily (tenant_id, date DESC);

CREATE TABLE public.train_prompts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE,
  prompt_key text NOT NULL,
  prompt_text text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX train_prompts_unique
  ON public.train_prompts (COALESCE(tenant_id::text, ''), prompt_key);
CREATE INDEX idx_train_prompts_tenant ON public.train_prompts (tenant_id);

CREATE TABLE public.campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'New Campaign',
  status text NOT NULL DEFAULT 'draft'
    CONSTRAINT campaigns_status_check
    CHECK (status IN ('draft', 'confirmed', 'active', 'completed')),
  goal text,
  context jsonb NOT NULL DEFAULT '{}',
  chat_history jsonb NOT NULL DEFAULT '[]',
  summary text,
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  outcome text CHECK (outcome IN ('successful', 'failed')),
  close_comment text,
  closed_at timestamptz
);

CREATE INDEX campaigns_tenant_id_idx ON public.campaigns (tenant_id);
CREATE INDEX campaigns_user_id_idx ON public.campaigns (user_id);

CREATE TABLE public.tenant_prompt_defaults (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  prompt_key text NOT NULL,
  prompt_text text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, prompt_key)
);

CREATE TABLE public.ai_prompts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL,
  prompt_key text NOT NULL UNIQUE,
  prompt_text text NOT NULL,
  description text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_ai_prompts_category ON public.ai_prompts (category);

CREATE OR REPLACE FUNCTION public.research_company_key(name text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(
    NULLIF(
      btrim(
        (
          SELECT string_agg(w, ' ' ORDER BY ord)
          FROM unnest(
            regexp_split_to_array(
              regexp_replace(lower(COALESCE(name, '')), '[^a-z0-9\s]', ' ', 'g'),
              '\s+'
            )
          ) WITH ORDINALITY AS t(w, ord)
          WHERE w <> ''
            AND w NOT IN (
              'inc','llc','ltd','limited','gmbh','corp','corporation','co','plc',
              'sa','ag','nv','group','holding','holdings','technologies','technology','the'
            )
        )
      ),
      ''
    ),
    ''
  );
$$;

CREATE TABLE public.research_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  target_company text NOT NULL,
  prospect_url text,
  prospect_name text,
  overview text,
  outreach_angle text,
  signals jsonb NOT NULL DEFAULT '[]',
  sources jsonb NOT NULL DEFAULT '[]',
  campaign_id uuid REFERENCES public.campaigns(id) ON DELETE SET NULL,
  model text,
  created_at timestamptz NOT NULL DEFAULT now(),
  as_of date,
  company_key text
    GENERATED ALWAYS AS (public.research_company_key(target_company)) STORED
);

CREATE INDEX research_runs_tenant_user_idx
  ON public.research_runs (tenant_id, user_id, created_at DESC);
CREATE INDEX research_runs_company_idx
  ON public.research_runs (tenant_id, lower(target_company), created_at DESC);
CREATE INDEX research_runs_company_key_idx
  ON public.research_runs (tenant_id, user_id, company_key, created_at DESC);

CREATE TABLE public.campaign_research (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  target_company text NOT NULL,
  prospect_url text,
  overview text,
  signals jsonb NOT NULL DEFAULT '[]',
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  research_run_id uuid REFERENCES public.research_runs(id) ON DELETE SET NULL
);

CREATE UNIQUE INDEX campaign_research_primary_uniq
  ON public.campaign_research (campaign_id)
  WHERE is_primary = true;
CREATE INDEX campaign_research_campaign_idx
  ON public.campaign_research (campaign_id, created_at DESC);

CREATE TABLE public.campaign_emails (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  prospect_name text,
  prospect_title text,
  prospect_company text,
  framework text,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX campaign_emails_campaign_idx
  ON public.campaign_emails (campaign_id, created_at DESC);

CREATE TABLE public.call_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  call_type text NOT NULL,
  language text NOT NULL DEFAULT 'en',
  transcript jsonb NOT NULL DEFAULT '[]',
  warmth_final numeric(4,2) NOT NULL DEFAULT 0,
  grade text,
  report jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  campaign_id uuid REFERENCES public.campaigns(id) ON DELETE SET NULL
);

CREATE INDEX idx_call_reports_tenant
  ON public.call_reports (tenant_id, created_at DESC);
CREATE INDEX idx_call_reports_user
  ON public.call_reports (user_id, created_at DESC);
CREATE INDEX idx_call_reports_campaign
  ON public.call_reports (campaign_id, created_at DESC)
  WHERE campaign_id IS NOT NULL;

CREATE TABLE public.call_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES public.campaigns(id) ON DELETE SET NULL,
  call_type text NOT NULL,
  language text NOT NULL DEFAULT 'en',
  difficulty int NOT NULL DEFAULT 2,
  persona jsonb NOT NULL DEFAULT '{}',
  transcript jsonb NOT NULL DEFAULT '[]',
  warmth_score numeric(4,2) NOT NULL DEFAULT 5,
  turn_index int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active',
  started_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_call_sessions_one_active
  ON public.call_sessions (user_id)
  WHERE status = 'active';
CREATE INDEX idx_call_sessions_user
  ON public.call_sessions (user_id, updated_at DESC);

CREATE TABLE public.problem_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  category text NOT NULL
    CHECK (category IN ('technical', 'ai_behavior', 'visual', 'language')),
  description text NOT NULL,
  screenshot_path text,
  page_url text,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_problem_reports_created
  ON public.problem_reports (created_at DESC);
CREATE INDEX idx_problem_reports_tenant
  ON public.problem_reports (tenant_id, created_at DESC);

CREATE TABLE public.campaign_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  apollo_person_id text,
  full_name text,
  title text,
  company text,
  company_domain text,
  linkedin_url text,
  location text,
  raw jsonb NOT NULL DEFAULT '{}',
  research_run_id uuid REFERENCES public.research_runs(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX campaign_leads_campaign_id_idx
  ON public.campaign_leads (campaign_id);
CREATE INDEX campaign_leads_tenant_id_idx
  ON public.campaign_leads (tenant_id);
CREATE UNIQUE INDEX campaign_leads_campaign_person_uniq
  ON public.campaign_leads (campaign_id, apollo_person_id)
  WHERE apollo_person_id IS NOT NULL;

CREATE TABLE public.tenant_ai_provider_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('openai', 'openai-compatible')),
  api_key_enc text NOT NULL,
  base_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, provider),
  CHECK (
    (provider = 'openai-compatible' AND base_url IS NOT NULL)
    OR (provider = 'openai' AND base_url IS NULL)
  )
);

CREATE OR REPLACE FUNCTION public.aggregate_usage_hourly()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO public.usage_daily (
    tenant_id,
    date,
    emails_generated,
    signals_researched,
    calls_completed,
    tokens_in,
    tokens_out,
    active_users
  )
  SELECT
    tenant_id,
    date_trunc('day', created_at)::date AS date,
    COUNT(*) FILTER (WHERE event_type = 'email_generated'),
    COUNT(*) FILTER (WHERE event_type = 'signal_researched'),
    COUNT(*) FILTER (WHERE event_type = 'call_completed'),
    COALESCE(SUM(tokens_in), 0),
    COALESCE(SUM(tokens_out), 0),
    COUNT(DISTINCT user_id)
  FROM public.usage_events
  WHERE
    created_at >= date_trunc('hour', now()) - INTERVAL '1 hour'
    AND created_at < date_trunc('hour', now())
  GROUP BY tenant_id, date_trunc('day', created_at)::date
  ON CONFLICT (tenant_id, date) DO UPDATE SET
    emails_generated = usage_daily.emails_generated + EXCLUDED.emails_generated,
    signals_researched = usage_daily.signals_researched + EXCLUDED.signals_researched,
    calls_completed = usage_daily.calls_completed + EXCLUDED.calls_completed,
    tokens_in = usage_daily.tokens_in + EXCLUDED.tokens_in,
    tokens_out = usage_daily.tokens_out + EXCLUDED.tokens_out,
    active_users = GREATEST(usage_daily.active_users, EXCLUDED.active_users);
END;
$$;

CREATE OR REPLACE FUNCTION public.latency_stats(days int DEFAULT 7)
RETURNS TABLE (
  event_type text,
  ai_provider text,
  metric text,
  p50 numeric,
  p95 numeric,
  n bigint
)
LANGUAGE sql
STABLE
AS $$
  WITH src AS (
    SELECT
      e.event_type,
      COALESCE(e.ai_provider, 'n/a') AS ai_provider,
      kv.key AS metric,
      (kv.value)::numeric AS ms
    FROM public.usage_events e,
         LATERAL jsonb_each_text(e.metadata) AS kv(key, value)
    WHERE e.created_at > now() - make_interval(days => days)
      AND kv.key IN ('sttMs', 'llmTtfbMs', 'llmTotalMs', 'ttsTtfbMs', 'aiMs')
      AND kv.value ~ '^[0-9]+$'
  )
  SELECT
    src.event_type,
    src.ai_provider,
    src.metric,
    percentile_cont(0.5) WITHIN GROUP (ORDER BY src.ms) AS p50,
    percentile_cont(0.95) WITHIN GROUP (ORDER BY src.ms) AS p95,
    count(*) AS n
  FROM src
  GROUP BY 1, 2, 3
  ORDER BY 1, 3;
$$;

CREATE OR REPLACE FUNCTION public.list_research_groups(
  p_tenant_id uuid,
  p_user_id uuid,
  p_limit int,
  p_offset int
)
RETURNS TABLE (
  company text,
  run_count bigint,
  latest jsonb,
  total_groups bigint
)
LANGUAGE sql
STABLE
AS $$
  WITH grouped AS (
    SELECT
      r.*,
      COALESCE(NULLIF(r.company_key, ''), lower(r.target_company)) AS gkey
    FROM public.research_runs r
    WHERE r.tenant_id = p_tenant_id
      AND r.user_id = p_user_id
  ),
  ranked AS (
    SELECT
      g.*,
      row_number() OVER (PARTITION BY g.gkey ORDER BY g.created_at DESC, g.id) AS rn,
      count(*) OVER (PARTITION BY g.gkey) AS cnt
    FROM grouped g
  ),
  latest_rows AS (
    SELECT
      ranked.target_company AS company,
      ranked.cnt AS run_count,
      to_jsonb(ranked.*) - 'gkey' - 'rn' - 'cnt' AS latest,
      ranked.created_at
    FROM ranked
    WHERE rn = 1
  )
  SELECT
    company,
    run_count,
    latest,
    count(*) OVER () AS total_groups
  FROM latest_rows
  ORDER BY created_at DESC
  LIMIT p_limit OFFSET p_offset;
$$;
