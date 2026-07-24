import { supabaseAdmin } from '../lib/supabase.js';
import { logger } from '../lib/logger.js';
import { createAppError, DEFAULT_LEAD_COOLDOWN_DAYS } from '../types/index.js';
import type { ApolloLeadCandidate, LeadLedgerEntry } from '../types/index.js';

// The person-identity fields the ledger key is derived from. campaign_leads has
// no email column, so identity is best-effort from the most stable signal down.
export type LeadIdentity = Pick<
  ApolloLeadCandidate,
  'apolloPersonId' | 'linkedinUrl' | 'fullName' | 'company'
> & { email?: string | null };

/**
 * Deterministically derive the cross-agent person key for the lead ledger.
 *
 * Priority: Apollo id → email → LinkedIn URL → name+company. Apollo id is first
 * because it's stable from import (email may arrive later via reveal, so keying
 * on it first would drift the key). Namespaced so two sources can never
 * collide. Pure and side-effect free (unit-tested). Throws when the lead
 * carries no usable identity — an unidentifiable person cannot be locked, so it
 * must not silently enter a sequence.
 */
export function computeLeadKey(lead: LeadIdentity): string {
  const apollo = lead.apolloPersonId?.trim();
  if (apollo) return `apollo:${apollo}`;

  const email = lead.email?.trim().toLowerCase();
  if (email) return `email:${email}`;

  const linkedin = normalizeLinkedin(lead.linkedinUrl);
  if (linkedin) return `li:${linkedin}`;

  const name = lead.fullName?.trim().toLowerCase();
  const company = lead.company?.trim().toLowerCase();
  if (name && company) return `nc:${name}|${company}`;

  throw createAppError(
    'LEAD_UNIDENTIFIABLE',
    'Lead has no Apollo id, email, LinkedIn URL, or name+company to lock on.',
    400,
  );
}

function normalizeLinkedin(url: string | null | undefined): string | null {
  const raw = url?.trim().toLowerCase();
  if (!raw) return null;
  // Drop protocol, host, query/fragment and trailing slash so the same profile
  // written different ways maps to one key.
  const stripped = raw
    .replace(/^https?:\/\//, '')
    .replace(/^([a-z]{2,3}\.)?linkedin\.com\//, '')
    .replace(/[?#].*$/, '')
    .replace(/\/+$/, '');
  return stripped || null;
}

function mapRow(row: Record<string, unknown>): LeadLedgerEntry {
  return {
    id: row.id as string,
    tenantId: row.tenant_id as string,
    leadKey: row.lead_key as string,
    activeAgentId: (row.active_agent_id as string | null) ?? null,
    cooldownUntil: (row.cooldown_until as string | null) ?? null,
    firstSeenAt: row.first_seen_at as string,
    lastExitedAt: (row.last_exited_at as string | null) ?? null,
    updatedAt: row.updated_at as string,
  };
}

/**
 * Atomically claim a person for an agent. Returns the ledger entry on success,
 * or null when the claim is blocked because the person is already active in
 * another agent or inside a cooldown window. Enforcement lives in the DB
 * function (INSERT ... ON CONFLICT), so this is race-safe under concurrency.
 */
export async function claimLead(
  tenantId: string,
  agentId: string,
  leadKey: string,
): Promise<LeadLedgerEntry | null> {
  const { data, error } = await supabaseAdmin.rpc('claim_lead', {
    p_tenant: tenantId,
    p_agent: agentId,
    p_lead_key: leadKey,
  });

  if (error) {
    logger.error({ err: error, tenantId, agentId, leadKey }, 'claim_lead failed');
    throw createAppError('LEAD_CLAIM_FAILED', 'Could not claim lead', 500);
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return null; // blocked: collision or cooldown
  return mapRow(row as Record<string, unknown>);
}

/**
 * Release a person from their current agent and open the cooldown window.
 */
export async function releaseLead(
  tenantId: string,
  leadKey: string,
  cooldownDays: number = DEFAULT_LEAD_COOLDOWN_DAYS,
): Promise<LeadLedgerEntry | null> {
  const { data, error } = await supabaseAdmin.rpc('release_lead', {
    p_tenant: tenantId,
    p_lead_key: leadKey,
    p_cooldown_days: cooldownDays,
  });

  if (error) {
    logger.error({ err: error, tenantId, leadKey }, 'release_lead failed');
    throw createAppError('LEAD_RELEASE_FAILED', 'Could not release lead', 500);
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return null;
  return mapRow(row as Record<string, unknown>);
}
