/**
 * Host half of the Sovero theme hub.
 *
 * One exact Web route (`/api/sovero-themes/rpc`) sits between the client panel
 * and the Host's plugin manager: the panel asks for the bundle state and for
 * one theme switch, and this half performs it with the real profile authority.
 *
 * The route is not inherited from the `/api` prefix owner — an `exact` route
 * matches first — so it repeats the browser-auth admission decision and refuses
 * cross-site requests itself, exactly like every other plugin bridge.
 */

/** Web server and the plugin manager are hard requirements. */
export const inject = ['webServer', 'pluginManager']

/** Exact bridge path. */
const RPC_PATH = '/api/sovero-themes/rpc'
/** JSON body ceiling for one bridge request. */
const MAX_BODY_BYTES = 64 * 1024
/** The themes this hub owns, in page order. */
const THEME_IDS = ['dsh-theme-claude-code', 'dsh-ocean-theme', 'dsh-veil-of-ulgard', 'dsh-poslanik-deep-space']
/** Repository spec prefix for a theme that is not installed yet. */
const REPO = 'github:Sovero/dsh_plugins#path:'

/** @param {unknown} value @returns {string} */
function text(value) {
  return typeof value === 'string' ? value.trim() : ''
}

/**
 * Remote-decorated service methods may answer with a result envelope when the
 * call crosses the RPC boundary; plain values pass through.
 * @param {unknown} result - resolved call result.
 * @returns {unknown} the payload.
 */
function unwrap(result) {
  if (result !== null && typeof result === 'object' && typeof result.ok === 'boolean') {
    if (!result.ok) throw new Error(typeof result.error === 'string' ? result.error : JSON.stringify(result.error ?? 'call failed'))
    return result.value
  }
  return result
}

/** @param {import('node:http').ServerResponse} response @param {number} status @param {unknown} body */
function sendJson(response, status, body) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'referrer-policy': 'no-referrer',
    'x-content-type-options': 'nosniff',
  })
  response.end(JSON.stringify(body))
}

/** @param {import('node:http').IncomingMessage} request @returns {Promise<Record<string, unknown>>} */
async function readJsonBody(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    const buffer = /** @type {Buffer} */ (chunk)
    size += buffer.length
    if (size > MAX_BODY_BYTES) throw new Error('body too large')
    chunks.push(buffer)
  }
  if (size === 0) return {}
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    return parsed !== null && typeof parsed === 'object' ? parsed : {}
  } catch {
    throw new Error('invalid JSON body')
  }
}

/**
 * Admit one bridge request: same browser-authentication decision as every
 * `/api` endpoint, plus a cross-site refusal.
 * @param {import('cordis').Context} ctx - host context.
 * @param {import('node:http').IncomingMessage} request - incoming request.
 * @returns {number | undefined} rejection status, or undefined when admitted.
 */
function rejectionOf(ctx, request) {
  const headers = /** @type {Record<string, string | string[] | undefined>} */ (request.headers)
  if (headers['sec-fetch-site'] === 'cross-site') return 403
  const origin = headers.origin
  if (typeof origin === 'string' && origin !== '') {
    try {
      if (new URL(origin).host !== headers.host) return 403
    } catch {
      return 403
    }
  }
  const connection = ctx.get('connection')
  if (connection === undefined || connection === null) return 503
  try {
    if (typeof connection.admit === 'function') {
      const admission = connection.admit(/** @type {never} */ (request))
      if (admission !== null && typeof admission === 'object' && 'rejection' in admission) {
        return typeof admission.rejection === 'number' ? admission.rejection : 503
      }
      return admission !== null && typeof admission === 'object' && 'peer' in admission ? undefined : 503
    }
    if (typeof connection.requestRejection === 'function') {
      const rejection = connection.requestRejection(/** @type {never} */ (request))
      return typeof rejection === 'number' ? rejection : undefined
    }
    return 503
  } catch {
    return 503
  }
}

/**
 * Read the theme bundles this hub owns out of the profile inventory.
 * @param {import('cordis').Context} ctx - host context.
 * @returns {Promise<Array<{ name: string, version: string | null, enabled: boolean, installed: boolean }>>}
 */
async function readThemes(ctx) {
  const bundles = unwrap(await ctx.pluginManager.listBundles())
  const list = Array.isArray(bundles) ? bundles : (Array.isArray(bundles?.bundles) ? bundles.bundles : [])
  const byName = new Map(list.map((bundle) => [bundle.name, bundle]))
  return THEME_IDS.map((name) => {
    const bundle = byName.get(name)
    return {
      name,
      version: typeof bundle?.version === 'string' ? bundle.version : null,
      enabled: bundle?.enabled === true,
      installed: bundle !== undefined && bundle.installed !== false,
    }
  })
}

/**
 * Switch the theme set. With `id === null` every Sovero theme is turned off;
 * otherwise the chosen theme is enabled and every other one disabled.
 * @param {import('cordis').Context} ctx - host context.
 * @param {string | null} id - theme bundle name or null for the stock look.
 * @returns {Promise<{ active: string | null }>}
 */
async function applyTheme(ctx, id) {
  const themes = await readThemes(ctx)
  if (id !== null) {
    const target = themes.find((theme) => theme.name === id)
    if (target === undefined) throw new Error('unknown theme: ' + id)
    if (!target.installed) unwrap(await ctx.pluginManager.installBundle(REPO + id))
    unwrap(await ctx.pluginManager.setBundleEnabled(id, true))
  }
  for (const theme of themes) {
    if (theme.name === id) continue
    if (!theme.enabled) continue
    unwrap(await ctx.pluginManager.setBundleEnabled(theme.name, false))
  }
  return { active: id }
}

/**
 * Register the bridge route.
 * @param {import('cordis').Context} ctx - host plugin context.
 */
export function apply(ctx) {
  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'exact',
        path: RPC_PATH,
        /**
         * @param {import('node:http').IncomingMessage} request
         * @param {import('node:http').ServerResponse} response
         */
        handler: async (request, response) => {
          const rejection = rejectionOf(ctx, request)
          if (rejection !== undefined) {
            sendJson(response, rejection, { ok: false, error: 'bridge request is not admitted' })
            return
          }
          if (request.method !== 'POST') {
            sendJson(response, 405, { ok: false, error: 'POST only' })
            return
          }
          try {
            const body = await readJsonBody(request)
            const action = text(body.action)
            if (action === 'list') {
              sendJson(response, 200, { ok: true, value: await readThemes(ctx) })
              return
            }
            if (action === 'apply') {
              const id = typeof body.id === 'string' && text(body.id) !== '' ? text(body.id) : null
              if (id !== null && !THEME_IDS.includes(id)) {
                sendJson(response, 400, { ok: false, error: 'unknown theme: ' + id })
                return
              }
              sendJson(response, 200, { ok: true, value: await applyTheme(ctx, id) })
              return
            }
            sendJson(response, 400, { ok: false, error: 'unknown action' })
          } catch (error) {
            sendJson(response, 500, { ok: false, error: String(error instanceof Error ? error.message : error) })
          }
        },
      }),
    'sovero-themes: bridge route',
  )
}
