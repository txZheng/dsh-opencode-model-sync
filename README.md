# dsh-opencode-model-sync

OpenCode 模型目录一键同步插件（DeepSeek Harness bundle）。

把 OpenCode 网关可用的模型按协议拆成三条路由，一键刷新写入「模型」设置页，无需手工维护 `cordis.patch.yml`；同时在请求层恢复 **按会话独立** 的上游路由头。

> English design notes: [docs/DETAIL.md](docs/DETAIL.md) · 中文版：[docs/DETAIL.zh.md](docs/DETAIL.zh.md)

## 功能

- **一键刷新模型列表**：拉取 OpenCode `/models` 目录，按协议分组写入三条 provider 路由：
  - Anthropic Messages（`opencode-go-messages`）
  - OpenAI Chat Completions（`opencode-go`）
  - OpenAI Responses（`opencode-go-responses`）
- **按会话路由**：host 半区注册 `llm-pi-ai/request-headers` 钩子，把每个请求的
  `x-opencode-session` 重写为 `dsh-session-<conversationId>`，并发会话互不串扰；
  路由配置里的静态头仅作插件禁用时的回退。
- **诊断日志**：路由决策与 fetch 失败原因（`cause`、耗时、URL）追加到
  `~/.dsh/opencode-session-headers.log`，64 KiB 上限、不含任何凭据；
  `DSH_OPENCODE_HEADER_LOG=0` 关闭。

## 安装

要求 DSH ≥ 0.2.2（需要 `llm-pi-ai` 的 request-headers waterfall 钩子）。

```bash
# 从本仓库安装（git clone 或直接指定路径均可）
gh repo clone txZheng/dsh-opencode-model-sync
# 然后在 DSH 插件管理中安装该 bundle 目录
```

安装后**重启 DSH**（host 半区不参与 HMR），刷新设置页即可看到「获取可用模型」入口。

## 目录结构

| 文件 | 作用 |
|---|---|
| `index.js` | Host 入口：按会话 session 头钩子 + fetch 探针 |
| `client.js` | Web 面板：模型拉取、协议分组、一键写入 |
| `cordis.patch.yml` | Bundle patch，声明三条协议路由 |
| `locale/en.json` · `locale/zh.json` | 界面文案 |
| `docs/DETAIL.md` · `docs/DETAIL.zh.md` | 完整设计与诊断日志说明 |

## 排错手册

| 现象 | 原因与处理 |
|---|---|
| `400 MissingSessionID` | 请求缺少 `x-opencode-session`。确认插件已启用且 DSH 已重启（钩子不热加载）。 |
| `needs a baseURL` | 非 catalog 模型 id 必须保留路由的 `baseURL`，不能清空。 |
| 「获取可用模型」无法按协议过滤 | 网关的 `/models` 在任何子路径都返回完整目录，且 `/google/v1beta/models` 404。属于上游限制，客户端只在展示层分组。 |
| `Request timed out.`（约 10 s） | 不是 DSH 的流空闲超时（那是 300 s）。10 s 失败通常是 undici 的默认连接超时（`UND_ERR_CONNECT_TIMEOUT`），即突发并发下握手被放弃。 |
| 连接约 70 s 后被掐 | 探针显示为 `EPIPE` / `ETIMEDOUT`，网关侧把挂起的连接批量关闭；DSH 会自动重试成功。降低同时发起的子代理数量（≤3）可明显缓解。 |
| Zen 免费模型 `429 FreeUsageLimitError` | 上游免费额度用尽；Zen 路由当前不在默认配置中。 |

## 已知限制

- 三条协议路由共用网关 `/models` 的完整目录，只能靠客户端分组，服务端无法按协议过滤。
- 静态路由头是回退值：如果只靠它，所有会话共享同一条上游会话——这正是 host 钩子要解决的问题。

## 开发

```bash
node --check index.js && node --check client.js   # 语法检查（CI 同款）
```

- client.js 改动只需刷新页面；index.js 改动必须重启 DSH。
- 发布新版本请同步更新 `CHANGELOG.md`。

## License

[MIT](LICENSE)
