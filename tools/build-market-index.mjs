#!/usr/bin/env node
/**
 * Build the DSH plugin market index (format 1) for this monorepo.
 *
 * Every top-level directory whose package.json declares `dsh.bundle.patch`
 * becomes one plugin entry. A version is pinned to the latest Git commit that
 * touched the directory, so installing from the index fetches exactly the
 * reviewed state of that plugin. Run this script after releasing a plugin:
 *
 *   node tools/build-market-index.mjs          # writes index.json
 *   node tools/build-market-index.mjs --check  # fails if index.json is stale
 *
 * Format reference: DSH `@deepseek-ai/dsh-plugin-market-index` (format 1).
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const REPO_URL = 'https://github.com/Sovero/dsh_plugins'
const HOMEPAGE_BRANCH = 'master'
const OUT = join(ROOT, 'index.json')

/** Display metadata for the shipped bundles. Order here is display order. */
const CATEGORIES = {
  experts: { title: { en: 'Experts', ru: 'Эксперты' } },
  themes: { title: { en: 'Themes', ru: 'Темы' } },
  media: { title: { en: 'Camera & Voice', ru: 'Камера и голос' } },
  language: { title: { en: 'Language', ru: 'Язык' } },
  interface: { title: { en: 'Interface', ru: 'Интерфейс' } },
  tools: { title: { en: 'Tools', ru: 'Инструменты' } },
  developer: { title: { en: 'Development', ru: 'Разработка' } },
}

