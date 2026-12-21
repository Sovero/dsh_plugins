/**
 * OPT-IN real-mechanics integration test for dsh-restart-buttons (Windows).
 *
 * Not part of `npm test`: it compiles a tiny C# stub with the .NET Framework
 * csc.exe, starts a dummy "main -> desktop host" process pair listening on a
 * local port, then runs the PRODUCTION scheduler and worker with the test hook
 * OFF. The worker really:
 *   - validates the target image name through tasklist,
 *   - kills the dummy main with taskkill /PID <pid> /F,
 *   - waits for the dummy host to notice its parent died, stop listening and
 *     exit,
 *   - relaunches the stub executable with ELECTRON_RUN_AS_NODE and
 *     DSH_DESKTOP_NODE_EXECUTABLE removed,
 *   - waits 4 s and verifies that the newly launched process is alive.
 *
 * Only dummy processes created by this script are touched. Run with:
 *   npm run test:integration
 */
import { spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:net'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isPidAlive, probePort, scheduleRestart } from '../lib/restart.mjs'

let fails = 0
function check(ok, message) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${message}`)
  if (!ok) fails += 1
  return ok
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function readPhases(logPath) {
  if (!existsSync(logPath)) return []
  const entries = []
  for (const line of readFileSync(logPath, 'utf8').split(/\r?\n/).filter(Boolean)) {
    try { entries.push(JSON.parse(line)) } catch { /* mid-write */ }
  }
  return entries
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port
      server.close(() => resolve(port))
    })
  })
}

const STUB_CS = [
  'using System;',
  'using System.Diagnostics;',
  'using System.IO;',
  'using System.Net;',
  'using System.Net.Sockets;',
  'using System.Threading;',
  'class Program {',
  '  static string Env(string name) { return Environment.GetEnvironmentVariable(name) ?? ""; }',
  '  static int Main(string[] args) {',
  '    string self = Process.GetCurrentProcess().MainModule.FileName;',
  '    if (args.Length >= 2 && args[0] == "--main") {',
  '      var psi = new ProcessStartInfo();',
  '      psi.FileName = self;',
  '      psi.Arguments = "--host " + args[1];',
  '      psi.UseShellExecute = false;',
  '      psi.CreateNoWindow = true;',
  '      psi.EnvironmentVariables["FAKE_MAIN_PID"] = Process.GetCurrentProcess().Id.ToString();',
  '      Process.Start(psi);',
  '      Thread.Sleep(Timeout.Infinite);',
  '      return 0;',
  '    }',
  '    if (args.Length >= 2 && args[0] == "--host") {',
  '      string pidFile = Env("FAKE_HOST_PID_FILE");',
  '      if (pidFile != "") File.WriteAllText(pidFile, Process.GetCurrentProcess().Id.ToString());',
  '      var listener = new TcpListener(IPAddress.Loopback, int.Parse(args[1]));',
  '      listener.Start();',
  '      int parent = int.Parse(Env("FAKE_MAIN_PID"));',
  '      for (;;) {',
  '        Thread.Sleep(100);',
  '        try { var p = Process.GetProcessById(parent); if (p.HasExited) break; }',
  '        catch { break; }',
  '      }',
  '      try { listener.Stop(); } catch {}',
  '      return 0;',
  '    }',
  '    string marker = Env("FAKE_APP_MARKER");',
  '    if (marker != "") {',
  '      string e1 = Env("ELECTRON_RUN_AS_NODE");',
  '      string e2 = Env("DSH_DESKTOP_NODE_EXECUTABLE");',
  '      string j1 = e1 == "" ? "null" : "\\"" + e1 + "\\"";',
  '      string j2 = e2 == "" ? "null" : "\\"" + e2 + "\\"";',
  '      File.WriteAllText(marker, "{\\"electronRunAsNode\\":" + j1 + ",\\"desktopNodeExecutable\\":" + j2 + "}");',
  '    }',
  '    Thread.Sleep(Timeout.Infinite);',
  '    return 0;',
  '  }',
  '}',
].join('\n')

if (process.platform !== 'win32') {
  console.log('SKIP  worker integration test is Windows-only')
  process.exit(0)
}

const tempDir = mkdtempSync(join(tmpdir(), 'dsh-restart-integration-'))
const csPath = join(tempDir, 'FakeDshApp.cs')
const exePath = join(tempDir, 'fake-dsh-app.exe')
const hostPidFile = join(tempDir, 'host.pid')
const markerFile = join(tempDir, 'marker.json')
const logPath = join(tempDir, 'restart.log')

let fakeMain = null
let fakeHostPid = 0
let newPid = 0

try {
  console.log('=== COMPILE DUMMY APP ===')
  writeFileSync(csPath, STUB_CS, 'utf8')
  const csc = [
    join(process.env.WINDIR ?? 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'),
    join(process.env.WINDIR ?? 'C:\\Windows', 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe'),
  ].find((candidate) => existsSync(candidate))
  if (!csc) throw new Error('csc.exe not found; cannot build the dummy app')
  const compiled = spawnSync(csc, ['/nologo', '/target:exe', `/out:${exePath}`, csPath], { encoding: 'utf8', windowsHide: true })
  check(compiled.status === 0 && existsSync(exePath), `dummy executable compiled (${exePath})`)
  if (compiled.status !== 0) {
    console.log(compiled.stdout, compiled.stderr)
    throw new Error('compile failed')
  }

  console.log('\n=== START DUMMY MAIN -> DUMMY HOST ===')
  const port = await freePort()
  const env = {
    ...process.env,
    ELECTRON_RUN_AS_NODE: '1',
    DSH_DESKTOP_NODE_EXECUTABLE: 'C:/must-be-removed-by-relaunch-env.exe',
    FAKE_HOST_PID_FILE: hostPidFile,
    FAKE_APP_MARKER: markerFile,
  }
  fakeMain = spawn(exePath, ['--main', String(port)], { env, stdio: 'ignore', windowsHide: true })
  const startedDeadline = Date.now() + 10000
  let ready = false
  while (Date.now() < startedDeadline) {
    if (existsSync(hostPidFile)) {
      const parsed = Number(readFileSync(hostPidFile, 'utf8').trim())
      if (Number.isInteger(parsed) && parsed > 0) fakeHostPid = parsed
    }
    if (fakeHostPid > 0 && await probePort(port)) { ready = true; break }
    await sleep(100)
  }
  check(ready, `dummy host is listening on port ${String(port)} (main ${String(fakeMain.pid)}, host ${String(fakeHostPid)})`)
  if (!ready) throw new Error('dummy host did not start')

  console.log('\n=== RUN PRODUCTION SCHEDULER + WORKER (TEST HOOK OFF) ===')
  delete process.env.DSH_RESTART_BUTTONS_TEST_MODE
  process.env.FAKE_APP_MARKER = markerFile
  process.env.DSH_DESKTOP_NODE_EXECUTABLE = 'C:/must-be-removed-by-relaunch-env.exe'
  const scheduled = await scheduleRestart({
    port,
    delaySeconds: 0,
    targetPid: fakeMain.pid,
    hostPid: fakeHostPid,
    appExecutable: exePath,
    logPath,
  })
  check(scheduled.ok === true, `scheduleRestart accepted the real plan (id ${String(scheduled.id)})`)
  check(scheduled.logPath === logPath, 'schedule returned the integration log path')

  let entries = []
  const finishDeadline = Date.now() + 25000
  while (Date.now() < finishDeadline) {
    entries = readPhases(logPath)
    if (entries.some((entry) => entry.phase === 'ready' || entry.phase === 'failed')) break
    await sleep(100)
  }
  const phases = entries.map((entry) => entry.phase)
  console.log(`INFO  recorded phases: ${phases.join(' -> ')}`)
  for (const phase of ['scheduled', 'worker-spawned', 'worker-started', 'delay-elapsed', 'quit', 'quit-sent', 'shutdown-complete', 'port-free', 'open', 'relaunched', 'ready']) {
    check(phases.includes(phase), `log contains phase ${phase}`)
  }
  check(!phases.includes('failed'), 'no failed phase was recorded')
  const readyEntry = entries.find((entry) => entry.phase === 'ready')
  newPid = Number(readyEntry?.detail?.newPid ?? 0)
  check(Number.isInteger(newPid) && newPid > 0 && newPid !== fakeMain.pid, `ready reports a new main pid (${String(newPid)})`)
  check(isPidAlive(fakeMain.pid) === false, 'old dummy main was terminated')
  check(isPidAlive(fakeHostPid) === false, 'old dummy host exited after its main disappeared')
  check(await probePort(port) === false, 'old dummy port is free')
  check(newPid > 0 && isPidAlive(newPid) === true, 'relaunched dummy process is alive after the 4 s settle window')

  console.log('\n=== RELAUNCH ENVIRONMENT ===')
  let marker = null
  try { marker = JSON.parse(readFileSync(markerFile, 'utf8')) } catch { marker = null }
  check(marker !== null, 'the relaunched process wrote its environment marker')
  check(marker?.electronRunAsNode === null, `ELECTRON_RUN_AS_NODE is absent in the relaunched app (got ${JSON.stringify(marker?.electronRunAsNode)})`)
  check(marker?.desktopNodeExecutable === null, `DSH_DESKTOP_NODE_EXECUTABLE is absent in the relaunched app (got ${JSON.stringify(marker?.desktopNodeExecutable)})`)
} catch (error) {
  fails += 1
  console.log(`FAIL  integration harness error: ${String(error?.stack ?? error)}`)
} finally {
  const targetKill = newPid > 0 ? newPid : 0
  if (targetKill > 0) {
    spawnSync('taskkill', ['/PID', String(targetKill), '/F'], { stdio: 'ignore', windowsHide: true })
  }
  if (fakeHostPid > 0) {
    spawnSync('taskkill', ['/PID', String(fakeHostPid), '/F'], { stdio: 'ignore', windowsHide: true })
  }
  if (fakeMain && fakeMain.pid) {
    spawnSync('taskkill', ['/PID', String(fakeMain.pid), '/F'], { stdio: 'ignore', windowsHide: true })
  }
  if (process.platform === 'win32') delete process.env.DSH_DESKTOP_NODE_EXECUTABLE
  await sleep(400)
  rmSync(tempDir, { recursive: true, force: true })
}

console.log(`\n${fails === 0 ? 'ALL ASSERTIONS PASSED' : `${fails} ASSERTION(S) FAILED`}`)
process.exit(fails === 0 ? 0 : 1)
