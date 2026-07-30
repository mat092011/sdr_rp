/**
 * One-shot import of Supabase Auth identities into Better Auth's tables.
 *
 *   SOURCE_DB_URL=<supabase postgres url> DATABASE_URL=<target> bun scripts/import-supabase-auth.ts
 *
 * Supabase GoTrue stores bcrypt hashes and the gateway verifies with bcrypt, so the
 * hashes move across untouched and every existing password keeps working.
 *
 * Idempotent: re-running skips rows that already exist. Never logs a password hash.
 */
import { Client } from 'pg';

interface LegacyUser {
  id: string;
  email: string | null;
  encrypted_password: string | null;
  email_confirmed_at: Date | null;
  created_at: Date | null;
  full_name: string | null;
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

async function main(): Promise<void> {
  const sourceUrl = requireEnv('SOURCE_DB_URL');
  const targetUrl = requireEnv('DATABASE_URL');

  const source = new Client({ connectionString: sourceUrl });
  const target = new Client({ connectionString: targetUrl });
  await source.connect();
  await target.connect();

  try {
    const { rows } = await source.query<LegacyUser>(`
      SELECT id,
             email,
             encrypted_password,
             email_confirmed_at,
             created_at,
             COALESCE(raw_user_meta_data ->> 'full_name', '') AS full_name
      FROM auth.users
      WHERE deleted_at IS NULL
      ORDER BY created_at
    `);
    console.log(`Found ${rows.length} Supabase auth users`);

    let users = 0;
    let credentials = 0;
    let skippedNoEmail = 0;
    let skippedNoPassword = 0;

    for (const row of rows) {
      if (!row.email) {
        skippedNoEmail += 1;
        continue;
      }

      const name = row.full_name?.trim() || row.email;
      const createdAt = row.created_at ?? new Date();

      const inserted = await target.query(
        `INSERT INTO auth_user ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $5)
         ON CONFLICT ("id") DO NOTHING`,
        [row.id, name, row.email, row.email_confirmed_at !== null, createdAt],
      );
      users += inserted.rowCount ?? 0;

      // No password (invited but never accepted, or OAuth-only) — the identity still
      // imports so the invite/reset flow can complete; there is just no credential.
      if (!row.encrypted_password) {
        skippedNoPassword += 1;
        continue;
      }

      const account = await target.query(
        `INSERT INTO auth_account
           ("accountId", "providerId", "userId", "password", "createdAt", "updatedAt")
         SELECT $1, 'credential', $2, $3, $4, $4
         WHERE NOT EXISTS (
           SELECT 1 FROM auth_account WHERE "userId" = $2 AND "providerId" = 'credential'
         )`,
        [row.id, row.id, row.encrypted_password, createdAt],
      );
      credentials += account.rowCount ?? 0;
    }

    // public.users.id -> auth_user.id was added NOT VALID because the app rows existed
    // before their identities did. With the import done it can be proven.
    const orphans = await target.query<{ count: string }>(
      `SELECT count(*) AS count
       FROM users u LEFT JOIN auth_user a ON a.id = u.id
       WHERE a.id IS NULL`,
    );
    const orphanCount = Number(orphans.rows[0]?.count ?? 0);

    if (orphanCount === 0) {
      await target.query('ALTER TABLE public.users VALIDATE CONSTRAINT users_id_auth_user_fk');
      console.log('users_id_auth_user_fk validated');
    } else {
      console.warn(
        `WARNING: ${orphanCount} public.users rows have no auth_user row; leaving users_id_auth_user_fk unvalidated`,
      );
    }

    console.log(
      `Imported ${users} identities and ${credentials} credentials ` +
        `(skipped ${skippedNoEmail} without email, ${skippedNoPassword} without password)`,
    );
  } finally {
    await source.end();
    await target.end();
  }
}

main().catch((error: unknown) => {
  console.error(`[import-supabase-auth] ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
