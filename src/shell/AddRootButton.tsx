//! "Add directory…" button — opens the native folder picker and registers the
//! picked directory as a workspace root. Falls back to a paste-path input if
//! the native dialog errors. Errors are shown inline, never swallowed.
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { open } from "@tauri-apps/plugin-dialog";
import { FolderPlus, X } from "lucide-react";
import { api } from "@/lib/tauri";

export function AddRootButton({
  className = "",
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const qc = useQueryClient();
  const [err, setErr] = useState<string | null>(null);
  const [showInput, setShowInput] = useState(false);
  const [pathInput, setPathInput] = useState("");

  const addRoot = async (path: string) => {
    setErr(null);
    try {
      await api.setRoot(path, null, null);
      await api.rescan().catch(() => {});
      qc.invalidateQueries({ queryKey: ["scan"] });
      qc.invalidateQueries({ queryKey: ["config"] });
      qc.invalidateQueries({ queryKey: ["configText"] });
      setShowInput(false);
      setPathInput("");
    } catch (e) {
      setErr(String(e));
    }
  };

  const onClick = async () => {
    setErr(null);
    try {
      const picked = await open({ directory: true, multiple: false, title: "Add workspace root" });
      if (typeof picked === "string" && picked.length > 0) {
        await addRoot(picked);
      }
    } catch (e) {
      setErr(String(e));
      setShowInput(true);
    }
  };

  return (
    <span className={`inline-flex items-center gap-1.5 min-w-0 max-w-full ${className}`}>
      {showInput && (
        <span className="inline-flex items-center gap-1 min-w-0 max-w-full">
          <input
            autoFocus
            value={pathInput}
            onChange={(e) => setPathInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && pathInput.trim()) addRoot(pathInput.trim());
            }}
            placeholder="/path/to/projects"
            className="w-32 min-w-0 flex-1 sm:w-44 sm:flex-none bg-[#050507] border border-border rounded-sm px-2 py-1 mono text-[11px] text-text outline-none focus:border-accent/50"
          />
          <button
            className="btn-primary !py-0.5"
            onClick={() => pathInput.trim() && addRoot(pathInput.trim())}
          >
            Add
          </button>
          <button className="text-faint hover:text-text p-0.5" onClick={() => setShowInput(false)}>
            <X size={11} />
          </button>
        </span>
      )}
      {compact ? (
        <button
          className="p-1 rounded-sm text-faint hover:text-accent hover:bg-accent-soft transition-colors"
          title="Add workspace directory…"
          onClick={onClick}
        >
          <FolderPlus size={13} />
        </button>
      ) : (
        <button className="btn-primary inline-flex items-center gap-1.5" onClick={onClick}>
          <FolderPlus size={13} /> Add directory…
        </button>
      )}
      {err && (
        <span className="text-danger text-[10.5px] max-w-[220px] truncate" title={err}>
          {err}
        </span>
      )}
    </span>
  );
}
