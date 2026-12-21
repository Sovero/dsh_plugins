/**
 * Windows restart mechanics for dsh-restart-buttons.
 *
 * The work is split in two because the process that would perform the restart
 * is the very process being restarted:
 *
 *   schedule mode  validates the options, writes the `scheduled` phase, spawns
 *                  a DETACHED worker, waits only for the spawn acknowledgement,
 *                  and returns immediately. It never waits for the app.
 *
 *   worker mode    runs in the detached child: sleeps the delay, verifies the
 *                  target, kills the Electron main process, waits for the main
 *                  process, the desktop host and the old GUI port to be gone,
 *                  relaunches the executable, and verifies that the new main
 *                  process stays alive.
 *
 * Why readiness is NOT checked on the old port: DSH Desktop 0.3 starts its
 * desktop host with `--port 0`, so every launch gets a fresh OS-assigned port.
 * The old port never comes back; the worker therefore records the old port only
 * for the shutdown fence and verifies the relaunch by the new main process.
 *
 * Every phase is appended to a durable log, so the outcome is readable after
 * the application that wrote it is gone.
 * @module dsh-restart-buttons/restart
 */
import { spawn, spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, statSync } from 'node:fs'
import { createConnection } from 'node:net'
import { basename, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { logDir, restartLogPath } from './paths.mjs'

/** Default grace period before the app goes down. */
const DEFAULT_DELAY_SECONDS = 1
/** Accepted delay bounds (seconds). */
const MIN_DELAY_SECONDS = 0
const MAX_DELAY_SECONDS = 60
/** Port of the GUI when the caller does not supply one. */
const DEFAULT_PORT = 19387
/** Delay between shutdown probes. */
const PORT_POLL_INTERVAL_MS = 250
/** How long to wait after killing Main for the host and its port to disappear. */
const SHUTDOWN_TIMEOUT_MS = 30_000
/** How long to wait for the host to exit on its own before force-killing it. */
const HOST_GRACE_MS = 15_000
/** How long to keep waiting for the port after force-killing the host. */
const FORCE_HOST_TIMEOUT_MS = 10_000
/** How long the newly launched main process must stay alive to count as ready. */
const READY_SETTLE_MS = 4_000
/** Extra settle time after the old instance is gone, before relaunching. */
const SETTLE_MS = 700

/** Environment flag that switches the worker into a simulated, hermetic run. */
const TEST_MODE_ENV = 'DSH_RESTART_BUTTONS_TEST_MODE'

/** Environment variables that belong to the Node-mode host, never to the GUI. */
const HOST_ONLY_ENV = ['ELECTRON_RUN_AS_NODE', 'DSH_DESKTOP_NODE_EXECUTABLE']

/** Whether this run must not touch real processes. */
function isSimulated() {
  return process.env[TEST_MODE_ENV] !== undefined
}

/** Sleep without keeping the event loop's timers alive longer than needed. */
function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

/** Read `--name value` from argv. */
function flag(name, argv = process.argv.slice(2)) {
  const index = argv.indexOf(name)
  return index >= 0 ? argv[index + 1] : undefined
}

/** Whether a flag is present in argv. */
function hasFlag(name, argv = process.argv.slice(2)) {
  return argv.includes(name)
}

/**
 * Parse an integer option, rejecting NaN and out-of-range values.
 * @throws when the raw value is present but not a valid integer in range.
 */
function integerOption(name, raw, { minimum = 0, maximum = Number.MAX_SAFE_INTEGER, fallback }) {
  if (raw === undefined || raw === '') return fallback
  const value = Number(raw)
  if (!Number.isFinite(value) || !Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error(`restart-buttons: ${name} must be an integer in [${String(minimum)}, ${String(maximum)}], got ${JSON.stringify(raw)}`)
  }
  return value
}

/**
 * Durable, timestamped phase recorder. Every entry carries an ISO timestamp and
 * the writing pid, so a log that outlives its process is still attributable.
 * @param logPath - absolute log file path.
 */
function createRecorder(logPath) {
  mkdirSync(dirname(logPath), { recursive: true })
  return (phase, detail) => {
    const entry = { at: new Date().toISOString(), pid: process.pid, phase, ...(detail === undefined ? {} : { detail }) }
    try {
      appendFileSync(logPath, `${JSON.stringify(entry)}\n`)
    } catch {
      // A log write failure must never abort a restart in progress.
    }
  }
}

/** Build the schedule id: an ISO timestamp plus the scheduling pid. */
function makeId() {
  return `${new Date().toISOString().replace(/[:.]/g, '-')}-${process.pid}`
}

/**
 * Environment for the relaunched application.
 *
 * `ELECTRON_RUN_AS_NODE` must be REMOVED: the Electron executable is launched
 * by the shell with that flag set so it boots as a plain Node host. Inheriting
 * it here would start the app as a headless Node process instead of the GUI,
 * which looks like a silent failure to the user. `DSH_DESKTOP_NODE_EXECUTABLE`
 * is removed for the same reason — it belongs to the host's CLI plumbing, not
 * to a fresh GUI launch.
 * @param base - environment to copy; defaults to the current process env.
 * @returns a copy of the environment with the host-only flags dropped.
 */
export function relaunchEnv(base = process.env) {
  const env = { ...base }
  for (const key of HOST_ONLY_ENV) delete env[key]
  return env
}

/**
 * Probe the GUI port by CONNECTING to it.
 *
 * Connecting is deliberate: binding would take the port the app needs and could
 * itself cause the EADDRINUSE failure this wait exists to prevent.
 * @param port - TCP port to probe.
 * @param timeoutMs - per-attempt timeout.
 * @returns whether something accepted the connection.
 */
export function probePort(port, timeoutMs = 300) {
  return new Promise((resolve) => {
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      resolve(false)
      return
    }
    const socket = createConnection({ host: '127.0.0.1', port })
    let settled = false
    const done = (result) => {
      if (settled) return
      settled = true
      socket.destroy()
      resolve(result)
    }
    socket.setTimeout(timeoutMs)
    socket.once('connect', () => done(true))
    socket.once('timeout', () => done(false))
    socket.once('error', () => done(false))
  })
}

