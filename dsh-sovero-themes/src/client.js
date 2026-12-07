/**
 * dsh-sovero-themes — клиентская половина.
 *
 * Панель «Темы от Sovero» в левом меню. Все темы живут ВНУТРИ этого плагина:
 * ни одна из них не устанавливается отдельным пакетом, страница при
 * переключении не перезагружается.
 *
 * КАК УСТРОЕНО. Тема — самостоятельный клиентский плагин Cordis: рисует слой
 * под интерфейсом, накладывает палитру и добавляет строку в «Настройки →
 * Общие». При сборке (`tools/build-client.mjs`) исходники тем вклеиваются в
 * этот файл и регистрируют фабрики через `__soveroTheme(...)` — та же подпись,
 * что у `window.__ModuleLoader__.load({ id, factory })`, только без записи в
 * глобальную таблицу модулей. Панель достаёт фабрику, получает экспорт темы
 * (`{ apply, inject }`) и поднимает её через `ctx.plugin(...)`; возвращённый
 * fiber снимается при переключении. Уборка — слой, CSS, таймеры, слоты —
 * остаётся за самой темой: всё это зарегистрировано в её `ctx.effect`.
 *
 * ВЫБОР хранится в localStorage этого браузера, рядом с настройками самих тем:
 * тема — оформление рабочего места, а не состояние профиля.
 *
 * ФАЙЛ client.js СОБИРАЕТСЯ из этого файла: `node tools/build-client.mjs`.
 * Править нужно src/client.js, а не собранный client.js.
 */

