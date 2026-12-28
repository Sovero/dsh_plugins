import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import http from 'node:http'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Config, apply, buildTool } from '../lib/index.js'
import { credentialFromBody, credentialFromHeaders } from '../lib/capture-credential.js'
import { makeHarness, makePng, PORTS } from './helpers.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

test('manifest, patch and metadata are coherent', () => {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  assert.equal(pkg.name, 'dsh-camera-live')
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.exports['.'], './lib/index.js')
  assert.equal(pkg.exports['./client'], './lib/client.js')
  assert.equal(pkg.exports['./icon'], './icon.svg')
  assert.equal(pkg.dsh.client.immediately, true)
  assert.equal(pkg.engines.dsh, '^0.4.0-alpha.1')
  const patch = readFileSync(join(root, 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /id:\s*dsh-camera-live/)
  assert.match(patch, /name:\s*dsh-camera-live/)
  assert.equal(pkg.dependencies['@deepseek-ai/schemastery'], '3.20.0')
  for (const file of ['index.js', 'client.js', 'camera-manager.js', 'pair-server.js', 'capture-page.js', 'cert.js', 'qr.js', 'open-browser.js', 'http-util.js', 'capture-credential.js', 'vendor/qrcode.mjs']) {
    assert.ok(readFileSync(join(root, 'lib', file), 'utf8').length > 50, file)
  }
  for (const file of ['ru', 'en', 'zh']) {
    const meta = JSON.parse(readFileSync(join(root, 'locale', file + '.json'), 'utf8'))
    assert.ok(meta.meta.title && meta.meta.description)
  }
  const icon = readFileSync(join(root, 'icon.svg'), 'utf8')
  assert.match(icon, /^<svg width="36" height="36"/)
  assert.ok(!/<script|onload=|foreignObject/.test(icon))
})

test('Config exposes defaults for every tunable value', () => {
  const defaults = Config({})
  assert.equal(defaults.pairTtlMs, 600_000)
  assert.equal(defaults.connectionTtlMs, 7000)
  assert.equal(defaults.frameFreshMs, 15_000)
  assert.equal(defaults.maxFrameBytes, 2_000_000)
  assert.equal(defaults.minAutoIntervalSec, 5)
  assert.equal(defaults.maxAutoIntervalSec, 3600)
  assert.equal(defaults.defaultAutoIntervalSec, 10)
  assert.equal(defaults.publicHost, '')
  assert.equal(Config({ publicHost: 'camera.local' }).publicHost, 'camera.local')
})

test('capture credential helpers normalize body and header inputs', () => {
  assert.deepEqual(credentialFromBody({ token: ' tok ', deviceId: ' dev ' }), { token: 'tok', deviceId: 'dev' })
  assert.deepEqual(credentialFromBody({}), { token: '', deviceId: '' })
  assert.deepEqual(credentialFromHeaders({ 'x-camera-token': ' tok ', 'x-camera-device': ' dev ' }), { token: 'tok', deviceId: 'dev' })
  assert.deepEqual(credentialFromHeaders({ 'x-camera-token': ['array'] }), { token: '', deviceId: '' })
})

