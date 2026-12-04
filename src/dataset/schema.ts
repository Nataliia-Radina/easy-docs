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

export const QuestionSchema = z.object({
  id: z.string(),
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
export type QuestionFile = z.infer<typeof QuestionFileSchema>;

export const DATASET_DIR = "dataset";
export const REPOS_DIR = ".repos";

export function loadRepos(datasetDir = DATASET_DIR): Repo[] {
  const raw = parse(readFileSync(join(datasetDir, "repos.yaml"), "utf8"));
  return z.object({ repos: z.array(RepoSchema) }).parse(raw).repos;
}

export function loadQuestionFiles(datasetDir = DATASET_DIR): { file: string; data: unknown }[] {
  const dir = join(datasetDir, "questions");
  return readdirSync(dir)
    .filter((f) => /\.ya?ml$/.test(f) && !f.startsWith("_"))
    .map((f) => ({ file: join(dir, f), data: parse(readFileSync(join(dir, f), "utf8")) }));
}
