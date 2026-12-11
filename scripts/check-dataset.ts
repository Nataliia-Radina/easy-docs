/**
 * Validates the dataset: schema and structure (shared with the eval harness
 * via validateDataset), plus checks that need the clones: every `evidence`
 * path exists at the pinned commit (run `pnpm repos:fetch` first).
 * Usage: pnpm dataset:check
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { REPOS_DIR, validateDataset } from "../src/dataset/schema.ts";

const MIN_QUESTIONS_PER_REPO = 5;
const { dataset, issues: errors } = validateDataset();
const warnings: string[] = [];
const count = (key: "category" | "kind") => {
  const m = new Map<string, number>();
  for (const qs of dataset.questions.values()) for (const q of qs) m.set(q[key], (m.get(q[key]) ?? 0) + 1);
  return [...m].map(([k, n]) => `${k}=${n}`).join(", ") || "-";
};

for (const [repo, qs] of dataset.questions) {
  const clone = join(REPOS_DIR, repo);
  if (!existsSync(clone)) {
    warnings.push(`${repo}: not cloned, evidence paths not checked`);
    continue;
  }
  for (const q of qs) {
    for (const p of q.evidence) {
      if (!existsSync(join(clone, p))) errors.push(`${repo}: ${q.id}: evidence path not found: ${p}`);
    }
  }
}

for (const repo of dataset.repos) {
  const n = dataset.questions.get(repo.id)?.length ?? 0;
  if (n < MIN_QUESTIONS_PER_REPO) warnings.push(`${repo.id}: ${n} questions (target ${MIN_QUESTIONS_PER_REPO}-8)`);
}

const total = [...dataset.questions.values()].reduce((s, qs) => s + qs.length, 0);
console.log(`Repos: ${dataset.repos.length}, question files: ${dataset.questions.size}, questions: ${total}`);
console.log(`By kind: ${count("kind")}`);
console.log(`By category: ${count("category")}`);
for (const w of warnings) console.warn(`warn  ${w}`);
for (const e of errors) console.error(`error ${e}`);
process.exit(errors.length ? 1 : 0);
