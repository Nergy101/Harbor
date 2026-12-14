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

use procs::SharedProcs;
use adapters::Board as _;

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
            .args(["worktree", "add", "-b", &branch, &format!("../{branch}"), "HEAD"])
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
) -> Result<u64, String> {
    state
        .procs
        .spawn(app, &cli, &cwd, &args)
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn session_write(state: State<'_, AppState>, id: u64, data: String) -> Result<(), String> {
    state.procs.write(id, &data).map_err(|e| e.to_string())
}

#[tauri::command]
async fn session_resize(state: State<'_, AppState>, id: u64, rows: u16, cols: u16) -> Result<(), String> {
    state.procs.resize(id, rows, cols).map_err(|e| e.to_string())
}

#[tauri::command]
async fn kill_session(state: State<'_, AppState>, id: u64) -> Result<(), String> {
    state.procs.kill(id).map_err(|e| e.to_string())
}

// ---------- Open in external apps ----------

#[tauri::command]
async fn open_in_terminal(path: String) -> Result<(), String> {
    // macOS: open Terminal.app at the directory.
    let script = format!("tell application \"Terminal\" to do script \"cd {}\"", path.replace('"', "\\\""));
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
async fn set_root(path: String, tracker: Option<String>, agent: Option<String>) -> Result<(), String> {
    let key = normalize_root_key(&path);
    let mut cfg = config::load_config().map_err(|e| e.to_string())?;
    let mut rc = cfg.roots.remove(&key).unwrap_or_default();
    rc.tracker = tracker.filter(|s| !s.is_empty());
    rc.agent = agent.filter(|s| !s.is_empty());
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
        .prune_missing(&result.projects.iter().map(|p| p.path.clone()).collect::<Vec<_>>())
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
) -> Result<PlanWorkResult, String> {
    let path = std::path::Path::new(&repo_path);
    if !path.is_dir() {
        return Err(format!("not a directory: {repo_path}"));
    }
    let cfg = config::load_config().map_err(|e| e.to_string())?;
    let root_key = root_key_for(&repo_path);
    let agent = root_key
        .as_ref()
        .and_then(|k| cfg.roots.get(k))
        .and_then(|r| r.agent.clone())
        .unwrap_or_else(|| "claude".to_string());

    let full_prompt = planning_prompt(&repo_path, &prompt, ticket.as_deref());
    // Interactive agent CLIs take the initial prompt as a positional arg.
    // `claude` needs `--print` only for headless; interactive accepts prompt.
    let args: Vec<String> = vec![full_prompt.clone()];
    let session_id = state
        .procs
        .spawn(app, &agent, &repo_path, &args)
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
    state.db.set_kv("bookmarks", &raw).map_err(|e| e.to_string())?;
    Ok(())
}

// ---------- Boards ----------

#[tauri::command]
async fn list_boards() -> Result<Vec<adapters::SwrmBoard>, String> {
    let adapter = adapters::SwrmBoardAdapter::default();
    adapter.boards().await.map_err(|e| e.to_string())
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
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            // Maximize after creation. On macOS, maximizing programmatically
            // leaves WKWebView's CSS viewport at the pre-maximize size (the
            // page lays out in a narrow strip until the user resizes by hand).
            // A 1px nudge forces AppKit to re-layout the web view.
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.maximize();
                std::thread::sleep(std::time::Duration::from_millis(120));
                if let (Ok(size), Ok(scale)) = (w.inner_size(), w.scale_factor()) {
                    let lw = size.width as f64 / scale.max(1.0);
                    let lh = size.height as f64 / scale.max(1.0);
                    if lw > 2.0 && lh > 2.0 {
                        let _ = w.set_size(tauri::LogicalSize::new(lw - 1.0, lh));
                        std::thread::sleep(std::time::Duration::from_millis(40));
                        let _ = w.set_size(tauri::LogicalSize::new(lw, lh));
                    }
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
                    match rx.recv_timeout(Duration::from_secs(2)) {
                        Ok(_) | Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {
                            // Pick up runtime config changes (new/removed roots).
                            let reconciled = watcher
                                .as_mut()
                                .map(|w| w.reconcile())
                                .unwrap_or(false);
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
                                        .prune_missing(&result.projects.iter().map(|p| p.path.clone()).collect::<Vec<_>>())
                                        .ok();
                                    let _ = handle.emit("projects://updated", &result.projects);
                                }
                            }
                        }
                        Err(std::sync::mpsc::RecvTimeoutError::Disconnected) => break,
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
            session_resize,
            kill_session,
            open_in_terminal,
            open_in_editor,
            get_config_text,
            save_config_text,
            get_config,
            set_root,
            remove_root,
            list_boards,
            begin_work_plan,
            plan_work,
            get_bookmarks,
            set_bookmarks,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Harbor");
}
