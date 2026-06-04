export const MAX_TRAIN_PROMPT = 40000;
export const MAX_AI_PROMPT = 50000;

// Disallow C0 controls except \t \n \r, plus DEL and C1 controls
export const INVALID_PROMPT_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/;

export type PromptValidation =
  | { ok: true }
  | { ok: false; code: 'EMPTY' }
  | { ok: false; code: 'TOO_LONG'; max: number; actual: number }
  | { ok: false; code: 'INVALID_CHARS'; position: number };

export function validatePromptText(text: string, max: number): PromptValidation {
  if (text.trim().length === 0) return { ok: false, code: 'EMPTY' };
  if (text.length > max) return { ok: false, code: 'TOO_LONG', max, actual: text.length };
  const match = text.match(INVALID_PROMPT_CHARS);
  if (match && match.index !== undefined) {
    return { ok: false, code: 'INVALID_CHARS', position: match.index };
  }
  return { ok: true };
}

type TFn = (key: string, vars?: Record<string, unknown>) => string;

export function validationMessage(v: PromptValidation, t: TFn): string | null {
  if (v.ok) return null;
  switch (v.code) {
    case 'EMPTY':
      return t('superAdmin.aiPrompts.validation.empty');
    case 'TOO_LONG':
      return t('superAdmin.aiPrompts.validation.tooLong', { max: v.max, actual: v.actual });
    case 'INVALID_CHARS':
      return t('superAdmin.aiPrompts.validation.invalidChars', { position: v.position });
  }
}
