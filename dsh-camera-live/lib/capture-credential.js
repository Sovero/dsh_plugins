/**
 * Per-device capture credential: the pairing token plus the identifier of the
 * browser tab that bound it.
 * @typedef {{ token: string, deviceId: string }} CaptureCredential
 */

function text(value) {
  return typeof value === 'string' ? value.trim() : ''
}

/** @returns {CaptureCredential} */
export function credentialFromBody(body) {
  return { token: text(body?.token), deviceId: text(body?.deviceId) }
}

/** @returns {CaptureCredential} */
export function credentialFromHeaders(headers) {
  return {
    token: text(headers?.['x-camera-token']),
    deviceId: text(headers?.['x-camera-device']),
  }
}
