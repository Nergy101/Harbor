//! Git operations — branch, status, ahead/behind, log, remote.
use anyhow::{Context, Result};
use regex::Regex;
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::process::Command;

#[derive(Debug, Clone, Serialize)]
pub struct ProjectInfo {
    pub path: String,
    pub name: String,
    pub root: String,
    pub remote: Option<String>,
    pub branch: Option<String>,
    pub dirty: bool,
    pub ahead: i64,
    pub behind: i64,
    pub last_commit: Option<String>,
    pub last_commit_ts: Option<i64>,
    pub stack: Option<String>,
}

fn git(dir: &Path, args: &[&str]) -> Result<String> {
    let out = Command::new("git")
        .args(args)
        .current_dir(dir)
        .output()
        .context("spawn git")?;
    if !out.status.success() {
        anyhow::bail!(
            "git {:?} failed: {}",
            args,
            String::from_utf8_lossy(&out.stderr).trim()
        );
    }
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

pub fn detect_stack(dir: &Path) -> Option<String> {
    let candidates = [
        ("package.json", "node"),
        ("Cargo.toml", "rust"),
        ("pyproject.toml", "python"),
        ("go.mod", "go"),
        ("*.csproj", "dotnet"),
        ("Gemfile", "ruby"),
        ("pom.xml", "java"),
        ("build.gradle", "java"),
    ];
    for (file, lang) in candidates {
        if file.contains('*') {
            if let Ok(entries) = std::fs::read_dir(dir) {
                for e in entries.flatten() {
                    if e.file_name().to_string_lossy().ends_with(".csproj") {
                        return Some(lang.to_string());
                    }
                }
            }
        } else if dir.join(file).exists() {
            return Some(lang.to_string());
        }
    }
    None
}

pub fn scan_project(path: &Path, root: &Path) -> Result<ProjectInfo> {
    let name = path
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| path.display().to_string());

    let branch = git(path, &["rev-parse", "--abbrev-ref", "HEAD"]).ok();
    let remote = git(path, &["remote", "get-url", "origin"]).ok();

    // Dirty: any uncommitted changes (untracked included).
    let dirty = git(path, &["status", "--porcelain"])
        .map(|s| !s.is_empty())
        .unwrap_or(false);

    // Ahead/behind vs upstream.
    let (ahead, behind) = match git(path, &["rev-list", "--left-right", "--count", "HEAD...@{upstream}"]) {
        Ok(s) => {
            let parts: Vec<&str> = s.split_whitespace().collect();
            (
                parts.first().and_then(|v| v.parse().ok()).unwrap_or(0),
                parts.get(1).and_then(|v| v.parse().ok()).unwrap_or(0),
            )
        }
        Err(_) => (0, 0),
    };

    // Last commit.
    let last_commit = git(path, &["log", "-1", "--pretty=%h %s"]).ok();
    let last_commit_ts = git(path, &["log", "-1", "--pretty=%ct"])
        .ok()
        .and_then(|s| s.parse().ok());

    let stack = detect_stack(path);

    Ok(ProjectInfo {
        path: path.display().to_string(),
        name,
        root: root.display().to_string(),
        remote,
        branch,
        dirty,
        ahead,
        behind,
        last_commit,
        last_commit_ts,
        stack,
    })
}

/// Refresh a single project's info (used by the watcher loop).
pub fn refresh_project(path: &Path) -> Option<ProjectInfo> {
    let root = find_root_for(path);
    scan_project(path, &root).ok()
}

fn find_root_for(path: &Path) -> PathBuf {
    // Walk up until we hit a configured root; fall back to the project's parent.
    let cfg = crate::config::load_config().unwrap_or_default();
    for key in cfg.roots.keys() {
        if let Some(root) = crate::config::expand_root(key) {
            if path.starts_with(&root) {
                return root;
            }
        }
    }
    path.parent().map(|p| p.to_path_buf()).unwrap_or_else(|| path.to_path_buf())
}

#[derive(Debug, Clone, Serialize)]
pub struct CommitInfo {
    pub hash: String,
    pub short: String,
    pub subject: String,
    pub ts: i64,
}

pub fn recent_log(path: &Path, n: usize) -> Result<Vec<CommitInfo>> {
    let fmt = format!("%H%x1f%h%x1f%s%x1f%ct");
    let out = git(path, &["log", &format!("-n{n}"), &format!("--pretty={fmt}")])?;
    let mut commits = Vec::new();
    for line in out.lines() {
        let parts: Vec<&str> = line.split('\u{1f}').collect();
        if parts.len() >= 4 {
            commits.push(CommitInfo {
                hash: parts[0].into(),
                short: parts[1].into(),
                subject: parts[2].into(),
                ts: parts[3].parse().unwrap_or(0),
            });
        }
    }
    Ok(commits)
}

