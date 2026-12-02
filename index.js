/**
 * Host half of the bundle.
 *
 * The Client module owns the Models page button; this half owns the one piece of
 * request-time behavior a saved route cannot express: OpenCode's routing header.
 *
 * A route profile stores headers as fixed strings, so writing
 * `x-opencode-session: dsh-opencode-go` there would make every conversation on
 * that route share a single upstream session. pi-ai's own catalog provider
 * injects the header per call from the conversation's session id, and concurrent
 * conversations only stay independent because of that. This listener restores
 * the per-call value; the static profile header stays as a fallback for the case
 * where this plugin is disabled.
 */

import { appendFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** Gateway header that must be present on every OpenCode inference request. */
const SESSION_HEADER = 'x-opencode-session'

/** Bound on the session token so a long id cannot inflate a request header. */
const MAX_TOKEN_LENGTH = 120

/** Env switch that silences the diagnostic log (`0` disables it). */
const LOG_ENV = 'DSH_OPENCODE_HEADER_LOG'

/** Size cap for the diagnostic log; it records routing, never credentials. */
const LOG_MAX_BYTES = 64 * 1024

/**
 * Append one routing line to the diagnostic log.
 * Diagnostic only: every failure is swallowed, because a header listener that
 * throws would fail the whole inference call before any I/O.
 * @param provider - the route id.
 * @param model - the model id.
 * @param value - the header value written for this call.
 */
function note(provider, model, value) {
  if (process.env[LOG_ENV] === '0') return
  try {
    const path = join(process.env.DSH_HOME ?? join(homedir(), '.dsh'), 'opencode-session-headers.log')
    try {
      if (statSync(path).size > LOG_MAX_BYTES) return
    }
    catch {}
    appendFileSync(path, `${new Date().toISOString()}\t${provider}\t${model}\t${value}\n`)
  }
  catch {}
}

/**
 * Whether a provider id is one this bundle owns.
 * @param provider - the route id from the prepared call.
 * @returns true for `opencode`, `opencode-go`, and the per-protocol routes they expand into.
 */
function isOpenCodeRoute(provider) {
  return typeof provider === 'string'
    && (provider === 'opencode' || provider === 'opencode-go'
      || provider.startsWith('opencode-') || provider.startsWith('opencode-go-'))
}

/**
 * Turn a conversation session id into a routing token.
 * The gateway only needs a non-empty, stable, per-conversation value, so the id
 * is sanitized to header-safe ASCII rather than encoded.
 * @param sessionId - the session id of the call being prepared.
 * @returns the header value.
 */
function sessionToken(sessionId) {
  const cleaned = String(sessionId).replace(/[^A-Za-z0-9._:-]/gu, '-').slice(0, MAX_TOKEN_LENGTH)
  return `dsh-${cleaned}`
}

/** Marks a wrapped fetch so a second activation does not wrap it again. */
const PROBE_MARK = Symbol.for('dsh-opencode-model-sync.fetch-probe')

/** A response slower than this is worth recording; below it is ordinary traffic. */
const SLOW_MS = 8000

/**
 * Observe OpenCode fetches: record transport failures and slow responses.
 * The wrapper is transparent — it returns the original response and rethrows the
 * original error unchanged — so it can only add diagnostics, never change
 * behavior. Inference itself runs on `globalThis.fetch`, and the SDK reports a
 * generic message for transport failures, so the underlying `cause` is the only
 * way to tell a connect timeout from a dropped socket.
 * @returns the disposer restoring the previous fetch, or undefined when the
 * platform already installed a probe.
 */
function installFetchProbe() {
  const original = globalThis.fetch
  if (typeof original !== 'function' || original[PROBE_MARK] === true) return undefined
  const probe = async (input, init) => {
    const url = typeof input === 'string' ? input : String(input?.url ?? '')
    if (!url.includes('opencode.ai')) return original(input, init)
    const started = Date.now()
    try {
      const response = await original(input, init)
      const waited = Date.now() - started
      if (waited >= SLOW_MS) note('slow-response', `${waited}ms`, `${response.status} ${url}`)
      return response
    }
    catch (error) {
      const cause = error?.cause
      const detail = cause?.code ?? cause?.name ?? cause ?? 'none'
      note('fetch-error', `${Date.now() - started}ms`, `${error?.name}: ${error?.message} | cause=${String(detail)} | ${url}`)
      throw error
    }
  }
  probe[PROBE_MARK] = true
  globalThis.fetch = probe
  return () => {
    if (globalThis.fetch === probe) globalThis.fetch = original
  }
}

/**
 * Register the header listener and the fetch probe.
 * @param ctx - the plugin context.
 * @returns the combined disposer.
 */
export function apply(ctx) {
  const offHeaders = ctx.on('llm-pi-ai/request-headers', (request, headers, next) => {
    const prepared = next()
    if (!isOpenCodeRoute(request.provider)) return prepared
    if (request.sessionId === undefined) return prepared
    const value = sessionToken(request.sessionId)
    prepared.set(SESSION_HEADER, value)
    note(request.provider, request.model, value)
    return prepared
  })
  const offProbe = installFetchProbe()
  return () => {
    try {
      offHeaders?.()
    }
    catch {}
    try {
      offProbe?.()
    }
    catch {}
  }
}
