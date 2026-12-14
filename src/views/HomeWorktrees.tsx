//! Home → Worktrees: all extra worktrees grouped by configured folder (root).
//! Each folder group has its own "Ask agent which to remove" button which
//! starts the agent in the folder root itself (e.g. ~/code).
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, GitBranch, Sparkles, TerminalSquare } from "lucide-react";
import { api, type ProjectInfo, type WorktreeOverview } from "@/lib/tauri";
import { useHarbor } from "@/store";
import { BentoCard, Spinner } from "@/shell/BentoCard";

const btn =
  "inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-border text-[12.5px] text-muted hover:text-accent hover:border-accent/40 transition-colors disabled:opacity-50";

export function HomeWorktrees({ projects }: { projects: ProjectInfo[] }) {
  const { selectProject, setFocusTab, setFocusSessionId, setMode, pushToast } = useHarbor();
  const qc = useQueryClient();
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const { data: cfg } = useQuery({ queryKey: ["config"], queryFn: api.getConfig });
  const { data: worktrees, isLoading: wtLoading } = useQuery({
    queryKey: ["allWorktrees"],
    queryFn: api.allWorktrees,
    refetchInterval: 15000,
  });

  // Group worktrees by the configured folder (root) of their project.
  const groups = useMemo(() => {
    const byRoot = new Map<string, { root: string; label: string; items: WorktreeOverview[] }>();
    for (const w of worktrees ?? []) {
      const project = projects.find((p) => p.path === w.project);
      const root = project?.root ?? w.project.replace(/\/[^/]+$/, "");
      let g = byRoot.get(root);
      if (!g) {
        const cfgKey = Object.keys(cfg?.roots ?? {}).find((k) => root.endsWith(k.replace(/^~\//, "")));
        const short = root.replace(/^\/Users\/[^/]+/, "~");
        g = { root, label: cfgKey ?? short, items: [] };
        byRoot.set(root, g);
      }
      g.items.push(w);
    }
    return [...byRoot.values()].sort((a, b) => a.label.localeCompare(b.label));
  }, [worktrees, projects, cfg]);

  const openSession = (cwd: string) => {
    api
      .spawnAgent("zsh", cwd, ["-l"])
      .then((id) => {
        qc.invalidateQueries({ queryKey: ["sessions"] });
        setFocusSessionId(id);
        setFocusTab("sessions");
        setMode("focus");
      })
      .catch((e) => pushToast(`Could not open session: ${String(e)}`, "error"));
  };

  /** Ask the folder's agent which worktrees under this root are outdated. */
  const askRemove = async (g: { root: string; label: string; items: WorktreeOverview[] }) => {
    if (busyKey) return;
    setBusyKey(g.root);
    try {
      const context = g.items
        .map(
          (w) =>
            `- ${w.project_name} (${w.project}): branch ${w.branch || "(detached)"}, path ${w.path}, ${
              w.dirty ? "DIRTY (uncommitted changes)" : "clean"
            }`,
        )
        .join("\n");
      const res = await api.agentTask(g.root, "worktrees", undefined, context);
      qc.invalidateQueries({ queryKey: ["sessions"] });
      qc.invalidateQueries({ queryKey: ["allHistory"] });
      // Select any project in this folder (so Focus has a project context);
      // the agent session itself lives in the folder root and is shown as a
      // pinned tab in Sessions.
      const owner = projects.find((p) => p.root === g.root) ?? null;
      if (owner) selectProject(owner);
      setFocusSessionId(res.session_id);
      setFocusTab("sessions");
      setMode("focus");
      pushToast(`${res.agent} is reviewing worktrees in ${g.label}…`, "info");
    } catch (e) {
      pushToast(`Could not start agent: ${String(e)}`, "error");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <BentoCard
      title="Worktrees"
      className="md:col-span-2 min-w-0"
      loading={wtLoading}
      action={
        worktrees && worktrees.length > 0 ? (
          <span className="text-[12.5px] text-dim">
            {worktrees.length} worktree{worktrees.length === 1 ? "" : "s"} · {groups.length} folder
            {groups.length === 1 ? "" : "s"} · older than 2 weeks
          </span>
        ) : undefined
      }
    >
      {wtLoading ? (
        <div className="flex items-center gap-2 py-1">
          <Spinner size={12} />
          <div className="h-2.5 w-40 rounded bg-panel2 animate-pulse" />
        </div>
      ) : !worktrees || worktrees.length === 0 ? (
        <p className="text-dim text-[14px] py-1">
          No extra worktrees older than 2 weeks (recent ones are hidden). Create one from a project's
          context panel (right side, Worktrees).
        </p>
      ) : (
        <div className="grid grid-cols-1 min-[1300px]:grid-cols-2 gap-2">
          {groups.map((g) => (
            <div key={g.root} className="rounded-sm border border-border/70 bg-panel2/40 min-w-0">
              <div className="flex items-center gap-2 px-3 py-2 flex-wrap">
                <span className="mono text-[13.5px] text-text2 truncate" title={g.root}>
                  {g.label}
                </span>
                <span className="text-[12px] text-faint">
                  {g.items.length} worktree{g.items.length === 1 ? "" : "s"}
                </span>
                <button
                  className="ml-auto inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-accent/40 bg-accent-soft text-[12.5px] text-accent hover:border-accent transition-colors disabled:opacity-50"
                  title={`Open an agent session in ${g.label}: reviews the worktrees here, proposes which are outdated to remove and which to keep — and waits for your go-ahead`}
                  disabled={!!busyKey}
                  onClick={() => askRemove(g)}
                >
                  <Sparkles size={13} />
                  {busyKey === g.root ? "Asking…" : "Ask agent which to remove"}
                </button>
              </div>
              <ul className="px-3 pb-2.5 pt-0.5 space-y-0.5">
                {g.items.map((w) => (
                  <li key={w.path} className="flex items-center gap-2 py-1 min-w-0">
                    <GitBranch size={14} className="text-faint shrink-0" />
                    <span className="mono text-[13px] text-text2 shrink-0">
                      {w.branch || w.path}
                    </span>
                    <span className="text-[13px] text-faint truncate min-w-0">{w.project_name}</span>
                    {w.dirty && (
                      <span
                        className="w-2 h-2 rounded-full bg-warn shrink-0"
                        title="uncommitted changes"
                      />
                    )}
                    <span className="ml-auto flex items-center gap-1 shrink-0">
                      <button
                        className={btn}
                        title="Start a shell session in this worktree"
                        onClick={() => openSession(w.path)}
                      >
                        <TerminalSquare size={12} /> Shell
                      </button>
                      <button
                        className={btn}
                        title="Show in project (Diff)"
                        onClick={() => {
                          const owner = projects.find((p) => p.path === w.project);
                          if (owner) selectProject(owner);
                          setFocusTab("diff");
                        }}
                      >
                        <ExternalLink size={12} />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      {worktrees && worktrees.length > 0 && (
        <p className="text-[12px] text-dim mt-3">
          <span className="text-muted">Ask agent which to remove</span> starts the agent in that
          folder (e.g. <span className="mono">~/code</span>) with a prompt to review its worktrees
          and propose which are outdated to remove and which to keep — it won't remove anything
          without your go-ahead. Only worktrees with no activity in the last 2 weeks are listed, so
          recent work is kept.
        </p>
      )}
    </BentoCard>
  );
}
