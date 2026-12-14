//! Settings — manage workspace roots via GUI + raw ~/.harbor/config.toml editor.
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { open } from "@tauri-apps/plugin-dialog";
import { FolderPlus, Moon, Sun, X } from "lucide-react";
import { api } from "@/lib/tauri";
import { AgentLogo } from "@/shell/AgentLogo";
import { UpdatesPanel } from "@/views/UpdatesPanel";
import { useHarbor } from "@/store";

const TRACKERS = ["linear", "azure-devops", "github"];
const AGENTS = ["claude", "vibe", "codex", "gemini", "opencode", "hermes", "copilot"];

export function Settings() {
  const { settingsOpen, setSettingsOpen, theme, setTheme } = useHarbor();
  const qc = useQueryClient();
  const { data: text } = useQuery({
    queryKey: ["configText"],
    queryFn: api.getConfigText,
    enabled: settingsOpen,
  });
  const { data: cfg } = useQuery({
    queryKey: ["config"],
    queryFn: api.getConfig,
    enabled: settingsOpen,
  });
  const { data: modeChoices } = useQuery({
    queryKey: ["agentModeChoices"],
    queryFn: api.agentModeChoices,
    enabled: settingsOpen,
  });
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (text !== undefined) setDraft(text);
  }, [text]);

  if (!settingsOpen) return null;

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["configText"] });
    qc.invalidateQueries({ queryKey: ["config"] });
    qc.invalidateQueries({ queryKey: ["scan"] });
    qc.invalidateQueries({ queryKey: ["agentModeChoices"] });
  };

  const roots = Object.entries(cfg?.roots ?? {});

  const pickDir = async () => {
    try {
      const picked = await open({ directory: true, multiple: false, title: "Add workspace root" });
      if (typeof picked === "string" && picked.length > 0) {
        await api.setRoot(picked, null, null);
        await api.rescan().catch(() => {});
        refresh();
      }
    } catch (e) {
      setError(String(e));
    }
  };

  const selectCls =
    "bg-panel2 border border-border rounded-sm text-[13px] text-muted px-1.5 py-1 hover:border-border-strong outline-none";

  return (
    <div
      className="fixed inset-0 z-50 bg-[color:var(--overlay)] flex items-center justify-center p-4"
      onClick={() => setSettingsOpen(false)}
    >
      <div
        className="w-[640px] max-w-full max-h-[92vh] flex flex-col bg-panel border border-border-strong rounded-[10px] shadow-overlay"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
          <div>
            <div className="text-[15.5px] font-semibold text-text">Settings</div>
            <div className="mono text-[12.5px] text-dim">~/.harbor/config.toml</div>
          </div>
          <button className="btn-ghost" onClick={() => setSettingsOpen(false)}>
            Close
          </button>
        </div>

        {/* Updates — check for a newer Harbor release and install it in place */}
        <UpdatesPanel active={settingsOpen} />

        {/* Appearance — dark (default) / light */}
        <div className="px-4 py-3 border-b border-border shrink-0">
          <div className="text-[14px] uppercase tracking-[0.07em] text-faint font-semibold mb-2">
            Appearance
          </div>
          <div className="flex items-center gap-2">
            {(
              [
                ["dark", "Dark", Moon],
                ["light", "Light", Sun],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-sm border text-[15.5px] transition-colors ${
                  theme === id
                    ? "border-accent/50 bg-accent-soft text-accent"
                    : "border-border text-muted hover:text-text hover:border-border-strong"
                }`}
                onClick={() => setTheme(id)}
              >
                <Icon size={14} />
                {label}
              </button>
            ))}
            <span className="text-[14px] text-dim ml-1">Theme is saved for the next launch.</span>
          </div>
        </div>

        {/* Roots — GUI */}
        <div className="px-4 py-3 border-b border-border shrink-0">
          <div className="flex items-center justify-between mb-2">
            <div className="text-[12.5px] uppercase tracking-[0.07em] text-faint font-semibold">
              Workspace roots
            </div>
            <button className="btn-primary flex items-center gap-1.5" onClick={pickDir}>
              <FolderPlus size={12} /> Add directory…
            </button>
          </div>
          {roots.length === 0 && (
            <p className="text-[14px] text-dim">
              No roots yet — add a directory that contains git projects.
            </p>
          )}
          <ul className="space-y-1.5">
            {roots.map(([path, r]) => (
              <li key={path} className="flex items-center gap-2 flex-wrap">
                <span className="mono text-[13px] text-text2 truncate flex-1 min-w-[120px]" title={path}>
                  {path}
                </span>
                <select
                  className={selectCls}
                  value={r.tracker ?? ""}
                  title="Tracker for tickets in this root"
                  onChange={async (e) => {
                    await api.setRoot(path, e.target.value || null, r.agent);
                    refresh();
                  }}
                >
                  <option value="">no tracker</option>
                  {TRACKERS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <select
                  className={selectCls}
                  value={r.agent ?? ""}
                  title="Planning agent for this root"
                  onChange={async (e) => {
                    await api.setRoot(path, r.tracker, e.target.value || null);
                    refresh();
                  }}
                >
                  <option value="">no agent</option>
                  {AGENTS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
                <button
                  className="text-faint hover:text-danger p-1 shrink-0"
                  title="Remove root"
                  onClick={async () => {
                    await api.removeRoot(path);
                    await api.rescan().catch(() => {});
                    refresh();
                  }}
                >
                  <X size={12} />
                </button>
              </li>
            ))}
          </ul>
          <p className="text-[12.5px] text-dim mt-2">
            Each root is scanned for git projects — any child folder with a <span className="mono">.git</span> appears in Harbor.
          </p>
        </div>

        {/* Agent modes — default CLI mode / permission policy per coding agent */}
        <div className="px-4 py-3 border-b border-border shrink-0">
          <div className="text-[12.5px] uppercase tracking-[0.07em] text-faint font-semibold mb-2">
            Agent modes
          </div>
          <ul className="space-y-1.5">
            {(modeChoices ?? []).map(({ agent, choices }) => {
              const current = cfg?.agent_modes?.[agent] ?? "";
              return (
                <li key={agent} className="flex items-center gap-2 flex-wrap">
                  <AgentLogo agent={agent} size={16} className="shrink-0" />
                  <span className="mono text-[13.5px] text-text2 w-[76px] shrink-0">{agent}</span>
                  <select
                    className="bg-panel2 border border-border rounded-sm text-[13px] text-muted px-1.5 py-1 hover:border-border-strong outline-none flex-1 min-w-[160px]"
                    value={current}
                    title={`Default mode for ${agent} sessions started by Harbor`}
                    onChange={async (e) => {
                      const v = e.target.value || null;
                      try {
                        await api.setAgentMode(agent, v);
                        refresh();
                        useHarbor.getState().pushToast(
                          v ? `${agent} mode → ${v}` : `${agent} mode → default`,
                          "ok",
                        );
                      } catch (err) {
                        useHarbor.getState().pushToast(`Could not set ${agent} mode: ${err}`, "error");
                      }
                    }}
                  >
                    {choices.map((c) => (
                      <option key={c.value || "default"} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </li>
              );
            })}
          </ul>
          <p className="text-[12.5px] text-dim mt-2">
            Applied to every session Harbor starts for that agent — spawn, resume, plan and agent
            tasks (unless a folder's extra agent args override the same flag).{" "}
            <span className="text-text2">vibe</span> defaults to{" "}
            <span className="mono">smart-approve</span>.
          </p>
        </div>

        {/* Integrations — optional, off by default */}
        <div className="px-4 py-3 border-b border-border shrink-0">
          <div className="text-[12.5px] uppercase tracking-[0.07em] text-faint font-semibold mb-2">
            Integrations
          </div>
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              className="mt-0.5" style={{ accentColor: "var(--accent)" }}
              checked={!!cfg?.integrations?.swrm}
              onChange={async (e) => {
                const enabled = e.target.checked;
                try {
                  await api.setIntegration("swrm", enabled);
                  refresh();
                  qc.invalidateQueries({ queryKey: ["boards"] });
                  useHarbor.getState().pushToast(
                    enabled ? "swrm integration enabled" : "swrm integration disabled",
                    "ok",
                  );
                } catch (err) {
                  useHarbor.getState().pushToast(`Could not update integration: ${err}`, "error");
                }
              }}
            />
            <span>
              <span className="text-[14px] text-text">swrm (swarmboard) kanban boards</span>
              <span className="block text-[12.5px] text-dim">
                Reads boards registered in <span className="mono">~/.swarmboard/boards.json</span>{" "}
                (or <span className="mono">~/.kanban/kanban.db</span>). Off by default — when
                disabled, Harbor shows no boards or cards.
              </span>
            </span>
          </label>
        </div>

        {/* Raw config editor (advanced) */}
        <div className="flex-1 min-h-0 border-b border-border">
          <textarea
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setSaved(false);
              setError(null);
            }}
            spellCheck={false}
            className="w-full h-full min-h-[140px] bg-input p-4 font-mono text-[14px] leading-relaxed text-text2 outline-none resize-none"
          />
        </div>
        <div className="flex items-center gap-2 px-4 py-3 shrink-0">
          <button
            className="btn-primary"
            onClick={async () => {
              try {
                await api.saveConfigText(draft);
                setSaved(true);
                setError(null);
                const scan = await api.rescan().catch(() => null);
                refresh();
                useHarbor.getState().pushToast(
                  scan ? `Config saved — ${scan.projects.length} projects scanned` : "Config saved",
                  "ok",
                );
              } catch (e) {
                setError(String(e));
                useHarbor.getState().pushToast(`Config not saved: ${String(e)}`, "error");
              }
            }}
          >
            Save raw config
          </button>
          {saved && <span className="text-ok text-[13px]">Saved.</span>}
          {error && <span className="text-danger text-[13px]">{error}</span>}
        </div>
      </div>
    </div>
  );
}
