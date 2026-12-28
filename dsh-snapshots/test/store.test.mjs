import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  SnapshotsEngine,
  createAutoSnapshotScheduler,
  detectBranch,
  scanProject,
} from '../lib/store.js'

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function makeSandbox(t, options = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-snapshots-test-'))
  const projectDir = path.join(root, 'project')
  const dataDir = path.join(root, 'data')
  fs.mkdirSync(projectDir, { recursive: true })
  const engine = new SnapshotsEngine({ dataDir, ...options })
  const project = engine.project(projectDir)
  t.after(async () => {
    engine.shutdown()
    await delay(40)
    for (let attempt = 0; attempt < 6; attempt += 1) {
      try { fs.rmSync(root, { recursive: true, force: true }); break } catch { await delay(120) }
    }
  })
  return { root, projectDir, dataDir, engine, project }
}

function put(dir, rel, content) {
  const file = path.join(dir, ...rel.split('/'))
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, content)
  return file
}
function get(dir, rel) { return fs.readFileSync(path.join(dir, ...rel.split('/'))) }
function has(dir, rel) { return fs.existsSync(path.join(dir, ...rel.split('/'))) }

function hashDir(dir) {
  const hash = crypto.createHash('sha256')
  const walk = (current, rel) => {
    const entries = fs.readdirSync(current, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    for (const entry of entries) {
      const entryRel = rel ? rel + '/' + entry.name : entry.name
      if (entry.isDirectory()) {
        hash.update('D:' + entryRel + '\n')
        walk(path.join(current, entry.name), entryRel)
      } else if (entry.isFile()) {
        hash.update('F:' + entryRel + '\n')
        hash.update(fs.readFileSync(path.join(current, entry.name)))
        hash.update('\n')
      } else {
        hash.update('O:' + entryRel + '\n')
      }
    }
  }
  walk(dir, '')
  return hash.digest('hex')
}

function snapshotExcluded(projectDir) {
  const rels = ['.env', '.env.local', '.env.example', 'node_modules/pkg/index.js', '.git/HEAD', '.git/config', 'server.key', 'id_rsa']
  const out = {}
  for (const rel of rels) out[rel] = get(projectDir, rel)
  return out
}

test('snapshot: files, changedCount, no duplicate trees, auto kind', async (t) => {
  const { projectDir, engine, project } = makeSandbox(t)
  put(projectDir, 'a.txt', 'hello\n')
  put(projectDir, 'dir/b.bin', Buffer.from([0, 1, 2, 255]))
  put(projectDir, 'README.md', '# demo\n')

  let state = await engine.getState(project, { session: { id: 'sess-1', title: 'Демо' }, branch: 'main', git: true })
  assert.deepEqual(state.snapshots, [])
  assert.equal(state.changedCount, null)
  assert.equal(state.latestSnapshotId, null)
  assert.equal(state.autoSnapshot, true)
  assert.equal(state.testCommand, '')
  assert.equal(state.lastRun, null)
  assert.equal(state.project.name, 'project')
  assert.equal(state.project.branch, 'main')
  assert.equal(state.project.git, true)
  assert.equal(state.project.cwd, project.cwd)
  assert.equal(state.session.id, 'sess-1')
  assert.equal(state.session.title, 'Демо')
  assert.equal(state.limits.maxFiles, 20000)

  const first = await engine.createSnapshot(project)
  assert.equal(first.created, true)
  assert.equal(first.snapshot.kind, 'manual')
  assert.equal(first.snapshot.label, 'Вручную')
  assert.equal(first.snapshot.fileCount, 3)
  assert.equal(first.snapshot.short, first.snapshot.id.slice(0, 7))
  assert.equal(first.snapshot.short.length, 7)
  assert.match(first.snapshot.id, /^[0-9a-f]{40}$/)
  assert.match(first.snapshot.tree, /^[0-9a-f]{40}$/)
  assert.ok(first.snapshot.bytes > 0)
  assert.ok(first.snapshot.createdAt > 0)

  state = await engine.getState(project)
  assert.equal(state.changedCount, 0)
  assert.equal(state.latestSnapshotId, first.snapshot.id)
  assert.equal(state.snapshots.length, 1)
  assert.equal(state.snapshots[0].tree, first.snapshot.tree)

  const again = await engine.createSnapshot(project)
  assert.equal(again.created, false)
  assert.equal(again.message, 'Изменений нет')
  assert.equal(again.snapshot.id, first.snapshot.id)
  state = await engine.getState(project)
  assert.equal(state.snapshots.length, 1)

  // Modify + add + delete = 3 changed paths.
  put(projectDir, 'a.txt', 'hello changed\n')
  put(projectDir, 'new.txt', 'new\n')
  fs.rmSync(path.join(projectDir, 'README.md'))
  state = await engine.getState(project)
  assert.equal(state.changedCount, 3)

  const autoChanged = await engine.autoSnapshot(project)
  assert.equal(autoChanged.created, true)
  assert.equal(autoChanged.snapshot.kind, 'auto')
  assert.equal(autoChanged.snapshot.label, 'Авто перед ходом агента')
  assert.equal(autoChanged.snapshot.fileCount, 3)
  state = await engine.getState(project)
  assert.equal(state.changedCount, 0)
  assert.equal(state.snapshots.length, 2)
  assert.equal(state.snapshots[0].kind, 'auto')

  const noChange = await engine.autoSnapshot(project)
  assert.equal(noChange.created, false)
  assert.equal(noChange.skipped, 'unchanged')
  state = await engine.getState(project)
  assert.equal(state.snapshots.length, 2)
})

test('rollback: byte-for-byte restore, safety snapshot, excluded files untouched', async (t) => {
  const { projectDir, engine, project } = makeSandbox(t)
  const textCrlf = Buffer.from('line1\r\nline2\r\n', 'utf8')
  const binary = Buffer.from([0, 1, 2, 13, 10, 255, 254, 0x80, 0x00, 0x7f])
  put(projectDir, 'docs/text.txt', textCrlf)
  put(projectDir, 'assets/blob.bin', binary)
  put(projectDir, 'src/deep/nested.txt', 'nested original')
  put(projectDir, 'файл.txt', 'привет\r\nмир')
  put(projectDir, '.env', 'SECRET=keep-env\n')
  put(projectDir, '.env.local', 'SECRET=keep-env-local\n')
  put(projectDir, '.env.example', 'SECRET=keep-example\n')
  put(projectDir, 'node_modules/pkg/index.js', 'module.exports = "keep node_modules"\n')
  put(projectDir, '.git/HEAD', 'ref: refs/heads/fake\n')
  put(projectDir, '.git/config', '[core]\n\trepositoryformatversion = 0\n')
  put(projectDir, 'server.key', 'keep-key')
  put(projectDir, 'id_rsa', 'keep-ssh')
  const excludedBefore = snapshotExcluded(projectDir)

  const s1 = await engine.createSnapshot(project)
  assert.equal(s1.created, true)
  assert.equal(s1.snapshot.fileCount, 4)

  // Second snapshot with a different state.
  put(projectDir, 'docs/text.txt', 'v2\n')
  put(projectDir, 'assets/blob.bin', Buffer.from([9, 9, 9]))
  put(projectDir, 'src/deep/nested.txt', 'nested v2')
  fs.rmSync(path.join(projectDir, 'файл.txt'))
  put(projectDir, 'extra/added.txt', 'extra v2\n')
  const s2 = await engine.createSnapshot(project)
  assert.equal(s2.created, true)
  assert.notEqual(s2.snapshot.tree, s1.snapshot.tree)

  // Dirty state after the second snapshot: more edits, an add and a delete.
  put(projectDir, 'docs/text.txt', 'dirty text\n')
  put(projectDir, 'assets/blob.bin', Buffer.from([7, 7, 7, 7]))
  put(projectDir, 'dirty.txt', 'should disappear after rollback')
  fs.rmSync(path.join(projectDir, 'src/deep/nested.txt'))
  put(projectDir, 'src/deep/newer.txt', 'added in dirty state')
  const dirtyText = get(projectDir, 'docs/text.txt')
  const dirtyBinary = get(projectDir, 'assets/blob.bin')
  let state = await engine.getState(project)
  assert.ok(state.changedCount >= 4)

  await assert.rejects(() => engine.rollback(project, s1.snapshot.id), (error) => error.code === 'confirm-required' && error.status === 400)
  await assert.rejects(() => engine.rollback(project, s1.snapshot.id, { confirm: false }), (error) => error.code === 'confirm-required')
  await assert.rejects(() => engine.rollback(project, 'f'.repeat(40), { confirm: true }), (error) => error.code === 'not-found' && error.status === 404)

  const rolled = await engine.rollback(project, s1.snapshot.id, { confirm: true })
  assert.equal(rolled.rolledBack, true)
  assert.equal(rolled.unchanged, false)
  assert.equal(rolled.targetId, s1.snapshot.id)
  assert.ok(rolled.safetySnapshotId)
  assert.ok(rolled.written >= 4)
  assert.ok(rolled.removed >= 1)

  // S1 restored byte-for-byte, including CRLF and binary zero bytes.
  assert.deepEqual(get(projectDir, 'docs/text.txt'), textCrlf)
  assert.deepEqual(get(projectDir, 'assets/blob.bin'), binary)
  assert.equal(get(projectDir, 'src/deep/nested.txt').toString(), 'nested original')
  assert.deepEqual(get(projectDir, 'файл.txt'), Buffer.from('привет\r\nмир', 'utf8'))
  assert.equal(has(projectDir, 'extra/added.txt'), false)
  assert.equal(has(projectDir, 'extra'), false, 'an emptied directory is pruned')
  assert.equal(has(projectDir, 'dirty.txt'), false)
  assert.equal(has(projectDir, 'src/deep/newer.txt'), false)
  assert.equal(has(projectDir, 'src/deep/nested.txt'), true)
  assert.equal(JSON.stringify(snapshotExcluded(projectDir)), JSON.stringify(excludedBefore))
  state = await engine.getState(project)
  // changedCount is measured against the latest snapshot, which is now the safety
  // snapshot of the pre-rollback (dirty) state. Seven paths differ between it and S1:
  // docs/text.txt and assets/blob.bin (modified), extra/added.txt, dirty.txt and
  // src/deep/newer.txt (only in the safety snapshot), src/deep/nested.txt and
  // файл.txt (only in S1).
  assert.equal(state.changedCount, 7)
  assert.equal(state.snapshots[0].id, rolled.safetySnapshotId)
  assert.equal(state.snapshots[0].kind, 'safety')
  assert.equal(state.snapshots[0].label, 'Перед откатом')
  assert.equal(state.snapshots[0].short, rolled.safetySnapshotId.slice(0, 7))
  assert.equal(state.snapshots.length, 3) // s1, s2 and the safety snapshot of the dirty state

  // Rolling back again to the same snapshot is a no-op.
  const countBefore = state.snapshots.length
  const noop = await engine.rollback(project, s1.snapshot.id, { confirm: true })
  assert.equal(noop.rolledBack, false)
  assert.equal(noop.unchanged, true)
  assert.equal(noop.safetySnapshotId, null)
  state = await engine.getState(project)
  assert.equal(state.snapshots.length, countBefore)

  // Rolling "forward" to the safety snapshot restores the dirty state, byte-for-byte.
  const forward = await engine.rollback(project, rolled.safetySnapshotId, { confirm: true })
  assert.equal(forward.rolledBack, true)
  assert.deepEqual(get(projectDir, 'docs/text.txt'), dirtyText)
  assert.deepEqual(get(projectDir, 'assets/blob.bin'), dirtyBinary)
  assert.equal(get(projectDir, 'dirty.txt').toString(), 'should disappear after rollback')
  assert.equal(get(projectDir, 'src/deep/newer.txt').toString(), 'added in dirty state')
  assert.equal(has(projectDir, 'src/deep/nested.txt'), false)
  assert.equal(has(projectDir, 'файл.txt'), false)
  assert.equal(JSON.stringify(snapshotExcluded(projectDir)), JSON.stringify(excludedBefore))
  state = await engine.getState(project)
  // The newest snapshot is the safety snapshot of the S1 state; the restored dirty
  // state differs from it in the same 7 paths.
  assert.equal(state.changedCount, 7)
  assert.equal(state.snapshots[0].kind, 'safety')
  assert.equal(state.snapshots.length, countBefore + 1)
})

test('rollback replaces a symlink instead of following it, and never writes through symlinked directories', async (t) => {
  const { root, projectDir, engine, project } = makeSandbox(t)
  const outsideDir = path.join(root, 'outside')
  fs.mkdirSync(outsideDir, { recursive: true })
  const outsideFile = path.join(outsideDir, 'secret.env')
  fs.writeFileSync(outsideFile, 'OUTSIDE=keep-me')
  put(projectDir, 'a.txt', 'a1')
  put(projectDir, 'dir/b.txt', 'b1')
  const s1 = await engine.createSnapshot(project)
  assert.equal(s1.snapshot.fileCount, 2)

  // Replace a managed file with a symlink pointing outside the project.
  fs.rmSync(path.join(projectDir, 'a.txt'))
  let linked = false
  try {
    fs.symlinkSync(outsideFile, path.join(projectDir, 'a.txt'), 'file')
    linked = true
  } catch {}
  if (!linked) return // Windows without symlink privilege: nothing to test here.

  let state = await engine.getState(project)
  assert.equal(state.changedCount, 1)
  const rolled = await engine.rollback(project, s1.snapshot.id, { confirm: true })
  assert.equal(rolled.rolledBack, true)
  assert.equal(fs.readFileSync(outsideFile, 'utf8'), 'OUTSIDE=keep-me', 'the symlink target must never be written through')
  const stat = fs.lstatSync(path.join(projectDir, 'a.txt'))
  assert.equal(stat.isFile(), true)
  assert.equal(stat.isSymbolicLink(), false)
  assert.equal(get(projectDir, 'a.txt').toString(), 'a1')
  assert.equal(get(projectDir, 'dir/b.txt').toString(), 'b1')

  // A directory symlink at a managed directory: skipped by scan and never followed.
  fs.rmSync(path.join(projectDir, 'dir'), { recursive: true, force: true })
  fs.symlinkSync(outsideDir, path.join(projectDir, 'dir'), 'dir')
  state = await engine.getState(project)
  // Compared with the latest (safety) snapshot: a.txt is now managed, dir/b.txt is gone.
  assert.equal(state.changedCount, 2, 'the symlinked directory is not tracked: its files are treated as removed')
  const scan = await scanProject(projectDir)
  assert.deepEqual(scan.files.map((file) => file.rel), ['a.txt'])
  assert.equal(fs.readFileSync(outsideFile, 'utf8'), 'OUTSIDE=keep-me')
  assert.equal(fs.lstatSync(path.join(projectDir, 'dir')).isSymbolicLink(), true)
})

test('rollback cancels before touching anything when a target file path is a directory with excluded files', async (t) => {
  const { projectDir, engine, project } = makeSandbox(t)
  put(projectDir, 'thing', 'i am a file')
  put(projectDir, 'keep.txt', 'keep')
  const s1 = await engine.createSnapshot(project)

  // After the snapshot the managed file `thing` becomes a directory holding a secret.
  fs.rmSync(path.join(projectDir, 'thing'))
  put(projectDir, 'thing/.env', 'SECRET=nested')
  put(projectDir, 'keep.txt', 'changed')
  // Also snapshot this state so we can try to go back to s1 afterwards.
  const s2 = await engine.createSnapshot(project)
  assert.equal(s2.created, true)

  const stateBefore = JSON.stringify((await engine.getState(project)).snapshots)
  const safetyBefore = (await engine.getState(project)).snapshots.length
  await assert.rejects(() => engine.rollback(project, s1.snapshot.id, { confirm: true }), (error) => error.code === 'rollback-conflict')
  // Nothing in the working copy was changed by the refused rollback.
  assert.equal(get(projectDir, 'keep.txt').toString(), 'changed')
  assert.equal(get(projectDir, 'thing/.env').toString(), 'SECRET=nested')
  const stateAfter = await engine.getState(project)
  assert.equal(stateAfter.snapshots.length, safetyBefore)
  assert.equal(JSON.stringify(stateAfter.snapshots), stateBefore)
})

test('rollback handles file <-> directory transitions of managed paths', async (t) => {
  const { projectDir, engine, project } = makeSandbox(t)
  put(projectDir, 'thing', 'i am a file')
  put(projectDir, 'other.txt', 'other')
  const s1 = await engine.createSnapshot(project) // thing = file

  // Directory -> file: `thing` becomes a directory with a managed child, then a file again.
  fs.rmSync(path.join(projectDir, 'thing'))
  put(projectDir, 'thing/inner.txt', 'inner v2')
  const s2 = await engine.createSnapshot(project) // thing/ = directory
  assert.equal(s2.created, true)
  fs.rmSync(path.join(projectDir, 'thing'), { recursive: true })
  put(projectDir, 'thing', 'i am a file again')
  const s3 = await engine.createSnapshot(project)
  assert.equal(s3.created, true)

  // Back to the directory snapshot: pruneEmptyDirs must free `thing` for the directory.
  const toDir = await engine.rollback(project, s2.snapshot.id, { confirm: true })
  assert.equal(toDir.rolledBack, true)
  assert.equal(fs.lstatSync(path.join(projectDir, 'thing')).isDirectory(), true)
  assert.equal(get(projectDir, 'thing/inner.txt').toString(), 'inner v2')
  assert.equal(get(projectDir, 'other.txt').toString(), 'other')

  // Back to the file snapshot: the managed child is removed, the empty dir is pruned,
  // and the regular file takes its place.
  const toFile = await engine.rollback(project, s1.snapshot.id, { confirm: true })
  assert.equal(toFile.rolledBack, true)
  assert.equal(fs.lstatSync(path.join(projectDir, 'thing')).isFile(), true)
  assert.equal(get(projectDir, 'thing').toString(), 'i am a file')
  assert.equal(has(projectDir, 'thing/inner.txt'), false)
  assert.equal((await engine.getState(project)).changedCount > 0, true, 'the newest snapshot is the safety snapshot of the previous state')
})

test('scan excludes secrets, dependency dirs, big files and our own temp files', async (t) => {
  const { projectDir, engine, project } = makeSandbox(t)
  put(projectDir, 'src/app.js', 'console.log(1)\n')
  const excluded = [
    '.env', '.env.local', '.env.example', 'config/.env.production', '.git/HEAD', '.git/objects/aa',
    'node_modules/x/index.js', 'node_modules/.bin/tool', '.venv/pyvenv.cfg', 'venv/x', '__pycache__/m.pyc',
    '.pytest_cache/v', '.mypy_cache/x', '.cache/x', '.next/x', '.nuxt/x', '.turbo/x',
    'keys/server.pem', 'keys/private.key', 'keys/cert.p12', 'keys/store.pfx', 'keys/id.ppk',
    'id_rsa', 'id_rsa.pub', 'id_ed25519', 'sub/id_ecdsa', '.npmrc', '.netrc', '.git-credentials',
    '.dsh-snapshots.tmp-1-2',
  ]
  for (const rel of excluded) put(projectDir, rel, 'excluded')
  put(projectDir, 'big.bin', Buffer.alloc(4 * 1024 * 1024 + 1, 7))

  const scan = await scanProject(projectDir)
  assert.deepEqual(scan.files.map((file) => file.rel), ['src/app.js'])
  assert.equal(scan.skipped.large, 1)
  assert.ok(scan.skipped.secrets >= 10)
  assert.ok(scan.skipped.excludedDirs >= 3)

  const snap = await engine.createSnapshot(project)
  assert.equal(snap.snapshot.fileCount, 1)
  put(projectDir, 'src/app.js', 'changed')
  await engine.rollback(project, snap.snapshot.id, { confirm: true })
  assert.equal(get(projectDir, 'src/app.js').toString(), 'console.log(1)\n')
  for (const rel of ['.env', '.env.local', '.env.example', '.git/HEAD', 'node_modules/x/index.js', 'keys/server.pem', 'id_rsa', '.npmrc', 'venv/x', '.dsh-snapshots.tmp-1-2']) {
    assert.equal(get(projectDir, rel).toString(), 'excluded', rel + ' must stay untouched')
  }
  assert.equal(get(projectDir, 'big.bin').length, 4 * 1024 * 1024 + 1)
})

test('project limits fail cleanly without creating a partial snapshot', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-snapshots-limits-'))
  t.after(() => { for (let attempt = 0; attempt < 6; attempt += 1) { try { fs.rmSync(root, { recursive: true, force: true }); break } catch {} } })
  const projectDir = path.join(root, 'project')
  fs.mkdirSync(projectDir, { recursive: true })
  put(projectDir, 'a.txt', 'a'.repeat(20))
  put(projectDir, 'b.txt', 'b'.repeat(20))

  // File-count limit.
  const byCount = new SnapshotsEngine({ dataDir: path.join(root, 'data-count'), limits: { maxFiles: 1 } })
  const countProject = byCount.project(projectDir)
  await assert.rejects(() => byCount.createSnapshot(countProject), (error) => error.code === 'too-large' && /файлов/.test(error.message))
  assert.equal((await byCount.getState(countProject)).snapshots.length, 0)
  byCount.shutdown()

  // Total-bytes limit: two 20-byte files fit into 45 bytes, the third does not.
  const bySize = new SnapshotsEngine({ dataDir: path.join(root, 'data-size'), limits: { maxTotalBytes: 45, maxFileBytes: 1024 } })
  const sizeProject = bySize.project(projectDir)
  const firstOk = await bySize.createSnapshot(sizeProject)
  assert.equal(firstOk.created, true)
  put(projectDir, 'c.txt', 'c'.repeat(20))
  await assert.rejects(() => bySize.createSnapshot(sizeProject), (error) => error.code === 'too-large' && /МБ/.test(error.message))
  const sizeState = await bySize.getState(sizeProject)
  assert.equal(sizeState.snapshots.length, 1, 'the failed snapshot must not be recorded')
  assert.equal(sizeState.changedCount, null)
  assert.match(sizeState.warning, /слишком большой/)
  bySize.shutdown()

  // Per-file limit: files above maxFileBytes are skipped, not an error.
  const perFile = new SnapshotsEngine({ dataDir: path.join(root, 'data-file'), limits: { maxFileBytes: 15, maxTotalBytes: 1024 } })
  const fileProject = perFile.project(projectDir)
  const snap = await perFile.createSnapshot(fileProject)
  assert.equal(snap.created, true)
  assert.equal(snap.snapshot.fileCount, 0)
  perFile.shutdown()
})

