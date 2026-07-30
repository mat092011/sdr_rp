import { getDb, json } from '../lib/db.js';
import { removeScreenshot, saveScreenshot, signScreenshotUrl } from './storage.service.js';

export type ProblemCategory = 'technical' | 'ai_behavior' | 'visual' | 'language';

export interface ProblemReport {
  id: string;
  tenantId: string;
  userId: string;
  category: ProblemCategory;
  description: string;
  screenshotPath: string | null;
  pageUrl: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  // Joined / derived (list view only):
  userEmail: string | null;
  userName: string | null;
  tenantName: string | null;
  screenshotUrl: string | null;
}

function mapRow(row: Record<string, unknown>): ProblemReport {
  const userRel = row.users as { email?: string; full_name?: string } | null;
  const tenantRel = row.tenants as { name?: string } | null;
  return {
    id: row.id as string,
    tenantId: row.tenant_id as string,
    userId: row.user_id as string,
    category: row.category as ProblemCategory,
    description: row.description as string,
    screenshotPath: (row.screenshot_path as string | null) ?? null,
    pageUrl: (row.page_url as string | null) ?? null,
    metadata: (row.metadata as Record<string, unknown> | null) ?? null,
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : (row.created_at as string),
    userEmail: userRel?.email ?? null,
    userName: userRel?.full_name ?? null,
    tenantName: tenantRel?.name ?? null,
    screenshotUrl: null,
  };
}

export async function createProblemReport(params: {
  tenantId: string;
  userId: string;
  category: ProblemCategory;
  description: string;
  pageUrl: string | null;
  metadata: Record<string, unknown> | null;
}): Promise<{ id: string }> {
  const row = await getDb()
    .insertInto('problem_reports')
    .values({
      tenant_id: params.tenantId,
      user_id: params.userId,
      category: params.category,
      description: params.description,
      page_url: params.pageUrl,
      metadata: params.metadata === null ? null : json(params.metadata),
    })
    .returning('id')
    .executeTakeFirstOrThrow();

  return { id: row.id };
}

/**
 * Uploads a screenshot for an existing report and patches its screenshot_path.
 * Never throws on storage failure — a report without a screenshot is still valid.
 */
export async function attachScreenshot(
  tenantId: string,
  reportId: string,
  buffer: Buffer,
  contentType: string,
): Promise<void> {
  const ext = contentType.includes('png') ? 'png' : 'jpg';
  const path = `${tenantId}/${reportId}.${ext}`;

  try {
    await saveScreenshot(path, buffer);
  } catch (error) {
    console.error('[problem-reports] screenshot upload failed:', (error as Error).message);
    return;
  }

  try {
    await getDb()
      .updateTable('problem_reports')
      .set({ screenshot_path: path })
      .where('id', '=', reportId)
      .execute();
  } catch (error) {
    console.error('[problem-reports] screenshot_path patch failed:', (error as Error).message);
  }
}

export async function listProblemReports(options: {
  page: number;
  limit: number;
}): Promise<{ data: ProblemReport[]; total: number; page: number; limit: number }> {
  const page = Math.max(1, options.page);
  const limit = Math.min(100, Math.max(1, options.limit));
  const offset = (page - 1) * limit;
  const db = getDb();

  const [rows, totalRow] = await Promise.all([
    db
      .selectFrom('problem_reports')
      // Replaces PostgREST's `users(email, full_name), tenants(name)` embeddings.
      .leftJoin('users', 'users.id', 'problem_reports.user_id')
      .leftJoin('tenants', 'tenants.id', 'problem_reports.tenant_id')
      .selectAll('problem_reports')
      .select([
        'users.email as joined_user_email',
        'users.full_name as joined_user_name',
        'tenants.name as joined_tenant_name',
      ])
      .orderBy('problem_reports.created_at', 'desc')
      .limit(limit)
      .offset(offset)
      .execute(),
    db
      .selectFrom('problem_reports')
      .select((eb) => eb.fn.countAll().as('count'))
      .executeTakeFirstOrThrow(),
  ]);

  const reports = rows.map((row) => {
    const report = mapRow({
      ...row,
      users: { email: row.joined_user_email, full_name: row.joined_user_name },
      tenants: { name: row.joined_tenant_name },
    } as unknown as Record<string, unknown>);

    // Signed local URL, replacing Supabase's createSignedUrls batch.
    report.screenshotUrl = report.screenshotPath ? signScreenshotUrl(report.screenshotPath) : null;
    return report;
  });

  return { data: reports, total: Number(totalRow.count), page, limit };
}

export async function deleteProblemReport(id: string): Promise<void> {
  const db = getDb();

  const row = await db
    .selectFrom('problem_reports')
    .select('screenshot_path')
    .where('id', '=', id)
    .executeTakeFirst()
    .catch(() => undefined);

  if (!row) return; // already gone

  if (row.screenshot_path) {
    try {
      await removeScreenshot(row.screenshot_path);
    } catch (error) {
      console.error('[problem-reports] screenshot remove failed:', (error as Error).message);
    }
  }

  await db.deleteFrom('problem_reports').where('id', '=', id).execute();
}
