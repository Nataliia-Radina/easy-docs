import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

/**
 * v1 context: file tree + a fixed set of root-level "key files".
 * Intentionally naive: no ranking, no reading of source code.
 * Smarter selection is experiment v2.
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
  /** Total characters of everything that goes into the prompt. */
  totalChars: number;
}

export interface CollectOptions {
  maxTreeEntries?: number;
  maxFileChars?: number;
  maxTotalChars?: number;
}

const IGNORED_DIRS = new Set([
  ".git", "node_modules", "dist", "build", "out", "coverage",
  ".next", ".nuxt", ".output", ".turbo", ".cache", "vendor", ".idea", ".vscode",
]);

// Root-level files that usually tell you how a project runs.
const KEY_FILE_PATTERNS: RegExp[] = [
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

/** Indented tree, e.g. "src/\n  cli.ts". Capped by number of entries. */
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

export function collectContext(root: string, opts: CollectOptions = {}): RepoContext {
  const maxTreeEntries = opts.maxTreeEntries ?? 400;
  const maxFileChars = opts.maxFileChars ?? 8_000;
  const maxTotalChars = opts.maxTotalChars ?? 120_000;

  if (!existsSync(root) || !statSync(root).isDirectory()) {
    throw new Error(`Not a directory: ${root}`);
  }

  const files = listFiles(root);
  const { tree, truncated: treeTruncated } = renderTree(files, maxTreeEntries);

  let totalChars = tree.length;
  const keyFiles: KeyFile[] = [];
  const rootFiles = files.filter((f) => !f.includes("/"));

  for (const path of rootFiles) {
    if (!KEY_FILE_PATTERNS.some((re) => re.test(path))) continue;
    let content: string;
    try {
      content = readFileSync(join(root, path), "utf8");
    } catch {
      continue;
    }
    const budget = Math.min(maxFileChars, maxTotalChars - totalChars);
    if (budget <= 0) break;
    const truncated = content.length > budget;
    if (truncated) content = content.slice(0, budget);
    keyFiles.push({ path, content, truncated });
    totalChars += content.length;
  }

  const repoName = root.replace(/[/\\]+$/, "").split(/[/\\]/).pop() ?? "repo";
  return { repoName, files, tree, treeTruncated, keyFiles, totalChars };
}
