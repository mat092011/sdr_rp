// An OpenRouter model id is `<vendor>/<model>[:variant]` (`openai/gpt-5.6-luna`,
// `anthropic/claude-opus-4.5:floor`). Every rule below keys off the model itself, so the vendor
// prefix and the routing variant have to come off first — otherwise a gpt-5.6 reached through
// OpenRouter matches none of the patterns and is sent `temperature` + `max_tokens`, which it rejects.
export function bareModelId(model: string): string {
  const withoutVendor = model.slice(model.lastIndexOf('/') + 1);
  const variant = withoutVendor.indexOf(':');
  return variant === -1 ? withoutVendor : withoutVendor.slice(0, variant);
}

export function supportsTemperature(model: string): boolean {
  return !/^gpt-5\.6(?:-|$)/i.test(bareModelId(model));
}

// gpt-5.x reasoning models reject function tools unless reasoning_effort is disabled
// (400: "Function tools with reasoning_effort are not supported ... set reasoning_effort to 'none'").
export function usesReasoningEffort(model: string): boolean {
  return /^gpt-5(?:\.|-|$)/i.test(bareModelId(model));
}

export function usesModernTokenLimit(model: string): boolean {
  return /^(?:gpt-5(?:\.|-|$)|o[1-9](?:-|$))/i.test(bareModelId(model));
}

export function compatibleTokenLimit(model: string, maxTokens: number) {
  return usesModernTokenLimit(model) ? { max_completion_tokens: maxTokens } : { max_tokens: maxTokens };
}
