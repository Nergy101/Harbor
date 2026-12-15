//! Pure helpers for Tab-completing a path inside free text (a path field or a prompt).

export interface PathToken {
  /** Index in the text where the path starts. */
  start: number;
  /** The path as typed, from `start` up to the caret. */
  text: string;
}

/** A word is path-like when it starts with `/`, `~`, `./` or `../`, or contains a `/`. */
function looksLikePath(word: string): boolean {
  return /^(\/|~|\.\.?\/)/.test(word) || word.includes("/");
}

/** The path-like word that ends at the caret, or null — so Tab on ordinary words keeps its default behaviour. */
export function pathTokenAt(text: string, caret: number): PathToken | null {
  const start = text.slice(0, caret).search(/\S+$/);
  if (start === -1) return null;
  const word = text.slice(start, caret);
  return looksLikePath(word) ? { start, text: word } : null;
}

/** Longest string every candidate starts with (what a shell inserts on the first Tab). */
export function commonPrefix(candidates: string[]): string {
  if (candidates.length === 0) return "";
  let prefix = candidates[0];
  for (const c of candidates.slice(1)) {
    while (!c.startsWith(prefix)) prefix = prefix.slice(0, -1);
  }
  return prefix;
}

export function replaceRange(text: string, start: number, end: number, replacement: string): string {
  return text.slice(0, start) + replacement + text.slice(end);
}
