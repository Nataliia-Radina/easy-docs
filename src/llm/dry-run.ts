import type { LLM } from "../generators/types.ts";

/** Stub model: records nothing, costs nothing. Generators run their full logic. */
export const dryRunLLM: LLM = async (req) => ({
  text: "(dry-run: no API call)",
  model: req.model,
  inputTokens: 0,
  outputTokens: 0,
  cacheCreationTokens: 0,
  cacheReadTokens: 0,
  latencyMs: 0,
  retries: 0,
  stopReason: "dry_run",
});
