/**
 * USD per 1M tokens.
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

// Source: https://platform.claude.com/docs/en/about-claude/pricing (checked 2026-12-07).
// cacheWrite = 5-minute cache TTL.
export const PRICING: Record<string, ModelPrice> = {
  "claude-sonnet-5-5": { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 },
  "claude-opus-5-5": { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 },
  // Haiku 5.5 is tiered: these prices are for prompts up to 100k tokens.
  // Over 100k: input 0.5, output 2.5, cacheWrite 0.625, cacheRead 0.05.
  // v1 context is capped far below that; revisit if a generator raises limits.
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 },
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
