//! Hover-card text for a project row: first line is the title, the rest are detail lines.
import type { ProjectInfo } from "@/lib/tauri";
import { parseGitRemote } from "@/lib/gitHost";
import { projectStacks } from "@/lib/stackIcons";

function homeRelative(path: string): string {
  return path.replace(/^\/Users\/[^/]+/, "~");
}

function gitStatusLine(p: ProjectInfo): string {
  const parts = [`Branch ${p.branch ?? "(detached)"}`];
  parts.push(p.dirty ? "uncommitted changes" : "clean");
  if (p.ahead > 0) parts.push(`${p.ahead} ahead`);
  if (p.behind > 0) parts.push(`${p.behind} behind`);
  return parts.join(" · ");
}

function stackLine(p: ProjectInfo): string | null {
  const stacks = projectStacks(p);
  return stacks.length > 0 ? `Stack: ${stacks.join(" · ")}` : null;
}

function remoteLine(p: ProjectInfo): string | null {
  const remote = parseGitRemote(p.remote);
  return remote ? `Remote: ${remote.hostLabel} · ${remote.repo}` : null;
}

export function projectHint(p: ProjectInfo, agent: string | null, canStartAgent: boolean): string {
  const lines = [
    p.name,
    homeRelative(p.path),
    gitStatusLine(p),
    stackLine(p),
    remoteLine(p),
    "Click: open project" + (canStartAgent ? ` · Logo: new ${agent ?? "agent"} session` : ""),
  ];
  return lines.filter((l): l is string => l !== null).join("\n");
}
