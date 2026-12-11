#!/usr/bin/env -S npx tsx
import { existsSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { getGenerator, GENERATORS } from "./generators/index.ts";
import { complete, DEFAULT_MODEL } from "./llm/client.ts";
import { dryRunLLM } from "./llm/dry-run.ts";
import { totalCostUsd } from "./llm/pricing.ts";
import { runGeneration, saveRun } from "./runs.ts";

const HELP = `Usage: easy-docs <repo-path> [options]

Generates ONBOARDING.md for a local repository.

Options:
  -g, --generator <id>  Generator version (${Object.keys(GENERATORS).join(", ")}). Default: v1
  -m, --model <id>      Claude model. Default: ${DEFAULT_MODEL}
  -o, --out <file>      Where to write the doc. Default: <repo-path>/ONBOARDING.md
      --runs-dir <dir>  Where to save the run (doc, prompts, metadata). Default: ./runs
      --dry-run         Print the prompt and its size, don't call the API
  -h, --help            Show help
`;

async function main() {
  // ANTHROPIC_API_KEY from .env (gitignored). A key already in the environment wins.
  if (existsSync(".env")) process.loadEnvFile(".env");

  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      generator: { type: "string", short: "g", default: "v1" },
      model: { type: "string", short: "m", default: DEFAULT_MODEL },
      out: { type: "string", short: "o" },
      "runs-dir": { type: "string", default: "runs" },
      "dry-run": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  const repoArg = positionals[0];
  if (values.help || !repoArg) {
    console.log(HELP);
    process.exit(values.help ? 0 : 1);
  }

  const repoRoot = resolve(repoArg);
  const dryRun = values["dry-run"];
  const run = await runGeneration({
    generator: getGenerator(values.generator),
    repoRoot,
    model: values.model,
    llm: dryRun ? dryRunLLM : complete,
  });

  if (dryRun) {
    for (const p of run.prompts) {
      console.log(`--- system ---\n${p.system}\n\n--- prompt ---\n${p.prompt}\n`);
    }
    // ~4 chars per token is a rough estimate for English/code.
    console.error(
      `[dry-run] ${run.generator}: ${run.calls.length} call(s), files: ${run.contextFiles.join(", ") || "-"}\n` +
        (run.droppedFiles.length ? `[dry-run] dropped (budget): ${run.droppedFiles.join(", ")}\n` : "") +
        `[dry-run] repo ${run.repoCommit?.slice(0, 7) ?? "not a git repo"}${run.repoDirty ? " (dirty)" : ""}\n` +
        `[dry-run] promptHash ${run.promptHash}\n` +
        `[dry-run] context ${run.contextChars} chars, ~${Math.round(run.contextChars / 4)} tokens`,
    );
    return;
  }

  const outPath = resolve(values.out ?? join(repoRoot, "ONBOARDING.md"));
  writeFileSync(outPath, run.markdown);
  const runDir = saveRun(run, values["runs-dir"]);

  const { totals } = run;
  const cost = totalCostUsd(run.calls);
  const warnings = [
    run.calls.some((c) => c.stopReason === "max_tokens") && "hit max_tokens, doc may be cut off",
    run.repoDirty && "repo has local changes, run did not see the pinned code",
  ].filter(Boolean);

  console.log(
    `Wrote ${outPath}\nRun saved to ${runDir}\n` +
      `${totals.inputTokens} in / ${totals.outputTokens} out tokens, ` +
      `${(totals.latencyMs / 1000).toFixed(1)}s${totals.retries ? ` (${totals.retries} retries)` : ""}, ` +
      `cost: ${cost === null ? "unknown (add model to src/llm/pricing.ts)" : `$${cost.toFixed(4)}`}` +
      warnings.map((w) => `\nWARNING: ${w}`).join(""),
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
