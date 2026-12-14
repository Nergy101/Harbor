//! Focus — 3-pane workbench: Navigator | Tabs+content | ContextPanel.
import { Navigator } from "@/shell/Navigator";
import { Tabs } from "@/shell/Tabs";
import { ContextPanel } from "@/shell/ContextPanel";
import { Plan } from "@/views/Plan";
import { Sessions } from "@/views/Sessions";
import { useHarbor } from "@/store";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/tauri";

function CenterPane() {
  const { focusTab, selectedProject } = useHarbor();
  const { data: log } = useQuery({
    queryKey: ["log", selectedProject?.path],
    queryFn: () => (selectedProject ? api.projectLog(selectedProject.path, 30) : Promise.resolve([])),
    enabled: !!selectedProject,
  });

  return (
    <div className="h-full flex flex-col bg-bg min-w-0">
      <Tabs />
      {focusTab === "sessions" ? (
        <div className="flex-1 min-h-0 overflow-hidden">
          <Sessions />
        </div>
      ) : (
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3 text-[12px]">
        {focusTab === "plan" && <Plan />}
        {focusTab === "diff" && (
          <div className="text-dim">
            {log && log.length > 0 ? (
              <ul className="space-y-1 font-mono text-[11px]">
                {log.map((c) => (
                  <li key={c.hash} className="text-muted">
                    <span className="text-accent">{c.short}</span> {c.subject}
                  </li>
                ))}
              </ul>
            ) : (
              "No commits."
            )}
          </div>
        )}
        {focusTab === "board" && <div className="text-dim">swrm board view (M3).</div>}
      </div>
      )}
    </div>
  );
}

export function Focus() {
  return (
    <div className="h-full grid min-w-0 min-h-0 grid-cols-1 min-[560px]:grid-cols-[clamp(140px,18vw,230px)_minmax(0,1fr)] min-[900px]:grid-cols-[clamp(140px,15vw,230px)_minmax(0,1fr)_clamp(170px,18vw,300px)]">
      <div className="border-r border-border bg-panel/40 h-full overflow-hidden min-w-0 hidden min-[560px]:block">
        <Navigator />
      </div>
      <div className="min-w-0 min-h-0 overflow-hidden">
        <CenterPane />
      </div>
      <div className="border-l border-border bg-panel/40 h-full overflow-hidden min-w-0 hidden min-[900px]:block">
        <ContextPanel />
      </div>
    </div>
  );
}
