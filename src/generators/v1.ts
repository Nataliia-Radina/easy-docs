import { collectContext, type RepoContext } from "../context/collect.ts";
import { REQUIRED_SECTIONS } from "../sections.ts";
import type { Generator, PromptPair } from "./types.ts";

/**
 * v1 baseline: file tree + root key files, one request, no tricks.
 * This is the version every experiment is compared against, so don't
 * "improve" it in place: copy it into v2 and change things there.
 */

const SYSTEM = `You are a senior engineer writing ONBOARDING.md for a developer who joins this project today.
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
    const ctx = collectContext(repoRoot);
    const prompt = buildPrompt(ctx);
    const call = await opts.llm({ model: opts.model, ...prompt });
    return {
      markdown: call.text,
      calls: [call],
      prompts: [prompt],
      contextFiles: ctx.keyFiles.map((f) => f.path),
      contextChars: ctx.totalChars,
    };
  },
};
