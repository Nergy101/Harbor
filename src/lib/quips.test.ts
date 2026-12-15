import { describe, expect, it } from "vitest";
import { LOADING_QUIPS, nextQuipIndex } from "@/lib/quips";

describe("nextQuipIndex", () => {
  it("never repeats the current quip and stays in range", () => {
    for (let current = 0; current < LOADING_QUIPS.length; current++) {
      for (const r of [0, 0.25, 0.5, 0.99999]) {
        const next = nextQuipIndex(current, LOADING_QUIPS.length, () => r);
        expect(next).not.toBe(current);
        expect(next).toBeGreaterThanOrEqual(0);
        expect(next).toBeLessThan(LOADING_QUIPS.length);
      }
    }
  });
  it("copes with a single quip", () => {
    expect(nextQuipIndex(0, 1)).toBe(0);
  });
});
