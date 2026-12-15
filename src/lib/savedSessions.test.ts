import { describe, expect, it } from "vitest";
import { syncSavedWithLive } from "@/lib/savedSessions";
import type { AgentSession } from "@/lib/tauri";

const live = (over: Partial<AgentSession> = {}): AgentSession => ({
  id: 1,
  cli: "claude",
  cwd: "/p",
  pid: 1,
  started_at: 1,
  status: "running",
  goal: null,
  last_output_at: 0,
  conversation_id: "conv-1",
  ...over,
});

describe("syncSavedWithLive", () => {
  it("remembers the pinned conversation of each running session", () => {
    expect(syncSavedWithLive([], [live()])?.[0].conversation_id).toBe("conv-1");
  });
  it("reports no change when the remembered list is already current", () => {
    const saved = syncSavedWithLive([], [live()])!;
    expect(syncSavedWithLive(saved, [live()])).toBeNull();
  });
  it("forgets sessions that stopped", () => {
    const saved = syncSavedWithLive([], [live()])!;
    expect(syncSavedWithLive(saved, [live({ status: "exited" })])).toEqual([]);
  });
});
