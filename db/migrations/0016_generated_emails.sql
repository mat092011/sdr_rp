-- Generate quality — the copy itself, and a verdict on it.
--
-- Until now a generation left three traces and none of them was the email:
-- `message_briefs` kept the evidence decision, `usage_events` kept the counters,
-- and `campaign_emails` kept the text only when the request happened to carry a
-- campaign. Every other draft died with the browser tab.
--
-- That is what makes the existing `generation_feedback` rows hard to act on: a
-- discard with the reason "made a claim we cannot back" cannot be paired with
-- the sentence that made the claim. Reviewing real cases to improve output
-- quality needs the output.
--
-- So: one row per generation, holding what was produced, and a mutable verdict
-- on it. `generation_feedback` stays the append-only event log — a seller who
-- likes a draft then changes their mind has done two things, and both are
-- informative — while this table carries the *current* answer the export reads.

CREATE TABLE IF NOT EXISTS generated_emails (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,

  -- The decision behind the copy. Nullable because persisting a brief is
  -- best-effort: losing it must not cost us the email as well.
  message_brief_id uuid REFERENCES message_briefs(id) ON DELETE SET NULL,
  campaign_id uuid REFERENCES campaigns(id) ON DELETE SET NULL,
  research_run_id uuid REFERENCES research_runs(id) ON DELETE SET NULL,
  signal_id text,

  feature text NOT NULL CHECK (feature IN ('generate', 'sequences')),
  framework text,
  language text NOT NULL DEFAULT 'en',

  prospect_name text,
  prospect_title text,
  prospect_company text,
  prospect_email text,

  -- One element for a single email, one per touch for a sequence:
  --   [{ position, sendDay?, type?, subject?, body }]
  -- Both features share one table because the seller judges the whole
  -- generation — nobody likes touch 3 and dislikes touch 4.
  emails jsonb NOT NULL,
  -- Variants that were offered and not chosen. "The model could also have said
  -- this" is training signal, and storing it here costs nothing.
  alternatives jsonb NOT NULL DEFAULT '[]'::jsonb,

  model text,
  prompt_key text,
  -- Denormalised for the same reason message_briefs denormalises them: the
  -- referenced rows move, and the verdict must stay readable as it was.
  admission_status text,
  evidence_level text,

  -- The verdict. Mutable, unlike the event log: NULL means nobody has voted.
  liked boolean,
  liked_at timestamptz,
  -- What should have been produced instead, same shape as `emails`. This is the
  -- half of the dataset that says what "good" looks like, so it is written only
  -- by a superadmin — a rewrite from someone who does not set the bar is just
  -- another draft.
  corrected_emails jsonb,
  corrected_by uuid REFERENCES users(id) ON DELETE SET NULL,
  corrected_at timestamptz,
  -- Latest dislike reason, denormalised so the export is one query. Every
  -- reason ever given is still in generation_feedback.
  feedback_reason text,

  -- Which output this one was asked to replace. Makes regeneration measurable:
  -- a chain of three means the first two were not good enough.
  regenerated_from_id uuid REFERENCES generated_emails(id) ON DELETE SET NULL,

  created_at timestamptz NOT NULL DEFAULT now()
);

-- The history view: a seller's own generations, newest first.
CREATE INDEX generated_emails_user_created_idx
  ON generated_emails (tenant_id, user_id, created_at DESC);

-- The export: everything voted on, in either direction.
CREATE INDEX generated_emails_vote_idx
  ON generated_emails (tenant_id, liked)
  WHERE liked IS NOT NULL;

-- No RLS: the database is localhost-only with a single role, so tenant
-- isolation is the gateway's job. Every read of this table must carry its own
-- `where('tenant_id', '=', tenantId)`.


-- Tie a feedback event to the copy that earned it. ON DELETE CASCADE, not SET
-- NULL: a vote whose email is gone measures nothing.
ALTER TABLE generation_feedback
  ADD COLUMN IF NOT EXISTS generated_email_id uuid REFERENCES generated_emails(id) ON DELETE CASCADE;

-- The rewrite as submitted, kept in the log as well as on the row:
-- generated_emails.corrected_emails is overwritten by the next correction, and
-- an earlier attempt at "what good looks like" is still worth reading.
ALTER TABLE generation_feedback
  ADD COLUMN IF NOT EXISTS corrected_text text;

-- `liked` / `disliked` replace `accepted` / `discarded` in the UI. The old
-- values stay in the CHECK: rows recorded under them are still valid history,
-- and summarizeFeedback still counts them.
ALTER TABLE generation_feedback
  DROP CONSTRAINT IF EXISTS generation_feedback_action_check;

ALTER TABLE generation_feedback
  ADD CONSTRAINT generation_feedback_action_check CHECK (action IN (
    'accepted',
    'edited',
    'regenerated',
    'discarded',
    'copied',
    'sent',
    'alternative_selected',
    'liked',
    'disliked'
  ));

CREATE INDEX IF NOT EXISTS generation_feedback_generated_email_idx
  ON generation_feedback (generated_email_id, created_at DESC)
  WHERE generated_email_id IS NOT NULL;
