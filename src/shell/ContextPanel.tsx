//! Right context panel — ticket / card / PR + actions.
import { useHarbor } from "@/store";
import { ExternalLink } from "lucide-react";

export function ContextPanel() {
  const { selectedProject } = useHarbor();
  if (!selectedProject) {
    return (
      <div className="h-full flex items-center justify-center text-dim text-[11px] p-4 text-center">
        Select a project to see its context.
      </div>
    );
  }
  const p = selectedProject;
  return (
    <div className="h-full overflow-y-auto p-3 text-[12px]">
      <div className="card p-3 mb-2">
        <div className="font-semibold text-text mb-1">{p.name}</div>
        <div className="mono text-[11px] text-faint truncate">{p.path}</div>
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
      {p.last_commit && (
        <div className="card p-3 mb-2">
          <div className="text-[10px] uppercase tracking-wide text-faint mb-1.5">Last commit</div>
          <div className="mono text-[11px] text-muted">{p.last_commit}</div>
        </div>
      )}
      {p.remote && (
        <a
          href={p.remote.startsWith("git@") ? p.remote.replace("git@", "https://").replace(':', "/").replace(".git", "") : p.remote.replace(".git", "")}
          className="flex items-center gap-1 text-[11px] text-accent hover:underline"
        >
          <ExternalLink size={11} /> remote
        </a>
      )}
    </div>
  );
}
