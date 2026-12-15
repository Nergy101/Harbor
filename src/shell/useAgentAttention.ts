//! Global watcher: flags a running agent as "needs attention" when it goes quiet while nobody is
//! looking at it, and raises an in-app notification (plus a system one). Runs for the whole app so
//! it works from Home as well as from the Sessions view.
import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, type AgentSession } from "@/lib/tauri";
import { isRunningAgent, QUIET_BEFORE_ATTENTION_MS } from "@/lib/agents";
import { useHarbor } from "@/store";
import { notify } from "@/shell/XTermView";

const POLL_MS = 1500;

function isBeingWatched(sessionId: number): boolean {
  const st = useHarbor.getState();
  return (
    document.hasFocus() &&
    st.mode === "focus" &&
    st.focusTab === "sessions" &&
    st.watchedSessionId === sessionId
  );
}

function projectLabel(session: AgentSession): string {
  return session.cwd.split("/").filter(Boolean).pop() ?? session.cwd;
}

export function useAgentAttention() {
  const { data: sessions } = useQuery({
    queryKey: ["sessions"],
    queryFn: api.listSessions,
    refetchInterval: POLL_MS,
  });
  const latestSessions = useRef<AgentSession[] | undefined>(undefined);
  latestSessions.current = sessions;
  /** Per session: the `last_output_at` we already flagged or that you already saw — never re-flag the same silence. */
  const handledOutputAt = useRef(new Map<number, number>());

  // A timer, not an effect on `sessions`: crossing the quiet threshold changes no data.
  useEffect(() => {
    const check = () => {
      const loaded = latestSessions.current;
      if (!loaded) return; // don't mistake "not loaded yet" for "all sessions closed"
      const running = loaded.filter((s) => s.status === "running");
      useHarbor.getState().discardNotificationsOfEndedSessions(new Set(running.map((s) => s.id)));
      const { setSessionAttention, pushNotification, attentionSessionIds } = useHarbor.getState();
      const now = Date.now();
      for (const session of running.filter(isRunningAgent)) {
        const flagged = Boolean(attentionSessionIds[session.id]);
        const quiet = now - session.last_output_at > QUIET_BEFORE_ATTENTION_MS;
        const alreadyHandled = (handledOutputAt.current.get(session.id) ?? 0) >= session.last_output_at;

        if (isBeingWatched(session.id)) {
          handledOutputAt.current.set(session.id, session.last_output_at);
          if (flagged) setSessionAttention(session.id, false);
        } else if (!quiet) {
          if (flagged) setSessionAttention(session.id, false);
        } else if (!alreadyHandled) {
          handledOutputAt.current.set(session.id, session.last_output_at);
          setSessionAttention(session.id, true);
          const title = `${session.cli} needs attention`;
          const body = `${projectLabel(session)} — waiting for your input`;
          pushNotification({ sessionId: session.id, cwd: session.cwd, title, body });
          void notify(title, body);
        }
      }
    };
    const timer = setInterval(check, POLL_MS);
    return () => clearInterval(timer);
  }, []);
}
