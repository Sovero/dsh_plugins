/**
 * dsh_devbench — `dev_shot`: my own eyes on the live GUI.
 *
 * A private headless Chrome opens the running DSH page with a freshly minted
 * browser-session cookie, waits for the requested element and saves one PNG.
 * Adapted from the workshop's proven driver in
 * `dsh-experts-plgn/tools/gui.cjs` (same author, MIT).
 *
 * @module dsh_devbench/lib/shot
 */

import { spawn, spawnSync } from 'node:child_process'
import { createHash, createHmac } from 'node:crypto'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { dshHome, messageOf, scratchDir } from './util.js'

/** Chrome discovery order; `DSH_DEV_CHROME` wins. */
const CHROME_CANDIDATES = [
  process.env.DSH_DEV_CHROME,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  process.env.LOCALAPPDATA === undefined ? undefined : join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe'),
  process.env.LOCALAPPDATA === undefined ? undefined : join(process.env.LOCALAPPDATA, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
]

/** One CDP command may not hang the whole call. */
const CDP_TIMEOUT_MS = 20_000

/** @param {number} ms */
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms) })

/**
 * @param {import('cordis').Context} ctx
 * @param {{
 *   url?: string,
 *   hash?: string,
 *   selector?: string,
 *   theme?: 'light' | 'dark' | 'system',
 *   width?: number,
 *   height?: number,
 *   waitMs?: number,
 *   probe?: string,
 * }} input
 * @returns {Promise<Record<string, unknown>>}
 */
export async function capture(ctx, input) {
  const url = resolveUrl(ctx, input)
  const chrome = resolveChrome()
  const width = clamp(input.width, 320, 2560, 1440)
  const height = clamp(input.height, 240, 2000, 900)
  const selector = typeof input.selector === 'string' ? input.selector.trim() : ''
  const theme = input.theme === 'dark' || input.theme === 'light' ? input.theme : 'system'
  const waitMs = clamp(input.waitMs, 500, 60_000, 6000)

  const cookie = cookieFor(readSecret(), new URL(url).host)
  const profile = scratchDir('chrome', `profile-${process.pid}-${Date.now()}`)
  const port = 9300 + Math.floor(Math.random() * 600)

  /** @type {import('node:child_process').ChildProcess | null} */
  let process_ = null
  /** @type {Cdp | null} */
  let cdp = null
  try {
    process_ = spawn(chrome, [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      `--window-size=${width},${height}`,
      'about:blank',
    ], { detached: true, stdio: 'ignore' })
    process_.unref()

    const endpoint = await waitForEndpoint(port)
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
    const page = Array.isArray(targets) ? targets.find((target) => target.type === 'page') : undefined
    if (page === undefined) throw new Error('Chrome не открыл ни одной страницы.')
    cdp = await Cdp.connect(String(page.webSocketDebuggerUrl))

    await cdp.send('Network.enable')
    await cdp.send('Page.enable')
    await cdp.send('Runtime.enable')
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
    if (theme !== 'system') {
      await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }] })
    }
    await cdp.send('Network.setCookie', { name: cookie.name, value: cookie.value, url, path: '/' })
    await cdp.send('Page.navigate', { url })

    await waitForPaint(cdp, waitMs)
    const selectorFound = selector === '' ? null : await waitForSelector(cdp, selector, waitMs)
    await sleep(600)
    const meta = await cdp.evaluate('({ title: document.title, href: location.href })').catch(() => null)
    const probe = typeof input.probe === 'string' && input.probe.trim() !== ''
      ? await cdp.evaluate(input.probe.trim()).catch((error) => ({ error: messageOf(error) }))
      : undefined

    const clip = selectorFound === true ? await rectOf(cdp, selector) : null
    const screenshot = await cdp.send('Page.captureScreenshot', clip === null
      ? { format: 'png', captureBeyondViewport: false }
      : { format: 'png', clip: { ...clip, scale: 2 } })

    const dir = scratchDir('shots')
    const file = join(dir, `shot-${stamp()}.png`)
    const buffer = Buffer.from(String(screenshot.data ?? ''), 'base64')
    writeFileSync(file, buffer)
    const size = pngSize(buffer)
    return {
      ok: true,
      path: file,
      url,
      href: typeof meta?.href === 'string' ? meta.href : null,
      title: typeof meta?.title === 'string' ? meta.title : null,
      width: size.width,
      height: size.height,
      bytes: buffer.length,
      selector: selector === '' ? null : selector,
      selectorFound,
      probe,
      theme,
    }
  } catch (error) {
    return { ok: false, error: { code: 'shot-failed', message: messageOf(error) }, url }
  } finally {
    try { cdp?.close() } catch { /* already closed */ }
    killTree(process_)
    await removeProfile(profile)
  }
}

