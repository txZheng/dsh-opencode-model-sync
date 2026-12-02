window.__ModuleLoader__.load({
  id: '@local/dsh-opencode-model-sync',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'opencodeModelSync'
    const SLOT = 'settings.models.provider-card'
    const SETTINGS_NS = 'llm-pi-ai'
    /**
     * The gateway refuses a request without this header (400 MissingSessionID),
     * and pi-ai only injects it for its own catalog providers — a hand-declared
     * route has to carry it as a static route header. Any non-empty value
     * routes; it is a routing hint, not a credential.
     */
    const SESSION_HEADER = 'x-opencode-session'

    /**
     * Providers this button serves. `endpoint` is the public, CORS-enabled
     * model listing the gateway itself advertises; `apiKeyEnv` is re-declared on
     * every route this button writes so the credential reference survives the
     * write. Zen and Go are served by one OpenCode account, so both routes name
     * pi-ai's own `OPENCODE_API_KEY` reference rather than inventing a second
     * variable.
     */
    const PROVIDERS = {
      opencode: {
        title: 'OpenCode Zen',
        endpoint: 'https://opencode.ai/inference/v1/models',
        apiKeyEnv: 'OPENCODE_API_KEY',
      },
      'opencode-go': {
        title: 'OpenCode Go',
        endpoint: 'https://opencode.ai/inference/go/v1/models',
        apiKeyEnv: 'OPENCODE_API_KEY',
      },
    }

    /**
     * Listing `recommended_api` → pi-ai wire protocol. pi-ai resolves one
     * protocol per route, so each entry becomes its own route and the suffix
     * keeps the provider's plain id for the group it serves best.
     */
    const PROTOCOLS = [
      { listing: 'chat-completions', api: 'openai-completions', suffix: '', label: 'OpenAI' },
      { listing: 'messages', api: 'anthropic-messages', suffix: '-messages', label: 'Anthropic' },
      { listing: 'responses', api: 'openai-responses', suffix: '-responses', label: 'Responses' },
      { listing: 'interactions', api: 'google-generative-ai', suffix: '-google', label: 'Gemini' },
    ]

    const zh = {
      button: '同步线上模型',
      busy: '正在拉取…',
      hint: '从服务端目录重建这条提供商的模型列表',
      done: '已同步',
      failed: '同步失败',
      empty: '服务端没有返回可用模型',
    }
    const en = {
      button: 'Sync models from service',
      busy: 'Fetching…',
      hint: 'Rebuild this provider’s model list from the service directory',
      done: 'Synced',
      failed: 'Sync failed',
      empty: 'The service returned no usable models',
    }

    /** Map one listing record's declared modalities onto pi-ai's vocabulary. */
    function inputOf(model) {
      const declared = (model.modalities && model.modalities.input) || []
      const input = []
      if (declared.some((value) => value === 'text' || value.startsWith('text/'))) input.push('text')
      if (declared.some((value) => value.startsWith('image/'))) input.push('image')
      return input.length === 0 ? ['text'] : input
    }

    /** One `models` entry: pi-ai takes capacities from the entry, not the wire. */
    function entryOf(model) {
      const limit = model.limit || {}
      const context = Number(limit.context)
      const output = Number(limit.output)
      const entry = { id: model.id, name: model.name || model.id, input: inputOf(model) }
      if (Number.isFinite(context) && context > 0) entry.contextWindow = context
      if (Number.isFinite(output) && output > 0) {
        entry.maxTokens = entry.contextWindow === undefined ? output : Math.min(output, entry.contextWindow)
      }
      return entry
    }

    /**
     * Group the listing into the routes this refresh writes.
     * @returns one plan entry per protocol that carries models.
     */
    function planOf(listing, meta) {
      const chat = listing.filter((model) => model && model.type === 'chat' && typeof model.id === 'string')
      const groups = []
      for (const protocol of PROTOCOLS) {
        const models = chat.filter((model) => model.recommended_api === protocol.listing)
        if (models.length === 0) continue
        const baseURL = models
          .map((model) => ((model.api || {})[protocol.listing] || {}).base_url)
          .find((value) => typeof value === 'string' && value.length > 0)
        if (baseURL === undefined) continue
        groups.push({ protocol, baseURL, models })
      }
      if (groups.length === 0) return []
      // The group the provider is best served by keeps the plain route id.
      const primary = groups.findIndex((group) => group.protocol.listing === 'chat-completions')
      if (primary > 0) {
        const [first] = groups.splice(primary, 1)
        groups.unshift(first)
      }
      return groups.map((group, index) => {
        const routeId = group.protocol.suffix.length === 0 || index === 0
          ? meta.routeId
          : meta.routeId + group.protocol.suffix
        return {
          routeId,
          value: {
            displayName: `${meta.title} · ${group.protocol.label}`,
            apiKeyEnv: meta.apiKeyEnv,
            api: group.protocol.api,
            baseURL: group.baseURL,
            headers: { [SESSION_HEADER]: `dsh-${routeId}` },
            models: group.models.map(entryOf),
          },
        }
      })
    }

    const styles = {
      wrap: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' },
      button: {
        font: 'inherit',
        fontSize: '12px',
        lineHeight: '1.4',
        padding: '4px 10px',
        borderRadius: '6px',
        border: '1px solid currentColor',
        background: 'transparent',
        color: 'inherit',
        cursor: 'pointer',
        opacity: 1,
      },
      buttonBusy: { cursor: 'progress', opacity: 0.6 },
      note: { fontSize: '12px', opacity: 0.7 },
    }

    /** The provider-card action: rebuild every protocol route from the listing. */
    function createButton(ctx) {
      const t = ctx.locale.bind(NS)
      return function ModelSyncButton(props) {
        const routeId = props && props.provider && props.provider.provider
        const meta = routeId === undefined ? undefined : PROVIDERS[routeId]
        const [state, setState] = React.useState({ kind: 'idle' })
        if (meta === undefined) return null
        const busy = state.kind === 'busy'
        const run = async () => {
          setState({ kind: 'busy' })
          try {
            const response = await fetch(meta.endpoint, { headers: { accept: 'application/json' } })
            if (!response.ok) throw new Error(`${response.status} ${response.statusText}`)
            const body = await response.json()
            const listing = Array.isArray(body && body.data) ? body.data : []
            const plan = planOf(listing, { ...meta, routeId })
            if (plan.length === 0) throw new Error(t('empty'))
            const ops = plan.map((group) => ({
              op: 'set',
              path: ['providers', group.routeId],
              value: group.value,
            }))
            const answer = await ctx.remote.settings.mutate(SETTINGS_NS, ops, undefined)
            if (!answer || answer.ok !== true) {
              const message = answer && answer.error && answer.error.message
              throw new Error(message || t('failed'))
            }
            const total = plan.reduce((count, group) => count + group.value.models.length, 0)
            setState({ kind: 'done', text: `${t('done')} · ${plan.length} 路 · ${total} 模型` })
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            setState({ kind: 'failed', text: `${t('failed')}: ${message}` })
          }
        }
        return h('div', { style: styles.wrap },
          h('button', {
            type: 'button',
            title: t('hint'),
            disabled: busy,
            style: busy ? { ...styles.button, ...styles.buttonBusy } : styles.button,
            onClick: () => { void run() },
          }, busy ? t('busy') : t('button')),
          state.kind === 'done' || state.kind === 'failed'
            ? h('span', { style: styles.note }, state.text)
            : null)
      }
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote.settings'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'opencode-model-sync: dictionaries')
        const Button = createButton(ctx)
        ctx.slots.inject(SLOT, () => ctx.slots.register({
          name: SLOT,
          key: SETTINGS_NS,
          id: '@local/dsh-opencode-model-sync/refresh',
          locale: NS,
        }, Button))
      },
    }
  },
})
