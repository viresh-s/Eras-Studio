import { afterEach, describe, expect, it, vi } from "vitest";
import { assertRateLimit, checkRateLimit } from "@/lib/security/rateLimiter";

describe("rateLimiter", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows requests within the configured window and blocks once exceeded", () => {
    const key = `rl-options-${Date.now()}-${Math.random()}`;

    const first = checkRateLimit({ key, limit: 2, windowMs: 10_000 });
    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(1);
    expect(first.retryAfterSeconds).toBe(0);

    const second = checkRateLimit({ key, limit: 2, windowMs: 10_000 });
    expect(second.allowed).toBe(true);
    expect(second.remaining).toBe(0);

    const blocked = checkRateLimit({ key, limit: 2, windowMs: 10_000 });
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });

  it("resets the quota once the rate limit window expires", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));

    const key = "rl-window-reset";
    expect(checkRateLimit(key, { maxRequests: 1, windowSeconds: 5 }).allowed).toBe(true);
    expect(checkRateLimit(key, { maxRequests: 1, windowSeconds: 5 }).allowed).toBe(false);

    vi.advanceTimersByTime(5001);

    const afterReset = checkRateLimit(key, { maxRequests: 1, windowSeconds: 5 });
    expect(afterReset.allowed).toBe(true);
    expect(afterReset.remaining).toBe(0);
  });

  it("throws a helpful or custom message from assertRateLimit when limit is exceeded", () => {
    const keyDefault = `rl-assert-default-${Date.now()}-${Math.random()}`;
    assertRateLimit({ key: keyDefault, limit: 1, windowMs: 30_000 });
    expect(() => assertRateLimit({ key: keyDefault, limit: 1, windowMs: 30_000 })).toThrow(
      /Rate limit exceeded/
    );

    const keyCustom = `rl-assert-custom-${Date.now()}-${Math.random()}`;
    assertRateLimit(keyCustom, { maxRequests: 1, windowSeconds: 30 }, "Too many requests");
    expect(() =>
      assertRateLimit(keyCustom, { maxRequests: 1, windowSeconds: 30 }, "Too many requests")
    ).toThrow("Too many requests");
  });
});