window.__ModuleLoader__.load({
  id: 'dsh-sovero-themes',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** Фабрики встроенных тем: id пакета темы → factory(require) → exports. */
    const EMBEDDED = Object.create(null)

    /**
     * Регистрация встроенного образа. Вклеенный исходник вызывает её вместо
     * `window.__ModuleLoader__.load` — образ не становится отдельным модулем,
     * его поднимает только панель.
     * @param {{ id: string, factory: Function }} registration — id темы и её фабрика.
     * @returns {void}
     */
    function __soveroTheme(registration) {
      EMBEDDED[registration.id] = registration.factory
    }

    /* @@EMBED-THEMES@@ */

    /** Панель: id строки левого меню и keyed-слота `main`. */
    const PANEL_ID = 'sovero-themes'
    /** Пространство имён переводов панели. */
    const NS = 'sovero-themes'
    /** Порядок строки: «Плагины» — 0, «Расписание» — 10, доска задач — 20. */
    const PANEL_ORDER = 25
    /** Ключ выбранного образа в localStorage. */
    const STORAGE_KEY = 'dsh-sovero-themes.active'

    // @@catalog-begin@@
    // @@catalog-end@@

    /** Копия панели: страница двуязычная и следует локали хоста. */
    const COPY = {
      ru: {
        'entry.label': 'Образы',
        'page.title': 'Образы',
        'page.subtitle': 'Все образы репозитория уже внутри плагина: переключение мгновенное, без установки и перезагрузки.',
        'page.current': 'Сейчас',
        'page.currentStock': 'штатный вид',
        'page.stockTitle': 'Штатный вид DSH',
        'page.stockDescription': 'Снять образ и вернуть штатную палитру.',
        'page.stockActive': 'Активен',
        'page.hint': 'Образ — это тема оформления. Все они встроены: отдельных пакетов не нужно, а новая тема из репозитория появляется здесь при сборке плагина. Настройки активного образа лежат в «Настройках → Общие».',
        'state.active': '✓ Активен',
        'state.off': 'Не активен',
        'state.applying': 'Применяю…',
      },
      en: {
        'entry.label': 'Looks',
        'page.title': 'Looks',
        'page.subtitle': 'Every look from the repository ships inside this plugin: switching is instant, without installs or reloads.',
        'page.current': 'Now',
        'page.currentStock': 'stock look',
        'page.stockTitle': 'Stock DSH look',
        'page.stockDescription': 'Unmount the look and return the shipped palette.',
        'page.stockActive': 'Active',
        'page.hint': 'A look is a theme. Every one is built in — no separate packages, and a new theme from the repository appears here when the plugin is built. The active look keeps its settings under Settings → General.',
        'state.active': '✓ Active',
        'state.off': 'Not active',
        'state.applying': 'Applying…',
      },
    }

    /**
     * Словари панели: собственная копия плюс подписи образов из каталога.
     * Каталог пишет сборка, поэтому новая тема приносит свою строку сама.
     */
    const DICTS = { ru: { ...COPY.ru }, en: { ...COPY.en } }
    for (const theme of SHIPPED) {
      for (const locale of ['ru', 'en']) {
        const label = theme.label[locale] ?? theme.label.en
        const summary = theme.summary[locale] ?? theme.summary.en
        DICTS[locale]['theme.' + theme.id + '.name'] = label
        DICTS[locale]['theme.' + theme.id + '.description'] = summary
      }
    }

    /** Запасной перевод: до привязки сервиса локали или без него. */
    let t = (key) => {
      const language = typeof navigator === 'undefined' ? 'en' : navigator.language ?? ''
      const dict = /^ru\b/iu.test(language) ? DICTS.ru : DICTS.en
      return dict[key] ?? key
    }

    /** Подписать компонент на пару «геттер + подписчик». */
    function useSnapshot(source) {
      const [value, setValue] = React.useState(source.get)
      React.useEffect(() => source.subscribe(() => { setValue(source.get()) }), [source])
      return value
    }

    /**
     * Прочитать сохранённый выбор. Любая поломка хранилища — штатное оформление,
     * а не исключение: панель обязана открыться.
     * @returns {string | null} id темы или null.
     */
    function readStored() {
      try {
        const raw = globalThis.localStorage?.getItem(STORAGE_KEY)
        if (typeof raw !== 'string' || raw === '') return null
        return SHIPPED.some((theme) => theme.id === raw) ? raw : null
      } catch {
        return null
      }
    }

    /**
     * Запомнить выбор в этом браузере.
     * @param {string | null} id — id темы или null для штатного оформления.
     * @returns {void}
     */
    function writeStored(id) {
      try {
        if (id === null) globalThis.localStorage?.removeItem(STORAGE_KEY)
        else globalThis.localStorage?.setItem(STORAGE_KEY, id)
      } catch {
        // Приватный режим браузера может запретить запись — выбор живёт до перезагрузки.
      }
    }

    /** Полоска палитры на карточке. */
    function Chips({ colors }) {
      return h('div', {
        'aria-hidden': true,
        style: {
          display: 'flex',
          width: '76px',
          height: '22px',
          borderRadius: '6px',
          overflow: 'hidden',
          flex: 'none',
          boxShadow: 'inset 0 0 0 1px var(--dsw-alias-border-l3)',
        },
      }, colors.map((color, index) => h('span', {
        key: color + index,
        style: { flex: '1 1 0', background: color },
      })))
    }

    /** `role="switch"`: ровно одна тема включена, остальные — нет. */
    function Switch({ checked, busy, label, onChange, target }) {
      return h('button', {
        type: 'button',
        role: 'switch',
        'aria-checked': checked,
        'aria-label': label,
        'data-theme-toggle': target,
        disabled: busy === true,
        onClick: () => { if (busy !== true) onChange(!checked) },
        style: {
          position: 'relative',
          flex: 'none',
          width: '36px',
          height: '20px',
          padding: 0,
          border: 'none',
          borderRadius: '999px',
          cursor: busy === true ? 'default' : 'pointer',
          background: checked
            ? 'var(--dsw-alias-state-business-primary)'
            : 'var(--dsw-alias-state-idle-primary)',
          boxShadow: 'inset 0 0 0 1px var(--dsw-alias-border-l3)',
          opacity: busy === true ? 0.6 : 1,
          transition: 'background-color 120ms ease',
        },
      }, h('span', {
        'aria-hidden': true,
        style: {
          position: 'absolute',
          top: '2px',
          left: checked ? '18px' : '2px',
          width: '16px',
          height: '16px',
          borderRadius: '999px',
          background: 'var(--dsw-alias-switch-thumb)',
          boxShadow: '0 1px 2px rgba(20, 20, 19, 0.28)',
          transition: 'left 120ms ease',
        },
      }))
    }

    /** Карточка темы и карточка штатного оформления. */
    function Card({ title, description, chips, badge, badgeTone, toggle, target }) {
      return h('div', {
        role: 'listitem',
        'data-theme-card': target,
        style: {
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          padding: '16px',
          borderRadius: 'var(--dsw-radius-lg)',
          background: 'var(--dsw-alias-bg-layer-1)',
          border: '1px solid ' + (badgeTone === 'active' ? 'var(--dsw-alias-state-business-primary)' : 'var(--dsw-alias-border-l2)'),
        },
      },
        h('div', { style: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' } },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 } },
            chips === undefined ? null : h(Chips, { colors: chips }),
            h('div', { style: { minWidth: 0 } },
              h('div', { style: { fontSize: '14px', lineHeight: '20px', color: 'var(--dsw-alias-label-primary)' } }, title),
              h('div', {
                'data-theme-badge': target,
                style: {
                  marginTop: '2px',
                  fontSize: '11px',
                  lineHeight: '16px',
                  color: badgeTone === 'active'
                    ? 'var(--dsw-alias-state-business-primary)'
                    : 'var(--dsw-alias-label-caption)',
                },
              }, badge),
            ),
          ),
          h(Switch, {
            checked: toggle.checked,
            busy: toggle.busy,
            label: toggle.label,
            onChange: toggle.onChange,
            target,
          }),
        ),
        h('div', { style: { fontSize: '12px', lineHeight: '18px', color: 'var(--dsw-alias-label-secondary)' } }, description),
      )
    }

    /**
     * Страница панели: список тем и текущее оформление.
     * @param props — точки внедрения кадра, контроллер панели.
     */
    function ThemesPage({ controller }) {
      const state = useSnapshot(controller)
      const activeTheme = SHIPPED.find((theme) => theme.id === state.active)

      return h('div', {
        'data-hub-page': PANEL_ID,
        'data-hub-active': state.active ?? 'stock',
        style: {
          display: 'flex',
          flexDirection: 'column',
          gap: '20px',
          padding: '28px 32px 40px',
          maxWidth: '980px',
          width: '100%',
          margin: '0 auto',
          overflowY: 'auto',
          height: '100%',
          boxSizing: 'border-box',
        },
      },
        h('div', { style: { display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '16px' } },
          h('div', {},
            h('div', { style: { fontSize: '22px', lineHeight: '28px', color: 'var(--dsw-alias-label-primary)' } }, t('page.title')),
            h('div', { style: { marginTop: '4px', fontSize: '13px', lineHeight: '20px', color: 'var(--dsw-alias-label-secondary)' } }, t('page.subtitle')),
            h('div', {
              'data-hub-current': '',
              style: { marginTop: '6px', fontSize: '12px', lineHeight: '18px', color: 'var(--dsw-alias-label-primary)' },
            }, t('page.current') + ': ' + (activeTheme === undefined ? t('page.currentStock') : t('theme.' + activeTheme.id + '.name'))),
          ),
        ),
        state.error === null ? null : h('div', {
          role: 'alert',
          'data-hub-error': '',
          style: {
            padding: '10px 12px',
            borderRadius: 'var(--dsw-radius-md)',
            background: 'var(--dsw-alias-state-error-tertiary)',
            color: 'var(--dsw-alias-state-error-primary)',
            fontSize: '12px',
            lineHeight: '18px',
          },
        }, state.error),
        h('div', {
          role: 'list',
          style: {
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: '12px',
          },
        }, SHIPPED.map((theme) => {
          const checked = state.active === theme.id
          return h(Card, {
            key: theme.id,
            target: theme.id,
            title: t('theme.' + theme.id + '.name'),
            description: t('theme.' + theme.id + '.description'),
            chips: theme.chips,
            badge: checked ? t('state.active') : t('state.off'),
            badgeTone: checked ? 'active' : 'plain',
            toggle: {
              checked,
              busy: state.busy === theme.id,
              label: t('theme.' + theme.id + '.name'),
              onChange: (next) => { void controller.apply(next ? theme.id : null) },
            },
          })
        })),
        h('div', {
          style: {
            borderTop: '1px solid var(--dsw-alias-border-l1)',
            paddingTop: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          },
        },
          h(Card, {
            target: 'stock',
            title: t('page.stockTitle'),
            description: t('page.stockDescription'),
            badge: state.active === null ? t('page.stockActive') : t('state.off'),
            badgeTone: state.active === null ? 'active' : 'plain',
            toggle: {
              checked: state.active === null,
              busy: state.busy === 'stock',
              label: t('page.stockTitle'),
              onChange: () => { void controller.apply(null) },
            },
          }),
        ),
        h('div', { style: { fontSize: '11px', lineHeight: '16px', color: 'var(--dsw-alias-label-caption)' } }, t('page.hint')),
      )
    }

    /** Глиф строки левого меню: палитра с коралловой точкой. */
    function PanelIcon({ size }) {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: size,
        height: size,
        fill: 'none',
        'aria-hidden': true,
        'data-dsh-panel-entry': PANEL_ID,
      },
        h('circle', { cx: '8', cy: '8', r: '6.2', stroke: 'currentColor', strokeWidth: '1.3' }),
        h('path', { d: 'M8 1.8v12.4', stroke: 'currentColor', strokeWidth: '1.3' }),
        h('circle', { cx: '8', cy: '8', r: '1.6', fill: 'currentColor' }),
      )
    }

    /**
     * Контроллер панели: держит ровно один смонтированный fiber темы.
     *
     * Смена темы — это снятие прошлого fiber и поднятие нового: оба конца
     * живут на эффектах самой темы, поэтому панель не чистит за ней ни слоя,
     * ни токены, ни таймеры.
     *
     * @param ctx — контекст клиентского плагина (родитель для fiber тем).
     * @returns контроллер со снимком состояния и командами.
     */
    function createController(ctx) {
      let snapshot = {
        active: null,
        busy: null,
        error: null,
      }
      const listeners = new Set()
      let fiber = null

      const emit = () => {
        snapshot = { ...snapshot }
        for (const listener of [...listeners]) {
          try {
            listener()
          } catch (error) {
            console.error('[sovero-themes] listener failed', error)
          }
        }
      }

      /** Снять текущую тему: ее слои, токены и слоты убирает собственный fiber. */
      const unmount = () => {
        const owned = fiber
        fiber = null
        if (owned === null) return
        try {
          owned.dispose()
        } catch (error) {
          console.error('[sovero-themes] theme dispose failed', error)
        }
      }

      /**
       * Поднять тему по id.
       * @param {string} id — id встроенной темы.
       * @returns {void}
       * @throws {Error} когда тема не вклеена сборкой или фабрика отказала.
       */
      const mount = (id) => {
        unmount()
        const factory = EMBEDDED[id]
        if (typeof factory !== 'function') throw new Error('тема не встроена в этот пакет: ' + id)
        const plugin = factory(require)
        if (plugin === null || typeof plugin !== 'object' || typeof plugin.apply !== 'function') {
          throw new Error('фабрика темы не вернула плагин: ' + id)
        }
        // Тема — гость панели «Образы»: её собственные строки в «Настройках →
        // Общие» не нужны, все переключатели живут в разделе «Образы».
        const guest = {
          ...plugin,
          apply(child) {
            const slots = child.slots
            if (slots !== undefined && typeof slots.register === 'function') {
              const proxy = new Proxy(slots, {
                get(target, property) {
                  if (property === 'register') {
                    return (entry, component) =>
                      (entry?.name === 'settings.general.item' ? () => {} : target.register(entry, component))
                  }
                  if (property === 'inject') {
                    return (name, callback) =>
                      (name === 'settings.general.item' ? () => {} : target.inject(name, callback))
                  }
                  const value = Reflect.get(target, property, target)
                  return typeof value === 'function' ? value.bind(target) : value
                },
              })
              try {
                Object.defineProperty(child, 'slots', { value: proxy, configurable: true })
              } catch (error) {
                console.warn('[sovero-themes] slots filter unavailable', error)
              }
            }
            return plugin.apply(child)
          },
        }
        const started = ctx.plugin(guest)
        fiber = started
        // Старт асинхронный: тема ждёт сервисы (theme, slots, timer). Ошибку не
        // глотаем — панель должна показать, что тема не поднялась.
        if (started !== null && typeof started.then === 'function') {
          started.then(undefined, (error) => {
            if (fiber !== started) return
            fiber = null
            snapshot = { ...snapshot, active: null, busy: null, error: 'тема не запустилась: ' + String(error?.message ?? error) }
            emit()
          })
        }
      }

      /**
       * Переключить оформление.
       * @param {string | null} id — id темы или null для штатного оформления.
       * @returns {Promise<void>} завершается, когда панель обновлена.
       */
      const apply = async (id) => {
        if (snapshot.busy !== null) return
        if (id === snapshot.active) return
        snapshot = { ...snapshot, busy: id ?? 'stock', error: null }
        emit()
        try {
          if (id === null) unmount()
          else mount(id)
          snapshot = { ...snapshot, active: id, busy: null, error: null }
          writeStored(id)
        } catch (error) {
          unmount()
          snapshot = { ...snapshot, active: null, busy: null, error: String(error?.message ?? error) }
        }
        emit()
      }

      /** Вернуть сохранённый выбор: при открытии страницы, без записи в хранилище. */
      const restore = () => {
        const stored = readStored()
        if (stored === null) {
          snapshot = { ...snapshot, active: null }
          emit()
          return
        }
        try {
          mount(stored)
          snapshot = { ...snapshot, active: stored, error: null }
        } catch (error) {
          unmount()
          snapshot = { ...snapshot, active: null, error: String(error?.message ?? error) }
        }
        emit()
      }

      return {
        get: () => snapshot,
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        apply,
        restore,
        dispose: unmount,
      }
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const locale = ctx.get('locale')
        if (locale !== undefined) {
          try {
            for (const [id, dict] of Object.entries(DICTS)) locale.register(NS, id, dict)
            const bound = locale.bind(NS)
            t = (key) => {
              try {
                const value = bound(key)
                return typeof value === 'string' && value !== key ? value : (DICTS.en[key] ?? key)
              } catch {
                return DICTS.en[key] ?? key
              }
            }
          } catch (error) {
            console.warn('[sovero-themes] locale registration failed', error)
          }
        }

        const controller = createController(ctx)
        // Снимаем тему вместе с панелью: fiber не должен пережить плагин.
        ctx.effect(() => () => { controller.dispose() }, 'sovero-themes: mounted theme')

        // Тема рисует слой прямо в body, поэтому монтируем после появления
        // документа; на раннем старте ждём DOMContentLoaded.
        const start = () => { controller.restore() }
        if (typeof document !== 'undefined' && document.readyState === 'loading') {
          document.addEventListener('DOMContentLoaded', start, { once: true })
        } else {
          start()
        }

        const slots = ctx.slots
        ctx.effect(() => slots.inject('sidebar.panellist', () => slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: PANEL_ORDER,
          label: () => t('entry.label'),
        }, PanelIcon)), 'sovero-themes: sidebar row')

        ctx.effect(() => slots.inject('main', () => slots.register({
          name: 'main',
          key: PANEL_ID,
          inject: () => ({ controller }),
        }, ThemesPage)), 'sovero-themes: panel page')
      },
    }
  },
})
