# OpenCode 模型同步

在「设置 → 模型」里，每条 OpenCode 提供商卡片上多一个「同步线上模型」按钮。

## 它做什么

1. 读取该提供商自己公开的模型目录（`GET …/models`，无需密钥，且带 CORS）。
2. 只保留 `chat` 类模型，按服务端为每个模型推荐的协议分组。
3. 重写该提供商的路由，每组一条——因为 pi-ai 一条路由只能解析一种协议：

| 分组 | 路由 | 协议 |
| --- | --- | --- |
| chat-completions | `<provider>` | `openai-completions` |
| messages | `<provider>-messages` | `anthropic-messages` |
| responses | `<provider>-responses` | `openai-responses` |
| interactions | `<provider>-google` | `google-generative-ai` |

承载 chat-completions 的那组沿用提供商原来的 id，所以你熟悉的那张卡片仍是主卡片。容量取自目录的 `limit.context` 与 `limit.output`，模态由声明的输入推导。

每条写入的路由还会带上 `headers: { "x-opencode-session": "dsh-<路由>" }`。缺这个头时网关直接返回 `400 MissingSessionID`，而 pi-ai 只会给它自家的目录提供方注入该头——声明式路由必须自己带。任何非空值都能路由，它只是路由提示，不是凭据。

配置里那个值是兜底。本 bundle 的 Host 半部分监听 `llm-pi-ai/request-headers`，在每次调用时把该头改写成 `dsh-<会话 id>`，让每个会话拥有自己的上游会话——这正是 pi-ai 对目录提供方做的事。若用单一固定值，该路由上的所有会话会共用一条上游会话，并发时会变慢。没有会话 id 的调用（以及非 OpenCode 的提供商）保持静态值不变。

## 诊断日志

Host 半部分还会在 `~/.dsh/opencode-session-headers.log` 记一行：每次推理实际写入的 `x-opencode-session`，以及发往 `opencode.ai` 的请求失败或超过 8 秒时的那一行（含底层 `cause`，例如 `UND_ERR_CONNECT_TIMEOUT`、`EPIPE`）。日志上限 64 KiB，只记路由信息、不记密钥；设 `DSH_OPENCODE_HEADER_LOG=0` 可关闭，直接删文件亦可。

支持 `opencode`（OpenCode Zen）与 `opencode-go`（OpenCode Go），并保留每条路由的 `apiKeyEnv` 引用。

## 限制

- **「获取可用模型」仍会列出全部模型。** 那个动作是去问端点，而网关的 `/models`（包括按协议的路径）无论协议都返回整份目录，插件拦不住；真正决定一条路由服务哪些模型的只有已保存的 `models` 列表，模型选择器认的是它。
- 同步会**替换**该提供商的路由。同步之后它们成为固定协议的声明式路由，不再是目录路由，pi-ai 后续的目录更新不会再影响它们——需要更新时再点一次同步。
- 目录路由平时由 pi-ai 内置快照应答，本插件正是为了绕开这份快照；快照本身无法在此刷新。
- 服务端协议为 `interactions` 的模型按 Gemini 协议写入；若该端点要求不同的版本路径，这些模型会在请求时报错，但不影响其他路由。
- 只有两个 OpenCode 路由 id 会显示按钮，其余提供商不受影响。