test('clear removes only this project snapshots; ids stay unique; settings are kept', async (t) => {
  const { root, projectDir, dataDir, engine, project } = makeSandbox(t)
  put(projectDir, 'main.txt', 'v1')
  const a = await engine.createSnapshot(project)
  put(projectDir, 'main.txt', 'v2')
  const b = await engine.createSnapshot(project)
  put(projectDir, 'main.txt', 'v1') // same content as A, but A is not the latest snapshot
  const c = await engine.createSnapshot(project)
  assert.equal(c.created, true)
  assert.notEqual(c.snapshot.id, a.snapshot.id)
  assert.equal(c.snapshot.tree, a.snapshot.tree)
  let state = await engine.getState(project)
  assert.equal(state.snapshots.length, 3)
  assert.deepEqual(state.snapshots.map((entry) => entry.id), [c.snapshot.id, b.snapshot.id, a.snapshot.id])

  await engine.setAutoSnapshot(false)
  await engine.setTestCommand(project, 'node --version')

  const project2Dir = path.join(root, 'other-project')
  fs.mkdirSync(project2Dir, { recursive: true })
  put(project2Dir, 'x.txt', 'x')
  const project2 = engine.project(project2Dir)
  const other = await engine.createSnapshot(project2)
  assert.equal(other.created, true)

  await assert.rejects(() => engine.clear(project), (error) => error.code === 'confirm-required')
  const cleared = await engine.clear(project, { confirm: true })
  assert.equal(cleared.cleared, 3)
  state = await engine.getState(project)
  assert.equal(state.snapshots.length, 0)
  assert.equal(state.latestSnapshotId, null)
  assert.equal(state.changedCount, null)
  assert.equal(state.testCommand, 'node --version')
  assert.equal(state.autoSnapshot, false)
  assert.equal(fs.existsSync(path.join(dataDir, 'repos', project.key)), false)
  assert.equal(fs.existsSync(path.join(dataDir, 'repos', project2.key)), true)
  const otherState = await engine.getState(project2)
  assert.equal(otherState.snapshots.length, 1)

  const clearedAgain = await engine.clear(project, { confirm: true })
  assert.equal(clearedAgain.cleared, 0)

  const d = await engine.createSnapshot(project)
  assert.equal(d.created, true)
  assert.equal(fs.existsSync(path.join(dataDir, 'repos', project.key, 'HEAD')), true)
  state = await engine.getState(project)
  assert.equal(state.snapshots.length, 1)
  assert.equal(state.snapshots[0].fileCount, 1)

  // A snapshot id from another project is refused.
  await assert.rejects(() => engine.rollback(project, other.snapshot.id, { confirm: true }), (error) => error.code === 'not-found' && error.status === 404)
})

