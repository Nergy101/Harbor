//! Agent brand marks for the agent CLIs Harbor can drive.
//! Vibe (Mistral) and Claude Code logos come from svgl (https://svgl.app):
//!  - Mistral AI: https://svgl.app/library/mistral-ai_logo.svg
//!  - Claude Code: https://svgl.app/library/claude-code.svg
import { Terminal } from "lucide-react";

export interface AgentLogoProps {
  agent?: string | null;
  size?: number;
  className?: string;
}

function MistralLogo({ size = 14 }: { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 256 233"
      width={size}
      height={size}
      preserveAspectRatio="xMidYMid"
      aria-label="Mistral AI"
    >
      <path d="M186.18182 0h46.54545v46.54545h-46.54545z" />
      <path fill="#F7D046" d="M209.45454 0h46.54545v46.54545h-46.54545z" />
      <path d="M0 0h46.54545v46.54545H0zM0 46.54545h46.54545V93.0909H0zM0 93.09091h46.54545v46.54545H0zM0 139.63636h46.54545v46.54545H0zM0 186.18182h46.54545v46.54545H0z" />
      <path fill="#F7D046" d="M23.27273 0h46.54545v46.54545H23.27273z" />
      <path
        fill="#F2A73B"
        d="M209.45454 46.54545h46.54545V93.0909h-46.54545zM23.27273 46.54545h46.54545V93.0909H23.27273z"
      />
      <path d="M139.63636 46.54545h46.54545V93.0909h-46.54545z" />
      <path
        fill="#F2A73B"
        d="M162.90909 46.54545h46.54545V93.0909h-46.54545zM69.81818 46.54545h46.54545V93.0909H69.81818z"
      />
      <path
        fill="#EE792F"
        d="M116.36364 93.09091h46.54545v46.54545h-46.54545zM162.90909 93.09091h46.54545v46.54545h-46.54545zM69.81818 93.09091h46.54545v46.54545H69.81818z"
      />
      <path d="M93.09091 139.63636h46.54545v46.54545H93.09091z" />
      <path fill="#EB5829" d="M116.36364 139.63636h46.54545v46.54545h-46.54545z" />
      <path
        fill="#EE792F"
        d="M209.45454 93.09091h46.54545v46.54545h-46.54545zM23.27273 93.09091h46.54545v46.54545H23.27273z"
      />
      <path d="M186.18182 139.63636h46.54545v46.54545h-46.54545z" />
      <path fill="#EB5829" d="M209.45454 139.63636h46.54545v46.54545h-46.54545z" />
      <path d="M186.18182 186.18182h46.54545v46.54545h-46.54545z" />
      <path fill="#EB5829" d="M23.27273 139.63636h46.54545v46.54545H23.27273z" />
      <path
        fill="#EA3326"
        d="M209.45454 186.18182h46.54545v46.54545h-46.54545zM23.27273 186.18182h46.54545v46.54545H23.27273z"
      />
    </svg>
  );
}

function ClaudeCodeLogo({ size = 14 }: { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-label="Claude Code"
    >
      <path
        clipRule="evenodd"
        fillRule="evenodd"
        fill="#D97757"
        d="M20.998 10.949H24v3.102h-3v3.028h-1.487V20H18v-2.921h-1.487V20H15v-2.921H9V20H7.488v-2.921H6V20H4.487v-2.921H3V14.05H0V10.95h3V5h17.998v5.949zM6 10.949h1.488V8.102H6v2.847zm10.51 0H18V8.102h-1.49v2.847z"
      />
    </svg>
  );
}

/** Brand logo for a configured agent CLI name (`claude`, `vibe`, ...). */
export function AgentLogo({ agent, size = 14, className }: AgentLogoProps) {
  const a = (agent ?? "").toLowerCase();
  if (!a) return null;
  if (a === "claude" || a.startsWith("claude")) {
    return (
      <span className={className} title="Claude Code">
        <ClaudeCodeLogo size={size} />
      </span>
    );
  }
  if (a === "vibe" || a.includes("mistral")) {
    return (
      <span className={className} title="Mistral Vibe">
        <MistralLogo size={size} />
      </span>
    );
  }
  return (
    <span className={className} title={agent ?? undefined}>
      <Terminal size={size} className="text-dim" />
    </span>
  );
}
