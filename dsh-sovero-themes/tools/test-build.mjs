// Проверка автосборки: новая тема попадает в «Образы» сама, если её манифест
// объявляет dsh.theme, а пакет без этого блока в панель не втягивается.
//
// Тест собирает синтетическую мастерскую во временном каталоге: копия хаба
// плюс два соседних пакета — образ и обычный клиентский плагин. Сборщик видит
// их так же, как видит настоящие темы в репозитории.
//
// usage: node tools/test-build.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')

/**
 * Написать пакет во временной мастерской.
 * @param {string} root — корень мастерской.
 * @param {string} folder — имя папки пакета.
 * @param {object} manifest — манифест пакета.
 * @param {string} client — исходник клиентской половины.
 * @returns {void}
 */
function writePackage(root, folder, manifest, client) {
  const dir = join(root, folder)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'package.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8')
  writeFileSync(join(dir, 'client.js'), client, 'utf8')
}

const workshop = mkdtempSync(join(tmpdir(), 'obraz-build-'))
try {
  // Хаб: только то, что нужно сборке.
  const hub = join(workshop, 'hub')
  mkdirSync(hub)
  for (const item of ['package.json', 'src', 'tools']) {
    cpSync(join(ROOT, item), join(hub, item), { recursive: true })
  }

  // Соседний образ: объявляет себя через dsh.theme.
  writePackage(workshop, 'dsh-fake-theme', {
    name: 'dsh-fake-theme',
    version: '0.1.0',
    exports: { './client': './client.js' },
    dsh: {
      client: { platform: 'web' },
      theme: {
        order: 5,
        chips: ['#101010', '#202020', '#303030', '#404040'],
        label: { ru: 'Пробный образ', en: 'Probe look' },
        summary: { ru: 'Строка о пробном образе.', en: 'One line about the probe look.' },
      },
    },
  }, `window.__ModuleLoader__.load({ id: 'dsh-fake-theme', factory: (require) => ({ inject: [], apply() {} }) })\n`)

  // Обычный клиентский плагин: клиентский вход есть, dsh.theme нет.
  writePackage(workshop, 'dsh-other-plugin', {
    name: 'dsh-other-plugin',
    version: '0.1.0',
    exports: { './client': './client.js' },
    dsh: { client: { platform: 'web' } },
  }, `window.__ModuleLoader__.load({ id: 'dsh-other-plugin', factory: (require) => ({ inject: [], apply() {} }) })\n`)

  const build = spawnSync(process.execPath, [join(hub, 'tools', 'build-client.mjs')], {
    cwd: hub,
    encoding: 'utf8',
  })
  assert.equal(build.status, 0, 'сборка упала: ' + build.stderr)
  assert.match(build.stdout, /dsh-fake-theme/u, 'сборка не назвала новый образ')

  const client = readFileSync(join(hub, 'client.js'), 'utf8')
  assert.match(client, /\/\/ @@theme-begin dsh-fake-theme@@/u, 'исходник образа не вклеен')
  assert.match(client, /id: "dsh-fake-theme"/u, 'карточки нет в каталоге')
  assert.match(client, /Пробный образ/u, 'подписи карточки нет в каталоге')
  assert.equal(client.includes('dsh-other-plugin'), false, 'обычный клиентский плагин не должен попадать в образы')

  const lock = JSON.parse(readFileSync(join(hub, 'themes.lock.json'), 'utf8'))
  assert.deepEqual(lock.entries.map((entry) => entry.id), ['dsh-fake-theme'], JSON.stringify(lock.entries))
  assert.equal(lock.entries[0].version, '0.1.0')

  console.log('ok   новая тема с dsh.theme попадает в образы сама')
  console.log('ok   пакет без dsh.theme в образы не попадает')
  console.log('ok   каталог, вклейка и themes.lock.json согласованы')
} finally {
  rmSync(workshop, { recursive: true, force: true })
}
