//! App root — Mission Bench shell: TopStrip + mode switch (Home ⇄ Focus) + palette + settings.
import { useEffect } from "react";
import { listen } from "@tauri-apps/api/event";
import { TopStrip } from "@/shell/TopStrip";
import { Home } from "@/views/Home";
import { Focus } from "@/views/Focus";
import { CommandPalette } from "@/palette/CommandPalette";
import { Settings } from "@/views/Settings";
import { useHarbor } from "@/store";
import type { ProjectInfo } from "@/lib/tauri";

export default function App() {
  const { mode, setMode, setProjects } = useHarbor();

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
  // selected project), ⌘, → settings.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMode("home");
      if ((e.metaKey || e.ctrlKey) && e.key === ",") {
        e.preventDefault();
        useHarbor.getState().setSettingsOpen(true);
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "n") {
        const st = useHarbor.getState();
        if (st.selectedProject) {
          e.preventDefault();
          st.setFocusTab("plan");
          st.setMode("focus");
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setMode]);

  return (
    <div className="h-full w-full flex flex-col bg-bg text-text overflow-hidden">
      <TopStrip />
      <div className="flex-1 min-h-0 mode-switch">
        {mode === "home" ? <Home /> : <Focus />}
      </div>
      <CommandPalette />
      <Settings />
    </div>
  );
}
