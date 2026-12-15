import { describe, expect, it } from "vitest";
import { clampSplitRatio, pickSplitPartner, resolveSplit, selectInSplit } from "@/lib/splitView";

describe("split view rules", () => {
  it("keeps both panes usable", () => {
    expect(clampSplitRatio(0.01)).toBe(0.2);
    expect(clampSplitRatio(0.99)).toBe(0.8);
    expect(clampSplitRatio(0.5)).toBe(0.5);
  });

  it("picks the right neighbour, then the left, else nothing", () => {
    expect(pickSplitPartner([1, 2, 3], 2)).toBe(3);
    expect(pickSplitPartner([1, 2, 3], 3)).toBe(2);
    expect(pickSplitPartner([1], 1)).toBeNull();
    expect(pickSplitPartner([1, 2], null)).toBeNull();
  });

  it("drops a split that is gone or equal to the active tab", () => {
    expect(resolveSplit(2, 1, [1, 2])).toBe(2);
    expect(resolveSplit(2, 1, [1])).toBeNull();
    expect(resolveSplit(1, 1, [1, 2])).toBeNull();
    expect(resolveSplit(null, 1, [1, 2])).toBeNull();
  });

  it("swaps panes when the side session is selected", () => {
    expect(selectInSplit(2, 1, 2)).toEqual({ activeId: 2, splitId: 1 });
    expect(selectInSplit(3, 1, 2)).toEqual({ activeId: 3, splitId: 2 });
    expect(selectInSplit(3, 1, null)).toEqual({ activeId: 3, splitId: null });
  });
});
