import { beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_NAV_WIDTH, MIN_NAV_WIDTH, useHarbor } from "@/store";

beforeEach(() => {
  vi.useRealTimers();
  useHarbor.setState({
    mode: "home",
    selectedProject: null,
    selectedRoot: null,
    focusSessionId: null,
    paletteOpen: false,
    bookmarks: [],
    planSessions: {},
    toasts: [],
    attentionSessionIds: {},
  });
});

describe("selection", () => {
  it("selectProject clears root and collapses nav, switches to focus", () => {
    useHarbor.getState().selectRoot("/code");
    useHarbor.getState().selectProject({ path: "/code/a" } as never);
    const st = useHarbor.getState();
    expect(st.selectedProject?.path).toBe("/code/a");
    expect(st.selectedRoot).toBeNull();
    expect(st.mode).toBe("focus");
  });

  it("selectProject keeps focusSessionId when re-selecting the same project", () => {
    const p = { path: "/code/a" } as never;
    useHarbor.getState().selectProject(p);
    useHarbor.getState().setFocusSessionId(7);
    useHarbor.getState().selectProject(p);
    expect(useHarbor.getState().focusSessionId).toBe(7);
    useHarbor.getState().selectProject({ path: "/code/b" } as never);
    expect(useHarbor.getState().focusSessionId).toBeNull();
  });

  it("selectRoot(null) with a project selected only clears the root", () => {
    useHarbor.getState().selectProject({ path: "/code/a" } as never);
    useHarbor.getState().selectRoot(null);
    expect(useHarbor.getState().selectedRoot).toBeNull();
    expect(useHarbor.getState().selectedProject?.path).toBe("/code/a");
  });
});

describe("bookmarks", () => {
  it("toggle adds and removes", () => {
    useHarbor.getState().toggleBookmark("/a");
    expect(useHarbor.getState().bookmarks).toEqual(["/a"]);
    useHarbor.getState().toggleBookmark("/a");
    expect(useHarbor.getState().bookmarks).toEqual([]);
  });
});

describe("plan sessions", () => {
  it("keys by cwd and clears with null", () => {
    useHarbor.getState().setPlanSession({
      sessionId: 1,
      agent: "claude",
      cwd: "/code/a",
      prompt: "p",
      title: "t",
      startedAt: 0,
    });
    expect(Object.keys(useHarbor.getState().planSessions)).toEqual(["/code/a"]);
    useHarbor.getState().setPlanSession(null);
    expect(useHarbor.getState().planSessions).toEqual({});
  });
});

describe("toasts", () => {
  it("pushToast appends with incrementing ids and caps the list", () => {
    vi.useFakeTimers();
    for (let i = 0; i < 8; i++) useHarbor.getState().pushToast(`t${i}`);
    const toasts = useHarbor.getState().toasts;
    expect(toasts).toHaveLength(5);
    expect(toasts[0].text).toBe("t3");
    expect(toasts.at(-1)?.text).toBe("t7");
    useHarbor.getState().dismissToast(toasts[0].id);
    expect(useHarbor.getState().toasts).toHaveLength(4);
    vi.useRealTimers();
  });
});

describe("attention", () => {
  it("setSessionAttention toggles ids", () => {
    useHarbor.getState().setSessionAttention(3, true);
    expect(useHarbor.getState().attentionSessionIds).toEqual({ 3: true });
    useHarbor.getState().setSessionAttention(3, false);
    expect(useHarbor.getState().attentionSessionIds).toEqual({});
  });
});

describe("sidebar width", () => {
  it("is clamped to a sane range", () => {
    useHarbor.getState().setNavWidth(10);
    expect(useHarbor.getState().navWidth).toBe(MIN_NAV_WIDTH);
    useHarbor.getState().setNavWidth(5000);
    expect(useHarbor.getState().navWidth).toBe(MAX_NAV_WIDTH);
    useHarbor.getState().setNavWidth(300.4);
    expect(useHarbor.getState().navWidth).toBe(300);
  });
});
