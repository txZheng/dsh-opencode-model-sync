# OpenCode model sync

Adds a **Sync models from service** action to every OpenCode provider card in
Settings → Models.

## What it does

1. Reads the provider's own public model listing (`GET …/models`, no
   credential required, CORS-enabled).
2. Keeps the `chat` models and groups them by the protocol the service
   recommends for each model.
3. Rewrites that provider's routes so every group has its own route, because
   pi-ai resolves exactly one wire protocol per route:

| Group | Route | Protocol |
| --- | --- | --- |
| chat-completions | `<provider>` | `openai-completions` |
| messages | `<provider>-messages` | `anthropic-messages` |
| responses | `<provider>-responses` | `openai-responses` |
| interactions | `<provider>-google` | `google-generative-ai` |

The route that carries chat-completions keeps the provider's plain id, so the
card users already know stays the primary one. Capacities come from the
listing (`limit.context`, `limit.output`), and modalities are mapped from the
declared inputs.

Each written route also carries `headers: { "x-opencode-session": "dsh-<route>" }`.
The gateway answers `400 MissingSessionID` without that header, and pi-ai only
injects it for its own catalog providers — a hand-declared route has to supply
it. Any non-empty value routes; it is a routing hint, not a credential.

The saved route header is only a fallback. The Host half of this bundle listens
to `llm-pi-ai/request-headers` and rewrites that header per call to
`dsh-<session id>`, so each conversation gets its own upstream session — the
same thing pi-ai does for its catalog providers. A single fixed value would make
every conversation on the route share one upstream session, which gets slower
under concurrency. Calls without a session id (and providers other than
OpenCode) keep the static value untouched.

## Diagnostic log

The Host half also appends one line to `~/.dsh/opencode-session-headers.log`: the
`x-opencode-session` value written for each inference call, plus a line whenever a
request to `opencode.ai` fails or takes longer than 8 seconds, including its
underlying `cause` (for example `UND_ERR_CONNECT_TIMEOUT` or `EPIPE`). The file is
capped at 64 KiB, records routing only and never credentials, and
`DSH_OPENCODE_HEADER_LOG=0` disables it. Deleting the file is also safe.

Supported providers: `opencode` (OpenCode Zen) and `opencode-go` (OpenCode Go).
The `apiKeyEnv` reference of each route is preserved.

## Limitations

- **Fetch available models still lists everything.** That action asks the
  endpoint, and the gateway's `/models` (including its per-protocol paths)
  returns the whole catalog regardless of protocol. Nothing in this plugin can
  narrow it; only the saved `models` list decides what a route actually serves,
  and the model selector honours that list.
- The refresh **replaces** the provider's routes. After a sync they are ordinary
  declared routes pinned to their protocol, not catalog routes, so later pi-ai
  catalog updates no longer affect them — run the sync again instead.
- A provider row that pi-ai ships a catalog for is otherwise answered from that
  built-in snapshot. The sync exists precisely to bypass that snapshot; the
  snapshot itself cannot be refreshed here.
- Models whose service protocol is `interactions` are written with the Gemini
  protocol; if that endpoint expects a different version path those models fail
  at request time without affecting the other routes.
- Only the two OpenCode route ids render the button; other providers are
  untouched.
