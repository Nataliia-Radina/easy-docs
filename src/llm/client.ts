import Anthropic from "@anthropic-ai/sdk";
import { withRetries } from "./retry.ts";

export const DEFAULT_MODEL = "claude-sonnet-5-5";

export interface CompletionRequest {
  model: string;
  system: string;
  prompt: string;
  maxTokens?: number;
}

/**
 * Raw facts about one call. Cost is NOT here on purpose: it is derived from
 * tokens + pricing.ts at report time, so old runs get correct costs once
 * prices are filled in or change.
 */
export interface CompletionResult {
  text: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  /** Input written to the prompt cache (billed above normal input). */
  cacheCreationTokens: number;
  /** Input read from the prompt cache (billed well below normal input). */
  cacheReadTokens: number;
  /** Duration of the successful attempt, without retry waits. */
  latencyMs: number;
  retries: number;
  stopReason: string | null;
}

const MAX_RETRIES = 2;
const BASE_DELAY_MS = 1_000;

let client: Anthropic | null = null;

function getClient(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY is not set. Export it or use --dry-run.");
  }
  // SDK retries off: ours are counted and kept out of latency.
  client ??= new Anthropic({ maxRetries: 0 });
  return client;
}

/** Rate limits, overload, server errors, timeouts and dropped connections. */
export function isRetryable(err: unknown): boolean {
  if (err instanceof Anthropic.APIUserAbortError) return false;
  if (err instanceof Anthropic.APIConnectionError) return true;
  if (err instanceof Anthropic.APIError) {
    const s = err.status;
    return s === 408 || s === 409 || s === 429 || (s !== undefined && s >= 500);
  }
  return false;
}

function retryAfterMs(err: unknown): number | undefined {
  if (!(err instanceof Anthropic.APIError) || !err.headers) return undefined;
  const seconds = Number(err.headers.get("retry-after"));
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1_000 : undefined;
}

export async function complete(req: CompletionRequest): Promise<CompletionResult> {
  const { value: response, retries, latencyMs } = await withRetries(
    () =>
      getClient().messages.create({
        model: req.model,
        max_tokens: req.maxTokens ?? 8_000,
        system: req.system,
        messages: [{ role: "user", content: req.prompt }],
      }),
    { maxRetries: MAX_RETRIES, baseDelayMs: BASE_DELAY_MS, isRetryable, retryAfterMs },
  );

  const text = response.content
    .flatMap((block) => (block.type === "text" ? [block.text] : []))
    .join("");
  const u = response.usage;

  return {
    text,
    model: response.model,
    inputTokens: u.input_tokens,
    outputTokens: u.output_tokens,
    cacheCreationTokens: u.cache_creation_input_tokens ?? 0,
    cacheReadTokens: u.cache_read_input_tokens ?? 0,
    latencyMs,
    retries,
    stopReason: response.stop_reason,
  };
}
