# @local/dsh-opencode-model-sync

One-click refresh of the OpenCode model catalog into the DeepSeek Harness **Models** settings page.

模型目录一键同步插件：把 OpenCode 网关可用的模型按协议（Anthropic / OpenAI Chat Completions / OpenAI Responses）拆成三条 provider 路由，一键刷新写入「模型」设置页，无需手工维护 `cordis.patch.yml`。

## How it works / 工作原理

- **Client half (`client.js`)** — web-side panel; calls the OpenCode `/models` endpoint, groups models by protocol, and writes routes via one `settings.mutate('llm-pi-ai', …)` call.
- **Host half (`index.js`)** — registers a `llm-pi-ai/request-headers` hook so every catalog request carries a **per-conversation** `x-opencode-session` value (falls back to the static route header otherwise), plus a transparent `globalThis.fetch` probe that logs connection failures (`cause`, elapsed time, URL) for diagnosis.

## Files

| File | Purpose |
|---|---|
| `index.js` | Host entry: per-conversation session header hook + fetch probe |
| `client.js` | Web panel: model listing, protocol grouping, one-click apply |
| `cordis.patch.yml` | Bundle patch declaring the three protocol routes |
| `locale/en.json`, `locale/zh.json` | UI strings |
| `docs/DETAIL.md` / `docs/DETAIL.zh.md` | Full design notes and diagnostic-log documentation |

## Diagnostic log

Header decisions and fetch failures are appended to `~/.dsh/opencode-session-headers.log` (64 KiB cap, no credentials). Set `DSH_OPENCODE_HEADER_LOG=0` to disable.

## Install

Bundle install through the DSH plugin manager, then refresh the settings page. Requires DSH ≥ 0.2.2 with the `llm-pi-ai` request-headers waterfall hook.
