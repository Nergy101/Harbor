//! One running session in the Home Sessions card: state dot + project, state label, Go into / Stop.
import { ArrowRight, Square } from "@/shell/icons";
import { AgentLogo } from "@/shell/AgentLogo";
import { AgentStateDot, AgentStateLabel, type DotState } from "@/shell/AgentStateDot";
import { SessionTimes } from "@/shell/SessionTimes";
import { formatDuration, summarizeWaiting, waitingFor } from "@/lib/sessionStats";
import { sessionDotState } from "@/lib/agents";
import type { AgentSession } from "@/lib/tauri";

const ROW_BASE =
  "flex flex-wrap items-center gap-x-2 gap-y-1.5 min-h-[52px] px-2.5 py-2 rounded-sm border min-w-0 transition-colors group";
const ROW_BY_STATE = (state: DotState) =>
  state === "needs-attention"
    ? "border-warn/60 bg-warn/10 hover:bg-warn/15"
    : "border-border/70 bg-panel2/30 hover:bg-panel2 hover:border-border-strong";

export function HomeSessionRow({
  session,
  state,
  projectName,
  onGoInto,
  onStop,
}: {
  session: AgentSession;
  state: DotState;
  projectName: string | null;
  onGoInto: () => void;
  onStop: () => void;
}) {
  const goal = session.goal ? ` — ${session.goal}` : "";
  return (
    <li className={`${ROW_BASE} ${ROW_BY_STATE(state)}`}>
      {/* Name grows to fill the row but can't be crushed below its basis: when
          there isn't room the Go into / Stop buttons wrap to the next line. */}
      <button
        className="flex items-center gap-2 flex-1 basis-[150px] min-w-0 text-left cursor-pointer"
        title={`Go into this session${projectName ? ` (${projectName})` : ""}${goal}`}
        onClick={onGoInto}
      >
        <AgentStateDot state={state} className="w-2.5 h-2.5" />
        <AgentLogo agent={session.cli} size={16} className="shrink-0" />
        <span className="flex flex-col min-w-0 leading-tight">
          <span className="text-[14px] text-text2 truncate group-hover:text-accent">
            {projectName ?? session.cwd}
          </span>
          <span className="flex items-center gap-1.5 text-[12px]">
            <span className="mono text-faint">{session.cli}</span>
            <AgentStateLabel state={state} />
          </span>
          <SessionTimes session={session} state={state} />
        </span>
      </button>
      <span className="flex items-center gap-1 shrink-0 ml-auto">
        <button
          className="inline-flex items-center gap-0.5 px-2 py-1 rounded-sm border border-border text-[12px] text-muted hover:text-accent hover:border-accent/40 hover:bg-panel2 transition-colors"
          title="Go into this session"
          onClick={onGoInto}
        >
          <ArrowRight size={12} />
          Go into
        </button>
        <button
          className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-border text-[12px] text-faint hover:text-danger hover:border-danger/40 hover:bg-panel2 transition-colors"
          title="Stop this session"
          onClick={onStop}
        >
          <Square size={11} />
          Stop
        </button>
      </span>
    </li>
  );
}

/** Card-header summary: agents per state (only non-zero ones) plus the total session count. */
export function SessionCounts({
  sessions,
  attention,
}: {
  sessions: AgentSession[];
  attention: Record<number, true>;
}) {
  const now = Date.now();
  const running = sessions.filter((s) => s.status === "running");
  const perState = new Map<DotState, number>();
  const waits: (number | null)[] = [];
  for (const s of running) {
    const state = sessionDotState(s, now, Boolean(attention[s.id]));
    perState.set(state, (perState.get(state) ?? 0) + 1);
    waits.push(waitingFor(s, state, now));
  }
  const waiting = summarizeWaiting(waits);
  const agentStates: DotState[] = ["needs-attention", "working", "idle"];
  return (
    <span className="flex items-center gap-3 text-[12.5px] text-dim">
      {agentStates.map((state) =>
        perState.get(state) ? (
          <span key={state} className="inline-flex items-center gap-1.5">
            <AgentStateDot state={state} className="w-2 h-2" />
            {perState.get(state)} <AgentStateLabel state={state} />
          </span>
        ) : null,
      )}
      {waiting.count > 0 && (
        <span className="text-warn" title="Longest an agent has been waiting for you">
          longest wait {formatDuration(waiting.longestMs)}
        </span>
      )}
      <span>
        {running.length} session{running.length === 1 ? "" : "s"}
      </span>
    </span>
  );
}
