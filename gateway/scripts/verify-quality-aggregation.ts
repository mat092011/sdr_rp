/**
 * Assert the SQL fold of the generate-quality dashboard reproduces the Node one.
 *
 * `summarizeQuality`, `compareQuality` and `summarizeFeedback` are the
 * specification: they were the implementation until the route started
 * aggregating in Postgres, they are unit-tested in gateway/test, and they stay
 * exported for exactly this comparison. If the two paths disagree, the SQL is
 * wrong.
 *
 * This lives in scripts/ rather than gateway/test/ because it needs a database,
 * and the test suite is deliberately DB-free (see CLAUDE.md → Testing).
 *
 *   bun --env-file=gateway/.env gateway/scripts/verify-quality-aggregation.ts
 *
 * Seeds a disposable tenant's worth of events, compares, and cleans up after
 * itself. Exits non-zero on any mismatch.
 */
import { getDb } from '../src/lib/db.js';
import { summarizeQuality, compareQuality } from '../src/services/quality-metrics.service.js';
import { summarizeFeedback } from '../src/services/feedback.service.js';
import { aggregateQuality, aggregateFeedback } from '../src/services/quality-metrics.query.js';

const TENANT = '00000000-0000-0000-0000-0000000000fe';
const USER = '00000000-0000-0000-0000-0000000000fe';

// Odd, so the floor(n/2) window split is actually exercised: ntile(2) would put
// the extra row in the wrong half and this is the only place that shows it.
const EVENT_COUNT = 37;
const FEEDBACK_COUNT = 23;

const STATUSES = ['send', 'wrong_owner', 'capability_mismatch', 'needs_research'];
const LEVELS = ['low', 'medium', 'high'];
const FITS = ['exact', 'adjacent', 'none'];
const HARD = [['missing_recipient_name'], ['placeholder_braces', 'missing_recipient_name'], []];
const SOFT = [['unsupported_number'], [], ['stock_any_thoughts', 'assumed_manual_work']];
const ACTIONS = ['accepted', 'edited', 'discarded', 'sent', 'alternative_selected'];

/**
 * Deep, key-sorted serialisation.
 *
 * Not JSON.stringify with a replacer array — that filters nested keys too, which
 * empties every by* map on both sides and reports a match whatever the nested
 * counts are. That false positive is the reason this helper is spelled out.
 */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, canonical(v)]),
    );
  }
  return value;
}

let failures = 0;

function compare(label: string, node: unknown, sql: unknown): void {
  const a = JSON.stringify(canonical(node));
  const b = JSON.stringify(canonical(sql));
  if (a === b) {
    console.log(`  MATCH   ${label}`);
    return;
  }
  failures += 1;
  console.error(`  DIFFER  ${label}\n    node: ${a}\n    sql : ${b}`);
}

