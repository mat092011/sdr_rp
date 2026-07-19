-- Pin the opener identity in the global chat_system train prompt.
-- Observed in the 2026-07-19 stress test: on the [CALL_CONNECTED] turn the prospect
-- sometimes self-introduced with an invented name ("This is Sarah." for persona
-- Alex Morgan) or drifted between Morgan / Alex / Alex Morgan. Nothing in the prompt
-- told the model how to answer the phone.
--
-- Append-only and guarded: a runtime-edited global chat_system keeps its edits, and
-- re-running the migration is a no-op.
UPDATE train_prompts
SET prompt_text = prompt_text || E'\n\nOPENER: When the call connects (the rep''s message is [CALL_CONNECTED]), answer the phone in character for this difficulty. If you identify yourself, use your real name — {{name}} or a natural short form of it. Never introduce yourself with any other name.'
WHERE tenant_id IS NULL
  AND prompt_key = 'chat_system'
  AND prompt_text NOT LIKE '%When the call connects%';
