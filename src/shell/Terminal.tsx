//! PTY terminal for a project directory — spawns a login shell in `cwd`.
import { XTermView } from "@/shell/XTermView";

export interface TerminalProps {
  cwd: string;
  cli?: string;
  args?: string[];
  sessionKey?: string;
}

export function Terminal({ cwd, cli, args, sessionKey }: TerminalProps) {
  return <XTermView cwd={cwd} cli={cli} args={args} sessionKey={sessionKey} />;
}
