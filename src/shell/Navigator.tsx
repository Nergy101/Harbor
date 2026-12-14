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
  const { projects, selectedProject, selectProject } = useHarbor();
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
          <button
            className="flex items-center gap-1.5 w-full text-left px-2 py-1.5 rounded-sm text-faint hover:text-text hover:bg-panel transition-colors"
            onClick={() => setExpanded((e) => ({ ...e, [root]: !e[root] }))}
          >
            <ChevronRight
              size={14}
              className={`transition-transform ${expanded[root] ? "rotate-90" : ""}`}
            />
            <AgentLogo agent={agentForRoot(cfg, root)} size={15} />
            <span className="mono text-[13.5px] truncate">{root}</span>
          </button>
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
