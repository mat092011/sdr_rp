/**
 * What this tenant has already written to an account.
 *
 * The historical corpus audited on 2026-08-01 staggered contacts, held
 * redundant ones and stopped an account when someone replied. Most of that
 * needs a CRM. This part does not: every generation is recorded, so "the third
 * draft for this company this week, and someone already used the ramp angle" is
 * answerable from our own writes.
 *
 * Nothing here blocks. Sending three people at one account in a week is
 * sometimes exactly right and sometimes saturation, and only the person who
 * knows the account can tell the difference — so this reports, and they decide.
 */
import { getDb } from '../lib/db.js';
import { companyKey } from './account-notes.service.js';

/** Recent enough to still be in a buyer's inbox. */
const WINDOW_DAYS = 14;

export interface AccountActivity {
  /** Drafts written for this company inside the window. */
  draftCount: number;
  /** Distinct people at the company who have been written to. */
  recipients: string[];
  /** Capability names already used, so the next touch can pick a new angle. */
  capabilitiesUsed: string[];
  /** Days since the most recent draft, or null when there is none. */
  daysSinceLast: number | null;
}

export async function getAccountActivity(
  tenantId: string,
  company: string,
  now: Date = new Date(),
): Promise<AccountActivity> {
  const since = new Date(now.getTime() - WINDOW_DAYS * 86_400_000);

  const rows = await getDb()
    .selectFrom('message_briefs')
    .leftJoin('tenant_capabilities', 'tenant_capabilities.id', 'message_briefs.capability_id')
    .select([
      'message_briefs.prospect_title as title',
      'message_briefs.created_at as createdAt',
      'tenant_capabilities.name as capabilityName',
    ])
    .where('message_briefs.tenant_id', '=', tenantId)
    .where('message_briefs.prospect_company_key', '=', companyKey(company))
    .where('message_briefs.created_at', '>=', since)
    .orderBy('message_briefs.created_at', 'desc')
    .limit(50)
    .execute();

  const recipients = [...new Set(rows.map((r) => r.title).filter((t): t is string => !!t))];
  const capabilitiesUsed = [...new Set(rows.map((r) => r.capabilityName).filter((c): c is string => !!c))];
  const latest = rows[0]?.createdAt;

  return {
    draftCount: rows.length,
    recipients,
    capabilitiesUsed,
    daysSinceLast: latest ? Math.floor((now.getTime() - latest.getTime()) / 86_400_000) : null,
  };
}

/**
 * Prompt lines describing what this account has already received.
 *
 * Framed as "do not repeat", never as "do not write". The writer's job here is
 * to say something the earlier drafts did not, which is the same discipline the
 * sequence prompt applies across touches — extended across colleagues.
 */
export function accountActivityToLines(activity: AccountActivity): string[] {
  if (activity.draftCount === 0) return [];

  const lines = [
    `This team has already written ${activity.draftCount} draft(s) to this company in the last ${WINDOW_DAYS} days${
      activity.daysSinceLast !== null ? `, the most recent ${activity.daysSinceLast} day(s) ago` : ''
    }.`,
  ];
  if (activity.recipients.length > 0) {
    lines.push(`People already written to there: ${activity.recipients.join('; ')}.`);
  }
  if (activity.capabilitiesUsed.length > 0) {
    lines.push(
      `Angles already used at this account: ${activity.capabilitiesUsed.join('; ')}. Say something those did not, and do not repeat their opening or their central claim.`,
    );
  }
  return lines;
}
