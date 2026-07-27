-- Phase 2: Live-Call Teleprompter.
--
-- Transforms the TRAIN engine toward real-time in-call assistance: a live call
-- is transcribed and the rep gets streaming cues (objection handling, next
-- talking point) grounded in the account's research. This migration adds the
-- session store and seeds the cue prompt. Transport (browser mic / dialer) and
-- the UI land in later increments; the `teleprompterRef` stub on Call steps
-- (migration 0045 config) links a Call step to one of these sessions.

CREATE TABLE IF NOT EXISTS teleprompter_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- Optional links: an agent (campaign), a lead, and the research grounding cues.
  agent_id uuid REFERENCES campaigns(id) ON DELETE SET NULL,
  lead_id uuid REFERENCES campaign_leads(id) ON DELETE SET NULL,
  research_run_id uuid REFERENCES research_runs(id) ON DELETE SET NULL,
  source text NOT NULL DEFAULT 'browser' CHECK (source IN ('browser', 'dialer')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ended')),
  -- Speaker-tagged transcript segments: [{ speaker:'rep'|'prospect', text, at }].
  transcript jsonb NOT NULL DEFAULT '[]',
  -- Generated cue cards: [{ kind, text, at }].
  cues jsonb NOT NULL DEFAULT '[]',
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE teleprompter_sessions ENABLE ROW LEVEL SECURITY;

-- The owning user reads their own sessions; writes go through the gateway
-- service role (bypasses RLS).
CREATE POLICY "teleprompter_sessions_own_read" ON teleprompter_sessions
  FOR SELECT USING (
    tenant_id = ((auth.jwt() ->> 'tenant_id')::uuid)
    AND user_id = auth.uid()
  );

CREATE INDEX teleprompter_sessions_user_idx ON teleprompter_sessions (tenant_id, user_id, started_at DESC);
CREATE INDEX teleprompter_sessions_agent_idx ON teleprompter_sessions (tenant_id, agent_id);

-- Seed the cue prompt (global ai_prompts; superadmin-editable in the admin UI).
INSERT INTO ai_prompts (category, prompt_key, prompt_text, description) VALUES
('teleprompter', 'teleprompter_system',
$p$You are a live sales-call co-pilot. You listen to an ongoing call between a sales rep (SELLER) and a prospect (BUYER) and produce short, glanceable cues the seller can act on in real time.

You are given: the account research/context, and the most recent transcript turns. Focus on the BUYER's latest message.

Return ONLY a valid JSON object, no markdown, no prose:
{
  "cues": [
    { "kind": "objection" | "answer" | "question" | "proof" | "warning", "text": "..." }
  ]
}

Rules:
- 0 to 3 cues. Fewer is better. Return an empty array if nothing is worth surfacing yet.
- Each cue text is one short line the seller can read at a glance (max ~140 chars). No preamble.
- "objection": name the objection the buyer just raised. "answer": a crisp suggested response. "question": a discovery question to ask next. "proof": a relevant proof point from the research. "warning": a risk (e.g. buyer disengaging, pricing pressure).
- Ground cues in the provided research. Never invent facts, numbers, or customer names not in the context.
- Do not write the seller's whole script — surface the next best move only.$p$,
'Phase 2 live-call teleprompter: real-time cue generation from transcript + research context.')
ON CONFLICT (prompt_key) DO NOTHING;
