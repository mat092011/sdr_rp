/**
 * What this tenant already knows about a company.
 *
 * Deliberately not a CRM. There is no sync, no ownership, no deal state and no
 * freshness engine — those need an integration this product does not have, and
 * a half-built version of them would block outreach on data nobody can supply.
 *
 * What it is: somewhere for a seller to append the things that only exist in
 * their head after a conversation. A reply that landed, a case that fits this
 * account, a fact worth not researching twice. When the same company comes back
 * around, that goes into research and generation as prior knowledge.
 */
import { getDb } from '../lib/db.js';
import type { AccountNoteKind } from '../types/db.js';

export interface AccountNote {
  id: string;
  company: string;
  kind: AccountNoteKind;
  note: string;
  createdAt: string;
}

/**
 * Matching key for a company name.
 *
 * Company names arrive typed by hand, so "Acme, Inc." and "acme inc" have to
 * find the same history. Suffixes are dropped because they are noise in every
 * comparison that matters here.
 */
export function companyKey(company: string): string {
  return company
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(inc|llc|ltd|limited|gmbh|corp|corporation|co|plc|sa|bv|ag|oy|ab)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function listAccountNotes(tenantId: string, company?: string): Promise<AccountNote[]> {
  let query = getDb().selectFrom('account_notes').selectAll().where('tenant_id', '=', tenantId);
  if (company?.trim()) query = query.where('company_key', '=', companyKey(company));
  const rows = await query.orderBy('created_at', 'desc').limit(200).execute();
  return rows.map((row) => ({
    id: row.id,
    company: row.company,
    kind: row.kind,
    note: row.note,
    createdAt: row.created_at.toISOString(),
  }));
}

export async function createAccountNote(
  tenantId: string,
  userId: string,
  input: { company: string; kind: AccountNoteKind; note: string },
): Promise<AccountNote> {
  const row = await getDb()
    .insertInto('account_notes')
    .values({
      tenant_id: tenantId,
      company: input.company.trim(),
      company_key: companyKey(input.company),
      kind: input.kind,
      note: input.note.trim(),
      created_by: userId,
    })
    .returningAll()
    .executeTakeFirstOrThrow();
  return {
    id: row.id,
    company: row.company,
    kind: row.kind,
    note: row.note,
    createdAt: row.created_at.toISOString(),
  };
}

export async function deleteAccountNote(id: string, tenantId: string): Promise<void> {
  await getDb().deleteFrom('account_notes').where('id', '=', id).where('tenant_id', '=', tenantId).execute();
}

/**
 * Prompt lines for what is already known about this account.
 *
 * A recorded reply is the strongest thing in here — it is the buyer's own words,
 * which outranks anything inferred about them — so it is labelled as such rather
 * than flattened into a list of notes.
 */
export function accountNotesToLines(notes: AccountNote[]): string[] {
  if (notes.length === 0) return [];

  const label: Record<AccountNoteKind, string> = {
    reply: 'Previously said by someone at this company (their words — outranks anything inferred)',
    case: 'Case or angle a colleague marked as fitting this account',
    fact: 'Known about this account',
  };

  // Newest first, capped: this is background, not the brief.
  return [
    'What this team already knows about this account:',
    ...notes.slice(0, 8).map((n) => `- ${label[n.kind]}: ${n.note}`),
    'Treat these as internal notes, not as public facts. Do not quote them back, do not imply you were told, and never present a colleague\'s note as something you researched.',
  ];
}
