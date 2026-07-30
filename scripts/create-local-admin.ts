/**
 * Create or reset the local super-admin defined in .env.local.
 *
 *   bun run local:admin
 *
 * Writes the three rows a login needs: the Better Auth identity (auth_user), its
 * credential (auth_account, providerId 'credential'), and the app membership row
 * (public.users) on the platform tenant.
 */
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { Client } from "pg";

const PLATFORM_TENANT_ID = "00000000-0000-0000-0000-000000000001";
// Must match BCRYPT_ROUNDS in gateway/src/lib/auth.ts, which verifies these hashes.
const BCRYPT_ROUNDS = 10;

function isLoopback(databaseUrl: string): boolean {
  const host = new URL(databaseUrl).hostname;
  return host === "127.0.0.1" || host === "localhost" || host === "::1";
}

async function main(): Promise<void> {
  const email = process.env.LOCAL_ADMIN_EMAIL;
  const password = process.env.LOCAL_ADMIN_PASSWORD;
  if (!email || !password)
    throw new Error(
      "Missing LOCAL_ADMIN_EMAIL or LOCAL_ADMIN_PASSWORD in .env.local",
    );

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl)
    throw new Error("Missing DATABASE_URL (expected in gateway/.env)");
  if (!isLoopback(databaseUrl))
    throw new Error("Refusing to create an admin outside a local database");

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();

  try {
    await client.query("BEGIN");

    // Reuse the existing id when resetting, so the app row and every tenant FK
    // that already points at this admin stay valid.
    const existing = await client.query<{ id: string }>(
      'SELECT id FROM auth_user WHERE lower("email") = lower($1)',
      [email],
    );
    const id = existing.rows[0]?.id ?? randomUUID();

    await client.query(
      `INSERT INTO auth_user ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, true, now(), now())
       ON CONFLICT ("id") DO UPDATE
         SET "email" = EXCLUDED."email", "emailVerified" = true, "updatedAt" = now()`,
      [id, "Local Administrator", email],
    );

    // auth_account has no unique key on (userId, providerId), so replace rather
    // than upsert — this is a reset, and the identity keeps its id either way.
    await client.query(
      `DELETE FROM auth_account WHERE "userId" = $1 AND "providerId" = 'credential'`,
      [id],
    );
    await client.query(
      // accountId is text and userId is uuid, so they need separate placeholders —
      // reusing one leaves Postgres unable to deduce a single type for it.
      `INSERT INTO auth_account
         ("id", "accountId", "providerId", "userId", "password", "createdAt", "updatedAt")
       VALUES ($1, $2, 'credential', $3, $4, now(), now())`,
      [randomUUID(), id, id, passwordHash],
    );

    await client.query(
      `INSERT INTO users (id, tenant_id, email, full_name, role, is_active)
       VALUES ($1, $2, $3, 'Local Administrator', 'superadmin', true)
       ON CONFLICT (id) DO UPDATE
         SET tenant_id = EXCLUDED.tenant_id,
             email = EXCLUDED.email,
             role = 'superadmin',
             is_active = true`,
      [id, PLATFORM_TENANT_ID, email],
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }

  console.log(`Local super-admin is ready: ${email}`);
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
