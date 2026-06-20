-- P6: push research-history grouping from the gateway (load 200 rows + group in
-- JS) into SQL. Adds a normalized company key + an RPC that groups with window
-- functions, removing the in-memory 200-row cap.

-- ──────────────────────────────────────────────────────────────────────────
-- Normalized company key. Mirrors the JS `fuzzyCompanyKey` in
-- services/research.service.ts: lowercase, strip non-alphanumerics to spaces,
-- drop legal-suffix / generic noise tokens, collapse whitespace. IMMUTABLE so
-- it can back a STORED generated column.
-- ──────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION research_company_key(name text)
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

-- STORED generated column → existing rows are backfilled automatically on ADD,
-- future inserts populate it with no application change.
ALTER TABLE research_runs
  ADD COLUMN company_key text
  GENERATED ALWAYS AS (research_company_key(target_company)) STORED;

CREATE INDEX research_runs_company_key_idx
  ON research_runs (tenant_id, user_id, company_key, created_at DESC);

-- ──────────────────────────────────────────────────────────────────────────
-- Group a user's research runs by fuzzy company, newest first, with run count
-- and the latest run per group (as jsonb). `total_groups` is the full group
-- count (window evaluated before LIMIT) for pagination. Empty key falls back to
-- lower(target_company), matching the old JS `|| targetCompany.toLowerCase()`.
-- ──────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION list_research_groups(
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
    FROM research_runs r
    WHERE r.tenant_id = p_tenant_id
      AND r.user_id = p_user_id
  ),
  ranked AS (
    SELECT
      g.*,
      row_number() OVER (PARTITION BY g.gkey ORDER BY g.created_at DESC, g.id) AS rn,
      count(*)     OVER (PARTITION BY g.gkey) AS cnt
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
