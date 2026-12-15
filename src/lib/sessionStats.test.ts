import { describe, expect, it } from "vitest";
import { formatDuration, runningFor, summarizeWaiting, waitingFor } from "@/lib/sessionStats";

describe("formatDuration", () => {
  it("uses at most two units", () => {
    expect(formatDuration(45_000)).toBe("45s");
    expect(formatDuration(12 * 60_000)).toBe("12m");
    expect(formatDuration((2 * 60 + 14) * 60_000)).toBe("2h 14m");
    expect(formatDuration(2 * 3_600_000)).toBe("2h");
    expect(formatDuration((3 * 24 + 4) * 3_600_000)).toBe("3d 4h");
    expect(formatDuration(-5)).toBe("0s");
  });
});

describe("session timing", () => {
  it("measures running time from started_at seconds", () => {
    expect(runningFor({ started_at: 100 }, 160_000)).toBe(60_000);
  });
  it("only counts waiting for sessions that need attention", () => {
    expect(waitingFor({ last_output_at: 10_000 }, "needs-attention", 70_000)).toBe(60_000);
    expect(waitingFor({ last_output_at: 10_000 }, "working", 70_000)).toBeNull();
  });
  it("summarizes waiting sessions", () => {
    expect(summarizeWaiting([null, 5_000, 90_000])).toEqual({ count: 2, longestMs: 90_000 });
    expect(summarizeWaiting([null])).toEqual({ count: 0, longestMs: 0 });
  });
});
