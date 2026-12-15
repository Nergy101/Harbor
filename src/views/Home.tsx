//! Home — bento overview (default mode).
//! Sections: Bookmarked → Folders (per-root tracker/agent config) → Agents → Board → Stats.
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, GitBranch, Star, Zap, Settings2, ArrowRight, Square } from "lucide-react";
import { api, type ProjectInfo, type RootConfig } from "@/lib/tauri";
import { useHarbor } from "@/store";
import { BentoCard, Spinner } from "@/shell/BentoCard";
import { AddRootButton } from "@/shell/AddRootButton";
import { HomeOverview } from "@/views/HomeOverview";
import { HomeQuickActions } from "@/views/HomeQuickActions";
import { HomeWorktrees } from "@/views/HomeWorktrees";
import { HomePrs } from "@/views/HomePrs";
import { AgentLogo } from "@/shell/AgentLogo";
import { agentsWithExtras } from "@/lib/agentCatalog";
import {
  agentForProject,
  agentForRoot,
  isAgentCli,
  isRunningAgent,
  sessionBelongsTo,
} from "@/lib/agents";

const TRACKERS = ["linear", "azure-devops", "github"];


/** Most columns the Sessions card ever shows. */
const MAX_AGENT_COLS = 4;

/** Number of columns used by the Sessions card at the current width. */
function useAgentCols(): number {
  const calc = () =>
    typeof window === "undefined"
      ? MAX_AGENT_COLS
      : window.innerWidth < 700
        ? 1
        : window.innerWidth < 1050
          ? 2
          : window.innerWidth < 1250
            ? 3
            : MAX_AGENT_COLS;
  const [cols, setCols] = useState(calc);
  useEffect(() => {
    const onResize = () => setCols(calc());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return cols;
}

/** Rows per column in the Sessions card (columns are filled top to bottom). */
const AGENTS_PER_COL = 5;

const selectCls =
  "bg-panel2 border border-border rounded-sm text-[13px] text-muted px-2 py-1 hover:border-border-strong outline-none";

function ProjectRow({
  p,
  agent,
  bookmarked,
  onToggleBookmark,
  onOpen,
  onStartAgent,
}: {
  p: ProjectInfo;
  agent: string | null;
  bookmarked: boolean;
  onToggleBookmark: () => void;
  onOpen: () => void;
  /** Start a new agent session (the project's configured agent) and jump into its tab. */
  onStartAgent?: () => void;
}) {
  return (
    <div className="flex items-center gap-1.5 group min-w-0">
      <button
        className="p-1.5 rounded-sm text-faint hover:text-warn hover:bg-panel2 transition-colors shrink-0"
        title={bookmarked ? "Remove bookmark — drops it from the Bookmarked card" : "Bookmark project — pins it to the Bookmarked card"}
        onClick={(e) => {
          e.stopPropagation();
          onToggleBookmark();
        }}
      >
        <Star size={14} className={bookmarked ? "fill-warn text-warn" : ""} />
      </button>
      <button
        className="group/name flex items-center gap-2.5 flex-1 min-w-0 min-h-[42px] text-left px-2.5 py-2 rounded-sm bg-panel2/30 border border-border/70 hover:bg-panel2 hover:border-border-strong transition-colors"
        onClick={onOpen}
      >
        {onStartAgent ? (
          <span
            role="button"
            tabIndex={-1}
            className="shrink-0 inline-flex items-center justify-center p-1 rounded-md bg-accent-soft border border-accent/40 text-accent hover:bg-accent hover:text-bg hover:border-accent active:translate-y-px transition-colors cursor-pointer"
            title={`New ${agent ?? "agent"} session in ${p.name} — click to start it now`}
            onClick={(e) => {
              e.stopPropagation();
              onStartAgent();
            }}
          >
            <AgentLogo agent={agent} size={14} className="shrink-0" />
          </span>
        ) : (
          <AgentLogo agent={agent} size={16} className="shrink-0" />
        )}
        {/* The name is its own click target (opens the project) — underline it
            on hover so it's clear the name and the agent button are separate. */}
        <span className="text-[14.5px] text-text2 truncate group-hover/name:underline underline-offset-2 decoration-accent/70">
          {p.name}
        </span>
        {p.dirty && <span className="w-2 h-2 rounded-full bg-warn shrink-0" />}
        <span className="mono text-[12.5px] text-faint truncate flex items-center gap-1 ml-auto">
          <GitBranch size={12} />
          {p.branch ?? "—"}
        </span>
      </button>
    </div>
  );
}

/** Extra CLI args for the folder's planning agent (commits on Enter/blur). */
function ArgsInput({
  value,
  agent,
  onCommit,
}: {
  value: string;
  agent: string;
  onCommit: (v: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <input
      className="bg-panel2 border border-border rounded-sm text-[13px] text-muted px-2 py-1 hover:border-border-strong focus:border-accent/50 outline-none w-[130px] mono"
      value={draft}
      placeholder={agent ? "agent args…" : "args"}
      title="Extra CLI args passed to this folder's agent (e.g. --model opus)"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft.trim() !== value.trim()) onCommit(draft.trim());
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          (e.target as HTMLInputElement).blur();
        }
      }}
    />
  );
}

