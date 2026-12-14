//! Tracker adapter — Linear (GraphQL) / Azure DevOps (REST) / GitHub (`gh`).
//! M1 ships the trait + kinds; live fetching lands in M3.
use anyhow::Result;
use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use std::str::FromStr;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum TrackerKind {
    Linear,
    AzureDevops,
    Github,
}

impl FromStr for TrackerKind {
    type Err = String;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.to_ascii_lowercase().as_str() {
            "linear" => Ok(Self::Linear),
            "azure-devops" | "ado" | "azure_devops" => Ok(Self::AzureDevops),
            "github" | "gh" => Ok(Self::Github),
            other => Err(format!("unknown tracker: {other}")),
        }
    }
}

impl TrackerKind {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Linear => "linear",
            Self::AzureDevops => "azure-devops",
            Self::Github => "github",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Issue {
    pub id: String,
    pub title: String,
    pub state: String,
    pub url: Option<String>,
    pub branch: Option<String>,
    pub body: Option<String>,
    pub comments: Vec<String>,
}

#[async_trait]
pub trait Tracker: Send + Sync {
    fn kind(&self) -> TrackerKind;
    async fn fetch_issue(&self, id: &str) -> Result<Issue>;
    async fn my_issues(&self) -> Result<Vec<Issue>>;
}

/// Resolve the tracker kind for a given workspace root from config.
pub fn tracker_for_root(cfg: &crate::config::HarborConfig, root_key: &str) -> Option<TrackerKind> {
    cfg.roots
        .get(root_key)
        .and_then(|r| r.tracker.as_deref())
        .and_then(|t| t.parse().ok())
}
