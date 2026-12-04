# Changelog

All notable changes to this bundle are documented here. The format loosely
follows [Keep a Changelog](https://keepachangelog.com/) and the project uses
[Semantic Versioning](https://semver.org/).

## [0.1.2] - 2026-12-04

### Changed

- Renamed the package from `@local/dsh-opencode-model-sync` to
  `dsh-opencode-model-sync` (unscoped), matching `dsh-approval-ping` and
  `dsh-multitask`; the install source is the GitHub repo either way, the
  scoped name was only a leftover from the `link:` era. Plugin config keyed
  by the old module name resets on update.

## [0.1.1] - 2026-12-02

### Changed

- Kept the scoped package name `@local/dsh-opencode-model-sync` (the profile
  registers this bundle as a `link:` dependency under that exact name, matching
  the convention of every other local bundle); added repository metadata so the
  GitHub repo is discoverable from `package.json`.
- Added package metadata: `keywords`, `license`, `author`, `repository`,
  `engines` (`node >= 18`).

### Added

- `LICENSE` (MIT), `CHANGELOG.md`, a minimal GitHub Actions CI that runs
  `node --check` on both entry points, and expanded README troubleshooting.

### Fixed

- Restored the `exports` map (`.`, `./client`, `./locale/*.json`, `./icon`).
  The metadata pass dropped it while `dsh.client` stayed declared, so the
  host's client-modules registry refused to compose the bundle — "declares
  dsh.client but exports no \"./client\" bundle" — and the required `modules`
  plugin failed, aborting the whole profile boot.

## [0.1.0] - 2026-12-01

### Added

- Initial release.
- Client half: one-click refresh of the OpenCode catalog into the Models
  settings page, writing the models grouped by protocol into three routes
  (Anthropic messages, OpenAI Chat Completions, OpenAI Responses).
- Host half: `llm-pi-ai/request-headers` hook injecting a **per-conversation**
  `x-opencode-session` value (static route header remains as fallback), plus a
  transparent `globalThis.fetch` probe logging connection failures.
- Diagnostic log at `~/.dsh/opencode-session-headers.log` with a 64 KiB cap,
  disabled via `DSH_OPENCODE_HEADER_LOG=0`.
- Bilingual docs (`docs/DETAIL.md`, `docs/DETAIL.zh.md`) and UI locales.
