# Changelog

All notable changes to Harbor are documented in this file.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); Harbor
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.5] - 2026-12-15

### Changed

- Release workflow: fetch full history + tags in the release job so release notes can link/compare to the previous tag
- Release workflow: fetch full history + tags in the release job so release notes can link/compare to the previous tag

### Fixed

- Give spawned sessions the login-shell PATH — a GUI-launched Harbor.app got a minimal PATH (/usr/bin:/bin:…), so agent CLIs in Homebrew/~/.local/bin (claude, vibe, …) weren't found and 'spawn agent' failed

## [0.1.4] - 2026-12-14

### Changed

- Changelog-driven releases: CHANGELOG.md (backfilled for 0.1.1–0.1.3, generated on every bump by scripts/changelog.mjs from commits since the previous release tag); release workflow uses the CHANGELOG section as the GitHub Release body + CHANGELOG/compare links; make changelog previews the next entry; README docs

## [0.1.3] - 2026-12-14

### Added

- Agent modes: 'Add agent…' (+) picker to bring in more CLI coding agents from awesome-cli-coding-agents (catalog of 16 extra CLI tools with svgl/website logos: qwen, kilocode, grok, jcode, cursor-agent, kimi, amazon-q, devin, cline, aider, cn, goose, roo, gptme, letta, auggie) — kept out of the default 8 until added; extras stored in config extra_agents, shown with their logo in Agent modes + folder/root agent dropdowns, removable with ×

## [0.1.2] - 2026-12-14

### Added

- Agent modes: default list now 8 (adds Pi with svgl icon + approve/read-only modes) in a 2-col x 4 grid; per-agent '+' adds custom modes (name + raw CLI args) stored in agent_modes_custom, selectable + removable; copilot choices added; backend add/remove_agent_mode + custom choices
- GitHub Copilot: svgl logo (theme-aware monochrome), add copilot to agent lists and agent-mode choices (plan/autopilot/assisted/yolo flags)

### Changed

- Command palette: 'New shell in …' / 'New agent in …' and project actions (reopen, editor, terminal, diff) ask for the target (folder root or project) in a second palette stage; ⌘T → New shell picker, ⌘Y → New agent picker; cheatsheet updated

## [0.1.1] - 2026-12-14

### Added

- Home Recent activity: add Clear button (clear_history command clears session history)
- Agent logos: svgl Gemini / Codex / OpenCode marks (theme-aware monochrome) + inverted Hermes Agent icon; add hermes to agents lists and agent-mode choices (--yolo)
- Add README, Makefile, dependabot config and gitattributes for Harbor; document release flow
- Add CI build/release workflows and release.sh version-bump script

### Changed

- Home: 'Agents' card renamed to 'Sessions', lists all running sessions (agents + shells), empty state 'No sessions running.'
- Release.sh: --tag-current to tag the current commit without a bump (first release / re-tag) + README note
- In-app updates: tauri-plugin-updater + process, signed updater artifacts, latest.json feed in release workflow, Settings → Updates panel (check / up-to-date / available / progress / restart), update signing key docs + make release-secrets
- Src-tauri: rustfmt pass and stack-detection cleanups across adapters, git, begin_work
- Agent modes: per-agent default CLI mode (vibe → smart-approve by default) applied to spawn/resume/plan/agent tasks; Settings UI to pick default mode per coding agent; config migration
- Navigator collapsed state: show the main folders (collapsed) instead of a 'Folders…' button; click a folder chevron to expand
- Focus: left Navigator auto-collapses on opening a project/root/session; top 'Current' card shows where you are with simple stats; expand/collapse toggle + Folders button
- Needs attention per-folder 'Let agent clean up': one session in the folder root (with repo context), selects the root and scopes Sessions; backend decides-with-context prompt
- Needs attention: split the list per folder root, each group with its own 'Let agent clean up' button
- Bookmarked: main folders in a separate Folders section with divider above bookmarked projects
- Folders card: root chips above folder lists — click opens a shell session in the folder root, star bookmarks the root (shows in Bookmarked)
- Selectable root folders in Navigator; root-scoped Sessions/ContextPanel/palette/⌘T; Agents rows clickable to go into session; Worktrees age filter (2 weeks default / 1 week / all) next to title; backend returns age instead of hard-filtering
- Worktrees: only list worktrees older than 2 weeks (by fs mtime / HEAD commit); note in card
- Agents card: compact rows in 1-4 columns (max 5 rows per column) with Load more / Show less
- Worktrees card: full-width at bottom, grouped per folder; Quick actions next to Stacks; pinned root-level session tabs; selectProject clears stale focusSessionId
- Worktree cleanup prompt runs in the folder root; Agents card spans full width when swrm is off
- Detect .NET projects by tech type (ASP.NET, Azure Functions, MCP Server, Blazor, MAUI, WPF, WinForms, Avalonia, xUnit/NUnit/MSTest, EF/Data, Console, .NET)
- Stacks: precise framework detection (React/Angular/Vue/Next/Astro/Tauri/Deno/FastAPI/...) + donut chart card (no filtering)
- Home: split Overview into separate cards; Ask agent per project, Let agent decide and clean up (all, one by one), Ask agent which worktrees to remove
- Home: Overview card (needs attention, activity, worktrees, stacks) + Quick actions presets
- Dark/light themes, larger typography and click targets, hide Board mini when swrm off, transparent anchor icons
- Palette filtering, session history/resume, inspector, notifications, git actions, ticket preview, anchor dock icon
- Sessions: stopped/exited sessions close their tab instead of staying as a grey-dot tab
- Make swrm integration optional (default off); labelled Settings button in TopStrip
- Distinguish agents (AI agent CLIs) from shell sessions in Stats, Agents card, TopStrip
- Plan batch 2: Diff view, Board view, worktrees UI, Home spinners, session persistence, shortcuts, toasts
- Sessions: number tabs and add ⌘1–⌘9 tab switching
- Sessions: insert new tabs right after the active tab (⌘T / + New)
- Sessions: consolidated terminal, base64 PTY stream, Nerd font, agent logos, ⌘T/⌘W keybinds
- Initial Harbor commit

### Fixed

- Release workflow: fix latest.json signature lookup (find -path, not -name, for paths with the versioned artifact dir)
- Home Sessions 'Go into': fix root-level session targeting (match cwd against configured roots instead of stripping a path segment — previously selected ~/code's parent and showed an empty view)
- Home card buttons: fixed h-7 height so icon-only buttons (shell, fork, diff) match text buttons
- Recent activity: reserve fixed-width Reopen + Fork slots so rows align across agents
- Sessions strictly per-folder: unique session ids across restarts, longest-prefix ownership, persisted-merge race fix
