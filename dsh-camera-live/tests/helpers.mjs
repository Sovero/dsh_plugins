import { deflateSync } from 'node:zlib'
import { randomUUID } from 'node:crypto'
import { CameraManager, decodeDimensions } from '../lib/camera-manager.js'

function crc32(buffer) {
  let c = 0xffffffff
  for (const byte of buffer) {
    c ^= byte
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1)
  }
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii')
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0)
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([len, typeBuf, data, crc])
}

/** Build a real indexed-color PNG with deterministic pixel content. */
export function makePng(width = 64, height = 48, seed = 0) {
  const raw = Buffer.alloc((width + 1) * height)
  let rng = (seed + 1) >>> 0
  for (let y = 0; y < height; y++) {
    raw[y * (width + 1)] = 0
    for (let x = 0; x < width; x++) {
      rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0
      raw[y * (width + 1) + 1 + x] = seed ? (rng >>> 24) & 0xff : ((x * 7 + y * 3) & 0xff)
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8; ihdr[9] = 0; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0
  const palette = Buffer.alloc(256 * 3)
  for (let i = 0; i < 256; i++) { palette[i * 3] = (i * 5) & 0xff; palette[i * 3 + 1] = 255 - i; palette[i * 3 + 2] = (i * 11 + 40) & 0xff }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('PLTE', palette), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ])
}

export function makeJpegHeaderOnly(width = 640, height = 480) {
  // SOI + APP0 + SOF0 + EOI. Enough for the dimension reader, not a decodable image.
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00])
  const sof = Buffer.from([0xff, 0xc0, 0x00, 0x11, 0x08, (height >> 8) & 0xff, height & 0xff, (width >> 8) & 0xff, width & 0xff, 0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01])
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof, Buffer.from([0xff, 0xd9])])
}

export function delay(ms) { return new Promise((resolve) => setTimeout(resolve, ms)) }

export function makeHarness(overrides = {}) {
  const agents = new Map()
  let attSeq = 0
  const savedAttachments = []
  const logger = { messages: [], info(m) { this.messages.push(['info', m]) }, warn(m) { this.messages.push(['warn', m]) }, error(m) { this.messages.push(['error', m]) } }
  const attachments = {
    async saveImage(input) {
      const dim = decodeDimensions(Buffer.from(input.data), input.mediaType)
      savedAttachments.push({ ...input, dim })
      if (!dim.width || !dim.height) throw new Error('invalid image')
      return { attachmentId: `att-${++attSeq}`, mediaType: input.mediaType, bytes: input.data.length, width: dim.width, height: dim.height, name: input.name }
    },
  }
  const llm = { async resolveModelInfo() { return { inputModalities: ['text', 'image'] } } }
  const config = { pairTtlMs: 600_000, connectionTtlMs: 7000, frameFreshMs: 15000, minAutoIntervalSec: 5, defaultAutoIntervalSec: 5, ...overrides.config }
  const manager = new CameraManager({
    agents: { get: (id) => agents.get(id) },
    attachments,
    llm,
    logger,
    openBrowser: async () => true,
    resolveLan: () => ['192.168.1.42'],
    config,
    ...overrides,
  })
  function addAgent(id, opts = {}) {
    const agent = {
      id,
      followups: [],
      followup(message) { this.followups.push(message) },
      async whenIdle() { if (this.idleGate) await this.idleGate },
      model: { current() { return opts.selection || { provider: 'fake', model: 'vision-model' } } },
      ...opts,
    }
    agents.set(id, agent)
    return agent
  }
  return { manager, agents, attachments, llm, logger, savedAttachments, addAgent, config }
}

export const PORTS = { httpPort: 41000, httpsPort: 41001, lanIps: ['192.168.1.42'] }

export function randomId() { return randomUUID() }
