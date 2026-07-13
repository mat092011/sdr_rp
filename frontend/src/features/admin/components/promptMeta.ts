export const SYSTEM_PROMPT_META: { key: string; label: string; description: string }[] = [
  { key: 'chat_system', label: 'Prospect System Prompt', description: 'Base wrapper. Variables: {{name}}, {{title}}, {{company}}, {{callType}}, {{language}}, {{difficultyLabel}}, {{difficultyPrompt}}' },
  { key: 'coach_system', label: 'Coach System Prompt', description: 'System prompt for post-call coaching analysis' },
  { key: 'realtime_coach_hint', label: 'Realtime Coach Hint Prompt', description: 'Out-of-band live coaching tip. Variables: {{hintLanguage}}, {{callType}}' },
];
