-- Custom JWT claim hook: injects tenant_id and role into every Supabase token
-- This function is registered in supabase/config.toml under [auth.hook.custom_access_token]
-- IMPORTANT: Must grant execute to supabase_auth_admin

CREATE OR REPLACE FUNCTION public.custom_access_token_hook(event jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  claims jsonb;
  user_row public.users%ROWTYPE;
BEGIN
  -- Get the user record from our public.users table
  SELECT * INTO user_row
  FROM public.users
  WHERE id = (event ->> 'user_id')::uuid;

  claims := event -> 'claims';

  IF user_row.id IS NOT NULL THEN
    -- Inject tenant_id and role into JWT claims
    claims := jsonb_set(claims, '{tenant_id}', to_jsonb(user_row.tenant_id::text));
    claims := jsonb_set(claims, '{role}', to_jsonb(user_row.role));
    claims := jsonb_set(claims, '{user_active}', to_jsonb(user_row.is_active));
  END IF;

  -- Return modified event
  RETURN jsonb_set(event, '{claims}', claims);
END;
$$;

-- Must be owned by a superuser for SECURITY DEFINER to bypass RLS
ALTER FUNCTION public.custom_access_token_hook(jsonb) OWNER TO postgres;

-- Grant execute to supabase_auth_admin (required for the hook)
GRANT EXECUTE ON FUNCTION public.custom_access_token_hook TO supabase_auth_admin;

-- Revoke from public roles for security
REVOKE EXECUTE ON FUNCTION public.custom_access_token_hook FROM authenticated, anon, public;
