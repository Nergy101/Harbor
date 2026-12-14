//! Board tab — swrm kanban boards (columns = status, cards grouped).
//! Reads boards via `list_boards` (registry `~/.swarmboard/boards.json`, with a
//! zero-config fallback to `~/.kanban/kanban.db`).
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw, User } from "lucide-react";
import { api, type BoardCard } from "@/lib/tauri";
import { useHarbor } from "@/store";
import { Spinner } from "@/shell/BentoCard";

const COLUMN_ORDER = ["backlog", "todo", "in_progress", "in-progress", "doing", "review", "blocked", "done", "archived"];

function columnRank(col: string): number {
  const i = COLUMN_ORDER.indexOf(col.toLowerCase());
  return i === -1 ? COLUMN_ORDER.length : i;
}

function prettyColumn(col: string): string {
  return col.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function Board() {
  const { setSettingsOpen } = useHarbor();
  const { data: config } = useQuery({ queryKey: ["config"], queryFn: api.getConfig });
  const { data: boards, isLoading, isFetching, refetch, error } = useQuery({
    queryKey: ["boards"],
    queryFn: api.listBoards,
    refetchInterval: 5000,
  });
  const [boardIndex, setBoardIndex] = useState(0);

  const board = boards?.[boardIndex] ?? boards?.[0] ?? null;

  const columns = useMemo(() => {
    const map = new Map<string, BoardCard[]>();
    if (!board) return map;
    for (const c of board.cards) {
      const col = c.column || "backlog";
      const list = map.get(col) ?? [];
      list.push(c);
      map.set(col, list);
    }
    return map;
  }, [board]);

  const cols = useMemo(
    () => [...columns.keys()].sort((a, b) => columnRank(a) - columnRank(b) || a.localeCompare(b)),
    [columns],
  );

  if (error) {
    return <div className="text-danger text-[12px] p-3">{String(error)}</div>;
  }

  if (isLoading) {
    return (
      <div className="h-[60vh] flex items-center justify-center gap-2 text-dim text-[12px]">
        <Spinner size={13} /> Loading boards…
      </div>
    );
  }

  if (!boards || boards.length === 0) {
    const swrmEnabled = !!config?.integrations?.swrm;
    return (
      <div className="h-[60vh] flex flex-col items-center justify-center gap-1.5 text-dim text-[12px] text-center p-4">
        <span>{swrmEnabled ? "No swrm boards found." : "swrm integration is off."}</span>
        <span className="text-faint text-[11px] max-w-[420px]">
          {swrmEnabled
            ? "Register a board in ~/.swarmboard/boards.json, or create a board in ~/.kanban/kanban.db."
            : "swrm (swarmboard) kanban is an optional integration, disabled by default. Enable it in Settings to see boards and cards here."}
        </span>
        {!swrmEnabled && (
          <button className="btn-ghost !py-1 !px-2.5 text-[11px]" onClick={() => setSettingsOpen(true)}>
            Open Settings
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col min-h-0">
      <div className="flex items-center gap-2 px-2.5 py-1.5 border-b border-border text-[11px] shrink-0">
        <select
          className="bg-panel2 border border-border rounded-sm text-[10.5px] text-muted px-1.5 py-0.5 outline-none hover:border-border-strong"
          value={boardIndex}
          onChange={(e) => setBoardIndex(Number(e.target.value))}
        >
          {boards.map((b, i) => (
            <option key={b.path} value={i}>
              {b.name}
            </option>
          ))}
        </select>
        <span className="text-faint">{board?.cards.length ?? 0} cards</span>
        <button
          className="ml-auto inline-flex items-center gap-1 text-faint hover:text-text"
          onClick={() => refetch()}
        >
          {isFetching ? <Spinner size={11} /> : <RefreshCw size={11} />}
          <span className="text-[10.5px]">refresh</span>
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-auto p-2.5">
        <div className="flex gap-2.5 items-start min-w-max">
          {cols.map((col) => {
            const cards = columns.get(col) ?? [];
            return (
              <div key={col} className="w-[260px] shrink-0 rounded-sm border border-border/70 bg-panel2/30">
                <div className="flex items-center gap-1.5 px-2 py-1.5 border-b border-border/70">
                  <span className="text-[10.5px] uppercase tracking-[0.07em] text-faint font-semibold">
                    {prettyColumn(col)}
                  </span>
                  <span className="text-[10px] text-dim ml-auto">{cards.length}</span>
                </div>
                <div className="p-1.5 space-y-1.5">
                  {cards.length === 0 && (
                    <div className="text-[10.5px] text-dim px-1 py-2">No cards</div>
                  )}
                  {cards.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-sm border border-border bg-panel px-2 py-1.5 text-[11.5px] text-text2"
                    >
                      <div className="leading-snug">{c.title}</div>
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        {c.actor && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-faint">
                            <User size={9} /> {c.actor}
                          </span>
                        )}
                        {c.labels.map((l) => (
                          <span key={l} className="chip !py-0 !px-1.5 text-[9.5px]">
                            {l}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
