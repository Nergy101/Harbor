import { describe, expect, it } from "vitest";
import { cleanTitle, MIN_AGE_MS, needsAutoTitle } from "@/lib/autoTitle";

const NOW = 10_000_000;
const session = (over = {}) => ({
  cli: "claude",
  status: "running" as const,
  goal: null as string | null,
  started_at: (NOW - MIN_AGE_MS - 1000) / 1000,
  last_output_at: NOW - 10_000,
  ...over,
});

describe("needsAutoTitle", () => {
  it("titles old, quiet, untitled agent sessions", () => {
    expect(needsAutoTitle(session(), NOW)).toBe(true);
    expect(needsAutoTitle(session({ goal: "resumed claude" }), NOW)).toBe(true);
  });
  it("leaves titled, young, busy and shell sessions alone", () => {
    expect(needsAutoTitle(session({ goal: "Fix login" }), NOW)).toBe(false);
    expect(needsAutoTitle(session({ started_at: NOW / 1000 - 5 }), NOW)).toBe(false);
    expect(needsAutoTitle(session({ last_output_at: NOW - 1000 }), NOW)).toBe(false);
    expect(needsAutoTitle(session({ cli: "fish" }), NOW)).toBe(false);
    expect(needsAutoTitle(session({ status: "exited" }), NOW)).toBe(false);
  });
});

describe("cleanTitle", () => {
  it("strips quotes, markdown and trailing punctuation", () => {
    expect(cleanTitle('"Fix Login Redirect."')).toBe("Fix Login Redirect");
    expect(cleanTitle("**Add Tests**\nextra")).toBe("Add Tests");
    expect(cleanTitle("# Refactor API")).toBe("Refactor API");
  });
  it("rejects empty answers and caps long ones", () => {
    expect(cleanTitle("  \n ")).toBeNull();
    expect(cleanTitle(null)).toBeNull();
    expect(cleanTitle("x".repeat(80))!.length).toBe(48);
  });
});
