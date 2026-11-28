// Shared headless-Chrome driver for the plugin's live checks.
// Mints the browser-session cookie from the stored DSH credential, so the GUI
// opens authenticated without touching the user's own browser profile.
// usage: const gui = await require('./gui.cjs').open()
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawn } = require('node:child_process')
const { createHash, createHmac } = require('node:crypto')

/** First existing Chrome executable from the usual install locations. */
function resolveChrome() {
  const candidates = [
    process.env.DSH_E2E_CHROME,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    process.env.LOCALAPPDATA === undefined ? undefined : path.join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter((entry) => typeof entry === 'string' && entry !== '')
  const found = candidates.find((entry) => fs.existsSync(entry))
  if (found === undefined) throw new Error('Chrome not found; set DSH_E2E_CHROME to the executable path')
  return found
}

const CHROME = resolveChrome()
const PORT = 9333
/** Verification artifacts stay outside the delivered package. */
const OUT_DIR = process.env.DSH_EXPERTS_SHOTS || path.join(__dirname, '..', '..', 'artifacts', 'dsh-experts-shots')
/** DSH data home; the browser-session grant lives here. */
const DSH_HOME = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
const CREDENTIALS = path.join(DSH_HOME, '.credentials.yaml')
/** Fresh profile per run: a recycled one can stay locked by a previous headless Chrome. */
const PROFILE = path.join(OUT_DIR, 'chrome-profile-' + process.pid + '-' + Date.now())

const b64url = (buf) => Buffer.from(buf).toString('base64').replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '')
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms) })

function readSecret() {
  const text = fs.readFileSync(CREDENTIALS, 'utf8')
  const match = /client-connection\/browser-session:\s*\n\s*kind: grant\s*\n\s*payload:\s*\n\s*version: 1\s*\n\s*secret: ([A-Za-z0-9_-]+)/u.exec(text)
  if (!match) throw new Error('browser-session secret not found in ' + CREDENTIALS)
  return Buffer.from(match[1].replaceAll('-', '+').replaceAll('_', '/'), 'base64')
}

function cookieFor(secret, authority) {
  const now = Date.now()
  const body = b64url(Buffer.from(JSON.stringify({
    version: 1, authority, issuedAt: now, expiresAt: now + 24 * 60 * 60 * 1000,
  }), 'utf8'))
  return {
    name: 'dsh-auth-' + b64url(createHash('sha256').update(authority).digest()),
    value: 'v1.' + body + '.' + b64url(createHmac('sha256', secret).update(body).digest()),
  }
}

class Cdp {
  constructor(ws) {
    this.ws = ws
    this.nextId = 1
    this.pending = new Map()
    /** CDP events (messages without an id), for console/exception assertions. */
    this.events = []
    ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data)
      if (message.id === undefined) {
        this.events.push(message)
        return
      }
      const entry = this.pending.get(message.id)
      if (entry === undefined) return
      this.pending.delete(message.id)
      if (message.error) entry.reject(new Error(JSON.stringify(message.error)))
      else entry.resolve(message.result)
    })
  }
  send(method, params = {}) {
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }
  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text + ' ' + (result.exceptionDetails.exception?.description || ''))
    return result.result.value
  }
  close() {
    try { this.ws.close() } catch {}
  }
}

/** Click the first control whose visible text or aria-label equals one of `labels`. */
const CLICK_BY_TEXT = `(labels) => {
  const candidates = [...document.querySelectorAll('button, [role="button"], a, [role="menuitem"], [role="switch"]')]
  for (const label of labels) {
    const hit = candidates.find((element) => (element.innerText || '').trim() === label || element.getAttribute('aria-label') === label)
    if (hit) { hit.click(); return label }
  }
  return null
}`

/**
 * Launch headless Chrome, authenticate the page, and hand back the driver.
 * @param {{ url?: string, scheme?: 'dark'|'light' }} [options]
 */
