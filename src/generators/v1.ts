import { collectContext, selectRootKeyFiles, type RepoContext } from "../context/collect.ts";
import { REQUIRED_SECTIONS } from "../sections.ts";
import type { Generator, PromptPair } from "./types.ts";

/**
 * v1 baseline: file tree + root key files, one request, no tricks.
 * This is the version every experiment is compared against, so don't
 * "improve" it in place: copy it into v2 and change things there.
 */

/** Frozen parameters: v1 must not change when defaults elsewhere change. */
const V1_CONFIG = {
  context: { maxTreeEntries: 400, maxFileChars: 8_000, maxTotalChars: 120_000 },
  maxTokens: 8_000,
} as const;

const SYSTEM = `You are a principal engineer writing ONBOARDING.md for a developer who joins this project today.
Write in English, in Markdown. Be concrete and short: commands, paths, facts.
Output only the document, without any preamble.`;

export function buildPrompt(ctx: RepoContext): PromptPair {
  const sections = REQUIRED_SECTIONS.map(
    (s, i) => `${i + 1}. "## ${s.heading}": ${s.mustAnswer}`,
  ).join("\n");

  const keyFiles = ctx.keyFiles
    .map(
      (f) =>
        `<file path="${f.path}"${f.truncated ? ' truncated="true"' : ""}>\n${f.content}\n</file>`,
    )
    .join("\n\n");

  const prompt = `Repository: ${ctx.repoName}

<file_tree${ctx.treeTruncated ? ' truncated="true"' : ""}>
${ctx.tree}
</file_tree>

<key_files>
${keyFiles || "(none found)"}
</key_files>

Write ONBOARDING.md with exactly these sections, in this order:
${sections}`;

  return { system: SYSTEM, prompt };
}

export const v1: Generator = {
  id: "v1",
  description: "Baseline: file tree + root config files, single request",
  async generate(repoRoot, opts) {
    const ctx = collectContext(repoRoot, selectRootKeyFiles, V1_CONFIG.context);
    const prompt = buildPrompt(ctx);
    const call = await opts.llm({
      model: opts.model,
      maxTokens: V1_CONFIG.maxTokens,
      ...prompt,
    });
    return {
      markdown: call.text,
      calls: [call],
      prompts: [prompt],
      contextFiles: ctx.keyFiles.map((f) => f.path),
      droppedFiles: ctx.droppedFiles,
      contextChars: ctx.totalChars,
    };
  },
};
