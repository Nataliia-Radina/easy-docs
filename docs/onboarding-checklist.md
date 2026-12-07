# What makes a good ONBOARDING.md

> Draft. This is the core expertise of the project: edit it until it matches
> what *you* needed on your worst onboarding.
>
> **What** each section must answer lives only in [`src/sections.ts`](../src/sections.ts)
> (it goes into the prompt verbatim). This file is the **why** and **how it is checked**.

The reader: an experienced developer who has never seen this repo and wants to
ship a small change within 1-3 days.

| Section | Why it matters | How it is checked |
| --- | --- | --- |
| What this project is | Frames everything else | Section present; judge: overview questions |
| Getting started | #1 reason onboarding stalls | Every command exists in `scripts` / Makefile; dataset `run`/`test`/`build`/`setup` questions |
| Architecture | Prevents "where does this happen?" hunting | Judge: `architecture` questions |
| Key folders | Big trees are noise without a map | Every mentioned path exists in the repo; `structure` questions |
| Where to start | Turns reading into doing | Section present; mentioned paths exist |
| Gotchas | The knowledge that usually lives in people's heads | `gotcha`/`config` questions |

## Anti-patterns (should lower the score)

- Commands or paths that don't exist in the repo (hallucinations).
- Generic advice that fits any project ("follow best practices", "read the code").
- Restating the README instead of adding what's missing from it.
- Wrong package manager (`npm` in a `pnpm` repo).

## Open questions

- Length limit? A great doc that takes 20 minutes to read is still a bad onboarding.
- Should "Where to start" be graded at all, or is it too subjective for evals?
- Monorepos: one doc at the root or one per package?
