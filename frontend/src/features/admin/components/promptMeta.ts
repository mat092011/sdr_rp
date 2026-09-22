export const SYSTEM_PROMPT_META: { key: string; label: string; description: string }[] = [
  { key: 'chat_system', label: 'Prospect System Prompt', description: 'Base wrapper. Variables: {{name}}, {{title}}, {{company}}, {{callType}}, {{language}}, {{difficultyLabel}}, {{difficultyPrompt}}' },
  { key: 'coach_system', label: 'Coach System Prompt', description: 'System prompt for post-call coaching analysis' },
  { key: 'coach_hint', label: 'Live Coach Hint Prompt', description: 'Live in-call coaching tip, shown beside the phone while the call runs. Variables: {{hintLanguage}}, {{callType}}' },
];