/** Whether a pid is alive, via the signal-0 probe. */
export function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    // EPERM means the process exists but belongs to someone else.
    return error?.code === 'EPERM'
  }
}

/**
 * Parse `tasklist /FI "PID eq <pid>" /FO CSV /NH` and return the image name.
 *
 * The localized "no tasks" info line starts with a letter, not a quote, so the
 * CSV parser ignores it. Requiring the second column to equal the pid avoids
 * substring false positives in the memory column.
 * @returns the image name (without quotes) or null when no row matches.
 */
export function tasklistImageName(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return null
  const result = spawnSync('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], {
    encoding: 'utf8',
    windowsHide: true,
  })
  if (result.status !== 0) return null
  const output = String(result.stdout ?? '').trim()
  for (const line of output.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed.startsWith('"')) continue
    const columns = []
    let current = ''
    let quoted = false
    for (let i = 0; i < trimmed.length; i += 1) {
      const char = trimmed[i]
      if (quoted) {
        if (char === '"') {
          if (trimmed[i + 1] === '"') {
            current += '"'
            i += 1
          } else {
            quoted = false
          }
        } else {
          current += char
        }
      } else if (char === '"') {
        quoted = true
      } else if (char === ',') {
        columns.push(current)
        current = ''
      } else {
        current += char
      }
    }
    columns.push(current)
    if (columns.length >= 2 && Number(columns[1]) === pid) return columns[0]
  }
  return null
}

/**
 * Windows-only pid check through `tasklist`, which also proves the pid belongs
 * to a real process image rather than to a stale handle.
 * @returns whether `tasklist` reported a row for the pid.
 */
export function tasklistHasPid(pid) {
  return tasklistImageName(pid) !== null
}

/** Whether the pid's image name still matches the executable we are replacing. */
export function processMatchesExecutable(pid, appExecutable) {
  const expected = basename(appExecutable).toLowerCase()
  const actual = tasklistImageName(pid)
  return actual !== null && actual.toLowerCase() === expected
}

/** Force-terminate exactly one process (never a process tree). */
function forceKillPid(pid) {
  if (process.platform === 'win32') {
    return spawnSync('taskkill', ['/PID', String(pid), '/F'], { stdio: 'ignore', windowsHide: true })
  }
  try {
    process.kill(pid, 'SIGKILL')
    return { status: 0 }
  } catch (error) {
    return { status: 1, error }
  }
}

