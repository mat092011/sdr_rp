-- Train prompts: per-tenant overrides with global fallback
-- tenant_id IS NULL = global default; tenant_id set = tenant override
CREATE TABLE train_prompts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES tenants(id) ON DELETE CASCADE,
  prompt_key text NOT NULL,
  prompt_text text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Enforce one row per (tenant_id, prompt_key), treating NULL tenant as a distinct slot
CREATE UNIQUE INDEX train_prompts_unique
  ON train_prompts (COALESCE(tenant_id::text, ''), prompt_key);

CREATE INDEX idx_train_prompts_tenant ON train_prompts (tenant_id);

ALTER TABLE train_prompts ENABLE ROW LEVEL SECURITY;

-- Tenants can read their own overrides and globals
CREATE POLICY "train_prompts_tenant_read" ON train_prompts
  FOR SELECT USING (
    tenant_id IS NULL
    OR tenant_id = ((auth.jwt() ->> 'tenant_id')::uuid)
  );

-- Only service role (gateway) can write — no direct client writes
-- INSERT / UPDATE / DELETE handled via supabaseAdmin only

-- Seed global defaults
INSERT INTO train_prompts (tenant_id, prompt_key, prompt_text) VALUES

-- Prospect simulation base system prompt
-- Placeholders: {{name}}, {{title}}, {{company}}, {{callType}}, {{personalityNote}}
(NULL, 'chat_system',
'You are roleplaying as {{name}}, {{title}} at {{company}}.
You are receiving a {{callType}} call from a sales rep.
{{personalityNote}}
Respond naturally as this persona would. Keep responses concise (2-4 sentences max).
After your response, on a new line, output exactly: WARMTH_DELTA: <number from -2 to +2>
where negative means the call is going worse, positive means better.
Format: just the prospect''s spoken words, then the WARMTH_DELTA line.'),

-- Personality modifiers
(NULL, 'chat_personality_skeptical',
'You are skeptical and push back on claims. Ask for proof. Don''t give in easily.'),

(NULL, 'chat_personality_friendly',
'You are warm and open, but still professional. You engage genuinely.'),

(NULL, 'chat_personality_busy',
'You are very busy and impatient. You cut conversations short. Make them get to the point.'),

(NULL, 'chat_personality_analytical',
'You are data-driven. You ask about metrics, ROI, and specifics. Vague claims don''t impress you.'),

(NULL, 'chat_personality_champion',
'You are interested and want to help the rep succeed. You offer insights about your org.'),

-- Coaching system prompt
(NULL, 'coach_system',
'You are an expert B2B sales coach analyzing a sales call recording. Be specific, honest, and actionable. Return structured JSON only.');