test('a real project git repository gets no commits, refs or index changes', async (t) => {
  const { projectDir, engine, project } = makeSandbox(t)
  put(projectDir, 'a.txt', 'a1\n')
  const git = (...args) => spawnSync('git', args, { cwd: projectDir, encoding: 'utf8', windowsHide: true })
  const init = git('init', '-q')
  assert.equal(init.status, 0, init.stderr)
  assert.equal(git('config', 'user.email', 'test@example.com').status, 0)
  assert.equal(git('config', 'user.name', 'Test User').status, 0)
  assert.equal(git('config', 'core.autocrlf', 'false').status, 0)
  assert.equal(git('add', '-A').status, 0)
  const commit = git('commit', '-q', '-m', 'initial')
  assert.equal(commit.status, 0, commit.stderr)

  const branch = await detectBranch(projectDir)
  assert.equal(branch.git, true)
  assert.ok(['main', 'master'].includes(branch.branch), 'unexpected branch: ' + branch.branch)

  const statusBefore = git('status', '--porcelain').stdout
  const refsBefore = git('for-each-ref', '--format=%(refname) %(objectname)').stdout
  const headBefore = git('rev-parse', 'HEAD').stdout.trim()
  const logBefore = git('log', '--format=%H %s').stdout
  const gitDirBefore = hashDir(path.join(projectDir, '.git'))

  const first = await engine.createSnapshot(project)
  assert.equal(first.created, true)
  assert.equal(first.snapshot.fileCount, 1)
  put(projectDir, 'a.txt', 'a2\n')
  put(projectDir, 'new.txt', 'new\n')
  let state = await engine.getState(project, { branch: branch.branch, git: branch.git })
  assert.equal(state.changedCount, 2)
  await engine.createSnapshot(project)
  put(projectDir, 'a.txt', 'a3 dirty\n')
  await engine.rollback(project, first.snapshot.id, { confirm: true })
  assert.equal(get(projectDir, 'a.txt').toString(), 'a1\n')
  assert.equal(has(projectDir, 'new.txt'), false)
  await engine.getState(project, { branch: branch.branch, git: branch.git })
  await detectBranch(projectDir)
  await engine.clear(project, { confirm: true })
  await engine.createSnapshot(project)
  await engine.getState(project, { branch: branch.branch, git: branch.git })

  assert.equal(hashDir(path.join(projectDir, '.git')), gitDirBefore, '.git must stay byte-identical')
  assert.equal(git('for-each-ref', '--format=%(refname) %(objectname)').stdout, refsBefore)
  assert.equal(git('rev-parse', 'HEAD').stdout.trim(), headBefore)
  assert.equal(git('log', '--format=%H %s').stdout, logBefore)
  assert.equal(git('diff', '--cached', '--name-only').stdout, '', 'nothing may be staged')
  assert.equal(git('status', '--porcelain').stdout, statusBefore, 'the working tree is back to its original state')
})