#[derive(Debug, Clone, Serialize)]
pub struct WorktreeInfo {
    pub path: String,
    pub branch: String,
    pub head: String,
    pub dirty: bool,
}

/// List git worktrees for a repo using `git worktree list --porcelain`.
pub fn list_worktrees(path: &Path) -> Result<Vec<WorktreeInfo>> {
    let out = git(path, &["worktree", "list", "--porcelain"])?;
    let mut trees = Vec::new();
    let mut cur_path = String::new();
    let mut cur_branch = String::new();
    let mut cur_head = String::new();
    let re = Regex::new(r"^branch refs/heads/(.+)$").unwrap();
    for line in out.lines() {
        if let Some(p) = line.strip_prefix("worktree ") {
            if !cur_path.is_empty() {
                let dirty = git(Path::new(&cur_path), &["status", "--porcelain"])
                    .map(|s| !s.is_empty())
                    .unwrap_or(false);
                trees.push(WorktreeInfo {
                    path: cur_path.clone(),
                    branch: cur_branch.clone(),
                    head: cur_head.clone(),
                    dirty,
                });
            }
            cur_path = p.to_string();
            cur_branch.clear();
            cur_head.clear();
        } else if let Some(h) = line.strip_prefix("HEAD ") {
            cur_head = h.to_string();
        } else if let Some(caps) = re.captures(line) {
            cur_branch = caps[1].to_string();
        }
    }
    if !cur_path.is_empty() {
        let dirty = git(Path::new(&cur_path), &["status", "--porcelain"])
            .map(|s| !s.is_empty())
            .unwrap_or(false);
        trees.push(WorktreeInfo {
            path: cur_path,
            branch: cur_branch,
            head: cur_head,
            dirty,
        });
    }
    Ok(trees)
}

pub fn current_branch(path: &Path) -> Option<String> {
    git(path, &["rev-parse", "--abbrev-ref", "HEAD"]).ok()
}

pub fn head_sha(path: &Path) -> Option<String> {
    git(path, &["rev-parse", "HEAD"]).ok()
}

