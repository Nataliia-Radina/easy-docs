# EasyDocs

AI powered tool for analyzing, generating and improving engineering documentation

## The idea
Help developers understand unfamiliar codebases faster by identifying documentation gaps and suggesting improvements

The first deliverable is a CLI that writes `ONBOARDING.md` for a repository, plus an
eval harness that measures how good that document is, so every change to the
generator is backed by numbers.

## Usage

```bash
pnpm install
export ANTHROPIC_API_KEY=...

pnpm gen path/to/repo                 # writes path/to/repo/ONBOARDING.md
pnpm gen path/to/repo --dry-run       # prints the prompt and its size, no API call
pnpm gen path/to/repo -g v1 -m claude-haiku-5-5
```

Each run also saves `runs/<generator>/<repo>/ONBOARDING.md` and `meta.json`
(tokens, latency, cost) for later comparison.

## Dataset

```bash
pnpm repos:fetch      # clone dataset/repos.yaml into .repos/ at pinned commits
pnpm dataset:check    # validate questions, check evidence paths exist
```

- `dataset/repos.yaml`: evaluation repositories, pinned to a commit
- `dataset/questions/<repo-id>.yaml`: questions with reference answers (see `_template.yaml`)
- `docs/onboarding-checklist.md`: what a good onboarding doc must contain

## Structure

```
src/
  cli.ts               CLI entry
  sections.ts          required ONBOARDING.md sections (prompt + evals)
  context/collect.ts   file tree + key files
  generators/          one file per experiment (v1 = baseline)
  llm/                 Claude client, pricing
  dataset/schema.ts    dataset format (zod)
scripts/               fetch-repos, check-dataset
```

## Roadmap

- [x] v1 baseline generator
- [ ] Dataset: 10-15 repos, 80-100 questions
- [ ] Evals (Evalite): deterministic checks, LLM-as-judge, cost/latency
- [ ] Experiments: v2 smart file selection, v3 plan then write, v4 cheap vs strong model
- [ ] Results table, GitHub Action, write-ups