test('detectBranch reports no git for a plain folder', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-snapshots-nogit-'))
  t.after(() => { try { fs.rmSync(root, { recursive: true, force: true }) } catch {} })
  const result = await detectBranch(root)
  assert.equal(result.git, false)
  assert.equal(result.branch, '')
})

test('test command: save, clear, size limits and no command -> no run', async (t) => {
  const { engine, project } = makeSandbox(t)
  await assert.rejects(() => engine.setTestCommand(project, 42), (error) => error.code === 'bad-command')
  await assert.rejects(() => engine.setTestCommand(project, 'x'.repeat(501)), (error) => error.code === 'bad-command')
  assert.equal(await engine.setTestCommand(project, '  node --version  '), 'node --version')
  let state = await engine.getState(project)
  assert.equal(state.testCommand, 'node --version')
  assert.equal(await engine.setTestCommand(project, '   '), '')
  state = await engine.getState(project)
  assert.equal(state.testCommand, '')
  await assert.rejects(() => engine.startTestRun(project), (error) => error.code === 'no-command')
})

test('test run: passed and failed results, combined output, timing', async (t) => {
  const { engine, project } = makeSandbox(t)
  await engine.setTestCommand(project, 'node -e "console.log(42)"')
  const started = await engine.startTestRun(project)
  assert.equal(started.status, 'running')
  assert.equal(started.command, 'node -e "console.log(42)"')
  const passed = await engine.waitForRun(project.key)
  assert.equal(passed.status, 'passed')
  assert.equal(passed.exitCode, 0)
  assert.match(passed.output, /42/)
  assert.ok(passed.endedAt >= passed.startedAt)
  assert.ok(passed.durationMs >= 0)
  let state = await engine.getState(project)
  assert.equal(state.lastRun.status, 'passed')
  assert.equal(state.lastRun.exitCode, 0)

  await engine.setTestCommand(project, 'node -e "console.error(\'boom\'); process.stdout.write(\'out\'); process.exit(3)"')
  await engine.startTestRun(project)
  const failed = await engine.waitForRun(project.key)
  assert.equal(failed.status, 'failed')
  assert.equal(failed.exitCode, 3)
  assert.match(failed.output, /boom/)
  assert.match(failed.output, /out/)
  state = await engine.getState(project)
  assert.equal(state.testCommand, 'node -e "console.error(\'boom\'); process.stdout.write(\'out\'); process.exit(3)"')
  assert.equal(state.lastRun.status, 'failed')
})

