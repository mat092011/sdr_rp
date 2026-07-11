export function supportsTemperature(model: string): boolean {
  return !/^gpt-5\.6(?:-|$)/i.test(model);
}

// gpt-5.x reasoning models reject function tools unless reasoning_effort is disabled
// (400: "Function tools with reasoning_effort are not supported ... set reasoning_effort to 'none'").
export function usesReasoningEffort(model: string): boolean {
  return /^gpt-5(?:\.|-|$)/i.test(model);
}

export function usesModernTokenLimit(model: string): boolean {
  return /^(?:gpt-5(?:\.|-|$)|o[1-9](?:-|$))/i.test(model);
}

export function compatibleTokenLimit(model: string, maxTokens: number) {
  return usesModernTokenLimit(model) ? { max_completion_tokens: maxTokens } : { max_tokens: maxTokens };
}