/**
 * Spawn one process detached and resolve only on the spawn acknowledgement.
 * @returns whether the OS confirmed the child.
 */
function spawnDetached(executable, argv, options) {
  return new Promise((resolve) => {
    let child
    try {
      child = spawn(executable, argv, { detached: true, stdio: 'ignore', windowsHide: true, ...options })
    } catch {
      resolve({ ok: false, child: undefined })
      return
    }
    let settled = false
    const finish = (ok) => {
      if (settled) return
      settled = true
      resolve({ ok, child })
    }
    child.once('spawn', () => finish(true))
    child.once('error', () => finish(false))
  })
}

/**
 * Schedule one full DSH Desktop relaunch.
 *
 * Returns as soon as the detached worker is confirmed spawned — never after the
 * restart itself, which would be unobservable from a process being restarted.
 * @param options - schedule options.
 * @param options.port - GUI port of the running host to wait on during shutdown.
 * @param options.delaySeconds - grace period before the app goes down (0..60).
 * @param options.targetPid - Electron main process to terminate (defaults to our parent).
 * @param options.hostPid - desktop host process that owns the port (defaults to ours).
 * @param options.appExecutable - executable to relaunch (defaults to ours).
 * @param options.logPath - durable log path (defaults to the standard location).
 * @returns the schedule outcome with the id and log path.
 */
export async function scheduleRestart(options = {}) {
  const simulated = isSimulated()
  let delaySeconds
  let port
  let targetPid
  let hostPid
  try {
    delaySeconds = integerOption('--delay-seconds', options.delaySeconds, {
      minimum: MIN_DELAY_SECONDS,
      maximum: MAX_DELAY_SECONDS,
      fallback: DEFAULT_DELAY_SECONDS,
    })
    port = integerOption('--port', options.port, { minimum: 1, maximum: 65535, fallback: DEFAULT_PORT })
    targetPid = integerOption('--target-pid', options.targetPid, { minimum: 1, fallback: process.ppid })
    hostPid = integerOption('--host-pid', options.hostPid, { minimum: 0, fallback: process.pid })
  } catch (error) {
    return { ok: false, id: undefined, logPath: undefined, error: String(error?.message ?? error) }
  }
  if (targetPid === hostPid) {
    return { ok: false, id: undefined, logPath: undefined, error: 'restart-buttons: target-pid and host-pid must be different processes' }
  }

  const appExecutable = typeof options.appExecutable === 'string' && options.appExecutable !== ''
    ? options.appExecutable
    : process.execPath
  if (!simulated) {
    try {
      if (!existsSync(appExecutable) || !statSync(appExecutable).isFile()) {
        return { ok: false, id: undefined, logPath: undefined, error: `restart-buttons: app executable not found: ${appExecutable}` }
      }
    } catch (error) {
      return { ok: false, id: undefined, logPath: undefined, error: `restart-buttons: cannot inspect app executable: ${String(error?.message ?? error)}` }
    }
  }

  const id = makeId()
  const logPath = options.logPath ?? restartLogPath(id)
  let record
  try {
    record = createRecorder(logPath)
  } catch (error) {
    return { ok: false, id, logPath, error: `cannot open log ${logPath}: ${String(error?.message ?? error)}` }
  }

  // The schedule record is written BEFORE the spawn, so it is deterministically
  // the first line and a spawn failure is appended right after it.
  record('scheduled', { delaySeconds, port, targetPid, hostPid, appExecutable, simulated, node: process.version })

  const workerPath = fileURLToPath(new URL('./restart.mjs', import.meta.url))
  const argv = [
    workerPath,
    '--worker',
    '--id', id,
    '--log', logPath,
    '--port', String(port),
    '--target-pid', String(targetPid),
    '--host-pid', String(hostPid),
    '--app', appExecutable,
    '--delay-seconds', String(delaySeconds),
  ]

  // The worker is spawned by the Electron executable in Node mode. Explicitly
  // setting the flag keeps that true even if the host environment is minimal.
  const workerEnv = { ...process.env, ELECTRON_RUN_AS_NODE: '1' }
  const spawned = await spawnDetached(process.execPath, argv, { env: workerEnv })
  if (!spawned.ok || spawned.child === undefined) {
    record('failed', { step: 'spawn', message: `cannot spawn worker ${process.execPath}` })
    return { ok: false, id, logPath }
  }
  record('worker-spawned', { workerPid: spawned.child.pid })
  // Detach fully: the worker must outlive this process, which is about to die.
  spawned.child.unref()
  return { ok: true, id, logPath, delaySeconds, port, targetPid, hostPid }
}

