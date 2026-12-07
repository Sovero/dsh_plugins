// Сборка клиентской половины «Образов».
//
// Панель и образы должны приехать в браузер одним файлом: у пакета DSH ровно
// один клиентский модуль, а образ — это отдельный клиентский плагин. Поэтому
// исходники образов вклеиваются в client.js: каждый по-прежнему регистрирует
// свою фабрику, но не в глобальной таблице модулей
// (`window.__ModuleLoader__.load`), а в списке панели (`__soveroTheme`).
//
// КАТАЛОГ НЕ ПЕРЕЧИСЛЕН РУКАМИ. Образ — это пакет рядом в мастерской, у
// которого в манифесте есть блок `dsh.theme`:
//
//   "dsh": {
//     "theme": {
//       "order": 10,
//       "chips": ["#1b1a18", "#262624", "#d97757", "#ece8de"],
//       "label":   { "ru": "Claude Code", "en": "Claude Code" },
//       "summary": { "ru": "…", "en": "…" }
//     }
//   }
//
// Сборка сама находит такие пакеты, вклеивает их клиент и собирает каталог
// карточек, поэтому новая тема попадает в панель без правки этого плагина —
// достаточно положить её в репозиторий и пересобрать.
//
// usage:
//   node tools/build-client.mjs           собрать client.js и themes.lock.json
//   node tools/build-client.mjs --check    только сверить, что client.js собран
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
const WORKSHOP = resolve(ROOT, '..')
const EMBED_MARKER = '    /* @@EMBED-THEMES@@ */'
const CATALOG_BEGIN = '    // @@catalog-begin@@'
const CATALOG_END = '    // @@catalog-end@@'
const REGISTRATION = 'window.__ModuleLoader__.load('
const CHECK_ONLY = process.argv.includes('--check')

const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex')

/** Цвет превью: ровно #rrggbb, чтобы полоска на карточке не разъехалась. */
const CHIP = /^#[0-9a-f]{6}$/iu

/**
 * Прочитать одну пару переводов.
 * @param {string} subject — кто это заявляет, для сообщения об ошибке.
 * @param {unknown} value — прочитанное поле.
 * @param {string} field — имя поля.
 * @returns {{ ru: string, en: string }}
 */
function bilingual(subject, value, field) {
  const record = value !== null && typeof value === 'object' ? value : {}
  for (const locale of ['ru', 'en']) {
    if (typeof record[locale] !== 'string' || record[locale].trim() === '') {
      throw new Error(`${subject}: dsh.theme.${field}.${locale} должен быть непустой строкой`)
    }
  }
  return { ru: record.ru.trim(), en: record.en.trim() }
}

/**
 * Найти образы в мастерской: пакеты с блоком `dsh.theme` в манифесте.
 * Сам плагин и каталоги без манифеста пропускаются.
 * @returns {Array<{ id: string, version: string, order: number, chips: string[], label: object, summary: object, dir: string, entry: string }>}
 */
function discover() {
  const me = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).name
  const found = []
  for (const item of readdirSync(WORKSHOP, { withFileTypes: true })) {
    if (!item.isDirectory() || item.name.startsWith('.')) continue
    const manifestPath = join(WORKSHOP, item.name, 'package.json')
    if (!existsSync(manifestPath)) continue
    let manifest
    try {
      manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    } catch {
      continue
    }
    if (typeof manifest.name !== 'string') continue
    const theme = manifest.dsh?.theme
    if (theme === undefined || manifest.name === me) continue
    const entry = manifest.exports?.['./client']
    if (typeof entry !== 'string') {
      throw new Error(`${manifest.name}: есть dsh.theme, но нет exports["./client"] — образ некуда вклеить`)
    }
    const chips = Array.isArray(theme.chips) ? theme.chips : []
    if (chips.length !== 4 || !chips.every((chip) => typeof chip === 'string' && CHIP.test(chip))) {
      throw new Error(`${manifest.name}: dsh.theme.chips — четыре цвета #rrggbb`)
    }
    found.push({
      id: manifest.name,
      version: String(manifest.version),
      order: typeof theme.order === 'number' && Number.isFinite(theme.order) ? theme.order : 1000,
      chips: chips.map((chip) => chip.toLowerCase()),
      label: bilingual(manifest.name, theme.label, 'label'),
      summary: bilingual(manifest.name, theme.summary, 'summary'),
      dir: join(WORKSHOP, item.name),
      entry,
    })
  }
  if (found.length === 0) throw new Error('в мастерской нет ни одного пакета с dsh.theme')
  return found.sort((left, right) => left.order - right.order || left.id.localeCompare(right.id))
}

/**
 * Вклеить исходник образа в панель: адресат регистрации меняется, остальное —
 * байт в байт исходник темы.
 * @param {{ id: string, version: string, dir: string, entry: string }} theme — найденный образ.
 * @returns {{ block: string, source: string }}
 */
