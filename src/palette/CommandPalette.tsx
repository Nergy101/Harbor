//! ⌘K command palette — cmdk. Fuzzy over projects, sessions, worktrees, boards, actions.
//! Manual filtering (shouldFilter=false): every item carries a `keywords` string
//! and only items matching the query are rendered, so Enter always picks the
//! first *matching* item and typing narrows everything (actions included).
import { useEffect, useMemo, useRef, useState } from "react";
import { Command } from "cmdk";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useHarbor } from "@/store";
import { api, type AgentSession } from "@/lib/tauri";
import { AgentLogo } from "@/shell/AgentLogo";
import {
  GitBranch,
  GitCompare,
  RotateCcw,
  SunMoon,
  FolderGit2,
  Keyboard,
  Kanban,
  Play,
  Plus,
  Settings,
  Square,
  Terminal,
  Wrench,
} from "lucide-react";

interface Entry {
  id: string;
  group: string;
  keywords: string;
  label: React.ReactNode;
  onSelect: () => void | Promise<void>;
  disabled?: boolean;
  rank?: number;
}

const GROUPS = [
  "Actions",
  "Sessions",
  "Running sessions",
  "Project actions",
  "Worktrees",
  "Board cards",
  "Projects",
];

/** Subsequence match: every query char appears in order in the text. */
function fuzzy(haystack: string, needle: string): boolean {
  if (!needle) return true;
  const h = haystack.toLowerCase();
  const n = needle.toLowerCase();
  const words = n.split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  return words.every((w) => {
    if (h.includes(w)) return true;
    let i = 0;
    for (const ch of h) {
      if (ch === w[i]) i++;
      if (i === w.length) return true;
    }
    return false;
  });
}

