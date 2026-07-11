export function supportsTemperature(model: string): boolean {
  return !/^gpt-5\.6(?:-|$)/i.test(model);
}

export function usesModernTokenLimit(model: string): boolean {
  return /^(?:gpt-5(?:\.|-|$)|o[1-9](?:-|$))/i.test(model);
}

export function compatibleTokenLimit(model: string, maxTokens: number) {
  return usesModernTokenLimit(model) ? { max_completion_tokens: maxTokens } : { max_tokens: maxTokens };
}
