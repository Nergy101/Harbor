//! SQLite cache — `~/.harbor/harbor.db`
use anyhow::Result;
use rusqlite::{params, Connection};
use std::sync::Mutex;

use crate::config::db_path;
use crate::git::ProjectInfo;

pub struct Db {
    conn: Mutex<Connection>,
}

impl Db {
    pub fn open() -> Result<Self> {
        let path = db_path()?;
        Self::open_at(&path)
    }

    /// Open (creating if needed) a database at an explicit path — used by tests
    /// so they don't touch the real `~/.harbor/harbor.db`.
    pub fn open_at(path: &std::path::Path) -> Result<Self> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let conn = Connection::open(path)?;
        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS projects (
                path TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                root TEXT NOT NULL,
                remote TEXT,
                branch TEXT,
                dirty INTEGER NOT NULL DEFAULT 0,
                ahead INTEGER NOT NULL DEFAULT 0,
                behind INTEGER NOT NULL DEFAULT 0,
                last_commit TEXT,
                last_commit_ts INTEGER,
                stack TEXT,
                updated_at INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS keyvals (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );",
        )?;
        Ok(Db {
            conn: Mutex::new(conn),
        })
    }

    pub fn upsert_project(&self, p: &ProjectInfo) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO projects (path,name,root,remote,branch,dirty,ahead,behind,last_commit,last_commit_ts,stack,updated_at)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)
             ON CONFLICT(path) DO UPDATE SET
               name=?2, root=?3, remote=?4, branch=?5, dirty=?6, ahead=?7, behind=?8,
               last_commit=?9, last_commit_ts=?10, stack=?11, updated_at=?12",
            params![
                p.path,
                p.name,
                p.root,
                p.remote,
                p.branch,
                p.dirty as i64,
                p.ahead,
                p.behind,
                p.last_commit,
                p.last_commit_ts,
                p.stack,
                chrono::Utc::now().timestamp(),
            ],
        )?;
        Ok(())
    }

    pub fn all_projects(&self) -> Result<Vec<ProjectInfo>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT path,name,root,remote,branch,dirty,ahead,behind,last_commit,last_commit_ts,stack FROM projects ORDER BY name",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok(ProjectInfo {
                path: row.get(0)?,
                name: row.get(1)?,
                root: row.get(2)?,
                remote: row.get(3)?,
                branch: row.get(4)?,
                dirty: row.get::<_, i64>(5)? != 0,
                ahead: row.get(6)?,
                behind: row.get(7)?,
                last_commit: row.get(8)?,
                last_commit_ts: row.get(9)?,
                stack: row.get(10)?,
            })
        })?;
        Ok(rows.collect::<Result<Vec<_>, _>>()?)
    }

    /// Remove cached projects whose paths are no longer present in a scan.
    pub fn prune_missing(&self, keep: &[String]) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare("SELECT path FROM projects")?;
        let existing: Vec<String> = stmt
            .query_map([], |row| row.get::<_, String>(0))?
            .collect::<Result<Vec<_>, _>>()?;
        let keep_set: std::collections::HashSet<&str> = keep.iter().map(|s| s.as_str()).collect();
        for path in existing {
            if !keep_set.contains(path.as_str()) {
                conn.execute("DELETE FROM projects WHERE path=?1", params![path])?;
            }
        }
        Ok(())
    }

    pub fn set_kv(&self, key: &str, value: &str) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO keyvals (key,value) VALUES (?1,?2) ON CONFLICT(key) DO UPDATE SET value=?2",
            params![key, value],
        )?;
        Ok(())
    }

    pub fn get_kv(&self, key: &str) -> Result<Option<String>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare("SELECT value FROM keyvals WHERE key=?1")?;
        let mut rows = stmt.query(params![key])?;
        if let Some(row) = rows.next()? {
            Ok(Some(row.get(0)?))
        } else {
            Ok(None)
        }
    }

    #[allow(dead_code)]
    pub fn delete_kv(&self, key: &str) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM keyvals WHERE key=?1", params![key])?;
        Ok(())
    }
}
