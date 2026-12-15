import { describe, expect, it } from "vitest";
import { decideAttention, type AttentionInput } from "@/lib/attentionDecision";

const base: AttentionInput = { watched: false, flagged: false, quiet: false, asking: false, alreadyHandled: false };

describe("decideAttention", () => {
  it("does nothing for a busy agent and clears a stale flag", () => {
    expect(decideAttention(base)).toBe("none");
    expect(decideAttention({ ...base, flagged: true })).toBe("clear");
  });
  it("raises once when the agent went quiet", () => {
    expect(decideAttention({ ...base, quiet: true })).toBe("raise");
    expect(decideAttention({ ...base, quiet: true, alreadyHandled: true })).toBe("none");
  });
  it("raises when the screen asks for input, even though output never stops", () => {
    expect(decideAttention({ ...base, asking: true })).toBe("raise");
    expect(decideAttention({ ...base, asking: true, flagged: true })).toBe("raise");
    expect(decideAttention({ ...base, asking: true, alreadyHandled: true })).toBe("none");
  });
  it("never raises while you watch; it marks the prompt as seen", () => {
    expect(decideAttention({ ...base, watched: true, asking: true })).toBe("mark-seen");
    expect(decideAttention({ ...base, watched: true, quiet: true, flagged: true })).toBe("mark-seen");
  });
});
