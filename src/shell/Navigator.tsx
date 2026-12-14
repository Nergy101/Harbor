//! Navigator — left pane of Focus: roots → projects → worktrees.
import { useState } from "react";
import { ChevronRight, FolderGit2, GitBranch } from "lucide-react";
import { useHarbor } from "@/store";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/tauri";
import { AddRootButton } from "@/shell/AddRootButton";

export function Navigator() {
  const { projects, selectedProject, selectProject } = useHarbor();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const { data: worktrees } = useQuery({
    queryKey: ["worktrees", selectedProject?.path],
    queryFn: () => (selectedProject ? api.listWorktrees(selectedProject.path) : Promise.resolve([])),
    enabled: !!selectedProject,
  });

  const byRoot = projects.reduce<Record<string, typeof projects>>((acc, p) => {
    (acc[p.root] ||= []).push(p);
    return acc;
  }, {});

  return (
    <div className="h-full overflow-y-auto p-2 text-[12px]">
      {Object.entries(byRoot).map(([root, projs]) => (
        <div key={root} className="mb-1">
          <button
            className="flex items-center gap-1 w-full text-left px-1.5 py-1 rounded-sm text-faint hover:text-text hover:bg-panel transition-colors"
            onClick={() => setExpanded((e) => ({ ...e, [root]: !e[root] }))}
          >
            <ChevronRight
              size={12}
              className={`transition-transform ${expanded[root] ? "rotate-90" : ""}`}
            />
            <span className="mono text-[11px] truncate">{root}</span>
          </button>
          {(expanded[root] ?? true) &&
            projs.map((p) => (
              <div key={p.path}>
                <button
                  className={`flex items-center gap-1.5 w-full text-left px-3 py-1 rounded-sm ml-1 hover:bg-panel transition-colors ${
                    selectedProject?.path === p.path ? "bg-panel2 text-text" : "text-muted"
                  }`}
                  onClick={() => selectProject(p)}
                >
                  <FolderGit2 size={12} className="text-faint shrink-0" />
                  <span className="truncate">{p.name}</span>
                  {p.dirty && <span className="w-1.5 h-1.5 rounded-full bg-warn shrink-0" />}
                </button>
                {selectedProject?.path === p.path &&
                  (worktrees ?? []).map((w) => (
                    <div
                      key={w.path}
                      className="flex items-center gap-1.5 ml-6 px-3 py-0.5 text-faint"
                    >
                      <GitBranch size={11} />
                      <span className="mono text-[11px] truncate">{w.branch}</span>
                    </div>
                  ))}
              </div>
            ))}
        </div>
      ))}
      {projects.length === 0 && (
        <div className="px-2 py-4 flex flex-col items-start gap-2">
          <p className="text-dim text-[11px]">No projects found.</p>
          <AddRootButton />
        </div>
      )}
    </div>
  );
}
