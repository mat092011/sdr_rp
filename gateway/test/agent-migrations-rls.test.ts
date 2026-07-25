import { expect, test, beforeAll } from 'bun:test';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Executes the Agent Creator migrations (0044–0047) against a real (WASM)
// Postgres and asserts the load-bearing invariants: the atomic cross-agent lock
// + cooldown, and per-tenant RLS isolation on the new tables. This validates
// the SQL + plpgsql + RLS policies — the parts unit tests and typecheck can't.
//
// Supabase provides auth.jwt() and the base tables at runtime; here they are
// stubbed minimally so the migrations apply in isolation.

const MIG = join(import.meta.dir, '..', '..', 'supabase', 'migrations');
const RLS_TABLES = [
  'lead_ledger', 'agent_activity_log', 'sequence_steps', 'lead_sequence_state',
  'content_qa_samples', 'outbound_messages', 'reply_events',
];

let db: PGlite;
let tenantA: string;
let agent1: string;
let agent2: string;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE SCHEMA IF NOT EXISTS auth;
    -- Supabase reads the JWT from the request.jwt.claims GUC; mirror that so the
    -- RLS policies (auth.jwt() ->> 'tenant_id') are testable.
    CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
      SELECT coalesce(current_setting('request.jwt.claims', true), '{}')::jsonb $$;
    CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT gen_random_uuid() $$;
    CREATE TABLE tenants (id uuid PRIMARY KEY DEFAULT gen_random_uuid());
    CREATE TABLE users (id uuid PRIMARY KEY DEFAULT gen_random_uuid());
    CREATE TABLE campaigns (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE);
    CREATE TABLE research_runs (id uuid PRIMARY KEY DEFAULT gen_random_uuid());
    CREATE TABLE campaign_leads (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid);
    CREATE TABLE campaign_emails (id uuid PRIMARY KEY DEFAULT gen_random_uuid());
    -- ai_prompts stub: 0050 seeds a teleprompter prompt via ON CONFLICT(prompt_key).
    CREATE TABLE ai_prompts (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      category text NOT NULL,
      prompt_key text NOT NULL UNIQUE,
      prompt_text text NOT NULL,
      description text,
      updated_at timestamptz NOT NULL DEFAULT now()
    );
  `);
  for (const n of ['0044_agent_creator_foundation', '0045_agent_sequence_engine', '0046_agent_content_qa', '0047_agent_sending_replies', '0048_campaign_leads_email', '0049_user_mailboxes', '0050_teleprompter', '0051_suppressions']) {
    await db.exec(readFileSync(join(MIG, `${n}.sql`), 'utf8'));
  }
  tenantA = (await db.query<{ id: string }>(`INSERT INTO tenants DEFAULT VALUES RETURNING id`)).rows[0].id;
  agent1 = (await db.query<{ id: string }>(`INSERT INTO campaigns (tenant_id) VALUES ($1) RETURNING id`, [tenantA])).rows[0].id;
  agent2 = (await db.query<{ id: string }>(`INSERT INTO campaigns (tenant_id) VALUES ($1) RETURNING id`, [tenantA])).rows[0].id;
});

test('migrations seed the 9 signal-based segment types', async () => {
  const r = await db.query<{ n: number }>(`SELECT count(*)::int n FROM segment_types`);
  expect(r.rows[0].n).toBe(9);
});

test('claim_lead: first claim wins, second agent is blocked while active', async () => {
  const KEY = 'apollo:p1';
  const first = await db.query<{ active_agent_id: string }>(`SELECT active_agent_id FROM claim_lead($1,$2,$3)`, [tenantA, agent1, KEY]);
  expect(first.rows[0]?.active_agent_id).toBe(agent1);
  const second = await db.query(`SELECT active_agent_id FROM claim_lead($1,$2,$3)`, [tenantA, agent2, KEY]);
  expect(second.rows.length === 0 || second.rows[0].active_agent_id == null).toBe(true);
});

test('claim_lead: cooldown blocks immediate re-claim, then allows it after release with 0 days', async () => {
  const KEY = 'apollo:p2';
  await db.query(`SELECT active_agent_id FROM claim_lead($1,$2,$3)`, [tenantA, agent1, KEY]);
  await db.query(`SELECT release_lead($1,$2,$3)`, [tenantA, KEY, 14]);
  const blocked = await db.query(`SELECT active_agent_id FROM claim_lead($1,$2,$3)`, [tenantA, agent2, KEY]);
  expect(blocked.rows.length === 0 || blocked.rows[0].active_agent_id == null).toBe(true);
  await db.query(`SELECT release_lead($1,$2,$3)`, [tenantA, KEY, 0]);
  const ok = await db.query<{ active_agent_id: string }>(`SELECT active_agent_id FROM claim_lead($1,$2,$3)`, [tenantA, agent2, KEY]);
  expect(ok.rows[0]?.active_agent_id).toBe(agent2);
});

test('RLS isolates rows by tenant for a JWT-scoped client', async () => {
  const tenantB = (await db.query<{ id: string }>(`INSERT INTO tenants DEFAULT VALUES RETURNING id`)).rows[0].id;
  await db.query(`INSERT INTO agent_activity_log (tenant_id, activity_type) VALUES ($1,'a'),($2,'b')`, [tenantA, tenantB]);

  await db.exec(`
    DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='rls_client') THEN CREATE ROLE rls_client NOLOGIN; END IF; END $$;
    GRANT USAGE ON SCHEMA public, auth TO rls_client;
    GRANT SELECT ON ${RLS_TABLES.join(', ')} TO rls_client;
  `);
  for (const tbl of RLS_TABLES) await db.exec(`ALTER TABLE ${tbl} FORCE ROW LEVEL SECURITY;`);

  await db.exec(`SET ROLE rls_client`);
  await db.exec(`SET request.jwt.claims = '{"tenant_id":"${tenantA}"}'`);
  const visible = await db.query<{ tenant_id: string }>(`SELECT tenant_id FROM agent_activity_log`);
  await db.exec(`RESET request.jwt.claims`);
  await db.exec(`RESET ROLE`);

  expect(visible.rows.length).toBe(1);
  expect(visible.rows[0].tenant_id).toBe(tenantA);
});
