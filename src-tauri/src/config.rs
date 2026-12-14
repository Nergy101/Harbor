//! Harbor configuration — `~/.harbor/config.toml`
use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct HarborConfig {
    #[serde(default)]
    pub roots: HashMap<String, RootConfig>,
    /// Optional integrations — all off by default.
    #[serde(default)]
    pub integrations: Integrations,
    /// Tracker credentials (optional — GitHub/ADO use the gh/az CLIs).
    #[serde(default)]
    pub trackers: Trackers,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct Trackers {
    #[serde(default)]
    pub linear: LinearConfig,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct LinearConfig {
    /// Linear personal API key (else LINEAR_API_KEY env var).
    pub api_key: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct Integrations {
    /// swrm (swarmboard) kanban: reads `~/.swarmboard/boards.json` and
    /// `~/.kanban/kanban.db`. Off by default.
    #[serde(default)]
    pub swrm: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct RootConfig {
    /// "azure-devops" | "linear" | "github"
    pub tracker: Option<String>,
    /// agent CLI to spawn for planning: "claude" | "vibe" | any CLI name
    pub agent: Option<String>,
    /// team / project prefix for issues, e.g. "NER"
    pub team: Option<String>,
    /// extra CLI args passed to the planning agent, e.g. "--model opus"
    #[serde(default)]
    pub args: Option<String>,
}

pub fn harbor_dir() -> Result<PathBuf> {
    let home = dirs::home_dir().context("no home dir")?;
    Ok(home.join(".harbor"))
}

pub fn config_path() -> Result<PathBuf> {
    Ok(harbor_dir()?.join("config.toml"))
}

pub fn db_path() -> Result<PathBuf> {
    Ok(harbor_dir()?.join("harbor.db"))
}

/// Load config, materializing the defaults onto disk the first time so the
/// config file is always the single source of truth (and hand-editable).
/// If the file exists but fails to parse we fall back to defaults rather than
/// bricking the app — the raw editor in Settings can then repair it.
pub fn load_config() -> Result<HarborConfig> {
    let path = config_path()?;
    if !path.exists() {
        let cfg = default_config();
        if let Err(e) = save_config(&cfg) {
            eprintln!("[harbor] could not write default config: {e}");
        }
        return Ok(cfg);
    }
    match load_config_from(&path) {
        Ok(cfg) => Ok(cfg),
        Err(e) => {
            eprintln!("[harbor] config parse error, using defaults: {e}");
            std::fs::write(
                path.with_extension("toml.broken"),
                std::fs::read_to_string(&path).unwrap_or_default(),
            )
            .ok();
            Ok(default_config())
        }
    }
}

pub fn load_config_from(path: &Path) -> Result<HarborConfig> {
    if !path.exists() {
        return Ok(default_config());
    }
    let text = std::fs::read_to_string(path)
        .with_context(|| format!("read {}", path.display()))?;
    let cfg: HarborConfig = toml::from_str(&text)
        .with_context(|| format!("parse {}", path.display()))?;
    Ok(cfg)
}

pub fn save_config(cfg: &HarborConfig) -> Result<()> {
    let dir = harbor_dir()?;
    std::fs::create_dir_all(&dir)?;
    let path = config_path()?;
    let text = toml::to_string_pretty(cfg)?;
    std::fs::write(&path, text)?;
    Ok(())
}

/// Sensible defaults matching the handover: ~/repos → ADO + claude, ~/code → Linear + vibe.
pub fn default_config() -> HarborConfig {
    let mut roots = HashMap::new();
    roots.insert(
        "~/repos".to_string(),
        RootConfig {
            tracker: Some("azure-devops".into()),
            agent: Some("claude".into()),
            team: None,
            args: None,
        },
    );
    roots.insert(
        "~/code".to_string(),
        RootConfig {
            tracker: Some("linear".into()),
            agent: Some("vibe".into()),
            team: Some("NER".into()),
            args: None,
        },
    );
    HarborConfig {
        roots,
        integrations: Integrations::default(),
        trackers: Trackers::default(),
    }
}

/// Expand `~/...` in a root key to an absolute path.
pub fn expand_root(key: &str) -> Option<PathBuf> {
    if let Some(rest) = key.strip_prefix("~/") {
        dirs::home_dir().map(|h| h.join(rest))
    } else if key.starts_with('/') {
        Some(PathBuf::from(key))
    } else {
        None
    }
}

pub fn config_text() -> Result<String> {
    let path = config_path()?;
    if path.exists() {
        Ok(std::fs::read_to_string(&path)?)
    } else {
        Ok(toml::to_string_pretty(&default_config())?)
    }
}

pub fn save_config_text(text: &str) -> Result<()> {
    // Validate first.
    let _: HarborConfig = toml::from_str(text).context("invalid TOML")?;
    let dir = harbor_dir()?;
    std::fs::create_dir_all(&dir)?;
    std::fs::write(config_path()?, text)?;
    Ok(())
}