/** Normalized worker configuration, parsed from the scheduler's argv. */
function readWorkerConfig() {
  const argv = process.argv.slice(2)
  return {
    id: flag('--id', argv) ?? makeId(),
    logPath: flag('--log', argv),
    port: integerOption('--port', flag('--port', argv), { minimum: 1, maximum: 65535, fallback: DEFAULT_PORT }),
    targetPid: integerOption('--target-pid', flag('--target-pid', argv), { minimum: 1, fallback: process.ppid }),
    hostPid: integerOption('--host-pid', flag('--host-pid', argv), { minimum: 0, fallback: 0 }),
    appExecutable: flag('--app', argv) ?? process.execPath,
    delaySeconds: integerOption('--delay-seconds', flag('--delay-seconds', argv), {
      minimum: MIN_DELAY_SECONDS,
      maximum: MAX_DELAY_SECONDS,
      fallback: DEFAULT_DELAY_SECONDS,
    }),
  }
}

/**
 * Wait until Main and the desktop host exited and the old GUI port is free.
 *
 * The host is asked to shut down by Main's IPC channel disconnecting when Main
 * dies; it normally exits on its own within a few seconds. If it is still alive
 * after the graceful window, it is force-terminated by exact pid. The relaunch
 * is refused unless the old instance is actually gone.
 */
async function waitForShutdown({ targetPid, hostPid, port, record }) {
  const startedAt = Date.now()
  const hardDeadline = startedAt + SHUTDOWN_TIMEOUT_MS
  const hostForceAt = startedAt + HOST_GRACE_MS
  let forcedHost = false
  let forcedAt = 0
  let snapshot = { targetAlive: true, hostAlive: hostPid > 0, portBusy: true }
  for (;;) {
    const targetAlive = isPidAlive(targetPid)
    const hostAlive = hostPid > 0 && hostPid !== targetPid && isPidAlive(hostPid)
    const portBusy = await probePort(port)
    snapshot = { targetAlive, hostAlive, portBusy }
    if (!targetAlive && !hostAlive && !portBusy) return { ok: true, forcedHost, ...snapshot }

    const now = Date.now()
    if (
      !forcedHost
      && hostAlive
      && now >= hostForceAt
      && (process.platform !== 'win32' || processMatchesExecutable(hostPid, process.execPath))
    ) {
      forcedHost = true
      const result = forceKillPid(hostPid)
      forcedAt = now
      record('host-force-kill', { hostPid, status: result.status, port })
    }
    const deadline = forcedHost ? Math.min(hardDeadline, forcedAt + FORCE_HOST_TIMEOUT_MS) : hardDeadline
    if (now >= deadline) return { ok: false, forcedHost, ...snapshot }
    await sleep(PORT_POLL_INTERVAL_MS)
  }
}

/**
 * Worker body: quit the app, wait for the old instance to disappear, relaunch,
 * and verify that the new main process stays alive.
 *
 * Under the test hook every destructive step is simulated while the recorded
 * phases keep the exact production construction, so the protocol is provable
 * without touching a real desktop.
 * @returns the process exit code.
 */
