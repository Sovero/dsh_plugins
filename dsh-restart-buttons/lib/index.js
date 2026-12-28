/**
 * dsh-restart-buttons — host half.
 *
 * Serves the two routes the browser half talks to:
 *
 *   GET  /dsh-restart-buttons/status   read-only capability probe
 *   POST /dsh-restart-buttons/restart  schedule a full DSH Desktop relaunch
 *
 * The restart route answers 200 BEFORE any process is touched: the HTTP reply
 * is the schedule acknowledgement, not the restart itself. The actual work runs
 * in a detached worker spawned by `lib/restart.mjs`, because the host that
 * would perform the restart is the very process being restarted.
 * @module dsh-restart-buttons
 */
import { readFileSync } from 'node:fs'
import { isLoopbackRequest, isTrustedRequest } from './guard.mjs'
import { appendLine, pluginLogPath } from './paths.mjs'
import { scheduleRestart } from './restart.mjs'

/** Plugin name, matched by the profile patch row. */
export const name = 'dsh-restart-buttons'

/** Plugin version, read from the manifest so the status probe cannot drift. */
const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
export const version = String(packageJson.version)

/** The web server is the only service this host half needs. */
export const inject = ['webServer']

/** Route prefix shared by both endpoints. */
const PREFIX = '/dsh-restart-buttons'

/** Response headers for every JSON answer: never cache a capability answer. */
const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'referrer-policy': 'no-referrer',
}

/**
 * Write one JSON response.
 * @param res - the HTTP response.
 * @param status - HTTP status code.
 * @param body - JSON-serializable payload.
 */
function sendJson(res, status, body) {
  const payload = JSON.stringify(body)
  res.writeHead(status, { ...JSON_HEADERS, 'content-length': Buffer.byteLength(payload) })
  res.end(payload)
}

/**
 * Whether this process runs inside the Electron desktop shell's Node mode.
 * DSH Desktop launches its host as the Electron executable with
 * `ELECTRON_RUN_AS_NODE=1`.
 */
export function isElectronHost(env = process.env) {
  return env.ELECTRON_RUN_AS_NODE === '1'
}

/**
 * Whether this process is a DSH Desktop host (not a plain `dsh web` CLI).
 * Besides the Electron Node flag, the desktop host sets `DSH_PRIMARY_RUNTIME`
 * and runs the `desktop` profile. Requiring one of those markers keeps a plain
 * web host that happens to be started from an Electron-compatible shell from
 * being killable through this route.
 */
export function isDesktopHost(env = process.env) {
  return isElectronHost(env) && (Boolean(env.DSH_PRIMARY_RUNTIME) || env.DSH_PROFILE === 'desktop')
}

/**
 * Resolve the listening GUI port of the host web server.
 *
 * `ctx.webServer.port` is the direct source; `getOrigin()` is the fallback for
 * a carrier that exposes only its bound URL. A zero/unknown answer is returned
 * as 0 so the caller refuses to schedule a restart against an unknown port.
 */
export function resolvePort(webServer) {
  const direct = Number(webServer?.port)
  if (Number.isInteger(direct) && direct > 0 && direct <= 65535) return direct
  try {
    if (webServer !== null && webServer !== undefined && typeof webServer.getOrigin === 'function') {
      const origin = new URL(webServer.getOrigin())
      const fromOrigin = Number(origin.port || (origin.protocol === 'https:' ? 443 : 80))
      if (Number.isInteger(fromOrigin) && fromOrigin > 0 && fromOrigin <= 65535) return fromOrigin
    }
  } catch {
    // Before bind (or without a URL form) the origin is unavailable.
  }
  return 0
}

/**
 * Mount the two routes on the host web server.
 * @param ctx - host context exposing `webServer`.
 * @param config - reserved for future options; unused today.
 */
