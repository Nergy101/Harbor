//! Settings → Agent modes: the built-in default list of coding agents (2
//! columns of 4) each with its default CLI mode, plus a little `+` per agent
//! to add custom modes (a name + raw CLI args) and delete them again.
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Plus, X } from "lucide-react";
import { api, type HarborConfig, type AgentModesInfo } from "@/lib/tauri";
import { AgentLogo } from "@/shell/AgentLogo";
import { useHarbor } from "@/store";

/** Row for one agent: logo, name, mode select, custom-mode `+`, custom modes. */
function AgentModeRow({
  info,
  cfg,
  onChanged,
}: {
  info: AgentModesInfo;
  cfg: HarborConfig | undefined;
  onChanged: () => void;
}) {
  const { agent, choices, custom } = info;
  const current = cfg?.agent_modes?.[agent] ?? "";
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [args, setArgs] = useState("");

  const toast = useHarbor.getState().pushToast;

  const setMode = async (v: string) => {
    try {
      await api.setAgentMode(agent, v || null);
      onChanged();
      toast(v ? `${agent} mode → ${v}` : `${agent} mode → default`, "ok");
    } catch (err) {
      toast(`Could not set ${agent} mode: ${err}`, "error");
    }
  };

  const addMode = async () => {
    const n = name.trim();
    if (!n) return;
    try {
      await api.addAgentMode(agent, n, args.trim());
      setName("");
      setArgs("");
      setAdding(false);
      onChanged();
      toast(`Added ${agent} mode "${n}"`, "ok");
    } catch (err) {
      toast(`Could not add mode: ${err}`, "error");
    }
  };

  const removeMode = async (n: string) => {
    try {
      await api.removeAgentMode(agent, n);
      onChanged();
      toast(`Removed ${agent} mode "${n}"`, "ok");
    } catch (err) {
      toast(`Could not remove mode: ${err}`, "error");
    }
  };

  return (
    <li className="min-w-0">
      <div className="flex items-center gap-1.5 min-w-0">
        <AgentLogo agent={agent} size={16} className="shrink-0" />
        <span className="mono text-[13.5px] text-text2 w-[70px] shrink-0 truncate" title={agent}>
          {agent}
        </span>
        <select
          className="bg-panel2 border border-border rounded-sm text-[13px] text-muted px-1.5 py-1 hover:border-border-strong outline-none flex-1 min-w-0"
          value={current}
          title={`Default mode for ${agent} sessions started by Harbor`}
          onChange={(e) => void setMode(e.target.value)}
        >
          {choices.map((c) => (
            <option key={c.value || "default"} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <button
          className={`shrink-0 p-1 rounded-sm border transition-colors ${
            adding
              ? "border-accent/50 text-accent bg-accent-soft"
              : "border-border text-faint hover:text-accent hover:border-accent/40"
          }`}
          title={`Add a custom mode for ${agent} (name + CLI args)`}
          onClick={() => {
            setAdding((v) => !v);
          }}
        >
          <Plus size={12} />
        </button>
      </div>

      {(custom.length > 0 || adding) && (
        <div className="ml-[22px] mt-1 space-y-1">
          {custom.length > 0 && (
            <div className="flex items-center gap-1 flex-wrap">
              {custom.map((c) => (
                <span
                  key={c.name}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-panel2/60 pl-2 pr-1 py-0.5 text-[11.5px] text-muted max-w-full"
                  title={c.args ? `${c.name}: ${c.args}` : c.name}
                >
                  <span className="mono truncate">{c.name}</span>
                  {c.args && <span className="text-faint truncate max-w-[120px]">{c.args}</span>}
                  <button
                    className="p-0.5 rounded-full text-faint hover:text-danger"
                    title={`Remove custom mode "${c.name}"`}
                    onClick={() => void removeMode(c.name)}
                  >
                    <X size={10} />
                  </button>
                </span>
              ))}
            </div>
          )}
          {adding && (
            <div className="flex items-center gap-1">
              <input
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void addMode();
                  if (e.key === "Escape") setAdding(false);
                }}
                placeholder="mode name"
                className="w-[84px] min-w-0 bg-input border border-border rounded-sm px-1.5 py-0.5 text-[12px] mono text-text outline-none focus:border-accent/50"
              />
              <input
                value={args}
                onChange={(e) => setArgs(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void addMode();
                  if (e.key === "Escape") setAdding(false);
                }}
                placeholder="CLI args, e.g. --thinking high"
                className="flex-1 min-w-0 bg-input border border-border rounded-sm px-1.5 py-0.5 text-[12px] mono text-text outline-none focus:border-accent/50"
              />
              <button
                className="shrink-0 p-1 rounded-sm border border-accent/50 bg-accent-soft text-accent disabled:opacity-40"
                title="Add mode"
                disabled={!name.trim()}
                onClick={() => void addMode()}
              >
                <Check size={12} />
              </button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

export function AgentModesSection() {
  const qc = useQueryClient();
  const { data: cfg } = useQuery({ queryKey: ["config"], queryFn: api.getConfig });
  const { data: modeChoices } = useQuery({
    queryKey: ["agentModeChoices"],
    queryFn: api.agentModeChoices,
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["config"] });
    qc.invalidateQueries({ queryKey: ["configText"] });
    qc.invalidateQueries({ queryKey: ["agentModeChoices"] });
  };
  const list = modeChoices ?? [];
  // Split into columns of 4 (2 columns × 4 for the 8 default agents), filling
  // left-to-right row-wise: grid-cols-2 with the list in order.
  return (
    <div className="px-4 py-3 border-b border-border shrink-0">
      <div className="text-[12.5px] uppercase tracking-[0.07em] text-faint font-semibold mb-2">
        Agent modes
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-2">
        {list.map((info) => (
          <AgentModeRow key={info.agent} info={info} cfg={cfg} onChanged={refresh} />
        ))}
      </ul>
      <p className="text-[12.5px] text-dim mt-2">
        Applied to every session Harbor starts for that agent — spawn, resume, plan and agent
        tasks (unless a folder's extra agent args override the same flag).{" "}
        <span className="text-text2">vibe</span> defaults to{" "}
        <span className="mono">smart-approve</span>. Click{" "}
        <span className="inline-flex align-middle text-accent">
          <Plus size={11} />
        </span>{" "}
        next to an agent to add a custom mode: a name plus the raw CLI args to pass.
      </p>
    </div>
  );
}