test('test run: one run per project and the kept output is the last 32 KB', async (t) => {
  const { engine, project } = makeSandbox(t)
  await engine.setTestCommand(project, 'node -e "setTimeout(() => console.log(\'finished\'), 800)"')
  await engine.startTestRun(project)
  await assert.rejects(() => engine.startTestRun(project), (error) => error.code === 'run-in-progress' && error.status === 409)
  const ok = await engine.waitForRun(project.key)
  assert.equal(ok.status, 'passed')
  assert.match(ok.output, /finished/)

  await engine.setTestCommand(project, 'node -e "process.stdout.write(\'x\'.repeat(70000)); process.stdout.write(\'TAIL-MARK\')"')
  await engine.startTestRun(project)
  const big = await engine.waitForRun(project.key)
  assert.equal(big.status, 'passed')
  assert.ok(big.output.length <= 32 * 1024, 'kept output must not exceed 32 KB')
  assert.ok(big.output.endsWith('TAIL-MARK'))
  assert.ok(big.output.length > 30000)
})

test('test run: timeout marks the run as timeout and kills the command', async (t) => {
  const { engine, project } = makeSandbox(t, { testTimeoutMs: 350 })
  await engine.setTestCommand(project, 'node -e "setTimeout(() => console.log(\'late\'), 10000)"')
  await engine.startTestRun(project)
  const timedOut = await engine.waitForRun(project.key)
  assert.equal(timedOut.status, 'timeout')
  assert.match(timedOut.error, /таймаут/i)
  assert.ok(timedOut.durationMs < 8000, 'the command must be stopped promptly, took ' + timedOut.durationMs + 'ms')
  await delay(300)
  const state = await engine.getState(project)
  assert.equal(state.lastRun.status, 'timeout')
})

