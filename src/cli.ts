#!/usr/bin/env -S npx tsx
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { getGenerator, GENERATORS } from "./generators/index.ts";
import { complete, DEFAULT_MODEL } from "./llm/client.ts";
import { dryRunLLM } from "./llm/dry-run.ts";
import { totalCostUsd } from "./llm/pricing.ts";

const HELP = `Usage: easy-docs <repo-path> [options]

Generates ONBOARDING.md for a local repository.

Options:
  -g, --generator <id>  Generator version (${Object.keys(GENERATORS).join(", ")}). Default: v1
  -m, --model <id>      Claude model. Default: ${DEFAULT_MODEL}
  -o, --out <file>      Where to write the doc. Default: <repo-path>/ONBOARDING.md
      --runs-dir <dir>  Where to save a copy + run metadata. Default: ./runs
      --dry-run         Print the prompt and its size, don't call the API
  -h, --help            Show help
`;

async function main() {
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
  const generator = getGenerator(values.generator);
  const dryRun = values["dry-run"];
  const result = await generator.generate(repoRoot, {
    model: values.model,
    llm: dryRun ? dryRunLLM : complete,
  });

  // Same generator + same pinned repo must give the same hash.
  // A different hash means the generator itself changed: old runs are not comparable.
  const promptHash = createHash("sha256")
    .update(JSON.stringify(result.prompts))
    .digest("hex")
    .slice(0, 12);

  if (dryRun) {
    for (const p of result.prompts) {
      console.log(`--- system ---\n${p.system}\n\n--- prompt ---\n${p.prompt}\n`);
    }
    // ~4 chars per token is a rough estimate for English/code.
    console.error(
      `[dry-run] ${generator.id}: ${result.calls.length} call(s), files: ${result.contextFiles.join(", ") || "-"}\n` +
        (result.droppedFiles.length ? `[dry-run] dropped (budget): ${result.droppedFiles.join(", ")}\n` : "") +
        `[dry-run] promptHash ${promptHash}\n` +
        `[dry-run] context ${result.contextChars} chars, ~${Math.round(result.contextChars / 4)} tokens`,
    );
    return;
  }

  const { markdown } = result;
  const outPath = resolve(values.out ?? join(repoRoot, "ONBOARDING.md"));
  writeFileSync(outPath, markdown);

  // Raw numbers only: cost is derived from tokens (see pricing.ts), not stored.
  const sum = (key: "inputTokens" | "outputTokens" | "cacheCreationTokens" | "cacheReadTokens" | "latencyMs" | "retries") =>
    result.calls.reduce((acc, c) => acc + c[key], 0);
  const totals = {
    inputTokens: sum("inputTokens"),
    outputTokens: sum("outputTokens"),
    cacheCreationTokens: sum("cacheCreationTokens"),
    cacheReadTokens: sum("cacheReadTokens"),
    latencyMs: sum("latencyMs"),
    retries: sum("retries"),
  };
  const cost = totalCostUsd(result.calls);

  const runDir = resolve(values["runs-dir"], generator.id, basename(repoRoot));
  mkdirSync(runDir, { recursive: true });
  writeFileSync(join(runDir, "ONBOARDING.md"), markdown);
  writeFileSync(
    join(runDir, "meta.json"),
    JSON.stringify(
      {
        generator: generator.id,
        model: values.model,
        repo: basename(repoRoot),
        createdAt: new Date().toISOString(),
        promptHash,
        contextFiles: result.contextFiles,
        droppedFiles: result.droppedFiles,
        contextChars: result.contextChars,
        ...totals,
        calls: result.calls.map(({ text: _text, ...rest }) => rest),
      },
      null,
      2,
    ),
  );

  const truncatedWarning = result.calls.some((c) => c.stopReason === "max_tokens")
    ? " (WARNING: hit max_tokens, doc may be cut off)"
    : "";
  console.log(
    `Wrote ${outPath}${truncatedWarning}\n` +
      `${totals.inputTokens} in / ${totals.outputTokens} out tokens, ` +
      `${(totals.latencyMs / 1000).toFixed(1)}s${totals.retries ? ` (${totals.retries} retries)` : ""}, ` +
      `cost: ${cost === null ? "unknown (add model to src/llm/pricing.ts)" : `$${cost.toFixed(4)}`}`,
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