async function main(): Promise<void> {
  const db = getDb();
  const base = Date.now() - 3 * 24 * 60 * 60 * 1000;
  const since = new Date(base - 60 * 60 * 1000);

  await db.insertInto('auth_user' as never).values({
    id: USER, email: 'quality-probe@example.test', name: 'Quality probe', emailVerified: true,
  } as never).onConflict((oc) => oc.doNothing()).execute();
  await db.insertInto('tenants').values({ id: TENANT, name: 'Quality probe', slug: 'quality-probe' } as never)
    .onConflict((oc) => oc.doNothing()).execute();
  await db.insertInto('users').values({
    id: USER, tenant_id: TENANT, email: 'quality-probe@example.test', full_name: 'Quality probe', role: 'user',
  } as never).onConflict((oc) => oc.doNothing()).execute();

  for (let i = 0; i < EVENT_COUNT; i++) {
    await db.insertInto('usage_events').values({
      tenant_id: TENANT,
      user_id: USER,
      event_type: i % 5 === 0 ? 'sequence_generated' : 'email_generated',
      feature: i % 5 === 0 ? 'sequences' : 'generate',
      tokens_in: 10,
      tokens_out: 20,
      created_at: new Date(base + i * 60_000),
      metadata: JSON.stringify({
        admissionStatus: STATUSES[i % STATUSES.length],
        admissionReason: i % 3 === 0 ? 'title_mismatch' : undefined,
        evidenceLevel: LEVELS[i % LEVELS.length],
        ownerFit: i % 2 === 0 ? 'owner' : 'unknown',
        capabilityFit: FITS[i % FITS.length],
        proofFit: FITS[(i + 1) % FITS.length],
        suppressed: i % 11 === 0,
        retried: i % 4 === 0,
        signalResolved: i % 3 === 0,
        gateEnabled: i === 6,
        valid: i % 7 !== 0,
        hardViolations: HARD[i % HARD.length],
        softViolations: SOFT[i % SOFT.length],
        // A numeric key the JS `bump` ignores because it is not a string. The
        // SQL has to ignore it too, which is what the jsonb_typeof guard is for.
        emailCount: i,
      }) as never,
    } as never).execute();
  }

  for (let i = 0; i < FEEDBACK_COUNT; i++) {
    await db.insertInto('generation_feedback').values({
      tenant_id: TENANT,
      user_id: USER,
      feature: i % 4 === 0 ? 'sequences' : 'generate',
      action: ACTIONS[i % ACTIONS.length],
      edit_ratio: i % 3 === 0 ? null : (i % 10) / 10,
      admission_status: STATUSES[i % STATUSES.length],
      evidence_level: i % 4 === 0 ? null : LEVELS[i % LEVELS.length],
      created_at: new Date(base + i * 90_000),
    } as never).execute();
  }

  const eventRows = (
    await db
      .selectFrom('usage_events')
      .select(['feature', 'created_at', 'metadata'])
      .where('feature', 'in', ['generate', 'sequences'])
      .where('created_at', '>=', since)
      .where('tenant_id', '=', TENANT)
      .orderBy('created_at', 'desc')
      .execute()
  ).map((row) => ({
    feature: row.feature,
    created_at: row.created_at.toISOString(),
    metadata: row.metadata as Record<string, unknown>,
  }));

  const feedbackRows = await db
    .selectFrom('generation_feedback')
    .select(['action', 'edit_ratio', 'admission_status', 'evidence_level'])
    .where('created_at', '>=', since)
    .where('tenant_id', '=', TENANT)
    .execute();

  const nodeTrend = compareQuality(eventRows);
  const nodeFeedback = summarizeFeedback(feedbackRows);
  const sqlQuality = await aggregateQuality(db, { since, tenantId: TENANT });
  const sqlFeedback = await aggregateFeedback(db, { since, tenantId: TENANT });

  console.log(`${eventRows.length} events, ${feedbackRows.length} feedback rows\n`);
  compare('summary', summarizeQuality(eventRows), sqlQuality.summary);
  compare('trend.earlier', nodeTrend.earlier, sqlQuality.trend.earlier);
  compare('trend.later', nodeTrend.later, sqlQuality.trend.later);
  compare('trend.hardViolationDelta', nodeTrend.hardViolationDelta, sqlQuality.trend.hardViolationDelta);
  compare('rowCount', eventRows.length, sqlQuality.rowCount);

  // meanEditRatio is compared with a tolerance and everything else exactly:
  // Node sums doubles and divides, Postgres avg()s a numeric column, so the two
  // differ in the last representable digit. Both render the same percentage.
  const { meanEditRatio: nodeMean, ...nodeRest } = nodeFeedback;
  const { meanEditRatio: sqlMean, ...sqlRest } = sqlFeedback;
  compare('feedback (excluding meanEditRatio)', nodeRest, sqlRest);
  const drift = Math.abs((nodeMean ?? 0) - (sqlMean ?? 0));
  if (drift > 1e-9) {
    failures += 1;
    console.error(`  DIFFER  feedback.meanEditRatio: ${nodeMean} vs ${sqlMean}`);
  } else {
    console.log(`  MATCH   feedback.meanEditRatio (within 1e-9: ${nodeMean} vs ${sqlMean})`);
  }

  await db.deleteFrom('usage_events').where('tenant_id', '=', TENANT).execute();
  await db.deleteFrom('generation_feedback').where('tenant_id', '=', TENANT).execute();
  await db.deleteFrom('users').where('id', '=', USER).execute();
  await db.deleteFrom('tenants').where('id', '=', TENANT).execute();
  await db.deleteFrom('auth_user' as never).where('id' as never, '=', USER).execute();

  console.log(failures === 0 ? '\nSQL and Node folds agree.' : `\n${failures} mismatch(es).`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
