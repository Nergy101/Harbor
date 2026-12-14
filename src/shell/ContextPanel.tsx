//! Right context panel — branch / worktrees / actions.
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { open } from "@tauri-apps/plugin-dialog";
import { useHarbor } from "@/store";
import { api } from "@/lib/tauri";
import { ExternalLink, FolderOpen, GitBranch, Plus, TerminalSquare, Trash2 } from "lucide-react";

export function ContextPanel() {
  const { selectedProject, setMode, setFocusTab, setFocusSessionId, savedSessions, setSavedSessions, pushToast } =
    useHarbor();
  const qc = useQueryClient();
  const [newBranch, setNewBranch] = useState("");
  const [busy, setBusy] = useState(false);

  const cwd = selectedProject?.path ?? null;
  const { data: worktrees } = useQuery({
    queryKey: ["worktrees", cwd],
    queryFn: () => api.listWorktrees(cwd!),
    enabled: !!cwd,
    refetchInterval: 5000,
  });

  if (!selectedProject) {
    return (
      <div className="h-full flex items-center justify-center text-dim text-[11px] p-4 text-center">
        Select a project to see its context.
      </div>
    );
  }
  const p = selectedProject;

  /** Spawn a shell in `dir` and jump into it (Sessions tab of this project). */
  const newSessionIn = async (dir: string) => {
    try {
      const id = await api.spawnAgent("zsh", dir, ["-l"]);
      const saved = {
        id,
        cli: "zsh",
        cwd: dir,
        goal: dir === p.path ? null : `worktree ${dir.split("/").pop()}`,
        started_at: Math.floor(Date.now() / 1000),
      };
      const next = [...savedSessions.filter((s) => s.id !== id), saved];
      setSavedSessions(next);
      api.setSavedSessions(next).catch(() => {});
      qc.invalidateQueries({ queryKey: ["sessions"] });
      setFocusSessionId(id);
      setFocusTab("sessions");
    } catch (e) {
      pushToast(`Could not open session in ${dir}: ${String(e)}`, "error");
    }
  };

  const createWorktree = async () => {
    const branch = newBranch.trim();
    if (!branch || busy) return;
    setBusy(true);
    try {
      const out = await api.createWorktree(p.path, branch);
      qc.invalidateQueries({ queryKey: ["worktrees", cwd] });
      qc.invalidateQueries({ queryKey: ["scan"] });
      setNewBranch("");
      pushToast(`Created worktree ${out}`, "ok");
    } catch (e) {
      pushToast(`Could not create worktree: ${String(e)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const removeWorktree = async (branch: string, path: string) => {
    try {
      await api.removeWorktree(p.path, branch);
      qc.invalidateQueries({ queryKey: ["worktrees", cwd] });
      pushToast(`Removed worktree ${path}`, "ok");
    } catch (e) {
      pushToast(`Could not remove worktree: ${String(e)}`, "error");
    }
  };

  const revealInFinder = async (path: string) => {
    try {
      await open({
        directory: true,
        multiple: false,
        defaultPath: path,
      });
    } catch {
      /* dialog cancelled/unsupported; fall back to shell open */
    }
  };

  const extraWorktrees = (worktrees ?? []).filter(
    (w) => w.path !== p.path && !w.path.endsWith("/" + p.name),
  );

  return (
    <div className="h-full overflow-y-auto p-3 text-[12px]">
      <div className="card p-3 mb-2">
        <div className="font-semibold text-text mb-1">{p.name}</div>
        <div className="mono text-[11px] text-faint truncate">{p.path}</div>
        <div className="flex items-center gap-2 mt-2">
          <button
            className="btn-ghost !py-0.5 !px-2 text-[10.5px] inline-flex items-center gap-1"
            onClick={() => api.openInEditor(p.path).catch((e) => pushToast(`Editor: ${e}`, "error"))}
          >
            <FolderOpen size={11} /> Editor
          </button>
          <button
            className="btn-ghost !py-0.5 !px-2 text-[10.5px] inline-flex items-center gap-1"
            onClick={() => newSessionIn(p.path)}
          >
            <TerminalSquare size={11} /> Shell
          </button>
          <button
            className="btn-ghost !py-0.5 !px-2 text-[10.5px] inline-flex items-center gap-1"
            title="Reveal in Finder"
            onClick={() => revealInFinder(p.path)}
          >
            <ExternalLink size={11} /> Finder
          </button>
        </div>
      </div>

      <div className="card p-3 mb-2">
        <div className="text-[10px] uppercase tracking-wide text-faint mb-1.5">Branch</div>
        <div className="mono text-[11.5px] text-accent">{p.branch ?? "—"}</div>
        <div className="flex gap-2 mt-2 text-[11px]">
          <span className={p.dirty ? "text-warn" : "text-faint"}>
            {p.dirty ? "dirty" : "clean"}
          </span>
          {p.ahead > 0 && <span className="text-ok">↑{p.ahead}</span>}
          {p.behind > 0 && <span className="text-danger">↓{p.behind}</span>}
        </div>
      </div>

      <div className="card p-3 mb-2">
        <div className="flex items-center gap-1.5 mb-1.5">
          <GitBranch size={11} className="text-faint" />
          <span className="text-[10px] uppercase tracking-wide text-faint">Worktrees</span>
          <span className="text-[10px] text-dim ml-auto">{extraWorktrees.length}</span>
        </div>
        {extraWorktrees.length === 0 ? (
          <div className="text-[10.5px] text-dim">No extra worktrees.</div>
        ) : (
          <ul className="space-y-1">
            {extraWorktrees.map((w) => (
              <li key={w.path} className="flex items-center gap-1.5 text-[10.5px]">
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${w.dirty ? "bg-warn" : "bg-dim"}`}
                />
                <span className="mono text-muted truncate" title={w.path}>
                  {w.branch || w.path}
                </span>
                <button
                  className="ml-auto text-faint hover:text-accent p-0.5"
                  title="Start a shell session in this worktree"
                  onClick={() => newSessionIn(w.path)}
                >
                  <TerminalSquare size={11} />
                </button>
                <button
                  className="text-faint hover:text-danger p-0.5"
                  title="Remove worktree"
                  onClick={() => removeWorktree(w.branch, w.path)}
                >
                  <Trash2 size={11} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center gap-1 mt-2">
          <input
            value={newBranch}
            onChange={(e) => setNewBranch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") createWorktree();
            }}
            placeholder="new branch name…"
            className="flex-1 min-w-0 bg-[#050507] border border-border rounded-sm px-1.5 py-0.5 text-[10.5px] mono text-text outline-none focus:border-accent/50"
          />
          <button
            className="btn-ghost !py-0.5 !px-1.5 text-[10.5px] inline-flex items-center gap-1 disabled:opacity-50"
            disabled={!newBranch.trim() || busy}
            onClick={createWorktree}
            title="Create a worktree for this branch"
          >
            <Plus size={11} />
          </button>
        </div>
      </div>

      {p.last_commit && (
        <div className="card p-3 mb-2">
          <div className="text-[10px] uppercase tracking-wide text-faint mb-1.5">Last commit</div>
          <div className="mono text-[11px] text-muted">{p.last_commit}</div>
        </div>
      )}
      {p.remote && (
        <a
          href={
            p.remote.startsWith("git@")
              ? p.remote.replace("git@", "https://").replace(":", "/").replace(".git", "")
              : p.remote.replace(".git", "")
          }
          className="flex items-center gap-1 text-[11px] text-accent hover:underline"
        >
          <ExternalLink size={11} /> remote
        </a>
      )}
    </div>
  );
}
