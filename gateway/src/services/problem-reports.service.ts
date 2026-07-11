import { supabaseAdmin } from '../lib/supabase.js';

const BUCKET = 'problem-screenshots';
const SIGNED_URL_TTL = 3600; // 1 hour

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
    createdAt: row.created_at as string,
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
  const { data, error } = await supabaseAdmin
    .from('problem_reports')
    .insert({
      tenant_id: params.tenantId,
      user_id: params.userId,
      category: params.category,
      description: params.description,
      page_url: params.pageUrl,
      metadata: params.metadata,
    })
    .select('id')
    .single();

  if (error) throw error;
  return { id: data.id as string };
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

  const { error: uploadError } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(path, buffer, { contentType, upsert: true });

  if (uploadError) {
    console.error('[problem-reports] screenshot upload failed:', uploadError.message);
    return;
  }

  const { error: patchError } = await supabaseAdmin
    .from('problem_reports')
    .update({ screenshot_path: path })
    .eq('id', reportId);

  if (patchError) {
    console.error('[problem-reports] screenshot_path patch failed:', patchError.message);
  }
}

export async function listProblemReports(options: {
  page: number;
  limit: number;
}): Promise<{ data: ProblemReport[]; total: number; page: number; limit: number }> {
  const page = Math.max(1, options.page);
  const limit = Math.min(100, Math.max(1, options.limit));
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  const { data, error, count } = await supabaseAdmin
    .from('problem_reports')
    .select('*, users(email, full_name), tenants(name)', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) throw error;

  const reports = (data ?? []).map((r) => mapRow(r as Record<string, unknown>));

  // Generate signed URLs for the screenshots on this page only (one batched call).
  const paths = reports.map((r) => r.screenshotPath).filter((p): p is string => !!p);
  if (paths.length > 0) {
    const { data: signed } = await supabaseAdmin.storage
      .from(BUCKET)
      .createSignedUrls(paths, SIGNED_URL_TTL);
    const urlByPath = new Map<string, string>();
    for (const s of signed ?? []) {
      if (s.path && s.signedUrl) urlByPath.set(s.path, s.signedUrl);
    }
    for (const r of reports) {
      if (r.screenshotPath) r.screenshotUrl = urlByPath.get(r.screenshotPath) ?? null;
    }
  }

  return { data: reports, total: count ?? 0, page, limit };
}

export async function deleteProblemReport(id: string): Promise<void> {
  const { data, error: fetchError } = await supabaseAdmin
    .from('problem_reports')
    .select('screenshot_path')
    .eq('id', id)
    .single();

  if (fetchError || !data) return; // already gone

  const path = data.screenshot_path as string | null;
  if (path) {
    const { error: removeError } = await supabaseAdmin.storage.from(BUCKET).remove([path]);
    if (removeError) {
      console.error('[problem-reports] screenshot remove failed:', removeError.message);
    }
  }

  const { error } = await supabaseAdmin.from('problem_reports').delete().eq('id', id);
  if (error) throw error;
}
