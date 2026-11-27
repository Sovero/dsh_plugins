// Watch the Host-backed theme preference by re-reading the GUI index document.
// The index embeds the durable preference (boot script) and the matching boot
// canvas colour, so any write to the preference shows up here without touching
// the browser session.
// usage: node tools/pref-watch.cjs [url] [seconds]
const { createHash, createHmac } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

const URL_ARG = process.argv[2] || process.env.DSH_GUI_URL || 'http://127.0.0.1:61644'
const SECONDS = Number(process.argv[3] || 600)
const CREDENTIALS = process.env.DSH_CREDENTIALS
  || path.join(process.env.USERPROFILE || process.env.HOME || '', '.dsh', '.credentials.yaml')
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms) })
const b64url = (buf) => Buffer.from(buf).toString('base64').replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '')

function readSecret() {
  const text = fs.readFileSync(CREDENTIALS, 'utf8')
  const match = /client-connection\/browser-session:\s*\n\s*kind: grant\s*\n\s*payload:\s*\n\s*version: 1\s*\n\s*secret: ([A-Za-z0-9_-]+)/u.exec(text)
  if (!match) throw new Error('secret not found')
  return Buffer.from(match[1].replaceAll('-', '+').replaceAll('_', '/'), 'base64')
}

function cookieFor(secret, authority) {
  const now = Date.now()
  const body = b64url(Buffer.from(JSON.stringify({ version: 1, authority, issuedAt: now, expiresAt: now + 86400000 }), 'utf8'))
  return {
    name: 'dsh-auth-' + b64url(createHash('sha256').update(authority).digest()),
    value: 'v1.' + body + '.' + b64url(createHmac('sha256', secret).update(body).digest()),
  }
}

async function main() {
  const authority = new URL(URL_ARG).host
  const cookie = cookieFor(readSecret(), authority)
  const read = async () => {
    const response = await fetch(URL_ARG, { headers: { cookie: `${cookie.name}=${cookie.value}` } })
    const html = await response.text()
    const preference = /const preference = "([^"]+)"/u.exec(html)?.[1] ?? '?'
    const canvas = /body\{background-color:([^;]+);/u.exec(html)?.[1] ?? '?'
    const darkMedia = /@media\(prefers-color-scheme:dark\)/u.test(html)
    return { status: response.status, preference, canvas, darkMedia, length: html.length }
  }

  let previous = await read()
  console.log('start', new Date().toISOString(), JSON.stringify(previous))
  const started = Date.now()
  while ((Date.now() - started) / 1000 < SECONDS) {
    await sleep(3000)
    const current = await read().catch((error) => ({ error: String(error) }))
    if (JSON.stringify(current) === JSON.stringify(previous)) continue
    console.log(new Date().toISOString(), 'CHANGED', JSON.stringify({ from: previous, to: current }))
    previous = current
  }
  console.log('done', new Date().toISOString())
}

main().then(() => process.exit(0), (error) => {
  console.error('FAILED', error)
  process.exit(1)
})
