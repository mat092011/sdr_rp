-- Research dedup missed "McDonald's" vs "mcdonalds" and paid for the same company twice.
--
-- research_company_key() turned every non-alphanumeric character into a SPACE, so an apostrophe
-- became a word break: "McDonald's" -> "mcdonald s", "mcdonalds" -> "mcdonalds". Two keys, two
-- runs, two minutes apart, ~104 s of AI time inside a 7-day dedup window.
--
-- Apostrophes are now dropped rather than split on. Every other punctuation character still
-- becomes a space, which is what makes "Coca-Cola" and "Coca Cola" agree.
--
-- The column is rebuilt rather than left alone: CREATE OR REPLACE does not recompute a STORED
-- generated column, so every existing row would keep the old key and go on missing. Dropping the
-- column first also avoids asking Postgres to replace a function a generated column depends on.

DROP INDEX IF EXISTS public.research_runs_company_key_idx;

ALTER TABLE public.research_runs DROP COLUMN IF EXISTS company_key;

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
              regexp_replace(
                -- Two passes before the general punctuation rule, because `[^a-z0-9\s]` turns
                -- anything it does not recognise into a word break:
                --   1. accented Latin letters fold to ASCII, or "L'Oréal" becomes "lor al" while
                --      "L'Oreal" becomes "loreal" — the same miss the apostrophe caused;
                --   2. straight and curly apostrophes are dropped outright, so a possessive
                --      collapses into the bare name instead of splitting in two.
                -- Multi-character folds (ß, æ, œ) cannot go through translate(), which maps
                -- character to character, so they are spelled out first.
                translate(
                  replace(replace(replace(lower(COALESCE(name, '')), 'ß', 'ss'), 'æ', 'ae'), 'œ', 'oe'),
                  'áàâäãåéèêëíìîïóòôöõúùûüýÿñçšžłđø''’‘`´',
                  'aaaaaaeeeeiiiiooooouuuuyyncszldo'
                ),
                '[^a-z0-9\s]', ' ', 'g'
              ),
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

ALTER TABLE public.research_runs
  ADD COLUMN company_key text
    GENERATED ALWAYS AS (public.research_company_key(target_company)) STORED;

CREATE INDEX research_runs_company_key_idx
  ON public.research_runs (tenant_id, user_id, company_key, created_at DESC);