const PLUGINS = [
  {
    dir: 'dsh-experts-plgn',
    category: 'experts',
    title: { en: 'Experts & Teams', ru: 'Эксперты и команды' },
    description: {
      en: 'Catalog of 500+ expert roles and teams in the left menu and the composer: role picker, delegation, self-learning memory and compact intermediate results.',
      ru: 'Каталог из 500+ ролей и команд в левом меню и окне диалога: выбор эксперта, делегирование, самообучающаяся память и промежуточные итоги.',
    },
  },
  {
    dir: 'dsh-ekspert',
    category: 'experts',
    title: { en: 'Expert', ru: 'Эксперт' },
    description: {
      en: 'Russian-language domain expert catalog invoked as sub-agents through the @ menu.',
      ru: 'Каталог предметных экспертов на русском языке, вызываемых как под-агенты через @-меню.',
    },
  },
  {
    dir: 'dsh-sovero-themes',
    category: 'themes',
    title: { en: 'Sovero Looks', ru: 'Образы Sovero' },
    description: {
      en: 'Every Sovero theme in one plugin: Claude Code, Ocean, Veil of Ulgard and Deep Space switched from the left panel.',
      ru: 'Все темы Sovero в одном плагине: Claude Code, «Океан», «Покров Ульгарда» и «Глубокий космос» переключаются из панели слева.',
    },
  },
  {
    dir: 'dsh-ocean-theme',
    category: 'themes',
    title: { en: 'Ocean Theme', ru: 'Тема «Океан»' },
    description: {
      en: 'Animated ocean under the interface: fish schools, whales, sharks, jellyfish, kelp and a shipwreck; the pointer makes ripples.',
      ru: 'Анимированный океан под интерфейсом: косяки рыб, киты, акулы, медузы, водоросли и затонувший корабль; рябь за указателем.',
    },
  },
  {
    dir: 'dsh-veil-of-ulgard',
    category: 'themes',
    title: { en: 'Veil of Ulgard Theme', ru: 'Тема «Покров Ульгарда»' },
    description: {
      en: 'Dark fantasy: a night over a dead city, spires, a veiled moon, ravens and ash; a seeker lantern follows the pointer.',
      ru: 'Тёмное фэнтези: ночь над мёртвым городом, башни, луна за покровом, вороны и пепел; фонарь искателя следует за курсором.',
    },
  },
  {
    dir: 'dsh-poslanik-deep-space',
    category: 'themes',
    title: { en: 'Deep Space Theme', ru: 'Тема «Глубокий космос»' },
    description: {
      en: 'Stars, nebulae, black holes, planets and ships with trails; pointer movement perturbs the space.',
      ru: 'Звёзды, туманности, чёрные дыры, планеты и корабли со шлейфами; движение мыши возмущает пространство.',
    },
  },
  {
    dir: 'dsh-theme-claude-code',
    category: 'themes',
    title: { en: 'Claude Code Theme', ru: 'Тема Claude Code' },
    description: {
      en: 'Warm graphite surfaces, a coral accent and an ivory light palette in the Claude Code style.',
      ru: 'Тёплый графит, коралловый акцент и светлая палитра цвета слоновой кости в стиле Claude Code.',
    },
  },
  {
    dir: 'dsh-camera-live',
    category: 'media',
    title: { en: 'Camera Live', ru: 'Камера в эфире' },
    description: {
      en: 'Stream frames from a PC or phone camera into the current DSH session: view a frame, ask the assistant about it, run interval auto review.',
      ru: 'Трансляция кадров с камеры ПК или смартфона в текущую сессию DSH: просмотр кадра, вопрос ассистенту по нему и авто-опрос по интервалу.',
    },
  },
  {
    dir: 'dsh-client-voice-eternia',
    category: 'media',
    title: { en: 'Eternia Voice Input', ru: 'Голосовой ввод Eternia' },
    description: {
      en: 'Voice input for DSH: microphone button, Russian speech recognition, text inserted at the caret, conversation mode with spoken replies.',
      ru: 'Голосовой ввод для DSH: кнопка микрофона, распознавание русской речи, вставка текста в позицию курсора, режим разговора с озвучиванием ответов.',
    },
  },
  {
    dir: 'dsh-russian-locale',
    category: 'language',
    title: { en: 'Russian Locale', ru: 'Русский язык' },
    description: {
      en: 'Russian language pack for DSH: adds the Russian language and Russian dictionaries for installed plugins.',
      ru: 'Русский языковой пакет DSH: добавляет язык «Русский» и русские словари для установленных плагинов.',
    },
  },
  {
    dir: 'dsh-restart-buttons',
    category: 'interface',
    title: { en: 'Restart Buttons', ru: 'Кнопки перезапуска' },
    description: {
      en: 'Two buttons in the sidebar footer: reload the interface and fully restart DSH Desktop on Windows.',
      ru: 'Две кнопки в подвале боковой панели: перезагрузка интерфейса и полный перезапуск DSH Desktop на Windows.',
    },
  },
  {
    dir: 'dsh-token-economizer',
    category: 'tools',
    title: { en: 'Token Economizer', ru: 'Экономия токенов' },
    description: {
      en: 'Session event accounting and per-repository facts, memory tools and token cost hints for DSH agents.',
      ru: 'Учёт событий сессий и фактов репозитория, инструменты памяти и подсказки по стоимости токенов для агентов DSH.',
    },
  },
  {
    dir: 'dsh-deft-mcp',
    category: 'tools',
    title: { en: 'Deft UI Skills (MCP)', ru: 'Deft: навыки UI (MCP)' },
    description: {
      en: 'Deft skills MCP server for UI/UX and frontend: search and read 400+ skills through the free read-only endpoint.',
      ru: 'MCP-сервер навыков Deft для UI/UX и фронтенда: поиск и чтение 400+ навыков через бесплатный read-only endpoint.',
    },
  },
  {
    dir: 'dsh-devbench',
    category: 'developer',
    title: { en: 'Developer Bench', ru: 'Стенд разработчика' },
    description: {
      en: 'DSH developer bench: verify, reload, publish and screenshot the live GUI for workshop plugins.',
      ru: 'Стенд разработчика DSH: проверка, перезагрузка, публикация и скриншот живого GUI для плагинов мастерской.',
    },
  },
]

function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim()
}

