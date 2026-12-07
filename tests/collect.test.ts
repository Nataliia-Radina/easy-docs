import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  collectContext,
  readWithBudget,
  renderTree,
  selectRootKeyFiles,
} from "../src/context/collect.ts";

const LIMITS = { maxTreeEntries: 400, maxFileChars: 8_000, maxTotalChars: 120_000 };

function fixture(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "easy-docs-"));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

describe("renderTree", () => {
  it("prints each directory once and indents children", () => {
    const { tree } = renderTree(["a.ts", "src/b.ts", "src/c/d.ts"], 100);
    expect(tree).toBe(["a.ts", "src/", "  b.ts", "  c/", "    d.ts"].join("\n"));
  });

  it("truncates and reports it", () => {
    const { tree, truncated } = renderTree(["a", "b", "c"], 2);
    expect(truncated).toBe(true);
    expect(tree).toContain("3 files total");
  });
});

describe("selectRootKeyFiles", () => {
  it("keeps root configs/docs only, in input order", () => {
    const files = ["README.md", "package.json", "packages/x/package.json", "src/main.ts", "vite.config.ts"];
    expect(selectRootKeyFiles(files)).toEqual(["README.md", "package.json", "vite.config.ts"]);
  });
});

describe("readWithBudget", () => {
  it("truncates the file that crosses the budget and drops the rest, in order", () => {
    const root = fixture({ "a.md": "x".repeat(600), "b.md": "y".repeat(600), "c.md": "z" });
    const res = readWithBudget(root, ["a.md", "b.md", "c.md"], { maxFileChars: 8_000, maxTotalChars: 1_000 }, 0);
    expect(res.keyFiles.map((f) => [f.path, f.truncated])).toEqual([["a.md", false], ["b.md", true]]);
    expect(res.dropped).toEqual(["c.md"]);
    expect(res.totalChars).toBe(1_000);
  });

  it("skips unreadable files without dropping the rest", () => {
    const root = fixture({ "b.md": "ok" });
    const res = readWithBudget(root, ["missing.md", "b.md"], { maxFileChars: 100, maxTotalChars: 100 }, 0);
    expect(res.keyFiles.map((f) => f.path)).toEqual(["b.md"]);
    expect(res.dropped).toEqual([]);
  });
});

describe("collectContext", () => {
  it("uses the selector and skips node_modules", () => {
    const root = fixture({
      "package.json": '{"scripts":{"dev":"vite"}}',
      "README.md": "# Hi",
      "src/main.ts": "console.log(1)",
      "node_modules/foo/index.js": "",
    });
    const ctx = collectContext(root, selectRootKeyFiles, LIMITS);
    expect(ctx.keyFiles.map((f) => f.path)).toEqual(["README.md", "package.json"]);
    expect(ctx.files).not.toContain("node_modules/foo/index.js");
    expect(ctx.droppedFiles).toEqual([]);
  });

  it("respects the total budget including the tree", () => {
    const root = fixture({ "README.md": "x".repeat(10_000) });
    const ctx = collectContext(root, selectRootKeyFiles, { ...LIMITS, maxTotalChars: 1_000 });
    expect(ctx.totalChars).toBeLessThanOrEqual(1_000);
    expect(ctx.keyFiles[0]?.truncated).toBe(true);
  });
});
