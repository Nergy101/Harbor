//! Helpers for resolving the per-folder agent/tracker configuration from an
//! absolute root directory (the `root` field on `ProjectInfo`, e.g.
//! `/Users/chris/repos` ↔ config key `~/repos`).
import type { HarborConfig, RootConfig } from "@/lib/tauri";

/** Expand a config root key (`~/repos` → `/Users/chris/repos`). */
export function expandRootKey(key: string): string | null {
  if (key.startsWith("~/")) return null; // home dir is only known to the backend
  return key.startsWith("/") ? key : null;
}

/** The config entry (`~/repos`, `~/code`, ...) matching an absolute root dir. */
export function rootEntryForRoot(
  cfg: HarborConfig | undefined,
  rootAbs: string,
): [string, RootConfig] | undefined {
  if (!cfg) return undefined;
  const norm = rootAbs.replace(/\/+$/, "");
  return Object.entries(cfg.roots).find(([k]) => {
    const rel = k.replace(/^~\//, "");
    return norm === rel || norm.endsWith(`/${rel}`);
  });
}

/** Configured tracker for an absolute root directory, or null. */
export function trackerForRoot(cfg: HarborConfig | undefined, rootAbs: string): string | null {
  return rootEntryForRoot(cfg, rootAbs)?.[1].tracker ?? null;
}

/** Configured agent CLI for an absolute root directory (defaults to `claude`). */
export function agentForRoot(cfg: HarborConfig | undefined, rootAbs: string): string {
  return rootEntryForRoot(cfg, rootAbs)?.[1].agent ?? "claude";
}

/** Configured agent CLI for a project (via its `root` field). */
export function agentForProject(
  cfg: HarborConfig | undefined,
  project: { root: string },
): string {
  return agentForRoot(cfg, project.root);
}
