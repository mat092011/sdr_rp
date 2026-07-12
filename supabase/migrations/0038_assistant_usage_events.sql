-- The assistant feature emits event_type 'assistant_session_started' / 'assistant_turn'
-- and feature 'assistant', which the usage_events CHECK constraints (0005, tightened in
-- 0027) do not yet allow. Extend both constraints so tracking does not silently fail.
ALTER TABLE usage_events DROP CONSTRAINT IF EXISTS usage_events_event_type_check;
ALTER TABLE usage_events ADD CONSTRAINT usage_events_event_type_check CHECK (
  event_type IN (
    'email_generated', 'sequence_generated', 'signal_researched',
    'call_started', 'call_turn', 'call_completed',
    'transcription', 'tts_generated', 'campaign_chat',
    'leads_imported', 'assistant_session_started', 'assistant_turn'
  )
);

ALTER TABLE usage_events DROP CONSTRAINT IF EXISTS usage_events_feature_check;
ALTER TABLE usage_events ADD CONSTRAINT usage_events_feature_check CHECK (
  feature IN ('generate', 'sequences', 'research', 'train', 'campaign', 'apollo', 'assistant')
);
