import test from 'node:test'
import assert from 'node:assert/strict'
import { createPrivateKey, X509Certificate } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createSelfSignedCertificate, loadOrCreateCertificate } from '../lib/cert.js'
import { makeQrRows } from '../lib/qr.js'
import { CameraManager, decodeDimensions } from '../lib/camera-manager.js'
import { makePng, makeJpegHeaderOnly, makeHarness, PORTS, delay } from './helpers.mjs'

test('self-signed certificate is valid, includes exact SAN entries and reuses material', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cam-cert-'))
  try {
    const first = loadOrCreateCertificate(dir, { ips: ['127.0.0.1', '192.168.1.42'], dns: ['localhost'] })
    assert.equal(first.reused, false)
    const x = new X509Certificate(first.certPem)
    assert.match(x.subjectAltName, /DNS:localhost/)
    assert.match(x.subjectAltName, /IP Address:192\.168\.1\.42/)
    assert.equal(x.verify(x.publicKey), true)
    assert.equal(x.checkPrivateKey(createPrivateKey(first.keyPem)), true)
    const second = loadOrCreateCertificate(dir, { ips: ['192.168.1.42'], dns: ['localhost'] })
    assert.equal(second.reused, true)
    const third = loadOrCreateCertificate(dir, { ips: ['192.168.1.99'], dns: ['localhost'] })
    assert.equal(third.reused, false)
    assert.match(new X509Certificate(third.certPem).subjectAltName, /IP Address:192\.168\.1\.99/)
    // Exact SAN matching: a certificate for .42 must not satisfy a request for .4.
    const fourth = loadOrCreateCertificate(dir, { ips: ['192.168.1.4'], dns: ['localhost'] })
    assert.equal(fourth.reused, false)
    const fourthSan = new X509Certificate(fourth.certPem).subjectAltName
    assert.match(fourthSan, /IP Address:192\.168\.1\.4(?:,|$)/)
    assert.doesNotMatch(fourthSan, /IP Address:192\.168\.1\.42(?:,|$)/)
    const direct = createSelfSignedCertificate({ ips: ['10.0.0.5'] })
    assert.match(new X509Certificate(direct.certPem).subjectAltName, /IP Address:10\.0\.0\.5/)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('QR matrix is square with quiet zone', () => {
  const qr = makeQrRows('https://192.168.1.42:43123/pair#abcdefghijklmnopqrstuvwxyz0123456789')
  assert.equal(qr.rows.length, qr.size)
  assert.ok(qr.size > 21)
  assert.ok(qr.rows.every((row) => row.length === qr.size && /^[01]+$/.test(row)))
  assert.equal(qr.rows[0], '0'.repeat(qr.size))
  assert.throws(() => makeQrRows(''))
})

test('image header reader handles PNG and JPEG dimensions', () => {
  const png = makePng(320, 180)
  assert.deepEqual(decodeDimensions(png, 'image/png'), { width: 320, height: 180 })
  assert.deepEqual(decodeDimensions(makeJpegHeaderOnly(640, 480), 'image/jpeg'), { width: 640, height: 480 })
  assert.deepEqual(decodeDimensions(Buffer.from('not-an-image'), 'image/png'), {})
})

test('PC pairing link locks to one device, accepts frames and disconnects', async () => {
  const { manager, addAgent } = makeHarness()
  addAgent('s1')
  const pc = await manager.connect('s1', 'pc', { startServer: async () => PORTS, open: true })
  assert.equal(pc.ok, true)
  assert.match(pc.value.url, /^http:\/\/127\.0\.0\.1:41000\/pair#[A-Za-z0-9_-]{32}$/)
  assert.equal(pc.value.qrRows, null)
  const token = pc.value.url.split('#')[1]
  let status = manager.publicStatus('s1')
  assert.equal(status.pair.mode, 'pc')
  assert.equal(status.pair.bound, false)
  assert.equal(status.client.connected, false)

  assert.equal(manager.acceptPair({ token: 'wrong-token', deviceId: 'dev-a' }).status, 410)
  const bound = manager.acceptPair({ token, deviceId: 'dev-a' })
  assert.equal(bound.ok, true)
  // A second device cannot take over even after the first device went silent.
  manager.states.get('s1').client.lastSeenAt = Date.now() - 60_000
  assert.equal(manager.acceptPair({ token, deviceId: 'dev-b' }).status, 409)
  assert.equal(manager.acceptPair({ token, deviceId: 'dev-a' }).ok, true)
  assert.equal(manager.heartbeat({ token, deviceId: 'dev-b' }).status, 409)
  status = manager.publicStatus('s1')
  assert.equal(status.client.connected, true)
  assert.equal(status.client.mode, 'pc')

  const png = makePng(64, 48, 1)
  const up = manager.acceptFrame({ token, deviceId: 'dev-a', data: png, mediaType: 'image/png', width: 64, height: 48 })
  assert.equal(up.ok, true)
  assert.equal(up.value.seq, 1)
  status = manager.publicStatus('s1')
  assert.equal(status.frame.seq, 1)
  assert.equal(status.frame.width, 64)
  assert.equal(status.frame.height, 48)
  assert.equal(status.frame.fresh, true)
  assert.equal(manager.acceptFrame({ token, deviceId: 'dev-b', data: png, mediaType: 'image/png', width: 64, height: 48 }).status, 409)
  assert.equal(manager.acceptFrame({ token, deviceId: 'dev-a', data: png, mediaType: 'image/gif', width: 64, height: 48 }).status, 415)
  assert.equal(manager.acceptFrame({ token, deviceId: 'dev-a', data: png, mediaType: 'image/png', width: 99, height: 48 }).status, 400)
  assert.equal(manager.acceptFrame({ token, deviceId: 'dev-a', data: png, mediaType: 'image/png', width: 64, height: NaN }).status, 400)
  const truncated = manager.acceptFrame({ token, deviceId: 'dev-a', data: Buffer.from([0x89, 0x50, 0x4e, 0x47]), mediaType: 'image/png', width: 10, height: 10 })
  assert.equal(truncated.ok, false)
  assert.equal(truncated.status, 400)
  assert.equal(truncated.error, 'bad-image')

  const stopped = manager.stopFromCapture({ token, deviceId: 'dev-a' })
  assert.equal(stopped.ok, true)
  assert.equal(manager.publicStatus('s1').frame, null)
  assert.equal(manager.publicStatus('s1').pair, null)
  assert.equal(manager.acceptPair({ token, deviceId: 'dev-a' }).status, 410)
  manager.dispose()
})

test('phone pairing link uses LAN HTTPS and QR; lang query never carries the token', async () => {
  const { manager } = makeHarness()
  const phone = await manager.connect('s2', 'phone', { startServer: async () => PORTS, lang: 'en' })
  assert.equal(phone.ok, true)
  assert.match(phone.value.url, /^https:\/\/192\.168\.1\.42:41001\/pair\?lang=en#[A-Za-z0-9_-]{32}$/)
  assert.ok(Array.isArray(phone.value.qrRows) && phone.value.qrRows.length > 20)
  assert.equal(phone.value.qrRows.length, phone.value.qrSize)
  const other = await manager.connect('s2', 'phone', { startServer: async () => PORTS, lang: 'xx' })
  assert.equal(other.ok, true)
  assert.match(other.value.url, /\/pair#[A-Za-z0-9_-]{32}$/)
  assert.equal(manager.acceptPair({ token: phone.value.url.split('#')[1], deviceId: 'd' }).status, 410, 'issuing a new link invalidates the previous token')

  const off = new CameraManager({ agents: { get() {} }, attachments: {}, resolveLan: () => [], config: {} })
  const noLan = await off.connect('s3', 'phone', { startServer: async () => PORTS })
  assert.equal(noLan.ok, false)
  assert.equal(noLan.error.code, 'no-lan')
})

test('pairing token expiry is enforced and visible as no active pair', async () => {
  const { manager } = makeHarness()
  const res = await manager.connect('s4', 'pc', { startServer: async () => PORTS })
  const token = res.value.url.split('#')[1]
  manager.states.get('s4').pair.expiresAt = Date.now() - 1
  assert.equal(manager.publicStatus('s4').pair, null)
  assert.equal(manager.acceptPair({ token, deviceId: 'd' }).status, 410)
})

test('manual send saves a real attachment and queues a user message with ImageBlock', async () => {
  const { manager, addAgent, savedAttachments } = makeHarness()
  const agent = addAgent('s5')
  const res = await manager.connect('s5', 'pc', { startServer: async () => PORTS })
  const token = res.value.url.split('#')[1]
  manager.acceptPair({ token, deviceId: 'dev' })
  const png = makePng(80, 60, 2)
  manager.acceptFrame({ token, deviceId: 'dev', data: png, mediaType: 'image/png', width: 80, height: 60 })

  const sent = await manager.send('s5', { prompt: 'Что на столе?' })
  assert.equal(sent.ok, true)
  assert.equal(agent.followups.length, 1)
  const msg = agent.followups[0]
  assert.match(msg.id, /^[0-9a-f-]{36}$/)
  assert.equal(msg.role, 'user')
  assert.equal(msg.source.kind, 'user')
  assert.equal(msg.content.length, 2)
  assert.equal(msg.content[0].type, 'text')
  assert.match(msg.content[0].text, /^Кадр с камеры\. Что на столе\?$/)
  assert.equal(msg.content[1].type, 'image')
  assert.equal(msg.content[1].attachment.attachmentId, 'att-1')
  assert.equal(savedAttachments.length, 1)
  assert.equal(savedAttachments[0].name.endsWith('.png'), true)
  assert.equal(manager.publicStatus('s5').lastSent.seq, 1)
  assert.equal(manager.publicStatus('s5').lastSent.messageId, msg.id)
})

test('send rejects stale frames and non-vision models fail closed without side effects', async () => {
  const { manager, addAgent, savedAttachments, llm } = makeHarness()
  const agent = addAgent('s6')
  assert.equal((await manager.send('s6', {})).error.code, 'no-frame')
  const res = await manager.connect('s6', 'pc', { startServer: async () => PORTS })
  const token = res.value.url.split('#')[1]
  manager.acceptPair({ token, deviceId: 'dev' })
  manager.acceptFrame({ token, deviceId: 'dev', data: makePng(32, 32), mediaType: 'image/png', width: 32, height: 32 })
  manager.states.get('s6').frame.at = Date.now() - 60_000
  assert.equal((await manager.send('s6', {})).error.code, 'stale-frame')
  assert.equal(agent.followups.length, 0)

  const st = manager.states.get('s6')
  st.frame.at = Date.now()
  for (const resolveModelInfo of [
    async () => ({ inputModalities: ['text'] }),
    async () => ({}),
    async () => { throw new Error('catalog unavailable') },
  ]) {
    llm.resolveModelInfo = resolveModelInfo
    const noVision = await manager.send('s6', {})
    assert.equal(noVision.error.code, 'vision-unsupported')
  }
  assert.equal(agent.followups.length, 0)
  assert.equal(savedAttachments.length, 0)
  agent.model.current = () => { throw new Error('model catalog unavailable') }
  const brokenModel = await manager.send('s6', {})
  assert.equal(brokenModel.ok, false)
  assert.equal(brokenModel.error.code, 'vision-unsupported')
  assert.equal(savedAttachments.length, 0)
})

test('camera_live look checks vision, waits for a new frame and returns a durable image block', async () => {
  const { manager, addAgent, savedAttachments, llm } = makeHarness()
  const agent = addAgent('s7')
  const res = await manager.connect('s7', 'pc', { startServer: async () => PORTS })
  const token = res.value.url.split('#')[1]
  manager.acceptPair({ token, deviceId: 'dev' })
  const first = manager.acceptFrame({ token, deviceId: 'dev', data: makePng(40, 30, 3), mediaType: 'image/png', width: 40, height: 30 })
  assert.equal(first.ok, true)

  llm.resolveModelInfo = async () => ({ inputModalities: ['text'] })
  const unsupportedLook = await manager.getFrameForModel('s7')
  assert.equal(unsupportedLook.ok, false)
  assert.equal(unsupportedLook.error.code, 'vision-unsupported')
  assert.equal(savedAttachments.length, 0, 'look must not persist a frame for a text-only model')
  agent.model.current = () => { throw new Error('model catalog unavailable') }
  const brokenLook = await manager.getFrameForModel('s7')
  assert.equal(brokenLook.ok, false)
  assert.equal(brokenLook.error.code, 'vision-unsupported')
  assert.equal(savedAttachments.length, 0)
  agent.model.current = () => ({ provider: 'fake', model: 'vision-model' })
  llm.resolveModelInfo = async () => ({ inputModalities: ['text', 'image'] })

  const immediate = await manager.getFrameForModel('s7')
  assert.equal(immediate.ok, true)
  assert.equal(immediate.value.seq, 1)
  assert.equal(immediate.value.attachment.mediaType, 'image/png')

  const pending = manager.getFrameForModel('s7', { waitMs: 500 })
  await delay(40)
  manager.states.get('s7').frame.at = Date.now() - 20_000
  const second = manager.acceptFrame({ token, deviceId: 'dev', data: makePng(40, 30, 4), mediaType: 'image/png', width: 40, height: 30 })
  assert.equal(second.ok, true)
  const waited = await pending
  assert.equal(waited.ok, true)
  assert.equal(waited.value.seq, 2)

  const timeout = await manager.getFrameForModel('s7', { waitMs: 30 })
  assert.equal(timeout.ok, false)
  assert.equal(timeout.error.code, 'timeout')
  assert.equal((await manager.getFrameForModel('nobody')).error.code, 'no-frame')

  const startedAt = Date.now()
  const waiting = manager.getFrameForModel('s7', { waitMs: 5000 })
  await delay(20)
  manager.disconnect('s7')
  const cancelled = await waiting
  assert.equal(cancelled.ok, false)
  assert.equal(cancelled.error.code, 'timeout')
  assert.ok(Date.now() - startedAt < 1000, 'disconnect cancels a pending wait promptly')
})

test('camera_live look does not return a frame after disconnect during save', async () => {
  const { manager, addAgent, attachments } = makeHarness()
  addAgent('s7c')
  const res = await manager.connect('s7c', 'pc', { startServer: async () => PORTS })
  const token = res.value.url.split('#')[1]
  manager.acceptPair({ token, deviceId: 'dev' })
  manager.acceptFrame({ token, deviceId: 'dev', data: makePng(40, 30, 7), mediaType: 'image/png', width: 40, height: 30 })
  let release
  const gate = new Promise((resolve) => { release = resolve })
  attachments.saveImage = async (input) => {
    await gate
    return { attachmentId: 'late', mediaType: input.mediaType, bytes: input.data.length, width: 40, height: 30 }
  }
  const pending = manager.getFrameForModel('s7c')
  await delay(20)
  manager.disconnect('s7c')
  release()
  const result = await pending
  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'no-frame')
})

test('auto analysis waits for idle, does not duplicate frames and resets on new frame', async () => {
  const { manager, addAgent } = makeHarness()
  const agent = addAgent('s8')
  const res = await manager.connect('s8', 'pc', { startServer: async () => PORTS })
  const token = res.value.url.split('#')[1]
  manager.acceptPair({ token, deviceId: 'dev' })
  assert.equal(manager.setAuto('s8', { enabled: true, intervalSec: 1 }).value.auto.intervalSec, 5, 'interval is clamped to the safe minimum')
  const state = manager.states.get('s8')
  state.auto.nextRunAt = 0
  await manager._maybeAuto(state)
  assert.equal(agent.followups.length, 0, 'no frame means no request')
  assert.equal(agent.status, undefined)

  manager.acceptFrame({ token, deviceId: 'dev', data: makePng(40, 30, 5), mediaType: 'image/png', width: 40, height: 30 })
  let release
  agent.idleGate = new Promise((resolve) => { release = resolve })
  state.auto.nextRunAt = 0
  const gateRun = manager._maybeAuto(state)
  await delay(30)
  assert.equal(agent.followups.length, 0, 'auto analysis must wait while the agent is busy')
  release()
  await gateRun
  assert.equal(agent.followups.length, 1)
  assert.match(agent.followups[0].content[0].text, /^Онлайн-анализ кадра с камеры\. /)
  assert.equal(state.auto.lastQueuedSeq, 1)

  state.auto.nextRunAt = 0
  await manager._maybeAuto(state)
  assert.equal(agent.followups.length, 1, 'same frame is not analyzed twice')

  // Disabling and enabling auto analysis without a new frame must not resend.
  manager.setAuto('s8', { enabled: false })
  manager.setAuto('s8', { enabled: true, intervalSec: 5 })
  state.auto.nextRunAt = 0
  await manager._maybeAuto(state)
  assert.equal(agent.followups.length, 1, 're-enabling auto does not duplicate the last queued frame')

  manager.states.get('s8').frame.at = Date.now() - 20_000
  manager.acceptFrame({ token, deviceId: 'dev', data: makePng(40, 30, 6), mediaType: 'image/png', width: 40, height: 30 })
  state.auto.nextRunAt = 0
  await manager._maybeAuto(state)
  assert.equal(agent.followups.length, 2)
  assert.equal(state.auto.lastQueuedSeq, 2)

  manager.setAuto('s8', { enabled: false })
  state.auto.nextRunAt = 0
  await manager._maybeAuto(state)
  assert.equal(agent.followups.length, 2)
  manager.dispose()
})

test('manual send and auto analysis never queue the same frame twice', async () => {
  const { manager, addAgent } = makeHarness()
  const agent = addAgent('s10')
  const res = await manager.connect('s10', 'pc', { startServer: async () => PORTS })
  const token = res.value.url.split('#')[1]
  manager.acceptPair({ token, deviceId: 'dev' })
  manager.acceptFrame({ token, deviceId: 'dev', data: makePng(48, 36, 9), mediaType: 'image/png', width: 48, height: 36 })
  assert.equal((await manager.send('s10', {})).ok, true)
  manager.setAuto('s10', { enabled: true, intervalSec: 5 })
  const state = manager.states.get('s10')
  state.auto.nextRunAt = 0
  await manager._maybeAuto(state)
  assert.equal(agent.followups.length, 1, 'enabling auto right after a manual send must not resend that frame')
  manager.acceptFrame({ token, deviceId: 'dev', data: makePng(48, 36, 10), mediaType: 'image/png', width: 48, height: 36 })
  state.auto.nextRunAt = 0
  await manager._maybeAuto(state)
  assert.equal(agent.followups.length, 2)
  manager.dispose()
})

test('disabling or disposing auto while the agent is busy cannot send a late frame', async () => {
  const { manager, addAgent } = makeHarness()
  const agent = addAgent('s11')
  const res = await manager.connect('s11', 'pc', { startServer: async () => PORTS })
  const token = res.value.url.split('#')[1]
  manager.acceptPair({ token, deviceId: 'dev' })
  manager.acceptFrame({ token, deviceId: 'dev', data: makePng(40, 30, 11), mediaType: 'image/png', width: 40, height: 30 })
  manager.setAuto('s11', { enabled: true, intervalSec: 5 })
  const state = manager.states.get('s11')
  let release
  agent.idleGate = new Promise((resolve) => { release = resolve })
  const oldRun = manager._maybeAuto(state, state.auto.generation)
  await delay(20)
  manager.setAuto('s11', { enabled: false })
  release()
  await oldRun
  assert.equal(agent.followups.length, 0, 'disabled auto run must not send after whenIdle resolves')

  // A stale run from the old generation must not clear the busy flag of a new generation.
  manager.setAuto('s11', { enabled: true, intervalSec: 5 })
  const tokenOut = state.auto.generation
  let release2
  agent.idleGate = new Promise((resolve) => { release2 = resolve })
  const staleRun = manager._maybeAuto(state, tokenOut)
  await delay(20)
  manager.setAuto('s11', { enabled: false })
  manager.setAuto('s11', { enabled: true, intervalSec: 5 })
  state.auto.busy = true
  release2()
  await staleRun
  assert.equal(state.auto.busy, true, 'stale finally block must not touch the new generation')
  manager.dispose()
  state.auto.busy = false

  const { manager: m2, addAgent: add2 } = makeHarness()
  const a2 = add2('s12')
  const r2 = await m2.connect('s12', 'pc', { startServer: async () => PORTS })
  const t2 = r2.value.url.split('#')[1]
  m2.acceptPair({ token: t2, deviceId: 'dev' })
  m2.acceptFrame({ token: t2, deviceId: 'dev', data: makePng(40, 30, 12), mediaType: 'image/png', width: 40, height: 30 })
  m2.setAuto('s12', { enabled: true, intervalSec: 5 })
  const s2 = m2.states.get('s12')
  let release3
  a2.idleGate = new Promise((resolve) => { release3 = resolve })
  const waiting = m2._maybeAuto(s2, s2.auto.generation)
  await delay(20)
  m2.dispose()
  release3()
  await waiting
  assert.equal(a2.followups.length, 0, 'disposed manager must not send after whenIdle resolves')
  assert.equal(m2.disposed, true)
})

test('disconnect clears frame, connection and auto state; scheduler is disposable', async () => {
  const { manager } = makeHarness()
  await manager.connect('s9', 'pc', { startServer: async () => PORTS })
  manager.setAuto('s9', { enabled: true })
  const timer = manager.startScheduler()
  manager.disconnect('s9')
  const st = manager.states.get('s9')
  assert.equal(st.client, null)
  assert.equal(st.frame, null)
  assert.equal(st.auto.enabled, false)
  assert.equal(st.pair, null)
  manager.dispose()
  assert.equal(manager.scheduler, null)
  assert.ok(timer)
})
