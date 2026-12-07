/**
 * Required ONBOARDING.md sections. Single source of truth for:
 *  - the generator prompt (heading + mustAnswer go into it verbatim)
 *  - deterministic evals (is every section present?)
 * docs/onboarding-checklist.md explains why each section exists and how it is checked.
 *
 * FREEZE POINT: this is part of every generator's prompt. Edit freely until the
 * first real (non dry-run) eval run. After that, any edit changes all generators
 * (promptHash will differ) and means re-running every version, or the results
 * table compares different specs.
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
    mustAnswer:
      "Prerequisites (runtime versions, package manager, services), then each of: install, run locally, run tests, build. Skip any step the project doesn't have.",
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