function embed(theme) {
  const file = join(theme.dir, theme.entry)
  // Исходники тем лежат с CRLF, шаблон панели — с LF. Собранный файл должен
  // быть однородным: нормализуем до LF здесь, иначе client.js выходит смешанным.
  const source = readFileSync(file, 'utf8').replace(/\r\n/gu, '\n')
  const occurrences = source.split(REGISTRATION).length - 1
  if (occurrences !== 1) {
    throw new Error(`${theme.id}: ожидалась ровно одна регистрация ${REGISTRATION}, найдено ${occurrences}`)
  }
  if (!source.includes(`'${theme.id}'`) && !source.includes(`"${theme.id}"`)) {
    throw new Error(`${theme.id}: в исходнике нет собственного id — похоже, это не тот образ`)
  }
  const block = [
    `    // @@theme-begin ${theme.id}@@`,
    `    // ── вклеенный образ: ${theme.id} (${theme.version}) ──`,
    source.replace(REGISTRATION, '__soveroTheme('),
    `    // @@theme-end ${theme.id}@@`,
  ].join('\n')
  return { block, file, source }
}

/** Собрать текст каталога: ровно один литерал с данными карточек. */
function catalog(entries) {
  const rows = entries.map((theme) => [
    '      {',
    `        id: ${JSON.stringify(theme.id)},`,
    `        version: ${JSON.stringify(theme.version)},`,
    `        chips: ${JSON.stringify(theme.chips)},`,
    `        label: { ru: ${JSON.stringify(theme.label.ru)}, en: ${JSON.stringify(theme.label.en)} },`,
    `        summary: { ru: ${JSON.stringify(theme.summary.ru)}, en: ${JSON.stringify(theme.summary.en)} },`,
    '      },',
  ].join('\n'))
  return [
    CATALOG_BEGIN,
    '    /**',
    '     * Образы, найденные сборкой в репозитории. Массив пишет',
    '     * `tools/build-client.mjs` из блока `dsh.theme` манифестов тем;',
    '     * руками его править бессмысленно — перезапишется.',
    '     */',
    '    const SHIPPED = [',
    rows.join('\n'),
    '    ]',
    CATALOG_END,
  ].join('\n')
}

const themes = discover()
const template = readFileSync(join(ROOT, 'src', 'client.js'), 'utf8')
for (const marker of [EMBED_MARKER, CATALOG_BEGIN, CATALOG_END]) {
  const count = template.split(marker).length - 1
  if (count !== 1) throw new Error(`src/client.js: ожидался один маркер «${marker}», найдено ${count}`)
}

const embedded = themes.map(embed)
const catalogText = catalog(themes)
const withEmbed = template.replace(EMBED_MARKER, embedded.map((item) => item.block).join('\n\n'))
// Каталог заменяется вместе с маркерами: границы известны, а тело — ровно
// то, что видит браузер.
const catalogStart = withEmbed.indexOf(CATALOG_BEGIN)
const catalogEnd = withEmbed.indexOf(CATALOG_END) + CATALOG_END.length
const withCatalog = withEmbed.slice(0, catalogStart) + catalogText + withEmbed.slice(catalogEnd)

const lock = {
  generatedBy: 'tools/build-client.mjs',
  catalogSha256: sha256(catalogText),
  entries: themes.map((theme, index) => ({
    id: theme.id,
    version: theme.version,
    order: theme.order,
    // Путь к исходнику — относительный и в прямых слешах: lock живёт в репозитории,
    // а не на одной машине.
    source: embedded[index].file
      .slice(WORKSHOP.length)
      .replace(/^[\\/]+/u, '')
      .replace(/\\/gu, '/'),
    bytes: Buffer.byteLength(embedded[index].source, 'utf8'),
    blockSha256: sha256(embedded[index].block),
  })),
}

const clientPath = join(ROOT, 'client.js')
const lockPath = join(ROOT, 'themes.lock.json')
const lockText = JSON.stringify(lock, null, 2) + '\n'
const normalize = (text) => text.replace(/\r\n/gu, '\n')

if (CHECK_ONLY) {
  const current = normalize(readFileSync(clientPath, 'utf8'))
  const expected = normalize(withCatalog)
  const currentLock = normalize(readFileSync(lockPath, 'utf8'))
  if (current !== expected) {
    console.error('client.js устарел: пересоберите `node tools/build-client.mjs`')
    process.exitCode = 1
  } else if (currentLock !== normalize(lockText)) {
    console.error('themes.lock.json устарел: пересоберите `node tools/build-client.mjs`')
    process.exitCode = 1
  } else {
    console.log('client.js и themes.lock.json соответствуют исходникам')
  }
} else {
  writeFileSync(clientPath, withCatalog, 'utf8')
  writeFileSync(lockPath, lockText, 'utf8')
  for (const theme of themes) {
    console.log(`#${String(theme.order).padStart(4)} ${theme.id.padEnd(26)} v${theme.version.padEnd(8)} ${theme.label.ru}`)
  }
  console.log(`\nclient.js: ${(Buffer.byteLength(withCatalog, 'utf8') / 1024).toFixed(1)} КиБ, образов: ${themes.length}`)
}
