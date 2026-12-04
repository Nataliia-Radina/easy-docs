import Anthropic from "@anthropic-ai/sdk";
import { costUsd } from "./pricing.ts";

export const DEFAULT_MODEL = "claude-sonnet-5-5";

export interface CompletionRequest {
  model: string;
  system: string;
  prompt: string;
  maxTokens?: number;
}

export interface CompletionResult {
  text: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number | null;
  latencyMs: number;
  stopReason: string | null;
}

let client: Anthropic | null = null;

function getClient(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY is not set. Export it or use --dry-run.");
  }
  client ??= new Anthropic();
  return client;
}

/** One call to Claude with the numbers every eval run needs: tokens, cost, latency. */
export async function complete(req: CompletionRequest): Promise<CompletionResult> {
  const started = performance.now();
  const response = await getClient().messages.create({
    model: req.model,
    max_tokens: req.maxTokens ?? 8_000,
    system: req.system,
    messages: [{ role: "user", content: req.prompt }],
  });
  const latencyMs = Math.round(performance.now() - started);

  const text = response.content
    .flatMap((block) => (block.type === "text" ? [block.text] : []))
    .join("");
  const { input_tokens, output_tokens } = response.usage;

  return {
    text,
    model: response.model,
    inputTokens: input_tokens,
    outputTokens: output_tokens,
    costUsd: costUsd(req.model, input_tokens, output_tokens),
    latencyMs,
    stopReason: response.stop_reason,
  };
}
