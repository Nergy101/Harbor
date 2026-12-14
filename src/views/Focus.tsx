//! Focus — 3-pane workbench: Navigator | Tabs+content | ContextPanel.
import { Navigator } from "@/shell/Navigator";
import { Tabs } from "@/shell/Tabs";
import { ContextPanel } from "@/shell/ContextPanel";
import { Plan } from "@/views/Plan";
import { Sessions } from "@/views/Sessions";
import { Diff } from "@/views/Diff";
import { Board } from "@/views/Board";
import { useHarbor } from "@/store";

function CenterPane() {
  const { focusTab } = useHarbor();

  return (
    <div className="h-full flex flex-col bg-bg min-w-0">
      <Tabs />
      {focusTab === "sessions" ? (
        <div className="flex-1 min-h-0 overflow-hidden">
          <Sessions />
        </div>
      ) : focusTab === "diff" ? (
        <div className="flex-1 min-h-0 overflow-hidden">
          <Diff />
        </div>
      ) : focusTab === "board" ? (
        <div className="flex-1 min-h-0 overflow-hidden">
          <Board />
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3 text-[14px]">
          <Plan />
        </div>
      )}
    </div>
  );
}

export function Focus() {
  const { navCollapsed } = useHarbor();
  // Collapsed: slim left rail just for the "Current" card; expanded: full tree.
  const gridCls = navCollapsed
    ? "min-[560px]:grid-cols-[clamp(150px,11vw,185px)_minmax(0,1fr)] min-[900px]:grid-cols-[clamp(150px,11vw,185px)_minmax(0,1fr)_clamp(170px,18vw,300px)]"
    : "min-[560px]:grid-cols-[clamp(140px,18vw,230px)_minmax(0,1fr)] min-[900px]:grid-cols-[clamp(140px,15vw,230px)_minmax(0,1fr)_clamp(170px,18vw,300px)]";
  return (
    <div className={`h-full grid min-w-0 min-h-0 grid-cols-1 ${gridCls}`}>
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
