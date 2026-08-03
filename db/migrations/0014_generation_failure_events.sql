-- A rejected draft is not a delivered generation.
--
-- Both generation routes track() before returning 502, so a draft that failed
-- validation was billed as `email_generated` / `sequence_generated`. On a demo
-- plan that spends one of three daily slots (plugins/demo.plugin.ts counts
-- those event types out of usage_daily) for output the seller never received.
--
-- Dropping the track() call instead would have been the smaller change and the
-- wrong one: the violation codes on that row are the only measurement of how
-- often the validators reject real traffic, which is what decides whether a
-- rule is calibrated. The event is kept and given its own type, so it stays in
-- the quality dashboard (which filters on `feature`, not `event_type`) and out
-- of the demo quota (which lists event types explicitly).

ALTER TABLE usage_events
  DROP CONSTRAINT IF EXISTS usage_events_event_type_check;

ALTER TABLE usage_events
  ADD CONSTRAINT usage_events_event_type_check CHECK (
    event_type IN (
      'email_generated', 'sequence_generated', 'signal_researched',
      'call_started', 'call_turn', 'call_completed',
      'transcription', 'tts_generated', 'campaign_chat',
      'leads_imported', 'assistant_session_started', 'assistant_turn',
      -- Generation ran, cost tokens, and produced nothing sendable.
      'email_generation_failed', 'sequence_generation_failed'
    )
  );
