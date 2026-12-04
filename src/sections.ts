/**
 * Required ONBOARDING.md sections. Single source of truth for:
 *  - the generator prompt (what to write)
 *  - deterministic evals (is every section present?)
 * Keep in sync with docs/onboarding-checklist.md, which explains the "why".
 */
export interface SectionSpec {
  id: string;
  heading: string;
  /** What a good section must answer. Goes into the prompt. */
  mustAnswer: string;
}

export const REQUIRED_SECTIONS: SectionSpec[] = [
  {
    id: "overview",
    heading: "What this project is",
    mustAnswer: "What the project does, who uses it, what kind of project it is (app, API, library, monorepo).",
  },
  {
    id: "quickstart",
    heading: "Getting started",
    mustAnswer: "Prerequisites (runtime versions, package manager, services), install, run in dev mode, run tests, build.",
  },
  {
    id: "architecture",
    heading: "Architecture",
    mustAnswer: "Main parts of the system and how data/requests flow between them.",
  },
  {
    id: "key-folders",
    heading: "Key folders",
    mustAnswer: "The folders/files a newcomer will touch first and what lives in each.",
  },
  {
    id: "first-steps",
    heading: "Where to start",
    mustAnswer: "A concrete path for the first day: which file to read first, a small change to try.",
  },
  {
    id: "gotchas",
    heading: "Gotchas",
    mustAnswer: "Non-obvious things: required env vars, version pins, slow or flaky steps, generated code.",
  },
];
