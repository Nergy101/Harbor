//! Tab-completion for path-like text in an <input> or <textarea>, like a shell: Tab completes up to the
//! common prefix; with several matches it lists them and further Tabs cycle through (Shift+Tab goes back).
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { api, type PathCompletion } from "@/lib/tauri";
import { commonPrefix, pathTokenAt, replaceRange } from "@/lib/pathCompletion";

type Field = HTMLInputElement | HTMLTextAreaElement;

export interface PathCompletionOptions {
  value: string;
  setValue: (value: string) => void;
  /** Folder that relative paths (`src/…`) are resolved against. */
  base?: string | null;
  dirsOnly?: boolean;
}

export interface Suggestions {
  items: PathCompletion[];
  /** Highlighted item, -1 before the first cycling Tab. */
  index: number;
}

/** What the last Tab inserted, so the next Tab can replace it with the next match. */
interface Cycle {
  start: number;
  inserted: string;
  items: PathCompletion[];
  index: number;
}

const NON_CLOSING_KEYS = new Set(["Shift", "Control", "Alt", "Meta", "Tab"]);

export function usePathCompletion({ value, setValue, base = null, dirsOnly = false }: PathCompletionOptions) {
  const [suggestions, setSuggestions] = useState<Suggestions | null>(null);
  const cycle = useRef<Cycle | null>(null);
  const valueAfterInsert = useRef<string | null>(null);

  const close = useCallback(() => {
    cycle.current = null;
    setSuggestions(null);
  }, []);

  // Typing (anything that isn't our own insertion) ends the completion.
  useEffect(() => {
    if (value !== valueAfterInsert.current) close();
  }, [value, close]);

  /** Replace `length` characters at `start` with `text` and put the caret after it. */
  const insert = (field: Field, start: number, length: number, text: string) => {
    const next = replaceRange(field.value, start, start + length, text);
    valueAfterInsert.current = next;
    setValue(next);
    const caret = start + text.length;
    requestAnimationFrame(() => field.setSelectionRange(caret, caret));
  };

  const cycleTo = (field: Field, direction: 1 | -1) => {
    const c = cycle.current;
    if (!c) return;
    const index = (c.index + direction + c.items.length) % c.items.length;
    const text = c.items[index].completion;
    insert(field, c.start, c.inserted.length, text);
    cycle.current = { ...c, index, inserted: text };
    setSuggestions({ items: c.items, index });
  };

  const startCompletion = async (field: Field) => {
    const caret = field.selectionStart ?? field.value.length;
    const token = pathTokenAt(field.value, caret);
    if (!token) return false;
    const items = await api.completePath(token.text, base, dirsOnly).catch(() => []);
    if (items.length === 0) return true;
    const shared = commonPrefix(items.map((i) => i.completion));
    const text = shared.length > token.text.length ? shared : token.text;
    if (text !== token.text) insert(field, token.start, token.text.length, text);
    if (items.length === 1) return true;
    cycle.current = { start: token.start, inserted: text, items, index: -1 };
    setSuggestions({ items, index: -1 });
    return true;
  };

  const onKeyDown = (e: KeyboardEvent<Field>) => {
    const field = e.currentTarget;
    if (e.key === "Escape" && suggestions) {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (e.key !== "Tab" || e.metaKey || e.ctrlKey || e.altKey) {
      if (!NON_CLOSING_KEYS.has(e.key)) close();
      return;
    }
    if (cycle.current) {
      e.preventDefault();
      cycleTo(field, e.shiftKey ? -1 : 1);
      return;
    }
    if (e.shiftKey) return;
    // The default Tab (moving focus) must be decided synchronously, before the async lookup.
    if (pathTokenAt(field.value, field.selectionStart ?? field.value.length)) {
      e.preventDefault();
      void startCompletion(field);
    }
  };

  /** Pick a suggestion with the mouse. */
  const pick = (field: Field | null, item: PathCompletion) => {
    const c = cycle.current;
    if (!field || !c) return;
    insert(field, c.start, c.inserted.length, item.completion);
    close();
    field.focus();
  };

  return { onKeyDown, suggestions, pick, close };
}
