/**
 * Clones every repo from dataset/repos.yaml into .repos/<id> at the pinned commit.
 * Usage: pnpm repos:fetch [id ...]
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { loadRepos, REPOS_DIR } from "../src/dataset/schema.ts";

const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", args, { cwd, stdio: ["ignore", "pipe", "inherit"] }).toString().trim();

const only = new Set(process.argv.slice(2));
const repos = loadRepos().filter((r) => only.size === 0 || only.has(r.id));
mkdirSync(REPOS_DIR, { recursive: true });

for (const repo of repos) {
  const dir = join(REPOS_DIR, repo.id);
  if (existsSync(join(dir, ".git"))) {
    if (git(dir, "rev-parse", "HEAD") === repo.ref) {
      console.log(`✓ ${repo.id} already at ${repo.ref.slice(0, 7)}`);
      continue;
    }
  } else {
    mkdirSync(dir, { recursive: true });
    git(dir, "init", "-q");
    git(dir, "remote", "add", "origin", repo.url);
  }
  console.log(`↓ ${repo.id} @ ${repo.ref.slice(0, 7)}`);
  git(dir, "fetch", "-q", "--depth", "1", "origin", repo.ref);
  git(dir, "checkout", "-q", "--force", "FETCH_HEAD");
}
