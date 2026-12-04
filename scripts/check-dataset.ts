/**
 * Validates the dataset: schema, unique ids, known repos, and that every
 * `evidence` path exists in the pinned clone (run `pnpm repos:fetch` first).
 * Usage: pnpm dataset:check
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  loadQuestionFiles,
  loadRepos,
  QuestionFileSchema,
  REPOS_DIR,
  type QuestionFile,
} from "../src/dataset/schema.ts";

const MIN_QUESTIONS_PER_REPO = 5;
const errors: string[] = [];
const warnings: string[] = [];

const repos = loadRepos();
const repoIds = new Set(repos.map((r) => r.id));
if (repoIds.size !== repos.length) errors.push("repos.yaml: duplicate repo ids");

const byRepo = new Map<string, QuestionFile>();
const categoryCounts = new Map<string, number>();

for (const { file, data } of loadQuestionFiles()) {
  const parsed = QuestionFileSchema.safeParse(data);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors.push(`${file}: ${issue.path.join(".")}: ${issue.message}`);
    }
    continue;
  }
  const qf = parsed.data;
  if (!repoIds.has(qf.repo)) errors.push(`${file}: unknown repo "${qf.repo}"`);
  if (byRepo.has(qf.repo)) errors.push(`${file}: second question file for "${qf.repo}"`);
  byRepo.set(qf.repo, qf);

  const ids = new Set<string>();
  const clone = join(REPOS_DIR, qf.repo);
  const cloned = existsSync(clone);
  if (!cloned) warnings.push(`${qf.repo}: not cloned, evidence paths not checked`);

  for (const q of qf.questions) {
    if (ids.has(q.id)) errors.push(`${file}: duplicate question id "${q.id}"`);
    ids.add(q.id);
    categoryCounts.set(q.category, (categoryCounts.get(q.category) ?? 0) + 1);
    if (cloned) {
      for (const p of q.evidence) {
        if (!existsSync(join(clone, p))) errors.push(`${file}: ${q.id}: evidence path not found: ${p}`);
      }
    }
  }
}

for (const repo of repos) {
  const n = byRepo.get(repo.id)?.questions.length ?? 0;
  if (n < MIN_QUESTIONS_PER_REPO) warnings.push(`${repo.id}: ${n} questions (target ${MIN_QUESTIONS_PER_REPO}-8)`);
}

const total = [...byRepo.values()].reduce((s, qf) => s + qf.questions.length, 0);
console.log(`Repos: ${repos.length}, question files: ${byRepo.size}, questions: ${total}`);
console.log(`By category: ${[...categoryCounts].map(([c, n]) => `${c}=${n}`).join(", ") || "-"}`);
for (const w of warnings) console.warn(`warn  ${w}`);
for (const e of errors) console.error(`error ${e}`);
process.exit(errors.length ? 1 : 0);
