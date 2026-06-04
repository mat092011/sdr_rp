-- Standalone research history. Every /ai/research result is persisted here
-- (in addition to campaign_research when a campaignId is present), enabling a
-- history view and short-window de-duplication to avoid repeat AI spend.
CREATE TABLE IF NOT EXISTS research_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_company text NOT NULL,
  prospect_url text,
  prospect_name text,
  overview text,
  outreach_angle text,
  signals jsonb NOT NULL DEFAULT '[]',
  sources jsonb NOT NULL DEFAULT '[]',
  campaign_id uuid REFERENCES campaigns(id) ON DELETE SET NULL,
  model text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX research_runs_tenant_user_idx
  ON research_runs (tenant_id, user_id, created_at DESC);

-- Dedup lookup: most recent run for a given company within a tenant.
CREATE INDEX research_runs_company_idx
  ON research_runs (tenant_id, lower(target_company), created_at DESC);

ALTER TABLE research_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_own_research_runs"
  ON research_runs FOR ALL
  USING (tenant_id = (auth.jwt() ->> 'tenant_id')::uuid);

-- ──────────────────────────────────────────────────────────────────────────
-- Web-grounded research prompts: the model must now use web_search and cite
-- real sources, never fabricate signals. Adds per-signal sources + asOf date.
-- ──────────────────────────────────────────────────────────────────────────

UPDATE ai_prompts SET
  prompt_text = $p$You are a B2B sales intelligence analyst with live web search access. Use web search to find real, recent, verifiable sales signals about the target company — funding rounds, hiring pushes, expansions, product launches, leadership changes, layoffs, competitive moves. Only report a signal if you found a credible web source for it; cite that source. NEVER invent or guess signals. If you cannot find evidence, return fewer (or zero) signals rather than fabricating. Return structured JSON only.$p$,
  updated_at = now()
WHERE prompt_key = 'research_system';

UPDATE ai_prompts SET
  prompt_text = $p$Research this prospect for B2B outreach. Search the web for current, verifiable information:
{{context}}

Return a JSON object with this exact structure:
{
  "company": "company name",
  "signals": [
    {
      "type": "one of: hiring | funding | expansion | new_product | leadership_change | layoffs | competitive | other",
      "strength": "strong|medium|weak",
      "summary": "one sentence describing the signal",
      "suggestedFramework": "A|B|C|D",
      "relevance": "why this signal matters for outreach",
      "sources": [ { "title": "source title", "url": "https://..." } ]
    }
  ],
  "companyOverview": "2-3 sentence company description",
  "outreachAngle": "best overall angle for cold outreach",
  "asOf": "YYYY-MM-DD date this research reflects"
}

Include up to 6 signals, only ones backed by a real source you found. Each signal MUST include at least one real source URL. Be specific and actionable. Return only valid JSON, no markdown, no code fences.$p$,
  updated_at = now()
WHERE prompt_key = 'research_user_template';
