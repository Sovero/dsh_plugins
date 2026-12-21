/**
 * Restart scheduler/worker tests for dsh-restart-buttons.
 *
 * The destructive steps are exercised in the built-in simulated test mode
 * (`DSH_RESTART_BUTTONS_TEST_MODE`): the real detached worker is spawned with
 * `--worker`, parses its argv, sleeps the delay and writes every phase to its
 * durable log, but never kills or launches a process. Validation and pure
 * helpers (env cleanup, port probe, tasklist image parsing) are tested for real.
 *
 * Every assertion prints PASS/FAIL; any failure exits non-zero. Temporary logs
 * live under the OS temp directory and are removed at the end.
 */
import { createServer } from 'node:net'
import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  isPidAlive,
  processMatchesExecutable,
  probePort,
  relaunchEnv,
  scheduleRestart,
  tasklistHasPid,
  tasklistImageName,
} from '../lib/restart.mjs'

let fails = 0

/** Print one assertion result and track failures. */
function check(ok, message) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${message}`)
  if (!ok) fails += 1
  return ok
}

/** Sleep in a test. */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Read and parse the JSON-lines phase log, tolerating a half-written line. */
function readPhases(logPath) {
  if (!existsSync(logPath)) return []
  const lines = readFileSync(logPath, 'utf8').split(/\r?\n/).filter(Boolean)
  const entries = []
  for (const line of lines) {
    try {
      entries.push(JSON.parse(line))
    } catch {
      // The worker may be mid-write; the next poll will read the full line.
    }
  }
  return entries
}

console.log('=== ENV FOR THE RELAUNCHED GUI ===')
{
  const env = relaunchEnv({
    ELECTRON_RUN_AS_NODE: '1',
    DSH_DESKTOP_NODE_EXECUTABLE: 'C:/app.exe',
    DSH_PROFILE: 'desktop',
    KEEP_ME: 'yes',
  })
  check(env.ELECTRON_RUN_AS_NODE === undefined, 'ELECTRON_RUN_AS_NODE is removed')
  check(env.DSH_DESKTOP_NODE_EXECUTABLE === undefined, 'DSH_DESKTOP_NODE_EXECUTABLE is removed')
  check(env.DSH_PROFILE === 'desktop' && env.KEEP_ME === 'yes', 'other environment variables are preserved')
  check(relaunchEnv({}).KEEP_ME === undefined, 'an empty env stays empty')
}

console.log('\n=== PORT PROBE ===')
{
  const server = createServer()
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const port = server.address().port
  check(await probePort(port) === true, `probePort(${String(port)}) sees a live listener`)
  await new Promise((resolve) => server.close(resolve))
  check(await probePort(port) === false, `probePort(${String(port)}) sees the closed port`)
  check(await probePort(0) === false, 'probePort(0) is rejected as false')
  check(await probePort(Number.NaN) === false, 'probePort(NaN) is rejected as false')
}

console.log('\n=== PROCESS INSPECTION ===')
check(isPidAlive(process.pid) === true, 'isPidAlive(process.pid) is true')
check(isPidAlive(0) === false, 'isPidAlive(0) is false')
if (process.platform === 'win32') {
  const image = tasklistImageName(process.pid)
  check(typeof image === 'string' && image.length > 0, `tasklistImageName(pid) returns the image name (got ${JSON.stringify(image)})`)
  check(tasklistHasPid(process.pid) === true, 'tasklistHasPid(process.pid) is true')
  check(tasklistHasPid(99999999) === false, 'tasklistHasPid(bogus) is false')
  check(processMatchesExecutable(process.pid, process.execPath) === true, 'the current process matches its own executable basename')
  check(processMatchesExecutable(process.pid, 'C:/definitely/not/other-app.exe') === false, 'a different executable basename does not match')
} else {
  console.log('SKIP  tasklist checks are Windows-only')
}

console.log('\n=== SCHEDULE VALIDATION ===')
{
  delete process.env.DSH_RESTART_BUTTONS_TEST_MODE
  const tempDir = mkdtempSync(join(tmpdir(), 'dsh-restart-validation-'))
  try {
    const badPort = await scheduleRestart({
      port: 0,
      delaySeconds: 0,
      targetPid: 1000001,
      hostPid: 1000002,
      appExecutable: process.execPath,
      logPath: join(tempDir, 'bad-port.log'),
    })
    check(badPort.ok === false && /--port/.test(badPort.error ?? ''), `port 0 is rejected (${String(badPort.error)})`)

    const samePid = await scheduleRestart({
      port: 45678,
      delaySeconds: 0,
      targetPid: 1000001,
      hostPid: 1000001,
      appExecutable: process.execPath,
      logPath: join(tempDir, 'same-pid.log'),
    })
    check(samePid.ok === false && /different/.test(samePid.error ?? ''), `targetPid === hostPid is rejected (${String(samePid.error)})`)

    const badDelay = await scheduleRestart({
      port: 45678,
      delaySeconds: 61,
      targetPid: 1000001,
      hostPid: 1000002,
      appExecutable: process.execPath,
      logPath: join(tempDir, 'bad-delay.log'),
    })
    check(badDelay.ok === false && /--delay-seconds/.test(badDelay.error ?? ''), `delay 61 is rejected (${String(badDelay.error)})`)

    const missingApp = await scheduleRestart({
      port: 45678,
      delaySeconds: 0,
      targetPid: 1000001,
      hostPid: 1000002,
      appExecutable: join(tempDir, 'missing-app.exe'),
      logPath: join(tempDir, 'missing-app.log'),
    })
    check(missingApp.ok === false && /not found/.test(missingApp.error ?? ''), `a missing app executable is rejected (${String(missingApp.error)})`)
    check(!existsSync(join(tempDir, 'missing-app.log')), 'a missing app executable does not spawn a worker or write a log')
  } finally {
    rmSync(tempDir, { recursive: true, force: true })
  }
}

console.log('\n=== SIMULATED SCHEDULE -> DETACHED WORKER -> READY ===')
{
  const tempDir = mkdtempSync(join(tmpdir(), 'dsh-restart-sim-'))
  const logPath = join(tempDir, 'restart-sim.log')
  process.env.DSH_RESTART_BUTTONS_TEST_MODE = '1'
  try {
    const result = await scheduleRestart({
      port: 45678,
      delaySeconds: 0,
      targetPid: 1000001,
      hostPid: 1000002,
      appExecutable: process.execPath,
      logPath,
    })
    check(result.ok === true, `scheduleRestart returned ok (id ${String(result.id)})`)
    check(result.delaySeconds === 0, `schedule returned delaySeconds 0 (got ${String(result.delaySeconds)})`)
    check(result.logPath === logPath, 'schedule returned the requested log path')

    let entries = []
    const deadline = Date.now() + 10000
    while (Date.now() < deadline) {
      entries = readPhases(logPath)
      if (entries.some((entry) => entry.phase === 'ready' || entry.phase === 'failed')) break
      await sleep(50)
    }
    const phases = entries.map((entry) => entry.phase)
    console.log(`INFO  recorded phases: ${phases.join(' -> ')}`)
    check(phases.includes('scheduled'), 'log records the scheduled phase')
    check(phases.includes('worker-spawned'), 'log records the worker-spawned phase')
    check(phases.includes('worker-started'), 'the detached worker started and wrote its own phase')
    check(phases.includes('delay-elapsed'), 'the worker wrote delay-elapsed')
    check(phases.includes('shutdown-complete'), 'simulated shutdown-complete is recorded')
    check(phases.includes('port-free'), 'simulated port-free is recorded')
    check(phases.includes('open'), 'open is recorded')
    check(phases.includes('relaunched'), 'simulated relaunched is recorded')
    check(phases.includes('ready'), 'the worker finished with ready')
    check(!phases.includes('failed'), 'no failed phase was recorded')
    check(phases.indexOf('scheduled') < phases.indexOf('ready'), 'phases are in chronological order')
    const scheduled = entries.find((entry) => entry.phase === 'scheduled')
    check(scheduled?.detail?.port === 45678, 'scheduled detail carries the GUI port')
    check(scheduled?.detail?.targetPid === 1000001 && scheduled?.detail?.hostPid === 1000002, 'scheduled detail carries both pids')
    check(scheduled?.detail?.delaySeconds === 0, 'scheduled detail carries the delay')
    check(scheduled?.detail?.simulated === true, 'scheduled detail marks the simulated run')
  } finally {
    delete process.env.DSH_RESTART_BUTTONS_TEST_MODE
    rmSync(tempDir, { recursive: true, force: true })
  }
}

console.log(`\n${fails === 0 ? 'ALL ASSERTIONS PASSED' : `${fails} ASSERTION(S) FAILED`}`)
process.exit(fails === 0 ? 0 : 1)
