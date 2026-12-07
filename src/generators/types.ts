import type { CompletionRequest, CompletionResult } from "../llm/client.ts";

/**
 * How a generator talks to the model. Injected from outside so that:
 *  - dry-run is a stub, not an `if` inside every generator
 *  - tests can use a fake model and check multi-step logic for free
 */
export type LLM = (req: CompletionRequest) => Promise<CompletionResult>;

export interface GenerateOptions {
  model: string;
  llm: LLM;
}

export interface PromptPair {
  system: string;
  prompt: string;
}

export interface GenerationResult {
  markdown: string;
  /** Every LLM call made. Multi-step versions (v3) will have several. */
  calls: CompletionResult[];
  /** Prompts that were sent; for debugging and dry-run. */
  prompts: PromptPair[];
  /** Files whose content went into the context (the tree is always included). */
  contextFiles: string[];
  /** Selected files that did not fit into the context budget. */
  droppedFiles: string[];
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
