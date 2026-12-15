import { describe, expect, it } from "vitest";
import {
  CANONICAL_COLUMNS,
  columnRank,
  groupByColumn,
  normalizeColumn,
  prettyColumn,
  sortColumns,
} from "@/lib/board";

describe("normalizeColumn", () => {
  it("passes canonical columns through", () => {
    for (const c of CANONICAL_COLUMNS) expect(normalizeColumn(c)).toBe(c);
  });
  it("maps aliases", () => {
    expect(normalizeColumn("in-progress")).toBe("in_progress");
    expect(normalizeColumn("Doing")).toBe("in_progress");
    expect(normalizeColumn("WIP")).toBe("in_progress");
    expect(normalizeColumn("completed")).toBe("done");
    expect(normalizeColumn("wontfix")).toBe("archived");
  });
  it("handles empty and unknown", () => {
    expect(normalizeColumn("")).toBe("backlog");
    expect(normalizeColumn(null)).toBe("backlog");
    expect(normalizeColumn(undefined)).toBe("backlog");
    expect(normalizeColumn("custom")).toBe("custom");
  });
});

describe("columnRank / sortColumns", () => {
  it("canonical columns sort in canonical order", () => {
    const sorted = sortColumns(["done", "backlog", "review", "todo"]);
    expect(sorted).toEqual(["backlog", "todo", "review", "done"]);
  });
  it("aliases collapse onto the canonical rank", () => {
    expect(columnRank("in-progress")).toBe(columnRank("in_progress"));
    expect(columnRank("doing")).toBe(columnRank("in_progress"));
    expect(columnRank("custom")).toBe(CANONICAL_COLUMNS.length);
    expect(columnRank("custom")).toBeGreaterThan(columnRank("archived"));
  });
  it("unknown columns tie-break alphabetically after canonical ones", () => {
    const sorted = sortColumns(["zebra", "done", "alpha"]);
    expect(sorted).toEqual(["done", "alpha", "zebra"]);
  });
});

describe("prettyColumn", () => {
  it("humanizes", () => {
    expect(prettyColumn("in_progress")).toBe("In Progress");
    expect(prettyColumn("backlog")).toBe("Backlog");
  });
});

describe("groupByColumn", () => {
  it("groups and normalizes", () => {
    const cards = [
      { id: "1", column: "todo" },
      { id: "2", column: "in-progress" },
      { id: "3", column: "" },
      { id: "4", column: "in_progress" },
    ];
    const map = groupByColumn(cards);
    expect(map.get("todo")?.map((c) => c.id)).toEqual(["1"]);
    expect(map.get("in_progress")?.map((c) => c.id)).toEqual(["2", "4"]);
    expect(map.get("backlog")?.map((c) => c.id)).toEqual(["3"]);
  });
});
