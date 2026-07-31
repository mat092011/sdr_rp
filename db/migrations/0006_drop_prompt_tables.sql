-- Drop the prompt tables. Prompts moved to the sdr_rp_prompts repo and deploy on their own
-- pipeline; the gateway reads them from PROMPTS_DIR (falling back to the copy compiled into the
-- build) and has not touched these tables since that shipped.
--
-- Safe to run because:
--   * every global row was exported to sdr_rp_prompts and is under version control there
--   * train_prompts had ZERO rows with a tenant_id, and tenant_prompt_defaults was empty, so the
--     removed per-tenant override feature never held customer data
--   * an archive of both was taken before this migration
--
-- Irreversible: recovering the text means checking it out of the prompts repo, not the database.

DROP TABLE IF EXISTS public.tenant_prompt_defaults;
DROP TABLE IF EXISTS public.train_prompts;
DROP TABLE IF EXISTS public.ai_prompts;
