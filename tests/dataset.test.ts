import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DatasetError, loadDataset, validateDataset } from "../src/dataset/schema.ts";

const SHA = "a".repeat(40);

function dataset(questionFiles: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "dataset-"));
  mkdirSync(join(dir, "questions"));
  writeFileSync(
    join(dir, "repos.yaml"),
    `repos:\n  - { id: ky, url: "https://github.com/sindresorhus/ky", ref: "${SHA}", type: library }\n`,
  );
  for (const [name, body] of Object.entries(questionFiles)) writeFileSync(join(dir, "questions", name), body);
  return dir;
}

const q = (id: string, extra = "") =>
  `  - { id: ${id}, kind: exact, category: test, question: "How to test?", answer: npm test, evidence: [package.json]${extra} }\n`;

describe("loadDataset", () => {
  it("returns typed questions per repo and ignores _ files", () => {
    const dir = dataset({ "ky.yaml": `repo: ky\nquestions:\n${q("a")}`, "_template.yaml": "garbage: [" });
    const ds = loadDataset(dir);
    expect(ds.questions.get("ky")?.[0]).toMatchObject({ id: "a", kind: "exact", acceptable: [] });
  });

  it("collects all structural issues at once", () => {
    const dir = dataset({
      "ky.yaml": `repo: ky\nquestions:\n${q("a")}${q("a")}`,
      "other.yaml": `repo: nope\nquestions:\n${q("b")}`,
    });
    const { issues } = validateDataset(dir);
    expect(issues.some((i) => i.includes('duplicate question id "a"'))).toBe(true);
    expect(issues.some((i) => i.includes('unknown repo "nope"'))).toBe(true);
    expect(() => loadDataset(dir)).toThrow(DatasetError);
  });

  it("requires kind", () => {
    const dir = dataset({
      "ky.yaml": `repo: ky\nquestions:\n  - { id: a, category: test, question: "How to test?", answer: x, evidence: [p] }\n`,
    });
    expect(validateDataset(dir).issues.some((i) => i.includes("kind"))).toBe(true);
  });
});
