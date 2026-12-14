//! Center tabs for Focus: Plan / Transcript / Terminal / Diff / Board.
import { useHarbor } from "@/store";

const TABS = [
  { id: "plan", label: "Plan" },
  { id: "transcript", label: "Transcript" },
  { id: "terminal", label: "Terminal" },
  { id: "diff", label: "Diff" },
  { id: "board", label: "Board" },
] as const;

export function Tabs() {
  const { focusTab, setFocusTab } = useHarbor();
  return (
    <div className="flex items-center gap-0 border-b border-border bg-panel/60 px-2 h-8 shrink-0 overflow-x-auto overflow-y-hidden">
      {TABS.map((t) => (
        <button
          key={t.id}
          className={`px-3 h-full shrink-0 text-[11.5px] border-b-2 transition-colors whitespace-nowrap ${
            focusTab === t.id
              ? "border-accent-strong text-text bg-panel2"
              : "border-transparent text-faint hover:text-muted"
          }`}
          onClick={() => setFocusTab(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
