//! Harbor — Tauri 2 app library: commands, event wiring, background indexer.
use std::sync::Arc;
use std::time::Duration;

use tauri::{AppHandle, Emitter, Manager, State};

mod adapters;
mod begin_work;
mod config;
mod db;
mod git;
mod indexer;
mod procs;
mod prs;

use adapters::Board as _;
use procs::SharedProcs;
use serde::{Deserialize, Serialize};

struct AppState {
    db: Arc<db::Db>,
    procs: SharedProcs,
}

// ---------- Projects ----------

#[tauri::command]
async fn scan_projects(state: State<'_, AppState>) -> Result<indexer::ScanResult, String> {
    eprintln!("[harbor] scan_projects invoked");
    let result = indexer::scan_roots().map_err(|e| e.to_string())?;
    // Persist to cache.
    for p in &result.projects {
        let _ = state.db.upsert_project(p);
    }
    Ok(result)
}

#[tauri::command]
async fn list_cached_projects(state: State<'_, AppState>) -> Result<Vec<git::ProjectInfo>, String> {
    state.db.all_projects().map_err(|e| e.to_string())
}

#[tauri::command]
async fn refresh_project(path: String) -> Result<Option<git::ProjectInfo>, String> {
    let p = std::path::PathBuf::from(&path);
    Ok(git::refresh_project(&p))
}

#[tauri::command]
async fn project_log(path: String, n: u32) -> Result<Vec<git::CommitInfo>, String> {
    git::recent_log(&std::path::PathBuf::from(&path), n as usize).map_err(|e| e.to_string())
}