function iconDataUrl(dir) {
  const path = join(ROOT, dir, 'icon.svg')
  if (!existsSync(path)) return undefined
  const bytes = readFileSync(path)
  if (bytes.length === 0 || bytes.length > 32 * 1024) return undefined
  return `data:image/svg+xml;base64,${bytes.toString('base64')}`
}

function build() {
  const seenNames = new Set()
  const plugins = []
  for (const meta of PLUGINS) {
    const pkgPath = join(ROOT, meta.dir, 'package.json')
    if (!existsSync(pkgPath)) throw new Error(`missing package ${meta.dir}`)
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
    if (!pkg.dsh?.bundle?.patch) throw new Error(`${meta.dir} is not a DSH bundle`)
    if (seenNames.has(pkg.name)) throw new Error(`duplicate package name ${pkg.name}`)
    seenNames.add(pkg.name)
    const commit = git(['log', '-1', '--format=%H', '--', meta.dir])
    const timestamp = Number(git(['log', '-1', '--format=%ct', '--', meta.dir]))
    const version = {
      version: pkg.version,
      publishTimestamp: timestamp,
      source: { type: 'git', url: REPO_URL, commit, path: meta.dir },
    }
    if (typeof pkg.engines?.dsh === 'string' && pkg.engines.dsh.trim() !== '') {
      version.engines = { dsh: pkg.engines.dsh.trim() }
    }
    const entry = {
      name: pkg.name,
      title: meta.title,
      description: meta.description,
      author: typeof pkg.author === 'string' && pkg.author !== '' ? pkg.author : 'Sovero',
      homepage: `${REPO_URL}/tree/${HOMEPAGE_BRANCH}/${meta.dir}`,
      repository: { url: REPO_URL, directory: meta.dir },
      metadata: {
        category: meta.category,
        keywords: Array.isArray(pkg.keywords) ? pkg.keywords.filter((word) => typeof word === 'string') : [],
      },
      versions: [version],
    }
    const icon = iconDataUrl(meta.dir)
    if (icon !== undefined) entry.icon = icon
    plugins.push(entry)
  }
  // Any DSH bundle present in the repo but missing from the metadata list must
  // be noticed before release rather than silently omitted from the store.
  const all = git(['ls-files', ':(glob)*/package.json']).split('\n').map((line) => line.trim()).filter(Boolean)
  const listedDirs = new Set(PLUGINS.map((meta) => meta.dir))
  for (const file of all) {
    const dir = file.split('/')[0]
    if (listedDirs.has(dir)) continue
    try {
      const pkg = JSON.parse(readFileSync(join(ROOT, file), 'utf8'))
      if (pkg.dsh?.bundle?.patch && dir !== 'node_modules') {
        throw new Error(`bundle ${dir} is not listed in tools/build-market-index.mjs metadata`)
      }
    } catch (error) {
      if (error instanceof SyntaxError) continue
      throw error
    }
  }
  return {
    format: 1,
    title: { en: 'Sovero DSH Plugins', ru: 'Плагины Sovero для DSH' },
    description: {
      en: 'Plugins by Sovero: experts, themes, camera and voice, Russian locale and developer tools for DeepSeek Harness.',
      ru: 'Плагины Sovero: эксперты, темы, камера и голос, русский язык и инструменты разработчика для DeepSeek Harness.',
    },
    metadata: { categories: Object.fromEntries(Object.entries(CATEGORIES).map(([id, value]) => [id, { title: value.title }])) },
    plugins,
  }
}

const index = build()
const text = `${JSON.stringify(index, null, 2)}\n`
if (process.argv.includes('--check')) {
  const current = existsSync(OUT) ? readFileSync(OUT, 'utf8') : ''
  if (current !== text) {
    console.error('index.json is stale: run node tools/build-market-index.mjs')
    process.exit(1)
  }
  console.log(`index.json is up to date (${index.plugins.length} plugins)`)
} else {
  writeFileSync(OUT, text, 'utf8')
  console.log(`wrote ${OUT} (${index.plugins.length} plugins, ${Buffer.byteLength(text)} bytes)`)
}