export async function runWorker() {
  const argv = process.argv.slice(2)
  const id = flag('--id', argv) ?? makeId()
  const logPath = flag('--log', argv) ?? restartLogPath(id)
  // The recorder exists before ANY option is parsed, so a malformed invocation
  // still leaves durable failure evidence instead of an empty log.
  let record
  try {
    record = createRecorder(logPath)
  } catch (error) {
    process.stderr.write(`restart-buttons: cannot open log ${logPath}: ${String(error?.message ?? error)}\n`)
    return 1
  }

  try {
    const { port, targetPid, hostPid, appExecutable, delaySeconds } = readWorkerConfig()
    const simulated = isSimulated()

    record('worker-started', { delaySeconds, port, targetPid, hostPid, appExecutable, simulated })

    await sleep(delaySeconds * 1_000)
    record('delay-elapsed')

    // Validate the target BEFORE touching it: killing a recycled pid would take
    // down an unrelated process, which is far worse than not restarting at all.
    if (!simulated) {
      if (!isPidAlive(targetPid)) {
        record('failed', { step: 'target-missing', targetPid })
        return 1
      }
      if (process.platform === 'win32' && !processMatchesExecutable(targetPid, appExecutable)) {
        record('failed', {
          step: 'target-mismatch',
          targetPid,
          expected: basename(appExecutable),
          actual: tasklistImageName(targetPid),
        })
        return 1
      }

      // NEVER `/T`. The worker is itself a descendant of the Electron main
      // process, so a tree kill would destroy the very worker that has to
      // relaunch the app. `/PID <pid> /F` terminates exactly one process.
      // Main's IPC channel then disconnects, which makes the desktop host shut
      // its application down gracefully and release the port.
      const quitArgv = ['/PID', String(targetPid), '/F']
      record('quit', { executable: 'taskkill', argv: quitArgv })
      const result = forceKillPid(targetPid)
      record('quit-sent', { status: result.status })
      if (result.status !== 0 && isPidAlive(targetPid)) {
        record('failed', { step: 'quit', status: result.status })
        return 1
      }

      const shutdown = await waitForShutdown({ targetPid, hostPid, port, record })
      record(shutdown.ok ? 'shutdown-complete' : 'shutdown-timeout', {
        port,
        targetAlive: shutdown.targetAlive,
        hostAlive: shutdown.hostAlive,
        portBusy: shutdown.portBusy,
        forcedHost: shutdown.forcedHost,
      })
      if (!shutdown.ok) {
        // Never start a second instance while the old one still owns the port.
        record('failed', { step: 'shutdown-timeout', targetPid, hostPid, port })
        return 1
      }
      record('port-free', { port })
      await sleep(SETTLE_MS)
    } else {
      record('shutdown-complete', { simulated: true })
      record('port-free', { port, simulated: true })
    }

    record('open', {
      executable: appExecutable,
      cwd: dirname(appExecutable),
      strippedEnv: HOST_ONLY_ENV,
    })
    if (!simulated) {
      const opened = await spawnDetached(appExecutable, [], {
        env: relaunchEnv(process.env),
        cwd: dirname(appExecutable),
      })
      if (!opened.ok || opened.child === undefined || opened.child.pid === undefined) {
        record('failed', { step: 'open', executable: appExecutable })
        return 1
      }
      opened.child.unref()
      record('relaunched', { newPid: opened.child.pid })
      // DSH Desktop assigns a fresh random GUI port on every launch, so old
      // port readiness is not a valid signal. The new main process staying
      // alive past the settle window proves that Electron did not exit on a
      // startup failure or hand off to another instance.
      await sleep(READY_SETTLE_MS)
      if (!isPidAlive(opened.child.pid)) {
        record('failed', { step: 'exited-after-launch', newPid: opened.child.pid })
        return 1
      }
      record('ready', { newPid: opened.child.pid, oldPort: port })
    } else {
      record('relaunched', { simulated: true, executable: appExecutable })
      record('ready', { simulated: true, oldPort: port })
    }
    return 0
  } catch (error) {
    record('failed', { step: 'worker', message: String(error?.message ?? error) })
    return 1
  }
}

/** Path of this module's directory, exported for tests and diagnostics. */
export const restartDir = logDir()

/** Whether the current process was started as the restart worker. */
export function isWorkerInvocation(argv = process.argv.slice(2)) {
  return hasFlag('--worker', argv)
}

/**
 * Self-execute as the worker when this module IS the spawned script.
 *
 * The guard is deliberately narrow — the `--worker` flag AND this file being
 * the entry script — so importing `scheduleRestart` from the host half can
 * never start a worker by accident.
 */
function isMainModule() {
  const entry = process.argv[1]
  if (typeof entry !== 'string' || entry === '') return false
  try {
    return fileURLToPath(import.meta.url) === entry
  } catch {
    return false
  }
}

if (isMainModule() && isWorkerInvocation()) {
  process.exitCode = await runWorker()
}
