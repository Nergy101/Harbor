//! Board column helpers — canonical swrm column ordering and normalization.
//! Shared by the Board view and unit tests.

/** Canonical column order for display. Unknown columns sort after these. */
export const CANONICAL_COLUMNS = [
  "backlog",
  "todo",
  "in_progress",
  "review",
  "blocked",
  "done",
  "archived",
] as const;

/** Aliases seen in the wild (swrm / kanban.db statuses) mapped to canonical. */
const COLUMN_ALIASES: Record<string, string> = {
  "in-progress": "in_progress",
  "in progress": "in_progress",
  doing: "in_progress",
  wip: "in_progress",
  "in review": "review",
  testing: "review",
  "code review": "review",
  blocked: "blocked",
  "on hold": "blocked",
  complete: "done",
  completed: "done",
  closed: "done",
  "won't do": "archived",
  wontfix: "archived",
  wont_do: "archived",
  backlog: "backlog",
  todo: "todo",
  "to do": "todo",
};

/** Normalize a raw column/status string to its canonical form. */
export function normalizeColumn(col: string | null | undefined): string {
  const raw = (col ?? "").trim().toLowerCase();
  if (!raw) return "backlog";
  if ((CANONICAL_COLUMNS as readonly string[]).includes(raw)) return raw;
  return COLUMN_ALIASES[raw] ?? raw;
}

/** Sort rank: canonical columns in order, unknown ones after, then A–Z. */
export function columnRank(col: string): number {
  const i = CANONICAL_COLUMNS.indexOf(normalizeColumn(col) as (typeof CANONICAL_COLUMNS)[number]);
  return i === -1 ? CANONICAL_COLUMNS.length : i;
}

/** "in_progress" → "In Progress". */
export function prettyColumn(col: string): string {
  return normalizeColumn(col)
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Sort column names for display (rank first, then alphabetical). */
export function sortColumns(cols: string[]): string[] {
  return [...cols].sort((a, b) => columnRank(a) - columnRank(b) || a.localeCompare(b));
}

/** Group cards into columns keyed by the *normalized* column name. */
export function groupByColumn<T extends { column: string | null | undefined }>(cards: T[]): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const c of cards) {
    const col = normalizeColumn(c.column);
    const list = map.get(col) ?? [];
    list.push(c);
    map.set(col, list);
  }
  return map;
}
