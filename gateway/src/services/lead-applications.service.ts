import { getDb } from '../lib/db.js';
import type { LeadStatus, LeadTeamSize } from '../types/db.js';

export type { LeadStatus, LeadTeamSize };

export interface LeadApplication {
  id: string;
  fullName: string;
  email: string;
  company: string;
  teamSize: LeadTeamSize;
  phone: string | null;
  message: string;
  locale: string | null;
  pageUrl: string | null;
  status: LeadStatus;
  createdAt: string;
}

function mapRow(row: Record<string, unknown>): LeadApplication {
  return {
    id: row.id as string,
    fullName: row.full_name as string,
    email: row.email as string,
    company: row.company as string,
    teamSize: row.team_size as LeadTeamSize,
    phone: (row.phone as string | null) ?? null,
    message: row.message as string,
    locale: (row.locale as string | null) ?? null,
    pageUrl: (row.page_url as string | null) ?? null,
    status: row.status as LeadStatus,
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : (row.created_at as string),
  };
}

export async function createLeadApplication(params: {
  fullName: string;
  email: string;
  company: string;
  teamSize: LeadTeamSize;
  phone: string | null;
  message: string;
  locale: string | null;
  pageUrl: string | null;
  sourceIp: string | null;
  // Set only by POST /demo/contact-sales, which knows which demo account asked.
  // The public marketing form has no session and leaves it null.
  demoSignupId?: string | null;
}): Promise<LeadApplication> {
  const row = await getDb()
    .insertInto('lead_applications')
    .values({
      full_name: params.fullName,
      email: params.email,
      company: params.company,
      team_size: params.teamSize,
      phone: params.phone,
      message: params.message,
      locale: params.locale,
      page_url: params.pageUrl,
      source_ip: params.sourceIp,
      demo_signup_id: params.demoSignupId ?? null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  return mapRow(row as unknown as Record<string, unknown>);
}

export async function listLeadApplications(options: {
  page: number;
  limit: number;
}): Promise<{ data: LeadApplication[]; total: number; page: number; limit: number }> {
  const page = Math.max(1, options.page);
  const limit = Math.min(100, Math.max(1, options.limit));
  const db = getDb();

  const [rows, totalRow] = await Promise.all([
    db
      .selectFrom('lead_applications')
      .selectAll()
      .orderBy('created_at', 'desc')
      .limit(limit)
      .offset((page - 1) * limit)
      .execute(),
    db
      .selectFrom('lead_applications')
      .select((eb) => eb.fn.countAll().as('count'))
      .executeTakeFirstOrThrow(),
  ]);

  return {
    data: rows.map((row) => mapRow(row as unknown as Record<string, unknown>)),
    total: Number(totalRow.count),
    page,
    limit,
  };
}

/** Returns undefined when the row is gone, so the route can answer 404. */
export async function updateLeadApplicationStatus(
  id: string,
  status: LeadStatus,
): Promise<LeadApplication | undefined> {
  const row = await getDb()
    .updateTable('lead_applications')
    .set({ status })
    .where('id', '=', id)
    .returningAll()
    .executeTakeFirst();

  return row ? mapRow(row as unknown as Record<string, unknown>) : undefined;
}
