/**
 * Every generation, kept.
 *
 * The pipeline already records what the model was told (`message_briefs`) and
 * what it cost (`usage_events`); what it never kept was the email. Reviewing
 * real cases to improve quality needs the copy alongside the verdict on it, and
 * a discard reason with no draft attached is an opinion about nothing.
 *
 * Write paths never throw, for the same reason `recordFeedback` and
 * `persistBrief` do not: history is a byproduct of a generation, and losing a
 * row of it must not turn a delivered email into a failed request. Read paths
 * throw normally — a history page that silently shows nothing is worse than one
 * that errors.
 */
import { getDb, json } from '../lib/db.js';
import { logger } from '../lib/logger.js';
import type { GeneratedEmailContent } from '../types/index.js';

export interface GeneratedEmailInput {
  tenantId: string;
  userId: string;
  feature: 'generate' | 'sequences';
  emails: GeneratedEmailContent[];
  alternatives?: GeneratedEmailContent[];
  messageBriefId?: string | null;
  campaignId?: string | null;
  researchRunId?: string | null;
  signalId?: string | null;
  framework?: string | null;
  language?: string | null;
  prospectName?: string | null;
  prospectTitle?: string | null;
  prospectCompany?: string | null;
  prospectEmail?: string | null;
  model?: string | null;
  promptKey?: string | null;
  admissionStatus?: string | null;
  evidenceLevel?: string | null;
  /** The generation this one was asked to replace; verified before it is stored. */
  regeneratedFromId?: string | null;
}

export interface GeneratedEmailRecord {
  id: string;
  feature: 'generate' | 'sequences';
  framework: string | null;
  language: string;
  prospectName: string | null;
  prospectTitle: string | null;
  prospectCompany: string | null;
  prospectEmail: string | null;
  emails: GeneratedEmailContent[];
  alternatives: GeneratedEmailContent[];
  model: string | null;
  admissionStatus: string | null;
  evidenceLevel: string | null;
  liked: boolean | null;
  likedAt: string | null;
  correctedEmails: GeneratedEmailContent[] | null;
  correctedAt: string | null;
  feedbackReason: string | null;
  campaignId: string | null;
  researchRunId: string | null;
  signalId: string | null;
  messageBriefId: string | null;
  regeneratedFromId: string | null;
  createdAt: string;
}

type Row = {
  id: string;
  feature: 'generate' | 'sequences';
  framework: string | null;
  language: string;
  prospect_name: string | null;
  prospect_title: string | null;
  prospect_company: string | null;
  prospect_email: string | null;
  emails: GeneratedEmailContent[];
  alternatives: GeneratedEmailContent[];
  model: string | null;
  admission_status: string | null;
  evidence_level: string | null;
  liked: boolean | null;
  liked_at: Date | null;
  corrected_emails: GeneratedEmailContent[] | null;
  corrected_at: Date | null;
  feedback_reason: string | null;
  campaign_id: string | null;
  research_run_id: string | null;
  signal_id: string | null;
  message_brief_id: string | null;
  regenerated_from_id: string | null;
  created_at: Date;
};

const SELECTED_COLUMNS = [
  'id',
  'feature',
  'framework',
  'language',
  'prospect_name',
  'prospect_title',
  'prospect_company',
  'prospect_email',
  'emails',
  'alternatives',
  'model',
  'admission_status',
  'evidence_level',
  'liked',
  'liked_at',
  'corrected_emails',
  'corrected_at',
  'feedback_reason',
  'campaign_id',
  'research_run_id',
  'signal_id',
  'message_brief_id',
  'regenerated_from_id',
  'created_at',
] as const;

