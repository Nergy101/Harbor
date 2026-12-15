//! A project as a small card: name + agent button + sync state on top, git host (logo + repo) and branch below.
import { GitBranch, Star } from "lucide-react";
import type { ProjectInfo } from "@/lib/tauri";
import { parseGitRemote } from "@/lib/gitHost";
import { projectHint } from "@/lib/projectHint";
import { AgentLogo } from "@/shell/AgentLogo";
import { GitHostLogo } from "@/shell/GitHostLogo";

function RemoteLine({ remoteUrl }: { remoteUrl: string | null }) {
  const remote = parseGitRemote(remoteUrl);
  if (!remote) {
    return (
      <span className="flex items-center gap-1.5 text-[12px] text-dim min-w-0">
        <GitHostLogo kind="generic" size={13} />
        No remote
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1.5 text-[12px] text-muted min-w-0" title={`${remote.hostLabel} · ${remote.repo}`}>
      <GitHostLogo kind={remote.kind} size={13} />
      <span className="truncate">{remote.repo}</span>
    </span>
  );
}

function SyncBadges({ p }: { p: ProjectInfo }) {
  return (
    <>
      {p.dirty && <span className="w-2 h-2 rounded-full bg-warn shrink-0" />}
      {p.ahead > 0 && <span className="mono text-[12px] text-ok shrink-0">↑{p.ahead}</span>}
      {p.behind > 0 && <span className="mono text-[12px] text-warn shrink-0">↓{p.behind}</span>}
    </>
  );
}

export function ProjectRow({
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
    <div className="flex items-stretch gap-1.5 group min-w-0">
      <button
        className="self-start mt-2 p-1.5 rounded-sm text-faint hover:text-warn hover:bg-panel2 transition-colors shrink-0"
        title={bookmarked ? "Remove bookmark — drops it from the Bookmarked card" : "Bookmark project — pins it to the Bookmarked card"}
        onClick={(e) => {
          e.stopPropagation();
          onToggleBookmark();
        }}
      >
        <Star size={14} className={bookmarked ? "fill-warn text-warn" : ""} />
      </button>
      <button
        className="group/name flex flex-col justify-center gap-1.5 flex-1 min-w-0 min-h-[64px] text-left px-3 py-2 rounded-md bg-panel2/30 border border-border/70 hover:bg-panel2 hover:border-border-strong hover:shadow-sm transition-colors"
        title={projectHint(p, agent, Boolean(onStartAgent))}
        onClick={onOpen}
      >
        <span className="flex items-center gap-2.5 min-w-0">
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
          {/* The name is its own click target (opens the project) — underline it on hover so it's
              clear the name and the agent button are separate. */}
          <span className="text-[14.5px] text-text2 truncate group-hover/name:underline underline-offset-2 decoration-accent/70">
            {p.name}
          </span>
          <span className="ml-auto flex items-center gap-1.5 shrink-0">
            <SyncBadges p={p} />
          </span>
        </span>
        <span className="flex items-center gap-2 min-w-0">
          <RemoteLine remoteUrl={p.remote} />
          <span className="mono text-[12px] text-faint truncate flex items-center gap-1 ml-auto shrink-0 max-w-[45%]">
            <GitBranch size={12} className="shrink-0" />
            <span className="truncate">{p.branch ?? "—"}</span>
          </span>
        </span>
      </button>
    </div>
  );
}
