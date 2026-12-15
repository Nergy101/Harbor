//! State of the side-by-side layout in Sessions: which session sits beside the active one, how wide the
//! panes are and which pane has the keyboard.
import { useCallback, useEffect, useState } from "react";
import { clampSplitRatio, pickSplitPartner, resolveSplit, selectInSplit } from "@/lib/splitView";

export type Pane = "main" | "side";

export function useSplitPane(tabIds: number[], activeId: number | null, setActiveId: (id: number) => void) {
  const [requestedSplit, setRequestedSplit] = useState<number | null>(null);
  const [ratio, setRatioState] = useState(0.5);
  const [focusedPane, setFocusedPane] = useState<Pane>("main");

  const splitId = resolveSplit(requestedSplit, activeId, tabIds);
  const focusedId = splitId != null && focusedPane === "side" ? splitId : activeId;

  /** Select a tab; picking the one in the side pane swaps the panes. */
  const selectTab = useCallback(
    (id: number) => {
      const next = selectInSplit(id, activeId, splitId);
      setActiveId(next.activeId);
      setRequestedSplit(next.splitId);
      setFocusedPane("main");
    },
    [activeId, splitId, setActiveId],
  );

  const showBeside = useCallback((id: number) => {
    setRequestedSplit(id);
    setFocusedPane("side");
  }, []);

  const unsplit = useCallback(() => {
    setRequestedSplit(null);
    setFocusedPane("main");
  }, []);

  /** Split with the neighbouring tab; false when there is no other tab (the caller opens a new one). */
  const splitWithNeighbour = useCallback(() => {
    const partner = pickSplitPartner(tabIds, activeId);
    if (partner == null) return false;
    showBeside(partner);
    return true;
  }, [tabIds, activeId, showBeside]);

  const setRatio = useCallback((value: number) => setRatioState(clampSplitRatio(value)), []);

  // Hidden terminals cannot measure themselves: re-fit after the layout changed.
  useEffect(() => {
    const timer = setTimeout(() => window.dispatchEvent(new Event("resize")), 60);
    return () => clearTimeout(timer);
  }, [splitId, ratio, activeId]);

  return { splitId, ratio, setRatio, focusedId, focusedPane, setFocusedPane, selectTab, showBeside, unsplit, splitWithNeighbour };
}
