// QR matrix for the phone pairing link. Rendering happens in the DSH client
// with plain SVG; the URL and token never leave the host except to the QR code.
import qrcode from './vendor/qrcode.mjs'

export function makeQrRows(text, ecc = 'M') {
  const value = String(text || '')
  if (value.length === 0) throw new Error('QR text is empty')
  const qr = qrcode(0, ecc)
  qr.addData(value, 'Byte')
  qr.make()
  const count = qr.getModuleCount()
  const quiet = 4
  const size = count + quiet * 2
  const rows = []
  for (let r = 0; r < size; r++) {
    let row = ''
    for (let c = 0; c < size; c++) {
      const rr = r - quiet
      const cc = c - quiet
      const dark = rr >= 0 && cc >= 0 && rr < count && cc < count && qr.isDark(rr, cc)
      row += dark ? '1' : '0'
    }
    rows.push(row)
  }
  return { size, rows }
}