test('persisted state: interrupted run becomes error; damaged state.json is set aside', async (t) => {
  const { projectDir, dataDir, engine, project } = makeSandbox(t)
  put(projectDir, 'a.txt', 'a')
  const snap = await engine.createSnapshot(project)
  await engine.setTestCommand(project, 'node --version')
  await engine.setAutoSnapshot(false)
  await engine.startTestRun(project)
  await engine.waitForRun(project.key)

  const stateFile = path.join(dataDir, 'state.json')
  const persisted = JSON.parse(fs.readFileSync(stateFile, 'utf8'))
  persisted.projects[project.key].lastRun.status = 'running'
  fs.writeFileSync(stateFile, JSON.stringify(persisted))
  const engine2 = new SnapshotsEngine({ dataDir })
  const reloaded = await engine2.getState(project)
  assert.equal(reloaded.lastRun.status, 'error')
  assert.match(reloaded.lastRun.error, /прерван/)
  assert.equal(reloaded.snapshots.length, 1)
  assert.equal(reloaded.snapshots[0].id, snap.snapshot.id)
  assert.equal(reloaded.testCommand, 'node --version')
  assert.equal(reloaded.autoSnapshot, false)
  engine2.shutdown()

  fs.writeFileSync(stateFile, '{ definitely not json')
  const engine3 = new SnapshotsEngine({ dataDir })
  const fresh = await engine3.getState(project)
  assert.equal(fresh.snapshots.length, 0)
  assert.equal(fresh.changedCount, null)
  assert.equal(fs.readFileSync(stateFile + '.bak', 'utf8'), '{ definitely not json')
  engine3.shutdown()

  fs.writeFileSync(stateFile, '[]')
  const engine4 = new SnapshotsEngine({ dataDir })
  const fresh2 = await engine4.getState(project)
  assert.equal(fresh2.snapshots.length, 0)
  assert.equal(fs.existsSync(stateFile + '.bak'), true)
  engine4.shutdown()
})

