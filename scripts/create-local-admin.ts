/** Create or reset the local Supabase super-admin defined in .env.local. */
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

const PLATFORM_TENANT_ID = "00000000-0000-0000-0000-000000000001";

function parseEnv(output: string): Record<string, string> {
  return Object.fromEntries(
    output
      .split(/\r?\n/)
      .map((line) => line.match(/^([A-Z0-9_]+)="(.*)"$/))
      .filter((match): match is RegExpMatchArray => match !== null)
      .map((match) => [match[1], match[2]]),
  );
}

function isLoopback(url: string): boolean {
  const host = new URL(url).hostname;
  return host === "127.0.0.1" || host === "localhost" || host === "::1";
}

async function main(): Promise<void> {
  const email = process.env.LOCAL_ADMIN_EMAIL;
  const password = process.env.LOCAL_ADMIN_PASSWORD;
  if (!email || !password)
    throw new Error(
      "Missing LOCAL_ADMIN_EMAIL or LOCAL_ADMIN_PASSWORD in .env.local",
    );
  const command =
    process.platform === "win32"
      ? ["cmd.exe", ["/d", "/s", "/c", "npx supabase status -o env"]]
      : ["npx", ["supabase", "status", "-o", "env"]];
  const cliEnv = parseEnv(
    execFileSync(command[0], command[1], { encoding: "utf8" }),
  );
  const url = process.env.SUPABASE_URL ?? cliEnv.API_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? cliEnv.SERVICE_ROLE_KEY;
  const anonKey = process.env.SUPABASE_ANON_KEY ?? cliEnv.ANON_KEY;
  if (!url || !serviceKey || !anonKey)
    throw new Error("Local Supabase is not running or did not return API keys");
  if (!isLoopback(url))
    throw new Error("Refusing to create an admin outside local Supabase");
  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: listed, error: listError } = await admin.auth.admin.listUsers({
    perPage: 1000,
  });
  if (listError) throw listError;
  const existing = listed.users.find(
    (user) => user.email?.toLowerCase() === email.toLowerCase(),
  );
  const authResult = existing
    ? await admin.auth.admin.updateUserById(existing.id, {
        password,
        email_confirm: true,
      })
    : await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
  if (authResult.error || !authResult.data.user)
    throw (
      authResult.error ?? new Error("Supabase did not return an admin user")
    );
  const { error: profileError } = await admin
    .from("users")
    .upsert({
      id: authResult.data.user.id,
      tenant_id: PLATFORM_TENANT_ID,
      email,
      full_name: "Local Administrator",
      role: "superadmin",
      is_active: true,
    });
  if (profileError) throw profileError;
  const browser = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: session, error: loginError } =
    await browser.auth.signInWithPassword({ email, password });
  if (loginError || !session.session)
    throw (
      loginError ?? new Error("Admin was created but password sign-in failed")
    );
  console.log(`Local super-admin is ready: ${email}`);
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
