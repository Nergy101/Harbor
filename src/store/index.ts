//! Global UI state — zustand.
import { create } from "zustand";
import type { ProjectInfo } from "@/lib/tauri";

export type Mode = "home" | "focus";

export interface PlanSession {
  sessionId: number;
  agent: string;
  cwd: string;
  prompt: string;
  title: string;
  startedAt: number;
}

interface HarborState {
  mode: Mode;
  setMode: (m: Mode) => void;

  projects: ProjectInfo[];
  setProjects: (p: ProjectInfo[]) => void;

  selectedProject: ProjectInfo | null;
  selectProject: (p: ProjectInfo | null) => void;

  paletteOpen: boolean;
  setPaletteOpen: (open: boolean) => void;

  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;

  // Focus pane tab
  focusTab: "plan" | "sessions" | "diff" | "board";
  setFocusTab: (t: HarborState["focusTab"]) => void;

  // Bookmarks (project paths)
  bookmarks: string[];
  setBookmarks: (paths: string[]) => void;
  toggleBookmark: (path: string) => void;

  // Planning sessions, keyed by project path (cwd), so each project's
  // Transcript tab shows its own session instead of a global last-one.
  planSessions: Record<string, PlanSession>;
  setPlanSession: (s: PlanSession | null) => void;

  // Session to open in the Transcript tab when jumping in from elsewhere
  // (e.g. the Home Agents card "go into" button).
  focusSessionId: number | null;
  setFocusSessionId: (id: number | null) => void;
}

export const useHarbor = create<HarborState>((set, get) => ({
  mode: "home",
  setMode: (mode) => set({ mode }),

  projects: [],
  setProjects: (projects) => set({ projects }),

  selectedProject: null,
  selectProject: (selectedProject) => set({ selectedProject, mode: selectedProject ? "focus" : "home" }),

  paletteOpen: false,
  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),

  settingsOpen: false,
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),

  focusTab: "plan",
  setFocusTab: (focusTab) => set({ focusTab }),

  bookmarks: [],
  setBookmarks: (bookmarks) => set({ bookmarks }),
  toggleBookmark: (path) => {
    const cur = get().bookmarks;
    const next = cur.includes(path) ? cur.filter((p) => p !== path) : [...cur, path];
    set({ bookmarks: next });
  },

  planSessions: {},
  setPlanSession: (s) =>
    set((st) => {
      if (!s) return { planSessions: {} };
      return { planSessions: { ...st.planSessions, [s.cwd]: s } };
    }),

  focusSessionId: null,
  setFocusSessionId: (focusSessionId) => set({ focusSessionId }),
}));
