//! Reusable xterm.js view. Two modes:
//!  - attach: bind to an already-spawned PTY session id (read/write).
//!  - spawn : create a new session via `spawn_agent` in `cwd` (used by Terminal tab).
import { useEffect, useRef, useState } from "react";
import { Terminal as XTerm } from "xterm";
import { FitAddon } from "xterm-addon-fit";
import { listen } from "@tauri-apps/api/event";
import "xterm/css/xterm.css";
import { api } from "@/lib/tauri";

const THEME = {
  background: "#09090b",
  foreground: "#e4e4e7",
  cursor: "#22d3ee",
  selectionBackground: "rgba(34,211,238,0.25)",
  black: "#18181b",
  red: "#fb7185",
  green: "#34d399",
  yellow: "#fbbf24",
  blue: "#38bdf8",
  magenta: "#a78bfa",
  cyan: "#22d3ee",
  white: "#e4e4e7",
  brightBlack: "#52525b",
  brightRed: "#fda4af",
  brightGreen: "#6ee7b7",
  brightYellow: "#fde68a",
  brightBlue: "#7dd3fc",
  brightMagenta: "#c4b5fd",
  brightCyan: "#67e8f9",
  brightWhite: "#f4f4f5",
};

export interface XTermViewProps {
  /** Attach to an existing PTY session. Takes precedence over `cwd` spawning. */
  sessionId?: number | null;
  /** Spawn a new session in this directory. */
  cwd?: string;
  cli?: string;
  args?: string[];
  /** Restart the spawned session when this changes. */
  sessionKey?: string;
  onExited?: () => void;
}

export function XTermView({ sessionId, cwd, cli, args, sessionKey, onExited }: XTermViewProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<XTerm | null>(null);
  const sessionRef = useRef<number | null>(null);
  const [status, setStatus] = useState<"idle" | "running" | "exited" | "error">("idle");
  const [err, setErr] = useState<string | null>(null);
  const [restartTick, setRestartTick] = useState(0);

  // Create the xterm instance once per host.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const term = new XTerm({
      // Menlo/JetBrains first; Fira Code Nerd Font fills in box-drawing /
      // powerline glyphs that Claude Code and other TUIs emit.
      fontFamily: '"JetBrains Mono", "FiraCode Nerd Font Mono", "Fira Code Nerd Font", Menlo, ui-monospace, monospace',
      fontSize: 12,
      lineHeight: 1.25,
      cursorBlink: true,
      theme: THEME,
      scrollback: 5000,
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host);
    try {
      fit.fit();
    } catch {
      /* not measured yet */
    }
    // Leave app-level shortcuts to Harbor instead of forwarding them to the
    // PTY (xterm sends Cmd+<letter> as input on macOS by default).
    term.attachCustomKeyEventHandler((ev) => {
      if (ev.type === "keydown" && ev.metaKey && !ev.shiftKey && !ev.altKey) {
        const k = ev.key.toLowerCase();
        if (k === "t" || k === "w" || k === "," || k === "k") return false;
        if (/^[1-9]$/.test(k)) return false;
      }
      return true;
    });
    termRef.current = term;

    const resize = () => {
      try {
        fit.fit();
        const id = sessionRef.current;
        if (id !== null) api.sessionResize(id, term.rows, term.cols).catch(() => {});
      } catch {
        /* ignore */
      }
    };
    window.addEventListener("resize", resize);
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    // Forward input once a session is attached.
    const dataDisposable = term.onData((data) => {
      const id = sessionRef.current;
      if (id !== null) api.sessionWrite(id, data).catch(() => {});
    });

    return () => {
      window.removeEventListener("resize", resize);
      ro.disconnect();
      dataDisposable.dispose();
      termRef.current = null;
      term.dispose();
    };
  }, []);

  // Attach / spawn when the target changes.
  useEffect(() => {
    const term = termRef.current;
    if (!term) return;
    let disposed = false;
    const unlisteners: (() => void)[] = [];
    let owned: number | null = null; // only kill sessions we spawned

    // PTY output arrives base64-encoded raw bytes. xterm.js decodes UTF-8
    // incrementally across writes, so multi-byte glyphs split by a read
    // boundary (or by chunking) render correctly instead of as U+FFFD.
    const decodeB64 = (b64: string): Uint8Array => {
      const bin = atob(b64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    };

    const attach = async (id: number) => {
      sessionRef.current = id;
      setStatus("running");
      const pending: Uint8Array[] = [];
      let ready = false;
      unlisteners.push(
        await listen<string>(`session://output/${id}`, (ev) => {
          const bytes = decodeB64(ev.payload);
          if (ready) term.write(bytes);
          else pending.push(bytes);
        }),
      );
      unlisteners.push(
        await listen(`session://exit/${id}`, () => {
          if (!disposed) setStatus("exited");
          term.write("\r\n\x1b[2m[process exited]\x1b[0m\r\n");
          onExited?.();
        }),
      );
      ready = true;
      for (const chunk of pending) term.write(chunk);
      api.sessionResize(id, term.rows, term.cols).catch(() => {});
      // Make the terminal take keyboard input right away (typing in a
      // freshly-attached session shouldn't need an extra click).
      try {
        term.focus();
      } catch {
        /* ignore */
      }
    };

    (async () => {
      try {
        setErr(null);
        if (sessionId != null) {
          await attach(sessionId);
        } else if (cwd) {
          setStatus("idle");
          const shell = cli ?? "zsh";
          const shellArgs = args ?? (cli ? [] : ["-l"]);
          const id = await api.spawnAgent(shell, cwd, shellArgs);
          if (disposed) {
            api.killSession(id).catch(() => {});
            return;
          }
          owned = id;
          await attach(id);
        }
      } catch (e) {
        if (!disposed) {
          setStatus("error");
          setErr(String(e));
          term.write(`\x1b[31m${String(e)}\x1b[0m\r\n`);
        }
      }
    })();

    return () => {
      disposed = true;
      for (const u of unlisteners) u();
      sessionRef.current = null;
      if (owned !== null) api.killSession(owned).catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, cwd, cli, args?.[0], sessionKey, restartTick]);

  const canRestart = sessionId == null && !!cwd;

  return (
    <div className="h-full w-full flex flex-col bg-bg min-h-0">
      {canRestart && (
        <div className="flex items-center gap-2 px-2.5 py-1 border-b border-border text-[10.5px] text-faint shrink-0">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              status === "running"
                ? "bg-ok"
                : status === "error"
                ? "bg-danger"
                : status === "exited"
                ? "bg-dim"
                : "bg-warn"
            }`}
          />
          <span className="mono truncate">{cwd}</span>
          <span className="mono text-dim">{status}</span>
          <button
            className="ml-auto btn-ghost !py-0.5 !px-2 text-[10.5px]"
            title="Restart the session"
            onClick={() => {
              termRef.current?.reset();
              setRestartTick((t) => t + 1);
            }}
          >
            Restart
          </button>
        </div>
      )}
      <div
        ref={hostRef}
        className="flex-1 min-h-0 w-full overflow-hidden"
        onMouseDown={() => termRef.current?.focus()}
      />
      {err && (
        <div className="px-2.5 py-1 border-t border-border text-danger text-[10.5px]">{err}</div>
      )}
    </div>
  );
}