export function Home() {
  const { setProjects, selectProject, selectRoot, bookmarks, setBookmarks, setFocusTab, setFocusSessionId, setMode } =
    useHarbor();
  const qc = useQueryClient();
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});
  const [expandedList, setExpandedList] = useState<Record<string, boolean>>({});
  const [agentsExpanded, setAgentsExpanded] = useState(false);
  const agentCols = useAgentCols();

  const { data: scan, isLoading: scanLoading, isFetching: scanFetching } = useQuery({
    queryKey: ["scan"],
    queryFn: api.scanProjects,
    refetchInterval: 8000,
  });
  const { data: cfg, isLoading: cfgLoading, isFetching: cfgFetching } = useQuery({
    queryKey: ["config"],
    queryFn: api.getConfig,
  });
  const {
    data: sessions,
    isLoading: sessionsLoading,
    isFetching: sessionsFetching,
  } = useQuery({
    queryKey: ["sessions"],
    queryFn: api.listSessions,
    refetchInterval: 3000,
  });
  const { data: boards, isLoading: boardsLoading, isFetching: boardsFetching } = useQuery({
    queryKey: ["boards"],
    queryFn: api.listBoards,
    refetchInterval: 5000,
  });
  const { data: savedBookmarks, isLoading: bookmarksLoading } = useQuery({
    queryKey: ["bookmarks"],
    queryFn: api.getBookmarks,
  });

  // Hydrate bookmarks from the backend once.
  useEffect(() => {
    if (savedBookmarks) setBookmarks(savedBookmarks);
  }, [savedBookmarks, setBookmarks]);

  const projects: ProjectInfo[] = scan?.projects ?? [];
  // Render-phase store writes thrash React; sync in an effect instead.
  useEffect(() => {
    if (scan) setProjects(projects);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scan]);

  const persistBookmarks = (next: string[]) => {
    setBookmarks(next);
    api.setBookmarks(next).catch(() => {});
    qc.setQueryData(["bookmarks"], next);
  };
  const onToggleBookmark = (path: string) => {
    const cur = bookmarks;
    const next = cur.includes(path) ? cur.filter((p) => p !== path) : [...cur, path];
    persistBookmarks(next);
  };

  const bookmarked = bookmarks
    .map((path) => projects.find((p) => p.path === path))
    .filter((p): p is ProjectInfo => !!p);
  // Bookmarked folder roots (starred chips in Folders).
  const bookmarkedRoots = bookmarks.filter(
    (path) => projects.some((p) => p.root === path) && !projects.some((p) => p.path === path),
  );

  // Group projects by absolute root path, then match each root to its config key.
  const byRoot = new Map<string, ProjectInfo[]>();
  for (const p of projects) {
    const list = byRoot.get(p.root) ?? [];
    list.push(p);
    byRoot.set(p.root, list);
  }
  const rootKeys = Object.keys(cfg?.roots ?? {});
  // Display order: config order, then any roots found on disk but not configured.
  const rootEntries: { key: string; abs: string; config: RootConfig | null; projects: ProjectInfo[] }[] = [];
  const seenRoots = new Set<string>();
  for (const key of rootKeys) {
    const suffix = key.replace(/^~\//, "");
    const match = [...byRoot.keys()].find((abs) => abs.endsWith(suffix));
    if (match) seenRoots.add(match);
    rootEntries.push({
      key,
      abs: match ?? key,
      config: cfg!.roots[key],
      projects: match ? byRoot.get(match)! : [],
    });
  }
  for (const abs of byRoot.keys()) {
    if (!seenRoots.has(abs)) {
      rootEntries.push({ key: abs, abs, config: null, projects: byRoot.get(abs)! });
    }
  }

  // "Open a session in this folder root" — spawns a shell in the root dir and
  // jumps straight into Sessions of that root (root scoped).
  const openRootSession = (abs: string) => {
    selectRoot(abs);
    api
      .spawnAgent("zsh", abs, ["-l"])
      .then((id) => {
        qc.invalidateQueries({ queryKey: ["sessions"] });
        setFocusSessionId(id);
        setFocusTab("sessions");
        setMode("focus");
      })
      .catch((e) => pushToast(`Could not open session in ${abs}: ${String(e)}`, "error"));
  };

  const { pushToast } = useHarbor();

  /** Start a new agent session (the project's/folder's configured agent) in
   *  `dir` and jump straight into its Sessions tab. */
  const startAgentSession = (dir: string, agent: string, project?: ProjectInfo | null) => {
    api
      .spawnAgent(agent, dir, [])
      .then((id) => {
        qc.invalidateQueries({ queryKey: ["sessions"] });
        if (project) selectProject(project);
        else selectRoot(dir);
        setFocusSessionId(id);
        setFocusTab("sessions");
        setMode("focus");
      })
      .catch((e) => pushToast(`Could not start ${agent}: ${String(e)}`, "error"));
  };
  const updateRoot = async (
    key: string,
    tracker: string | null,
    agent: string | null,
    args: string | null,
  ) => {
    try {
      await api.setRoot(key, tracker, agent, args);
      await api.rescan().catch(() => {});
      qc.invalidateQueries({ queryKey: ["config"] });
      qc.invalidateQueries({ queryKey: ["configText"] });
      qc.invalidateQueries({ queryKey: ["scan"] });
      pushToast(`Updated ${key}`, "ok");
    } catch (e) {
      pushToast(`Could not save ${key}: ${String(e)}`, "error");
    }
  };

  return (
    <div className="h-full overflow-y-auto overflow-x-hidden p-3 sm:p-4 lg:p-5">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full max-w-[1600px] mx-auto">
        {/* Bookmarked projects */}
        <BentoCard
          title="Bookmarked"
          className="md:col-span-2 min-w-0"
          loading={scanLoading || bookmarksLoading}
          action={
            <span className="text-[12.5px] text-dim">
              {bookmarked.length + bookmarkedRoots.length} of {projects.length} projects
              {bookmarkedRoots.length > 0 ? ` · ${bookmarkedRoots.length} folder${bookmarkedRoots.length === 1 ? "" : "s"}` : ""}
            </span>
          }
        >
          {scanLoading || bookmarksLoading ? (
            <div className="grid grid-cols-1 min-[560px]:grid-cols-2 min-[1050px]:grid-cols-3 min-[1500px]:grid-cols-4 gap-x-3 gap-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-center gap-2 px-1.5 py-1">
                  <Spinner size={11} />
                  <div className="h-2.5 flex-1 rounded bg-panel2 animate-pulse" />
                </div>
              ))}
            </div>
          ) : bookmarked.length === 0 && bookmarkedRoots.length === 0 ? (
            <p className="text-dim text-[14px] py-1">
              Star a project or folder in Folders to pin it here for quick access.
            </p>
          ) : (
            <>
              {bookmarkedRoots.length > 0 && (
                <div>
                  <div className="text-[12px] uppercase tracking-wide text-faint mb-1.5">Folders</div>
                  <div className="grid grid-cols-1 min-[560px]:grid-cols-2 min-[1050px]:grid-cols-3 min-[1500px]:grid-cols-4 gap-x-3 gap-y-2">
                    {bookmarkedRoots.map((abs) => {
                      const label = abs.replace(/^\/Users\/[^/]+/, "~");
                      return (
                        <div key={abs} className="flex items-center gap-1.5 group min-w-0">
                          <button
                            className="p-1 rounded-sm text-warn hover:text-warn transition-colors shrink-0"
                            title="Remove bookmark — drops this folder from the Bookmarked card"
                            onClick={() => onToggleBookmark(abs)}
                          >
                            <Star size={14} className="fill-warn text-warn" />
                          </button>
                          <button
                            className="group/name flex items-center gap-2.5 flex-1 min-w-0 min-h-[42px] text-left px-2.5 py-2 rounded-sm bg-panel2/30 border border-border/70 hover:bg-panel2 hover:border-border-strong transition-colors"
                            title={`Open a shell session in ${abs}`}
                            onClick={() => openRootSession(abs)}
                          >
                            {/* Agent chip: starts a new agent session in the folder root */}
                            <span
                              role="button"
                              tabIndex={-1}
                              className="shrink-0 inline-flex items-center justify-center p-1 rounded-md bg-accent-soft border border-accent/40 text-accent hover:bg-accent hover:text-bg hover:border-accent active:translate-y-px transition-colors cursor-pointer"
                              title={`New ${agentForRoot(cfg, abs)} session in ${label} — click to start it now`}
                              onClick={(e) => {
                                e.stopPropagation();
                                startAgentSession(abs, agentForRoot(cfg, abs));
                              }}
                            >
                              <AgentLogo agent={cfg ? agentForRoot(cfg, abs) : null} size={14} className="shrink-0" />
                            </span>
                            <span className="mono text-[14.5px] text-text2 truncate group-hover/name:underline underline-offset-2 decoration-accent/70">
                              {label}
                            </span>
                            <span className="ml-auto text-[12px] text-faint shrink-0">folder</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {bookmarkedRoots.length > 0 && bookmarked.length > 0 && (
                <div className="border-t border-border-strong my-4" />
              )}
              {bookmarked.length > 0 && (
                <div>
                  {bookmarkedRoots.length > 0 && (
                    <div className="text-[12px] uppercase tracking-wide text-faint mb-1.5">Projects</div>
                  )}
                  <div className="grid grid-cols-1 min-[560px]:grid-cols-2 min-[1050px]:grid-cols-3 min-[1500px]:grid-cols-4 gap-x-3 gap-y-2">
                    {bookmarked.map((p) => (
                      <ProjectRow
                        key={p.path}
                        p={p}
                        agent={cfg ? agentForProject(cfg, p) : null}
                        bookmarked
                        onToggleBookmark={() => onToggleBookmark(p.path)}
                        onOpen={() => selectProject(p)}
                        onStartAgent={() => startAgentSession(p.path, agentForProject(cfg, p), p)}
                      />
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </BentoCard>

        {/* Folders — roots with per-folder tracker/agent config */}
        <BentoCard
          title="Folders"
          className="md:col-span-2 min-w-0"
          loading={scanLoading || cfgLoading}
          action={<AddRootButton compact />}
        >
          {scanLoading || cfgLoading ? (
            <ul className="space-y-3">
              {Array.from({ length: 2 }).map((_, i) => (
                <li key={i} className="rounded-sm border border-border/70 bg-panel2/40 p-2">
                  <div className="flex items-center gap-2 mb-1.5">
                    <Spinner size={11} />
                    <div className="h-2.5 w-24 rounded bg-panel2 animate-pulse" />
                    <div className="h-2.5 w-16 rounded bg-panel2 animate-pulse ml-auto" />
                  </div>
                  <div className="grid grid-cols-2 min-[1050px]:grid-cols-4 gap-1.5">
                    {Array.from({ length: 4 }).map((_, j) => (
                      <div key={j} className="h-2.5 rounded bg-panel2/70 animate-pulse" />
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          ) : rootEntries.length === 0 ? (
            <div className="py-2 flex flex-col items-start gap-2">
              <p className="text-dim text-[14px]">
                No folders yet — add a directory that contains git projects.
              </p>
              <AddRootButton />
            </div>
          ) : (
            <>
            {/* Folder-root chips: click → open a shell session in that folder root;
                star → bookmark the folder root. */}
            <div className="flex items-center gap-1.5 flex-wrap mb-2.5">
              {rootEntries.map(({ key, abs }) => {
                const starred = bookmarks.includes(abs);
                const label = key.replace(/^~\//, "") === key ? key.replace(/^\/Users\/[^/]+/, "~") : key;
                return (
                  <span
                    key={`chip-${abs}`}
                    className={`inline-flex items-center rounded-full border transition-colors ${
                      starred
                        ? "border-warn/50 bg-warn/10"
                        : "border-border bg-panel2/50 hover:border-accent/40"
                    }`}
                  >
                    <button
                      className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full text-[13px] text-text2 hover:text-accent"
                      title={`Open a shell session in ${abs}`}
                      onClick={() => openRootSession(abs)}
                    >
                      <AgentLogo agent={cfg ? agentForRoot(cfg, abs) : null} size={14} className="shrink-0" />
                      <span className="mono truncate">{label}</span>
                    </button>
                    <button
                      className="p-1 pr-2 rounded-full text-faint hover:text-warn transition-colors"
                      title={starred ? `Remove bookmark (${abs})` : `Bookmark folder ${abs}`}
                      onClick={() => onToggleBookmark(abs)}
                    >
                      <Star size={13} className={starred ? "fill-warn text-warn" : ""} />
                    </button>
                  </span>
                );
              })}
            </div>
            <ul className="space-y-3">
              {rootEntries.map(({ key, abs, config, projects: list }) => {
                const open = expandedFolders[key] ?? true;
                const showAll = expandedList[key] ?? false;
                const shown = showAll ? list : list.slice(0, 8);
                return (
                  <li key={key} className="rounded-sm border border-border bg-panel2/40">
                    <div className="flex items-center gap-2 px-2.5 py-2 flex-wrap">
                      <button
                        className="flex items-center gap-1.5 text-left min-w-0"
                        onClick={() =>
                          setExpandedFolders((e) => ({ ...e, [key]: !(e[key] ?? true) }))
                        }
                      >
                        <ChevronRight
                          size={14}
                          className={`text-faint transition-transform ${open ? "rotate-90" : ""}`}
                        />
                        <AgentLogo agent={cfg ? agentForRoot(cfg, abs) : null} size={16} className="shrink-0" />
                        <span className="mono text-[14.5px] text-text2 truncate">{key}</span>
                        <span className="text-faint text-[13px]">
                          {list.length} {list.length === 1 ? "project" : "projects"}
                        </span>
                      </button>
                      <span className="ml-auto flex items-center gap-1.5 flex-wrap">
                        <span className="text-[12px] uppercase tracking-wide text-faint hidden min-[700px]:inline">
                          tracker
                        </span>
                        <select
                          className={selectCls}
                          value={config?.tracker ?? ""}
                          title="Tracker for tickets in this folder"
                          onChange={(e) =>
                            updateRoot(key, e.target.value || null, config?.agent ?? null, config?.args ?? null)
                          }
                        >
                          <option value="">no tracker</option>
                          {TRACKERS.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            role="button"
                            tabIndex={-1}
                            className="shrink-0 inline-flex items-center justify-center p-1 rounded-md bg-accent-soft border border-accent/40 text-accent hover:bg-accent hover:text-bg hover:border-accent active:translate-y-px transition-colors cursor-pointer"
                            title={`New ${config?.agent ?? "agent"} session in ${key} — click to start it now`}
                            onClick={() => startAgentSession(abs, agentForRoot(cfg, abs) || config?.agent || "claude")}
                          >
                            <AgentLogo agent={config?.agent} size={14} />
                          </span>
                          <select
                            className={selectCls}
                            value={config?.agent ?? ""}
                            title="Planning agent for this folder"
                            onChange={(e) =>
                              updateRoot(key, config?.tracker ?? null, e.target.value || null, config?.args ?? null)
                            }
                          >
                            <option value="">no agent</option>
                            {agentsWithExtras(cfg?.extra_agents).map((a) => (
                              <option key={a} value={a}>
                                {a}
                              </option>
                            ))}
                          </select>
                        </span>
                        <ArgsInput
                          value={config?.args ?? ""}
                          agent={config?.agent ?? ""}
                          onCommit={(v) =>
                            updateRoot(key, config?.tracker ?? null, config?.agent ?? null, v || null)
                          }
                        />
                      </span>
                    </div>
                    {open && (
                      <div className="px-2 pb-2 pt-0.5">
                        {list.length === 0 ? (
                          <p className="text-dim text-[13px] px-1">No git projects in this folder.</p>
                        ) : (
                          <div className="grid grid-cols-1 min-[560px]:grid-cols-2 min-[1050px]:grid-cols-3 min-[1500px]:grid-cols-4 gap-x-3 gap-y-2">
                            {shown.map((p) => (
                              <ProjectRow
                                key={p.path}
                                p={p}
                                agent={cfg ? agentForProject(cfg, p) : null}
                                bookmarked={bookmarks.includes(p.path)}
                                onToggleBookmark={() => onToggleBookmark(p.path)}
                                onOpen={() => selectProject(p)}
                                onStartAgent={() => startAgentSession(p.path, agentForProject(cfg, p), p)}
                              />
                            ))}
                          </div>
                        )}
                        {list.length > 8 && (
                          <button
                            className="mt-2 inline-flex items-center gap-1.5 text-[13.5px] text-accent hover:underline"
                            onClick={() =>
                              setExpandedList((e) => ({ ...e, [key]: !showAll }))
                            }
                          >
                            <Settings2 size={13} />
                            {showAll ? "Show fewer" : `Show all ${list.length}`}
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            </>
          )}
          <p className="text-[13px] text-dim mt-3">
            Per-folder tracker + planning agent — also editable in Settings (⌘,). Changes apply
            immediately.
          </p>
        </BentoCard>

        <BentoCard
          title="Sessions"
          className={cfg?.integrations?.swrm ? "" : "md:col-span-2 min-w-0"}
          loading={sessionsLoading || sessionsFetching}
          action={
            <span className="text-[12.5px] text-dim">
              {(sessions ?? []).filter((s) => isAgentCli(s.cli)).length} agent · {(sessions ?? []).length} session
              {(sessions ?? []).length === 1 ? "" : "s"}
            </span>
          }
        >
          {sessionsLoading ? (
            <ul className="space-y-1.5">
              {Array.from({ length: 2 }).map((_, i) => (
                <li key={i} className="flex items-center gap-2 px-0.5">
                  <Spinner size={11} />
                  <div className="h-2.5 w-40 rounded bg-panel2 animate-pulse" />
                </li>
              ))}
            </ul>
          ) : (
            (() => {
              // All running sessions (agents and plain shells) — compact rows in
              // columns via CSS multi-column: up to 5 rows per column; "Load
              // more" reveals the rest. Agents first, then shells.
              const running = (sessions ?? [])
                .filter((s) => s.status === "running")
                .sort((a, b) => Number(isRunningAgent(b)) - Number(isRunningAgent(a)));
              if (running.length === 0) {
                return <p className="text-dim text-[14px]">No sessions running.</p>;
              }
              const allPaths = projects.map((p) => p.path);
              const capacity = agentCols * AGENTS_PER_COL;
              const shown = agentsExpanded ? running : running.slice(0, capacity);
              // Column-major grid: column 1 fills with AGENTS_PER_COL entries before
              // column 2 starts, and so on. Rows only grow past that once the list is
              // expanded beyond the capacity.
              const rows = Math.max(AGENTS_PER_COL, Math.ceil(shown.length / agentCols));
              return (
                <>
                  <ul
                    className="grid gap-x-2 gap-y-0.5"
                    style={{
                      gridTemplateColumns: `repeat(${agentCols}, minmax(0, 1fr))`,
                      gridTemplateRows: `repeat(${rows}, auto)`,
                      gridAutoFlow: "column",
                    }}
                  >
                    {shown.map((s) => {
                      const project =
                        projects.find((p) => sessionBelongsTo(s.cwd, p.path, allPaths)) ?? null;
                      // A session outside any project (e.g. root-level worktree cleanup)
                      // belongs to the configured folder root it lives in; select that root
                      // in the sidebar (match cwd against known roots, never by stripping a
                      // path segment — that pointed at ~/code's parent).
                      const rootOf =
                        project?.root ??
                        projects.find((p) => s.cwd === p.root || s.cwd.startsWith(`${p.root}/`))?.root ??
                        s.cwd;
                      const goInto = () => {
                        if (project) selectProject(project);
                        else selectRoot(rootOf);
                        setFocusSessionId(s.id);
                        setFocusTab("sessions");
                        setMode("focus");
                      };
                      return (
                        <li
                          key={s.id}
                          className="break-inside-avoid flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-muted group py-0.5 min-w-0"
                        >
                          {/* Name grows to fill the row but can't be crushed below its
                              basis: when there isn't room the Go into / Stop buttons wrap
                              to the next line instead of overlapping the name. */}
                          <button
                            className="flex items-center gap-1.5 flex-1 basis-[150px] min-w-0 overflow-hidden text-left rounded-sm hover:text-text transition-colors cursor-pointer"
                            title={`Go into this session${project ? ` (${project.name})` : ""}${s.goal ? ` — ${s.goal}` : ""}`}
                            onClick={goInto}
                          >
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                s.status === "running" ? "bg-ok" : "bg-dim"
                              }`}
                            />
                            <AgentLogo agent={s.cli} size={14} className="shrink-0" />
                            <span className="mono text-[12.5px] shrink-0 text-text2 group-hover:text-accent">{s.cli}</span>
                            <span className="text-faint truncate min-w-0 flex-1 group-hover:text-text2">
                              {project?.name ?? s.cwd}
                            </span>
                          </button>
                          <span className="flex items-center gap-1 shrink-0 ml-auto">
                            <button
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-sm border border-border text-[12px] text-muted hover:text-accent hover:border-accent/40 hover:bg-panel2 transition-colors"
                              title="Go into this session"
                              onClick={goInto}
                            >
                              <ArrowRight size={12} />
                              Go into
                            </button>
                            {s.status === "running" && (
                              <button
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border border-border text-[12px] text-faint hover:text-danger hover:border-danger/40 hover:bg-panel2 transition-colors"
                                title="Stop this session"
                                onClick={() => {
                                  api.killSession(s.id).catch(() => {});
                                  qc.invalidateQueries({ queryKey: ["sessions"] });
                                }}
                              >
                                <Square size={11} />
                                Stop
                              </button>
                            )}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  {running.length > capacity && (
                    <button
                      className="mt-2.5 inline-flex items-center gap-1.5 text-[13px] text-accent hover:underline"
                      onClick={() => setAgentsExpanded((v) => !v)}
                    >
                      {agentsExpanded ? (
                        <>Show less</>
                      ) : (
                        <>
                          Load more <span className="text-faint">({running.length - capacity} more)</span>
                        </>
                      )}
                    </button>
                  )}
                </>
              );
            })()
          )}
        </BentoCard>

        {/* Board mini — only shown when the optional swrm integration is on */}
        {(cfgLoading || cfg?.integrations?.swrm) && (
          <BentoCard title="Board mini" loading={boardsLoading || boardsFetching}>
            {boardsLoading || cfgLoading ? (
              <div className="flex items-center gap-2 py-1">
                <Spinner size={11} />
                <div className="h-2.5 w-32 rounded bg-panel2 animate-pulse" />
              </div>
            ) : (boards ?? []).length === 0 ? (
              <p className="text-dim text-[14px]">No swrm boards registered.</p>
            ) : (
              <ul className="space-y-1">
                {(boards ?? []).slice(0, 5).map((b) => (
                  <li key={b.path} className="flex items-center gap-2 text-[14px] text-muted py-1">
                    <Zap size={14} className="text-accent" />
                    <span className="truncate">{b.name}</span>
                    <span className="text-faint ml-auto">{b.cards.length} cards</span>
                  </li>
                ))}
              </ul>
            )}
          </BentoCard>
        )}

        {/* Overview cards: stat tiles · Needs attention · Recent activity · Stacks */}
        <HomeOverview projects={projects} scanLoading={scanLoading} />

        {/* Quick actions — sits next to Stacks (same row on md+) */}
        <BentoCard title="Quick actions" className="min-w-0" loading={scanLoading}>
          {scanLoading ? (
            <div className="flex items-center gap-2 py-1">
              <Spinner size={12} />
              <div className="h-2.5 w-40 rounded bg-panel2 animate-pulse" />
            </div>
          ) : (
            <HomeQuickActions projects={projects} />
          )}
        </BentoCard>

        {/* Pull requests — open PRs across projects, with bot-PR fix buttons */}
        <HomePrs projects={projects} />

        {/* Worktrees — full width at the bottom, grouped per configured folder */}
        <HomeWorktrees projects={projects} />
      </div>
    </div>
  );
}