function mapRow(row: Row): GeneratedEmailRecord {
  return {
    id: row.id,
    feature: row.feature,
    framework: row.framework,
    language: row.language,
    prospectName: row.prospect_name,
    prospectTitle: row.prospect_title,
    prospectCompany: row.prospect_company,
    prospectEmail: row.prospect_email,
    emails: row.emails ?? [],
    alternatives: row.alternatives ?? [],
    model: row.model,
    admissionStatus: row.admission_status,
    evidenceLevel: row.evidence_level,
    liked: row.liked,
    likedAt: row.liked_at ? new Date(row.liked_at).toISOString() : null,
    correctedEmails: row.corrected_emails,
    correctedAt: row.corrected_at ? new Date(row.corrected_at).toISOString() : null,
    feedbackReason: row.feedback_reason,
    campaignId: row.campaign_id,
    researchRunId: row.research_run_id,
    signalId: row.signal_id,
    messageBriefId: row.message_brief_id,
    regeneratedFromId: row.regenerated_from_id,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

/**
 * Confirm a regeneration parent belongs to the same seller before linking it.
 *
 * The id arrives in the request body, so an unchecked write would let one tenant
 * chain its history onto another's row. Returns null rather than throwing: a
 * broken link is worth less than the generation, not more.
 */
async function verifyParent(id: string, tenantId: string, userId: string): Promise<string | null> {
  const row = await getDb()
    .selectFrom('generated_emails')
    .select('id')
    .where('id', '=', id)
    .where('tenant_id', '=', tenantId)
    .where('user_id', '=', userId)
    .executeTakeFirst();
  return row?.id ?? null;
}

/** Persist one generation. Returns its id, or null when the insert failed. */
export async function saveGeneratedEmail(input: GeneratedEmailInput): Promise<string | null> {
  try {
    const parentId = input.regeneratedFromId
      ? await verifyParent(input.regeneratedFromId, input.tenantId, input.userId)
      : null;

    const row = await getDb()
      .insertInto('generated_emails')
      .values({
        tenant_id: input.tenantId,
        user_id: input.userId,
        message_brief_id: input.messageBriefId ?? null,
        campaign_id: input.campaignId ?? null,
        research_run_id: input.researchRunId ?? null,
        signal_id: input.signalId ?? null,
        feature: input.feature,
        framework: input.framework ?? null,
        language: input.language ?? 'en',
        prospect_name: input.prospectName ?? null,
        prospect_title: input.prospectTitle ?? null,
        prospect_company: input.prospectCompany ?? null,
        prospect_email: input.prospectEmail ?? null,
        // json() is mandatory: node-postgres serialises a JS array as a Postgres
        // array literal, which is a syntax error for jsonb and turns [] into {}.
        emails: json(input.emails),
        alternatives: json(input.alternatives ?? []),
        model: input.model ?? null,
        prompt_key: input.promptKey ?? null,
        admission_status: input.admissionStatus ?? null,
        evidence_level: input.evidenceLevel ?? null,
        regenerated_from_id: parentId,
      })
      .returning('id')
      .executeTakeFirst();

    return row?.id ?? null;
  } catch (err) {
    logger.error({ err, feature: input.feature }, 'failed to persist generated email');
    return null;
  }
}

export interface ListOptions {
  tenantId: string;
  userId: string;
  limit?: number;
  /** Keyset cursor: return rows strictly older than this timestamp. */
  before?: string;
  vote?: 'liked' | 'disliked' | 'unvoted';
}

const MAX_PAGE = 50;

/**
 * A seller's own generations, newest first.
 *
 * Scoped to the user, not the tenant: history is a working record of drafts, and
 * a shared inbox of everyone's attempts is neither useful to a seller nor
 * something a colleague opted into.
 */
export async function listGeneratedEmails(options: ListOptions): Promise<GeneratedEmailRecord[]> {
  let query = getDb()
    .selectFrom('generated_emails')
    .select(SELECTED_COLUMNS)
    .where('tenant_id', '=', options.tenantId)
    .where('user_id', '=', options.userId)
    .orderBy('created_at', 'desc')
    .limit(Math.min(MAX_PAGE, Math.max(1, options.limit ?? 20)));

  if (options.before) query = query.where('created_at', '<', new Date(options.before));
  if (options.vote === 'liked') query = query.where('liked', '=', true);
  if (options.vote === 'disliked') query = query.where('liked', '=', false);
  if (options.vote === 'unvoted') query = query.where('liked', 'is', null);

  const rows = await query.execute();
  return (rows as unknown as Row[]).map(mapRow);
}

export async function getGeneratedEmail(
  id: string,
  tenantId: string,
  userId: string,
): Promise<GeneratedEmailRecord | null> {
  const row = await getDb()
    .selectFrom('generated_emails')
    .select(SELECTED_COLUMNS)
    .where('id', '=', id)
    .where('tenant_id', '=', tenantId)
    .where('user_id', '=', userId)
    .executeTakeFirst();
  return row ? mapRow(row as unknown as Row) : null;
}

export interface VoteInput {
  id: string;
  tenantId: string;
  userId: string;
  liked: boolean;
  reason?: string | null;
  /** Superadmin only — the route rejects it for everyone else. */
  correctedEmails?: GeneratedEmailContent[] | null;
}

/**
 * Record the current verdict on a generation.
 *
 * An update, not an insert: this column answers "what does the reviewer think of
 * this email now?", which has exactly one answer. The history of how they got
 * there is the caller's `recordFeedback` event.
 *
 * Returns null when nothing matched — a wrong id and another tenant's id are the
 * same event here, and the route turns both into a 404.
 */
export async function recordVote(input: VoteInput): Promise<GeneratedEmailRecord | null> {
  const now = new Date();
  const row = await getDb()
    .updateTable('generated_emails')
    .set({
      liked: input.liked,
      liked_at: now,
      // Left alone when absent, so skipping the reason box does not erase a
      // reason given on an earlier vote.
      ...(input.reason !== undefined && input.reason !== null ? { feedback_reason: input.reason } : {}),
      ...(input.correctedEmails
        ? {
            corrected_emails: json(input.correctedEmails),
            corrected_by: input.userId,
            corrected_at: now,
          }
        : {}),
    })
    .where('id', '=', input.id)
    .where('tenant_id', '=', input.tenantId)
    .where('user_id', '=', input.userId)
    .returning(SELECTED_COLUMNS)
    .executeTakeFirst();

  return row ? mapRow(row as unknown as Row) : null;
}

export interface DatasetOptions {
  since?: Date;
  tenantId?: string;
  /** Which buckets to emit. Default: everything that carries a human verdict. */
  only?: ('liked' | 'disliked' | 'corrected')[];
}

export interface DatasetRow {
  id: string;
  tenantId: string;
  feature: string;
  framework: string | null;
  language: string;
  prospect: {
    name: string | null;
    title: string | null;
    company: string | null;
  };
  /** Exactly what the model was told, from the brief. Null for briefless rows. */
  contextText: string | null;
  admissionStatus: string | null;
  evidenceLevel: string | null;
  model: string | null;
  emails: GeneratedEmailContent[];
  alternatives: GeneratedEmailContent[];
  liked: boolean | null;
  feedbackReason: string | null;
  correctedEmails: GeneratedEmailContent[] | null;
  createdAt: string;
}

/**
 * The export query.
 *
 * Lives here rather than in the script so it is typed against Kysely like every
 * other read, and so the `tenant_id` predicate is visible next to the others.
 * The brief join is the point: an email without the context it was written from
 * cannot be judged, only liked.
 */
export async function datasetRows(options: DatasetOptions = {}): Promise<DatasetRow[]> {
  const only = options.only?.length ? options.only : (['liked', 'disliked', 'corrected'] as const);

  let query = getDb()
    .selectFrom('generated_emails as g')
    .leftJoin('message_briefs as b', 'b.id', 'g.message_brief_id')
    .select([
      'g.id',
      'g.tenant_id',
      'g.feature',
      'g.framework',
      'g.language',
      'g.prospect_name',
      'g.prospect_title',
      'g.prospect_company',
      'g.admission_status',
      'g.evidence_level',
      'g.model',
      'g.emails',
      'g.alternatives',
      'g.liked',
      'g.feedback_reason',
      'g.corrected_emails',
      'g.created_at',
      'b.context_text',
    ])
    .where((eb) =>
      eb.or([
        ...(only.includes('liked') ? [eb('g.liked', '=', true)] : []),
        ...(only.includes('disliked') ? [eb('g.liked', '=', false)] : []),
        ...(only.includes('corrected') ? [eb('g.corrected_emails', 'is not', null)] : []),
      ]),
    )
    .orderBy('g.created_at', 'asc');

  if (options.since) query = query.where('g.created_at', '>=', options.since);
  if (options.tenantId) query = query.where('g.tenant_id', '=', options.tenantId);

  const rows = await query.execute();

  return (rows as unknown as (Row & { tenant_id: string; context_text: string | null })[]).map((row) => ({
    id: row.id,
    tenantId: row.tenant_id,
    feature: row.feature,
    framework: row.framework,
    language: row.language,
    prospect: {
      name: row.prospect_name,
      title: row.prospect_title,
      company: row.prospect_company,
    },
    contextText: row.context_text,
    admissionStatus: row.admission_status,
    evidenceLevel: row.evidence_level,
    model: row.model,
    emails: row.emails ?? [],
    alternatives: row.alternatives ?? [],
    liked: row.liked,
    feedbackReason: row.feedback_reason,
    correctedEmails: row.corrected_emails,
    createdAt: new Date(row.created_at).toISOString(),
  }));
}