async function open(options = {}) {
  const url = options.url || process.env.DSH_WEB_URL || 'http://127.0.0.1:61644'
  fs.mkdirSync(OUT_DIR, { recursive: true })
  fs.rmSync(PROFILE, { recursive: true, force: true })
  const cookie = cookieFor(readSecret(), new URL(url).host)

  const chrome = spawn(CHROME, [
    '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
    '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars',
    '--window-size=1440,900', '--force-device-scale-factor=1', 'about:blank',
  ], { detached: true, stdio: 'ignore' })
  chrome.unref()

  let version
  for (let attempt = 0; attempt < 80 && version === undefined; attempt += 1) {
    try {
      version = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()
    } catch {
      await sleep(250)
    }
  }
  if (version === undefined) throw new Error('chrome did not expose CDP')

  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
  const page = targets.find((target) => target.type === 'page')
  const ws = await new Promise((resolve, reject) => {
    const socket = new WebSocket(page.webSocketDebuggerUrl)
    socket.addEventListener('open', () => resolve(socket), { once: true })
    socket.addEventListener('error', reject, { once: true })
  })
  const cdp = new Cdp(ws)
  await cdp.send('Network.enable')
  await cdp.send('Page.enable')
  await cdp.send('Runtime.enable')
  await cdp.send('Log.enable')
  await cdp.send('Network.setCookie', { name: cookie.name, value: cookie.value, url, path: '/' })

  const shots = []

  const api = {
    cdp,
    chrome,
    url,
    /** Reload the app and wait until the shell has painted. */
    async load(scheme) {
      if (scheme !== undefined) {
        await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] })
      }
      await cdp.send('Page.navigate', { url })
      for (let attempt = 0; attempt < 60; attempt += 1) {
        const ready = await cdp.evaluate('document.readyState === "complete" && !!document.body && document.body.children.length > 0').catch(() => false)
        if (ready) break
        await sleep(400)
      }
      await sleep(2500)
      return api
    },
    /** Screenshot the viewport, or one element rect at 2x. */
    async shot(name, clip) {
      const data = await cdp.send('Page.captureScreenshot', clip
        ? { format: 'png', clip: { ...clip, scale: 2 } }
        : { format: 'png', captureBeyondViewport: false })
      const file = path.join(OUT_DIR, name + '.png')
      fs.writeFileSync(file, Buffer.from(data.data, 'base64'))
      shots.push(file)
      return file
    },
    async clickByText(labels) {
      return cdp.evaluate(`(${CLICK_BY_TEXT})(${JSON.stringify(labels)})`)
    },
    /** Dismiss the one-time preview notice and any modal that blocks the flow. */
    async dismissNotices() {
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const clicked = await api.clickByText(['Продолжить', 'Continue', 'Понятно', 'Got it', 'Закрыть', 'Close'])
        await sleep(600)
        const blocked = await cdp.evaluate('!!document.querySelector(\'[role="dialog"]\')')
        if (!blocked) return clicked
      }
      return null
    },
    /** Send a key chord (e.g. Ctrl/Cmd + comma). */
    async key(code, key, virtualKeyCode, modifiers = 2) {
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', modifiers, key, code, windowsVirtualKeyCode: virtualKeyCode })
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', modifiers, key, code, windowsVirtualKeyCode: virtualKeyCode })
    },
    async close() {
      api.cdp.close()
      // Only this run's tree: never touch the user's own Chrome.
      const { spawnSync } = require('node:child_process')
      try { spawnSync('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' }) } catch {}
      // Headless helpers can outlive the parent: match them by this run's profile path.
      try {
        const listed = spawnSync('powershell', ['-NoProfile', '-Command',
          `Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*${path.basename(PROFILE)}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`,
        ], { stdio: 'ignore' })
        void listed
      } catch {}
      await sleep(800)
      try { fs.rmSync(PROFILE, { recursive: true, force: true }) } catch {}
    },
    shots,
  }
  return api
}

module.exports = { open, sleep, OUT_DIR }
