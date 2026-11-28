/**
 * dsh-sovero-themes — client half.
 *
 * One left-menu panel that owns every Sovero theme: it lists the theme bundles
 * this profile has, shows which one paints the app right now, switches one on
 * while switching the rest off, and installs a missing theme straight from the
 * repository.
 *
 * How it works: each theme is a separate DSH bundle whose client half paints as
 * soon as it loads. Only one may be loaded at a time, so the hub is a thin
 * controller over the Host's bundle state — `ctx.remote.pluginManager`
 * (`listBundles`, `setBundleEnabled`, `installBundle`) — and it reloads the page
 * once the bundle set changed, because a client bundle enters the page at boot.
 *
 * The panel is an official-style sidebar row: it registers into the sidebar
 * shell's own `sidebar.panellist` and the layout's keyed `main` slot, exactly
 * like the shipped Plugins page, so the shell owns the row, label, highlight,
 * rail and panel switching.
 */

window.__ModuleLoader__.load({
  id: 'dsh-sovero-themes',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** Panel id shared by the sidebar row and the main-slot page. */
    const PANEL_ID = 'sovero-themes'
    /** Locale namespace of the panel copy. */
    const NS = 'sovero-themes'
    /** Row order: Plugins is 0, Schedule 10, the task board 20. */
    const PANEL_ORDER = 25
    /** Host bridge path: the Host half owns the profile authority (see index.js). */
    const RPC_PATH = '/api/sovero-themes/rpc'

    /**
     * The catalog. `id` is the bundle package name on the Host; `chips` is the
     * card's palette preview (surface, raised surface, accent, text).
     */
    const THEMES = [
      {
        id: 'dsh-theme-claude-code',
        chips: ['#1b1a18', '#262624', '#d97757', '#ece8de'],
      },
      {
        id: 'dsh-ocean-theme',
        chips: ['#08202e', '#0d3247', '#4fb8c9', '#d8f1f4'],
      },
      {
        id: 'dsh-veil-of-ulgard',
        chips: ['#101014', '#1c1c22', '#c9a227', '#e8e3d8'],
      },
      {
        id: 'dsh-poslanik-deep-space',
        chips: ['#05060f', '#10122a', '#7b6cff', '#dfe3ff'],
      },
    ]

    /** Copy: the page is bilingual and follows the Host locale. */
    const COPY = {
      ru: {
        'entry.label': 'Темы от Sovero',
        'page.title': 'Темы от Sovero',
        'page.subtitle': 'Все темы в одном месте: включение, установка и текущее оформление.',
        'page.reload': 'Обновить',
        'page.current': 'Сейчас',
        'page.currentStock': 'штатное оформление',
        'page.retry': 'Повторить',
        'page.loading': 'Смотрю установленные плагины…',
        'page.error': 'Не удалось получить состояние плагинов',
        'page.hint': 'Переключатель включает выбранную тему и гасит остальные. Страница перезагрузится — клиентский модуль темы загружается при старте.',
        'page.stockTitle': 'Стандартное оформление DSH',
        'page.stockDescription': 'Отключить все темы Sovero и вернуть штатную палитру.',
        'page.stockAction': 'Вернуть штатное',
        'page.stockActive': 'Штатное активно',
        'state.active': '✓ Активна',
        'state.off': 'Не активна',
        'state.missing': 'Не установлена',
        'state.install': 'Установить',
        'state.enable': 'Применить',
        'state.applying': 'Применяю…',
        'state.installing': 'Ставлю…',
        'state.reloading': 'Перезагружаю страницу…',
        'state.remoteMissing': 'Сервис плагинов недоступен в этой сборке.',
        'theme.dsh-theme-claude-code.name': 'Claude Code',
        'theme.dsh-theme-claude-code.description': 'Тёплый графит, коралловый акцент, светлая палитра цвета слоновой кости. Переключатель в «Настройках → Общие» управляет только этой темой.',
        'theme.dsh-ocean-theme.name': 'Океан',
        'theme.dsh-ocean-theme.description': 'Живой океан: косяки рыбы, киты, акулы, медузы, кельп, кораллы и затонувший корабль; наведение мыши расходится рябью.',
        'theme.dsh-veil-of-ulgard.name': 'Покров Ульгарда',
        'theme.dsh-veil-of-ulgard.description': 'Ночь над мёртвым городом: башни в три плана, луна за покровом, вороны и пепел; фонарь искателя идёт за курсором.',
        'theme.dsh-poslanik-deep-space.name': 'Глубокий космос',
        'theme.dsh-poslanik-deep-space.description': 'Звёзды, туманности, чёрные дыры, планеты и корабли со шлейфами; движение мыши возмущает пространство.',
      },
      en: {
        'entry.label': 'Sovero themes',
        'page.title': 'Sovero themes',
        'page.subtitle': 'Every theme in one place: switch, install and see what paints the app.',
        'page.reload': 'Refresh',
        'page.current': 'Now',
        'page.currentStock': 'stock appearance',
        'page.retry': 'Retry',
        'page.loading': 'Reading installed plugins…',
        'page.error': 'Could not read the plugin state',
        'page.hint': 'The switch turns one theme on and the rest off. The page reloads — a theme client module loads at boot.',
        'page.stockTitle': 'Stock DSH appearance',
        'page.stockDescription': 'Turn every Sovero theme off and return to the shipped palette.',
        'page.stockAction': 'Use stock look',
        'page.stockActive': 'Stock is active',
        'state.active': '✓ Active',
        'state.off': 'Not active',
        'state.missing': 'Not installed',
        'state.install': 'Install',
        'state.enable': 'Apply',
        'state.applying': 'Applying…',
        'state.installing': 'Installing…',
        'state.reloading': 'Reloading the page…',
        'state.remoteMissing': 'The plugin service is unavailable in this build.',
        'theme.dsh-theme-claude-code.name': 'Claude Code',
        'theme.dsh-theme-claude-code.description': 'Warm graphite, a coral accent and an ivory light palette. The switch in Settings → General controls this theme only.',
        'theme.dsh-ocean-theme.name': 'Ocean',
        'theme.dsh-ocean-theme.description': 'A living ocean: fish schools, whales, sharks, jellyfish, kelp, corals and a shipwreck; the pointer breaks the surface into ripples.',
        'theme.dsh-veil-of-ulgard.name': 'Veil of Ulgard',
        'theme.dsh-veil-of-ulgard.description': 'A night over a dead city: towers in three planes, a veiled moon, ravens and ash; a seeker lantern follows the pointer.',
        'theme.dsh-poslanik-deep-space.name': 'Deep space',
        'theme.dsh-poslanik-deep-space.description': 'Stars, nebulae, black holes, planets and ships with trails; pointer movement perturbs the space.',
      },
    }

    /** Fallback translate before the locale service binds, or without it. */
    let t = (key) => {
      const language = typeof navigator === 'undefined' ? 'en' : navigator.language ?? ''
      const dict = /^ru\b/iu.test(language) ? COPY.ru : COPY.en
      return dict[key] ?? key
    }

    /** Subscribe a component to a plain getter/subscriber pair. */
    function useSnapshot(source) {
      const [value, setValue] = React.useState(source.get)
      React.useEffect(() => source.subscribe(() => { setValue(source.get()) }), [source])
      return value
    }

    /**
     * Remote services answer with a result envelope (`{ ok, value } | { ok: false, error }`)
     * when the bridge wraps them; plain values pass through unchanged.
     * @param result - whatever the remote call resolved to.
     * @returns the payload, or throws the remote error.
     */
    function unwrap(result) {
      if (result !== null && typeof result === 'object' && typeof result.ok === 'boolean') {
        if (!result.ok) throw new Error(typeof result.error === 'string' ? result.error : JSON.stringify(result.error ?? 'remote call failed'))
        return result.value
      }
      return result
    }

    /** Small palette strip used by every card. */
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

    /** `role="switch"` toggle: one theme on, the rest off. */
    function Switch({ checked, busy, label, onChange }) {
      return h('button', {
        type: 'button',
        role: 'switch',
        'aria-checked': checked,
        'aria-label': label,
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
    /** One card per theme plus the stock option. */
    function Card({ title, description, chips, badge, badgeTone, toggle, actionLabel, ariaAction, busy, onAction, actionTone }) {
      return h('div', {
        role: 'listitem',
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
              badge === undefined ? null : h('div', {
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
          toggle === undefined ? null : h(Switch, {
            checked: toggle.checked,
            busy: busy === true,
            label: toggle.label,
            onChange: toggle.onChange,
          }),
        ),
        h('div', { style: { fontSize: '12px', lineHeight: '18px', color: 'var(--dsw-alias-label-secondary)' } }, description),
        actionLabel === undefined ? null : h('div', { style: { marginTop: 'auto' } },
          h('button', {
            type: 'button',
            'aria-label': ariaAction ?? actionLabel,
            disabled: busy === true || actionLabel === undefined,
            onClick: onAction,
            style: {
              padding: '6px 12px',
              borderRadius: '999px',
              border: '1px solid var(--dsw-alias-border-l2)',
              cursor: busy === true ? 'default' : 'pointer',
              fontSize: '12px',
              lineHeight: '18px',
              background: actionTone === 'primary'
                ? 'var(--dsw-alias-button-primary-fill)'
                : 'transparent',
              color: actionTone === 'primary'
                ? 'var(--dsw-alias-label-primary-foreground)'
                : 'var(--dsw-alias-label-primary)',
              opacity: busy === true ? 0.6 : 1,
            },
          }, actionLabel),
        ),
      )
    }

    /**
     * The page: bundle state from the Host, one switch per theme.
     * @param props - framework share (unused) and the injected face.
     */
    function ThemesPage({ remote, controller }) {
      const state = useSnapshot(controller)
      const themes = state.themes
      const installed = themes.filter((theme) => theme.installed)
      const activeCount = installed.filter((theme) => theme.enabled).length
      const stock = installed.length > 0 && activeCount === 0
      const activeTheme = installed.find((theme) => theme.enabled)

      if (state.loading) {
        return h('div', { style: { padding: '40px' } }, h('div', { style: { color: 'var(--dsw-alias-label-secondary)' } }, t('page.loading')))
      }

      return h('div', {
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
            h('div', { 'data-hub-current': '', style: { marginTop: '6px', fontSize: '12px', lineHeight: '18px', color: 'var(--dsw-alias-label-primary)' } },
              t('page.current') + ': ' + (activeTheme === undefined ? t('page.currentStock') : t('theme.' + activeTheme.id + '.name'))),
          ),
          h('button', {
            type: 'button',
            onClick: () => { controller.reload() },
            style: {
              flex: 'none',
              padding: '6px 12px',
              borderRadius: '999px',
              border: '1px solid var(--dsw-alias-border-l2)',
              background: 'transparent',
              color: 'var(--dsw-alias-label-secondary)',
              fontSize: '12px',
              cursor: 'pointer',
            },
          }, t('page.reload')),
        ),
        state.error === null ? null : h('div', {
          role: 'alert',
          style: {
            padding: '10px 12px',
            borderRadius: 'var(--dsw-radius-md)',
            background: 'var(--dsw-alias-state-error-tertiary)',
            color: 'var(--dsw-alias-state-error-primary)',
            fontSize: '12px',
          },
        }, t('page.error') + ': ' + state.error,
          h('button', {
            type: 'button',
            onClick: () => { void controller.reload() },
            style: {
              marginLeft: '12px',
              padding: '2px 10px',
              borderRadius: '999px',
              border: '1px solid currentColor',
              background: 'transparent',
              color: 'inherit',
              fontSize: '11px',
              cursor: 'pointer',
            },
          }, t('page.retry')),
        ),
        h('div', {
          role: 'list',
          style: {
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: '12px',
          },
        }, themes.map((theme) => {
          const busy = state.busy === theme.id
          const badge = theme.installed === false
            ? t('state.missing')
            : theme.enabled
              ? t('state.active')
              : t('state.off')
          const actionLabel = theme.installed === false
            ? (busy ? t('state.installing') : t('state.install'))
            : undefined
          const toggle = theme.installed === false
            ? undefined
            : {
                checked: theme.enabled,
                label: t('theme.' + theme.id + '.name'),
                onChange: (next) => { controller.apply(next ? theme.id : null) },
              }
          return h(Card, {
            key: theme.id,
            title: t('theme.' + theme.id + '.name'),
            description: t('theme.' + theme.id + '.description'),
            chips: theme.chips,
            badge,
            badgeTone: theme.enabled ? 'active' : 'plain',
            busy,
            toggle,
            actionLabel,
            ariaAction: actionLabel === undefined ? undefined : actionLabel + ': ' + t('theme.' + theme.id + '.name'),
            actionTone: 'primary',
            onAction: () => { controller.apply(theme.id) },
          })
        })),
        h('div', { style: { borderTop: '1px solid var(--dsw-alias-border-l1)', paddingTop: '16px', display: 'flex', flexDirection: 'column', gap: '8px' } },
          h(Card, {
            title: t('page.stockTitle'),
            description: t('page.stockDescription'),
            badge: stock ? t('page.stockActive') : undefined,
            badgeTone: stock ? 'active' : 'plain',
            busy: state.busy === 'stock',
            toggle: {
              checked: stock,
              label: t('page.stockTitle'),
              onChange: (next) => { if (next) controller.apply(null) },
            },
          }),
        ),
        h('div', { style: { fontSize: '11px', lineHeight: '16px', color: 'var(--dsw-alias-label-caption)' } }, t('page.hint')),
        state.reloading ? h('div', {
          role: 'status',
          'aria-live': 'polite',
          style: { fontSize: '12px', color: 'var(--dsw-alias-state-business-primary)' },
        }, t('state.reloading')) : null,
        state.remoteMissing ? h('div', {
          style: { fontSize: '12px', color: 'var(--dsw-alias-state-error-primary)' },
        }, t('state.remoteMissing')) : null,
      )
    }

    /** Sidebar glyph: a palette chip with a coral dot. */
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
     * The hub controller: bundle state plus the two mutations, shared by the
     * page and the row.
     */
    function createController(ctx) {
      let snapshot = {
        loading: true,
        error: null,
        busy: null,
        reloading: false,
        remoteMissing: false,
        themes: THEMES.map((theme) => ({ ...theme, installed: false, enabled: false, version: null })),
      }
      const listeners = new Set()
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
      /** One bridge call; the Host half performs the switch with profile authority. */
      const rpc = async (action, payload = {}) => {
        const response = await fetch(RPC_PATH, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ action, ...payload }),
        })
        const body = await response.json().catch(() => null)
        if (body === null || body.ok !== true) {
          throw new Error(body?.error ?? ('HTTP ' + response.status))
        }
        return body.value
      }

      const reload = async () => {
        snapshot = { ...snapshot, loading: true, error: null }
        emit()
        try {
          const list = await rpc('list')
          const byName = new Map((Array.isArray(list) ? list : []).map((entry) => [entry.name, entry]))
          snapshot = {
            ...snapshot,
            loading: false,
            error: null,
            remoteMissing: false,
            themes: THEMES.map((theme) => {
              const entry = byName.get(theme.id)
              return {
                ...theme,
                installed: entry?.installed === true,
                enabled: entry?.enabled === true,
                version: entry?.version ?? null,
              }
            }),
          }
          emit()
        } catch (error) {
          snapshot = { ...snapshot, loading: false, error: String(error?.message ?? error) }
          emit()
        }
      }

      const finish = () => {
        snapshot = { ...snapshot, busy: null, reloading: true }
        emit()
        setTimeout(() => { globalThis.location?.reload() }, 700)
      }

      const apply = async (id) => {
        snapshot = { ...snapshot, busy: id ?? 'stock', error: null }
        emit()
        try {
          await rpc('apply', { id })
          finish()
        } catch (error) {
          snapshot = { ...snapshot, busy: null, error: String(error?.message ?? error) }
          emit()
        }
      }

      return {
        get: () => snapshot,
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        reload,
        apply,
      }
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const locale = ctx.get('locale')
        if (locale !== undefined) {
          try {
            for (const [id, dict] of Object.entries(COPY)) locale.register(NS, id, dict)
            const bound = locale.bind(NS)
            t = (key) => {
              try {
                const value = bound(key)
                return typeof value === 'string' && value !== key ? value : (COPY.en[key] ?? key)
              } catch {
                return COPY.en[key] ?? key
              }
            }
          } catch (error) {
            console.warn('[sovero-themes] locale registration failed', error)
          }
        }

        const controller = createController(ctx)
        ctx.effect(() => { void controller.reload() }, 'sovero-themes: initial bundle state')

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
