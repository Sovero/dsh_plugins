// Shared JSON HTTP helpers for the authenticated DSH API and the pairing
// listener. Keeping the body-reading rules in one module prevents the two
// listeners from drifting apart (same size caps, same drain-on-413 behavior).

export function sendJson(res, status, payload, extraHeaders = {}) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8')
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': String(body.length),
    'Cache-Control': 'no-store',
    ...extraHeaders,
  })
  res.end(body)
}

export function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const limited = (status, message) => {
      const error = new Error(message)
      error.status = status
      return error
    }
    const declared = Number(req.headers['content-length'] || 0)
    if (declared > limit) {
      // Drain the declared body so the client can read our 413 instead of
      // seeing a reset while it is still writing.
      let finished = false
      const fail = () => {
        if (finished) return
        finished = true
        reject(limited(413, 'request too large'))
      }
      req.on('data', () => {})
      req.on('end', fail)
      req.on('error', fail)
      req.on('aborted', fail)
      req.resume()
      return
    }
    const chunks = []
    let total = 0
    let done = false
    const fail = (status, message) => {
      if (done) return
      done = true
      reject(limited(status, message))
    }
    req.on('data', (chunk) => {
      if (done) return
      total += chunk.length
      if (total > limit) {
        fail(413, 'request too large')
        req.resume()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (done) return
      done = true
      resolve(Buffer.concat(chunks))
    })
    req.on('error', () => fail(400, 'request failed'))
    req.on('aborted', () => fail(400, 'request aborted'))
  })
}

export async function readJson(req, limit = 65_536) {
  const raw = await readBody(req, limit)
  if (raw.length === 0) return {}
  let parsed
  try {
    parsed = JSON.parse(raw.toString('utf8'))
  } catch {
    const error = new Error('invalid JSON')
    error.status = 400
    throw error
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    const error = new Error('JSON object expected')
    error.status = 400
    throw error
  }
  return parsed
}