/**
 * @param {import('cordis').Context} ctx
 * @param {{ url?: string, hash?: string }} input
 * @returns {string}
 */
function resolveUrl(ctx, input) {
  const explicit = typeof input.url === 'string' && input.url.trim() !== '' ? input.url.trim() : ''
  if (explicit !== '') return explicit
  const server = ctx.get('webServer')
  const app = ctx.get('webApp')
  const origin = typeof server?.getOrigin === 'function'
    ? String(server.getOrigin())
    : typeof app?.getAdvertisedUrl === 'function'
      ? String(app.getAdvertisedUrl())
      : ''
  if (origin === '') throw new Error('Не удалось определить адрес GUI: передайте url.')
  const hash = typeof input.hash === 'string' && input.hash.trim() !== '' ? input.hash.trim() : ''
  return hash === '' ? origin : `${origin.replace(/\/+$/u, '')}${hash.startsWith('#') ? hash : `#${hash}`}`
}

/** @returns {string} */
function resolveChrome() {
  const found = CHROME_CANDIDATES.filter((entry) => typeof entry === 'string' && entry !== '').find((entry) => existsSync(entry))
  if (found === undefined) throw new Error('Chrome не найден: задайте DSH_DEV_CHROME путём к исполняемому файлу.')
  return found
}

/** @returns {Buffer} the browser-session secret of this install. */
function readSecret() {
  const file = join(dshHome(), '.credentials.yaml')
  if (!existsSync(file)) throw new Error(`Нет файла учётных данных: ${file}`)
  const text = readFileSync(file, 'utf8')
  const match = /client-connection\/browser-session:\s*\n\s*kind: grant\s*\n\s*payload:\s*\n\s*version: 1\s*\n\s*secret: ([A-Za-z0-9_-]+)/u.exec(text)
  if (match === null) throw new Error(`В ${file} нет секрета browser-session.`)
  return Buffer.from(match[1].replaceAll('-', '+').replaceAll('_', '/'), 'base64')
}

/** @param {Buffer} secret @param {string} authority */
function cookieFor(secret, authority) {
  const now = Date.now()
  const body = b64url(Buffer.from(JSON.stringify({
    version: 1,
    authority,
    issuedAt: now,
    expiresAt: now + 24 * 60 * 60 * 1000,
  }), 'utf8'))
  return {
    name: `dsh-auth-${b64url(createHash('sha256').update(authority).digest())}`,
    value: `v1.${body}.${b64url(createHmac('sha256', secret).update(body).digest())}`,
  }
}

/** @param {Buffer | string} value @returns {string} */
function b64url(value) {
  return Buffer.from(value).toString('base64').replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '')
}

/**
 * @param {number} port
 * @returns {Promise<Record<string, unknown>>}
 */
