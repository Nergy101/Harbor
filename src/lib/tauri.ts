//! Typed wrappers around Tauri commands.
import { invoke } from "@tauri-apps/api/core";

export interface ProjectInfo {
  path: string;
  name: string;
  root: string;
  remote: string | null;
  branch: string | null;
  dirty: boolean;
  ahead: number;
  behind: number;
  last_commit: string | null;
  last_commit_ts: number | null;
  stack: string | null;
}

export interface ScanResult {
  projects: ProjectInfo[];
  scanned_roots: string[];
}

export interface WorktreeInfo {
  path: string;
  branch: string;
  head: string;
  dirty: boolean;
}

export interface CommitInfo {
  hash: string;
  short: string;
  subject: string;
  ts: number;
}

export interface AgentSession {
  id: number;
  cli: string;
  cwd: string;
  pid: number | null;
  started_at: number;
  status: "running" | "exited" | "killed";
}

export interface BoardCard {
  id: string;
  column: string;
  title: string;
  actor: string | null;
  labels: string[];
  parent: string | null;
  links: string[];
}

export interface SwrmBoard {
  path: string;
  name: string;
  cards: BoardCard[];
}

export interface RootConfig {
  tracker: string | null;
  agent: string | null;
  team: string | null;
}

export interface HarborConfig {
  roots: Record<string, RootConfig>;
}

export interface PlanWorkResult {
  session_id: number;
  agent: string;
  cwd: string;
  prompt: string;
}

export interface BeginWorkResult {
  repo: string;
  number: string;
  branch: string;
  worktree_path: string;
  ticket_title: string | null;
  context_bundle: {
    ticket: string | null;
    comments: string[];
    linked_prs: string[];
    board_card: string | null;
    docs: string[];
    git_log: string[];
    status: string;
  };
  reused: boolean;
}

export const api = {
  scanProjects: () => invoke<ScanResult>("scan_projects"),
  rescan: () => invoke<ScanResult>("rescan"),
  listCachedProjects: () => invoke<ProjectInfo[]>("list_cached_projects"),
  refreshProject: (path: string) => invoke<ProjectInfo | null>("refresh_project", { path }),
  projectLog: (path: string, n: number) => invoke<CommitInfo[]>("project_log", { path, n }),
  listWorktrees: (path: string) => invoke<WorktreeInfo[]>("list_worktrees", { path }),
  createWorktree: (path: string, branch: string) =>
    invoke<string>("create_worktree", { path, branch }),
  removeWorktree: (path: string, branch: string) =>
    invoke<void>("remove_worktree", { path, branch }),
  listSessions: () => invoke<AgentSession[]>("list_sessions"),
  spawnAgent: (cli: string, cwd: string, args: string[]) =>
    invoke<number>("spawn_agent", { cli, cwd, args }),
  sessionWrite: (id: number, data: string) => invoke<void>("session_write", { id, data }),
  sessionResize: (id: number, rows: number, cols: number) =>
    invoke<void>("session_resize", { id, rows, cols }),
  killSession: (id: number) => invoke<void>("kill_session", { id }),
  openInTerminal: (path: string) => invoke<void>("open_in_terminal", { path }),
  openInEditor: (path: string, editor?: string) => invoke<void>("open_in_editor", { path, editor }),
  getConfigText: () => invoke<string>("get_config_text"),
  saveConfigText: (text: string) => invoke<void>("save_config_text", { text }),
  getConfig: () => invoke<HarborConfig>("get_config"),
  setRoot: (path: string, tracker: string | null, agent: string | null) =>
    invoke<void>("set_root", { path, tracker, agent }),
  removeRoot: (path: string) => invoke<void>("remove_root", { path }),
  listBoards: () => invoke<SwrmBoard[]>("list_boards"),
  beginWorkPlan: (repoPath: string, number: string) =>
    invoke<BeginWorkResult>("begin_work_plan", { repoPath, number }),
  planWork: (repoPath: string, prompt: string, ticket?: string) =>
    invoke<PlanWorkResult>("plan_work", { repoPath, prompt, ticket: ticket ?? null }),
  getBookmarks: () => invoke<string[]>("get_bookmarks"),
  setBookmarks: (paths: string[]) => invoke<void>("set_bookmarks", { paths }),
};
