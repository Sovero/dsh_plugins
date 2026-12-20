import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import https from 'node:https'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CameraManager } from '../lib/camera-manager.js'
import { PairServer } from '../lib/pair-server.js'
import { makeHarness, makePng } from './helpers.mjs'

function request(url, { method = 'GET', body, headers = {}, rejectUnauthorized = false } = {}) {
  return new Promise((resolve, reject) => {
    const target = new URL(url)
    const lib = target.protocol === 'https:' ? https : http
    const data = body === undefined ? null : Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))
    const req = lib.request({
      hostname: target.hostname, port: target.port, path: target.pathname + target.search, method,
      rejectUnauthorized, agent: false, headers: { Connection: 'close', ...(data ? { 'Content-Length': String(data.length), 'Content-Type': 'application/json' } : {}), ...headers },
    }, (res) => {
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', () => {
        const raw = Buffer.concat(chunks)
        let json = null
        try { json = JSON.parse(raw.toString('utf8')) } catch {}
        resolve({ status: res.statusCode, headers: res.headers, raw, json, text: raw.toString('utf8') })
      })
    })
    req.on('error', reject)
    if (data) req.write(data)
    req.end()
  })
}

test('pair server: HTTPS phone flow, HTTP PC flow, capture page and token boundaries', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cam-pair-'))
  const { manager, addAgent, savedAttachments } = makeHarness({ resolveLan: () => ['127.0.0.1'] })
  addAgent('s-phone')
  addAgent('s-pc')
  const pairServer = new PairServer(manager, { dataDir: dir, resolveLan: () => ['127.0.0.1'], maxFrameBytes: 2_000_000 })
  try {
    // Phone: starts both listeners and returns the LAN HTTPS link.
    const phone = await manager.connect('s-phone', 'phone', { startServer: (mode) => pairServer.ensureStarted({ phone: mode === 'phone' }) })
    assert.equal(phone.ok, true, JSON.stringify(phone))
    assert.match(phone.value.url, /^https:\/\/127\.0\.0\.1:\d+\/pair#/)
    const httpsOrigin = phone.value.url.split('/pair#')[0]
    const httpOrigin = `http://127.0.0.1:${pairServer.ports.httpPort}`

    const health = await request(`${httpsOrigin}/health`)
    assert.equal(health.status, 200)
    assert.equal(health.json.ok, true)
    assert.equal(health.headers['cache-control'], 'no-store')
    assert.equal(health.headers['referrer-policy'], 'no-referrer')

    const page = await request(`${httpsOrigin}/pair`)
    assert.equal(page.status, 200)
    assert.match(page.text, /Камера для ассистента/)
    assert.match(page.headers['permissions-policy'], /camera=\(self\)/)
    assert.match(page.headers['content-security-policy'], /frame-ancestors 'none'/)
    assert.equal(page.headers['referrer-policy'], 'no-referrer')

    const phoneToken = phone.value.url.split('#')[1]
    const bad = await request(`${httpsOrigin}/api/pair`, { method: 'POST', body: { token: 'nope', deviceId: 'phone-1' } })
    assert.equal(bad.status, 410)
    assert.equal(bad.json.error, 'pair-expired')

    const paired = await request(`${httpsOrigin}/api/pair`, { method: 'POST', body: { token: phoneToken, deviceId: 'phone-1' } })
    assert.equal(paired.status, 200)
    assert.equal(paired.json.value.mode, 'phone')

    const png = makePng(96, 72, 7)
    const frameBody = { token: phoneToken, deviceId: 'phone-1', image: 'data:image/png;base64,' + png.toString('base64'), width: 96, height: 72 }
    const phoneHeaders = { 'X-Camera-Token': phoneToken, 'X-Camera-Device': 'phone-1' }
    const missingAuth = await request(`${httpsOrigin}/api/frame`, { method: 'POST', body: { ...frameBody, padding: 'x'.repeat(500_000) } })
    assert.equal(missingAuth.status, 401)
    assert.equal(missingAuth.json.error, 'missing-auth')
    assert.equal(manager.publicStatus('s-phone').frame, null, 'unauthenticated body must be refused before parsing')

    const frame = await request(`${httpsOrigin}/api/frame`, { method: 'POST', headers: phoneHeaders, body: frameBody })
    assert.equal(frame.status, 200, JSON.stringify(frame.json))
    assert.equal(frame.json.value.seq, 1)
    assert.equal(manager.publicStatus('s-phone').frame.width, 96)

    const badImage = await request(`${httpsOrigin}/api/frame`, { method: 'POST', headers: phoneHeaders, body: { ...frameBody, image: 'data:text/html;base64,PGgxPm5vcGU8L2gxPg==' } })
    assert.equal(badImage.status, 400)
    assert.equal(badImage.json.error, 'bad-image')

    const otherDevice = await request(`${httpsOrigin}/api/frame`, { method: 'POST', headers: { ...phoneHeaders, 'X-Camera-Device': 'phone-2' }, body: { ...frameBody, deviceId: 'phone-2' } })
    assert.equal(otherDevice.status, 409)

    const beat = await request(`${httpsOrigin}/api/heartbeat`, { method: 'POST', body: { token: phoneToken, deviceId: 'phone-1' } })
    assert.equal(beat.status, 200)

    const stopped = await request(`${httpsOrigin}/api/stop`, { method: 'POST', body: { token: phoneToken, deviceId: 'phone-1' } })
    assert.equal(stopped.status, 200)
    assert.equal(manager.publicStatus('s-phone').client.connected, false)
    assert.equal(manager.publicStatus('s-phone').frame, null)
    const afterStop = await request(`${httpsOrigin}/api/heartbeat`, { method: 'POST', body: { token: phoneToken, deviceId: 'phone-1' } })
    assert.equal(afterStop.status, 410)

    // PC uses the loopback HTTP listener and has no QR payload.
    const pc = await manager.connect('s-pc', 'pc', { startServer: (mode) => pairServer.ensureStarted({ phone: mode === 'phone' }) })
    assert.equal(pc.ok, true)
    assert.match(pc.value.url, new RegExp('^http://127\\.0\\.0\\.1:' + pairServer.ports.httpPort + '/pair#'))
    assert.equal(pc.value.qrRows, null)
    const pcToken = pc.value.url.split('#')[1]
    const pcPage = await request(`${httpOrigin}/pair`)
    assert.equal(pcPage.status, 200)
    const pcPair = await request(`${httpOrigin}/api/pair`, { method: 'POST', body: { token: pcToken, deviceId: 'pc-1' } })
    assert.equal(pcPair.status, 200)
    assert.equal(pcPair.json.value.mode, 'pc')
    const pcHeaders = { 'X-Camera-Token': pcToken, 'X-Camera-Device': 'pc-1' }
    const pcFrame = await request(`${httpOrigin}/api/frame`, { method: 'POST', headers: pcHeaders, body: { ...frameBody, token: pcToken, deviceId: 'pc-1' } })
    assert.equal(pcFrame.status, 200)
    assert.equal(savedAttachments.length, 0, 'receiving preview frames must not persist attachments')

    // Requests to auth-only endpoints are unreachable for the pairing token.
    const unknown = await request(`${httpOrigin}/camera-live-api/state?sessionId=s-pc`)
    assert.equal(unknown.status, 404)

    // Oversized payloads are refused without touching the current frame.
    const tooBig = await request(`${httpOrigin}/api/frame`, { method: 'POST', headers: pcHeaders, body: { token: pcToken, deviceId: 'pc-1', image: 'data:image/png;base64,' + 'A'.repeat(3_000_000) } })
    assert.equal(tooBig.status, 413)
    assert.equal(manager.publicStatus('s-pc').frame.seq, 1)

    // A fresh HTTPS connection sees the generated certificate with the expected subject.
    const tlsInfo = await new Promise((resolve, reject) => {
      const req = https.get(`${httpsOrigin}/health`, { rejectUnauthorized: false, agent: false, headers: { Connection: 'close' } }, (res) => {
        const socket = res.socket
        const cert = socket.getPeerCertificate()
        const protocol = socket.getProtocol?.()
        res.resume(); res.on('end', () => resolve({ subject: cert.subject, san: cert.subjectaltname, protocol }))
      })
      req.on('error', reject)
    })
    assert.equal(tlsInfo.subject.CN, 'DSH Camera Live')
    assert.match(tlsInfo.san, /IP Address:127\.0\.0\.1/)
  } finally {
    await pairServer.close()
    manager.dispose()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('pair server refuses its listener after close', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cam-pair2-'))
  const { manager } = makeHarness({ resolveLan: () => ['127.0.0.1'] })
  const pairServer = new PairServer(manager, { dataDir: dir, resolveLan: () => ['127.0.0.1'] })
  try {
    await pairServer.ensureStarted({ phone: false })
    assert.ok(pairServer.ports.httpPort > 0)
    assert.equal(pairServer.httpsServer, null, 'PC-only pairing must not open a LAN listener')
    assert.equal(pairServer.ports.httpsPort, null)
    await pairServer.close()
    await assert.rejects(() => pairServer.ensureStarted(), /closed/)
  } finally {
    manager.dispose()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('publicHost is included in the TLS certificate SAN', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cam-pair3-'))
  const { manager } = makeHarness({ config: { publicHost: 'camera.local' }, resolveLan: () => ['127.0.0.1'] })
  const pairServer = new PairServer(manager, { dataDir: dir, resolveLan: () => ['127.0.0.1'] })
  try {
    const link = await manager.connect('s-host', 'phone', {
      startServer: (mode) => pairServer.ensureStarted({ phone: mode === 'phone' }),
    })
    assert.equal(link.ok, true)
    assert.match(link.value.url, /^https:\/\/camera\.local:\d+\/pair#/)
    const san = await new Promise((resolve, reject) => {
      const req = https.get(`https://127.0.0.1:${pairServer.ports.httpsPort}/health`, { rejectUnauthorized: false, agent: false }, (res) => {
        const cert = res.socket.getPeerCertificate()
        res.resume()
        res.on('end', () => resolve(cert.subjectaltname))
      })
      req.on('error', reject)
    })
    assert.match(san, /DNS:camera\.local(?:,|$)/)
  } finally {
    await pairServer.close()
    manager.dispose()
    rmSync(dir, { recursive: true, force: true })
  }
})
