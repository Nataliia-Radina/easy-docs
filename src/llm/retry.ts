/**
 * Retries with backoff, counting attempts, so the caller can measure latency
 * of the successful attempt only and report how many retries it took.
 * Retries are ours (SDK retries are off) because SDK retries are invisible:
 * their backoff silently inflates latency.
 */

export interface RetryOptions {
  maxRetries: number;
  /** Base delay for exponential backoff: base, 2*base, 4*base... */
  baseDelayMs: number;
  isRetryable: (err: unknown) => boolean;
  /** Server-suggested delay (e.g. retry-after header), if any. */
  retryAfterMs?: (err: unknown) => number | undefined;
  sleep?: (ms: number) => Promise<void>;
}

export interface RetryResult<T> {
  value: T;
  retries: number;
  /** Duration of the successful attempt only. */
  latencyMs: number;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function withRetries<T>(fn: () => Promise<T>, opts: RetryOptions): Promise<RetryResult<T>> {
  const sleep = opts.sleep ?? defaultSleep;
  for (let attempt = 0; ; attempt++) {
    const started = performance.now();
    try {
      const value = await fn();
      return { value, retries: attempt, latencyMs: Math.round(performance.now() - started) };
    } catch (err) {
      if (attempt >= opts.maxRetries || !opts.isRetryable(err)) throw err;
      const backoff = opts.baseDelayMs * 2 ** attempt;
      // Jitter so parallel eval runs don't retry in lockstep.
      const delay = opts.retryAfterMs?.(err) ?? backoff * (0.75 + Math.random() * 0.5);
      await sleep(delay);
    }
  }
}
