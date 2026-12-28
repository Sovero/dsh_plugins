import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import {
  LIMITS,
  SnapshotError,
  briefError,
  formatBytes,
  isExcludedDirName,
  isExcludedFileName,
  isForbiddenProjectDir,
  isManagedRelPath,
  isSnapshotId,
  normalizeKind,
  normalizeTestCommand,
  resolveInside,
  safeRelPath,
  tailBytes,
} from '../lib/core.js'

test('excluded file names: secrets, keys, env files and our own temp files', () => {
  const excluded = [
    '.env', '.env.local', '.env.production', '.env.development', '.env.example', '.env.sample',
    'key.pem', 'server.KEY', 'cert.p12', 'store.pfx', 'putty.ppk',
    'id_rsa', 'id_rsa.pub', 'id_ed25519', 'id_ecdsa', 'id_dsa.pub',
    '.npmrc', '.netrc', '.git-credentials', '.git', '.ENV',
    LIMITS.tempPrefix + '123-abc',
  ]
  for (const name of excluded) assert.equal(isExcludedFileName(name), true, name)
  const included = ['app.env', '.envrc', 'environment.txt', 'idea_notes.md', 'readme.md', 'package.json', 'monkey.pem.txt', '.gitignore', '.github']
  for (const name of included) assert.equal(isExcludedFileName(name), false, name)
})

test('excluded directory names are case-insensitive and never walked', () => {
  for (const name of ['.git', 'node_modules', 'NODE_MODULES', '.venv', 'venv', '__pycache__', '.pytest_cache', '.mypy_cache', '.cache', '.next', '.nuxt', '.turbo', '.env.d', '.ENV']) {
    assert.equal(isExcludedDirName(name), true, name)
  }
  for (const name of ['src', 'lib', 'node_modules_backup', 'git', '.github', 'venv2', 'next']) {
    assert.equal(isExcludedDirName(name), false, name)
  }
})

test('safeRelPath accepts only relative forward-slash paths without dot segments', () => {
  assert.equal(safeRelPath('a/b.txt'), 'a/b.txt')
  assert.equal(safeRelPath('файл.txt'), 'файл.txt')
  assert.equal(safeRelPath('a b/c#d.txt'), 'a b/c#d.txt')
  for (const bad of ['', '../x', 'a/../b', 'a/./b', '/abs', 'C:/x', 'c:x', 'a\\b', 'a//b', 'a/', 'a\0b', 'a\nb', '.', '..']) {
    assert.equal(safeRelPath(bad), null, JSON.stringify(bad))
  }
  for (const bad of [null, undefined, 42, {}, []]) assert.equal(safeRelPath(bad), null)
})

test('managed paths exclude secrets and tool directories at any depth', () => {
  for (const ok of ['src/app.js', 'docs/readme.md', 'a/b/c/d.txt', 'config/settings.json']) assert.equal(isManagedRelPath(ok), true, ok)
  for (const bad of ['.env', 'config/.env.local', '.env.example', 'node_modules/x.js', 'src/node_modules/x.js', '.git/config', 'sub/.git/HEAD', 'id_rsa', 'src/server.key', '.cache/x', 'a/__pycache__/x.pyc', '../x']) {
    assert.equal(isManagedRelPath(bad), false, bad)
  }
})

test('resolveInside stays within the root and rejects traversal', () => {
  const root = path.resolve(process.cwd(), 'fixture-root')
  const inside = resolveInside(root, 'a/b.txt')
  assert.equal(inside, path.join(root, 'a', 'b.txt'))
  assert.equal(resolveInside(root, 'top.txt'), path.join(root, 'top.txt'))
  assert.equal(resolveInside(root, '../x'), null)
  assert.equal(resolveInside(root, 'a/../../x'), null)
  assert.equal(resolveInside(root, '/etc/passwd'), null)
  assert.equal(resolveInside(root, 'C:/Windows/win.ini'), null)
  assert.equal(resolveInside(root, 'a\\b'), null)
  // Prefix confusion: a sibling directory sharing the root prefix is not inside.
  assert.equal(resolveInside(root, '../fixture-root-2/x'), null)
})

