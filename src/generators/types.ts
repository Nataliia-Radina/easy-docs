import type { CompletionResult } from "../llm/client.ts";

export interface GenerateOptions {
  model: string;
  /** Build prompts but do not call the API. */
  dryRun?: boolean;
}

export interface PromptPair {
  system: string;
  prompt: string;
}

export interface GenerationResult {
  /** null in dry-run mode */
  markdown: string | null;
  /** Every LLM call made. Multi-step versions (v3) will have several. */
  calls: CompletionResult[];
  /** Prompts that were (or would be) sent; useful for debugging and dry-run. */
  prompts: PromptPair[];
  contextChars: number;
}

/**
 * Every experiment (v1, v2, v3...) is a Generator with its own id.
 * The eval harness runs all of them over the same dataset.
 */
export interface Generator {
  id: string;
  description: string;
  generate(repoRoot: string, opts: GenerateOptions): Promise<GenerationResult>;
}
