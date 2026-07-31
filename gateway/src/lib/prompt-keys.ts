/**
 * The prompt key vocabulary.
 *
 * A leaf module with no imports on purpose: both the prompt services and prompt-contract.ts need
 * these, and the services also need the contract, which would otherwise be a cycle
 * ("Cannot access 'PROMPT_KEYS' before initialization" at startup).
 */

export const PROMPT_KEYS = [
  'chat_system',
  'chat_personality_skeptical',
  'chat_personality_friendly',
  'chat_personality_busy',
  'chat_personality_analytical',
  'chat_personality_champion',
  'coach_system',
  'realtime_coach_hint',
  // Behavior matrix: call_type x difficulty
  'chat_matrix_cold_call_warm',
  'chat_matrix_cold_call_realistic',
  'chat_matrix_cold_call_brutal',
  'chat_matrix_discovery_warm',
  'chat_matrix_discovery_realistic',
  'chat_matrix_discovery_brutal',
  'chat_matrix_demo_warm',
  'chat_matrix_demo_realistic',
  'chat_matrix_demo_brutal',
  'chat_matrix_closing_warm',
  'chat_matrix_closing_realistic',
  'chat_matrix_closing_brutal',
  'chat_matrix_negotiation_warm',
  'chat_matrix_negotiation_realistic',
  'chat_matrix_negotiation_brutal',
] as const;

export type PromptKey = (typeof PROMPT_KEYS)[number];

export type TrainPrompts = Record<PromptKey, string>;

export const AI_PROMPT_CATEGORIES = [
  'generate',
  'research',
  'sequences',
  'coach',
  'campaign_chat',
  'assistant',
] as const;

export type AiPromptCategory = (typeof AI_PROMPT_CATEGORIES)[number];

export const AI_PROMPT_KEYS = [
  // generate
  'generate_system',
  'generate_user_template',
  'generate_framework_a',
  'generate_framework_b',
  'generate_framework_c',
  'generate_framework_d',
  // research
  'research_system',
  'research_user_template',
  // sequences — dead: routes/ai/sequences.ts builds its prompt in code and never reads these.
  'sequences_system',
  'sequences_user_template',
  // coach (user template + pillar lists; coach_system stays with the train prompts)
  'coach_user_template',
  'coach_pillars_cold_call',
  'coach_pillars_discovery',
  'coach_pillars_demo',
  'coach_pillars_closing',
  'coach_pillars_negotiation',
  'coach_pillars_objection_handling',
  // campaign_chat
  'campaign_chat_system',
  // assistant
  'assistant_system',
] as const;

export type AiPromptKey = (typeof AI_PROMPT_KEYS)[number];
