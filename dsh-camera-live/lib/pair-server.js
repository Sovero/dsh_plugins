// Pairing listener: loopback HTTP for the PC browser (a trustworthy origin for
// getUserMedia) and LAN HTTPS for a smartphone. It has no DSH cookies or APIs:
// the only authority it accepts is the high-entropy pairing token.
import http from 'node:http'
import https from 'node:https'
import { isIP } from 'node:net'
import { networkInterfaces } from 'node:os'
import { join } from 'node:path'
import { loadOrCreateCertificate } from './cert.js'
import { CAPTURE_HTML } from './capture-page.js'
import { readJson, sendJson as sendJsonBase } from './http-util.js'
import { credentialFromBody, credentialFromHeaders } from './capture-credential.js'

export function lanAddresses() {
  const found = []
  try {
    for (const list of Object.values(networkInterfaces())) {
      for (const item of list || []) {
        if (item.family !== 'IPv4' || item.internal) continue
        if (item.address.startsWith('169.254.')) continue
        found.push(item.address)
      }
    }
  } catch {}
  const score = (ip) => {
    if (ip.startsWith('192.168.')) return 0
    if (ip.startsWith('10.')) return 1
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return 2
    return 3
  }
  return [...new Set(found)].sort((a, b) => score(a) - score(b) || a.localeCompare(b))
}

function securityHeaders(extra = {}) {
  return {
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
    ...extra,
  }
}

function sendJson(res, status, payload) {
  sendJsonBase(res, status, payload, securityHeaders())
}

function parseImage(dataUrl) {
  if (typeof dataUrl !== 'string') return null
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\r\n]+)$/.exec(dataUrl)
  if (!match) return null
  const data = Buffer.from(match[2], 'base64')
  if (data.length === 0) return null
  return { mediaType: match[1], data }
}

export class PairServer {
  constructor(manager, options = {}) {
    this.manager = manager
    this.dataDir = options.dataDir
    this.logger = options.logger || null
    this.resolveLan = typeof options.resolveLan === 'function' ? options.resolveLan : lanAddresses
    this.maxFrameBytes = Number(options.maxFrameBytes || 2_000_000)
    this.httpServer = null
    this.httpsServer = null
    this.starting = null
    this.ports = null
    this.closed = false
  }