test('a damaged snapshot tree is refused without changing working files', async (t) => {
  const { dataDir, projectDir, engine, project } = makeSandbox(t)
  put(projectDir, 'a.txt', 'original')
  const snap = await engine.createSnapshot(project)
  put(projectDir, 'a.txt', 'dirty')
  const stateFile = path.join(dataDir, 'state.json')
  const persisted = JSON.parse(fs.readFileSync(stateFile, 'utf8'))
  persisted.projects[project.key].snapshots[0].tree = 'f'.repeat(40)
  fs.writeFileSync(stateFile, JSON.stringify(persisted))
  const engine2 = new SnapshotsEngine({ dataDir })
  await assert.rejects(() => engine2.rollback(project, snap.snapshot.id, { confirm: true }), (error) => ['git-failed', 'corrupt-snapshot'].includes(error.code))
  assert.equal(get(projectDir, 'a.txt').toString(), 'dirty')
  // The current state was saved as a safety snapshot before the failed attempt.
  const after = await engine2.getState(project)
  assert.equal(after.snapshots[0].kind, 'safety')
  assert.equal(get(projectDir, 'a.txt').toString(), 'dirty')
  engine2.shutdown()
})

test('project validation: missing dir, file, drive root and home are refused', async (t) => {
  const { root, projectDir, engine } = makeSandbox(t)
  assert.throws(() => engine.project(path.join(root, 'missing')), (error) => error.code === 'no-project')
  const file = put(root, 'not-a-dir.txt', 'x')
  assert.throws(() => engine.project(file), (error) => error.code === 'no-project')
  assert.throws(() => engine.project(''), (error) => error.code === 'no-project')
  if (process.platform === 'win32') {
    assert.throws(() => engine.project('C:\\'), (error) => error.code === 'forbidden-project')
  } else {
    assert.throws(() => engine.project('/'), (error) => error.code === 'forbidden-project')
  }
  const homeEngine = new SnapshotsEngine({ dataDir: path.join(root, 'data-home'), homeDir: projectDir })
  assert.throws(() => homeEngine.project(projectDir), (error) => error.code === 'forbidden-project')
  homeEngine.shutdown()
})

