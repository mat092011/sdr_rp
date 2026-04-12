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
  SELECT * INTO user_row
  FROM public.users
  WHERE id = (event ->> 'user_id')::uuid;

  claims := event -> 'claims';

  IF user_row.id IS NOT NULL THEN
    claims := jsonb_set(claims, '{tenant_id}', to_jsonb(user_row.tenant_id::text));
    claims := jsonb_set(claims, '{role}', to_jsonb(user_row.role));
    claims := jsonb_set(claims, '{user_active}', to_jsonb(user_row.is_active));
  END IF;

  RETURN jsonb_set(event, '{claims}', claims);
END;
$$;

-- Must be owned by a superuser for SECURITY DEFINER to bypass RLS
ALTER FUNCTION public.custom_access_token_hook(jsonb) OWNER TO postgres;

GRANT EXECUTE ON FUNCTION public.custom_access_token_hook TO supabase_auth_admin;
REVOKE EXECUTE ON FUNCTION public.custom_access_token_hook FROM authenticated, anon, public;