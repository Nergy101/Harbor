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
  focusTab: "plan" | "transcript" | "terminal" | "diff" | "board";
  setFocusTab: (t: HarborState["focusTab"]) => void;

  // Bookmarks (project paths)
  bookmarks: string[];
  setBookmarks: (paths: string[]) => void;
  toggleBookmark: (path: string) => void;

  // Active planning session (spawned from the Plan tab)
  planSession: PlanSession | null;
  setPlanSession: (s: PlanSession | null) => void;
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

  planSession: null,
  setPlanSession: (planSession) => set({ planSession }),
}));