#[derive(Debug, Clone, Serialize)]
pub struct DiffFile {
    pub path: String,
    /// old path when renamed.
    pub old_path: Option<String>,
    /// "added" | "modified" | "deleted" | "renamed" | "copied" | "untracked" | "conflicted" | "typechange"
    pub status: String,
    pub additions: i64,
    pub deletions: i64,
    /// true when the diff is not against the index (untracked file, shown whole).
    pub untracked: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct DiffHunk {
    pub header: String,
    pub lines: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct FileDiff {
    pub path: String,
    pub hunks: Vec<DiffHunk>,
}

#[derive(Debug, Clone, Serialize)]
pub struct RepoDiff {
    pub base: String,
    pub base_sha: Option<String>,
    pub files: Vec<DiffFile>,
    pub error: Option<String>,
}

/// Resolve the merge-base of a branch against a mainline branch. `None` when
/// the repo has no such branch or no merge base (e.g. unrelated histories).
fn default_base(path: &Path) -> Option<(String, String)> {
    for cand in ["origin/main", "origin/master", "main", "master"] {
        if let Some(sha) = git(path, &["merge-base", cand, "HEAD"]).ok() {
            if !sha.is_empty() {
                return Some((cand.to_string(), sha));
            }
        }
    }
    None
}

/// Parse `git diff --numstat -z` output: `<add>\t<del>\t<path>\0` or for
/// renames `<add>\t<del>\t\0<old>\0<new>\0`.
fn parse_numstat(out: &str) -> Vec<(Option<String>, String, i64, i64)> {
    let mut res = Vec::new();
    let mut it = out.split('\0');
    while let Some(head) = it.next() {
        if head.is_empty() {
            continue;
        }
        let mut parts = head.splitn(3, '\t');
        let a = parts.next().unwrap_or("-");
        let d = parts.next().unwrap_or("-");
        let p = parts.next().unwrap_or("");
        let add = a.parse().unwrap_or(0);
        let del = d.parse().unwrap_or(0);
        if p.is_empty() {
            // rename: next two NUL fields are old, new
            let old = it.next().unwrap_or("").to_string();
            let new = it.next().unwrap_or("").to_string();
            res.push((Some(old), new, add, del));
        } else {
            res.push((None, p.to_string(), add, del));
        }
    }
    res
}

fn parse_name_status(out: &str) -> Vec<(String, String, Option<String>)> {
    // Records separated by NUL; rename/copy records have 3 fields (extra old path).
    let mut res = Vec::new();
    let mut it = out.split('\0').peekable();
    while let Some(st) = it.next() {
        if st.is_empty() {
            continue;
        }
        let code = st.chars().next().unwrap_or('M');
        let status = match code {
            'A' => "added",
            'D' => "deleted",
            'R' => "renamed",
            'C' => "copied",
            'U' => "conflicted",
            'T' => "typechange",
            _ => "modified",
        };
        let p1 = it.next().unwrap_or("").to_string();
        if code == 'R' || code == 'C' {
            let p2 = it.next().unwrap_or("").to_string();
            res.push((p2, status.to_string(), Some(p1)));
        } else {
            res.push((p1, status.to_string(), None));
        }
    }
    res
}

/// Working tree diff of the repo: uncommitted changes (tracked, vs HEAD so
/// staged + unstaged show together) plus untracked files; and when the branch
/// has diverged from a mainline branch, the committed branch changes as well.
/// `base` overrides the base ref ("HEAD" = working tree only).
pub fn repo_diff(path: &Path, base: Option<&str>) -> RepoDiff {
    let head = head_sha(path);
    let (base_label, base_sha) = match base {
        Some(b) if b.is_empty() || b == "HEAD" => ("HEAD".to_string(), head.clone()),
        Some(b) => (b.to_string(), git(path, &["merge-base", b, "HEAD"]).ok()),
        None => match default_base(path) {
            Some((label, sha)) => (label, Some(sha)),
            None => ("HEAD".to_string(), head.clone()),
        },
    };
    let rev = base_sha.clone().unwrap_or_else(|| "HEAD".to_string());

    let mut files: Vec<DiffFile> = Vec::new();
    let mut error: Option<String> = None;

    // numstat vs `rev` (working tree, both staged+unstaged).
    let numstat = match git(path, &["diff", "--numstat", "-z", &rev]) {
        Ok(o) => parse_numstat(&o),
        Err(e) => {
            // Repo with no commits yet — diff against the empty tree.
            let empty = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";
            match git(path, &["diff", "--numstat", "-z", empty]) {
                Ok(o) => parse_numstat(&o),
                Err(e2) => {
                    error = Some(format!("{e}; {e2}"));
                    Vec::new()
                }
            }
        }
    };
    let name_status = git(path, &["diff", "--name-status", "-z", &rev])
        .map(|o| parse_name_status(&o))
        .unwrap_or_default();

    let mut status_of: std::collections::HashMap<String, (String, Option<String>)> = std::collections::HashMap::new();
    for (p, st, old) in name_status {
        status_of.insert(p, (st, old));
    }

    for (old, p, add, del) in numstat {
        let (status, old_path) = status_of
            .remove(&p)
            .unwrap_or((if old.is_some() { "renamed".into() } else { "modified".into() }, old.clone()));
        files.push(DiffFile {
            path: p,
            old_path,
            status,
            additions: add,
            deletions: del,
            untracked: false,
        });
    }

    // Untracked (non-ignored) files: show them whole.
    if let Ok(out) = git(path, &["ls-files", "--others", "--exclude-standard", "-z"]) {
        for p in out.split('\0').filter(|s| !s.is_empty()) {
            let full = path.join(p);
            let (add, del) = count_untracked_lines(&full);
            files.push(DiffFile {
                path: p.to_string(),
                old_path: None,
                status: "untracked".into(),
                additions: add,
                deletions: del,
                untracked: true,
            });
        }
    }

    // Untracked files come from a second listing; keep a stable order: tracked
    // first (diff order), then untracked sorted by path.
    let tracked_len = files.iter().position(|f| f.untracked).unwrap_or(files.len());
    files[tracked_len..].sort_by(|a, b| a.path.cmp(&b.path));

    RepoDiff {
        base: base_label,
        base_sha,
        files,
        error,
    }
}

fn count_untracked_lines(full: &Path) -> (i64, i64) {
    let meta = match std::fs::metadata(full) {
        Ok(m) => m,
        Err(_) => return (0, 0),
    };
    if !meta.is_file() || meta.len() > 1_000_000 {
        return (0, 0);
    }
    let Ok(bytes) = std::fs::read(full) else { return (0, 0) };
    if bytes.contains(&0) {
        return (0, 0);
    }
    let count = bytes.iter().filter(|&&b| b == b'\n').count() as i64;
    let count = if bytes.is_empty() || bytes.last() == Some(&b'\n') { count } else { count + 1 };
    (count, 0)
}

/// Unified diff hunks for one file. `rev` = the base commit the file diff is
/// relative to ("HEAD" for working tree). Untracked files produce a single
/// hunk of added lines.
pub fn file_diff(path: &Path, file: &str, rev: &str) -> Result<FileDiff> {
    let full = path.join(file);
    let rev = if rev.is_empty() { "HEAD" } else { rev };
    let tracked = git(path, &["ls-files", "--error-unmatch", "--", file]).is_ok();
    // Untracked (never added) file: present its whole content as added lines.
    if !tracked && full.is_file() {
        if let Ok(bytes) = std::fs::read(&full) {
            if bytes.contains(&0) {
                return Ok(FileDiff {
                    path: file.to_string(),
                    hunks: vec![DiffHunk {
                        header: format!("@@ binary file ({}) @@", bytes.len()),
                        lines: Vec::new(),
                    }],
                });
            }
            let text = String::from_utf8_lossy(&bytes);
            let lines: Vec<String> = text.lines().take(4000).map(|l| format!("+{l}")).collect();
            let header = format!("@@ -0,0 +1,{} @@", text.lines().count());
            return Ok(FileDiff {
                path: file.to_string(),
                hunks: vec![DiffHunk { header, lines }],
            });
        }
        // Deleted file (not on disk): fall through to git diff.
    }

    let mut args: Vec<String> = vec![
        "diff".into(),
        "--no-color".into(),
        "--no-ext-diff".into(),
        "-U3".into(),
        rev.to_string(),
        "--".into(),
        file.to_string(),
    ];
    if rev == "HEAD" {
        // include staged changes too — diff HEAD compares working tree to HEAD.
    } else {
        args.insert(4, "--find-renames".into());
    }
    let out = git(path, &args.iter().map(|s| s.as_str()).collect::<Vec<_>>())?;
    Ok(parse_unified(&out, file))
}

fn parse_unified(out: &str, file: &str) -> FileDiff {
    let mut hunks: Vec<DiffHunk> = Vec::new();
    let mut cur: Option<DiffHunk> = None;
    for line in out.lines() {
        if line.starts_with("@@") {
            if let Some(h) = cur.take() {
                hunks.push(h);
            }
            cur = Some(DiffHunk { header: line.to_string(), lines: Vec::new() });
        } else if let Some(h) = cur.as_mut() {
            // Keep everything inside a hunk (context, add, del, no-newline marker).
            h.lines.push(line.to_string());
        }
    }
    if let Some(h) = cur.take() {
        hunks.push(h);
    }
    FileDiff { path: file.to_string(), hunks }
}

/// Run a git subcommand in the repo and return trimmed stdout (or stderr on failure).
pub fn run_op(path: &Path, args: &[&str]) -> Result<String> {
    git(path, args)
}

/// `git add -A && git commit -m <message>`. Returns the short commit output.
pub fn commit_all(path: &Path, message: &str) -> Result<String> {
    let msg = message.trim();
    if msg.is_empty() {
        anyhow::bail!("commit message is empty");
    }
    git(path, &["add", "-A"])?;
    let out = Command::new("git")
        .args(["commit", "-m", msg])
        .current_dir(path)
        .output()
        .context("spawn git commit")?;
    if !out.status.success() {
        anyhow::bail!("{}", String::from_utf8_lossy(&out.stderr).trim());
    }
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

#[derive(Debug, Clone, Serialize)]
pub struct BranchInfo {
    pub name: String,
    pub current: bool,
    pub gone: bool,
}

/// Local branches, current first, then by committerdate desc.
pub fn branches(path: &Path) -> Result<Vec<BranchInfo>> {
    let out = git(
        path,
        &["for-each-ref", "--sort=-committerdate", "--format=%(refname:short)", "refs/heads"],
    )?;
    let current = current_branch(path);
    Ok(out
        .lines()
        .filter(|l| !l.is_empty())
        .map(|name| BranchInfo {
            name: name.to_string(),
            current: Some(name.to_string()) == current,
            gone: false,
        })
        .collect())
}

/// Switch to an existing local branch (or create it from the current HEAD with `-b`).
pub fn checkout(path: &Path, branch: &str, create: bool) -> Result<String> {
    let b = branch.trim();
    if b.is_empty() {
        anyhow::bail!("branch name is empty");
    }
    let out = if create {
        git(path, &["checkout", "-b", b])?
    } else {
        git(path, &["checkout", b])?
    };
    Ok(out)
}

/// Create a PR via the GitHub CLI (`gh pr create --fill`). Returns the PR URL.
pub fn create_pr(path: &Path) -> Result<String> {
    let out = Command::new("gh")
        .args(["pr", "create", "--fill"])
        .current_dir(path)
        .output()
        .context("spawn gh")?;
    if !out.status.success() {
        anyhow::bail!("{}", String::from_utf8_lossy(&out.stderr).trim());
    }
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}
