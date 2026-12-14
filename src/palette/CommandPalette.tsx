//! ⌘K command palette — cmdk. Fuzzy over projects + actions.
import { useEffect, useMemo, useState } from "react";
import { Command } from "cmdk";
import { useHarbor } from "@/store";
import { api } from "@/lib/tauri";
import { FolderGit2, Play, Settings, Terminal, Wrench } from "lucide-react";

export function CommandPalette() {
  const { paletteOpen, setPaletteOpen, projects, selectProject, setSettingsOpen, setMode } = useHarbor();
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setPaletteOpen(!paletteOpen);
      }
      if (e.key === "Escape") {
        setPaletteOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paletteOpen, setPaletteOpen]);

  const filtered = useMemo(() => {
    if (!query) return projects;
    const q = query.toLowerCase();
    return projects.filter(
      (p) => p.name.toLowerCase().includes(q) || (p.branch ?? "").toLowerCase().includes(q),
    );
  }, [projects, query]);

  if (!paletteOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-start justify-center pt-[10vh] px-3"
      onClick={() => setPaletteOpen(false)}
    >
      <div
        className="w-[560px] max-w-full max-h-[85vh] flex flex-col bg-panel border border-border-strong rounded-[10px] shadow-overlay overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <Command label="Harbor command palette" shouldFilter={false}>
          <div className="flex items-center gap-2 border-b border-border px-3">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search projects, worktrees, cards, actions…"
              className="w-full bg-transparent py-3 text-[13px] text-text placeholder:text-dim outline-none"
            />
          </div>
          <Command.List className="flex-1 min-h-0 max-h-[55vh] overflow-y-auto p-1.5">
            <Command.Group heading="Actions">
              <Command.Item
                className="flex items-center gap-2 px-2 py-1.5 rounded-sm text-[12.5px] text-muted aria-selected:bg-panel2 aria-selected:text-text cursor-pointer"
                onSelect={() => {
                  setPaletteOpen(false);
                  setMode("home");
                }}
              >
                <Wrench size={13} className="text-accent" /> Go Home
              </Command.Item>
              <Command.Item
                className="flex items-center gap-2 px-2 py-1.5 rounded-sm text-[12.5px] text-muted aria-selected:bg-panel2 aria-selected:text-text cursor-pointer"
                onSelect={() => {
                  setPaletteOpen(false);
                  setSettingsOpen(true);
                }}
              >
                <Settings size={13} className="text-accent" /> Settings
              </Command.Item>
            </Command.Group>
            <Command.Group heading="Projects">
              {filtered.map((p) => (
                <Command.Item
                  key={p.path}
                  value={p.path}
                  className="flex items-center gap-2 px-2 py-1.5 rounded-sm text-[12.5px] text-muted aria-selected:bg-panel2 aria-selected:text-text cursor-pointer"
                  onSelect={() => {
                    setPaletteOpen(false);
                    selectProject(p);
                  }}
                >
                  <FolderGit2 size={13} className="text-faint" />
                  <span>{p.name}</span>
                  <span className="mono text-[10.5px] text-dim ml-auto">{p.branch ?? ""}</span>
                </Command.Item>
              ))}
              {filtered.length === 0 && (
                <div className="px-2 py-3 text-[12px] text-dim">No matching projects.</div>
              )}
            </Command.Group>
            <Command.Group heading="Project actions">
              <Command.Item
                className="flex items-center gap-2 px-2 py-1.5 rounded-sm text-[12.5px] text-muted aria-selected:bg-panel2 aria-selected:text-text cursor-pointer"
                onSelect={async () => {
                  setPaletteOpen(false);
                  const p = filtered[0];
                  if (p) await api.openInTerminal(p.path);
                }}
              >
                <Terminal size={13} className="text-accent" /> Open in Terminal
              </Command.Item>
              <Command.Item
                className="flex items-center gap-2 px-2 py-1.5 rounded-sm text-[12.5px] text-muted aria-selected:bg-panel2 aria-selected:text-text cursor-pointer"
                onSelect={async () => {
                  setPaletteOpen(false);
                  const p = filtered[0];
                  if (p) await api.openInEditor(p.path);
                }}
              >
                <Play size={13} className="text-accent" /> Open in Editor
              </Command.Item>
            </Command.Group>
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