  _handler = async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1')
      const path = url.pathname
      if (req.method === 'GET' && (path === '/pair' || path === '/')) {
        const body = Buffer.from(CAPTURE_HTML, 'utf8')
        res.writeHead(200, securityHeaders({
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Length': String(body.length),
          'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        }))
        res.end(body)
        return
      }
      if (req.method === 'GET' && path === '/health') {
        sendJson(res, 200, { ok: true, service: 'dsh-camera-live-pair' })
        return
      }
      if (req.method === 'GET' && path === '/favicon.ico') {
        res.writeHead(204, securityHeaders())
        res.end()
        return
      }
      if (req.method !== 'POST') {
        sendJson(res, 404, { ok: false, error: 'not-found', message: 'Маршрут не найден.' })
        return
      }
      if (path === '/api/pair') {
        const body = await readJson(req, 32_768)
        const result = this.manager.acceptPair(credentialFromBody(body))
        sendJson(res, result.ok ? 200 : result.status || 400, result)
        return
      }
      if (path === '/api/frame') {
        const credential = credentialFromHeaders(req.headers)
        if (!credential.token || !credential.deviceId) {
          req.resume()
          sendJson(res, 401, { ok: false, error: 'missing-auth', message: 'Не переданы учетные данные камеры.' })
          return
        }
        const authorized = this.manager.authorizeCapture(credential)
        if (!authorized.ok) {
          req.resume()
          sendJson(res, authorized.status || 401, authorized)
          return
        }
        const body = await readJson(req, Math.ceil(this.maxFrameBytes * 1.45) + 32_768)
        const image = parseImage(body.image)
        if (!image) {
          sendJson(res, 400, { ok: false, error: 'bad-image', message: 'Ожидается JPEG, PNG или WebP в data URL.' })
          return
        }
        const result = this.manager.acceptFrame({
          ...credential,
          data: image.data, mediaType: image.mediaType,
          width: body.width, height: body.height,
        })
        sendJson(res, result.ok ? 200 : result.status || 400, result)
        return
      }
      if (path === '/api/heartbeat') {
        const body = await readJson(req, 16_384)
        const result = this.manager.heartbeat(credentialFromBody(body))
        sendJson(res, result.ok ? 200 : result.status || 400, result)
        return
      }
      if (path === '/api/stop') {
        const body = await readJson(req, 16_384)
        const result = this.manager.stopFromCapture(credentialFromBody(body))
        sendJson(res, result.ok ? 200 : result.status || 400, result)
        return
      }
      sendJson(res, 404, { ok: false, error: 'not-found', message: 'Маршрут не найден.' })
    } catch (error) {
      const status = Number(error && error.status) || 500
      if (status >= 500) {
        try { this.logger?.warn?.(`camera-live: pairing request failed: ${error?.message || error}`) } catch {}
      }
      if (!res.headersSent) sendJson(res, status, { ok: false, error: status === 413 ? 'too-large' : status === 400 ? 'bad-request' : 'server-error', message: status === 413 ? 'Слишком большой запрос.' : status === 400 ? 'Некорректный запрос.' : 'Ошибка приёма кадров.' })
      else { try { res.end() } catch {} }
    }
  }

  _configure(server) {
    server.headersTimeout = 15_000
    server.requestTimeout = 15_000
    server.keepAliveTimeout = 5_000
    return server
  }

  _listen(server, host) {
    return new Promise((resolve, reject) => {
      const onError = (error) => { server.off('listening', onListening); reject(error) }
      const onListening = () => { server.off('error', onError); resolve() }
      server.once('error', onError)
      server.once('listening', onListening)
      server.listen(0, host)
    })
  }

  /**
   * Start the loopback HTTP listener always, and the LAN HTTPS listener only
   * when a phone pairing is actually requested. A PC-only session therefore
   * never opens a LAN socket.
   */
  async ensureStarted(options = {}) {
    const wantPhone = options.phone === true
    if (this.closed) throw new Error('pair server is closed')
    if (this.starting) {
      await this.starting
      return this.ensureStarted(options)
    }
    this.starting = (async () => {
      if (!this.httpServer) await this._startHttp()
      if (wantPhone && !this.httpsServer) await this._startHttps()
    })()
    try {
      await this.starting
      return this.ports
    } finally {
      this.starting = null
    }
  }

  async _startHttp() {
    const httpServer = this._configure(http.createServer(this._handler))
    await this._listen(httpServer, '127.0.0.1')
    this.httpServer = httpServer
    this.ports = {
      httpPort: httpServer.address().port,
      httpsPort: this.ports?.httpsPort || null,
      lanIps: this.ports?.lanIps || [],
    }
    this.manager.setPorts?.(this.ports)
    try { this.logger?.info?.(`camera-live: приём кадров ПК слушает 127.0.0.1:${this.ports.httpPort}`) } catch {}
  }

  async _startHttps() {
    const lan = this.resolveLan()
    const publicHost = String(this.manager.publicHost || '').trim()
    const ips = publicHost && isIP(publicHost) ? [...lan, publicHost] : lan
    const dns = publicHost && !isIP(publicHost) ? ['localhost', publicHost] : ['localhost']
    const material = loadOrCreateCertificate(join(this.dataDir, 'tls'), { ips, dns })
    const httpsServer = this._configure(https.createServer({ key: material.keyPem, cert: material.certPem, minVersion: 'TLSv1.2' }, this._handler))
    try {
      await this._listen(httpsServer, '0.0.0.0')
    } catch (error) {
      try { httpsServer.close() } catch {}
      throw error
    }
    this.httpsServer = httpsServer
    this.ports = {
      httpPort: this.ports.httpPort,
      httpsPort: httpsServer.address().port,
      lanIps: lan,
    }
    this.manager.setPorts?.(this.ports)
    try { this.logger?.info?.(`camera-live: приём кадров телефона слушает 0.0.0.0:${this.ports.httpsPort} (HTTPS)` ) } catch {}
  }

  async close() {
    this.closed = true
    const servers = [this.httpServer, this.httpsServer].filter(Boolean)
    this.httpServer = null
    this.httpsServer = null
    this.ports = null
    await Promise.all(servers.map((server) => new Promise((resolve) => {
      try { server.closeAllConnections?.() } catch {}
      try { server.close(() => resolve()) } catch { resolve() }
    })))
  }
}