export function apply(ctx, config) {
  void config
  const port = resolvePort(ctx.webServer)
  const electron = isElectronHost()
  const desktop = isDesktopHost()
  const restartEnabled = desktop && process.platform === 'win32' && port > 0
  const log = (text) => appendLine(pluginLogPath(), text)
  const stamp = () => new Date().toISOString()

  /** Last schedule accepted in this host process, exposed by the status probe. */
  let lastRestart = null
  /** Single-flight fence so two quick POSTs cannot spawn two workers. */
  let scheduling = false

  const statusPayload = () => ({
    ok: true,
    plugin: name,
    version,
    port,
    platform: process.platform,
    electron,
    desktop,
    appExecutable: process.execPath,
    parentPid: process.ppid,
    restartEnabled,
    lastRestart: lastRestart === null ? null : { ...lastRestart },
  })

  log(`${stamp()} activation pid=${process.pid} platform=${process.platform} port=${port} electron=${String(electron)} desktop=${String(desktop)} restartEnabled=${String(restartEnabled)} execPath=${process.execPath} ppid=${process.ppid}`)

  const disposers = []

  try {
    disposers.push(ctx.webServer.register({
      kind: 'exact',
      path: `${PREFIX}/status`,
      handler: (req, res) => {
        try {
          // Read-only, but still loopback-fenced: the answer names the app
          // executable path and the parent pid, which is local reconnaissance.
          if (!isLoopbackRequest(req)) {
            sendJson(res, 403, { ok: false, error: 'forbidden' })
            return
          }
          log(`${stamp()} status 200 pid=${process.pid}`)
          sendJson(res, 200, statusPayload())
        } catch (error) {
          log(`${stamp()} status handler failed: ${String(error)}`)
          sendJson(res, 500, { ok: false, error: 'internal' })
        }
      },
    }))
  } catch (error) {
    log(`${stamp()} status route registration failed: ${String(error)}`)
    throw error
  }

  try {
    disposers.push(ctx.webServer.register({
      kind: 'exact',
      path: `${PREFIX}/restart`,
      handler: async (req, res) => {
        try {
          if (!isTrustedRequest(req)) {
            sendJson(res, 403, { ok: false, error: 'forbidden' })
            return
          }
          if (!desktop) {
            // A plain `dsh web` host must never be killable through this route.
            sendJson(res, 409, { ok: false, error: 'not-desktop' })
            return
          }
          if (process.platform !== 'win32') {
            sendJson(res, 409, { ok: false, error: 'unsupported-platform' })
            return
          }
          if (port <= 0) {
            sendJson(res, 500, { ok: false, error: 'port-unavailable' })
            return
          }
          if (scheduling) {
            sendJson(res, 409, { ok: false, error: 'already-scheduled', lastRestart })
            return
          }
          scheduling = true
          let result
          try {
            result = await scheduleRestart({
              port,
              targetPid: process.ppid,
              hostPid: process.pid,
              appExecutable: process.execPath,
            })
          } finally {
            scheduling = false
          }
          log(`${stamp()} restart requested ok=${String(result.ok)} id=${result.id} log=${result.logPath}${result.error === undefined ? '' : ` error=${result.error}`}`)
          if (!result.ok) {
            sendJson(res, 500, {
              ok: false,
              error: result.error ?? 'schedule-failed',
              id: result.id,
              logPath: result.logPath,
            })
            return
          }
          lastRestart = {
            id: result.id,
            logPath: result.logPath,
            delaySeconds: result.delaySeconds,
            scheduledAt: stamp(),
            port,
            targetPid: process.ppid,
            hostPid: process.pid,
          }
          sendJson(res, 200, {
            ok: true,
            id: result.id,
            logPath: result.logPath,
            delaySeconds: result.delaySeconds,
            scheduledAt: lastRestart.scheduledAt,
          })
        } catch (error) {
          log(`${stamp()} restart handler failed: ${String(error)}`)
          sendJson(res, 500, { ok: false, error: 'internal' })
        }
      },
    }))
  } catch (error) {
    log(`${stamp()} restart route registration failed: ${String(error)}`)
    for (const dispose of disposers.splice(0)) dispose()
    throw error
  }

  log(`${stamp()} routes registered count=${disposers.length}`)

  ctx.effect(() => () => {
    for (const dispose of disposers.splice(0)) dispose()
    log(`${stamp()} routes released`)
  }, 'restart-buttons: routes')
}
