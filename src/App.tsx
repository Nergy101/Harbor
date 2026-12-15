//! App root — Mission Bench shell: TopStrip + mode switch (Home ⇄ Focus) + palette + settings.
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { listen } from "@tauri-apps/api/event";
import { TopStrip } from "@/shell/TopStrip";
import { Home } from "@/views/Home";
import { Focus } from "@/views/Focus";
import { CommandPalette } from "@/palette/CommandPalette";
import { Settings } from "@/views/Settings";
import { Toasts } from "@/shell/Toasts";
import { ErrorBoundary } from "@/shell/ErrorBoundary";
import { Cheatsheet } from "@/shell/Cheatsheet";
import { HintLayer } from "@/shell/HintLayer";
import { NotificationPanel, NotificationPopups } from "@/shell/Notifications";
import { useAgentAttention } from "@/shell/useAgentAttention";
import { useSessionPersistence } from "@/shell/useSessionPersistence";
import { useHarbor } from "@/store";
import { api, type ProjectInfo } from "@/lib/tauri";

export default function App() {
  const { mode, setMode, setProjects } = useHarbor();
  const qc = useQueryClient();
  useAgentAttention();
  useSessionPersistence();

  // Live project updates from the Rust watcher.
  useEffect(() => {
    const unlisten = listen<ProjectInfo[]>("projects://updated", (ev) => {
      setProjects(ev.payload);
    });
    return () => {
      unlisten.then((f) => f());
    };
  }, [setProjects]);

  // Global keyboard: Esc → Home, ⌘⇧N → begin work (opens Plan tab for the
  // selected project), ⌘T → new shell session in the selected project,
  // ⌘, → settings.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        const st = useHarbor.getState();
        // Close overlays before leaving Focus.
        if (st.notificationsPanelOpen) {
          st.setNotificationsPanelOpen(false);
          return;
        }
        if (st.cheatsheetOpen) {
          st.setCheatsheetOpen(false);
          return;
        }
        if (st.paletteOpen) {
          st.setPaletteOpen(false);
          return;
        }
        if (st.settingsOpen) {
          st.setSettingsOpen(false);
          return;
        }
        setMode("home");
      }
      // `?` → keyboard shortcuts cheatsheet (only outside text fields).
      if (e.key === "?" && !(e.metaKey || e.ctrlKey || e.altKey)) {
        const t = e.target as HTMLElement | null;
        const tag = t?.tagName?.toLowerCase();
        if (tag === "input" || tag === "textarea" || tag === "select" || t?.isContentEditable) return;
        e.preventDefault();
        useHarbor.getState().setCheatsheetOpen(!useHarbor.getState().cheatsheetOpen);
      }
      // ⌘T → "New shell in…" and ⌘Y → "New agent in…": open the command palette
      // straight on its second-stage target picker (folder root or project).
      const k = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && (k === "t" || k === "y")) {
        e.preventDefault();
        useHarbor.getState().openPalette(k === "t" ? "new-shell" : "new-agent");
      }
      if ((e.metaKey || e.ctrlKey) && e.key === ",") {
        e.preventDefault();
        useHarbor.getState().setSettingsOpen(true);
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "n") {
        const st = useHarbor.getState();
        if (st.selectedProject || st.selectedRoot) {
          e.preventDefault();
          st.setFocusTab(st.selectedProject ? "plan" : "sessions");
          st.setMode("focus");
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setMode, qc]);

  return (
    <div className="h-full w-full flex flex-col bg-bg text-text overflow-hidden">
      <TopStrip />
      <div className="flex-1 min-h-0 mode-switch">
        <ErrorBoundary>{mode === "home" ? <Home /> : <Focus />}</ErrorBoundary>
      </div>
      <CommandPalette />
      <Settings />
      <Cheatsheet />
      <Toasts />
      <NotificationPanel />
      <NotificationPopups />
      <HintLayer />
    </div>
  );
}
