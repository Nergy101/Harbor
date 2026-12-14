//! ⌘K command palette — cmdk. Fuzzy over projects, worktrees, boards, actions.
import { useEffect, useMemo, useState } from "react";
import { Command } from "cmdk";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useHarbor } from "@/store";
import { api } from "@/lib/tauri";
import {
  FolderGit2,
  GitBranch,
  Keyboard,
  Kanban,
  Play,
  Plus,
  Settings,
  Square,
  Terminal,
  Wrench,
} from "lucide-react";

export function CommandPalette() {
  const {
    paletteOpen,
    setPaletteOpen,
    projects,
    selectProject,
    selectedProject,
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

  // Data for palette entries (worktrees of the selected project, boards).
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

  const q = query.trim().toLowerCase();
  const match = (...parts: (string | null | undefined)[]) =>
    !q || parts.some((p) => (p ?? "").toLowerCase().includes(q));

  const filtered = useMemo(() => projects.filter((p) => match(p.name, p.branch, p.path)), [projects, q]);

  const extraWorktrees = (worktrees ?? []).filter(
    (w) => !selectedProject || w.path !== selectedProject.path,
  );
  const boardCards = useMemo(
    () =>
      (boards ?? []).flatMap((b) =>
        b.cards.map((c) => ({ board: b.name, ...c })),
      ).filter((c) => match(c.title, c.board, c.column, c.id)),
    [boards, q],
  );

  // Spawning from the palette needs a project: fall back to the first match.
  const targetProject = selectedProject ?? filtered[0] ?? null;

  const openProject = (p: (typeof projects)[number], tab?: 0 | 1 | 2 | 3) => {
    selectProject(p);
    if (tab != null) setFocusTab(["plan", "sessions", "diff", "board"][tab] as "plan");
  };

  if (!paletteOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-start justify-center pt-[10vh] px-3"
      onClick={() => setPaletteOpen(false)}
    >
      <div
        className="w-[560px] max-w-full max-h-[85vh] flex flex-col bg-panel border border-border-strong rounded-[10px] shadow-overlay overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <Command label="Harbor command palette" shouldFilter={false}>
          <div className="flex items-center gap-2 border-b border-border px-3">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search projects, worktrees, cards, actions…"
              className="w-full bg-transparent py-3 text-[13px] text-text placeholder:text-dim outline-none"
            />
          </div>
          <Command.List className="flex-1 min-h-0 max-h-[55vh] overflow-y-auto p-1.5">
            <Command.Group heading="Actions">
              <Command.Item
                className="flex items-center gap-2 px-2 py-1.5 rounded-sm text-[12.5px] text-muted aria-selected:bg-panel2 aria-selected:text-text cursor-pointer"
                onSelect={() => {
                  setPaletteOpen(false);
                  setMode("home");
                }}
              >
                <Wrench size={13} className="text-accent" /> Go Home <kbd className="ml-auto mono text-[10px] text-dim">Esc</kbd>
              </Command.Item>
              <Command.Item
                className="flex items-center gap-2 px-2 py-1.5 rounded-sm text-[12.5px] text-muted aria-selected:bg-panel2 aria-selected:text-text cursor-pointer"
                value="shortcuts cheatsheet keyboard"
                onSelect={() => {
                  setPaletteOpen(false);
                  setCheatsheetOpen(true);
                }}
              >
                <Keyboard size={13} className="text-accent" /> Keyboard shortcuts <kbd className="ml-auto mono text-[10px] text-dim">?</kbd>
              </Command.Item>
              <Command.Item
                className="flex items-center gap-2 px-2 py-1.5 rounded-sm text-[12.5px] text-muted aria-selected:bg-panel2 aria-selected:text-text cursor-pointer"
                onSelect={() => {
                  setPaletteOpen(false);
                  setSettingsOpen(true);
                }}
              >
                <Settings size={13} className="text-accent" /> Settings <kbd className="ml-auto mono text-[10px] text-dim">⌘,</kbd>
              </Command.Item>
            </Command.Group>
            <Command.Group heading="Sessions">
              <Command.Item
                disabled={!targetProject}
                className="flex items-center gap-2 px-2 py-1.5 rounded-sm text-[12.5px] text-muted aria-selected:bg-panel2 aria-selected:text-text aria-disabled:opacity-40 cursor-pointer"
                onSelect={() => {
                  setPaletteOpen(false);
                  if (!targetProject) return;
                  if (selectedProject && sessionActions.newShell) {
                    setFocusTab("sessions");
                    sessionActions.newShell();
                  } else if (sessionActions.newShell) {
                    selectProject(targetProject);
                    setFocusTab("sessions");
                    // After switching project the Sessions view (re)mounts; wait a tick.
                    setTimeout(() => useHarbor.getState().sessionActions.newShell?.(), 250);
                  } else {
                    openProject(targetProject, 1);
                  }
                }}
              >
                <Plus size={13} className="text-accent" /> New shell in {targetProject?.name ?? "…"}{" "}
                <kbd className="ml-auto mono text-[10px] text-dim">⌘T</kbd>
              </Command.Item>
              <Command.Item
                disabled={!targetProject}
                className="flex items-center gap-2 px-2 py-1.5 rounded-sm text-[12.5px] text-muted aria-selected:bg-panel2 aria-selected:text-text aria-disabled:opacity-40 cursor-pointer"
                onSelect={async () => {
                  setPaletteOpen(false);
                  if (!targetProject) return;
                  if (sessionActions.newAgent) {
                    setFocusTab("sessions");
                    sessionActions.newAgent();
                  } else {
                    selectProject(targetProject);
                    setFocusTab("sessions");
                    const cfg = await api.getConfig().catch(() => null);
                    const key = Object.keys(cfg?.roots ?? {}).find((k) =>
                      targetProject.root.endsWith(k.replace(/^~\//, "")),
                    );
                    const cli = (key && cfg?.roots[key]?.agent) || "claude";
                    api
                      .spawnAgent(cli, targetProject.path, [])
                      .then((id) => {
                        useHarbor.getState().setFocusSessionId(id);
                        qc.invalidateQueries({ queryKey: ["sessions"] });
                      })
                      .catch((e) => pushToast(`Could not start ${cli}: ${e}`, "error"));
                  }
                }}
              >
                <Play size={13} className="text-accent" /> New agent in {targetProject?.name ?? "…"}
              </Command.Item>
              <Command.Item
                disabled={!sessionActions.closeActive}
                className="flex items-center gap-2 px-2 py-1.5 rounded-sm text-[12.5px] text-muted aria-selected:bg-panel2 aria-selected:text-text aria-disabled:opacity-40 cursor-pointer"
                onSelect={() => {
                  setPaletteOpen(false);
                  sessionActions.closeActive?.();
                }}
              >
                <Square size={13} className="text-danger" /> Close active session{" "}
                <kbd className="ml-auto mono text-[10px] text-dim">⌘W</kbd>
              </Command.Item>
              <Command.Item
                disabled={!sessionActions.tabCount}
                className="flex items-center gap-2 px-2 py-1.5 rounded-sm text-[12.5px] text-muted aria-selected:bg-panel2 aria-selected:text-text aria-disabled:opacity-40 cursor-pointer"
                onSelect={() => {
                  setPaletteOpen(false);
                  sessionActions.gotoTab?.(0);
                }}
              >
                <Terminal size={13} className="text-accent" /> Go to tab 1{" "}
                <kbd className="ml-auto mono text-[10px] text-dim">⌘1</kbd>
              </Command.Item>
            </Command.Group>
            {extraWorktrees.length > 0 && (
              <Command.Group heading={`Worktrees — ${selectedProject?.name}`}>
                {extraWorktrees
                  .filter((w) => match(w.branch, w.path))
                  .map((w) => (
                    <Command.Item
                      key={w.path}
                      value={`worktree ${w.path}`}
                      className="flex items-center gap-2 px-2 py-1.5 rounded-sm text-[12.5px] text-muted aria-selected:bg-panel2 aria-selected:text-text cursor-pointer"
                      onSelect={async () => {
                        setPaletteOpen(false);
                        if (!selectedProject) return;
                        try {
                          const id = await api.spawnAgent("zsh", w.path, ["-l"]);
                          setFocusSessionId(id);
                          setFocusTab("sessions");
                          qc.invalidateQueries({ queryKey: ["sessions"] });
                        } catch (e) {
                          pushToast(`Could not open worktree session: ${String(e)}`, "error");
                        }
                      }}
                    >
                      <GitBranch size={13} className="text-faint" />
                      <span className="mono">{w.branch || w.path.split("/").pop()}</span>
                      <span className="text-faint truncate text-[11px]">{w.path}</span>
                    </Command.Item>
                  ))}
              </Command.Group>
            )}
            <Command.Group heading="Projects">
              {filtered.map((p) => (
                <Command.Item
                  key={p.path}
                  value={p.path}
                  className="flex items-center gap-2 px-2 py-1.5 rounded-sm text-[12.5px] text-muted aria-selected:bg-panel2 aria-selected:text-text cursor-pointer"
                  onSelect={() => {
                    setPaletteOpen(false);
                    selectProject(p);
                  }}
                >
                  <FolderGit2 size={13} className="text-faint" />
                  <span>{p.name}</span>
                  <span className="mono text-[10.5px] text-dim ml-auto">{p.branch ?? ""}</span>
                </Command.Item>
              ))}
              {filtered.length === 0 && (
                <div className="px-2 py-3 text-[12px] text-dim">No matching projects.</div>
              )}
            </Command.Group>
            {boardCards.length > 0 && (
              <Command.Group heading="Board cards">
                {boardCards.slice(0, 30).map((c) => (
                  <Command.Item
                    key={`${c.board}:${c.id}`}
                    value={`card ${c.board} ${c.id}`}
                    className="flex items-center gap-2 px-2 py-1.5 rounded-sm text-[12.5px] text-muted aria-selected:bg-panel2 aria-selected:text-text cursor-pointer"
                    onSelect={() => {
                      setPaletteOpen(false);
                      setMode("focus");
                      setFocusTab("board");
                    }}
                  >
                    <Kanban size={13} className="text-faint" />
                    <span className="truncate">{c.title}</span>
                    <span className="mono text-[10px] text-dim ml-auto">{c.column}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}
            <Command.Group heading="Project actions">
              <Command.Item
                className="flex items-center gap-2 px-2 py-1.5 rounded-sm text-[12.5px] text-muted aria-selected:bg-panel2 aria-selected:text-text cursor-pointer"
                onSelect={() => {
                  setPaletteOpen(false);
                  const p = targetProject;
                  if (!p) return;
                  if (selectedProject?.path === p.path && sessionActions.newShell) {
                    setFocusTab("sessions");
                    sessionActions.newShell();
                  } else {
                    selectProject(p);
                    setFocusTab("sessions");
                    setTimeout(() => useHarbor.getState().sessionActions.newShell?.(), 250);
                  }
                }}
              >
                <Terminal size={13} className="text-accent" /> Open terminal in Harbor
              </Command.Item>
              <Command.Item
                className="flex items-center gap-2 px-2 py-1.5 rounded-sm text-[12.5px] text-muted aria-selected:bg-panel2 aria-selected:text-text cursor-pointer"
                onSelect={async () => {
                  setPaletteOpen(false);
                  const p = targetProject;
                  if (!p) return;
                  await api.openInTerminal(p.path).catch((e) => pushToast(`Terminal: ${e}`, "error"));
                }}
              >
                <Terminal size={13} className="text-accent" /> Open in Terminal.app
              </Command.Item>
              <Command.Item
                className="flex items-center gap-2 px-2 py-1.5 rounded-sm text-[12.5px] text-muted aria-selected:bg-panel2 aria-selected:text-text cursor-pointer"
                onSelect={async () => {
                  setPaletteOpen(false);
                  const p = targetProject;
                  if (!p) return;
                  await api.openInEditor(p.path).catch((e) => pushToast(`Editor: ${e}`, "error"));
                }}
              >
                <Play size={13} className="text-accent" /> Open in Editor
              </Command.Item>
            </Command.Group>
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
