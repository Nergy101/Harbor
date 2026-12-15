//! "▶ 2h 14m · waiting 5m": how long a session has run and, if it needs you, how long it has waited.
import type { AgentSession } from "@/lib/tauri";
import { formatDuration, runningFor, waitingFor } from "@/lib/sessionStats";
import type { DotState } from "@/shell/AgentStateDot";

export function SessionTimes({ session, state }: { session: AgentSession; state: DotState }) {
  const now = Date.now();
  const waited = waitingFor(session, state, now);
  return (
    <span className="flex items-center gap-1.5 text-[12px] text-faint tabular-nums">
      <span title="Time since this session started">{formatDuration(runningFor(session, now))} running</span>
      {waited !== null && (
        <span className="text-warn" title="How long this agent has been waiting for you">
          · waiting {formatDuration(waited)}
        </span>
      )}
    </span>
  );
}
