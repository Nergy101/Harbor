import { describe, expect, it } from "vitest";
import { computeWindow } from "@/lib/virtual";

const fixed = (n: number, h = 10) => Array.from({ length: n }, () => h);

describe("computeWindow", () => {
  it("returns empty for no rows", () => {
    expect(computeWindow(0, 100, [])).toEqual({ start: 0, end: 0, offsetTop: 0, total: 0 });
  });

  it("returns empty when viewport is zero", () => {
    expect(computeWindow(0, 0, fixed(10)).end).toBe(0);
  });

  it("windows the first viewport with overscan", () => {
    const w = computeWindow(0, 50, fixed(100), 5);
    expect(w.start).toBe(0);
    expect(w.end).toBe(10); // 5 visible (50/10) + 5 overscan
    expect(w.offsetTop).toBe(0);
    expect(w.total).toBe(1000);
  });

  it("windows a scrolled position", () => {
    const w = computeWindow(500, 100, fixed(100), 2);
    // rows 50..59 are visible; overscan 2 → start 48, end 62
    expect(w.start).toBe(48);
    expect(w.end).toBe(62);
    expect(w.offsetTop).toBe(480);
  });

  it("clamps the end at the list length", () => {
    const w = computeWindow(950, 100, fixed(100), 10);
    expect(w.end).toBe(100);
    expect(w.start).toBeLessThanOrEqual(90);
  });

  it("supports variable row heights", () => {
    const heights = [100, 100, 10, 10, 10, 100, 100];
    // scrollTop=105, viewport 20 → viewport 105..125 lies inside row 1 (100..200).
    const w = computeWindow(105, 20, heights, 0);
    expect(w.start).toBe(1);
    expect(w.end).toBe(2);
    expect(w.offsetTop).toBe(100);
    expect(w.total).toBe(430);
  });
});
