import { spawn } from 'node:child_process'

/**
 * Open a URL in the user's default browser. The DSH Desktop window rejects
 * video getUserMedia, so the PC capture page must live in an ordinary browser.
 */
export function openExternal(url) {
  if (process.env.DSH_CAMERA_LIVE_NO_OPEN === '1') return true
  try {
    let command
    let args
    if (process.platform === 'win32') {
      command = 'rundll32.exe'
      args = ['url.dll,FileProtocolHandler', url]
    } else if (process.platform === 'darwin') {
      command = 'open'
      args = [url]
    } else {
      command = 'xdg-open'
      args = [url]
    }
    const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true })
    child.on('error', () => {})
    child.unref()
    return true
  } catch {
    return false
  }
}
