-- LinkedIn profile enrichment for /ai/research.
--
-- prospect_profiles caches what a licensed data provider (Apollo) returned for a
-- LinkedIn URL. Every lookup spends the tenant's own Apollo credits, so the cache
-- is a cost control, not just a latency one — hence the per-tenant unique index
-- on the normalized URL rather than a plain log table.
--
-- research_runs.prospect_profile stores the snapshot that was actually fed to the
-- model, so replaying a cached run (or reopening it from history) shows the same
-- profile without touching Apollo again.

CREATE TABLE public.prospect_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  linkedin_url text NOT NULL,
  kind text NOT NULL
    CONSTRAINT prospect_profiles_kind_check CHECK (kind IN ('person', 'company')),
  provider text NOT NULL DEFAULT 'apollo',
  -- Both nullable: a /company/ URL resolves an organization and no person, and Apollo
  -- knows people whose organization it cannot enrich.
  person jsonb,
  organization jsonb,
  fetched_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX prospect_profiles_tenant_url_uniq
  ON public.prospect_profiles (tenant_id, linkedin_url);

ALTER TABLE public.research_runs ADD COLUMN prospect_profile jsonb;