test('auto scheduler: one snapshot per session turn, duplicates skipped, failures do not throw', async () => {
  const calls = []
  const errors = []
  const fakeProject = { cwd: 'x', key: 'k', repoDir: 'r', name: 'p' }
  let flakyCalls = 0
  const scheduler = createAutoSnapshotScheduler({
    engine: { autoSnapshot: async (project, options) => { calls.push({ project, options }); return { created: true } } },
    resolveProject: async (sessionId) => {
      if (sessionId === 'none') { const error = new Error('нет проекта'); error.code = 'no-project'; throw error }
      if (sessionId === 'broken') throw new Error('boom')
      if (sessionId === 'flaky' && flakyCalls++ === 0) throw new Error('temporary')
      return fakeProject
    },
    onError: (error) => errors.push(error.message),
  })
  assert.deepEqual(await scheduler.schedule('s1', 1, 'claimed'), { created: true })
  assert.equal((await scheduler.schedule('s1', 1, 'pre-step')).skipped, 'duplicate-turn')
  assert.deepEqual(await scheduler.schedule('s1', 2, 'claimed'), { created: true })
  assert.deepEqual(await scheduler.schedule('s2', 1, 'claimed'), { created: true })
  assert.equal(calls.length, 3)
  assert.equal(calls[0].options.source, 'claimed')
  assert.equal(calls[1].options.turn, 2)
  assert.equal((await scheduler.schedule('', 1)).skipped, 'no-session')
  assert.equal((await scheduler.schedule('none', 1)).skipped, 'no-project')
  const broken = await scheduler.schedule('broken', 5)
  assert.equal(broken.skipped, 'resolve-failed')
  assert.equal(errors.length, 1)

  // A transient resolution failure must not eat the turn: a retry is allowed.
  const first = await scheduler.schedule('flaky', 7)
  assert.equal(first.skipped, 'resolve-failed')
  assert.deepEqual(await scheduler.schedule('flaky', 7), { created: true })
})

test('auto scheduler + real engine: snapshots changed files, skips unchanged and disabled', async (t) => {
  const { projectDir, engine, project } = makeSandbox(t)
  put(projectDir, 'a.txt', 'a1')
  const scheduler = createAutoSnapshotScheduler({ engine, resolveProject: async () => project })
  const first = await scheduler.schedule('sess', 1, 'claimed')
  assert.equal(first.created, true)
  assert.equal(first.snapshot.kind, 'auto')
  const second = await scheduler.schedule('sess', 2, 'claimed')
  assert.equal(second.created, false)
  assert.equal(second.skipped, 'unchanged')
  put(projectDir, 'a.txt', 'a2')
  const third = await scheduler.schedule('sess', 3, 'pre-step')
  assert.equal(third.created, true)
  assert.equal((await engine.getState(project)).snapshots.length, 2)
  await engine.setAutoSnapshot(false)
  put(projectDir, 'a.txt', 'a3')
  const off = await scheduler.schedule('sess', 4, 'claimed')
  assert.equal(off.skipped, 'disabled')
  assert.equal((await engine.getState(project)).snapshots.length, 2)
})
