import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import type { Generator, LLM, PromptPair } from "./generators/types.ts";
import type { CompletionResult } from "./llm/client.ts";

/**
 * One run = one generator + one model + one repo, at one moment.
 * Shared by the CLI and the eval harness, so both produce identical records.
 */

export interface RunTotals {
  inputTokens: number;
  outputTokens: number;
  cacheCreationTokens: number;
  cacheReadTokens: number;
  latencyMs: number;
  retries: number;
}

export interface RunRecord {
  generator: string;
  /** Model requested; each call also records the exact model the API used. */
  model: string;
  repo: string;
  /** HEAD of the repo, to check against the pin in dataset/repos.yaml. null if not a git repo. */
  repoCommit: string | null;
  /** Tracked files modified locally: the run did not see the pinned code. */
  repoDirty: boolean;
  createdAt: string;
  /** Same generator + same repo commit must give the same hash. */
  promptHash: string;
  contextFiles: string[];
  droppedFiles: string[];
  contextChars: number;
  totals: RunTotals;
  markdown: string;
  prompts: PromptPair[];
  calls: CompletionResult[];
}

export interface RunInput {
  generator: Generator;
  repoRoot: string;
  /** Dataset repo id. The eval harness must pass it; the CLI falls back to the folder name. */
  repoId?: string;
  model: string;
  llm: LLM;
}

function git(cwd: string, ...args: string[]): string | null {
  try {
    return execFileSync("git", args, { cwd, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return null;
  }
}

export function hashPrompts(prompts: PromptPair[]): string {
  return createHash("sha256").update(JSON.stringify(prompts)).digest("hex").slice(0, 12);
}

export function sumCalls(calls: CompletionResult[]): RunTotals {
  const sum = (key: keyof RunTotals) => calls.reduce((acc, c) => acc + c[key], 0);
  return {
    inputTokens: sum("inputTokens"),
    outputTokens: sum("outputTokens"),
    cacheCreationTokens: sum("cacheCreationTokens"),
    cacheReadTokens: sum("cacheReadTokens"),
    latencyMs: sum("latencyMs"),
    retries: sum("retries"),
  };
}

export async function runGeneration({ generator, repoRoot, repoId, model, llm }: RunInput): Promise<RunRecord> {
  const root = resolve(repoRoot);
  const repoCommit = git(root, "rev-parse", "HEAD");
  // Only tracked files: an ONBOARDING.md written by an earlier run doesn't count.
  const repoDirty = repoCommit !== null && (git(root, "status", "--porcelain", "--untracked-files=no") ?? "") !== "";
  const createdAt = new Date().toISOString();

  const result = await generator.generate(root, { model, llm });

  return {
    generator: generator.id,
    model,
    repo: repoId ?? basename(root),
    repoCommit,
    repoDirty,
    createdAt,
    promptHash: hashPrompts(result.prompts),
    contextFiles: result.contextFiles,
    droppedFiles: result.droppedFiles,
    contextChars: result.contextChars,
    totals: sumCalls(result.calls),
    markdown: result.markdown,
    prompts: result.prompts,
    calls: result.calls,
  };
}

const safe = (s: string) => s.replace(/[^a-zA-Z0-9._-]/g, "_");

/**
 * Writes runs/<generator>/<model>/<repo>/<timestamp>-<rand>/:
 *   ONBOARDING.md   final document
 *   meta.json       numbers and context info (no large texts)
 *   prompts.json    exactly what the model saw
 *   calls/N.md      raw output of every call (e.g. the plan in v3)
 * Never overwrites: every run gets its own folder.
 */
export function saveRun(record: RunRecord, runsDir: string): string {
  const stamp = record.createdAt.replace(/\.\d+Z$/, "Z").replace(/:/g, "-");
  const runId = `${stamp}-${randomBytes(2).toString("hex")}`;
  const dir = resolve(runsDir, safe(record.generator), safe(record.model), safe(record.repo), runId);
  mkdirSync(join(dir, "calls"), { recursive: true });

  const { markdown, prompts, calls, ...meta } = record;
  writeFileSync(join(dir, "ONBOARDING.md"), markdown);
  writeFileSync(
    join(dir, "meta.json"),
    JSON.stringify({ ...meta, runId, calls: calls.map(({ text: _text, ...rest }) => rest) }, null, 2),
  );
  writeFileSync(join(dir, "prompts.json"), JSON.stringify(prompts, null, 2));
  calls.forEach((c, i) => writeFileSync(join(dir, "calls", `${i + 1}.md`), c.text));
  return dir;
}
