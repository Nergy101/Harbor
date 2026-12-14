//! Sessions tab — the terminal workspace for a project.
//! Transcript + Terminal are consolidated here: a tab bar of every PTY session
//! in the selected project (planning agents started from Plan, agent CLIs,
//! plain shells) and a full interactive xterm attached to the selected one.
//! `+ New` starts another shell or agent session in the project directory.
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Plus, Square, TerminalSquare, X } from "lucide-react";
import { api, type AgentSession, type SavedSession } from "@/lib/tauri";
import { XTermView } from "@/shell/XTermView";
import { AgentLogo } from "@/shell/AgentLogo";
import { agentForProject, sessionsForProject } from "@/lib/agents";
import { useHarbor } from "@/store";

interface SessionTab {
  id: number;
  cli: string;
  title: string;
  running: boolean;
}

export function Sessions() {
  const {
    projects,
    selectedProject,
    planSessions,
    setFocusTab,
    focusSessionId,
    setFocusSessionId,
    savedSessions,
    setSavedSessions,
    pushToast,
    setSessionActions,
  } = useHarbor();
  const qc = useQueryClient();
  const [activeId, setActiveId] = useState<number | null>(focusSessionId);
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // Explicit tab order (session ids). New sessions are inserted right after the
  // active tab; unknown sessions (spawned elsewhere, e.g. Plan) append at the end.
  const [order, setOrder] = useState<number[]>([]);
  // Where the next spawned session should be placed: id of the tab it
  // should follow (-1 = at the end, 0 = at the very front).
  const insertAfterRef = useRef<number | null>(null);

  const cwd = selectedProject?.path ?? null;

  const { data: allSessions } = useQuery({
    queryKey: ["sessions"],
    queryFn: api.listSessions,
    refetchInterval: 1500,
  });
  const { data: cfg } = useQuery({ queryKey: ["config"], queryFn: api.getConfig });
  const { data: persisted } = useQuery({ queryKey: ["savedSessions"], queryFn: api.getSavedSessions });

  // Hydrate remembered sessions from the DB once.
  useEffect(() => {
    if (persisted && savedSessions.length === 0) setSavedSessions(persisted);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persisted]);

  // Whenever the live list changes, merge it into the remembered list and
  // persist. This keeps the tab bar across restarts (restarted sessions show
  // as exited/dimmed, their ids stay stable within one app run).
  useEffect(() => {
    // Wait until the persisted list has been loaded, otherwise the first merge
    // would start from an empty map and overwrite the DB (losing remembered
    // sessions from previous runs).
    if (!allSessions || persisted === undefined) return;
    const byId = new Map<number, SavedSession>();
    for (const s of savedSessions.length > 0 ? savedSessions : persisted) byId.set(s.id, s);
    let changed = false;
    for (const s of allSessions) {
      const prev = byId.get(s.id);
      if (!prev) {
        byId.set(s.id, {
          id: s.id,
          cli: s.cli,
          cwd: s.cwd,
          goal: s.goal,
          started_at: s.started_at,
        });
        changed = true;
      } else if (prev.cwd !== s.cwd) {
        // Same id but a different directory: a stale remembered record from an
        // older run (ids used to restart at 1). The live session wins.
        byId.set(s.id, { id: s.id, cli: s.cli, cwd: s.cwd, goal: s.goal, started_at: s.started_at });
        changed = true;
      } else if (prev.goal !== s.goal || prev.cli !== s.cli) {
        byId.set(s.id, { ...prev, goal: s.goal, cli: s.cli });
        changed = true;
      }
    }
    if (changed) {
      const next = [...byId.values()];
      setSavedSessions(next);
      api.setSavedSessions(next).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allSessions, persisted]);

  // Sessions living in this project — exact cwd match, or a worktree/subdir
  // that no more specific project owns. Remembered (exited) sessions are
  // included so the tab bar survives restarts.
  const allPaths = useMemo(() => projects.map((p) => p.path), [projects]);
  const projectSessions: AgentSession[] = useMemo(() => {
    if (!cwd) return [];
    const live = sessionsForProject(allSessions, cwd, allPaths);
    const liveIds = new Set(live.map((s) => s.id));
    const remembered: AgentSession[] = sessionsForProject(savedSessions, cwd, allPaths)
      .filter((s) => !liveIds.has(s.id))
      .map((s) => ({
        id: s.id,
        cli: s.cli,
        cwd: s.cwd,
        pid: null,
        started_at: s.started_at,
        status: "exited" as const,
        goal: s.goal,
      }));
    return [...live, ...remembered];
  }, [allSessions, cwd, allPaths, savedSessions]);

  // Plan metadata (title) by session id for this project.
  const planBySession = useMemo(() => {
    const m = new Map<number, string>();
    for (const ps of Object.values(planSessions)) {
      if (cwd && sessionsForProject([ps], cwd, allPaths).length > 0) m.set(ps.sessionId, ps.title);
    }
    return m;
  }, [planSessions, cwd]);

  const tabs: SessionTab[] = useMemo(() => {
    const seen = new Set<number>();
    const out: SessionTab[] = [];
    for (const s of projectSessions) {
      seen.add(s.id);
      out.push({
        id: s.id,
        cli: s.cli,
        title: planBySession.get(s.id) ?? s.goal ?? "",
        running: s.status === "running",
      });
    }
    // Remembered plan sessions that already exited (not in the live list).
    for (const ps of Object.values(planSessions)) {
      if (cwd && sessionsForProject([ps], cwd, allPaths).length > 0 && !seen.has(ps.sessionId)) {
        seen.add(ps.sessionId);
        out.push({
          id: ps.sessionId,
          cli: ps.agent,
          title: ps.title,
          running: false,
        });
      }
    }
    return out;
  }, [projectSessions, planBySession, planSessions, cwd]);

  // Reset selection when switching projects.
  useEffect(() => {
    setActiveId(null);
    setFocusSessionId(null);
    setMenuOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cwd]);

  // Jump-in from elsewhere (e.g. "Go into" on Home's Agents card, or Plan).
  useEffect(() => {
    if (focusSessionId != null) setActiveId(focusSessionId);
  }, [focusSessionId]);

  // Tab bars stay mounted (hidden) so scrollback survives switching. A hidden
  // xterm can't measure itself, so re-fit the newly visible one after the
  // switch (XTermView listens for window resize → fit + session_resize).
  useEffect(() => {
    if (activeId == null) return;
    const t = setTimeout(() => window.dispatchEvent(new Event("resize")), 60);
    return () => clearTimeout(t);
  }, [activeId]);

  // Close the + menu on outside click.
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [menuOpen]);

  // Ordered tabs: explicit order first (filtered to existing), then any
  // remaining tabs (in arrival order) at the end.
  const orderedTabs: SessionTab[] = useMemo(() => {
    const byId = new Map(tabs.map((t) => [t.id, t]));
    const out: SessionTab[] = [];
    for (const id of order) {
      const t = byId.get(id);
      if (t) {
        out.push(t);
        byId.delete(id);
      }
    }
    for (const t of tabs) if (byId.has(t.id)) out.push(t);
    return out;
  }, [tabs, order]);

  // Append sessions we haven't seen yet (e.g. spawned from Plan) to the end of
  // the order. Closed ids are kept in `order` (inert — `orderedTabs` ignores
  // them) so a session inserted by `spawn` isn't dropped in the window between
  // `setOrder` and the next `list_sessions` refresh.
  useEffect(() => {
    const added = tabs.map((t) => t.id).filter((id) => !order.includes(id));
    if (added.length > 0) setOrder([...order, ...added]);
  }, [tabs, order]);

  const active = orderedTabs.find((t) => t.id === activeId) ?? orderedTabs[0] ?? null;

  const spawn = async (cli: string, args: string[], goal?: string) => {
    if (!cwd) return;
    setBusy(true);
    setErr(null);
    setMenuOpen(false);
    // Insert the new tab directly to the right of the active one.
    insertAfterRef.current = active?.id ?? null;
    try {
      const id = await api.spawnAgent(cli, cwd, args, goal);
      setOrder((prev) => {
        if (prev.includes(id)) return prev;
        const after = insertAfterRef.current;
        const at = after == null ? -1 : prev.indexOf(after);
        if (at === -1) return [...prev, id];
        return [...prev.slice(0, at + 1), id, ...prev.slice(at + 1)];
      });
      await qc.invalidateQueries({ queryKey: ["sessions"] });
      setActiveId(id);
      setFocusSessionId(id);
    } catch (e) {
      setErr(String(e));
      pushToast(`Could not start session: ${String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const closeTab = async (id: number) => {
    await api.killSession(id).catch(() => {});
    // Drop it from the remembered list too, so it doesn't come back on restart.
    const nextSaved = savedSessions.filter((s) => s.id !== id);
    if (nextSaved.length !== savedSessions.length) {
      setSavedSessions(nextSaved);
      api.setSavedSessions(nextSaved).catch(() => {});
    }
    qc.invalidateQueries({ queryKey: ["sessions"] });
    if (activeId === id) {
      // Activate the neighbour that takes this tab's slot (prefer the right one).
      const idx = orderedTabs.findIndex((t) => t.id === id);
      const next = orderedTabs[idx + 1] ?? orderedTabs[idx - 1];
      setActiveId(next?.id ?? null);
    }
  };

  // Expose imperative controls to the command palette / global shortcuts.
  // Uses refs through kbRef so the actions always see fresh tab state.
  const actionsRef = useRef<{
    spawn: (cli: string, args: string[], goal?: string) => Promise<void>;
    closeTab: (id: number) => Promise<void>;
    activeId: number | null;
    tabIds: number[];
    setActiveId: (id: number) => void;
  }>({ spawn, closeTab, activeId: null, tabIds: [], setActiveId });
  actionsRef.current = {
    spawn,
    closeTab,
    activeId: active?.id ?? null,
    tabIds: orderedTabs.map((t) => t.id),
    setActiveId,
  };
  useEffect(() => {
    const configured = cfg ? (selectedProject ? agentForProject(cfg, selectedProject) : "claude") : "claude";
    setSessionActions({
      newShell: () => void actionsRef.current.spawn("zsh", ["-l"]),
      newAgent: (cli?: string) => void actionsRef.current.spawn(cli ?? configured, []),
      closeActive: () => {
        const id = actionsRef.current.activeId;
        if (id != null) void actionsRef.current.closeTab(id);
      },
      gotoTab: (index: number) => {
        const id = actionsRef.current.tabIds[index];
        if (id != null) actionsRef.current.setActiveId(id);
      },
      tabCount: () => actionsRef.current.tabIds.length,
    });
    return () => setSessionActions({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg, selectedProject?.path, setSessionActions]);

  // Terminal-style keybinds: ⌘T → new shell session, ⌘W → close active session.
  // Registered globally while the Sessions view is mounted (i.e. the Focus
  // tab is Sessions); we key off a ref so the handler always sees fresh state.
  const kbRef = useRef({ spawn, closeTab, activeId, tabIds: [] as number[], setActiveId });
  kbRef.current = {
    spawn,
    closeTab,
    activeId: active?.id ?? null,
    tabIds: orderedTabs.map((t) => t.id),
    setActiveId,
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      // ⌘1..⌘9 → jump to that tab (in tab-bar order).
      if (!e.shiftKey && /^[1-9]$/.test(e.key)) {
        const id = kbRef.current.tabIds[Number(e.key) - 1];
        if (id != null) {
          e.preventDefault();
          kbRef.current.setActiveId(id);
        }
        return;
      }
      if (k === "t" && !e.shiftKey) {
        if (e.defaultPrevented) return; // App.tsx handles ⌘T globally
        e.preventDefault();
        kbRef.current.spawn("zsh", ["-l"]);
      } else if (k === "w" && !e.shiftKey) {
        const id = kbRef.current.activeId;
        if (id != null) {
          e.preventDefault();
          kbRef.current.closeTab(id);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!selectedProject) {
    return (
      <div className="h-full flex items-center justify-center text-dim text-[12px] p-4">
        Select a project to open sessions.
      </div>
    );
  }

  const configuredAgent = (cfg ? agentForProject(cfg, selectedProject) : "claude") ?? "claude";

  return (
    <div className="h-full flex flex-col bg-bg min-h-0">
      {/* Session tab bar (outer is relative so the + menu can overflow the scroll area) */}
      <div className="relative z-30 shrink-0 border-b border-border bg-panel/60">
      <div className="flex items-center gap-1 px-2 py-1 pr-20 overflow-x-auto overflow-y-hidden">
        {orderedTabs.map((t, i) => (
          <button
            key={t.id}
            className={`group inline-flex items-center gap-1.5 px-2 py-1 rounded-sm shrink-0 text-[11px] transition-colors ${
              t.id === active?.id
                ? "bg-panel2 text-text border border-border-strong"
                : "text-muted hover:text-text hover:bg-panel2/60 border border-transparent"
            }`}
            title={`${t.title || t.cli}  (${i < 9 ? `⌘${i + 1}` : ""})`}
            onClick={() => setActiveId(t.id)}
          >
            {i < 9 && (
              <span className="mono text-[9.5px] text-faint tabular-nums">{i + 1}</span>
            )}
            <span
              className={`w-1.5 h-1.5 rounded-full ${t.running ? "bg-ok" : "bg-dim"}`}
            />
            <AgentLogo agent={t.cli} size={13} />
            <span className="mono">{t.cli}</span>
            {t.title && <span className="max-w-[26ch] truncate text-faint">{t.title}</span>}
            <span
              role="button"
              tabIndex={-1}
              className="ml-1 p-0.5 rounded-sm text-faint opacity-0 group-hover:opacity-100 hover:text-danger hover:bg-panel"
              title="Close session (⌘W)"
              onClick={(e) => {
                e.stopPropagation();
                closeTab(t.id);
              }}
            >
              <X size={10} />
            </span>
          </button>
        ))}

      </div>
        {/* + New session */}
        <div className="absolute right-2 top-1/2 -translate-y-1/2 group/new" ref={menuRef}>
          <button
            className="inline-flex items-center gap-1 px-2 py-1 rounded-sm text-[11px] text-muted hover:text-text hover:bg-panel2 border border-transparent hover:border-border transition-colors disabled:opacity-50"
            disabled={busy}
            onClick={() => setMenuOpen((o) => !o)}
            title="New shell session (⌘T)"
          >
            <Plus size={12} />
            New
            <ChevronDown size={10} className="text-faint" />
          </button>
          <div
            className={`absolute right-0 top-full mt-1 z-20 min-w-[190px] card p-1 shadow-lg shadow-black/40 ${
              menuOpen ? "block" : "hidden group-hover/new:block"
            }`}
          >
              <button
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-sm text-[11.5px] text-muted hover:text-text hover:bg-panel2 text-left"
                onClick={() => spawn("zsh", ["-l"])}
              >
                <TerminalSquare size={13} className="text-faint" />
                Shell
                <span className="ml-auto mono text-[10px] text-faint">zsh</span>
              </button>
              <button
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-sm text-[11.5px] text-muted hover:text-text hover:bg-panel2 text-left"
                onClick={() => spawn(configuredAgent, [])}
              >
                <AgentLogo agent={configuredAgent} size={13} />
                Agent
                <span className="ml-auto mono text-[10px] text-faint">{configuredAgent}</span>
              </button>
              {configuredAgent !== "claude" && (
                <button
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-sm text-[11.5px] text-muted hover:text-text hover:bg-panel2 text-left"
                  onClick={() => spawn("claude", [])}
                >
                  <AgentLogo agent="claude" size={13} />
                  Agent
                  <span className="ml-auto mono text-[10px] text-faint">claude</span>
                </button>
              )}
              {configuredAgent !== "vibe" && (
                <button
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-sm text-[11.5px] text-muted hover:text-text hover:bg-panel2 text-left"
                  onClick={() => spawn("vibe", [])}
                >
                  <AgentLogo agent="vibe" size={13} />
                  Agent
                  <span className="ml-auto mono text-[10px] text-faint">vibe</span>
                </button>
              )}
          </div>
        </div>
      </div>

      {err && <div className="px-2.5 py-1 text-danger text-[10.5px] border-b border-border">{err}</div>}

      {/* Terminals — every tab stays mounted (hidden when inactive) so each
          xterm keeps its scrollback when switching tabs. */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {orderedTabs.length > 0 &&
          orderedTabs.map((t) => (
            <div
              key={t.id}
              className={t.id === active?.id ? "h-full w-full" : "hidden"}
              aria-hidden={t.id !== active?.id}
            >
              <XTermView sessionId={t.id} />
            </div>
          ))}
        {!active && (
          <div className="h-full flex flex-col items-center justify-center gap-2 text-dim text-[12px] p-4 text-center">
            <span>No sessions in {selectedProject.name} yet.</span>
            <div className="flex items-center gap-2">
              <button
                className="btn-ghost !py-1 !px-2.5 text-[11px] inline-flex items-center gap-1"
                onClick={() => spawn(configuredAgent, [])}
              >
                <AgentLogo agent={configuredAgent} size={12} />
                Start {configuredAgent}
              </button>
              <button
                className="btn-ghost !py-1 !px-2.5 text-[11px] inline-flex items-center gap-1"
                onClick={() => spawn("zsh", ["-l"])}
                title="New shell session (⌘T)"
              >
                <TerminalSquare size={12} />
                Open shell
              </button>
              <button
                className="btn-ghost !py-1 !px-2.5 text-[11px]"
                onClick={() => setFocusTab("plan")}
              >
                Plan…
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
