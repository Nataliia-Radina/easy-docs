/**
 * USD per 1M tokens. Fill in from https://docs.claude.com (pricing page).
 * Cost is derived from tokens at report time, so filling this in later
 * fixes costs for all past runs. Unknown model -> null, never a silent $0.
 */
export interface ModelPrice {
  input: number;
  output: number;
  /** Prompt-cache write price (check the pricing page for the cache TTL you use). */
  cacheWrite: number;
  /** Prompt-cache read price. */
  cacheRead: number;
}

export const PRICING: Record<string, ModelPrice> = {
  // "claude-sonnet-5-5": { input: ?, output: ?, cacheWrite: ?, cacheRead: ? },
  // "claude-haiku-5-5": { input: ?, output: ?, cacheWrite: ?, cacheRead: ? },
};

export interface TokenUsage {
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheCreationTokens: number;
  cacheReadTokens: number;
}

export function costUsd(u: TokenUsage): number | null {
  // API may return a dated model id ("claude-x-20260101") for an alias key.
  const p = PRICING[u.model] ?? Object.entries(PRICING).find(([k]) => u.model.startsWith(k))?.[1];
  if (!p) return null;
  return (
    (u.inputTokens * p.input +
      u.outputTokens * p.output +
      u.cacheCreationTokens * p.cacheWrite +
      u.cacheReadTokens * p.cacheRead) /
    1_000_000
  );
}

/** Sum over calls; null if any call's model has no price. */
export function totalCostUsd(calls: TokenUsage[]): number | null {
  let total = 0;
  for (const c of calls) {
    const cost = costUsd(c);
    if (cost === null) return null;
    total += cost;
  }
  return total;
}
