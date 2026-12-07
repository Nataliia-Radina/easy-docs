import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { z } from "zod";

export const REPO_TYPES = ["vue-app", "node-api", "monorepo", "library", "legacy", "other"] as const;

export const RepoSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/, "id: lowercase, digits, dashes"),
  url: z.string().url(),
  /** Pinned commit SHA: the dataset answers are only true for this commit. */
  ref: z.string().regex(/^[0-9a-f]{40}$/, "ref must be a full 40-char commit SHA"),
  type: z.enum(REPO_TYPES),
  notes: z.string().optional(),
});

export const QUESTION_CATEGORIES = [
  "run", "test", "build", "setup", "structure", "architecture", "config", "gotcha",
] as const;

/**
 * exact: one right string (a command, a path). Checked by normalized string
 *        match against answer + acceptable, no LLM judge needed.
 * free:  needs understanding ("what else does npm test do?"). LLM judge.
 * Running the judge on exact questions too gives free judge calibration.
 */
export const QUESTION_KINDS = ["exact", "free"] as const;

export const QuestionSchema = z.object({
  id: z.string(),
  kind: z.enum(QUESTION_KINDS),
  category: z.enum(QUESTION_CATEGORIES),
  question: z.string().min(5),
  /** Reference answer, short and checkable: a command, a path, a fact. */
  answer: z.string().min(1),
  /** Other answers that count as fully correct (e.g. "pnpm run dev" for "pnpm dev"). */
  acceptable: z.array(z.string()).default([]),
  /** Paths in the repo that prove the answer. Checked against the clone. */
  evidence: z.array(z.string()).min(1),
});

export const QuestionFileSchema = z.object({
  repo: z.string(),
  questions: z.array(QuestionSchema).min(1),
});

export type Repo = z.infer<typeof RepoSchema>;
export type Question = z.infer<typeof QuestionSchema>;

export const DATASET_DIR = "dataset";
export const REPOS_DIR = ".repos";

export interface Dataset {
  repos: Repo[];
  /** repo id -> its questions. Repos without a question file are absent. */
  questions: Map<string, Question[]>;
}

export class DatasetError extends Error {
  constructor(readonly issues: string[]) {
    super(`Invalid dataset:\n${issues.map((i) => `  - ${i}`).join("\n")}`);
  }
}

export function loadRepos(datasetDir = DATASET_DIR): Repo[] {
  const raw = parse(readFileSync(join(datasetDir, "repos.yaml"), "utf8"));
  return z.object({ repos: z.array(RepoSchema) }).parse(raw).repos;
}

/**
 * Loads and validates everything, collecting all issues instead of stopping
 * at the first one. Structural rules live here (not in check-dataset) because
 * the eval harness relies on them too: known repo ids, unique question ids,
 * one question file per repo.
 */
export function validateDataset(datasetDir = DATASET_DIR): { dataset: Dataset; issues: string[] } {
  const issues: string[] = [];
  const repos = loadRepos(datasetDir);
  const repoIds = new Set(repos.map((r) => r.id));
  if (repoIds.size !== repos.length) issues.push("repos.yaml: duplicate repo ids");

  const questions = new Map<string, Question[]>();
  const dir = join(datasetDir, "questions");
  const files = readdirSync(dir).filter((f) => /\.ya?ml$/.test(f) && !f.startsWith("_"));

  for (const name of files) {
    const file = join(dir, name);
    const parsed = QuestionFileSchema.safeParse(parse(readFileSync(file, "utf8")));
    if (!parsed.success) {
      for (const issue of parsed.error.issues) issues.push(`${file}: ${issue.path.join(".")}: ${issue.message}`);
      continue;
    }
    const { repo, questions: qs } = parsed.data;
    if (!repoIds.has(repo)) issues.push(`${file}: unknown repo "${repo}"`);
    if (questions.has(repo)) issues.push(`${file}: second question file for "${repo}"`);

    const ids = new Set<string>();
    for (const q of qs) {
      if (ids.has(q.id)) issues.push(`${file}: duplicate question id "${q.id}"`);
      ids.add(q.id);
    }
    questions.set(repo, qs);
  }
  return { dataset: { repos, questions }, issues };
}

/** For the eval harness: typed dataset or a DatasetError listing every problem. */
export function loadDataset(datasetDir = DATASET_DIR): Dataset {
  const { dataset, issues } = validateDataset(datasetDir);
  if (issues.length) throw new DatasetError(issues);
  return dataset;
}
