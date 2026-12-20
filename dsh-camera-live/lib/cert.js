// Self-signed TLS certificate for the LAN capture page. No external binaries or
// npm dependencies: DER/X.509 is assembled with node:crypto and ECDSA P-256.
import { createHash, createPrivateKey, generateKeyPairSync, randomBytes, sign, X509Certificate } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

function derLength(n) {
  if (n < 0x80) return Buffer.from([n])
  const bytes = []
  let value = n
  while (value > 0) { bytes.unshift(value & 0xff); value >>= 8 }
  return Buffer.from([0x80 | bytes.length, ...bytes])
}
function tlv(tag, content) {
  const body = Buffer.isBuffer(content) ? content : Buffer.concat(content)
  return Buffer.concat([Buffer.from([tag]), derLength(body.length), body])
}
const seq = (...parts) => tlv(0x30, parts)
const set = (...parts) => tlv(0x31, parts)
const explicit = (n, ...parts) => tlv(0xa0 + n, parts)
function integer(value) {
  let buf = Buffer.isBuffer(value) ? value : Buffer.from([value])
  while (buf.length > 1 && buf[0] === 0 && (buf[1] & 0x80) === 0) buf = buf.subarray(1)
  if (buf[0] & 0x80) buf = Buffer.concat([Buffer.from([0]), buf])
  return tlv(0x02, buf)
}
function oid(dotted) {
  const arcs = dotted.split('.').map(Number)
  const out = [40 * arcs[0] + arcs[1]]
  for (const arc of arcs.slice(2)) {
    if (arc < 0x80) { out.push(arc); continue }
    const chunk = [arc & 0x7f]
    let v = arc >> 7
    while (v > 0) { chunk.unshift((v & 0x7f) | 0x80); v >>= 7 }
    out.push(...chunk)
  }
  return tlv(0x06, Buffer.from(out))
}
const utf8 = (value) => tlv(0x0c, Buffer.from(value, 'utf8'))
const utcTime = (date) => {
  const s = date.toISOString().replace(/[-:T]/g, '').slice(2, 14) + 'Z'
  return tlv(0x17, Buffer.from(s, 'ascii'))
}
const bool = (value) => tlv(0x01, Buffer.from([value ? 0xff : 0x00]))
const octet = (buffer) => tlv(0x04, buffer)
function bitString(buffer, unused = 0) {
  return tlv(0x03, Buffer.concat([Buffer.from([unused]), buffer]))
}
function name(commonName) {
  return seq(set(seq(oid('2.5.4.3'), utf8(commonName))), set(seq(oid('2.5.4.10'), utf8(commonName))))
}
function ipv4Bytes(ip) {
  const parts = ip.split('.').map(Number)
  return Buffer.from(parts)
}
function extension(dotted, critical, value) {
  return critical ? seq(oid(dotted), bool(true), octet(value)) : seq(oid(dotted), octet(value))
}

/** Build an X.509 v3 self-signed ECDSA P-256 certificate with the given SANs. */
export function createSelfSignedCertificate({ ips = ['127.0.0.1'], dns = ['localhost'], days = 364, commonName = 'DSH Camera Live' } = {}) {
  if (days < 1 || days > 397) throw new Error('certificate lifetime must be 1..397 days')
  const cleanIps = [...new Set(ips.filter((ip) => /^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip) && ip.split('.').every((p) => Number(p) <= 255)))]
  if (!cleanIps.includes('127.0.0.1')) cleanIps.push('127.0.0.1')
  const cleanDns = [...new Set(dns.filter((d) => /^[a-zA-Z0-9.-]+$/.test(d)))]
  if (!cleanDns.includes('localhost')) cleanDns.push('localhost')

  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  const spki = publicKey.export({ type: 'spki', format: 'der' })
  const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' })
  const sigAlg = seq(oid('1.2.840.10045.4.3.2'))

  const serial = randomBytes(16)
  serial[0] &= 0x7f
  if (serial.every((b) => b === 0)) serial[serial.length - 1] = 1

  const now = Date.now()
  const notBefore = new Date(now - 24 * 60 * 60 * 1000)
  const notAfter = new Date(now + days * 24 * 60 * 60 * 1000)

  const sanNames = [
    ...cleanDns.map((d) => tlv(0x82, Buffer.from(d, 'ascii'))),
    ...cleanIps.map((ip) => tlv(0x87, ipv4Bytes(ip))),
  ]
  const keyId = createHash('sha1').update(spki).digest()
  const extensions = [
    extension('2.5.29.19', true, seq(bool(true))),
    extension('2.5.29.15', true, bitString(Buffer.from([0x84]), 2)),
    extension('2.5.29.37', false, seq(oid('1.3.6.1.5.5.7.3.1'))),
    extension('2.5.29.17', false, seq(...sanNames)),
    extension('2.5.29.14', false, octet(keyId)),
    extension('2.5.29.35', false, seq(tlv(0x80, keyId))),
  ]
  const tbs = seq(
    explicit(0, integer(2)),
    integer(serial),
    sigAlg,
    name(commonName),
    seq(utcTime(notBefore), utcTime(notAfter)),
    name(commonName),
    spki,
    explicit(3, seq(...extensions)),
  )
  const signature = sign('sha256', tbs, privateKey)
  const der = seq(tbs, sigAlg, bitString(signature))
  const b64 = der.toString('base64').match(/.{1,64}/g).join('\n')
  const certPem = `-----BEGIN CERTIFICATE-----\n${b64}\n-----END CERTIFICATE-----\n`
  return { certPem, keyPem: privatePem, der, notBefore, notAfter, ips: cleanIps, dns: cleanDns }
}

/**
 * Load a previously generated certificate when it still covers all SANs and
 * remains valid; otherwise create and persist a replacement (0600 private key).
 */
export function loadOrCreateCertificate(dir, { ips = [], dns = ['localhost'] } = {}) {
  mkdirSync(dir, { recursive: true })
  const certFile = join(dir, 'capture-cert.pem')
  const keyFile = join(dir, 'capture-key.pem')
  const wantedIps = [...new Set(['127.0.0.1', ...ips])]
  if (existsSync(certFile) && existsSync(keyFile)) {
    try {
      const certPem = readFileSync(certFile, 'utf8')
      const keyPem = readFileSync(keyFile, 'utf8')
      const cert = new X509Certificate(certPem)
      const sanEntries = String(cert.subjectAltName || '').split(',').map((entry) => entry.trim()).filter(Boolean)
      const coversIps = wantedIps.every((ip) => sanEntries.includes(`IP Address:${ip}`))
      const coversDns = dns.every((domain) => sanEntries.includes(`DNS:${domain}`))
      const valid = new Date(cert.validTo).getTime() > Date.now() + 7 * 24 * 60 * 60 * 1000
      // Validate that the key belongs to the certificate as well.
      createPrivateKey(keyPem)
      if (coversIps && coversDns && valid && cert.checkPrivateKey(createPrivateKey(keyPem))) {
        return { certPem, keyPem, reused: true }
      }
    } catch {
      // fall through and regenerate
    }
  }
  const generated = createSelfSignedCertificate({ ips: wantedIps, dns })
  writeFileSync(certFile, generated.certPem, { encoding: 'utf8', mode: 0o600 })
  writeFileSync(keyFile, generated.keyPem, { encoding: 'utf8', mode: 0o600 })
  return { certPem: generated.certPem, keyPem: generated.keyPem, reused: false }
}
