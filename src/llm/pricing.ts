/**
 * USD per 1M tokens. Fill in from https://docs.claude.com (pricing page)
 * before comparing costs between versions. Unknown models -> cost is null,
 * so a missing price never silently shows up as $0.
 */
export const PRICING: Record<string, { input: number; output: number }> = {
  // "claude-sonnet-5-5": { input: ?, output: ? },
  // "claude-haiku-5-5": { input: ?, output: ? },
};

export function costUsd(model: string, inputTokens: number, outputTokens: number): number | null {
  const price = PRICING[model];
  if (!price) return null;
  return (inputTokens * price.input + outputTokens * price.output) / 1_000_000;
}
