import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

/**
 * Context = what the model knows about the repo.
 *
 * Mechanics (shared by all generators):  listFiles, renderTree, readWithBudget
 * Policy (one per generator):            FileSelector
 *
 * A new experiment usually means a new FileSelector, not a new collector.
 */

export interface KeyFile {
  path: string;
  content: string;
  truncated: boolean;
}

export interface RepoContext {
  repoName: string;
  files: string[];
  tree: string;
  treeTruncated: boolean;
  keyFiles: KeyFile[];
  /** Selected files that did not fit into the budget. */
  droppedFiles: string[];
  /** Total characters of everything that goes into the prompt. */
  totalChars: number;
}

export interface ContextLimits {
  maxTreeEntries: number;
  maxFileChars: number;
  maxTotalChars: number;
}

/**
 * Picks which files to read, from all tracked files.
 * Returns them in priority order: when the budget runs out, the tail is dropped.
 */
export type FileSelector = (files: string[]) => string[];

// ---------------------------------------------------------------------------
// Mechanics
// ---------------------------------------------------------------------------

const IGNORED_DIRS = new Set([
  ".git", "node_modules", "dist", "build", "out", "coverage",
  ".next", ".nuxt", ".output", ".turbo", ".cache", "vendor", ".idea", ".vscode",
]);

/** Tracked files via git (respects .gitignore), or a manual walk without git. */
export function listFiles(root: string): string[] {
  if (existsSync(join(root, ".git"))) {
    try {
      const out = execFileSync("git", ["ls-files", "-z"], {
        cwd: root,
        maxBuffer: 64 * 1024 * 1024,
      }).toString("utf8");
      return out.split("\0").filter(Boolean).sort();
    } catch {
      // fall through to manual walk
    }
  }
  const result: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name)) walk(join(dir, entry.name));
      } else if (entry.isFile()) {
        result.push(relative(root, join(dir, entry.name)).split(sep).join("/"));
      }
    }
  };
  walk(root);
  return result.sort();
}

/** Indented tree, e.g. "src/\n  cli.ts". Depth-first, capped by number of lines. */
export function renderTree(files: string[], maxEntries: number): { tree: string; truncated: boolean } {
  const lines: string[] = [];
  const seenDirs = new Set<string>();
  let truncated = false;

  for (const file of files) {
    const parts = file.split("/");
    for (let depth = 0; depth < parts.length; depth++) {
      const isFile = depth === parts.length - 1;
      const key = parts.slice(0, depth + 1).join("/");
      if (!isFile && seenDirs.has(key)) continue;
      if (lines.length >= maxEntries) {
        truncated = true;
        break;
      }
      if (!isFile) seenDirs.add(key);
      lines.push(`${"  ".repeat(depth)}${parts[depth]}${isFile ? "" : "/"}`);
    }
    if (truncated) break;
  }
  if (truncated) lines.push(`... (${files.length} files total, tree truncated)`);
  return { tree: lines.join("\n"), truncated };
}

/**
 * Reads files in the given order until the budget is spent.
 * `usedChars` is what the rest of the prompt (the tree) already takes.
 * Unreadable files are skipped; files that don't fit go to `dropped`.
 */
export function readWithBudget(
  root: string,
  paths: string[],
  limits: Pick<ContextLimits, "maxFileChars" | "maxTotalChars">,
  usedChars: number,
): { keyFiles: KeyFile[]; dropped: string[]; totalChars: number } {
  const keyFiles: KeyFile[] = [];
  let totalChars = usedChars;

  for (let i = 0; i < paths.length; i++) {
    const path = paths[i]!;
    const budget = Math.min(limits.maxFileChars, limits.maxTotalChars - totalChars);
    if (budget <= 0) {
      return { keyFiles, dropped: paths.slice(i), totalChars };
    }
    let content: string;
    try {
      content = readFileSync(join(root, path), "utf8");
    } catch {
      continue;
    }
    const truncated = content.length > budget;
    if (truncated) content = content.slice(0, budget);
    keyFiles.push({ path, content, truncated });
    totalChars += content.length;
  }
  return { keyFiles, dropped: [], totalChars };
}

export function collectContext(
  root: string,
  selector: FileSelector,
  limits: ContextLimits,
): RepoContext {
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    throw new Error(`Not a directory: ${root}`);
  }

  const files = listFiles(root);
  const { tree, truncated: treeTruncated } = renderTree(files, limits.maxTreeEntries);
  const { keyFiles, dropped, totalChars } = readWithBudget(root, selector(files), limits, tree.length);

  const repoName = root.replace(/[/\\]+$/, "").split(/[/\\]/).pop() ?? "repo";
  return { repoName, files, tree, treeTruncated, keyFiles, droppedFiles: dropped, totalChars };
}

// ---------------------------------------------------------------------------
// Policies
// ---------------------------------------------------------------------------

// Root-level files that usually tell you how a project runs.
const ROOT_KEY_FILE_PATTERNS: RegExp[] = [
  /^readme(\.[a-z]+)?$/i,
  /^contributing(\.[a-z]+)?$/i,
  /^package\.json$/,
  /^pnpm-workspace\.yaml$/,
  /^(turbo|nx|lerna)\.json$/,
  /^tsconfig(\..+)?\.json$/,
  /^(vite|vitest|vue|nuxt|next|webpack|rollup|jest|playwright)\.config\.[cm]?[jt]s$/,
  /^dockerfile$/i,
  /^docker-compose(\..+)?\.ya?ml$/,
  /^compose\.ya?ml$/,
  /^\.env\.(example|sample|template)$/,
  /^makefile$/i,
  /^\.nvmrc$/,
  /^\.node-version$/,
];

/**
 * v1 policy: root-level config/docs files only, in alphabetical order
 * (uppercase sorts first). Priority is accidental, kept as-is for the baseline.
 */
export const selectRootKeyFiles: FileSelector = (files) =>
  files.filter((f) => !f.includes("/") && ROOT_KEY_FILE_PATTERNS.some((re) => re.test(f)));