test('camera_live tool status and look expose a real image block', async () => {
  const { manager, addAgent, savedAttachments } = makeHarness()
  addAgent('s-tool')
  const tool = buildTool(manager)
  const statusOff = await tool.execute({ action: 'status' }, { agent: { id: 's-tool' } })
  assert.equal(statusOff.ok, true)
  assert.match(statusOff.message, /не подключена/)
  assert.deepEqual(tool.output.render({ action: 'status' }, statusOff), [{ type: 'text', text: statusOff.message }])

  const notYet = await tool.execute({ action: 'look' }, { agent: { id: 's-tool' } })
  assert.equal(notYet.ok, false)
  assert.equal(notYet.code, 'no-frame')

  const res = await manager.connect('s-tool', 'phone', { startServer: async () => PORTS })
  manager.acceptPair({ token: res.value.url.split('#')[1], deviceId: 'phone' })
  manager.acceptFrame({ token: res.value.url.split('#')[1], deviceId: 'phone', data: makePng(120, 90, 8), mediaType: 'image/png', width: 120, height: 90 })

  const statusOn = await tool.execute({ action: 'status' }, { agent: { id: 's-tool' } })
  assert.match(statusOn.message, /смартфон/)
  assert.match(statusOn.message, /Автоанализ выключен/)

  const looked = await tool.execute({ action: 'look' }, { agent: { id: 's-tool' } })
  assert.equal(looked.ok, true)
  assert.equal(looked.seq, 1)
  assert.equal(looked.width, 120)
  assert.equal(savedAttachments.length, 1)
  const rendered = tool.output.render({ action: 'look' }, looked)
  assert.equal(rendered.length, 2)
  assert.equal(rendered[0].type, 'text')
  assert.equal(rendered[1].type, 'image')
  assert.equal(rendered[1].attachment.attachmentId, looked.attachment.attachmentId)
  assert.equal(tool.presentCall({ action: 'look' }).title, 'Посмотреть в камеру')

  const noSession = await tool.execute({ action: 'look' }, {})
  assert.equal(noSession.ok, false)
  assert.equal(noSession.code, 'no-session')
})

test('apply wires Config, authenticated routes, sequence checks and pairing headers', async () => {
  const agent = { id: 's-int', followup() {}, model: { current() { return { provider: 'p', model: 'vision' } } } }
  const tools = new Map()
  const routes = []
  const disposers = []
  const ctx = {
    agents: { get: (id) => (id === 's-int' ? agent : undefined) },
    attachments: { async saveImage(input) { return { attachmentId: 'att-int', mediaType: input.mediaType, bytes: input.data.length } } },
    logger: { info() {}, warn() {}, error() {} },
    tools: { register(tool) { tools.set(tool.name, tool); return () => tools.delete(tool.name) } },
    webServer: { register(route) { routes.push(route); return () => {} } },
    get(name) { return name === 'llm' ? { async resolveModelInfo() { return { inputModalities: ['text', 'image'] } } } : undefined },
    effect(callback) { const dispose = callback(); if (typeof dispose === 'function') disposers.push(dispose); return () => {} },
  }
  apply(ctx, Config({}))
  assert.ok(tools.has('camera_live'))
  assert.equal(routes[0].path, '/camera-live-api')
  const server = http.createServer((req, res) => { void routes[0].handler(req, res) })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    const connect = await fetch(`${base}/camera-live-api/connect`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: 's-int', mode: 'pc', open: false, lang: 'en' }),
    }).then((response) => response.json())
    assert.equal(connect.ok, true)
    const pairUrl = new URL(connect.value.url)
    assert.equal(pairUrl.searchParams.get('lang'), 'en')
    assert.equal(pairUrl.hash.length, 33)
    const token = pairUrl.hash.slice(1)
    const pairOrigin = pairUrl.origin
    const paired = await fetch(`${pairOrigin}/api/pair`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, deviceId: 'dev-int' }),
    })
    assert.equal(paired.status, 200)
    const png = makePng(24, 24, 13)
    const sentFrame = await fetch(`${pairOrigin}/api/frame`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Camera-Token': token, 'X-Camera-Device': 'dev-int' },
      body: JSON.stringify({ image: `data:image/png;base64,${png.toString('base64')}`, width: 24, height: 24 }),
    })
    assert.equal(sentFrame.status, 200)

    const stale = await fetch(`${base}/camera-live-api/frame?sessionId=s-int&seq=99`)
    assert.equal(stale.status, 409)
    const fresh = await fetch(`${base}/camera-live-api/frame?sessionId=s-int&seq=1`)
    assert.equal(fresh.status, 200)
    assert.equal(fresh.headers.get('x-frame-seq'), '1')
    assert.deepEqual(Buffer.from(await fresh.arrayBuffer()), png)
    const state = await fetch(`${base}/camera-live-api/state?sessionId=s-int`).then((response) => response.json())
    assert.equal(state.value.client.connected, true)
    assert.equal(state.value.frame.seq, 1)
  } finally {
    await new Promise((resolve) => server.close(resolve))
    for (const dispose of disposers.reverse()) { try { dispose() } catch {} }
    await new Promise((resolve) => setTimeout(resolve, 30))
  }
})
