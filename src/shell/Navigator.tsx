//! Navigator — left pane of Focus: roots → projects → worktrees.
import { useState } from "react";
import { ChevronRight, Folder, GitBranch } from "lucide-react";
import { useHarbor } from "@/store";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/tauri";
import { AddRootButton } from "@/shell/AddRootButton";
import { AgentLogo } from "@/shell/AgentLogo";
import { agentForProject, agentForRoot } from "@/lib/agents";

export function Navigator() {
  const { projects, selectedProject, selectedRoot, selectProject, selectRoot } = useHarbor();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const { data: worktrees } = useQuery({
    queryKey: ["worktrees", selectedProject?.path],
    queryFn: () => (selectedProject ? api.listWorktrees(selectedProject.path) : Promise.resolve([])),
    enabled: !!selectedProject,
  });
  const { data: cfg } = useQuery({ queryKey: ["config"], queryFn: api.getConfig });

  const byRoot = projects.reduce<Record<string, typeof projects>>((acc, p) => {
    (acc[p.root] ||= []).push(p);
    return acc;
  }, {});

  return (
    <div className="h-full overflow-y-auto p-2 text-[14px]">
      {Object.entries(byRoot).map(([root, projs]) => (
        <div key={root} className="mb-1">
          <div
            className={`flex items-center gap-0.5 w-full rounded-sm transition-colors ${
              selectedRoot === root ? "bg-panel2 text-text" : "text-faint hover:bg-panel"
            }`}
          >
            <button
              className="shrink-0 px-1 py-2 text-faint hover:text-text transition-colors"
              title={expanded[root] ?? true ? "Collapse folder" : "Expand folder"}
              onClick={() => setExpanded((e) => ({ ...e, [root]: !(e[root] ?? true) }))}
            >
              <ChevronRight
                size={14}
                className={`transition-transform ${expanded[root] ?? true ? "rotate-90" : ""}`}
              />
            </button>
            <button
              className="flex items-center gap-1.5 flex-1 min-w-0 text-left px-1 py-1.5 hover:text-text transition-colors"
              title={`${root} — open the folder itself (sessions in the folder root, e.g. agent cleanups)`}
              onClick={() => selectRoot(root)}
            >
              <AgentLogo agent={agentForRoot(cfg, root)} size={15} />
              <span className="mono text-[13.5px] truncate">
                {root.replace(/^\/Users\/[^/]+/, "~")}
              </span>
            </button>
          </div>
          {(expanded[root] ?? true) &&
            projs.map((p) => (
              <div key={p.path}>
                <button
                  className={`flex items-center gap-2 w-full text-left px-3 py-1.5 rounded-sm ml-1 hover:bg-panel transition-colors ${
                    selectedProject?.path === p.path ? "bg-panel2 text-text" : "text-muted"
                  }`}
                  onClick={() => selectProject(p)}
                >
                  <AgentLogo agent={agentForProject(cfg, p)} size={15} className="shrink-0" />
                  <span className="truncate text-[14px]">{p.name}</span>
                  {p.dirty && <span className="w-2 h-2 rounded-full bg-warn shrink-0" />}
                </button>
                {selectedProject?.path === p.path &&
                  (worktrees ?? []).map((w) => (
                    <div
                      key={w.path}
                      className="flex items-center gap-1.5 ml-6 px-3 py-1 text-faint"
                    >
                      <GitBranch size={12} />
                      <span className="mono text-[13px] truncate">{w.branch}</span>
                    </div>
                  ))}
              </div>
            ))}
        </div>
      ))}
      {projects.length === 0 && (
        <div className="px-2 py-4 flex flex-col items-start gap-2">
          <p className="text-dim text-[13px]">No projects found.</p>
          <AddRootButton />
        </div>
      )}
    </div>
  );
}