export function CommandPalette() {
  const {
    paletteOpen,
    setPaletteOpen,
    projects,
    selectProject,
    selectRoot,
    selectedProject,
    selectedRoot,
    setSettingsOpen,
    setMode,
    setFocusTab,
    setFocusSessionId,
    sessionActions,
    setCheatsheetOpen,
    pushToast,
  } = useHarbor();
  const qc = useQueryClient();
  const [query, setQuery] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (paletteOpen) setQuery("");
  }, [paletteOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setPaletteOpen(!paletteOpen);
      }
      if (e.key === "Escape") {
        setPaletteOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paletteOpen, setPaletteOpen]);

  // Data for palette entries (sessions, worktrees of the selected project, boards).
  const { data: sessions } = useQuery({
    queryKey: ["sessions"],
    queryFn: api.listSessions,
    enabled: paletteOpen,
    refetchInterval: paletteOpen ? 1500 : false,
  });
  const { data: worktrees } = useQuery({
    queryKey: ["worktrees", selectedProject?.path],
    queryFn: () => api.listWorktrees(selectedProject!.path),
    enabled: paletteOpen && !!selectedProject,
  });
  const { data: boards } = useQuery({
    queryKey: ["boards"],
    queryFn: api.listBoards,
    enabled: paletteOpen,
    refetchInterval: paletteOpen ? 5000 : false,
  });

  const q = query.trim();

  // A selected root folder behaves like a pseudo project in the palette.
  const rootAsProject = useMemo(() => {
    if (!selectedRoot) return null;
    const name = selectedRoot.split("/").pop() || selectedRoot;
    const pseudo = {
      path: selectedRoot,
      name,
      root: selectedRoot,
      remote: null,
      branch: null,
      dirty: false,
      ahead: 0,
      behind: 0,
      last_commit: null,
      last_commit_ts: null,
      stack: null,
    } as (typeof projects)[number];
    return pseudo;
  }, [selectedRoot]);

  // Spawning from the palette needs a project: prefer the selected project,
  // else the best-matching project.
  const targetProject = useMemo(() => {
    if (selectedProject) return selectedProject;
    if (rootAsProject) return rootAsProject;
    const m = projects.find((p) => fuzzy(`${p.name} ${p.branch ?? ""} ${p.path}`, q));
    return m ?? null;
  }, [selectedProject, rootAsProject, projects, q]);

  const openProject = (p: (typeof projects)[number]) => selectProject(p);

  const goSessions = (fn: () => void) => {
    setFocusTab("sessions");
    fn();
  };

  // ===== All entries =====
  const entries: Entry[] = useMemo(() => {
    const out: Entry[] = [];

    // Actions
    out.push({
      id: "act-home",
      group: "Actions",
      keywords: "go home esc",
      rank: 1,
      label: (
        <>
          <Wrench size={13} className="text-accent" /> Go Home{" "}
          <kbd className="ml-auto mono text-[12px] text-dim">Esc</kbd>
        </>
      ),
      onSelect: () => setMode("home"),
    });
    out.push({
      id: "act-shortcuts",
      group: "Actions",
      keywords: "keyboard shortcuts cheatsheet keybinds",
      rank: 2,
      label: (
        <>
          <Keyboard size={13} className="text-accent" /> Keyboard shortcuts{" "}
          <kbd className="ml-auto mono text-[12px] text-dim">?</kbd>
        </>
      ),
      onSelect: () => setCheatsheetOpen(true),
    });
    out.push({
      id: "act-theme",
      group: "Actions",
      keywords: "theme dark light appearance mode toggle",
      rank: 2.5,
      label: (
        <>
          <SunMoon size={13} className="text-accent" /> Switch to{" "}
          {useHarbor.getState().theme === "dark" ? "light" : "dark"} theme
        </>
      ),
      onSelect: () => {
        const cur = useHarbor.getState().theme;
        useHarbor.getState().setTheme(cur === "dark" ? "light" : "dark");
      },
    });
    out.push({
      id: "act-settings",
      group: "Actions",
      keywords: "settings preferences config",
      rank: 3,
      label: (
        <>
          <Settings size={13} className="text-accent" /> Settings{" "}
          <kbd className="ml-auto mono text-[12px] text-dim">⌘,</kbd>
        </>
      ),
      onSelect: () => setSettingsOpen(true),
    });

    // Session actions (need a project)
    if (targetProject) {
      out.push({
        id: "act-new-shell",
        group: "Sessions",
        keywords: `new shell terminal zsh ${targetProject.name}`,
        rank: 1,
        label: (
          <>
            <Plus size={13} className="text-accent" /> New shell in {targetProject.name}{" "}
            <kbd className="ml-auto mono text-[12px] text-dim">⌘T</kbd>
          </>
        ),
        onSelect: () => {
          if (rootAsProject && !selectedProject) {
            // Root selected: let Sessions handle it if mounted, else spawn in root.
            if (sessionActions.newShell) {
              goSessions(() => sessionActions.newShell!());
            } else {
              selectRoot(rootAsProject.path);
              setFocusTab("sessions");
              setTimeout(() => useHarbor.getState().sessionActions.newShell?.(), 250);
            }
          } else if (selectedProject && sessionActions.newShell) {
            goSessions(() => sessionActions.newShell!());
          } else {
            selectProject(targetProject);
            setFocusTab("sessions");
            setTimeout(() => useHarbor.getState().sessionActions.newShell?.(), 250);
          }
        },
      });
      out.push({
        id: "act-new-agent",
        group: "Sessions",
        keywords: `new agent claude vibe ${targetProject.name}`,
        rank: 2,
        label: (
          <>
            <Play size={13} className="text-accent" /> New agent in {targetProject.name}
          </>
        ),
        onSelect: async () => {
          if (rootAsProject && !selectedProject) {
            if (sessionActions.newAgent) {
              goSessions(() => sessionActions.newAgent!());
            } else {
              selectRoot(rootAsProject.path);
              setFocusTab("sessions");
              setTimeout(() => useHarbor.getState().sessionActions.newAgent?.(), 250);
            }
          } else if (selectedProject && sessionActions.newAgent) {
            goSessions(() => sessionActions.newAgent!());
          } else {
            selectProject(targetProject);
            setFocusTab("sessions");
            setTimeout(() => useHarbor.getState().sessionActions.newAgent?.(), 250);
          }
        },
      });
      if (sessionActions.closeActive) {
        out.push({
          id: "act-close-session",
          group: "Sessions",
          keywords: "close active session kill stop terminal",
          rank: 3,
          label: (
            <>
              <Square size={13} className="text-danger" /> Close active session{" "}
              <kbd className="ml-auto mono text-[12px] text-dim">⌘W</kbd>
            </>
          ),
          onSelect: () => sessionActions.closeActive?.(),
        });
      }
    }

    // Running sessions (jump into one, across projects)
    const allPaths = projects.map((p) => p.path);
    const ownerOf = (cwd: string) =>
      projects
        .filter((p) => cwd === p.path || cwd.startsWith(`${p.path}/`))
        .sort((a, b) => b.path.length - a.path.length)[0] ?? null;
    for (const s of (sessions ?? []) as AgentSession[]) {
      if (s.status !== "running") continue;
      const owner = ownerOf(s.cwd);
      out.push({
        id: `sess-${s.id}`,
        group: "Running sessions",
        keywords: `session ${s.cli} ${s.goal ?? ""} ${owner?.name ?? ""} ${s.cwd}`,
        rank: 1,
        label: (
          <>
            <span className="w-1.5 h-1.5 rounded-full bg-ok shrink-0" />
            <AgentLogo agent={s.cli} size={13} />
            <span className="mono">{s.cli}</span>
            <span className="truncate text-faint">{owner?.name ?? s.cwd}</span>
            {s.goal && <span className="truncate text-dim ml-auto">{s.goal}</span>}
          </>
        ),
        onSelect: () => {
          if (owner) selectProject(owner);
          if (owner) setFocusTab("sessions");
          setFocusSessionId(s.id);
        },
      });
    }

    // Worktrees of the selected project
    for (const w of worktrees ?? []) {
      if (selectedProject && w.path === selectedProject.path) continue;
      out.push({
        id: `wt-${w.path}`,
        group: "Worktrees",
        keywords: `worktree branch ${w.branch} ${w.path}`,
        rank: 1,
        label: (
          <>
            <GitBranch size={13} className="text-faint" />
            <span className="mono">{w.branch || w.path.split("/").pop()}</span>
            <span className="text-faint truncate text-[13px]">{w.path}</span>
          </>
        ),
        onSelect: async () => {
          if (!selectedProject) return;
          try {
            const id = await api.spawnAgent("zsh", w.path, ["-l"]);
            setFocusSessionId(id);
            setFocusTab("sessions");
            qc.invalidateQueries({ queryKey: ["sessions"] });
          } catch (e) {
            pushToast(`Could not open worktree session: ${String(e)}`, "error");
          }
        },
      });
    }

    // Board cards
    for (const b of boards ?? []) {
      for (const c of b.cards) {
        out.push({
          id: `card-${b.path}-${c.id}`,
          group: "Board cards",
          keywords: `board card ${b.name} ${c.column} ${c.title} ${c.labels.join(" ")}`,
          rank: 1,
          label: (
            <>
              <Kanban size={13} className="text-faint" />
              <span className="truncate">{c.title}</span>
              <span className="mono text-[12px] text-dim ml-auto">{c.column}</span>
            </>
          ),
          onSelect: () => {
            setMode("focus");
            setFocusTab("board");
          },
        });
      }
    }

    // Projects (with quick actions in keywords)
    for (const p of projects) {
      out.push({
        id: `proj-${p.path}`,
        group: "Projects",
        keywords: `project ${p.name} ${p.branch ?? ""} ${p.path}`,
        rank: 0,
        label: (
          <>
            <FolderGit2 size={13} className="text-faint" />
            <span>{p.name}</span>
            <span className="mono text-[12.5px] text-dim ml-auto">{p.branch ?? ""}</span>
          </>
        ),
        onSelect: () => openProject(p),
      });
    }

    // Project actions on the target project
    if (targetProject) {
      // Resume the last agent conversation in this project (claude/vibe -c).
      for (const [cli, label] of [
        ["claude", "Reopen last claude"],
        ["vibe", "Reopen last vibe"],
      ] as const) {
        out.push({
          id: `pa-reopen-${cli}`,
          group: "Project actions",
          keywords: `resume reopen continue history ${cli} ${targetProject.name}`,
          rank: 5,
          label: (
            <>
              <RotateCcw size={13} className="text-accent" /> {label} in {targetProject.name}
            </>
          ),
          onSelect: async () => {
            const id = await api.resumeSession(cli, targetProject.path, false);
            if (rootAsProject && !selectedProject) {
              if (selectedRoot !== rootAsProject.path) selectRoot(rootAsProject.path);
            } else if (selectedProject?.path !== targetProject.path) {
              selectProject(targetProject);
            }
            setFocusSessionId(id);
            setFocusTab("sessions");
            qc.invalidateQueries({ queryKey: ["sessions"] });
          },
        });
      }
      out.push({
        id: "pa-editor",
        group: "Project actions",
        keywords: `open editor vscode code ${targetProject.name}`,
        rank: 1,
        label: (
          <>
            <Play size={13} className="text-accent" /> Open {targetProject.name} in Editor
          </>
        ),
        onSelect: () =>
          api.openInEditor(targetProject.path).catch((e) => pushToast(`Editor: ${e}`, "error")),
      });
      out.push({
        id: "pa-terminal-ext",
        group: "Project actions",
        keywords: `open terminal app external ${targetProject.name}`,
        rank: 2,
        label: (
          <>
            <Terminal size={13} className="text-accent" /> Open {targetProject.name} in Terminal.app
          </>
        ),
        onSelect: () =>
          api.openInTerminal(targetProject.path).catch((e) => pushToast(`Terminal: ${e}`, "error")),
      });
      out.push({
        id: "pa-diff",
        group: "Project actions",
        keywords: `diff changes git status ${targetProject.name}`,
        rank: 3,
        label: (
          <>
            <GitCompare size={13} className="text-accent" /> Show changes (Diff) —{" "}
            {targetProject.name}
          </>
        ),
        onSelect: () => {
          selectProject(targetProject);
          setFocusTab("diff");
        },
      });
    }

    return out;
  }, [
    projects,
    sessions,
    worktrees,
    boards,
    selectedProject,
    selectedRoot,
    rootAsProject,
    selectRoot,
    targetProject,
    sessionActions,
    qc,
    pushToast,
    setMode,
    setCheatsheetOpen,
    setSettingsOpen,
    selectProject,
    setFocusTab,
    setFocusSessionId,
  ]);

  const visible = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const score = (e: Entry): number => {
      let total = e.rank ?? 9;
      if (!words.length) return total;
      const hay = `${e.keywords} ${typeof e.label === "string" ? e.label : ""}`.toLowerCase();
      for (const w of words) {
        if (!fuzzy(e.keywords, w)) return Infinity;
        // Exact word / prefix matches rank well above subsequence matches.
        if (hay.includes(` ${w}`) || hay.startsWith(w)) total -= 2;
        else if (hay.includes(w)) total -= 1;
        // Match in the visible title (last part of the label) is more relevant
        // than a match in the project path.
        const labelText =
          typeof e.label === "string"
            ? e.label
            : ((e.label as { props?: { children?: unknown } })?.props?.children ?? "");
        const flat = String(labelText).toLowerCase();
        if (flat.includes(w)) total -= 1.5;
      }
      // Group preference for non-empty queries: actions first, then sessions.
      const g = GROUPS.indexOf(e.group);
      if (g >= 0) total += g * 0.35;
      return total;
    };
    return entries
      .map((e) => ({ e, sc: q ? score(e) : (e.rank ?? 9) }))
      .filter((x) => x.sc !== Infinity)
      .sort((a, b) => a.sc - b.sc)
      .map((x) => x.e);
  }, [entries, q]);

  // Best match first for non-empty queries by group ordering: actions first.
  const grouped = useMemo(() => {
    const order = (name: string) => {
      const i = GROUPS.indexOf(name);
      return i < 0 ? GROUPS.length : i;
    };
    const map = new Map<string, Entry[]>();
    for (const e of visible) {
      const arr = map.get(e.group) ?? [];
      arr.push(e);
      map.set(e.group, arr);
    }
    return [...map.entries()]
      .sort((a, b) => order(a[0]) - order(b[0]))
      .map(([name, items]) => ({ name, items }));
  }, [visible]);

  if (!paletteOpen) return null;

  const close = () => setPaletteOpen(false);

  return (
    <div
      className="fixed inset-0 z-50 bg-[color:var(--overlay)] flex items-start justify-center pt-[10vh] px-3"
      onClick={close}
    >
      <div
        className="w-[560px] max-w-full max-h-[85vh] flex flex-col bg-panel border border-border-strong rounded-[10px] shadow-overlay overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <Command label="Harbor command palette" shouldFilter={false} loop>
          <div className="flex items-center gap-2 border-b border-border px-3">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search projects, sessions, worktrees, cards, actions…"
              className="w-full bg-transparent py-3 text-[15.5px] text-text placeholder:text-dim outline-none"
            />
          </div>
          <Command.List ref={listRef} className="flex-1 min-h-0 max-h-[55vh] overflow-y-auto p-1.5">
            {grouped.length === 0 && (
              <div className="px-2 py-3 text-[14px] text-dim">No matches for “{q}”.</div>
            )}
            {grouped.map((g) => (
              <Command.Group
                key={g.name}
                heading={g.name}
                className="[&_[cmdk-group-heading]]:text-[12px] [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.07em] [&_[cmdk-group-heading]]:text-faint [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5"
              >
                {g.items.map((e) => (
                  <Command.Item
                    key={e.id}
                    value={e.id}
                    disabled={e.disabled}
                    className="flex items-center gap-2 px-2 py-1.5 rounded-sm text-[14.5px] text-muted aria-selected:bg-panel2 aria-selected:text-text aria-disabled:opacity-40 cursor-pointer"
                    onSelect={async () => {
                      close();
                      try {
                        await e.onSelect();
                      } catch (err) {
                        pushToast(String(err), "error");
                      }
                    }}
                  >
                    {e.label}
                  </Command.Item>
                ))}
              </Command.Group>
            ))}
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
