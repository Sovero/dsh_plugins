# Restart buttons for DSH Desktop

Two buttons in the DSH Desktop sidebar foot: reload the interface, or fully
relaunch the application on Windows.

| Button | Behaviour |
| --- | --- |
| **Reload DSH** (RU «Обновить», 中文 «重新加载 DSH») | `window.location.reload()` — reloads the interface and reconnects to the session. No host involvement, no confirmation. |
| **Restart app** (RU «Перезапуск», 中文 «重启应用») | The first click arms the button for 5 seconds («Точно перезапустить?»); the second click sends the request. A detached worker quits DSH Desktop and starts it again. |

Labels and tooltips go through the DSH locale: Russian, English and Chinese
dictionaries; switching the language updates the buttons without a page reload.

## Where they live

Both buttons register into the root-scoped list slot **`sidebar.footer.action`**
with id `dsh-restart-buttons`, `order: 100` and `locale: 'restart-buttons'` —
beside the shipped Cordis badge above the settings area.

The slot owner passes `{ wide: boolean }`. In the wide sidebar the buttons sit
in a row with labels; in the collapsed 56px rail (`wide: false`) they show only
glyphs and stack vertically so they fit inside the rail.

## Install

From the DSH Desktop UI (verified on DSH 0.4.0-alpha.1):

- **Plugins → Plugin Market** → “Restart buttons” → **Install**;
- or **Plugins → Add plugin** and point at the local `dsh-restart-buttons`
  folder.

From the DSH command line:

```bash
dsh plugin --profile desktop add github:Sovero/dsh_plugins#path:dsh-restart-buttons
dsh plugin --profile desktop add C:\path\to\dsh-restart-buttons
```

Remove with `dsh plugin --profile desktop remove dsh-restart-buttons` or the
plugin page. DSH 0.3 applies an installation through live recomposition; a DSH
restart is only needed on versions without live plugin application.

## HTTP API

Both routes are served by the desktop host web server on its current port.

### `GET /dsh-restart-buttons/status`

Read-only capability probe. Loopback-fenced, but does not require POST.

```json
{
  "ok": true,
  "plugin": "dsh-restart-buttons",
  "version": "1.1.0",
  "port": 64700,
  "platform": "win32",
  "electron": true,
  "desktop": true,
  "appExecutable": "C:\\...\\DeepSeek Harness.exe",
  "parentPid": 65028,
  "restartEnabled": true,
  "lastRestart": null
}
```

`restartEnabled` is true only for a DSH desktop host on Windows with a known
web-server port. `lastRestart` is the last schedule accepted by this host
process (`id`, `logPath`, `delaySeconds`, `scheduledAt`, `port`, `targetPid`,
`hostPid`) or `null`. `403 {"ok": false, "error": "forbidden"}` is returned for
a request that is not a trusted same-origin loopback request.

### `POST /dsh-restart-buttons/restart`

Schedules a full relaunch and answers **before** any process is touched. The
request body is unused.

| Status | Body | Meaning |
| --- | --- | --- |
| 200 | `{ ok, id, logPath, delaySeconds, scheduledAt }` | Scheduled; the worker is already spawned. |
| 403 | `{ ok: false, error: "forbidden" }` | Not a trusted loopback same-origin POST. |
| 409 | `{ ok: false, error: "not-desktop" }` | Not a DSH desktop host (for example plain `dsh web`). |
| 409 | `{ ok: false, error: "unsupported-platform" }` | Not Windows. |
| 409 | `{ ok: false, error: "already-scheduled", lastRestart }` | A restart is already being scheduled; no second worker is created. |
| 500 | `{ ok: false, error: "port-unavailable" }` | The host did not report its web-server port. |
| 500 | `{ ok: false, error: "schedule-failed" \| "internal" }` | The worker could not be spawned. |

## Security

The restart route can terminate the application, so it is fenced on four
independent markers before anything happens:

1. **Loopback socket peer** — 127/8, `::1`, and IPv4-mapped `::ffff:127/8`. The
   socket address is authoritative; `X-Forwarded-For` is never trusted.
2. **Loopback `Host` header** — `localhost`, `[::1]`, or 127/8.
3. **`Sec-Fetch-Site` is not `cross-site`.**
4. **`Origin`, when present, must match `Host` exactly.**

In addition the route is **POST-only**, and a desktop host is recognized by
`ELECTRON_RUN_AS_NODE=1` together with a desktop-profile marker
(`DSH_PRIMARY_RUNTIME` or `DSH_PROFILE=desktop`), so a plain `dsh web` host
cannot be killed through it. The browser half also requires a **second click
within 5 seconds**.

## Restart mechanics

`lib/restart.mjs` splits the work in two, because the process that would perform
the restart is the one being restarted:

- **Schedule mode** validates the options and the executable path, writes the
  `scheduled` phase, spawns a detached worker (`ELECTRON_RUN_AS_NODE=1`,
  `stdio: 'ignore'`, `unref()`), awaits only the spawn acknowledgement, and
  returns immediately. The default delay is **1 second** (range 0–60); the old
  45-second timer is gone.
- **Worker mode** sleeps the delay, verifies that the target PID is alive and
  that its image name matches the application executable (protects against PID
  reuse), then runs `taskkill /PID <pid> /F` — **never `/T`**, because the worker
  is itself a descendant of the Electron main process. When Main exits, its IPC
  channel to the desktop host disconnects and the host shuts the application
  down gracefully, releasing the port. The worker waits for Main, the desktop
  host and the old port to disappear (up to 30 s; a host still alive after 15 s
  is terminated by exact PID, with up to 10 s more grace). If the old instance
  does not go away, no second instance is launched — the log records
  `failed / shutdown-timeout`.
- The app is then relaunched with `ELECTRON_RUN_AS_NODE` and
  `DSH_DESKTOP_NODE_EXECUTABLE` removed (otherwise Electron would start as a
  headless Node process instead of the GUI). **Readiness is not checked on the
  old port:** DSH Desktop 0.3 starts its desktop host with `--port 0`, so every
  launch gets a fresh random port. Instead the worker verifies that the new main
  process is alive 4 seconds after launch and writes `ready` with its PID.

Every phase is written to
`$DSH_HOME/logs/restart-buttons/restart-<id>.log` (default
`~/.dsh/logs/restart-buttons/`): `scheduled`, `worker-spawned`, `worker-started`,
`delay-elapsed`, `quit`, `quit-sent`, `shutdown-complete`, `port-free`, `open`,
`relaunched`, `ready` or `failed` with the step. If the host still answers
`/status` 35 seconds after accepting the restart, the client resets
“Restarting…” and shows the error, so the button never stays stuck forever.

`lib/restart-cli.mjs` is the low-level scheduler for diagnostics and tests:

```
node lib/restart-cli.mjs --delay-seconds 1 --help
```

## Verification

```
npm test
```

Tests contain no user-specific paths: React resolves from the workspace
`node_modules` (or from `DSH_PROFILE_DIR` when set). They cover the client
contract (slot, ru/en/zh locale, wide and rail layout), the security fence and
desktop-host/port detection, environment cleanup, the port probe, tasklist
parsing, scheduler validation, and the full simulated
“scheduler → detached worker → ready” cycle via
`DSH_RESTART_BUTTONS_TEST_MODE`.

## License

MIT — see [LICENSE](LICENSE).
