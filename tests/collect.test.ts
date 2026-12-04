import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { collectContext, renderTree } from "../src/context/collect.ts";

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

describe("collectContext", () => {
  it("picks root key files and skips node_modules and nested configs", () => {
    const root = fixture({
      "package.json": '{"scripts":{"dev":"vite"}}',
      "README.md": "# Hi",
      "vite.config.ts": "export default {}",
      "src/main.ts": "console.log(1)",
      "packages/x/package.json": "{}",
      "node_modules/foo/index.js": "",
    });
    const ctx = collectContext(root);
    expect(ctx.keyFiles.map((f) => f.path).sort()).toEqual(["README.md", "package.json", "vite.config.ts"]);
    expect(ctx.files).not.toContain("node_modules/foo/index.js");
    expect(ctx.files).toContain("packages/x/package.json");
  });

  it("respects the total budget", () => {
    const root = fixture({ "README.md": "x".repeat(10_000) });
    const ctx = collectContext(root, { maxTotalChars: 1_000 });
    expect(ctx.totalChars).toBeLessThanOrEqual(1_000);
    expect(ctx.keyFiles[0]?.truncated).toBe(true);
  });
});
