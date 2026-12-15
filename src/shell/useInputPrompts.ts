//! Watches agents that announce "waiting for input" on screen (see lib/inputPrompts.ts) and reports which
//! sessions show that marker right now. A screen is only read when it changed, and a marker must be seen
//! on two scans in a row, so a flash of text doesn't count.
import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/tauri";
import { isRunningAgent } from "@/lib/agents";
import { hasInputPromptMarkers, showsInputPrompt } from "@/lib/inputPrompts";
import { readScreenLines } from "@/lib/sessionScreen";

const SCAN_MS = 1500;
const SCANS_TO_CONFIRM = 2;

interface ScanState {
  /** `last_output_at` of the screen we last read. */
  readAt: number;
  /** Consecutive scans that showed the marker. */
  hits: number;
}

/** Ids of the sessions whose screen currently says they wait for input. Read `.current` inside timers. */
export function useInputPrompts(): { current: ReadonlySet<number> } {
  const { data: sessions } = useQuery({ queryKey: ["sessions"], queryFn: api.listSessions, refetchInterval: SCAN_MS });
  const latest = useRef(sessions);
  latest.current = sessions;
  const asking = useRef(new Set<number>());

  useEffect(() => {
    const scans = new Map<number, ScanState>();
    let busy = false;
    const scan = async () => {
      if (busy) return;
      busy = true;
      try {
        const candidates = (latest.current ?? []).filter((s) => isRunningAgent(s) && hasInputPromptMarkers(s.cli));
        const live = new Set(candidates.map((s) => s.id));
        for (const id of [...scans.keys()]) {
          if (!live.has(id)) {
            scans.delete(id);
            asking.current.delete(id);
          }
        }
        for (const session of candidates) {
          const previous = scans.get(session.id) ?? { readAt: -1, hits: 0 };
          const changed = previous.readAt !== session.last_output_at;
          const awaitingConfirmation = previous.hits > 0 && previous.hits < SCANS_TO_CONFIRM;
          if (!changed && !awaitingConfirmation) continue; // same screen as last time: same answer
          const hit = showsInputPrompt(session.cli, await readScreenLines(session.id));
          const hits = hit ? previous.hits + 1 : 0;
          scans.set(session.id, { readAt: session.last_output_at, hits });
          if (hits >= SCANS_TO_CONFIRM) asking.current.add(session.id);
          else asking.current.delete(session.id);
        }
      } finally {
        busy = false;
      }
    };
    const timer = setInterval(() => void scan(), SCAN_MS);
    return () => clearInterval(timer);
  }, []);

  return asking;
}
