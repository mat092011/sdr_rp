import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Client } from 'pg';

const MIGRATIONS_DIR = resolve(import.meta.dir, '..', 'db', 'migrations');
const SEED_FILE = resolve(import.meta.dir, '..', 'db', 'seed.sql');

interface AppliedMigration {
  version: string;
  checksum: string;
}

function checksum(contents: string): string {
  return createHash('sha256').update(contents).digest('hex');
}

function validateReset(databaseUrl: string): void {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('--reset is disabled when NODE_ENV=production.');
  }

  let hostname: string;
  try {
    hostname = new URL(databaseUrl).hostname;
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL URL.');
  }

  if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
    throw new Error(
      `--reset is only allowed for localhost or 127.0.0.1 databases (received host "${hostname}").`,
    );
  }
}

async function ensureMigrationsTable(client: Client): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version text PRIMARY KEY,
      checksum text NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);
}

async function resetDatabase(client: Client): Promise<void> {
  await client.query('BEGIN');
  try {
    await client.query('DROP SCHEMA public CASCADE');
    await client.query('CREATE SCHEMA public');
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function runSeed(client: Client): Promise<void> {
  const sql = await readFile(SEED_FILE, 'utf8');

  await client.query('BEGIN');
  try {
    await client.query(sql);
    await client.query('COMMIT');
    console.log('Seeded db/seed.sql');
  } catch (error) {
    await client.query('ROLLBACK');
    throw new Error(`Failed to apply db/seed.sql: ${(error as Error).message}`, { cause: error });
  }
}

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required. Set it to the target PostgreSQL connection URL.');
  }

  const args = new Set(process.argv.slice(2));
  const unknownArgs = [...args].filter((arg) => arg !== '--reset' && arg !== '--seed');
  if (unknownArgs.length > 0) {
    throw new Error(`Unknown argument${unknownArgs.length === 1 ? '' : 's'}: ${unknownArgs.join(', ')}`);
  }

  const shouldReset = args.has('--reset');
  const shouldSeed = args.has('--seed');

  if (shouldReset) {
    validateReset(databaseUrl);
  }

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();

  try {
    if (shouldReset) {
      await resetDatabase(client);
      console.log('Reset schema public');
    }

    await ensureMigrationsTable(client);

    const migrationFiles = (await readdir(MIGRATIONS_DIR))
      .filter((filename) => filename.endsWith('.sql'))
      .sort((left, right) => left.localeCompare(right));

    const fileContents = new Map<string, string>();
    const fileChecksums = new Map<string, string>();
    for (const filename of migrationFiles) {
      const contents = await readFile(resolve(MIGRATIONS_DIR, filename), 'utf8');
      fileContents.set(filename, contents);
      fileChecksums.set(filename, checksum(contents));
    }

    const appliedResult = await client.query<AppliedMigration>(
      'SELECT version, checksum FROM schema_migrations ORDER BY version',
    );
    const applied = new Map(appliedResult.rows.map((row) => [row.version, row.checksum]));

    for (const [version, appliedChecksum] of applied) {
      const currentChecksum = fileChecksums.get(version);
      if (!currentChecksum) {
        throw new Error(`Applied migration file is missing: ${version}`);
      }
      if (currentChecksum !== appliedChecksum) {
        throw new Error(`Checksum mismatch for already-applied migration: ${version}`);
      }
    }

    let appliedCount = 0;
    for (const filename of migrationFiles) {
      if (applied.has(filename)) {
        continue;
      }

      const sql = fileContents.get(filename);
      const fileChecksum = fileChecksums.get(filename);
      if (sql === undefined || fileChecksum === undefined) {
        throw new Error(`Could not load migration: ${filename}`);
      }

      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(
          'INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)',
          [filename, fileChecksum],
        );
        await client.query('COMMIT');
        console.log(`Applied ${filename}`);
        appliedCount += 1;
      } catch (error) {
        await client.query('ROLLBACK');
        throw new Error(`Failed to apply ${filename}: ${(error as Error).message}`, { cause: error });
      }
    }

    if (appliedCount === 0) {
      console.log('No pending migrations.');
    }

    if (shouldSeed) {
      await runSeed(client);
    }
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[db:migrate] ${message}`);
  process.exitCode = 1;
});