test('root, drive root and home directory are forbidden as projects', () => {
  if (process.platform === 'win32') {
    assert.equal(isForbiddenProjectDir('C:\\', 'C:\\Users\\Tester'), true)
    assert.equal(isForbiddenProjectDir('D:\\', 'C:\\Users\\Tester'), true)
    assert.equal(isForbiddenProjectDir('C:\\Users\\Tester', 'C:\\Users\\Tester'), true)
    assert.equal(isForbiddenProjectDir('c:\\users\\tester\\', 'C:\\Users\\Tester'), true)
    assert.equal(isForbiddenProjectDir('D:\\Projects\\demo', 'C:\\Users\\Tester'), false)
  } else {
    assert.equal(isForbiddenProjectDir('/', '/home/tester'), true)
    assert.equal(isForbiddenProjectDir('/home/tester', '/home/tester'), true)
    assert.equal(isForbiddenProjectDir('/home/tester/project', '/home/tester'), false)
  }
})

test('test command normalization: trim, CRLF, 500-char limit, empty clears', () => {
  assert.deepEqual(normalizeTestCommand('  npm test  '), { ok: true, command: 'npm test' })
  assert.deepEqual(normalizeTestCommand('pytest -q\r\n'), { ok: true, command: 'pytest -q' })
  assert.deepEqual(normalizeTestCommand('   '), { ok: true, command: '' })
  assert.deepEqual(normalizeTestCommand(''), { ok: true, command: '' })
  assert.equal(normalizeTestCommand('a'.repeat(500)).ok, true)
  assert.equal(normalizeTestCommand('a'.repeat(501)).ok, false)
  assert.match(normalizeTestCommand('a'.repeat(501)).message, /500/)
  assert.equal(normalizeTestCommand(null).ok, false)
  assert.equal(normalizeTestCommand(123).ok, false)
  assert.equal(normalizeTestCommand('echo a\0b').ok, false)
})

test('tailBytes keeps the tail and never splits a UTF-8 sequence', () => {
  const small = Buffer.from('abc')
  assert.equal(tailBytes(small, 10).toString(), 'abc')
  const cyr = Buffer.from('абвгд', 'utf8') // 2 bytes per letter
  assert.equal(cyr.length, 10)
  assert.equal(tailBytes(cyr, 5).toString('utf8'), 'гд') // start moved past the split continuation byte
  assert.equal(tailBytes(cyr, 4).toString('utf8'), 'гд')
  assert.equal(tailBytes(cyr, 6).toString('utf8'), 'вгд')
  assert.equal(tailBytes(cyr, 0).length, 0)
})

test('small formatters and error helpers', () => {
  assert.equal(formatBytes(0), '0 Б')
  assert.equal(formatBytes(512), '512 Б')
  assert.equal(formatBytes(1536), '1,5 КБ')
  assert.equal(formatBytes(20 * 1024), '20 КБ')
  assert.equal(formatBytes(2 * 1024 * 1024), '2,0 МБ')
  assert.equal(formatBytes('nope'), '0 Б')
  assert.equal(briefError(new Error('  a\n\n b  ')), 'a b')
  assert.equal(briefError('x'.repeat(400)).length, 300)
  assert.equal(briefError('x'.repeat(400)).endsWith('…'), true)
  const error = new SnapshotError('too-large', 'Проект слишком большой для снимка.', 400)
  assert.equal(error.name, 'SnapshotError')
  assert.equal(error.code, 'too-large')
  assert.equal(error.status, 400)
  assert.equal(error instanceof Error, true)
})

test('snapshot ids and kinds are validated', () => {
  assert.equal(isSnapshotId('a'.repeat(40)), true)
  assert.equal(isSnapshotId('0123456789abcdef0123456789abcdef01234567'), true)
  assert.equal(isSnapshotId('a'.repeat(39)), false)
  assert.equal(isSnapshotId('A'.repeat(40)), false)
  assert.equal(isSnapshotId(''), false)
  assert.equal(isSnapshotId(null), false)
  assert.equal(normalizeKind('auto'), 'auto')
  assert.equal(normalizeKind('safety'), 'safety')
  assert.equal(normalizeKind('manual'), 'manual')
  assert.equal(normalizeKind('evil'), 'manual')
  assert.equal(normalizeKind(undefined), 'manual')
})
