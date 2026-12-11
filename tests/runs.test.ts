import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { LLM } from "../src/generators/types.ts";
import { v1 } from "../src/generators/v1.ts";
import { runGeneration, saveRun } from "../src/runs.ts";

const fakeLLM: LLM = async (req) => ({
  text: "# Onboarding",
  model: req.model,
  inputTokens: 100,
  outputTokens: 20,
  cacheCreationTokens: 0,
  cacheReadTokens: 0,
  latencyMs: 5,
  retries: 1,
  stopReason: "end_turn",
});

function gitRepo(): string {
  const root = mkdtempSync(join(tmpdir(), "easy-docs-"));
  writeFileSync(join(root, "package.json"), '{"scripts":{"test":"vitest"}}');
  const git = (...args: string[]) =>
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: root });
  git("init", "-q");
  git("add", ".");
  git("commit", "-q", "-m", "init");
  return root;
}

describe("runGeneration", () => {
  it("records repo commit, dirty state, hash and totals", async () => {
    const root = gitRepo();
    const run = await runGeneration({ generator: v1, repoRoot: root, model: "fake", llm: fakeLLM });
    expect(run.repoCommit).toMatch(/^[0-9a-f]{40}$/);
    expect(run.repoDirty).toBe(false);
    expect(run.promptHash).toMatch(/^[0-9a-f]{12}$/);
    expect(run.totals).toMatchObject({ inputTokens: 100, outputTokens: 20, retries: 1 });

    // Untracked files (e.g. an earlier ONBOARDING.md) don't make it dirty...
    writeFileSync(join(root, "ONBOARDING.md"), "old");
    expect((await runGeneration({ generator: v1, repoRoot: root, model: "fake", llm: fakeLLM })).repoDirty).toBe(false);
    // ...modified tracked files do.
    writeFileSync(join(root, "package.json"), "{}");
    expect((await runGeneration({ generator: v1, repoRoot: root, model: "fake", llm: fakeLLM })).repoDirty).toBe(true);
  });
});

describe("saveRun", () => {
  it("never overwrites and keeps prompts and call outputs", async () => {
    const root = gitRepo();
    const runsDir = mkdtempSync(join(tmpdir(), "runs-"));
    const run = await runGeneration({ generator: v1, repoRoot: root, model: "claude/x", llm: fakeLLM });

    const a = saveRun(run, runsDir);
    const b = saveRun(run, runsDir);
    expect(a).not.toBe(b);
    expect(readdirSync(join(a, ".."))).toHaveLength(2);
    expect(a).toContain(join("v1", "claude_x"));

    expect(readFileSync(join(a, "ONBOARDING.md"), "utf8")).toBe("# Onboarding");
    expect(JSON.parse(readFileSync(join(a, "prompts.json"), "utf8"))).toHaveLength(1);
    expect(existsSync(join(a, "calls", "1.md"))).toBe(true);
    const meta = JSON.parse(readFileSync(join(a, "meta.json"), "utf8"));
    expect(meta.markdown).toBeUndefined();
    expect(meta.calls[0].text).toBeUndefined();
    expect(meta.repoCommit).toBe(run.repoCommit);
  });
});
