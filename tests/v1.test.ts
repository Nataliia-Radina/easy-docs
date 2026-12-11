import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { LLM } from "../src/generators/types.ts";
import { v1 } from "../src/generators/v1.ts";
import type { CompletionRequest } from "../src/llm/client.ts";

describe("v1 generator", () => {
  it("makes one call with the repo context and returns the model's text", async () => {
    const root = mkdtempSync(join(tmpdir(), "easy-docs-"));
    writeFileSync(join(root, "package.json"), '{"scripts":{"dev":"vite"}}');

    const requests: CompletionRequest[] = [];
    const fakeLLM: LLM = async (req) => {
      requests.push(req);
      return {
        text: "# Onboarding",
        model: req.model,
        inputTokens: 100,
        outputTokens: 20,
        cacheCreationTokens: 0,
        cacheReadTokens: 0,
        latencyMs: 5,
        retries: 0,
        stopReason: "end_turn",
      };
    };

    const result = await v1.generate(root, { model: "fake", llm: fakeLLM });

    expect(requests).toHaveLength(1);
    expect(requests[0]?.prompt).toContain('"dev":"vite"');
    expect(result.markdown).toBe("# Onboarding");
    expect(result.contextFiles).toEqual(["package.json"]);
  });
});
