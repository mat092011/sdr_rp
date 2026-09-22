/**
 * Applies `db/seed-dev.sql` — the Super Admin fixtures.
 *
 *   bun run db:fixtures
 *
 * A script rather than a flag on `migrate.ts` so it can never ride along with a
 * deploy: the deploy workflows call `migrate.ts` directly, and nothing calls
 * this. It also refuses to run against anything but a loopback database, the
 * same guard `create-local-admin.ts` uses, because these rows are obviously fake
 * and must never appear in a tenant's list.
 */
import { readFile } from 'node:fs/promises';
import { Client } from 'pg';

const SEED_FILE = new URL('../db/seed-dev.sql', import.meta.url).pathname;

function isLoopback(databaseUrl: string): boolean {
  const host = new URL(databaseUrl).hostname;
  return host === '127.0.0.1' || host === 'localhost' || host === '::1';
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('Missing DATABASE_URL (expected in gateway/.env)');
if (!isLoopback(databaseUrl)) throw new Error('Refusing to seed fixtures outside a local database');

const sql = await readFile(SEED_FILE, 'utf8');
const client = new Client({ connectionString: databaseUrl });
await client.connect();
try {
  await client.query('BEGIN');
  await client.query(sql);
  await client.query('COMMIT');
  const { rows } = await client.query<{
    tenants: string; users: string; reports: string; leads: string; signups: string;
    quality: string; feedback: string;
  }>(
    `SELECT (SELECT count(*) FROM tenants)           AS tenants,
            (SELECT count(*) FROM users)             AS users,
            (SELECT count(*) FROM problem_reports)   AS reports,
            (SELECT count(*) FROM lead_applications) AS leads,
            (SELECT count(*) FROM demo_signups)      AS signups,
            (SELECT count(*) FROM usage_events
               WHERE feature IN ('generate', 'sequences'))  AS quality,
            (SELECT count(*) FROM generation_feedback)       AS feedback`,
  );
  const { tenants, users, reports, leads, signups, quality, feedback } = rows[0]!;
  console.log(
    `Fixtures applied — ${tenants} tenants, ${users} users, ${reports} problem reports, ` +
      `${leads} lead applications, ${signups} demo signups, ${quality} generation events, ` +
      `${feedback} feedback rows.`,
  );
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  await client.end();
}
