import { z } from 'zod';

export const MAX_TRAIN_PROMPT = 40000;
export const MAX_AI_PROMPT = 50000;

// Disallow C0 controls except \t \n \r, plus DEL and C1 controls
export const INVALID_PROMPT_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/;

export function promptTextSchema(max: number) {
  return z.string().superRefine((val, ctx) => {
    if (val.trim().length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Prompt cannot be empty' });
      return;
    }
    if (val.length > max) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Prompt too long — max ${max} characters, got ${val.length}`,
      });
      return;
    }
    const match = val.match(INVALID_PROMPT_CHARS);
    if (match && match.index !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Prompt contains an invalid control character at position ${match.index}`,
      });
    }
  });
}
