import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { isRetryable } from "../src/llm/client.ts";
import { costUsd, PRICING } from "../src/llm/pricing.ts";
import { withRetries } from "../src/llm/retry.ts";

const noSleep = async () => {};

describe("withRetries", () => {
  it("retries retryable errors, counts them, measures only the successful attempt", async () => {
    let calls = 0;
    const sleeps: number[] = [];
    const res = await withRetries(
      async () => {
        calls++;
        if (calls < 3) throw new Error("overloaded");
        return "ok";
      },
      { maxRetries: 2, baseDelayMs: 1000, isRetryable: () => true, sleep: async (ms) => void sleeps.push(ms) },
    );
    expect(res.value).toBe("ok");
    expect(res.retries).toBe(2);
    expect(sleeps).toHaveLength(2);
    expect(res.latencyMs).toBeLessThan(50); // sleeps are not counted
  });

  it("gives up after maxRetries", async () => {
    let calls = 0;
    const run = withRetries(
      async () => {
        calls++;
        throw new Error("down");
      },
      { maxRetries: 2, baseDelayMs: 1, isRetryable: () => true, sleep: noSleep },
    );
    await expect(run).rejects.toThrow("down");
    expect(calls).toBe(3);
  });

  it("does not retry non-retryable errors", async () => {
    let calls = 0;
    const run = withRetries(
      async () => {
        calls++;
        throw new Error("bad request");
      },
      { maxRetries: 2, baseDelayMs: 1, isRetryable: () => false, sleep: noSleep },
    );
    await expect(run).rejects.toThrow();
    expect(calls).toBe(1);
  });

  it("prefers server retry-after delay", async () => {
    const sleeps: number[] = [];
    let calls = 0;
    await withRetries(
      async () => {
        if (calls++ === 0) throw new Error("429");
        return 1;
      },
      { maxRetries: 1, baseDelayMs: 1000, isRetryable: () => true, retryAfterMs: () => 7000, sleep: async (ms) => void sleeps.push(ms) },
    );
    expect(sleeps).toEqual([7000]);
  });
});

describe("isRetryable", () => {
  const apiError = (status: number) => Anthropic.APIError.generate(status, {}, "x", new Headers());
  it("retries 429, 5xx and connection errors, not 400/401", () => {
    expect(isRetryable(apiError(429))).toBe(true);
    expect(isRetryable(apiError(529))).toBe(true);
    expect(isRetryable(new Anthropic.APIConnectionError({ message: "x" }))).toBe(true);
    expect(isRetryable(apiError(400))).toBe(false);
    expect(isRetryable(apiError(401))).toBe(false);
    expect(isRetryable(new Error("random"))).toBe(false);
  });
});

describe("costUsd", () => {
  it("is null for unknown models and counts cache tokens for known ones", () => {
    const usage = { inputTokens: 1_000_000, outputTokens: 1_000_000, cacheCreationTokens: 1_000_000, cacheReadTokens: 1_000_000 };
    expect(costUsd({ model: "unknown-model", ...usage })).toBeNull();
    PRICING["test-model"] = { input: 1, output: 2, cacheWrite: 3, cacheRead: 4 };
    expect(costUsd({ model: "test-model-20260101", ...usage })).toBe(10);
    delete PRICING["test-model"];
  });
});