async function waitForEndpoint(port) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`)
      if (response.ok) return await response.json()
    } catch {
      // Chrome is still starting.
    }
    await sleep(250)
  }
  throw new Error('Chrome не открыл порт отладки.')
}

/**
 * @param {Cdp} cdp
 * @param {number} waitMs
 */
async function waitForPaint(cdp, waitMs) {
  const deadline = Date.now() + waitMs
  while (Date.now() < deadline) {
    const ready = await cdp.evaluate('document.readyState === "complete" && !!document.body && document.body.children.length > 0')
      .catch(() => false)
    if (ready === true) return
    await sleep(300)
  }
}

/**
 * @param {Cdp} cdp
 * @param {string} selector
 * @param {number} waitMs
 * @returns {Promise<boolean>}
 */
async function waitForSelector(cdp, selector, waitMs) {
  const deadline = Date.now() + waitMs
  const expression = `!!document.querySelector(${JSON.stringify(selector)})`
  while (Date.now() < deadline) {
    const found = await cdp.evaluate(expression).catch(() => false)
    if (found === true) return true
    await sleep(250)
  }
  return false
}

/**
 * @param {Cdp} cdp
 * @param {string} selector
 * @returns {Promise<{ x: number, y: number, width: number, height: number } | null>}
 */
async function rectOf(cdp, selector) {
  const expression = `(() => {
    const element = document.querySelector(${JSON.stringify(selector)})
    if (!element) return null
    element.scrollIntoView({ block: 'center', inline: 'nearest' })
    const rect = element.getBoundingClientRect()
    return { x: Math.max(0, rect.x), y: Math.max(0, rect.y), width: rect.width, height: rect.height }
  })()`
  const value = await cdp.evaluate(expression).catch(() => null)
  if (value === null || typeof value !== 'object') return null
  const rect = /** @type {{ x: number, y: number, width: number, height: number }} */ (value)
  if (!(rect.width > 0) || !(rect.height > 0)) return null
  return { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) }
}

/** @param {import('node:child_process').ChildProcess | null} child */
function killTree(child) {
  if (child === null || typeof child.pid !== 'number') return
  try {
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
    else child.kill('SIGKILL')
  } catch {
    // A helper that already exited is the normal case.
  }
}

/** @param {string} profile */
async function removeProfile(profile) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      rmSync(profile, { recursive: true, force: true })
      return
    } catch {
      await sleep(300)
    }
  }
}

/** @param {Buffer} buffer @returns {{ width: number, height: number }} */
function pngSize(buffer) {
  if (buffer.length >= 24) return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
  return { width: 0, height: 0 }
}

/** @returns {string} a filesystem-safe timestamp. */
function stamp() {
  return new Date().toISOString().replace(/[:.]/gu, '-')
}

/**
 * @param {unknown} value
 * @param {number} min
 * @param {number} max
 * @param {number} fallback
 * @returns {number}
 */
function clamp(value, min, max, fallback) {
  const number = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback
  return Math.min(max, Math.max(min, number))
}

/** Minimal CDP client: one socket, one pending map. */
class Cdp {
  constructor(socket) {
    this.socket = socket
    this.nextId = 1
    /** @type {Map<number, { resolve: (value: any) => void, reject: (error: Error) => void, timer: NodeJS.Timeout }>} */
    this.pending = new Map()
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(String(event.data))
      if (message.id === undefined) return
      const entry = this.pending.get(message.id)
      if (entry === undefined) return
      this.pending.delete(message.id)
      clearTimeout(entry.timer)
      if (message.error !== undefined) entry.reject(new Error(JSON.stringify(message.error)))
      else entry.resolve(message.result)
    })
  }

  /** @param {string} url @returns {Promise<Cdp>} */
  static async connect(url) {
    const socket = await new Promise((resolve, reject) => {
      const instance = new WebSocket(url)
      instance.addEventListener('open', () => resolve(instance), { once: true })
      instance.addEventListener('error', () => reject(new Error('Не удалось подключиться к CDP.')), { once: true })
    })
    return new Cdp(socket)
  }

  /** @param {string} method @param {Record<string, unknown>} [params] */
  send(method, params = {}) {
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`CDP ${method} не ответил за ${CDP_TIMEOUT_MS} мс.`))
      }, CDP_TIMEOUT_MS)
      this.pending.set(id, { resolve, reject, timer })
      this.socket.send(JSON.stringify({ id, method, params }))
    })
  }

  /** @param {string} expression @returns {Promise<any>} */
  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (result?.exceptionDetails !== undefined) throw new Error(String(result.exceptionDetails.text ?? 'ошибка вычисления'))
    return result?.result?.value
  }

  close() {
    try { this.socket.close() } catch { /* already closed */ }
  }
}
