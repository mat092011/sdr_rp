import { Kysely, PostgresDialect, sql, type RawBuilder } from 'kysely';
import pg, { Pool } from 'pg';
import { config } from '../config.js';
import type { DB } from '../types/db.js';

// node-postgres turns `date` columns into JS Date objects at local midnight, which
// both shifts the day across timezones and serialises as a full ISO timestamp.
// PostgREST returned plain 'YYYY-MM-DD' strings, and usage_daily.date /
// research_runs.as_of are part of the API contract, so keep them as strings.
pg.types.setTypeParser(pg.types.builtins.DATE, (value: string) => value);

// The self-hosted Postgres connection. DATABASE_URL is still optional at this stage of the
// Supabase migration, so the pool is built on first use rather than at import time —
// environments that have not been given the variable yet keep booting normally.
let pool: Pool | undefined;
let db: Kysely<DB> | undefined;

export function getPool(): Pool {
  if (!pool) {
    if (!config.DATABASE_URL) {
      throw new Error('DATABASE_URL is not set — the gateway cannot reach the self-hosted database');
    }
    pool = new Pool({ connectionString: config.DATABASE_URL, max: 10 });
  }
  return pool;
}

export function getDb(): Kysely<DB> {
  if (!db) {
    db = new Kysely<DB>({ dialect: new PostgresDialect({ pool: getPool() }) });
  }
  return db;
}

/**
 * Bind a value to a jsonb column.
 *
 * Required for every jsonb write: node-postgres serialises a JS array as a
 * Postgres *array literal* (`{...}`), not JSON. That makes `[{a:1}]` a syntax
 * error and — worse — silently turns `[]` into the empty JSON *object* `{}`.
 * Stringifying and casting explicitly keeps arrays as arrays.
 */
// T is inferred from the target column, not the argument, so the result slots
// into any jsonb column without a cast at the call site.
export function json<T>(value: unknown): RawBuilder<T> {
  return sql<T>`${JSON.stringify(value)}::jsonb`;
}

export async function closeDb(): Promise<void> {
  if (!db) return;
  // Kysely.destroy() ends the underlying pool too.
  await db.destroy();
  db = undefined;
  pool = undefined;
}
