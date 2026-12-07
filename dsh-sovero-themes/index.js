// Хостовая половина «Тем от Sovero».
//
// Темы живут в клиентской половине: панель поднимает нужную тему прямо в
// странице, ничего не устанавливая. Хосту остаётся одна задача — держать
// выключенными те же темы, поставленные отдельными bundle-ями профиля. Пока
// такой bundle включён, его клиентский модуль попадает в страницу при старте и
// спорит со встроенной темой: те же id слотов настроек и та же палитра.
//
// Проверка идемпотентна и повторяется на каждом старте хоста: отключение bundle
// пишется в профиль, но его может перезаписать соседняя операция над профилем
// (например, перезагрузка самого плагина), поэтому «одноразовая отметка» тут
// была бы ложной гарантией.
//
// Обращений к сервисам в теле `apply` нет: `pluginManager` приходит через
// inject. Без сервиса плагин всё равно монтируется — встроенным темам он не
// нужен.

/** Пакеты тем, которые до версии 2.0 ставились отдельными bundle-ями. */
const LEGACY_BUNDLES = [
  'dsh-theme-claude-code',
  'dsh-ocean-theme',
  'dsh-veil-of-ulgard',
  'dsh-poslanik-deep-space',
]

/**
 * Remote-сервис может отвечать конвертом результата; обычные значения проходят
 * как есть.
 * @param {unknown} result — результат вызова.
 * @returns {unknown} полезная нагрузка.
 */
function unwrap(result) {
  if (result !== null && typeof result === 'object' && typeof result.ok === 'boolean') {
    if (!result.ok) throw new Error(typeof result.error === 'string' ? result.error : 'plugin manager call failed')
    return result.value
  }
  return result
}

/**
 * Выключить bundle-и тем, поставленные отдельными пакетами: у встроенных тем те
 * же id слотов настроек, поэтому две копии одной темы в странице не уживаются.
 * @param {import('cordis').Context} ctx — контекст с `pluginManager`.
 * @returns {Promise<void>}
 */
async function quietLegacyBundles(ctx) {
  try {
    const bundles = unwrap(await ctx.pluginManager.listBundles())
    const list = Array.isArray(bundles) ? bundles : (Array.isArray(bundles?.bundles) ? bundles.bundles : [])
    const disabled = []
    for (const name of LEGACY_BUNDLES) {
      const bundle = list.find((entry) => entry.name === name)
      if (bundle === undefined || bundle.enabled !== true) continue
      unwrap(await ctx.pluginManager.setBundleEnabled(name, false))
      disabled.push(name)
    }
    if (disabled.length > 0) {
      console.info('[sovero-themes] отдельные пакеты тем отключены: ' + disabled.join(', ') + ' — темы встроены в плагин')
    }
  } catch (error) {
    console.warn('[sovero-themes] не удалось выключить прежние bundle-и тем', error)
  }
}

/**
 * @param {import('cordis').Context} ctx — контекст плагина.
 */
export function apply(ctx) {
  ctx.inject(['pluginManager'], (scoped) => {
    void quietLegacyBundles(scoped)
  })
}

// Служебный экспорт для гейтов: список пакетов, которые плагин считает прошлой схемой.
export const legacyBundles = LEGACY_BUNDLES
