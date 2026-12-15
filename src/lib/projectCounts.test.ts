import { describe, expect, it } from "vitest";
import { countProjects, describeCounts } from "@/lib/projectCounts";

const make = (projects: number, worktrees: number) => [
  ...Array.from({ length: projects }, () => ({ is_worktree: false })),
  ...Array.from({ length: worktrees }, () => ({ is_worktree: true })),
];

describe("describeCounts", () => {
  it("splits projects from worktrees", () => {
    expect(countProjects(make(20, 5))).toEqual({ projects: 20, worktrees: 5 });
    expect(describeCounts(make(20, 5))).toBe("20 projects · 5 worktrees");
  });
  it("omits worktrees when there are none and handles singular", () => {
    expect(describeCounts(make(1, 0))).toBe("1 project");
    expect(describeCounts(make(1, 1))).toBe("1 project · 1 worktree");
    expect(describeCounts([])).toBe("0 projects");
  });
  it("treats rows cached before the flag existed as projects", () => {
    expect(countProjects([{}, {}] as never)).toEqual({ projects: 2, worktrees: 0 });
  });
});
