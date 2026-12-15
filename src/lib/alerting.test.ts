import { describe, expect, it } from "vitest";
import { mayInterrupt, SNOOZE_MS } from "@/lib/alerting";

describe("mayInterrupt", () => {
  const now = 1_000_000;
  it("allows alerts by default", () => {
    expect(mayInterrupt({ doNotDisturb: false, snoozedUntil: {} }, 1, now)).toBe(true);
  });
  it("is silenced by do-not-disturb for every session", () => {
    expect(mayInterrupt({ doNotDisturb: true, snoozedUntil: {} }, 1, now)).toBe(false);
  });
  it("silences only the snoozed session, until the snooze ends", () => {
    const policy = { doNotDisturb: false, snoozedUntil: { 1: now + SNOOZE_MS } };
    expect(mayInterrupt(policy, 1, now)).toBe(false);
    expect(mayInterrupt(policy, 2, now)).toBe(true);
    expect(mayInterrupt(policy, 1, now + SNOOZE_MS + 1)).toBe(true);
  });
});