#[tauri::command]
async fn repo_diff(path: String, base: Option<String>) -> Result<git::RepoDiff, String> {
    let p = std::path::PathBuf::from(&path);
    tokio::task::spawn_blocking(move || git::repo_diff(&p, base.as_deref()))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn file_diff(
    path: String,
    file: String,
    rev: Option<String>,
) -> Result<git::FileDiff, String> {
    let p = std::path::PathBuf::from(&path);
    tokio::task::spawn_blocking(move || {
        git::file_diff(&p, &file, rev.as_deref().unwrap_or("HEAD")).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn git_op(path: String, op: String) -> Result<String, String> {
    let repo = std::path::PathBuf::from(&path);
    let op_args: Vec<&str> = match op.as_str() {
        "fetch" => vec!["fetch", "--prune"],
        "pull" => vec!["pull", "--ff-only"],
        "push" => vec!["push"],
        "pull_rebase" => vec!["pull", "--rebase"],
        other => return Err(format!("unknown git op: {other}")),
    };
    tokio::task::spawn_blocking(move || git::run_op(&repo, &op_args).map_err(|e| e.to_string()))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn git_commit_all(path: String, message: String) -> Result<String, String> {
    let repo = std::path::PathBuf::from(&path);
    tokio::task::spawn_blocking(move || git::commit_all(&repo, &message).map_err(|e| e.to_string()))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn git_branches(path: String) -> Result<Vec<git::BranchInfo>, String> {
    let repo = std::path::PathBuf::from(&path);
    tokio::task::spawn_blocking(move || git::branches(&repo).map_err(|e| e.to_string()))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn git_checkout(path: String, branch: String, create: bool) -> Result<String, String> {
    let repo = std::path::PathBuf::from(&path);
    tokio::task::spawn_blocking(move || {
        git::checkout(&repo, &branch, create).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn git_create_pr(path: String) -> Result<String, String> {
    let repo = std::path::PathBuf::from(&path);
    tokio::task::spawn_blocking(move || git::create_pr(&repo).map_err(|e| e.to_string()))
        .await
        .map_err(|e| e.to_string())?
}

// ---------- Worktrees ----------

#[tauri::command]
async fn list_worktrees(path: String) -> Result<Vec<git::WorktreeInfo>, String> {
    git::list_worktrees(&std::path::PathBuf::from(&path)).map_err(|e| e.to_string())
}

#[tauri::command]
async fn create_worktree(path: String, branch: String) -> Result<String, String> {
    tokio::task::spawn_blocking(move || {
        // Block on the async trait via a current-thread runtime is overkill; call sync git path.
        let repo = std::path::PathBuf::from(&path);
        let out = std::process::Command::new("git")
            .args([
                "worktree",
                "add",
                "-b",
                &branch,
                &format!("../{branch}"),
                "HEAD",
            ])
            .current_dir(&repo)
            .output()
            .map_err(|e| e.to_string())?;
        if !out.status.success() {
            return Err(String::from_utf8_lossy(&out.stderr).to_string());
        }
        Ok(format!("../{branch}"))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn remove_worktree(path: String, branch: String) -> Result<(), String> {
    let repo = std::path::PathBuf::from(&path);
    let trees = git::list_worktrees(&repo).map_err(|e| e.to_string())?;
    if let Some(t) = trees.iter().find(|t| t.branch == branch) {
        let out = std::process::Command::new("git")
            .args(["worktree", "remove", "--force", &t.path])
            .current_dir(&repo)
            .output()
            .map_err(|e| e.to_string())?;
        if !out.status.success() {
            return Err(String::from_utf8_lossy(&out.stderr).to_string());
        }
    }
    let _ = std::process::Command::new("git")
        .args(["branch", "-D", &branch])
        .current_dir(&repo)
        .output();
    Ok(())
}

// ---------- Sessions (pty) ----------

#[tauri::command]
async fn list_sessions(state: State<'_, AppState>) -> Result<Vec<procs::AgentSession>, String> {
    Ok(state.procs.list())
}

#[tauri::command]
async fn spawn_agent(
    app: AppHandle,
    state: State<'_, AppState>,
    cli: String,
    cwd: String,
    args: Vec<String>,
    goal: Option<String>,
) -> Result<u64, String> {
    // If no explicit goal, derive a title from the first positional prompt arg.
    let goal = goal.or_else(|| {
        args.iter()
            .find(|a| !a.starts_with('-'))
            .map(|a| summarize_goal(a))
    });
    // Per-agent default mode (e.g. vibe → --approval-policy smart-approve).
    let cfg = config::load_config().unwrap_or_default();
    let mut args = {
        let mut v = agent_mode_args(&cfg, &cli, &args);
        v.extend(args);
        v
    };
    let _ = &mut args;
    record_history(&state.db, &cli, &cwd, goal.as_deref());
    state
        .procs
        .spawn_with_goal(app, &cli, &cwd, &args, goal)
        .map_err(|e| e.to_string())
}

/// First meaningful line of a prompt, trimmed to ~80 chars, as a session title.
fn summarize_goal(text: &str) -> String {
    let line = text
        .lines()
        .map(|l| l.trim())
        .find(|l| !l.is_empty())
        .unwrap_or("");
    let mut s: String = line.chars().take(80).collect();
    if line.chars().count() > 80 {
        s.push('…');
    }
    s
}

#[tauri::command]
async fn rename_session(
    state: State<'_, AppState>,
    id: u64,
    title: Option<String>,
) -> Result<(), String> {
    state.procs.set_goal(id, title).map_err(|e| e.to_string())
}

#[tauri::command]
async fn session_write(state: State<'_, AppState>, id: u64, data: String) -> Result<(), String> {
    state.procs.write(id, &data).map_err(|e| e.to_string())
}

/// Buffered output of a session (replayed by a terminal when it (re)attaches,
/// e.g. after "Go into" or switching Focus tabs).
#[tauri::command]
async fn session_output(
    state: State<'_, AppState>,
    id: u64,
) -> Result<Option<procs::SessionOutput>, String> {
    Ok(state.procs.output_snapshot(id))
}

#[tauri::command]
async fn session_resize(
    state: State<'_, AppState>,
    id: u64,
    rows: u16,
    cols: u16,
) -> Result<(), String> {
    state
        .procs
        .resize(id, rows, cols)
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn kill_session(state: State<'_, AppState>, id: u64) -> Result<(), String> {
    state.procs.kill(id).map_err(|e| e.to_string())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct HistoryEntry {
    cli: String,
    cwd: String,
    goal: Option<String>,
    started_at: i64,
}

/// Append a spawned session to the persistent history (capped, newest last).
fn record_history(db: &db::Db, cli: &str, cwd: &str, goal: Option<&str>) {
    // Only agent CLIs can be resumed; plain shells are noise in the history.
    if !matches!(cli, "claude" | "vibe" | "codex" | "gemini" | "opencode") {
        return;
    }
    let mut list: Vec<HistoryEntry> = db
        .get_kv("session_history")
        .ok()
        .flatten()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default();
    list.push(HistoryEntry {
        cli: cli.to_string(),
        cwd: cwd.to_string(),
        goal: goal.map(|s| s.to_string()),
        started_at: chrono::Utc::now().timestamp(),
    });
    if list.len() > 200 {
        list = list.split_off(list.len() - 200);
    }
    if let Ok(raw) = serde_json::to_string(&list) {
        let _ = db.set_kv("session_history", &raw);
    }
}

/// Past sessions for a project (newest first), for the Sessions → History /
/// Reopen / Fork menu.
#[tauri::command]
async fn session_history(
    state: State<'_, AppState>,
    cwd: String,
) -> Result<Vec<HistoryEntry>, String> {
    let mut list: Vec<HistoryEntry> = state
        .db
        .get_kv("session_history")
        .map_err(|e| e.to_string())?
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default();
    list.retain(|h| h.cwd == cwd || h.cwd.starts_with(&format!("{cwd}/")));
    list.reverse();
    Ok(list)
}

/// Mode/permission flags for `cli` from `config.agent_modes`, unless the
/// caller already passed the same mode flag (explicit override wins).
fn agent_mode_args(cfg: &config::HarborConfig, cli: &str, args: &[String]) -> Vec<String> {
    let Some(mode) = config::mode_for_agent(cfg, cli) else {
        return Vec::new();
    };
    let flags = config::agent_mode_args(cfg, cli, Some(mode.as_str()));
    // If the caller's own args already specify a policy/mode, don't add ours.
    let dup = flags.iter().any(|f| {
        f.starts_with("--")
            && args
                .iter()
                .any(|a| a == f || a.starts_with(&format!("{f}=")))
    });
    if dup {
        Vec::new()
    } else {
        flags
    }
}

/// Resume (or fork) the most recent agent conversation in `cwd`.
/// Reopen uses `<cli> --continue`; fork adds `--fork-session` (claude only —
/// vibe falls back to a plain continue).
#[tauri::command]
async fn resume_session(
    app: AppHandle,
    state: State<'_, AppState>,
    cli: String,
    cwd: String,
    fork: bool,
) -> Result<u64, String> {
    let path = std::path::Path::new(&cwd);
    if !path.is_dir() {
        return Err(format!("not a directory: {cwd}"));
    }
    let cfg = config::load_config().unwrap_or_default();
    let mut args: Vec<String> = vec!["--continue".into()];
    if fork && cli.contains("claude") {
        args.push("--fork-session".into());
    }
    // Per-agent default mode applies to resumed sessions too.
    let args = {
        let mut v = agent_mode_args(&cfg, &cli, &args);
        v.extend(args);
        v
    };
    let goal = Some(if fork {
        format!("fork of last {cli}")
    } else {
        format!("resumed {cli}")
    });
    record_history(&state.db, &cli, &cwd, goal.as_deref());
    state
        .procs
        .spawn_with_goal(app, &cli, &cwd, &args, goal)
        .map_err(|e| e.to_string())
}

// ---------- Open in external apps ----------

#[tauri::command]
async fn open_in_terminal(path: String) -> Result<(), String> {
    // macOS: open Terminal.app at the directory.
    let script = format!(
        "tell application \"Terminal\" to do script \"cd {}\"",
        path.replace('"', "\\\"")
    );
    let out = std::process::Command::new("osascript")
        .args(["-e", &script])
        .output()
        .map_err(|e| e.to_string())?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).to_string());
    }
    Ok(())
}

#[tauri::command]
async fn open_in_editor(path: String, editor: Option<String>) -> Result<(), String> {
    let editor = editor.unwrap_or_else(|| "code".to_string());
    let out = std::process::Command::new(&editor)
        .arg(&path)
        .spawn()
        .map_err(|e| format!("spawn {editor}: {e}"))?;
    drop(out);
    Ok(())
}

// ---------- Config / settings ----------

#[tauri::command]
async fn get_config_text() -> Result<String, String> {
    config::config_text().map_err(|e| e.to_string())
}

#[tauri::command]
async fn save_config_text(text: String) -> Result<(), String> {
    config::save_config_text(&text).map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_config() -> Result<config::HarborConfig, String> {
    config::load_config().map_err(|e| e.to_string())
}

/// Normalize a picked absolute path to a `~/...` key when it's under the home dir,
/// so it merges with the default roots instead of duplicating them.
fn normalize_root_key(path: &str) -> String {
    if let Some(home) = dirs::home_dir() {
        if let Ok(rel) = std::path::Path::new(path).strip_prefix(&home) {
            return format!("~/{}", rel.display());
        }
    }
    path.to_string()
}

#[tauri::command]
async fn set_root(
    path: String,
    tracker: Option<String>,
    agent: Option<String>,
    args: Option<String>,
) -> Result<(), String> {
    let key = normalize_root_key(&path);
    let mut cfg = config::load_config().map_err(|e| e.to_string())?;
    let mut rc = cfg.roots.remove(&key).unwrap_or_default();
    rc.tracker = tracker.filter(|s| !s.is_empty());
    rc.agent = agent.filter(|s| !s.is_empty());
    rc.args = args.map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
    cfg.roots.insert(key, rc);
    config::save_config(&cfg).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
async fn remove_root(path: String) -> Result<(), String> {
    let key = normalize_root_key(&path);
    let mut cfg = config::load_config().map_err(|e| e.to_string())?;
    cfg.roots.remove(&key);
    config::save_config(&cfg).map_err(|e| e.to_string())
}

/// Rescan now and update the cache — called after config edits so the UI
/// reflects a new root immediately instead of waiting for the watcher tick.
#[tauri::command]
async fn rescan(state: State<'_, AppState>) -> Result<indexer::ScanResult, String> {
    let result = indexer::scan_roots().map_err(|e| e.to_string())?;
    for p in &result.projects {
        let _ = state.db.upsert_project(p);
    }
    state
        .db
        .prune_missing(
            &result
                .projects
                .iter()
                .map(|p| p.path.clone())
                .collect::<Vec<_>>(),
        )
        .map_err(|e| e.to_string())?;
    Ok(result)
}

// ---------- Planning / bookmarks ----------

/// Return the config root key (`~/repos`, `~/code`, ...) that contains `path`.
fn root_key_for(path: &str) -> Option<String> {
    let cfg = config::load_config().ok()?;
    let target = std::path::Path::new(path);
    cfg.roots
        .keys()
        .find(|key| {
            config::expand_root(key)
                .map(|root| target.starts_with(&root))
                .unwrap_or(false)
        })
        .cloned()
}

/// String of the planning-mode system instruction prepended to the user prompt.
fn planning_prompt(repo_path: &str, prompt: &str, ticket: Option<&str>) -> String {
    let mut s = String::new();
    s.push_str("You are in PLANNING MODE for the repository at ");
    s.push_str(repo_path);
    s.push_str(".\nDo NOT edit files or run destructive commands. Read the code as needed, then produce a concrete, ordered implementation plan: affected files, approach, risks, and open questions.\n");
    if let Some(t) = ticket {
        s.push_str(&format!("Ticket: {t}\n"));
    }
    s.push_str("\nUser request:\n");
    s.push_str(prompt);
    s
}

#[derive(serde::Serialize)]
struct AgentTaskResult {
    session_id: u64,
    agent: String,
    cwd: String,
    prompt: String,
}

/// Owned repo state summarised for an agent prompt (dirty / ahead / behind / branch / changed files).
fn repo_state_summary(repo: &std::path::Path, info: &git::ProjectInfo) -> String {
    let mut lines: Vec<String> = Vec::new();
    lines.push(format!(
        "branch: {}",
        info.branch
            .clone()
            .unwrap_or_else(|| "(detached / unknown)".into())
    ));
    if info.dirty {
        // List the changed paths so the agent knows exactly what is uncommitted.
        if let Ok(status) = git::run_op(repo, &["status", "--porcelain"]) {
            let files: Vec<&str> = status.lines().filter(|l| !l.trim().is_empty()).collect();
            if !files.is_empty() {
                lines.push(format!("dirty: {} changed file(s):", files.len()));
                for f in files.iter().take(40) {
                    lines.push(format!("  {f}"));
                }
            } else {
                lines.push("dirty: yes".into());
            }
        } else {
            lines.push("dirty: yes".into());
        }
    } else {
        lines.push("working tree: clean".into());
    }
    if info.ahead > 0 {
        lines.push(format!("ahead of upstream by {} commit(s)", info.ahead));
    }
    if info.behind > 0 {
        lines.push(format!("behind upstream by {} commit(s)", info.behind));
    }
    if let Some(c) = &info.last_commit {
        lines.push(format!("last commit: {c}"));
    }
    lines.join("\n")
}

/// Spawn an interactive agent session in `cwd` with a task prompt. The
/// configured per-folder agent CLI is used (plus its extra CLI args).
/// `kind` selects the task:
///   - "ask":          ask the user clarifying questions about the repo state and what to do next
///   - "decide":       decide and clean up the repo state itself (no questions, act)
#[tauri::command]
async fn agent_task(
    app: AppHandle,
    state: State<'_, AppState>,
    cwd: String,
    kind: String,
    root_key: Option<String>,
    context: Option<String>,
) -> Result<AgentTaskResult, String> {
    let repo = std::path::PathBuf::from(&cwd);
    if !repo.is_dir() {
        return Err(format!("not a directory: {cwd}"));
    }
    let cfg = config::load_config().map_err(|e| e.to_string())?;
    let root_key = root_key
        .filter(|k| cfg.roots.contains_key(k))
        .or_else(|| root_key_for(&cwd));
    let agent = root_key
        .as_ref()
        .and_then(|k| cfg.roots.get(k))
        .and_then(|r| r.agent.clone())
        .unwrap_or_else(|| "claude".to_string());

    // When cwd is a workspace folder root (not itself a git repo) — e.g. the
    // worktrees review runs in ~/code — there is no single repo state to
    // summarise; fall back to a plain note and a display name.
    let info = git::scan_project(&repo, &repo).ok();
    let summary = info
        .as_ref()
        .map(|i| repo_state_summary(&repo, i))
        .unwrap_or_else(|| {
            "(not a git repository itself — a folder containing projects)".to_string()
        });
    let display_name = info.as_ref().map(|i| i.name.clone()).unwrap_or_else(|| {
        cwd.trim_end_matches('/')
            .rsplit('/')
            .next()
            .unwrap_or(&cwd)
            .to_string()
    });

    let prompt = match kind.as_str() {
        "ask" => format!(
            "You are helping me tidy up the git repository at {cwd}.\n\nCurrent state:\n{summary}\n\nBefore touching anything, ask me clarifying questions about this state and what you should do next — e.g. whether uncommitted changes are intentional, what a good commit message / split would be, whether to push or pull, and anything else you are unsure about. Then propose a concrete sequence of steps and what to do. Do NOT modify files, commit, push or pull until I confirm."
        ),
        "decide" => format!(
            "You are helping me tidy up the git repository at {cwd}. Decide what to do and clean it up yourself, end to end.\n\nCurrent state:\n{summary}\n\nDo what a careful maintainer would: inspect the uncommitted changes, commit them with sensible message(s) (grouping unrelated changes if appropriate), sync with upstream (pull --rebase / merge only if it is safe — never force-push, never reset or discard my work), push if ahead, and leave the repo in a clean, synced state. Use the repo's conventions and history to pick commit messages. If a change looks like leftover scratch/debug work you are unsure about, make a safe call and explain it in the final summary instead of asking me. Report what you did at the end."
        ),
        "worktrees" => {
            // All worktrees (this repo + the others that share its root, if any),
            // with their branch, dirtiness, whether the branch is merged, and
            // how old the last commit is — enough for the agent to judge.
            let mut rows: Vec<String> = Vec::new();
            let mut list: Vec<(std::path::PathBuf, git::WorktreeInfo)> = Vec::new();
            if let Ok(trees) = git::list_worktrees(&repo) {
                for t in trees {
                    list.push((repo.clone(), t));
                }
            }
            for t in &list {
                let wt = &t.1;
                let wp = std::path::Path::new(&wt.path);
                let is_main = wp == repo.as_path();
                let last = git::run_op(wp, &["log", "-1", "--format=%cr|%s"]).unwrap_or_default();
                let merged = if wt.branch.is_empty() || is_main {
                    String::new()
                } else {
                    // Is the branch fully merged into the main worktree's HEAD?
                    match git::run_op(&repo, &["-C", &repo.to_string_lossy(), "branch", "--merged", "HEAD"]) {
                        Ok(o) if o.lines().any(|l| l.trim().trim_start_matches('*').trim() == wt.branch) => {
                            " [branch merged into current HEAD]".to_string()
                        }
                        _ => String::new(),
                    }
                };
                rows.push(format!(
                    "- {}{} — branch `{}`{}{}{}\n  last commit: {}\n  path: {}",
                    wt.path,
                    if is_main { " (main checkout)" } else { "" },
                    if wt.branch.is_empty() { "(detached)" } else { &wt.branch },
                    if wt.dirty { " — DIRTY (uncommitted changes)" } else { " — clean" },
                    merged,
                    if wt.head.is_empty() { String::new() } else { format!(" — head {}", wt.head) },
                    if last.is_empty() { "(no commits)" } else { &last },
                    wt.path
                ));
            }
            format!(
                "You are helping me tidy up git worktrees across the repositories under {cwd}.\n\nWorktrees found:\n{}\n\nInspect them (branches, whether they still have unmerged commits, last activity, whether anything dirty would be lost). Propose which worktrees to REMOVE (outdated: stale, merged, abandoned) and which to KEEP, with one-line reasons. Then list the exact `git worktree remove <path>` (and `git branch -d <branch>`) commands you would run, per worktree. Do NOT actually remove anything yet — wait for my go-ahead.",
                rows.join("\n")
            )
        }
        "prs" => {
            format!(
                "You are helping me get pull requests merged across the repositories under {cwd}."
            )
        }
        other => return Err(format!("unknown agent task kind: {other}")),
    };
    let mut prompt = prompt;
    if let Some(extra_ctx) = context.as_deref().map(str::trim).filter(|c| !c.is_empty()) {
        if kind == "decide" {
            prompt
                .push_str("\n\nHere are the repositories under this folder that need attention:\n");
            prompt.push_str(extra_ctx);
            prompt.push_str("\n\nGo through each of these repositories, one by one (cd into it): inspect the uncommitted changes / ahead / behind state and clean it up the same careful way — commit with sensible message(s), sync with upstream if safe (never force-push, never reset or discard work), push if ahead — and leave it clean and synced. Skip any repository that is already clean and in sync. Report what you did per repository at the end.");
        } else if kind == "prs" {
            prompt.push_str("\n\nPull requests to fix:\n");
            prompt.push_str(extra_ctx);
            prompt.push_str(prs::FIX_PRS_GUIDANCE);
        } else {
            prompt.push_str("\n\nContext from Harbor (worktrees across all projects):\n");
            prompt.push_str(extra_ctx);
            prompt.push_str("\n\nInspect the actual repositories/worktrees before deciding. Propose which to REMOVE (outdated) and which to KEEP, with one-line reasons, and list the exact commands per worktree. Do not remove anything yet — wait for my go-ahead.");
        }
    }

    let extra: Vec<String> = root_key
        .as_ref()
        .and_then(|k| cfg.roots.get(k))
        .and_then(|r| r.args.clone())
        .map(|a| a.split_whitespace().map(|s| s.to_string()).collect())
        .unwrap_or_default();
    let mut args: Vec<String> = extra;
    // Per-agent default mode unless the folder's extra args override it.
    {
        let mode_flags = agent_mode_args(&cfg, &agent, &args);
        if !mode_flags.is_empty() {
            let mut v = mode_flags;
            v.extend(args);
            args = v;
        }
    }
    // Take the prompt from stdin? No: interactive agent CLIs accept it as a positional arg.
    args.push(prompt.clone());
    let goal = Some(match kind.as_str() {
        "ask" => format!("ask agent about {}", display_name),
        "decide" => format!("clean up {}", display_name),
        "worktrees" => format!("which worktrees to remove ({})", display_name),
        "prs" => format!("fix pull requests ({})", display_name),
        _ => format!("agent task ({})", display_name),
    });
    record_history(&state.db, &agent, &cwd, goal.as_deref());
    let session_id = state
        .procs
        .spawn_with_goal(app, &agent, &cwd, &args, goal)
        .map_err(|e| e.to_string())?;

    Ok(AgentTaskResult {
        session_id,
        agent,
        cwd,
        prompt,
    })
}

#[derive(serde::Serialize)]
struct PlanWorkResult {
    session_id: u64,
    agent: String,
    cwd: String,
    prompt: String,
}

/// Start a planning session: spawn the root's configured agent CLI in the
/// project directory with a planning-mode prompt. The interactive session
/// shows up in the Transcript tab (session://output/<id>).
#[tauri::command]
async fn plan_work(
    app: AppHandle,
    state: State<'_, AppState>,
    repo_path: String,
    prompt: String,
    ticket: Option<String>,
    root_key: Option<String>,
) -> Result<PlanWorkResult, String> {
    let path = std::path::Path::new(&repo_path);
    if !path.is_dir() {
        return Err(format!("not a directory: {repo_path}"));
    }
    let cfg = config::load_config().map_err(|e| e.to_string())?;
    // Ticket flow passes the root key explicitly: the planning session runs in
    // a worktree, which sits outside the configured root directory.
    let root_key = root_key
        .filter(|k| cfg.roots.contains_key(k))
        .or_else(|| root_key_for(&repo_path));
    let agent = root_key
        .as_ref()
        .and_then(|k| cfg.roots.get(k))
        .and_then(|r| r.agent.clone())
        .unwrap_or_else(|| "claude".to_string());

    let full_prompt = planning_prompt(&repo_path, &prompt, ticket.as_deref());
    // Interactive agent CLIs take the initial prompt as a positional arg.
    // Per-folder extra CLI args (e.g. `--model opus`) go before the prompt.
    let extra: Vec<String> = root_key
        .as_ref()
        .and_then(|k| cfg.roots.get(k))
        .and_then(|r| r.args.clone())
        .map(|a| a.split_whitespace().map(|s| s.to_string()).collect())
        .unwrap_or_default();
    let mut args: Vec<String> = extra;
    {
        let mode_flags = agent_mode_args(&cfg, &agent, &args);
        if !mode_flags.is_empty() {
            let mut v = mode_flags;
            v.extend(args);
            args = v;
        }
    }
    args.push(full_prompt.clone());
    let goal = Some(summarize_goal(&prompt));
    record_history(&state.db, &agent, &repo_path, goal.as_deref());
    let session_id = state
        .procs
        .spawn_with_goal(app, &agent, &repo_path, &args, goal)
        .map_err(|e| e.to_string())?;
    Ok(PlanWorkResult {
        session_id,
        agent,
        cwd: repo_path,
        prompt: full_prompt,
    })
}

#[tauri::command]
async fn get_bookmarks(state: State<'_, AppState>) -> Result<Vec<String>, String> {
    let raw = state
        .db
        .get_kv("bookmarks")
        .map_err(|e| e.to_string())?
        .unwrap_or_else(|| "[]".to_string());
    Ok(serde_json::from_str(&raw).unwrap_or_default())
}

#[tauri::command]
async fn set_bookmarks(state: State<'_, AppState>, paths: Vec<String>) -> Result<(), String> {
    let raw = serde_json::to_string(&paths).map_err(|e| e.to_string())?;
    state
        .db
        .set_kv("bookmarks", &raw)
        .map_err(|e| e.to_string())?;
    Ok(())
}

// ---------- Boards ----------

/// Boards from the swrm integration. Returns an empty list unless the user
/// enabled the (optional, off-by-default) `integrations.swrm` setting.
#[tauri::command]
async fn list_boards() -> Result<Vec<adapters::SwrmBoard>, String> {
    let cfg = config::load_config().unwrap_or_default();
    if !cfg.integrations.swrm {
        return Ok(Vec::new());
    }
    let adapter = adapters::SwrmBoardAdapter::default();
    adapter.boards().await.map_err(|e| e.to_string())
}

/// Toggle an optional integration in config.toml (`integrations.<name>`).
#[derive(serde::Serialize)]
struct AgentModeOption {
    value: String,
    label: String,
}

#[derive(serde::Serialize)]
struct AgentModesInfo {
    agent: String,
    choices: Vec<AgentModeOption>,
    /// User-defined modes for this agent (name + raw CLI args).
    custom: Vec<config::AgentModeDef>,
}

/// Mode choices per coding agent (for the Settings UI): the built-in list
/// (default first) plus any user-defined modes for that agent.
#[tauri::command]
async fn agent_mode_choices() -> Result<Vec<AgentModesInfo>, String> {
    let cfg = config::load_config().map_err(|e| e.to_string())?;
    Ok(config::agent_list(&cfg)
        .into_iter()
        .map(|agent| {
            let choices = config::mode_choices_for(&cfg, &agent)
                .into_iter()
                .map(|(value, label)| AgentModeOption { value, label })
                .collect();
            let custom = config::custom_modes(&cfg, &agent);
            AgentModesInfo {
                agent,
                choices,
                custom,
            }
        })
        .collect())
}

/// Add an agent from the extended CLI catalog (awesome-cli-coding-agents) to
/// the Agent modes list / folder agent pickers.
#[tauri::command]
async fn add_extra_agent(agent: String) -> Result<(), String> {
    let a = config::agent_base(&agent);
    if a.is_empty() {
        return Err("agent name is required".into());
    }
    let mut cfg = config::load_config().map_err(|e| e.to_string())?;
    if !config::DEFAULT_AGENTS.contains(&a.as_str()) && !cfg.extra_agents.contains(&a) {
        cfg.extra_agents.push(a);
    }
    config::save_config(&cfg).map_err(|e| e.to_string())
}

/// Remove an extra agent (back to the 8 defaults).
#[tauri::command]
async fn remove_extra_agent(agent: String) -> Result<(), String> {
    let a = config::agent_base(&agent);
    let mut cfg = config::load_config().map_err(|e| e.to_string())?;
    cfg.extra_agents.retain(|x| x != &a);
    config::save_config(&cfg).map_err(|e| e.to_string())
}

/// Set the default mode for a coding agent (`None`/"" → its own default).
#[tauri::command]
async fn set_agent_mode(agent: String, mode: Option<String>) -> Result<(), String> {
    let mut cfg = config::load_config().map_err(|e| e.to_string())?;
    // `None`/"" → keep the key with an empty value, meaning "the agent's own
    // default" (no mode flag). (A missing key would fall back to built-ins.)
    let v = mode.map(|m| m.trim().to_string()).unwrap_or_default();
    cfg.agent_modes.insert(agent, v);
    config::save_config(&cfg).map_err(|e| e.to_string())
}

/// Add (or replace) a user-defined mode for a coding agent: a `name` shown in
/// Settings and the raw CLI `args` passed to the agent when that mode is on.
#[tauri::command]
async fn add_agent_mode(agent: String, name: String, args: String) -> Result<(), String> {
    let name = name.trim().to_string();
    if name.is_empty() {
        return Err("mode name is required".into());
    }
    let base = config::agent_base(&agent);
    let mut cfg = config::load_config().map_err(|e| e.to_string())?;
    let list = cfg.agent_modes_custom.entry(base).or_default();
    if let Some(existing) = list.iter_mut().find(|m| m.name == name) {
        existing.args = args.trim().to_string();
    } else {
        list.push(config::AgentModeDef {
            name,
            args: args.trim().to_string(),
        });
    }
    config::save_config(&cfg).map_err(|e| e.to_string())
}

/// Remove a user-defined mode. If it was the selected mode for that agent,
/// fall back to the agent's own default.
#[tauri::command]
async fn remove_agent_mode(agent: String, name: String) -> Result<(), String> {
    let base = config::agent_base(&agent);
    let mut cfg = config::load_config().map_err(|e| e.to_string())?;
    if let Some(list) = cfg.agent_modes_custom.get_mut(&base) {
        list.retain(|m| m.name != name);
        if list.is_empty() {
            cfg.agent_modes_custom.remove(&base);
        }
    }
    if cfg.agent_modes.get(&base).map(String::as_str) == Some(name.as_str()) {
        cfg.agent_modes.insert(base, String::new());
    }
    config::save_config(&cfg).map_err(|e| e.to_string())
}

#[tauri::command]
async fn set_integration(name: String, enabled: bool) -> Result<(), String> {
    let mut cfg = config::load_config().map_err(|e| e.to_string())?;
    match name.as_str() {
        "swrm" => cfg.integrations.swrm = enabled,
        other => return Err(format!("unknown integration: {other}")),
    }
    config::save_config(&cfg).map_err(|e| e.to_string())
}

/// All extra worktrees (one entry per non-main worktree) across every project
/// known to the DB. `project` is the owning repo path, `project_name` its name.
#[derive(Debug, Clone, Serialize)]
struct WorktreeOverview {
    project: String,
    project_name: String,
    path: String,
    branch: String,
    dirty: bool,
    /// Unix seconds of the most recent known activity (fs mtime or HEAD commit).
    last_active: i64,
}

/// Best-effort "last activity" timestamp (unix seconds) for a worktree dir:
/// the newest of the directory's own mtime, its top-level entries (depth 2,
/// skipping `.git`), and the HEAD commit time. A freshly created worktree
/// reports ~now even if its branch points at an old commit.
fn worktree_last_active(wt: &std::path::Path) -> i64 {
    fn scan(p: &std::path::Path, depth: u8, best: &mut i64) {
        if let Ok(md) = std::fs::metadata(p) {
            if let Ok(m) = md.modified() {
                if let Ok(d) = m.duration_since(std::time::UNIX_EPOCH) {
                    *best = (*best).max(d.as_secs() as i64);
                }
            }
        }
        if depth == 0 || p.is_file() {
            return;
        }
        let Ok(rd) = std::fs::read_dir(p) else {
            return;
        };
        for e in rd.flatten().take(64) {
            let name = e.file_name();
            if name == ".git" || name == "node_modules" || name == "target" {
                continue;
            }
            scan(&e.path(), depth - 1, best);
        }
    }
    let mut best: i64 = 0;
    scan(wt, 2, &mut best);
    // HEAD commit time of this worktree (works if HEAD is a valid commit).
    if let Ok(out) = std::process::Command::new("git")
        .args(["log", "-1", "--format=%ct"])
        .current_dir(wt)
        .output()
    {
        if out.status.success() {
            if let Ok(t) = String::from_utf8_lossy(&out.stdout).trim().parse::<i64>() {
                best = best.max(t);
            }
        }
    }
    best
}

#[tauri::command]
async fn all_worktrees(state: State<'_, AppState>) -> Result<Vec<WorktreeOverview>, String> {
    let projects = state.db.all_projects().map_err(|e| e.to_string())?;
    tokio::task::spawn_blocking(move || {
        let mut out = Vec::new();
        for p in projects {
            let repo = std::path::PathBuf::from(&p.path);
            let Ok(trees) = git::list_worktrees(&repo) else {
                continue;
            };
            for w in trees {
                // Skip the main worktree (the project dir itself) and its
                // canonicalized twin; those aren't "extra" checkouts.
                let wp = std::fs::canonicalize(&w.path)
                    .unwrap_or_else(|_| std::path::PathBuf::from(&w.path));
                let pp = std::fs::canonicalize(&p.path)
                    .unwrap_or_else(|_| std::path::PathBuf::from(&p.path));
                if wp == pp || w.path == p.path {
                    continue;
                }
                // Age is reported so the UI can filter (default: ≥ 14 days old,
                // so recent work is kept for a bit).
                let last_active = worktree_last_active(&wp);
                out.push(WorktreeOverview {
                    project: p.path.clone(),
                    project_name: p.name.clone(),
                    path: wp.to_string_lossy().to_string(),
                    branch: w.branch,
                    dirty: w.dirty,
                    last_active,
                });
            }
        }
        out
    })
    .await
    .map_err(|e| e.to_string())
}

/// Open pull requests across every project (via the GitHub CLI `gh`). Repos
/// without a GitHub remote (or where gh isn't authenticated) are skipped.
#[tauri::command]
async fn list_all_prs(state: State<'_, AppState>) -> Result<Vec<prs::PrInfo>, String> {
    let projects = state.db.all_projects().map_err(|e| e.to_string())?;
    tokio::task::spawn_blocking(move || {
        // Query repos in parallel — each `gh pr list` takes ~0.5–1 s.
        let results: Vec<Result<Vec<prs::PrInfo>, String>> = std::thread::scope(|s| {
            let handles: Vec<_> = projects
                .iter()
                .map(|p| {
                    let path = std::path::PathBuf::from(&p.path);
                    let name = p.name.clone();
                    s.spawn(move || prs::list_prs(&path, &name).map_err(|e| e.to_string()))
                })
                .collect();
            handles
                .into_iter()
                .map(|h| {
                    h.join()
                        .unwrap_or_else(|_| Err("pr list thread panicked".into()))
                })
                .collect()
        });
        let mut out: Vec<prs::PrInfo> = results.into_iter().flatten().flatten().collect();
        // Conflicting first, then bot PRs, then newest activity.
        out.sort_by(|a, b| {
            let rank = |p: &prs::PrInfo| {
                ((p.mergeable == "CONFLICTING") as u8) * 2 + (p.bot.is_some() as u8)
            };
            rank(b)
                .cmp(&rank(a))
                .then_with(|| b.updated_at.cmp(&a.updated_at))
                .then_with(|| a.repo_name.cmp(&b.repo_name))
        });
        out
    })
    .await
    .map_err(|e| e.to_string())
}

/// Squash-merge a pull request (falls back to a merge commit).
#[tauri::command]
async fn merge_pr(path: String, number: u64) -> Result<String, String> {
    let repo = std::path::PathBuf::from(&path);
    tokio::task::spawn_blocking(move || prs::merge_pr(&repo, number).map_err(|e| e.to_string()))
        .await
        .map_err(|e| e.to_string())?
}

/// Full session history across every project, newest first (capped).
#[tauri::command]
async fn all_history(state: State<'_, AppState>) -> Result<Vec<HistoryEntry>, String> {
    let mut list: Vec<HistoryEntry> = state
        .db
        .get_kv("session_history")
        .map_err(|e| e.to_string())?
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default();
    list.reverse();
    list.truncate(200);
    Ok(list)
}

/// Clear the session history (Home → Recent activity → Clear).
#[tauri::command]
async fn clear_history(state: State<'_, AppState>) -> Result<(), String> {
    state
        .db
        .set_kv("session_history", "[]")
        .map_err(|e| e.to_string())
}

/// A user-pinned command for a project (Home → Quick actions).
#[derive(Debug, Clone, Serialize, Deserialize)]
struct CommandPreset {
    id: String,
    project: String,
    label: String,
    command: String,
}

#[tauri::command]
async fn list_presets(state: State<'_, AppState>) -> Result<Vec<CommandPreset>, String> {
    let raw = state
        .db
        .get_kv("presets")
        .map_err(|e| e.to_string())?
        .unwrap_or_else(|| "[]".to_string());
    Ok(serde_json::from_str(&raw).unwrap_or_default())
}

#[tauri::command]
async fn set_presets(
    state: State<'_, AppState>,
    presets: Vec<CommandPreset>,
) -> Result<(), String> {
    let raw = serde_json::to_string(&presets).map_err(|e| e.to_string())?;
    state
        .db
        .set_kv("presets", &raw)
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct SavedSession {
    id: u64,
    cli: String,
    cwd: String,
    goal: Option<String>,
    started_at: i64,
}

#[tauri::command]
async fn get_saved_sessions(state: State<'_, AppState>) -> Result<Vec<SavedSession>, String> {
    let raw = state
        .db
        .get_kv("saved_sessions")
        .map_err(|e| e.to_string())?
        .unwrap_or_else(|| "[]".to_string());
    Ok(serde_json::from_str(&raw).unwrap_or_default())
}

#[tauri::command]
async fn set_saved_sessions(
    state: State<'_, AppState>,
    sessions: Vec<SavedSession>,
) -> Result<(), String> {
    // Cap the history so the kv row doesn't grow without bound.
    let mut sessions = sessions;
    if sessions.len() > 200 {
        sessions.sort_by_key(|s| s.started_at);
        sessions = sessions.split_off(sessions.len() - 200);
    }
    let raw = serde_json::to_string(&sessions).map_err(|e| e.to_string())?;
    state
        .db
        .set_kv("saved_sessions", &raw)
        .map_err(|e| e.to_string())?;
    Ok(())
}

// ---------- Trackers (ticket details) ----------

#[derive(serde::Serialize)]
struct TicketResult {
    tracker: String,
    id: String,
    title: String,
    state: String,
    url: Option<String>,
    body: Option<String>,
    comments: Vec<String>,
}

/// Fetch ticket details via the root's configured tracker.
#[tauri::command]
async fn fetch_ticket(
    repo_path: String,
    number: String,
    root_key: Option<String>,
) -> Result<TicketResult, String> {
    let cfg = config::load_config().map_err(|e| e.to_string())?;
    let root_key = root_key
        .filter(|k| cfg.roots.contains_key(k))
        .or_else(|| root_key_for(&repo_path));
    let tracker_str = root_key
        .as_ref()
        .and_then(|k| cfg.roots.get(k))
        .and_then(|r| r.tracker.clone())
        .unwrap_or_else(|| "github".to_string());
    let kind: adapters::TrackerKind = tracker_str.parse().map_err(|e: String| e)?;
    let team = root_key
        .as_ref()
        .and_then(|k| cfg.roots.get(k))
        .and_then(|r| r.team.clone());
    let repo = std::path::PathBuf::from(&repo_path);
    let id = number.clone();
    let team2 = team.clone();
    let issue = tokio::task::spawn_blocking(move || {
        adapters::tracker::fetch_issue_with(kind, &repo, &id, team2.as_deref())
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())?;
    Ok(TicketResult {
        tracker: tracker_str,
        id: issue.id,
        title: issue.title,
        state: issue.state,
        url: issue.url,
        body: issue.body,
        comments: issue.comments,
    })
}

// ---------- Begin work ----------

#[tauri::command]
async fn begin_work_plan(
    repo_path: String,
    number: String,
) -> Result<begin_work::BeginWorkResult, String> {
    begin_work::run(&repo_path, &number).map_err(|e| e.to_string())
}

// ---------- App setup ----------

/// Debug helper for `examples/scan.rs`.
pub fn debug_scan() -> Result<usize, String> {
    let r = indexer::scan_roots().map_err(|e| e.to_string())?;
    Ok(r.projects.len())
}

pub fn run() {
    /// Set the macOS dock icon to the Harbor anchor in dev too (in a bundled
    /// release the .icns from tauri.conf.json is used automatically).
    #[cfg(target_os = "macos")]
    fn set_dock_icon() {
        use objc2::AllocAnyThread;
        use objc2_app_kit::{NSApplication, NSImage};
        use objc2_foundation::{MainThreadMarker, NSData};
        static ICON: &[u8] = include_bytes!("../icons/128x128@2x.png");
        let Some(mtm) = MainThreadMarker::new() else {
            return;
        };
        unsafe {
            let data = NSData::dataWithBytes_length(ICON.as_ptr() as *const _, ICON.len());
            if let Some(image) = NSImage::initWithData(NSImage::alloc(), &data) {
                let app = NSApplication::sharedApplication(mtm);
                app.setApplicationIconImage(Some(&image));
            }
        }
    }

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            #[cfg(target_os = "macos")]
            set_dock_icon();
            // Maximize after creation. On macOS, maximizing programmatically
            // leaves WKWebView's CSS viewport at the pre-maximize size (the
            // page lays out in a narrow strip until the user resizes by hand).
            // A 1px nudge forces AppKit to re-layout the web view.
            if let Some(w) = app.get_webview_window("main") {
                // Fill the monitor's work area (below the macOS menu bar)
                // instead of `maximize()`: zoom state persists across runs,
                // so maximize can toggle a previously-zoomed window back down.
                if let Ok(Some(mon)) = w.current_monitor() {
                    let scale = mon.scale_factor();
                    let pos = mon.position();
                    let size = mon.size();
                    // Menu bar is 30pt on this Mac; clamp to a sane range.
                    let top = (30.0 * scale).min(size.height as f64 * 0.1) as i32;
                    let _ = w.set_position(tauri::PhysicalPosition::new(pos.x, pos.y + top));
                    let _ = w.set_size(tauri::PhysicalSize::new(
                        size.width,
                        size.height.saturating_sub(top as u32),
                    ));
                    // Nudge so the webview re-lays-out at the new size (WKWebView
                    // otherwise keeps the pre-resize CSS viewport).
                    std::thread::sleep(std::time::Duration::from_millis(120));
                    let _ = w.set_size(tauri::PhysicalSize::new(
                        size.width - 1,
                        size.height.saturating_sub(top as u32),
                    ));
                    std::thread::sleep(std::time::Duration::from_millis(40));
                    let _ = w.set_size(tauri::PhysicalSize::new(
                        size.width,
                        size.height.saturating_sub(top as u32),
                    ));
                }
            }

            let db = Arc::new(db::Db::open().expect("open harbor.db"));
            let procs: SharedProcs = Arc::new(procs::Procs::new());

            app.manage(AppState {
                db: db.clone(),
                procs: procs.clone(),
            });

            // Background watcher → rescan → emit `projects://updated`.
            // The watcher reconciles against config on every tick so roots added
            // or removed in Settings take effect without an app restart.
            let handle = app.handle().clone();
            let db_watcher = db.clone();
            std::thread::spawn(move || {
                let (tx, rx) = std::sync::mpsc::channel::<()>();
                let mut watcher = match indexer::RootsWatcher::new(tx) {
                    Ok((w, _)) => Some(w),
                    Err(e) => {
                        eprintln!("[harbor] watcher init failed: {e}");
                        None
                    }
                };
                let mut last = std::time::Instant::now() - Duration::from_secs(10);
                loop {
                    // Ok(tick) or a timeout both mean "time to reconcile/rescan";
                    // Disconnected means the sender is gone → stop the thread.
                    if let Err(std::sync::mpsc::RecvTimeoutError::Disconnected) =
                        rx.recv_timeout(Duration::from_secs(2))
                    {
                        break;
                    }
                    // Pick up runtime config changes (new/removed roots).
                    let reconciled = watcher.as_mut().map(|w| w.reconcile()).unwrap_or(false);
                    if reconciled {
                        last = std::time::Instant::now() - Duration::from_secs(10);
                    }
                    if last.elapsed() >= Duration::from_secs(3) {
                        last = std::time::Instant::now();
                        if let Ok(result) = indexer::scan_roots() {
                            for p in &result.projects {
                                let _ = db_watcher.upsert_project(p);
                            }
                            db_watcher
                                .prune_missing(
                                    &result
                                        .projects
                                        .iter()
                                        .map(|p| p.path.clone())
                                        .collect::<Vec<_>>(),
                                )
                                .ok();
                            let _ = handle.emit("projects://updated", &result.projects);
                        }
                    }
                }
            });

            // Initial scan → emit.
            if let Ok(result) = indexer::scan_roots() {
                for p in &result.projects {
                    let _ = db.upsert_project(p);
                }
                let _ = app.emit("projects://scanned", &result);
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            scan_projects,
            rescan,
            list_cached_projects,
            refresh_project,
            project_log,
            list_worktrees,
            create_worktree,
            remove_worktree,
            list_sessions,
            spawn_agent,
            session_write,
            session_output,
            session_resize,
            kill_session,
            session_history,
            resume_session,
            open_in_terminal,
            open_in_editor,
            get_config_text,
            save_config_text,
            get_config,
            set_root,
            remove_root,
            list_boards,
            set_integration,
            fetch_ticket,
            git_op,
            git_commit_all,
            git_branches,
            git_checkout,
            git_create_pr,
            begin_work_plan,
            plan_work,
            agent_task,
            agent_mode_choices,
            set_agent_mode,
            add_agent_mode,
            remove_agent_mode,
            add_extra_agent,
            remove_extra_agent,
            get_bookmarks,
            set_bookmarks,
            repo_diff,
            file_diff,
            rename_session,
            get_saved_sessions,
            set_saved_sessions,
            all_worktrees,
            all_history,
            clear_history,
            list_all_prs,
            merge_pr,
            list_presets,
            set_presets,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Harbor");
}

#[cfg(test)]
mod wt_age_tests {
    use super::*;
    #[test]
    fn recent_worktree_detected_as_fresh() {
        let dir = std::env::temp_dir().join(format!("harbor-wt-age-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let t = worktree_last_active(&dir);
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_secs() as i64;
        assert!(
            now - t < 60,
            "fresh dir should look recent, got {}",
            now - t
        );
        let _ = std::fs::remove_dir_all(&dir);
    }
    #[test]
    fn backdated_worktree_is_old() {
        let out = std::process::Command::new("git")
            .args(["rev-parse", "--git-dir"])
            .current_dir("..")
            .output()
            .unwrap();
        assert!(out.status.success());
        let dir = std::env::temp_dir().join(format!("harbor-wt-old-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("a.txt"), "x").unwrap();
        // Backdate file + dir mtime 30 days.
        let back = std::time::SystemTime::now() - std::time::Duration::from_secs(30 * 86_400);
        for p in [dir.join("a.txt"), dir.clone()] {
            let f = std::fs::File::open(&p).unwrap();
            let times = std::fs::FileTimes::new().set_modified(back);
            f.set_times(times).unwrap();
        }
        let t = worktree_last_active(&dir);
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_secs() as i64;
        assert!(
            now - t > 25 * 86_400,
            "backdated should look old, got {}",
            now - t
        );
        let _ = std::fs::remove_dir_all(&dir);
    }
}
