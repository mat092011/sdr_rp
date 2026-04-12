-- Allow the auth hook to read public.users to inject tenant_id and role into JWTs
GRANT USAGE ON SCHEMA public TO supabase_auth_admin;
GRANT SELECT ON TABLE public.users TO supabase_auth_admin;
