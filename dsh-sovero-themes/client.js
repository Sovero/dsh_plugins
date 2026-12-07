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

    // @@theme-begin dsh-theme-claude-code@@
    // ── вклеенный образ: dsh-theme-claude-code (1.0.3) ──
/**
 * dsh-theme-claude-code — Client half of the bundle.
 *
 * Paints the Harness with a Claude Code style palette: warm graphite surfaces,
 * coral (`#d97757`) accents, ivory light mode, terminal-warm code blocks and a
 * slightly tighter corner radius. Nothing here replaces a shipped component —
 * the whole theme is a token layer, so every host surface keeps its structure,
 * focus handling and measurements and only changes colour.
 *
 * Mechanism: `ctx.theme.overrideTokens(source, tokens)` stacks an alias-token
 * layer on top of the active theme. Unlike `ctx.theme.register()`, an override
 * layer carries *both* palettes (`{ light, dark }` per token), so the user keeps
 * the stock Light / Dark / System preference in Settings and this theme simply
 * follows it. The presenter applies the composed tokens as inline CSS
 * properties on `body` (see ui-layout theme-presenter), which is why overriding
 * the alias layer is enough: every component already reads `--dsw-alias-*`.
 *
 * The switch lives in Settings → General as its own row: the setting belongs to
 * the feature that owns it. The choice is client-local (localStorage), so it
 * needs no Host settings scope and survives reloads.
 *
 * Values are grounded in the public Anthropic/Claude palette (coral `#d97757`,
 * iron `#141413`, ivory `#faf9f5`, terminal "Claude Dark" `#262624`/`#e5e4e1`)
 * and adapted to the Harness surface hierarchy; this plugin ships no fonts,
 * icons or third-party assets.
 */

__soveroTheme({
  id: 'dsh-theme-claude-code',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** Layer identity for `theme.overrideTokens` (also names it in inspection). */
    const SOURCE = 'dsh-theme-claude-code'
    /** Locale namespace for the settings row copy. */
    const NS = 'theme.claude-code'
    /** Client-local switch value; absent means "on". */
    const STORAGE_KEY = 'dsh.theme.claude-code.enabled'

    /**
     * The palette: `--dsw-*` token → `[light, dark]`.
     *
     * Only alias-layer tokens (plus the handful of root tokens a theme may
     * reasonably own: radii and Shiki syntax colours) are overridden. Static
     * palette tokens stay untouched: the alias layer already resolves through
     * them, and rewriting statics would leak into unrelated plugin artwork.
     */
    const PALETTE = {
      /* Surfaces — the hierarchy is warm charcoal, never blue-grey. */
      '--dsw-alias-bg-base': ['#faf9f5', '#1b1a18'],
      '--dsw-alias-bg-layer-1': ['#ffffff', '#262624'],
      '--dsw-alias-bg-layer-2': ['#f5f3ec', '#30302c'],
      '--dsw-alias-bg-layer-3': ['#efede4', '#3a3a35'],
      '--dsw-alias-bg-overlay': ['#ffffff', '#2e2e2a'],
      '--dsw-alias-bg-module-platform': ['#f5f3ec', '#232320'],
      '--dsw-alias-bg-multi-select': ['#f0eee6', '#2c2c28'],
      '--dsw-alias-bg-document-preview': ['#faf9f5', '#1b1a18'],
      '--dsw-alias-bg-mask-1': ['rgba(20, 20, 19, 0.28)', 'rgba(8, 7, 6, 0.6)'],
      '--dsw-alias-bg-mask-2': ['rgba(20, 20, 19, 0.12)', 'rgba(8, 7, 6, 0.28)'],
      '--dsw-alias-bg-mask-3': ['rgba(20, 20, 19, 0.48)', 'rgba(8, 7, 6, 0.55)'],
      '--dsw-alias-bg-mask-drop': ['rgba(255, 255, 255, 0.72)', 'rgba(27, 26, 24, 0.72)'],
      '--dsw-alias-bg-skeleton': ['rgba(20, 20, 19, 0.05)', 'rgba(240, 236, 227, 0.06)'],

      /* Hairlines — warm ink/ivory alpha instead of neutral blue-grey. */
      '--dsw-alias-border-l1': ['rgba(20, 20, 19, 0.07)', 'rgba(236, 229, 216, 0.07)'],
      '--dsw-alias-border-l2': ['rgba(20, 20, 19, 0.12)', 'rgba(236, 229, 216, 0.14)'],
      '--dsw-alias-border-l2-darkmode-thin': ['rgba(20, 20, 19, 0.07)', 'rgba(236, 229, 216, 0.07)'],
      '--dsw-alias-border-l3': ['rgba(20, 20, 19, 0.16)', 'rgba(236, 229, 216, 0.18)'],
      '--dsw-alias-border-l4': ['rgba(20, 20, 19, 0.22)', 'rgba(236, 229, 216, 0.24)'],
      '--dsw-alias-border-selected': ['#c6613f', '#d97757'],
      '--dsw-alias-border-inverted': ['rgba(0, 0, 0, 0)', 'rgba(236, 229, 216, 0.06)'],
      '--dsw-alias-border-inverted2': ['rgba(0, 0, 0, 0)', 'rgba(236, 229, 216, 0.08)'],

      /* Type colours — ink on ivory, off-white on graphite. */
      '--dsw-alias-label-primary': ['#141413', '#ece8de'],
      '--dsw-alias-label-primary-dimmed': ['#262624', '#e4e0d5'],
      '--dsw-alias-label-primary-inverted': ['#ffffff', '#1b1a18'],
      '--dsw-alias-label-primary-foreground': ['#ffffff', '#1b1411'],
      '--dsw-alias-label-primary-bluish': ['#262624', '#ece8de'],
      '--dsw-alias-label-secondary': ['#5c5a52', '#b8b4a7'],
      '--dsw-alias-label-tertiary': ['#6b675d', '#9c9889'],
      '--dsw-alias-label-caption': ['#706b61', '#928d80'],
      '--dsw-alias-label-dimmed': ['#d8d4c9', '#4a4842'],
      '--dsw-alias-label-shimmer': ['rgba(20, 20, 19, 0.3)', 'rgba(236, 232, 222, 0.45)'],
      '--dsw-alias-label-on-color': ['#ffffff', '#fffaf5'],
      '--dsw-alias-menu-icon': ['#262624', '#e4e0d5'],
      '--dsw-alias-label-deep-diving': ['#8a4b33', '#d9a38f'],
      '--dsw-alias-label-deep-diving-shimmer': ['#b07a5f', '#e6bcab'],

      /* Brand: iron primary in light (Claude's dark CTA on ivory), coral in dark. */
      '--dsw-alias-brand-primary': ['#141413', '#d97757'],
      '--dsw-alias-brand-primary-invert': ['#f0eee6', '#f0ede4'],
      '--dsw-alias-brand-primary-new-colorprimary-new-color': ['#b8532e', '#d97757'],
      '--dsw-alias-brand-text': ['#141413', '#f5f2ea'],
      '--dsw-alias-button-primary-fill': ['#141413', '#d97757'],
      '--dsw-alias-button-primary-hover': ['#2e2c28', '#e08568'],
      '--dsw-alias-button-primary-dimmed': ['#e4e0d4', '#3a2a23'],
      '--dsw-alias-button-contrast-fill': ['#3d3d3a', '#efebe1'],
      '--dsw-alias-button-elevated-fill': ['#ffffff', '#30302c'],
      '--dsw-alias-button-floating-fill': ['#ffffff', '#2c2c28'],
      '--dsw-alias-button-floating-hover': ['#f2f0e8', '#35352f'],
      '--dsw-alias-button-ghost-active-fill': ['#efede4', '#3a3a34'],
      '--dsw-alias-button-ghost-active-hover': ['#f4f2ea', '#34342f'],
      '--dsw-alias-button-ghost-active-border': ['#a9a499', '#6b665c'],
      /* The composer's send circle reads this pair. */
      '--dsw-alias-button-info-fill': ['#c15f3c', '#d97757'],
      '--dsw-alias-button-info-hover': ['#b4532f', '#e08568'],
      '--dsw-alias-button-tool-bar-fill': ['rgba(60, 58, 52, 0.5)', 'rgba(48, 46, 42, 0.6)'],
      '--dsw-alias-button-tool-bar-hover': ['rgba(60, 58, 52, 0.6)', 'rgba(58, 55, 50, 0.7)'],
      '--dsw-alias-button-tool-bar-fill-invisible': ['rgba(31, 30, 28, 0.36)', 'rgba(27, 26, 24, 0.36)'],
      '--dsw-alias-switch-thumb': ['#ffffff', '#f5f1e8'],

      /* States: caret, focus ring, spinners and selection all ride the coral. */
      '--dsw-alias-state-business-primary': ['#b8532e', '#d97757'],
      '--dsw-alias-state-business-tertiary': ['#f0dcd1', '#3a2a22'],
      '--dsw-alias-state-success-primary': ['#4a7f45', '#9aca86'],
      '--dsw-alias-state-success-secondary': ['#6da866', '#b7dda4'],
      '--dsw-alias-state-success-tertiary': ['#e3f0dc', '#23301c'],
      '--dsw-alias-state-error-primary': ['#b3423c', '#e58874'],
      '--dsw-alias-state-error-secondary': ['#d9796f', '#f0a897'],
      '--dsw-alias-state-warn-primary': ['#b07f22', '#e8c96b'],
      '--dsw-alias-state-warn-secondary': ['#d9a94f', '#f1de9e'],
      '--dsw-alias-state-warn-tertiary': ['#f8eed8', '#35301d'],
      '--dsw-alias-state-warn-label': ['#8a5f10', '#e4c566'],
      '--dsw-alias-state-idle-primary': ['#d4cfc3', '#6b675d'],
      '--dsw-alias-state-done-primary': ['#6b4fa8', '#a992f2'],
      '--dsw-alias-hovercard-state-done': ['#a992f2', '#a992f2'],
      '--dsw-alias-hovercard-state-error': ['#d9796f', '#e58874'],
      '--dsw-alias-interactive-bg-hover': ['rgba(20, 20, 19, 0.05)', 'rgba(240, 236, 227, 0.07)'],
      '--dsw-alias-interactive-bg-hover-solid': ['#f2f0e8', '#2e2e2a'],
      '--dsw-alias-interactive-bg-hover-accent': ['rgba(198, 97, 63, 0.12)', 'rgba(217, 119, 87, 0.16)'],
      '--dsw-alias-interactive-bg-hover-danger': ['rgba(179, 66, 60, 0.06)', 'rgba(229, 136, 116, 0.15)'],
      '--dsw-alias-interactive-bg-active': ['rgba(20, 20, 19, 0.09)', 'rgba(240, 236, 227, 0.12)'],
      '--dsw-alias-link': ['#2f6c9b', '#7fb0dc'],

      /* Code and Markdown — the terminal surface sits below the page. */
      '--dsw-alias-markdown-code-block': ['#f4f2ea', '#161513'],
      '--dsw-alias-markdown-code-block-banner': ['#edeae0', '#21201d'],
      '--dsw-alias-markdown-inline-code': ['#f0ede3', '#2b2a26'],
      '--dsw-alias-markdown-placeholder': ['#f2f0e8', '#2a2925'],
      '--dsw-alias-markdown-tag': ['#edeae0', '#2e2d28'],
      '--dsw-alias-markdown-citation': ['#efede4', '#2a2925'],
      '--dsw-alias-markdown-code-segment-selected': ['#ffffff', '#33322d'],
      '--dsw-alias-markdown-code-segment-unselected': ['#f2efe7', '#1b1a18'],
      '--dsw-alias-code-diff-added': ['rgba(79, 138, 74, 0.08)', 'rgba(154, 202, 134, 0.14)'],
      '--dsw-alias-code-diff-deleted': ['rgba(179, 66, 60, 0.08)', 'rgba(229, 136, 116, 0.14)'],
      '--dsw-alias-file-diff-added-bg': ['#e9f1e6', '#1c2718'],
      '--dsw-alias-file-diff-added-gutter': ['#eff5ed', '#172013'],
      '--dsw-alias-file-diff-added-marker': ['#4f8a4a', '#7fb06a'],
      '--dsw-alias-file-diff-deleted-bg': ['#f7e7e3', '#2b1b17'],
      '--dsw-alias-file-diff-deleted-gutter': ['#fbefec', '#20130f'],
      '--dsw-alias-file-diff-deleted-marker': ['#b3423c', '#d47563'],

      /* Chrome: sidebar, menus, scrolling, floating layers. */
      '--dsw-specific-sidebar-fill': ['#f0eee6', '#171614'],
      '--dsw-specific-sidebar-nav-item-active': ['#e8e5d9', '#2a2a26'],
      '--dsw-specific-sidebar-nav-item-active-accent': ['#f0dcd1', '#3b2b23'],
      '--dsw-specific-sidebar-right-flash': ['#c6613f', '#e8b6a2'],
      '--dsw-specific-menu': ['rgba(250, 249, 245, 0.94)', 'rgba(35, 34, 31, 0.94)'],
      '--dsw-alias-menu-group-header-fill': ['rgba(245, 243, 236, 0.94)', 'rgba(30, 29, 26, 0.94)'],
      '--dsw-specific-selector': ['#efede4', '#30302c'],
      '--dsw-specific-tip': ['#f2f0e8', '#2b2a26'],
      '--dsw-specific-input-major': ['#ffffff', '#232220'],
      '--dsw-specific-bubble': ['#f1eee3', '#2e2e29'],
      '--dsw-specific-bubble-highlight': ['#e7e3d5', '#38382f'],
      '--dsw-specific-file-upload-track': ['rgba(20, 20, 19, 0.08)', 'rgba(240, 236, 227, 0.1)'],
      '--dsw-specific-guide-hero': ['#edeae0', '#34342f'],
      '--dsw-specific-login-input': ['#f7f5ee', '#1b1a18'],
      '--dsw-alias-hovercard-bg': ['#262624', '#2c2c28'],
      '--dsw-alias-hovercard-label-primary': ['#faf9f5', '#f5f2ea'],
      '--dsw-alias-hovercard-label-secondary': ['#d8d4c9', '#b8b4a7'],
      '--dsw-alias-hovercard-label-tertiary': ['#b8b4a7', '#918d82'],
      '--dsw-alias-toast-bg': ['#30302c', '#3a3934'],
      '--dsw-alias-toast-label': ['#faf9f5', '#f5f2ea'],
      '--dsw-alias-toast-action': ['#e8b6a2', '#e8b6a2'],
      '--dsw-alias-tooltip-bg': ['#2c2c28', '#35342f'],
      '--dsw-alias-tooltip-label': ['#ffffff', '#ece8de'],
      '--dsw-alias-scrollbar-bg-l1': ['#dad5c9', '#3b3934'],
      '--dsw-alias-scrollbar-bg-l2': ['#d2ccc0', '#44423c'],
      '--dsw-alias-scrollbar-hover-l1': ['#c7c1b3', '#4c4942'],
      '--dsw-alias-scrollbar-hover-l2': ['#bdb7a8', '#565349'],
      '--dsw-alias-trajectory-accent': ['#c6613f', '#d97757'],
      '--dsw-alias-chart-messages': ['#c6613f', '#d97757'],
      '--dsw-alias-chart-system': ['#a9a499', '#6b675d'],
      '--dsw-alias-chart-tools': ['#6b4fa8', '#a992f2'],
      '--dsw-alias-illustration-background': ['#f5f3ec', '#232320'],
      '--dsw-alias-illustration-backing': ['#e4e0d4', '#3a3a35'],
      '--dsw-alias-illustration-detail': ['#a9a499', '#6b665c'],
      '--dsw-alias-illustration-inset': ['#efede4', '#30302c'],
      '--dsw-alias-illustration-shadow': ['#efede4', '#30302c'],
      '--dsw-alias-illustration-surface': ['#efede4', '#30302c'],
      '--dsw-alias-json-tree-hover': ['rgba(20, 20, 19, 0.04)', 'rgba(230, 220, 200, 0.05)'],
      '--dsw-alias-json-tree-icon': ['#8a867b', '#9a958a'],
      '--dsw-alias-json-tree-keyword': ['#6b4fa8', '#8fb8e8'],
      '--dsw-alias-json-tree-number': ['#a6602a', '#e8c48f'],
      '--dsw-alias-json-tree-property': ['#8a4b33', '#d9a38f'],
      '--dsw-alias-json-tree-punctuation': ['#3a3a35', '#d8d3c7'],
      '--dsw-alias-json-tree-string': ['#4f8a4a', '#a8cfa0'],

      /* Code-block syntax palette (Shiki css-variables theme). */
      '--shiki-token-constant': ['#3974a8', '#9fc5f4'],
      '--shiki-token-string': ['#4c7a3f', '#a8cfa0'],
      '--shiki-token-string-expression': ['#3f6b36', '#bcd9a8'],
      '--shiki-token-comment': ['#8d887c', '#86847c'],
      '--shiki-token-keyword': ['#a34a6d', '#f3aac5'],
      '--shiki-token-parameter': ['#a6602a', '#f0b27a'],
      '--shiki-token-function': ['#6b4fa8', '#b1a0f5'],
      '--shiki-token-punctuation': ['#5a564c', '#d8d3c7'],
      '--shiki-token-link': ['#2f6c9b', '#9fc5f4'],

      /* Corners: a terminal-leaning geometry, still soft enough for panels. */
      '--dsw-radius-xs': ['4px', '4px'],
      '--dsw-radius-sm': ['6px', '6px'],
      '--dsw-radius-md': ['10px', '10px'],
      '--dsw-radius-lg': ['12px', '12px'],
      '--dsw-radius-xl': ['16px', '16px'],
      '--dsw-radius-panel': ['22px', '22px'],
    }

    /** `overrideTokens` shape: one value per palette mode. */
    const LAYER = {}
    for (const [name, [light, dark]] of Object.entries(PALETTE)) {
      LAYER[name] = { light, dark }
    }

    /** Settings-row copy; the Host locale service serves it when present. */
    const COPY = {
      en: {
        'row.title': 'Claude Code theme',
        'row.description': 'Warm graphite surfaces, a coral accent and an ivory light palette. Follows the light or dark scheme you picked above.',
        'row.scheme': 'Scheme',
        'row.system': 'system',
        'row.light': 'Light',
        'row.dark': 'Dark',
        'row.pinned': 'pinned',
      },
      ru: {
        'row.title': 'Тема Claude Code',
        'row.description': 'Тёплый графит, коралловый акцент и светлая палитра цвета слоновой кости. Следует схеме «Светлая» или «Тёмная», выбранной выше.',
        'row.scheme': 'Схема',
        'row.system': 'система',
        'row.light': 'Светлая',
        'row.dark': 'Тёмная',
        'row.pinned': 'задана вручную',
      },
    }

    const SWATCHES = ['#d97757', '#f0eee6', '#262624']

    /** Stored switch value; a first visit starts with the theme on. */
    function readEnabled() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY)
        return raw === null ? true : raw === '1'
      } catch {
        return true
      }
    }

    /** One boolean with subscribers; writes are persisted when storage allows. */
    function createStore() {
      let enabled = readEnabled()
      const listeners = new Set()
      return {
        get: () => enabled,
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        set(next) {
          if (next === enabled) return
          enabled = next
          try {
            localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
          } catch {
            /* Private mode or a blocked store: the theme still toggles for this page. */
          }
          for (const listener of [...listeners]) {
            try {
              listener()
            } catch (error) {
              console.error('[dsh-theme-claude-code] listener failed:', error)
            }
          }
          return enabled
        },
      }
    }

    /** Subscribe a component to a store without depending on a specific React minor. */
    function useStoreValue(store) {
      const [value, setValue] = React.useState(store.get)
      React.useEffect(() => store.subscribe(() => { setValue(store.get()) }), [store])
      return value
    }

    /**
     * Live scheme readout for the settings row: which scheme the app paints and
     * which one the OS asks for. The two disagree whenever the Light / Dark
     * preference is pinned, and both move together only under "System" — which
     * is exactly what makes an unexpected palette flip explainable instead of
     * mysterious.
     * @param ctx - client context owning the theme service.
     * @returns snapshot getter plus a subscribe function for the row.
     */
    function createSchemeWatch(ctx) {
      const listeners = new Set()
      const notify = () => {
        for (const listener of [...listeners]) {
          try {
            listener()
          } catch (error) {
            console.error('[dsh-theme-claude-code] scheme listener failed:', error)
          }
        }
      }
      const media = typeof matchMedia === 'undefined' ? undefined : matchMedia('(prefers-color-scheme: dark)')
      if (media !== undefined) {
        ctx.effect(() => {
          media.addEventListener('change', notify)
          return () => { media.removeEventListener('change', notify) }
        }, 'dsh-theme-claude-code: system scheme listener')
      }
      ctx.effect(() => ctx.on('theme/change', notify), 'dsh-theme-claude-code: scheme readout')
      return {
        get() {
          const snapshot = ctx.theme.getTheme()
          return Object.freeze({
            scheme: snapshot.active.colorScheme,
            followsSystem: snapshot.preference === 'system',
            systemScheme: media !== undefined && media.matches ? 'dark' : 'light',
          })
        },
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
      }
    }

    const ROW_STYLE = {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '24px',
      padding: '16px 0',
      borderBottom: '0.5px solid var(--dsw-alias-border-l2)',
    }

    const TITLE_STYLE = {
      fontSize: '14px',
      lineHeight: '20px',
      color: 'var(--dsw-alias-label-primary)',
    }

    const DESCRIPTION_STYLE = {
      marginTop: '4px',
      fontSize: '12px',
      lineHeight: '18px',
      color: 'var(--dsw-alias-label-secondary)',
    }

    const SCHEME_STYLE = {
      marginTop: '4px',
      fontSize: '11px',
      lineHeight: '16px',
      color: 'var(--dsw-alias-label-caption)',
    }

    /**
     * Palette preview: one chip with the coral accent, the ivory light surface
     * and the graphite dark surface, so the strip reads on either tile.
     */
    function PaletteChip() {
      return h('div', {
        'aria-hidden': true,
        style: {
          display: 'flex',
          flex: 'none',
          width: '42px',
          height: '16px',
          borderRadius: '5px',
          overflow: 'hidden',
          boxShadow: 'inset 0 0 0 1px var(--dsw-alias-border-l3)',
        },
      }, SWATCHES.map((color) => h('span', {
        key: color,
        style: { flex: '1 1 0', background: color },
      })))
    }

    /** `role="switch"` button: 34×20 track, 16px thumb, tokens for both modes. */
    function Switch({ checked, onChange, label }) {
      const [hovered, setHovered] = React.useState(false)
      return h('button', {
        type: 'button',
        role: 'switch',
        'aria-checked': checked,
        'aria-label': label,
        title: label,
        onClick: () => { onChange(!checked) },
        onMouseEnter: () => { setHovered(true) },
        onMouseLeave: () => { setHovered(false) },
        style: {
          position: 'relative',
          flex: 'none',
          width: '36px',
          height: '20px',
          padding: 0,
          border: 'none',
          borderRadius: '999px',
          cursor: 'pointer',
          background: checked
            ? 'var(--dsw-alias-state-business-primary)'
            : 'var(--dsw-alias-state-idle-primary)',
          boxShadow: hovered
            ? 'inset 0 0 0 1px var(--dsw-alias-border-l4)'
            : 'inset 0 0 0 1px var(--dsw-alias-border-l3)',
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

    /**
     * Settings → General row: title, description, live scheme readout, palette
     * preview and the switch.
     * @param props - store, scheme readout and the active translate function.
     */
    function ThemeRow({ store, scheme, t }) {
      const enabled = useStoreValue(store)
      const live = useStoreValue(scheme)
      const label = (value) => t(value === 'dark' ? 'row.dark' : 'row.light')
      const meta = [
        `${t('row.scheme')}: ${label(live.scheme)}`,
        `${t('row.system')}: ${label(live.systemScheme)}`,
        live.followsSystem ? null : t('row.pinned'),
      ].filter((part) => part !== null).join(' · ')
      return h('div', { style: ROW_STYLE },
        h('div', { style: { minWidth: 0 } },
          h('div', { style: TITLE_STYLE }, t('row.title')),
          h('div', { style: DESCRIPTION_STYLE }, t('row.description')),
          h('div', { style: SCHEME_STYLE, 'data-scheme': live.scheme, 'data-system-scheme': live.systemScheme }, meta),
        ),
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '16px', flex: 'none' } },
          h(PaletteChip),
          h(Switch, {
            checked: enabled,
            label: t('row.title'),
            onChange: (next) => { store.set(next) },
          }),
        ),
      )
    }

    /**
     * Bind the row copy: the Client locale service when it is present, the
     * browser language as a fallback when this composition has none.
     * @param ctx - client Cordis context.
     * @returns translate function for the row keys.
     */
    function bindCopy(ctx) {
      const fallback = /^ru\b/i.test(typeof navigator === 'undefined' ? '' : navigator.language ?? '')
        ? COPY.ru
        : COPY.en
      const translate = (key) => {
        const value = fallback[key]
        return typeof value === 'string' ? value : key
      }
      const locale = ctx.get('locale')
      if (locale === undefined) return translate
      try {
        for (const [id, dict] of Object.entries(COPY)) locale.register(NS, id, dict)
        const bound = locale.bind(NS)
        return (key) => {
          try {
            const value = bound(key)
            return typeof value === 'string' && value !== key ? value : translate(key)
          } catch {
            return translate(key)
          }
        }
      } catch (error) {
        console.warn('[dsh-theme-claude-code] locale registration failed, using browser language:', error)
        return translate
      }
    }

    /**
     * Apply, or retract, the token layer for the current switch value.
     * @param ctx - client context owning the theme service.
     * @param store - the row's switch store.
     * @param state - holder for the live layer disposer.
     */
    function syncLayer(ctx, store, state) {
      if (store.get()) {
        if (state.dispose === null) {
          state.dispose = ctx.theme.overrideTokens(SOURCE, LAYER)
        }
        return
      }
      if (state.dispose !== null) {
        const dispose = state.dispose
        state.dispose = null
        dispose()
      }
    }

    return {
      inject: ['theme', 'slots'],
      apply(ctx) {
        const t = bindCopy(ctx)
        const store = createStore()
        const scheme = createSchemeWatch(ctx)
        const state = { dispose: null }

        ctx.effect(() => {
          syncLayer(ctx, store, state)
          const unsubscribe = store.subscribe(() => { syncLayer(ctx, store, state) })
          return () => {
            unsubscribe()
            if (state.dispose !== null) {
              const dispose = state.dispose
              state.dispose = null
              dispose()
            }
          }
        }, 'dsh-theme-claude-code: palette layer')

        ctx.effect(() => ctx.slots.inject('settings.general.item', () => ctx.slots.register({
          name: 'settings.general.item',
          id: 'claude-code-theme',
          order: 12,
        }, () => h(ThemeRow, { store, scheme, t }))), 'dsh-theme-claude-code: settings row')
      },
    }
  },
})

    // @@theme-end dsh-theme-claude-code@@

    // @@theme-begin dsh-ocean-theme@@
    // ── вклеенный образ: dsh-ocean-theme (1.0.2) ──
// Тема «Океан» — браузерная половина локального плагина `dsh-ocean-theme`.
//
// ФОРМА ФАЙЛА. Это не ESM. `dsh-client-modules` читает файл как текст, склеивает
// с соседними бандлами и отдаёт браузеру обычным скриптом. Скрипт на верхнем
// уровне только РЕГИСТРИРУЕТ фабрику; всё её тело выполняется при первом импорте.
// Внутри фабрики — обычный CJS: `require` отдаёт зарегистрированные модули,
// `module.exports` — то, что потом разберёт загрузчик. Поэтому здесь не может
// быть ни `import`, ни `export`, ни JSX.
//
// ЧТО ГДЕ ЖИВЁТ. Сцена — отдельный слой .dsh-ocean-layer с z-index -1, то есть под всем
// интерфейсом: токен `--dsw-alias-bg-base` при этом становится полупрозрачным
// стеклом, и сквозь него видно воду. Сверху лежит только тонкий слой в
// `shell.overlay`: возмущение воды от курсора и мелкая рыбёшка, которая от него
// разбегается. Токены темы переопределяются сразу для светлой и тёмной палитр,
// так что переключатель «Светлая/Тёмная/Системная» в настройках работает штатно.

__soveroTheme({
	id: "dsh-ocean-theme",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		var React;
		try {
			React = require("react");
		} catch (error) {
			React = globalThis.React;
		}

		/** Ключ настроек темы в localStorage: включение, плотность, яркость. */
		var PREFS_KEY = "dsh-ocean-theme.prefs";

		/** Атрибут, под которым вставляется собственный CSS плагина. */
		var CSS_ATTR = "data-dsh-ocean-theme";

		/** Округление до десятых: координаты SVG не должны тащить длинные числа. */
		function round(n) {
			return Math.round(n * 10) / 10;
		}

		/**
		 * Прочитать сохранённые настройки. Любая поломка — просто значения по умолчанию.
		 * @returns {{ enabled?: boolean, density?: number, tint?: number }} прочитанное.
		 */
		function loadPrefs() {
			try {
				var raw = globalThis.localStorage.getItem(PREFS_KEY);
				if (!raw) return {};
				var parsed = JSON.parse(raw);
				return parsed && typeof parsed === "object" ? parsed : {};
			} catch (error) {
				return {};
			}
		}

		/**
		 * Зажать число в рабочий диапазон.
		 *
		 * @param {number} value - проверенное значение.
		 * @param {number} min - нижняя граница.
		 * @param {number} max - верхняя граница.
		 * @returns {number} число в границах.
		 */
		function clamp01(value, min, max) {
			if (typeof value !== "number" || !isFinite(value)) return (min + max) / 2;
			return Math.min(max, Math.max(min, value));
		}

		/**
		 * Сохранить настройки. Приватный режим браузера может запретить запись —
		 * это не повод ронять тему.
		 * @param {object} prefs - значения настроек.
		 * @returns {void}
		 */
		function savePrefs(prefs) {
			try {
				prefs.turnedOff = run.enabled === false;
				globalThis.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
			} catch (error) {
				/* остаёмся в памяти до конца сессии */
			}
		}

		/**
		 * Вставить или обновить блок CSS плагина.
		 * @param {string} id - идентификатор блока внутри атрибута.
		 * @param {string} css - текст правил.
		 * @returns {() => void} функция, удаляющая блок.
		 */
		function insertStyle(id, css) {
			var head = globalThis.document.head;
			var selector = "style[" + CSS_ATTR + "=" + JSON.stringify(id) + "]";
			var tag = head.querySelector(selector);
			if (tag === null) {
				tag = globalThis.document.createElement("style");
				tag.setAttribute(CSS_ATTR, id);
				head.appendChild(tag);
			}
			tag.textContent = css;
			return function () {
				if (tag.parentNode !== null) tag.parentNode.removeChild(tag);
			};
		}

		/** Палитры сцены. Светлая — мель, тёмная — глубина; силуэты общие. */
		var SCHEMES = {
			dark: {
				// Палитра по референсу: от светлой бирюзы на поверхности к глубокому
// синему на дне. Ступеней четыре, а не две — каждая читается отдельно.
surf: "#7fd8ea", beam: "#eafcff", mid: "#2f9dc0", deep: "#14688e", floor: "#0b3550",
band1: "#a6e6f4", band2: "#63c4de", bed: "#062a44", wreck: "#0b3b5c",
				glow: "#5fd3e8", body: "#08202e",
// Рыбы: своя палитра у каждого вида — спина, тело, брюхо, кант.
fish: [
	{ deep: "#1b5f7a", mid: "#3d9cba", belly: "#bfe9f2", edge: "#dcf7ff" },
	{ deep: "#2f5382", mid: "#5b86b8", belly: "#cfe4f5", edge: "#e6f3ff" },
	{ deep: "#5a4f86", mid: "#8d81bb", belly: "#ded4f2", edge: "#f0e9ff" },
		{ deep: "#8a6132", mid: "#c39055", belly: "#f6e2c2", edge: "#fff2dc" },
	{ deep: "#0d7a52", mid: "#2fb380", belly: "#d9f6e2", edge: "#e8fff2" },
	{ deep: "#1a5fa8", mid: "#4e93d8", belly: "#dbeafb", edge: "#eaf3ff" },
	{ deep: "#a8412f", mid: "#e0795a", belly: "#ffe0cf", edge: "#fff0e8" },
	{ deep: "#b8892c", mid: "#e0b463", belly: "#fdeeca", edge: "#fff6e2" }
], body2: "#05283a",
				bell: "#a8e6f7", rim: "#cdf3fb", edge: "#c4f0fa", core: "#7fdcf0", ten: "#a8e6f7", jg: "#6fdcf0",
				weedFar: "#2a8a7a", weedMid: "#2fa06a", weedNear: "#3cbb73", hold: "#1d6b53",
				snow: "#cfeff8", bub: "#bfeaf7", caustic: "#a6ecf8", page: "#04141f"
			},
			light: {
				surf: "#e8f8fc", beam: "#ffffff", mid: "#57bcd6", deep: "#1a7fa0", floor: "#0d5a7d",
band1: "#ffffff", band2: "#9fdfef", bed: "#0b4a66", wreck: "#0a5b7d",
				glow: "#ffffff", body: "#04364d", body2: "#0a5c79",
				bell: "#ffffff", rim: "#0d6a86", edge: "#ffffff", core: "#0d6a86", ten: "#0e6f8c", jg: "#ffffff",
				// Светлая схема: тот же порядок тонов, но пастельнее — вода на светлом
// фоне съедает насыщенность, и тёмный оттенок здесь тонул бы.
fish: [
	{ deep: "#3f93b0", mid: "#6fbcd3", belly: "#e6f7fb", edge: "#ffffff" },
	{ deep: "#4a7fb0", mid: "#7ba5cd", belly: "#eaf3fc", edge: "#ffffff" },
	{ deep: "#8b7fbd", mid: "#aca1d6", belly: "#efe9fb", edge: "#ffffff" },
	{ deep: "#b8742f", mid: "#d99a52", belly: "#fdf0da", edge: "#ffffff" },
	{ deep: "#3fa880", mid: "#71c9a5", belly: "#e3f8ee", edge: "#ffffff" },
	{ deep: "#5f96cf", mid: "#8fb8e2", belly: "#e6f0fb", edge: "#ffffff" },
	{ deep: "#c96a52", mid: "#e79b81", belly: "#fdece2", edge: "#ffffff" },
	{ deep: "#d6a54a", mid: "#ecc484", belly: "#fdf3e0", edge: "#ffffff" }
],
weedFar: "#6fbfb2", weedMid: "#3fa882", weedNear: "#228a64", hold: "#1d6a4f",
				snow: "#ffffff", bub: "#ffffff", caustic: "#ffffff", page: "#0b6a8a"
			}
		};

		/** Токены темы: интерфейс становится стеклом, сквозь которое видно океан. */
		function buildTokens(light) {
			return {
				"--dsw-alias-bg-base": light ? "rgba(214,241,247,0.50)" : "rgba(3,16,26,0.42)",
				"--dsw-alias-bg-layer-1": light ? "rgba(255,255,255,0.76)" : "rgba(9,32,45,0.74)",
				"--dsw-alias-bg-layer-2": light ? "rgba(243,252,253,0.82)" : "rgba(11,40,55,0.80)",
				"--dsw-alias-bg-overlay": light ? "rgba(255,255,255,0.94)" : "rgba(6,26,38,0.94)",
				"--dsw-alias-border-l1": light ? "rgba(11,90,110,0.16)" : "rgba(154,230,244,0.14)",
				"--dsw-alias-border-l2": light ? "rgba(11,90,110,0.30)" : "rgba(154,230,244,0.28)",
				"--dsw-alias-brand-primary": light ? "#0d8ea8" : "#54d3e2",
				"--dsw-alias-label-primary": light ? "#06303d" : "#e8f8fc",
				"--dsw-alias-label-secondary": light ? "#2b6a7a" : "#9cc3d0",
				"--dsw-alias-state-error-primary": light ? "#c0392b" : "#ff7a70",
				"--dsw-alias-state-success-primary": light ? "#1c8a58" : "#4ade80",
				"--dsw-alias-state-warn-primary": light ? "#b8800f" : "#fbbf24",
				"--dsw-specific-sidebar-fill": light ? "rgba(255,255,255,0.55)" : "rgba(5,22,34,0.52)"
			};
		}

		/** Анимации сцены. Всё это CSS внутри SVG-фона, а не JS: движется сам браузер. */
		var SCENE_STYLE =
			"<style>" +
			"@keyframes ln{from{transform:translateX(-400px)}to{transform:translateX(2000px)}}" +
// Второй ход, справа налево. Направление задаёт анимация, а не зеркало
// тела: раньше анимация была одна, а поворот выбирался отдельно, и
// половина тел ехала мордой в одну сторону, а задом в другую.
"@keyframes lnr{from{transform:translateX(2000px)}to{transform:translateX(-400px)}}" +
			"@keyframes sh{from{transform:translateX(-30px)}to{transform:translateX(30px)}}" +
			// Хвост качается вокруг места, где он прирос к телу.
"@keyframes tw{from{transform:rotate(-9deg)}to{transform:rotate(11deg)}}" +
// Плавник — вокруг основания. Точку опоры задаёт fill-box: у SVG по
// умолчанию transform-origin считается от центра viewBox, и без этого
// плавник улетел бы из кадра вместо того, чтобы качнуться.
"@keyframes fd{from{transform:rotate(-5deg)}to{transform:rotate(6deg)}}" +
// Усы-бородка качаются вокруг места выхода изо рта, а не вокруг
// начала координат: иначе нить отрывалась бы от головы.
"@keyframes br{from{transform:rotate(-7deg)}to{transform:rotate(8deg)}}" +
// Бибка удильщика и конёк: оба качаются вокруг своей точки опоры.
"@keyframes lu{from{transform:rotate(-5deg)}to{transform:rotate(6deg)}}" +
"@keyframes sw{from{transform:rotate(-3deg)}to{transform:rotate(3deg)}}" +
// Коралл качается медленнее и слабее водоросли: он жёстче и тяжелее.
"@keyframes wv{from{transform:rotate(-1.6deg)}to{transform:rotate(1.6deg)}}" +
// Крен корпуса: им читается смена курса. Вложен внутрь animateMotion
// отдельной группой — на саму animateMotion его вешать нельзя, CSS-
// перемещение перебило бы движение по пути.
"@keyframes swr{from{transform:rotate(-2.6deg)}to{transform:rotate(2.6deg)}}" +
// Гребок ластами: две ласты в противофазе, как ножницы. Ось поворота —
// пятка, поэтому носок машет, а пятка стоит на месте.
// Зеркальная дорожка: та же траектория справа налево, для водолаза,
// который идёт в другую сторону. Без неё он ехал задом наперёд.
"@keyframes bb{from{transform:translateY(-9px)}to{transform:translateY(9px)}}" +
			"@keyframes tn{from{transform:rotate(-5deg)}to{transform:rotate(5deg)}}" +
			"@keyframes wf{from{transform:scaleY(.82)}to{transform:scaleY(1.12)}}" +
			"@keyframes wv{from{transform:rotate(-5deg)}to{transform:rotate(5deg)}}" +
			"@keyframes wv2{from{transform:rotate(-15deg)}to{transform:rotate(15deg)}}" +
			// Длина хода блика разная у каждого: своя передаётся через --dx, иначе
// эллипсы разного размера возвращались бы с разных краёв кадра.
// ВОДОЛАЗ. Виден примерно половину цикла, остальное за краем кадра:
// момент появления не должен попадать в поле зрения.
// Пузыри от регулятора: поднимаются вдоль тела и гаснут, отсюда шлейф.
			"@keyframes cz{from{transform:translateX(0)}to{transform:translateX(700px)}}" +
			"@keyframes sn{from{transform:translate(0,-40px)}to{transform:translate(-70px,940px)}}" +
			"@keyframes bk{from{transform:translateY(980px)}to{transform:translateY(-90px)}}" +
			"@keyframes bw{from{transform:translateX(-15px)}to{transform:translateX(15px)}}" +
// Пузырь расширяется на подъёме, иначе у поверхности он мельче, чем у дна,
// и до неё доходит незаметно.
"@keyframes bg{from{transform:scale(0.5)}to{transform:scale(1.7)}}" +
// Вспышка у поверхности. Пузырь выходит на неё на 0,916 хода (980 из
// 1070 единиц), и у вспышки тот же период и та же задержка, поэтому
// совпадение точное, а не примерное.
"@keyframes bs{0%,88%{opacity:0;transform:scale(0.2)}92%{opacity:0.5;transform:scale(0.7)}100%{opacity:0;transform:scale(1.6)}}" +
			"@keyframes jp{from{transform:scale(1,1)}to{transform:scale(.87,1.15)}}" +
			"@keyframes jw{from{transform:rotate(-7deg) scale(.97)}to{transform:rotate(7deg) scale(1.04)}}" +
			// Дрейф по глубине. Вложен внутрь движения отдельной группой: у группы
			// с атрибутом transform своя анимация перебила бы само горизонтальное
			// движение, и медуза стояла бы на месте.
			"@keyframes jd{from{transform:translateY(-30px)}to{transform:translateY(30px)}}" +
			".ln{animation:ln linear infinite}" +
".lnr{animation:lnr linear infinite}" +
			// Плоскости глубины. Чем ниже, тем темнее силуэт, мягче контур и
			// гуще тень под телом. Тень и есть объём: без неё силуэт читается
			// как наклейка, а не как тело в воде.
			".pl0{filter:brightness(1.08)}" +
			".pl1{filter:brightness(0.93)}" +
			".pl2{filter:brightness(0.79)}" +
			".pl3{filter:brightness(0.64) blur(0.5px) drop-shadow(0 1px 1.5px rgba(2,20,30,0.45))}" +
			".pl4{filter:brightness(0.49) blur(1.1px) drop-shadow(0 1.6px 2.4px rgba(2,20,30,0.6))}" +
			".sh{animation:sh ease-in-out infinite alternate}" +
".tw{animation:tw ease-in-out infinite alternate;transform-box:fill-box;transform-origin:100% 50%}" +
".fd{animation:fd ease-in-out infinite alternate;transform-box:fill-box;transform-origin:50% 100%}" +
".br{animation:br ease-in-out infinite alternate;transform-box:fill-box;transform-origin:0% 50%}" +
".lu{animation:lu ease-in-out infinite alternate;transform-box:fill-box;transform-origin:100% 100%}" +
".sw{animation:sw ease-in-out infinite alternate;transform-box:fill-box;transform-origin:50% 0%}" +
".wv{animation:wv ease-in-out infinite alternate;transform-box:fill-box;transform-origin:50% 100%}" +
".swr{animation:swr ease-in-out infinite alternate;transform-box:fill-box;transform-origin:50% 50%}" +
			".bb{animation:bb ease-in-out infinite alternate}" +
			".tn{animation:tn ease-in-out infinite alternate}" +
			".wf{animation:wf ease-in-out infinite alternate}" +
			".wv{animation:wv ease-in-out infinite alternate}" +
			".wv2{animation:wv2 ease-in-out infinite alternate}" +
			".dp{animation:dp linear infinite}" +
			".cz{fill:none;stroke-width:2.2;stroke-linecap:round;animation:cz linear infinite}" +
			".sn{animation:sn linear infinite}" +
			".bk{animation:bk linear infinite}" +
".bg{animation:bg linear infinite}" +
".bs{animation:bs linear infinite}" +
			".bw{animation:bw ease-in-out infinite alternate}" +
			".jp{animation:jp ease-in-out infinite alternate}" +
			".jd{animation:jd ease-in-out infinite alternate}" +
			".jw{animation:jw ease-in-out infinite alternate}" +
			"</style>";

		/**
		 * Точка на квадратичной кривой Безье — осевая линия лопасти.
		 * @param {number} t - параметр 0..1.
		 * @param {number} ang - начальный угол отхода от основания.
		 * @param {number} len - длина лопасти.
		 * @param {number} bend - изгиб, радианы.
		 * @returns {[number, number]} точка.
		 */
		function spine(t, ang, len, bend) {
			var mt = 1 - t;
			var c1x = Math.cos(ang) * len * 0.45;
			var c1y = Math.sin(ang) * len * 0.45;
			var c2x = Math.cos(ang + bend) * len;
			var c2y = Math.sin(ang + bend) * len;
			return [2 * mt * t * c1x + t * t * c2x, 2 * mt * t * c1y + t * t * c2y];
		}

		/**
		 * Направление касательной осевой линии: по нему строится сужение лопасти.
		 * @param {number} t - параметр 0..1.
		 * @param {number} ang - начальный угол.
		 * @param {number} len - длина.
		 * @param {number} bend - изгиб.
		 * @returns {number} угол в радианах.
		 */
		function spineTan(t, ang, len, bend) {
			var e = 0.02;
			var a = spine(t - e < 0 ? 0 : t - e, ang, len, bend);
			var b = spine(t + e > 1 ? 1 : t + e, ang, len, bend);
			var dx = b[0] - a[0];
			var dy = b[1] - a[1];
			if (dx === 0 && dy === 0) return ang;
			return Math.atan2(dy, dx);
		}

		/**
		 * Лопасть: полоса вдоль осевой линии, сужающаяся к вершине.
		 *
		 * Именно сужение отличает лист от палки: у палки ширина постоянна, и глаз
		 * читает её как жёсткий стержень.
		 * @param {number} t0 - начало участка.
		 * @param {number} t1 - конец участка.
		 * @param {number} ang - начальный угол.
		 * @param {number} len - длина.
		 * @param {number} bend - изгиб.
		 * @param {number} w - полуширина у основания.
		 * @param {number} n - число сегментов.
		 * @returns {string} путь SVG.
		 */
		function blade(t0, t1, ang, len, bend, w, n) {
			var L = [];
			var R = [];
			var hwTip = 0;
			for (var i = 0; i <= n; i++) {
				var k = i / n;
				var t = t0 + (t1 - t0) * k;
				var p = spine(t, ang, len, bend);
				var ta = spineTan(t, ang, len, bend);
				var nx = -Math.sin(ta);
				var ny = Math.cos(ta);
				var hw = w * (0.22 + 0.78 * Math.sin(Math.PI * Math.pow(k, 0.55)) * (1 - k * 0.25));
				if (i === n) hwTip = hw;
				L.push(round(p[0] + nx * hw) + " " + round(p[1] + ny * hw));
				R.push(round(p[0] - nx * hw) + " " + round(p[1] - ny * hw));
			}
			return "M" + L.join("L") + "A" + round(hwTip) + " " + round(hwTip) + " 0 0 1 " + R[n] + "L" + R.slice(0, n).reverse().join("L") + "Z";
		}

		/**
 * Плавные хвосты и плавники.
 *
 * Каждый силуэт — набор путей в `<defs>`, на сцене стоит только `<use>`.
 * Геометрия намеренно без острых углов: треугольные плавники и клинообразные
 * хвосты в поле из полусотни тел читались как шипы, а не как вода. Хвост —
 * гладкий серп, плавник — дуга, лопасть кита — плавный размах крыла.
 *
 * @param {object} C - цвета схемы.
 * @param {string} body - цвет силуэта.
 * @param {string} body2 - цвет светлых участков.
 * @param {string} e - цвет канта.
 * @returns {string} содержимое `<defs>`.
 */
function buildDefs(C) {
	var b = C.body;
	var b2 = C.body2;
	var e = C.edge;
	// Собственный цвет обломка. Раньше он был заведён в схеме, но набор
	// его не использовал: корпус заливался цветом тела, почти тем же,
	// что и дно, и тонул вместе с ним в одну тёмную массу.
	var w = C.wreck;
	// Палитра каждого вида рыбы: FA, FB, FC, FD.
	var F = C.fish;
	// Горловые складки синего кита: девять штрихов от подбородка назад,
	// расходящихся веером по брюху. Строятся циклом, а не выписаны руками.
	var pleats = "";
	for (var pk = 0; pk < 9; pk++) {
		var off = pk * 2.4;
		pleats += "<path d='M" + round(184 - pk * 2.4) + " " + round(1 + off * 0.16) +
			"C" + round(132 - pk * 7) + " " + round(15 + off) + " " + round(60 - pk * 11) + " " +
			round(19 + off * 1.15) + " " + round(-50 - pk * 5) + " " + round(5 + off * 0.55) +
			"' fill='none' stroke='" + C.rim + "' stroke-width='1.1' stroke-opacity='.26'/>";
	}

		/**
		 * Ветвящаяся ветвь коралла.
		 *
		 * Коралл строится рекурсией, а не выписывается путями: ветвь делится
		 * на две, каждая из них — ещё на две, и так четыре уровня. Лёгкий изгиб
		 * не даёт ветви стать прямой палкой, круглая шапка обводки даёт
		 * округлый кончик, а острый стык читался бы шипом.
		 *
		 * @param {number} x - начало.
		 * @param {number} y - начало.
		 * @param {number} a - направление, радианы.
		 * @param {number} len - длина ветви.
		 * @param {number} wid - толщина обводки.
		 * @param {number} lv - уровень.
		 * @param {number} lvMax - последний уровень.
		 * @param {number} spread - размах ветвления.
		 * @param {string} col - цвет обводки.
		 * @returns {string} набор путей.
		 */
		function limb(x, y, a, len, wid, lv, lvMax, spread, col) {
			if (lv > lvMax) return "";
			var x2 = x + Math.cos(a) * len;
			var y2 = y + Math.sin(a) * len;
			var mx = (x + x2) / 2 + Math.cos(a + 1.57) * len * 0.16;
			var my = (y + y2) / 2 + Math.sin(a + 1.57) * len * 0.16;
			var out =
				"<path d='M" + round(x) + " " + round(y) + "Q" + round(mx) + " " + round(my) +
					" " + round(x2) + " " + round(y2) + "' fill='none' stroke='" + col +
					"' stroke-width='" + round(wid) + "' stroke-opacity='" +
					round(Math.max(0.5, 1 - lv * 0.11)) + "' stroke-linecap='round'/>";
			// Своё дрожание, а не rnd(): та функция объявлена локально в другой
			// части и сюда не видна. И не Math.random: набор силуэтов должен
			// собираться одинаково при каждом вызове, иначе от перерисовки темы
			// кораллы меняли бы форму на ровном месте. Хеш от координат ветви —
			// величина детерминированная, но разная в каждой точке.
			var j1 = Math.sin(x * 12.9898 + y * 78.233 + a * 37.719 + lv * 4.117) * 43758.5453;
			var j2 = Math.sin(x * 39.3468 + y * 11.135 + a * 83.155 + lv * 7.913) * 24634.6345;
			j1 -= Math.floor(j1);
			j2 -= Math.floor(j2);
			var nl = len * (0.7 + j1 * 0.1);
			var nw = wid * 0.66;
			out += limb(x2, y2, a - spread - j2 * spread * 0.5, nl, nw, lv + 1, lvMax, spread, col);
			out += limb(x2, y2, a + spread + j1 * spread * 0.5, nl, nw, lv + 1, lvMax, spread, col);
			if (lv < lvMax - 1) out += limb(x2, y2, a + (j2 - 0.5) * 0.34, nl * 1.08, nw * 1.06, lv + 1, lvMax, spread, col);
			return out;
		}

	/**
	 * Ласта с осью поворота в пятке.
	 *
	 * Ось важна: при повороте от центра носок и пятка идут по дуге, и
	 * ласта отрывается от ноги. От пятки машет только носок, а пятка
	 * стоит на месте.
	 *
	 * @param {string} d - контур ласты.
	 * @param {string} cls - класс анимации.
	 * @param {number} dur - период гребка, секунды.
	 * @param {number} del - сдвиг фазы, секунды.
	 * @returns {string} фрагмент SVG.
	 */
	function fin(d, cls, dur, del) {
		return "<g class='" + cls + "' style='animation-duration:" + round(dur) +
			"s;animation-delay:-" + round(del) + "s'>" +
			"<path d='" + d + "' fill='" + C.body + "'/></g>";
	}

	return (
		// ── кораллы и скалы ──
		// Коралл строится рекурсией функцией limb выше: ветвь делится на две,
		// каждая из них — ещё на две, и так четыре уровня. Отличие коралла от
		// лопасти водоросли именно в структуре, а не в декоре. Округлый
		// кончик даёт круглая шапка обводки, а не острый стык.
		//
		// Три рода, как на листах: толстый вилчатый куст, тонкие рога,
		// пышный веер. Различаются числом уровней, толщиной и размахом.
		// ── затонувший корабль ──
		// Собран заново: набор был съеден чисткой, а ссылки на него остались.
		// Два с пустым набором — это пустой рисунок без единой ошибки.
		"<g id='WS' fill='" + w + "' stroke='" + e + "' stroke-width='1' stroke-opacity='.45'>" +
		"<path d='M-200 -4C-192 -24 -150 -36 -96 -38L84 -38C132 -36 168 -26 186 -10C192 -6 192 4 184 6L-190 6C-198 6 -204 2 -200 -4Z'/>" +
		"<path d='M-40 -38L-33 -60L36 -60L45 -38Z'/>" +
		"<path d='M-142 -38L-134 -53L-96 -53L-91 -38Z'/>" +
		"<path d='M-2.5 -60L-1 -200L2 -200L3.5 -60Z'/>" +
		"<path d='M-62.5 -53L-61 -150L-58.5 -150L-57.5 -53Z'/>" +
		"<path d='M-55 -104L55 -104L55 -98L-55 -98Z'/>" +
		"<path d='M-42 -130L42 -130L42 -125L-42 -125Z'/>" +
		"<path d='M-30 -80L30 -80L30 -76L-30 -76Z'/>" +
		"<path d='M-34 -112L34 -112L34 -107L-34 -107Z'/>" +
		"<path d='M-22 -142L22 -142L22 -138L-22 -138Z'/>" +
		"<path d='M-50 -88L50 -88L50 -84L-50 -84Z'/>" +
		"<path d='M-18 -166L18 -166L18 -162L-18 -162Z'/>" +
		"<path d='M-1 -196L-58 -146M-1 -196L58 -146M0 -150L-61 -58M0 -150L62 -56' fill='none' stroke='" + w + "' stroke-width='1.2' stroke-opacity='.75'/>" +
		"<path d='M186 -8C208 -15 232 -20 256 -18C234 -10 212 -2 190 4Z'/>" +
		"<path d='M214 -13L214 -9L254 -17L254 -18Z'/>" +
		"</g>" +
		"<g id='CO1'>" + limb(0, 0, -1.5708, 58, 15, 0, 3, 0.52, C.hold) + "<ellipse rx='16' ry='7' fill='" + C.hold + "' fill-opacity='.9'/></g>" +
		"<g id='CO2'>" + limb(0, 0, -1.5708, 70, 8, 0, 4, 0.42, C.hold) + "<ellipse rx='11' ry='5' fill='" + C.hold + "' fill-opacity='.9'/></g>" +
		"<g id='CO3'>" + limb(0, 0, -1.5708, 48, 10, 0, 3, 0.92, C.hold) + "<ellipse rx='13' ry='6' fill='" + C.hold + "' fill-opacity='.9'/></g>" +
		// окружность была семьдесят процентов высоты тела и сливалась с ним
		// в одно пятно. Между головой и корпусом — выступ затылка, иначе
		// они и дальше читались бы слитно.

		// Скалы: пологие вершины, срезанные бока, углы скруглены.
		"<g id='RK1' fill='" + C.bed + "'>" +
			"<path d='M-190 0C-180 -34 -140 -58 -92 -64C-56 -68 -34 -52 -6 -46C24 -40 44 -52 74 -56C110 -61 148 -48 186 -12C192 -6 192 0 186 0Z'/>" +
			"<path d='M-70 -64C-52 -96 -18 -110 20 -106C46 -103 62 -90 74 -56C44 -52 24 -40 -6 -46C-34 -52 -56 -68 -92 -64Z' fill='" + C.mid + "' fill-opacity='.5'/>" +
		"</g>" +
		"<g id='RK2' fill='" + C.deep + "'>" +
			"<path d='M-240 0C-228 -28 -180 -48 -120 -52C-70 -55 -40 -40 0 -36C48 -31 84 -44 130 -48C172 -51 210 -36 236 -10C240 -5 240 0 236 0Z'/>" +
		"</g>" +

		// ДОГОВОРЁННОСТЬ: во всех силуэтах нос в +x, хвост в −x.
	// смотреть в +x по ходу движения. У мелкой рыбы это даёт
	// `rotate="auto"`, у крупных тел — знак зеркала, выбранный из той же
	// переменной, что и класс анимации хода.
	//
	// ДОГОВОРЁННОСТЬ: во всех силуэтах нос в +x, хвост в −x. Тело обязано
	// смотреть в +x по ходу движения. У мелкой рыбы это даёт
	// `rotate="auto"`, у крупных тел — знак зеркала, выбранный из той же
	// переменной, что и класс анимации хода.
	//
	// ── рыбы ──
	// ТЕНЬ ВНУТРИ НАБОРА, а не фильтром на особи. Фильтр `drop-shadow` на
	// ста семидесяти анимируемых элементах дорого стоит, а тень в наборе
	// рисуется вместе с телом бесплатно: набор общий на вид, и добавление
	// тени увеличивает его на восемь путей, а не на двести элементов в сцене.
	// Тень — тёмная копия силуэта, сдвинутая вниз-вправо: под водой это не
	// отброшенный контур, а затемнение снизу. Сильная и смещённая тень
	// нарисовала бы второй силуэт.
	//
	// Углы скруглены намеренно. На листе референса у плавников острые
	// вершины, но вы просили без острых углов, и в поле из полутора сотни тел
	// такие вершины читались бы как помехи, а не как рыба.
	//
	// Часть видов в полосу: в референсе это вторая половина пёстрости
	// наравне с цветом. Хвост (tw) вращается вокруг места крепления,
	// спинной плавник (fd) — вокруг основания, усы (br) — вокруг выхода
	// изо рта. Фаза у всех особей вида общая: набор один на всех.
		// Вытянутая с акульим хвостом. Самый частый силуэт на листе.
		"<g id='FA'>" +
		"<g transform='translate(1.6,2.6)' fill='" + C.bed + "' fill-opacity='0.4' stroke='none'>" +
			"<path d='M17 0C17 4.6 9 6.6 1 6.6C-7 6.6 -14 3.8 -17 0C-14 -3.8 -7 -6.6 1 -6.6C9 -6.6 17 -4.6 17 0Z'/>" +
			"<path d='M-16 0C-20 -3 -25 -7 -32 -11.5C-27 -5 -27 5 -32 11.5C-25 7 -20 3 -16 0Z'/>" +
			"<path d='M-3 -6.2C-2 -10.4 1 -13.4 5.4 -14.4C4 -10 8.4 -12 9.4 -7.6C6 -6.2 1 -6.2 -3 -6.2Z'/>" +
			"<path d='M2 6C1 9.4 2.4 12.4 6 14C5 10.4 8 11.4 9 8C6 6 4 6 2 6Z'/>" +
		// Глаз: на всех листах референса он есть у каждой рыбы, и на
		// двадцати пикселях это единственное, что делает рыбу живой.
		// Одноцветный и без блика: блик стоил бы ещё один элемент,
		// а на таком размере его не видно.
		"<circle fill='" + F[0].edge + "' fill-opacity='.92' cx='10' cy='-1.5' r='2.4'/>" +
		"<circle fill='" + F[0].deep + "' cx='10' cy='-1.5' r='1'/>" +
		"</g>" +
		"<path d='M17 0C17 4.6 9 6.6 1 6.6C-7 6.6 -14 3.8 -17 0C-14 -3.8 -7 -6.6 1 -6.6C9 -6.6 17 -4.6 17 0Z' fill='" + F[0].deep + "'/>" +
		"<path d='M-15 -0.4C-14 -3.6 -7 -6.2 1 -6.2C7 -6.2 14 -3.6 16 -0.4C7 -2.4 -7 -2.4 -15 -0.4Z' fill='" + F[0].deep + "' fill-opacity='.85'/>" +
		"<path d='M-15 0C-14 3.6 -7 6.2 1 6.2C7 6.2 14 3.6 16 0C7 2.4 -7 2.4 -15 0Z' fill='" + F[0].belly + "' fill-opacity='.52'/>" +
		"<path d='M6.5 -11C7.9 -5 7.9 5 6.5 11' fill='none' stroke='" + F[0].belly + "' stroke-width='1.6' stroke-opacity='.38' stroke-linecap='round'/>" +
		"<path d='M1 -11C2.4 -5 2.4 5 1 11' fill='none' stroke='" + F[0].belly + "' stroke-width='1.4' stroke-opacity='.38' stroke-linecap='round'/>" +
		"<path d='M17 0C17 4.6 9 6.6 1 6.6C-7 6.6 -14 3.8 -17 0C-14 -3.8 -7 -6.6 1 -6.6C9 -6.6 17 -4.6 17 0Z' fill='none' stroke='" + C.body + "' stroke-width='2.2' stroke-opacity='.6'/>" + 
			"<path d='M17 0C17 4.6 9 6.6 1 6.6C-7 6.6 -14 3.8 -17 0C-14 -3.8 -7 -6.6 1 -6.6C9 -6.6 17 -4.6 17 0Z' fill='none' stroke='" + F[0].edge + "' stroke-width='.9' stroke-opacity='.45'/>" +
		"<g class='tw'>" +
			"<path d='M-16 0C-20 -3 -25 -7 -32 -11.5C-27 -5 -27 5 -32 11.5C-25 7 -20 3 -16 0Z' fill='" + F[0].mid + "' stroke='" + F[0].edge + "' stroke-width='1' stroke-opacity='.42'/>" +
		"</g>" +
		"<g class='fd'>" +
			"<path d='M-3 -6.2C-2 -10.4 1 -13.4 5.4 -14.4C4 -10 8.4 -12 9.4 -7.6C6 -6.2 1 -6.2 -3 -6.2Z' fill='" + F[0].mid + "' stroke='" + F[0].edge + "' stroke-width='1' stroke-opacity='.42'/>" +
			"<path d='M2 6C1 9.4 2.4 12.4 6 14C5 10.4 8 11.4 9 8C6 6 4 6 2 6Z' fill='" + F[0].mid + "' stroke='" + F[0].edge + "' stroke-width='1' stroke-opacity='.42'/>" +
		"</g>" +
		"</g>" +
		// Толстая круглая, хвост-веер, в полосу.
		"<g id='FB'>" +
		"<g transform='translate(1.6,2.6)' fill='" + C.bed + "' fill-opacity='0.4' stroke='none'>" +
			"<path d='M16 0C16 8 10 13 3 13C-4 13 -9 8.5 -9 0C-9 -8.5 -4 -13 3 -13C10 -13 16 -8 16 0Z'/>" +
			"<path d='M-8 0C-13 -4 -19 -7.4 -26 -9.4C-22 -4 -22 4 -26 9.4C-19 7.4 -13 4 -8 0Z'/>" +
			"<path d='M-2 -12.2C-1 -17 2 -20 6 -21C4 -16 8.4 -18 9.4 -12.6C6 -11 1 -12.2 -2 -12.2Z'/>" +
			"<path d='M-2 12.4C-1 16.4 1 19 4 19.4C5 16 8 13 9 10.6C6 12 1 12.6 -2 12.4Z'/>" +
		// Глаз: на всех листах референса он есть у каждой рыбы, и на
		// двадцати пикселях это единственное, что делает рыбу живой.
		// Одноцветный и без блика: блик стоил бы ещё один элемент,
		// а на таком размере его не видно.
		"<circle fill='" + F[1].edge + "' fill-opacity='.92' cx='9' cy='-3' r='3'/>" +
		"<circle fill='" + F[1].deep + "' cx='9' cy='-3' r='1.3'/>" +
		"</g>" +
		"<path d='M16 0C16 8 10 13 3 13C-4 13 -9 8.5 -9 0C-9 -8.5 -4 -13 3 -13C10 -13 16 -8 16 0Z' fill='" + F[1].deep + "'/>" +
		"<path d='M-8.5 -1C-6.5 -8.6 3 -12 11 -5.8C5 -8.4 -3 -8.6 -8.5 -1Z' fill='" + F[1].deep + "' fill-opacity='.85'/>" +
		"<path d='M-8.5 1C-6.5 8.6 3 12 11 5.8C5 8.4 -3 8.6 -8.5 1Z' fill='" + F[1].belly + "' fill-opacity='.52'/>" +
		"<path d='M5 -11C6.4 -5 6.4 5 5 11' fill='none' stroke='" + F[1].belly + "' stroke-width='1.9' stroke-opacity='.38' stroke-linecap='round'/>" +
		"<path d='M-1 -11C0.3999999999999999 -5 0.3999999999999999 5 -1 11' fill='none' stroke='" + F[1].belly + "' stroke-width='1.7' stroke-opacity='.38' stroke-linecap='round'/>" +
		"<path d='M16 0C16 8 10 13 3 13C-4 13 -9 8.5 -9 0C-9 -8.5 -4 -13 3 -13C10 -13 16 -8 16 0Z' fill='none' stroke='" + C.body + "' stroke-width='2.2' stroke-opacity='.6'/>" + 
			"<path d='M16 0C16 8 10 13 3 13C-4 13 -9 8.5 -9 0C-9 -8.5 -4 -13 3 -13C10 -13 16 -8 16 0Z' fill='none' stroke='" + F[1].edge + "' stroke-width='.9' stroke-opacity='.45'/>" +
		"<g class='tw'>" +
			"<path d='M-8 0C-13 -4 -19 -7.4 -26 -9.4C-22 -4 -22 4 -26 9.4C-19 7.4 -13 4 -8 0Z' fill='" + F[1].mid + "' stroke='" + F[1].edge + "' stroke-width='1' stroke-opacity='.42'/>" +
		"</g>" +
		"<g class='fd'>" +
			"<path d='M-2 -12.2C-1 -17 2 -20 6 -21C4 -16 8.4 -18 9.4 -12.6C6 -11 1 -12.2 -2 -12.2Z' fill='" + F[1].mid + "' stroke='" + F[1].edge + "' stroke-width='1' stroke-opacity='.42'/>" +
			"<path d='M-2 12.4C-1 16.4 1 19 4 19.4C5 16 8 13 9 10.6C6 12 1 12.6 -2 12.4Z' fill='" + F[1].mid + "' stroke='" + F[1].edge + "' stroke-width='1' stroke-opacity='.42'/>" +
		"</g>" +
		"</g>" +
		// Высокая, плавники уходят назад нитями.
		"<g id='FC'>" +
		"<g transform='translate(1.6,2.6)' fill='" + C.bed + "' fill-opacity='0.4' stroke='none'>" +
			"<path d='M15 0C15 7 8 10 0 10C-8 10 -14 6 -15 0C-14 -6 -8 -10 0 -10C8 -10 15 -7 15 0Z'/>" +
			"<path d='M-14 0C-18 -3 -23 -6.4 -29 -8.4C-24 -3 -24 3 -29 8.4C-23 6.4 -18 3 -14 0Z'/>" +
			"<path d='M-2 -9.4C-5 -18 -12 -26 -21 -30C-12 -24.5 -7.5 -20 -4.4 -14.2C-2 -18.6 0.6 -22.6 4.4 -25.6C1 -20.4 1.4 -15 2.4 -9.4Z'/>" +
			"<path d='M-2 9.4C-4 17 -8 23 -14 27C-8 23.4 -4.6 20 -2.6 15.6C-1 19 0.4 22 2.4 24.4C1 20 1.4 15 2.4 9.4Z'/>" +
		// Глаз: на всех листах референса он есть у каждой рыбы, и на
		// двадцати пикселях это единственное, что делает рыбу живой.
		// Одноцветный и без блика: блик стоил бы ещё один элемент,
		// а на таком размере его не видно.
		"<circle fill='" + F[2].edge + "' fill-opacity='.92' cx='8' cy='-2' r='2.8'/>" +
		"<circle fill='" + F[2].deep + "' cx='8' cy='-2' r='1.2'/>" +
		"</g>" +
		"<path d='M15 0C15 7 8 10 0 10C-8 10 -14 6 -15 0C-14 -6 -8 -10 0 -10C8 -10 15 -7 15 0Z' fill='" + F[2].deep + "'/>" +
		"<path d='M-13.5 -1C-11 -6.6 -5 -9.6 0 -9.6C5 -9.6 11 -6.6 14 -1C7 -4 -7 -4 -13.5 -1Z' fill='" + F[2].deep + "' fill-opacity='.85'/>" +
		"<path d='M-13.5 1C-11 6.6 -5 9.6 0 9.6C5 9.6 11 6.6 14 1C7 4 -7 4 -13.5 1Z' fill='" + F[2].belly + "' fill-opacity='.52'/>" +
		"<path d='M15 0C15 7 8 10 0 10C-8 10 -14 6 -15 0C-14 -6 -8 -10 0 -10C8 -10 15 -7 15 0Z' fill='none' stroke='" + C.body + "' stroke-width='2.2' stroke-opacity='.6'/>" + 
			"<path d='M15 0C15 7 8 10 0 10C-8 10 -14 6 -15 0C-14 -6 -8 -10 0 -10C8 -10 15 -7 15 0Z' fill='none' stroke='" + F[2].edge + "' stroke-width='.9' stroke-opacity='.45'/>" +
		"<g class='tw'>" +
			"<path d='M-14 0C-18 -3 -23 -6.4 -29 -8.4C-24 -3 -24 3 -29 8.4C-23 6.4 -18 3 -14 0Z' fill='" + F[2].mid + "' stroke='" + F[2].edge + "' stroke-width='1' stroke-opacity='.42'/>" +
		"</g>" +
		"<g class='fd'>" +
			"<path d='M-2 -9.4C-5 -18 -12 -26 -21 -30C-12 -24.5 -7.5 -20 -4.4 -14.2C-2 -18.6 0.6 -22.6 4.4 -25.6C1 -20.4 1.4 -15 2.4 -9.4Z' fill='" + F[2].mid + "' stroke='" + F[2].edge + "' stroke-width='1' stroke-opacity='.42'/>" +
			"<path d='M-2 9.4C-4 17 -8 23 -14 27C-8 23.4 -4.6 20 -2.6 15.6C-1 19 0.4 22 2.4 24.4C1 20 1.4 15 2.4 9.4Z' fill='" + F[2].mid + "' stroke='" + F[2].edge + "' stroke-width='1' stroke-opacity='.42'/>" +
		"</g>" +
		"</g>" +
		// Саблезуб: длинный рострум и высокий серповидный хвост.
		"<g id='FD'>" +
		"<g transform='translate(1.6,2.6)' fill='" + C.bed + "' fill-opacity='0.4' stroke='none'>" +
		"<path d='M11 -1.4C19 -2.2 29 -2.6 39 -2.2C29 -1.4 19 -0.6 11 0.4Z'/>" +
			"<path d='M12 0C12 5 6 7.5 0 7.5C-7 7.5 -13 4.5 -14 0C-13 -4.5 -7 -7.5 0 -7.5C6 -7.5 12 -5 12 0Z'/>" +
			"<path d='M-13 0C-18 -4 -24 -8.4 -32 -12.4C-26 -5 -26 5 -32 12.4C-24 8.4 -18 4 -13 0Z'/>" +
			"<path d='M-4 -7C-3 -12.4 0 -16.4 4.4 -18.4C2 -13.4 6 -14.4 7 -10C4 -7.2 0 -7 -4 -7Z'/>" +
			"<path d='M2 7C1 10.4 2.4 13.4 6 15C5 11.4 8 12.4 9 9C6 7 4 7 2 7Z'/>" +
		// Глаз: на всех листах референса он есть у каждой рыбы, и на
		// двадцати пикселях это единственное, что делает рыбу живой.
		// Одноцветный и без блика: блик стоил бы ещё один элемент,
		// а на таком размере его не видно.
		"<circle fill='" + F[3].edge + "' fill-opacity='.92' cx='7' cy='-1.5' r='2.3'/>" +
		"<circle fill='" + F[3].deep + "' cx='7' cy='-1.5' r='1'/>" +
		"</g>" +
		"<path d='M12 0C12 5 6 7.5 0 7.5C-7 7.5 -13 4.5 -14 0C-13 -4.5 -7 -7.5 0 -7.5C6 -7.5 12 -5 12 0Z' fill='" + F[3].deep + "'/>" +
		"<path d='M11 -1.4C19 -2.2 29 -2.6 39 -2.2C29 -1.4 19 -0.6 11 0.4Z' fill='" + F[3].deep + "'/>" +
		"<path d='M-13 -0.4C-12 -4 -6.5 -7 0 -7C6 -7 11.5 -4 13 -0.4C6 -2.6 -6 -2.6 -13 -0.4Z' fill='" + F[3].deep + "' fill-opacity='.85'/>" +
		"<path d='M-13 0C-12 4 -6.5 7 0 7C6 7 11.5 4 13 0C6 2.6 -6 2.6 -13 0Z' fill='" + F[3].belly + "' fill-opacity='.52'/>" +
		"<path d='M12 0C12 5 6 7.5 0 7.5C-7 7.5 -13 4.5 -14 0C-13 -4.5 -7 -7.5 0 -7.5C6 -7.5 12 -5 12 0Z' fill='none' stroke='" + C.body + "' stroke-width='2.2' stroke-opacity='.6'/>" + 
			"<path d='M12 0C12 5 6 7.5 0 7.5C-7 7.5 -13 4.5 -14 0C-13 -4.5 -7 -7.5 0 -7.5C6 -7.5 12 -5 12 0Z' fill='none' stroke='" + F[3].edge + "' stroke-width='.9' stroke-opacity='.45'/>" +
		"<g class='tw'>" +
			"<path d='M-13 0C-18 -4 -24 -8.4 -32 -12.4C-26 -5 -26 5 -32 12.4C-24 8.4 -18 4 -13 0Z' fill='" + F[3].mid + "' stroke='" + F[3].edge + "' stroke-width='1' stroke-opacity='.42'/>" +
		"</g>" +
		"<g class='fd'>" +
			"<path d='M-4 -7C-3 -12.4 0 -16.4 4.4 -18.4C2 -13.4 6 -14.4 7 -10C4 -7.2 0 -7 -4 -7Z' fill='" + F[3].mid + "' stroke='" + F[3].edge + "' stroke-width='1' stroke-opacity='.42'/>" +
			"<path d='M2 7C1 10.4 2.4 13.4 6 15C5 11.4 8 12.4 9 9C6 7 4 7 2 7Z' fill='" + F[3].mid + "' stroke='" + F[3].edge + "' stroke-width='1' stroke-opacity='.42'/>" +
		"</g>" +
		"<g class='br'>" +
			"<path d='M11 1.4C18 6 26 14 31 24C28 14 22 5 14 -0.4C13 0 12 0.8 11 1.4ZM12 2.4C17 8 22 15 24 22C23 14 19 6.6 13 1.4Z' fill='" + F[3].deep + "' stroke='none'/>" +
		"</g>" +
		"</g>" +
		// Угорь: лента, маленькая голова, хвост в точку.
		"<g id='FE'>" +
		"<g transform='translate(1.6,2.6)' fill='" + C.bed + "' fill-opacity='0.4' stroke='none'>" +
			"<path d='M15 0C15 3.4 7 4.8 1 4.8C-11 4.8 -30 4 -45 2.6C-53 1.8 -58 1 -61 0C-58 -1 -53 -1.8 -45 -2.6C-30 -4 -11 -4.8 1 -4.8C7 -4.8 15 -3.4 15 0Z'/>" +
			"<path d='M-59 0C-64 -1.6 -70 -2.6 -76 -3C-71 -1.4 -71 1.4 -76 3C-70 2.6 -64 1.6 -59 0Z'/>" +
			"<path d='M-6 -4.4C-5 -8 -2 -10.4 1 -11C0 -7.4 3 -8.4 4 -5C2 -4.4 -2 -4.4 -6 -4.4Z'/>" +
		// Глаз: на всех листах референса он есть у каждой рыбы, и на
		// двадцати пикселях это единственное, что делает рыбу живой.
		// Одноцветный и без блика: блик стоил бы ещё один элемент,
		// а на таком размере его не видно.
		"<circle fill='" + F[4].edge + "' fill-opacity='.92' cx='10' cy='-1' r='1.8'/>" +
		"<circle fill='" + F[4].deep + "' cx='10' cy='-1' r='0.8'/>" +
		"</g>" +
		"<path d='M15 0C15 3.4 7 4.8 1 4.8C-11 4.8 -30 4 -45 2.6C-53 1.8 -58 1 -61 0C-58 -1 -53 -1.8 -45 -2.6C-30 -4 -11 -4.8 1 -4.8C7 -4.8 15 -3.4 15 0Z' fill='" + F[4].deep + "'/>" +
		"<path d='M-59 -0.4C-50 -2.4 -28 -4.4 1 -4.4C7 -4.4 14 -3 -14 -3C-30 -3 -50 -1.4 -59 -0.4Z' fill='" + F[4].deep + "' fill-opacity='.85'/>" +
		"<path d='M-59 0.4C-50 2.4 -28 4.4 1 4.4C7 4.4 14 3 14 3C-30 3 -50 1.4 -59 0.4Z' fill='" + F[4].belly + "' fill-opacity='.52'/>" +
		"<path d='M15 0C15 3.4 7 4.8 1 4.8C-11 4.8 -30 4 -45 2.6C-53 1.8 -58 1 -61 0C-58 -1 -53 -1.8 -45 -2.6C-30 -4 -11 -4.8 1 -4.8C7 -4.8 15 -3.4 15 0Z' fill='none' stroke='" + C.body + "' stroke-width='2.2' stroke-opacity='.6'/>" + 
			"<path d='M15 0C15 3.4 7 4.8 1 4.8C-11 4.8 -30 4 -45 2.6C-53 1.8 -58 1 -61 0C-58 -1 -53 -1.8 -45 -2.6C-30 -4 -11 -4.8 1 -4.8C7 -4.8 15 -3.4 15 0Z' fill='none' stroke='" + F[4].edge + "' stroke-width='.9' stroke-opacity='.45'/>" +
		"<g class='tw'>" +
			"<path d='M-59 0C-64 -1.6 -70 -2.6 -76 -3C-71 -1.4 -71 1.4 -76 3C-70 2.6 -64 1.6 -59 0Z' fill='" + F[4].mid + "' stroke='" + F[4].edge + "' stroke-width='1' stroke-opacity='.42'/>" +
		"</g>" +
		"<g class='fd'>" +
			"<path d='M-6 -4.4C-5 -8 -2 -10.4 1 -11C0 -7.4 3 -8.4 4 -5C2 -4.4 -2 -4.4 -6 -4.4Z' fill='" + F[4].mid + "' stroke='" + F[4].edge + "' stroke-width='1' stroke-opacity='.42'/>" +
		"</g>" +
		"</g>" +
		// С усами-бородкой: нити свисают изо рта.
		"<g id='FF'>" +
		"<g transform='translate(1.6,2.6)' fill='" + C.bed + "' fill-opacity='0.4' stroke='none'>" +
			"<path d='M16 0C16 4.6 9 6.6 1 6.6C-7 6.6 -14 3.8 -16 0C-14 -3.8 -7 -6.6 1 -6.6C9 -6.6 16 -4.6 16 0Z'/>" +
			"<path d='M-15 0C-19 -3 -24 -6.4 -31 -9.4C-26 -4 -26 4 -31 9.4C-24 6.4 -19 3 -15 0Z'/>" +
			"<path d='M-3 -6.2C-2 -10.4 1 -13 5 -14C4 -9.6 8 -11.6 9 -7.4C6 -6 1 -6.2 -3 -6.2Z'/>" +
			"<path d='M2 6C1 9.4 2.4 12 6 13.4C5 10 8 11 9 8C6 6 4 6 2 6Z'/>" +
		// Глаз: на всех листах референса он есть у каждой рыбы, и на
		// двадцати пикселях это единственное, что делает рыбу живой.
		// Одноцветный и без блика: блик стоил бы ещё один элемент,
		// а на таком размере его не видно.
		"<circle fill='" + F[5].edge + "' fill-opacity='.92' cx='9' cy='-1.5' r='2.4'/>" +
		"<circle fill='" + F[5].deep + "' cx='9' cy='-1.5' r='1'/>" +
		"</g>" +
		"<path d='M16 0C16 4.6 9 6.6 1 6.6C-7 6.6 -14 3.8 -16 0C-14 -3.8 -7 -6.6 1 -6.6C9 -6.6 16 -4.6 16 0Z' fill='" + F[5].deep + "'/>" +
		"<path d='M-15 -0.4C-14 -3.8 -7 -6.4 1 -6.4C7 -6.4 14 -3.8 16 -0.4C7 -2.4 -7 -2.4 -15 -0.4Z' fill='" + F[5].deep + "' fill-opacity='.85'/>" +
		"<path d='M-15 0C-14 3.8 -7 6.4 1 6.4C7 6.4 14 3.8 16 0C7 2.4 -7 2.4 -15 0Z' fill='" + F[5].belly + "' fill-opacity='.52'/>" +
		"<path d='M5 -11C6.4 -5 6.4 5 5 11' fill='none' stroke='" + F[5].belly + "' stroke-width='1.6' stroke-opacity='.38' stroke-linecap='round'/>" +
		"<path d='M16 0C16 4.6 9 6.6 1 6.6C-7 6.6 -14 3.8 -16 0C-14 -3.8 -7 -6.6 1 -6.6C9 -6.6 16 -4.6 16 0Z' fill='none' stroke='" + C.body + "' stroke-width='2.2' stroke-opacity='.6'/>" + 
			"<path d='M16 0C16 4.6 9 6.6 1 6.6C-7 6.6 -14 3.8 -16 0C-14 -3.8 -7 -6.6 1 -6.6C9 -6.6 16 -4.6 16 0Z' fill='none' stroke='" + F[5].edge + "' stroke-width='.9' stroke-opacity='.45'/>" +
		"<g class='tw'>" +
			"<path d='M-15 0C-19 -3 -24 -6.4 -31 -9.4C-26 -4 -26 4 -31 9.4C-24 6.4 -19 3 -15 0Z' fill='" + F[5].mid + "' stroke='" + F[5].edge + "' stroke-width='1' stroke-opacity='.42'/>" +
		"</g>" +
		"<g class='fd'>" +
			"<path d='M-3 -6.2C-2 -10.4 1 -13 5 -14C4 -9.6 8 -11.6 9 -7.4C6 -6 1 -6.2 -3 -6.2Z' fill='" + F[5].mid + "' stroke='" + F[5].edge + "' stroke-width='1' stroke-opacity='.42'/>" +
			"<path d='M2 6C1 9.4 2.4 12 6 13.4C5 10 8 11 9 8C6 6 4 6 2 6Z' fill='" + F[5].mid + "' stroke='" + F[5].edge + "' stroke-width='1' stroke-opacity='.42'/>" +
		"</g>" +
		"<g class='br'>" +
			"<path d='M15 0.8C19 2.8 22.6 6 25 10C23 6 20 2.4 16 -0.4C15.6 -0.1 15.3 0.3 15 0.8Z M15 1.9C17.8 3.9 20.4 6.4 22.2 9.4C21.4 6 19.2 3.6 15.7 1.5Z' fill='" + F[5].deep + "' stroke='none'/>" +
		"</g>" +
		"</g>" +
		// Рыба-ангел с хвостом-крюком: тело круглое, хвост загибается вбок.
		"<g id='FG'>" +
		"<g transform='translate(1.6,2.6)' fill='" + C.bed + "' fill-opacity='0.4' stroke='none'>" +
			"<path d='M18 0C18 11 10 18 0 18C-10 18 -17 11 -17 0C-17 -11 -10 -18 0 -18C10 -18 18 -11 18 0Z'/>" +
			"<path d='M-16 0C-25 -8 -35 -6 -40 2C-45 10 -40 20 -31 20C-25 20 -22 15 -25 11C-28 7 -33 9 -33 13C-33 16 -29 17 -27 14C-27 18 -32 20 -35 15C-38 9 -32 4 -26 6C-21 8 -19 4 -16 0Z'/>" +
			"<path d='M-4 -16.5C-3 -22 0 -25 4 -25C3 -21 6.4 -22 6.4 -18C4 -16.4 0 -16.5 -4 -16.5Z'/>" +
			"<path d='M-2 17.4C-3 22 -0.6 25 3 24C5 21 7 17 8 13C5 15 0 16.6 -2 17.4Z'/>" +
		// Глаз: на всех листах референса он есть у каждой рыбы, и на
		// двадцати пикселях это единственное, что делает рыбу живой.
		// Одноцветный и без блика: блик стоил бы ещё один элемент,
		// а на таком размере его не видно.
		"<circle fill='" + F[6].edge + "' fill-opacity='.92' cx='10' cy='-5' r='3.2'/>" +
		"<circle fill='" + F[6].deep + "' cx='10' cy='-5' r='1.3'/>" +
		"</g>" +
		"<path d='M18 0C18 11 10 18 0 18C-10 18 -17 11 -17 0C-17 -11 -10 -18 0 -18C10 -18 18 -11 18 0Z' fill='" + F[6].deep + "'/>" +
		"<path d='M-15 -1C-13 -10 1 -16 14 -9C7 -12 -5 -12 -15 -1Z' fill='" + F[6].deep + "' fill-opacity='.85'/>" +
		"<path d='M-15 1C-13 10 1 16 14 9C7 12 -5 12 -15 1Z' fill='" + F[6].belly + "' fill-opacity='.52'/>" +
		"<path d='M18 0C18 11 10 18 0 18C-10 18 -17 11 -17 0C-17 -11 -10 -18 0 -18C10 -18 18 -11 18 0Z' fill='none' stroke='" + C.body + "' stroke-width='2.2' stroke-opacity='.6'/>" + 
			"<path d='M18 0C18 11 10 18 0 18C-10 18 -17 11 -17 0C-17 -11 -10 -18 0 -18C10 -18 18 -11 18 0Z' fill='none' stroke='" + F[6].edge + "' stroke-width='.9' stroke-opacity='.45'/>" +
		"<g class='tw'>" +
			"<path d='M-16 0C-25 -8 -35 -6 -40 2C-45 10 -40 20 -31 20C-25 20 -22 15 -25 11C-28 7 -33 9 -33 13C-33 16 -29 17 -27 14C-27 18 -32 20 -35 15C-38 9 -32 4 -26 6C-21 8 -19 4 -16 0Z' fill='" + F[6].mid + "' stroke='" + F[6].edge + "' stroke-width='1' stroke-opacity='.42'/>" +
		"</g>" +
		"<g class='fd'>" +
			"<path d='M-4 -16.5C-3 -22 0 -25 4 -25C3 -21 6.4 -22 6.4 -18C4 -16.4 0 -16.5 -4 -16.5Z' fill='" + F[6].mid + "' stroke='" + F[6].edge + "' stroke-width='1' stroke-opacity='.42'/>" +
			"<path d='M-2 17.4C-3 22 -0.6 25 3 24C5 21 7 17 8 13C5 15 0 16.6 -2 17.4Z' fill='" + F[6].mid + "' stroke='" + F[6].edge + "' stroke-width='1' stroke-opacity='.42'/>" +
		"</g>" +
		"</g>" +
		
		// ── акулы ──
		// Классический силуэт: длинное тело, острая морда, большие треугольные
		// грудные плавники, высокий спинной, серповидный хвост с вытянутой
		// верхней лопастью. Прежняя была плоским горбатым силуэтом.
		"<g id='SA' fill='" + b + "' stroke='" + e + "' stroke-width='1' stroke-opacity='.42'>" +
		"<path d='M120 0C100 -16 50 -26 0 -20C-30 -16 -56 -8 -70 0C-56 8 -30 16 0 20C50 26 100 16 120 0Z'/>" +
		"<path d='M-10 -20C-6 -46 6 -66 20 -74C28 -56 34 -36 34 -18Z'/>" +
		"<path d='M32 12C36 24 44 32 54 36C48 24 40 16 32 8Z'/>" +
		"<path d='M-24 13C-24 22 -20 28 -13 31C-9 23 -7 18 -9 12Z'/>" +
		"<path d='M-68 0C-84 -6 -100 -22 -108 -42C-101 -23 -93 -7 -85 0C-93 7 -101 23 -108 42C-100 22 -84 6 -68 0Z'/>" +
		"<path d='M44 -14L44 -4M36 -17L36 -7M28 -19L28 -9' fill='none' stroke='" + b2 + "' stroke-width='1.3' stroke-opacity='.5'/>" +
		"</g>" +
		"<g id='SB' fill='" + b + "' stroke='" + e + "' stroke-width='1' stroke-opacity='.42'>" +
		"<path d='M-26 0C-14 -13 4 -15 20 -8C28 -5 32 -2 33 0C32 2 28 5 20 8C4 15 -14 13 -26 0Z'/>" +
		"<path d='M24 -5C30 -16 36 -21 42 -22C48 -22 54 -16 58 -5Z'/>" +
		"<path d='M-25 0C-32 -7 -40 -13 -47 -16C-51 -8 -51 8 -47 16C-40 13 -32 7 -25 0Z'/>" +
		"<path d='M-4 -13C1 -20 6 -24 11 -25C16 -22 20 -18 23 -12Z'/>" +
		"</g>" +
		// ── киты ──
		// Три листа с одиночными силуэтами: косатка, горбатый, синий. Прежние
		// три кита были одним общим силуэтом, отличавшимся только размером, и
		// в воде читались как три одинаковых ковра.
		//
		// У всех трёх та же тень, что у мелкой рыбы: тёмная копия, сдвинутая
		// вниз-вправо. Киты крупные, и тень на них читается как объём.
		//
		// НАС В +x, КАК И У ВСЕГО ОСТАЛЬНОГО.
		// Тело обтекаемое, пропорция семь к одному, самое толстое в
		// передней трети. Спинной плавник крошечный и у самой кормы.
		"<g id='WA' fill='" + b + "' stroke='" + e + "' stroke-width='1' stroke-opacity='.42'>" +
		"<g transform='translate(3,5)' fill='" + C.bed + "' fill-opacity='.4' stroke='none'>" +
			"<path d='M196 0C168 -18 108 -26 34 -24C-6 -23 -48 -17 -74 -8C-82 -3 -82 3 -74 8C-48 17 -6 23 34 24C108 26 168 18 196 0Z'/>" +
			"<path d='M-56 -22C-55 -31 -51 -37 -45 -39C-43 -33 -42 -28 -42 -22Z'/>" +
			"<path d='M74 24C79 42 88 55 100 61C95 42 87 30 80 18Z'/>" +
			"<path d='M-74 0C-88 -7 -100 -24 -106 -43C-100 -24 -91 -8 -84 0C-91 8 -100 24 -106 43C-100 24 -88 7 -74 0Z'/>" +
		"</g>" +
		"<path d='M196 0C168 -18 108 -26 34 -24C-6 -23 -48 -17 -74 -8C-82 -3 -82 3 -74 8C-48 17 -6 23 34 24C108 26 168 18 196 0Z'/>" +
		"<path d='M-56 -22C-55 -31 -51 -37 -45 -39C-43 -33 -42 -28 -42 -22Z'/>" +
		"<path d='M74 24C79 42 88 55 100 61C95 42 87 30 80 18Z'/>" +
		"<path d='M-74 0C-88 -7 -100 -24 -106 -43C-100 -24 -91 -8 -84 0C-91 8 -100 24 -106 43C-100 24 -88 7 -74 0Z'/>" +
		// ГОРЛОВЫЕ СКЛАДКИ — главный признак вида. Идут от подбородка назад
		// по всему брюху и расходятся веером. Три штриха на листе не читались,
		// здесь их девять, и они строятся циклом, а не выписаны руками.
		pleats +
		"<circle fill='" + C.rim + "' fill-opacity='.6' cx='152' cy='-6' r='7'/>" +
		"<circle fill='" + C.rim + "' fill-opacity='.85' cx='152' cy='-6' r='2.6'/>" +
		"</g>" +
		"<g id='WB' fill='" + b + "' stroke='" + e + "' stroke-width='1' stroke-opacity='.42'>" +
		"<g transform='translate(3,5)' fill='" + C.bed + "' fill-opacity='.4' stroke='none'>" +
			"<path d='M130 0C104 -30 44 -46 -30 -40C-60 -37 -86 -20 -100 0C-86 20 -60 37 -30 40C44 46 104 30 130 0Z'/>" +
			"<path d='M56 30C70 70 96 104 130 120C118 82 92 50 68 26Z'/>" +
			"<path d='M-98 0C-112 -12 -126 -34 -136 -58C-126 -34 -114 -12 -106 0C-114 12 -126 34 -136 58C-126 34 -112 12 -98 0Z'/>" +
		"</g>" +
		"<path d='M130 0C104 -30 44 -46 -30 -40C-60 -37 -86 -20 -100 0C-86 20 -60 37 -30 40C44 46 104 30 130 0Z'/>" +
		"<path d='M56 30C70 70 96 104 130 120C118 82 92 50 68 26Z'/>" +
		"<path d='M-44 -38C-40 -50 -34 -58 -26 -60C-24 -52 -22 -44 -22 -36Z'/>" +
		"<path d='M-98 0C-112 -12 -126 -34 -136 -58C-126 -34 -114 -12 -106 0C-114 12 -126 34 -136 58C-126 34 -112 12 -98 0Z'/>" +
		"<g fill='" + b + "'>" +
			"<circle cx='104' cy='-14' r='5'/><circle cx='88' cy='-21' r='5.5'/>" +
			"<circle cx='70' cy='-27' r='5.5'/><circle cx='52' cy='-32' r='5'/>" +
			"<circle cx='34' cy='-35' r='4.5'/>" +
		"</g>" +
		"<path d='M116 8C92 26 46 36 -12 36M100 11C78 27 38 35 -18 34' fill='none' stroke='" + C.rim + "' stroke-width='1.2' stroke-opacity='.3' stroke-linecap='round'/>" +
		"<circle fill='" + C.rim + "' fill-opacity='.75' cx='112' cy='-4' r='3'/>" +
		"</g>" +
		"<g id='WC' fill='" + b + "' stroke='" + e + "' stroke-width='1' stroke-opacity='.42'>" +
		"<g transform='translate(3,5)' fill='" + C.bed + "' fill-opacity='.4' stroke='none'>" +
			"<path d='M120 0C96 -26 40 -40 -30 -34C-56 -31 -78 -16 -92 0C-78 16 -56 31 -30 34C40 40 96 26 120 0Z'/>" +
			"<path d='M-6 -36C-6 -66 0 -90 12 -98C20 -76 24 -52 22 -34Z'/>" +
			"<path d='M46 28C52 50 66 66 84 74C76 50 62 34 52 22Z'/>" +
			"<path d='M-90 0C-104 -10 -118 -30 -128 -52C-118 -30 -106 -10 -98 0C-106 10 -118 30 -128 52C-118 30 -104 10 -90 0Z'/>" +
		"</g>" +
		"<path d='M120 0C96 -26 40 -40 -30 -34C-56 -31 -78 -16 -92 0C-78 16 -56 31 -30 34C40 40 96 26 120 0Z'/>" +
		"<path d='M-6 -36C-6 -66 0 -90 12 -98C20 -76 24 -52 22 -34Z'/>" +
		"<path d='M46 28C52 50 66 66 84 74C76 50 62 34 52 22Z'/>" +
		"<path d='M-90 0C-104 -10 -118 -30 -128 -52C-118 -30 -106 -10 -98 0C-106 10 -118 30 -128 52C-118 30 -104 10 -90 0Z'/>" +
		"<path d='M112 8C88 28 36 38 -24 32C-48 29 -68 18 -80 4C-62 24 -28 34 10 32C50 30 90 20 112 8Z' fill='" + b2 + "' fill-opacity='.5'/>" +
		"<ellipse fill='" + C.rim + "' fill-opacity='.8' cx='86' cy='-9' rx='9' ry='5.5'/>" +
		"<path d='M104 2C92 8 76 10 62 9' fill='none' stroke='" + C.rim + "' stroke-width='1.4' stroke-opacity='.45' stroke-linecap='round'/>" +
		"<circle fill='" + C.rim + "' fill-opacity='.85' cx='100' cy='-4' r='2.8'/>" +
		"</g>" +
		// ── дельфин и манта ──
		"<g id='DA' fill='" + b + "' stroke='" + e + "' stroke-width='1' stroke-opacity='.42'>" +
		"<path d='M28 0C24 -6 12 -9 0 -8C-10 -7 -18 -5 -23 -2C-27 -6 -31 -9 -34 -11C-33 -5 -32 5 -34 11C-31 9 -27 6 -23 2C-18 5 -10 7 0 8C12 9 24 6 28 0Z'/>" +
		"<path d='M24 -1.5C30 -2.2 36 -2.2 40 -2L40 2C36 2.2 30 2.2 24 1.5Z'/>" +
		"<path d='M-4 -7.5C-2 -13 0 -17 2.5 -19C5 -16.5 7.5 -12 9 -6.5Z'/>" +
		"<path d='M6 7C7.5 10 9.5 12 11.5 13C12.5 11 13 9 12.5 6.5Z'/></g>" +
		"<g id='RA' fill='" + b + "' stroke='" + e + "' stroke-width='1' stroke-opacity='.42'>" +
		"<path d='M64 0C50 -32 18 -50 -20 -46C-48 -43 -72 -20 -84 0C-72 20 -48 43 -20 46C18 50 50 32 64 0Z'/>" +
		"<path d='M52 0C40 -18 12 -30 -16 -26C-36 -23 -54 -12 -62 0C-54 12 -36 23 -16 26C12 30 40 18 52 0Z' fill='" + b2 + "' fill-opacity='.55'/>" +
		"<path d='M22 -13C27 -17 33 -17 37 -13M22 13C27 17 33 17 37 13' fill='none' stroke='" + b2 + "' stroke-width='2.4' stroke-opacity='.55' stroke-linecap='round'/>" +
		"<path d='M-80 0C-104 5 -128 4 -152 -3C-176 -10 -196 -6 -210 6' fill='none' stroke='" + b + "' stroke-width='4' stroke-linecap='round'/>" +
		"<path d='M-80 0C-104 5 -128 4 -152 -3C-176 -10 -196 -6 -210 6' fill='none' stroke='" + b + "' stroke-width='1.4' stroke-opacity='.5' stroke-linecap='round' transform='translate(0,-2)'/>" +
		"<path d='M-210 6C-216 2 -216 -6 -212 -12C-208 -5 -206 1 -206 6Z'/>" +
		"</g>" +
		// ── удильщик и морской конёк ──
		// Удильщик живёт у дна: круглое тело, огромная пасть с зубами и бибка
		// на тонком усиле. Свечение бибки — единственное тёплое пятно в
		// нижней части кадра, и благодаря ему дно читается как живое.
		"<g id='AN' fill='" + b + "' stroke='" + e + "' stroke-width='1' stroke-opacity='.42'>" +
		"<path d='M24 4C24 -12 8 -24 -10 -24C-28 -24 -40 -14 -42 -2C-44 8 -38 18 -26 22C-8 28 14 22 22 12Z'/>" +
		"<path d='M-40 -2C-30 5 -8 9 10 6C-4 14 -26 11 -38 4Z'/>" +
		"<path d='M-36 3L-33 8L-30 3L-27 9L-24 4L-21 9L-18 4L-15 8L-12 4L-9 7L-6 3L-3 6' fill='none' stroke='" + b + "' stroke-width='1.6' stroke-linecap='round'/>" +
		"<path d='M-40 -4C-50 -8 -58 -16 -62 -24C-60 -14 -58 -4 -62 6C-58 -2 -50 2 -40 4Z'/>" +
		"<path d='M-6 16C-10 27 -18 33 -28 35C-22 25 -16 19 -12 12Z'/>" +
		"<g class='lu'>" +
			"<path d='M-10 -22C-17 -38 -9 -52 3 -57' fill='none' stroke='" + b + "' stroke-width='1.8' stroke-linecap='round'/>" +
			"<circle fill='" + C.glow + "' fill-opacity='.85' cx='6' cy='-59' r='4.2'/>" +
			"<circle fill='" + C.bell + "' cx='6' cy='-59' r='1.8'/>" +
		"</g>" +
		"</g>" +
		// Конёк стоит вертикально: хвост завит в спираль, морда трубкой.
		"<g id='SE' fill='" + b + "' stroke='" + e + "' stroke-width='1' stroke-opacity='.42'>" +
		"<path d='M40 -20C36 -24 30 -25 25 -24C18 -30 8 -30 3 -24C-2 -18 -1 -10 -2 -4C-3 4 -6 12 -10 20C-14 28 -12 38 -4 42C4 46 12 40 12 32C12 25 6 22 2 25C-2 28 -1 34 3 35C5 35 6 33 5 32C7 33 8 36 6 39C3 42 -3 42 -6 38C-9 34 -7 28 -10 22C-14 14 -12 6 -11 -2C-10 -10 -8 -18 -2 -22C4 -26 14 -26 21 -20C24 -17 25 -12 22 -8C18 -4 12 -6 12 -12C12 -16 16 -18 20 -17Z'/>" +
		"<path d='M-8 -2C-16 -7 -23 -3 -25 6C-20 6 -13 4 -7 2Z'/>" +
		"<path d='M-6 -12C-2 -16 4 -16 8 -13M-7 -4C-2 -8 5 -8 10 -5M-8 4C-3 0 4 0 9 3' fill='none' stroke='" + b2 + "' stroke-width='1.5' stroke-opacity='.5' stroke-linecap='round'/>" +
		"<circle fill='" + b2 + "' fill-opacity='.7' cx='19' cy='-19' r='2.6'/>" +
		"</g>" +
		// ── нарвал, молот-акула, парусник, пила ──
		// Каждый узнаётся одной деталью: длинный бивень, Т-образная голова,
		// огромный парус, зубчатый нос. В толпе мелкой рыбы читается сразу.
		//
		// НАС В +x У ВСЕХ, КАК И У ОСТАЛЬНЫХ: тело смотрит в +x по ходу.
		"<g id='NA' fill='" + b + "' stroke='" + e + "' stroke-width='1' stroke-opacity='.42'>" +
		"<path d='M70 0C56 -22 20 -32 -20 -26C-40 -23 -56 -12 -64 0C-56 12 -40 23 -20 26C20 32 56 22 70 0Z'/>" +
		"<path d='M68 -2.4C92 -4.6 122 -5.4 156 -4.4C122 -2.6 92 -0.8 68 0.6Z'/>" +
		"<path d='M-62 0C-72 -8 -84 -20 -92 -34C-86 -18 -78 -6 -72 0C-78 6 -86 18 -92 34C-84 20 -72 8 -62 0Z'/>" +
		"<path d='M22 20C24 32 30 42 40 48C36 34 30 24 26 16Z'/>" +
		"<circle fill='" + b2 + "' fill-opacity='.7' cx='48' cy='-4' r='3'/>" +
		"</g>" +
		"<g id='HB' fill='" + b + "' stroke='" + e + "' stroke-width='1' stroke-opacity='.42'>" +
		"<path d='M36 0C30 -14 6 -22 -16 -18C-30 -15 -42 -8 -48 0C-42 8 -30 15 -16 18C6 22 30 14 36 0Z'/>" +
		"<path d='M-46 0C-56 -5 -66 -16 -72 -30C-67 -16 -61 -5 -56 0C-61 5 -67 16 -72 30C-66 16 -56 5 -46 0Z'/>" +
		"<path d='M-4 -18C-2 -32 4 -42 12 -46C18 -36 22 -26 22 -16Z'/>" +
		"<path d='M14 13C16 20 22 27 30 30C26 21 21 16 18 10Z'/>" +
		// ШЕЯ. Узкий стебель между корпусом и перекладиной: полувысота 10 при
		// корпусной 22. Без сужения перекладина растёт из тела встык и
		// остаётся плавником. С сужением сбоку читается Т.
		"<path d='M28 -7C36 -10 44 -11 50 -11L50 11C44 11 36 10 28 7Z'/>" +
		// ПЕРЕКЛАДИНА ПО ОБЕ СТОРОНЫ ОТ ОСИ, от -32 до +32, то есть выше
		// корпуса с запасом. Прежняя лежала от -30 до +12, то есть целиком
		// над осью, и читалась как второй плавник.
		"<path d='M48 -11C68 -21 98 -25 120 -21C132 -19 132 7 120 9C98 13 68 11 48 9C43 8 43 -10 48 -11Z'/>" +
		// Рот короткий и толстый, у молота длинного носа нет.
		"<path d='M42 3C50 8 58 7 63 1C57 -2 49 -2 42 0Z'/>" +
		// ГЛАЗА НА КОНЦАХ ПЕРЕКЛАДИНЫ, ВНУТРИ ЕЁ. Прежние стояли на -18 и
		// +16 при перекладине, доходившей вниз лишь до +12, — нижний глаз
		// висел в воде снаружи.
		"<circle fill='" + b2 + "' cx='121' cy='-16' r='3.4'/><circle fill='" + b2 + "' cx='121' cy='6' r='3.4'/>" +
		"<circle fill='" + e + "' fill-opacity='.75' cx='121' cy='-16' r='1.3'/><circle fill='" + e + "' fill-opacity='.75' cx='121' cy='6' r='1.3'/>" +
		"</g>" +
		"<g id='SF' fill='" + b + "' stroke='" + e + "' stroke-width='1' stroke-opacity='.42'>" +
		"<path d='M-20 -16C-14 -50 4 -78 26 -92C21 -62 23 -36 28 -14Z'/>" +
		"<path d='M60 0C46 -12 14 -18 -18 -14C-34 -12 -46 -6 -52 0C-46 6 -34 12 -18 14C14 18 46 12 60 0Z'/>" +
		"<path d='M58 -2.2C80 -3.6 104 -3.8 126 -2.8C104 -1.6 80 -0.8 58 0.8Z'/>" +
		"<path d='M-50 0C-60 -6 -70 -16 -76 -30C-71 -16 -65 -5 -60 0C-65 5 -71 16 -76 30C-70 16 -60 6 -50 0Z'/>" +
		"<path d='M10 12C12 24 18 34 28 40C24 26 18 18 14 8Z'/>" +
		"</g>" +
		"<g id='SW' fill='" + b + "' stroke='" + e + "' stroke-width='1' stroke-opacity='.42'>" +
		"<path d='M50 0C38 -14 8 -20 -16 -16C-30 -14 -42 -8 -46 0C-42 8 -30 14 -16 16C8 20 38 14 50 0Z'/>" +
		"<path d='M48 -3.4C72 -5 100 -5.6 130 -4.6L134 0L130 4.6C100 5.6 72 5 48 3.4Z'/>" +
		"<path d='M60 4.6L64 9L68 4.8M74 5.2L78 9.6L82 5.4M88 5.6L92 10L96 5.8M102 5.8L106 10.2L110 6M116 5.8L120 10L124 5.8' fill='none' stroke='" + b + "' stroke-width='1.6' stroke-opacity='.9' stroke-linecap='round'/>" +
		"<path d='M-44 0C-54 -5 -64 -16 -70 -30C-65 -16 -59 -5 -54 0C-59 5 -65 16 -70 30C-64 16 -54 5 -44 0Z'/>" +
		"<path d='M-2 -16C0 -30 6 -40 14 -44C20 -34 24 -24 24 -14Z'/>" +
		"<path d='M12 12C14 24 20 34 30 40C26 26 20 18 16 8Z'/>" +
		"</g>" +
		// ── дно: крабы и морские звёзды ──
		// Дно было пустым силуэтом рельефа и водорослей и читалось как фон.
		// С этими двумя оно читается как место, где что-то живёт. Звезда с
		// пятью округлыми лучами, а не острыми: раньше вы просили без острых
		// углов, и на дне острые лучи торчали бы как осколки.
		"<g id='CR' fill='" + b + "' stroke='" + e + "' stroke-width='1' stroke-opacity='.42'>" +
		"<path d='M-16 0C-16 -11 -7 -17 0 -17C7 -17 16 -11 16 0C16 10 8 16 0 16C-8 16 -16 10 -16 0Z'/>" +
		"<path d='M-13 -4C-22 -8 -28 -14 -30 -21' fill='none' stroke='" + b + "' stroke-width='2.4' stroke-opacity='.95' stroke-linecap='round'/>" +
		"<path d='M-14 2C-24 2 -30 0 -34 -4' fill='none' stroke='" + b + "' stroke-width='2.4' stroke-opacity='.95' stroke-linecap='round'/>" +
		"<path d='M-13 8C-21 12 -26 17 -27 23' fill='none' stroke='" + b + "' stroke-width='2.4' stroke-opacity='.95' stroke-linecap='round'/>" +
		"<path d='M13 -4C22 -8 28 -14 30 -21' fill='none' stroke='" + b + "' stroke-width='2.4' stroke-opacity='.95' stroke-linecap='round'/>" +
		"<path d='M14 2C24 2 30 0 34 -4' fill='none' stroke='" + b + "' stroke-width='2.4' stroke-opacity='.95' stroke-linecap='round'/>" +
		"<path d='M13 8C21 12 26 17 27 23' fill='none' stroke='" + b + "' stroke-width='2.4' stroke-opacity='.95' stroke-linecap='round'/>" +
		"<path d='M-18 -12C-27 -17 -33 -15 -33 -9C-33 -4 -28 -2 -23 -5C-26 -9 -24 -12 -18 -12Z'/>" +
		"<path d='M18 -12C27 -17 33 -15 33 -9C33 -4 28 -2 23 -5C26 -9 24 -12 18 -12Z'/>" +
		"<circle fill='" + b2 + "' fill-opacity='.6' cx='-6' cy='-6' r='2.2'/><circle fill='" + b2 + "' fill-opacity='.6' cx='6' cy='-6' r='2.2'/>" +
		"</g>" +
		"<g id='ST' fill='" + b + "' stroke='" + e + "' stroke-width='1' stroke-opacity='.42'>" +
		"<path d='M0 -7C2 -16 6 -21 10 -19C14 -17 12 -10 6 -4C12 -6 20 -8 22 -4C24 0 17 4 7 3C14 7 19 13 16 17C13 21 7 16 2 9C2 16 -1 22 -6 21C-11 20 -10 13 -6 5C-10 11 -17 15 -20 11C-23 7 -16 3 -8 2C-16 3 -23 -1 -22 -5C-21 -10 -13 -9 -4 -6C-10 -11 -13 -18 -10 -20C-7 -22 -3 -16 0 -7Z'/>" +
		"<path d='M0 -7C2 -16 6 -21 10 -19C14 -17 12 -10 6 -4C12 -6 20 -8 22 -4C24 0 17 4 7 3C14 7 19 13 16 17C13 21 7 16 2 9C2 16 -1 22 -6 21C-11 20 -10 13 -6 5C-10 11 -17 15 -20 11C-23 7 -16 3 -8 2C-16 3 -23 -1 -22 -5C-21 -10 -13 -9 -4 -6C-10 -11 -13 -18 -10 -20C-7 -22 -3 -16 0 -7Z' fill='none' stroke='" + e + "' stroke-width='1' stroke-opacity='.4'/>" +
		"</g>" +
		// ── моллюски ──
		"<g id='SQ' fill='" + b + "' stroke='" + e + "' stroke-width='1' stroke-opacity='.42'>" +
		"<path d='M28 0C18 -12 -8 -13 -26 -5C-33 -11 -39 -16 -42 -19C-42 -8 -40 8 -42 19C-39 16 -33 11 -26 5C-8 13 18 12 28 0Z'/>" +
		"<path d='M26 2C34 6 40 12 44 22' fill='none' stroke='" + b + "' stroke-width='2' stroke-linecap='round'/>" +
		"<path d='M26 0C36 2 44 6 52 4M26 -2C36 -4 44 -8 50 -12' fill='none' stroke='" + b + "' stroke-width='2.4' stroke-linecap='round'/></g>" +
		"<g id='OC' fill='" + b + "' stroke='" + e + "' stroke-width='1' stroke-opacity='.42'>" +
		"<ellipse cx='0' cy='-10' rx='24' ry='18'/>" +
		"<path d='M-14 -2C-26 6 -34 16 -38 26M-6 4C-12 16 -14 26 -12 32M2 6C2 18 4 26 8 33M10 4C14 16 20 24 26 30M18 0C28 8 36 16 42 24' fill='none' stroke='" + b + "' stroke-width='7' stroke-linecap='round'/></g>" +
		"<g id='SH' fill='" + b + "' stroke='" + e + "' stroke-width='1' stroke-opacity='.42'>" +
		"<path d='M-20 0C-20 -15 -11 -23 0 -23C11 -23 20 -15 20 0Z'/>" +
		"<path d='M0 -23L0 0M-10 -19L-6 0M-16 -11L-10 0M10 -19L6 0M16 -11L10 0' fill='none' stroke='" + b2 + "' stroke-width='1.2' stroke-opacity='.55'/></g>" +
		// ── медузы: три формы колокола ──
		"<g id='J'>" +
			"<ellipse rx='40' ry='34' fill='url(#jg)'/>" +
			"<path d='M-21 0A21 17 0 0 1 21 0Z' fill='" + C.bell + "' fill-opacity='.6'/>" +
			"<path d='M-21 0A21 17 0 0 1 21 0' fill='none' stroke='" + C.rim + "' stroke-opacity='.85' stroke-width='1.9'/>" +
			"<path d='M-21 0q5 5 10.5 0q5 5 10.5 0q5 5 10.5 0q5 5 10.5 0' fill='none' stroke='" + C.rim + "' stroke-opacity='.5' stroke-width='1.2'/>" +
			"<ellipse cx='0' cy='-2' rx='7' ry='4.5' fill='" + C.core + "' fill-opacity='.8'/>" +
			"</g>" +
		"<g id='JT'>" +
			"<g fill='none' stroke='" + C.ten + "' stroke-opacity='.85' stroke-width='2.2' stroke-linecap='round'>" +
			"<path d='M-9 0C-13 16 -6 28 -10 44'/><path d='M0 0C-2 20 3 32 0 52'/><path d='M9 0C13 16 6 28 10 44'/>" +
			"</g>" +
			"<g fill='none' stroke='" + C.ten + "' stroke-opacity='.5' stroke-width='1' stroke-linecap='round'>" +
			"<path d='M-16 1C-22 16 -15 26 -19 38'/><path d='M-4 1C-9 20 -2 34 -6 58'/><path d='M4 1C9 20 2 34 6 54'/>" +
			"<path d='M16 1C22 16 15 26 19 36'/><path d='M-20 2C-28 12 -24 20 -30 28'/><path d='M20 2C28 12 24 20 30 26'/>" +
			"</g></g>" +
		"<g id='JB'>" +
			"<ellipse rx='32' ry='28' fill='url(#jg)'/>" +
			"<path d='M-17 0A17 14 0 0 1 17 0Z' fill='" + C.bell + "' fill-opacity='.58'/>" +
			"<path d='M-17 0A17 14 0 0 1 17 0' fill='none' stroke='" + C.rim + "' stroke-opacity='.8' stroke-width='1.7'/>" +
			"<path d='M-17 0q4 4 8.5 0q4 4 8.5 0q4 4 8.5 0q4 4 8.5 0' fill='none' stroke='" + C.rim + "' stroke-opacity='.46' stroke-width='1.1'/>" +
			"</g>" +
		"<g id='JTB'>" +
			"<g fill='none' stroke='" + C.ten + "' stroke-opacity='.78' stroke-width='4.8' stroke-linecap='round'>" +
			"<path d='M-6 0C-10 12 -4 20 -7 30'/><path d='M0 0C-2 14 3 22 0 34'/><path d='M6 0C10 12 4 20 7 30'/>" +
			"</g>" +
			"<g fill='none' stroke='" + C.ten + "' stroke-opacity='.45' stroke-width='.9' stroke-linecap='round'>" +
			"<path d='M-13 1C-18 10 -13 16 -16 24'/><path d='M-3 1C-7 14 -2 22 -5 34'/><path d='M3 1C7 14 2 22 5 32'/><path d='M13 1C18 10 13 16 16 24'/>" +
			"</g></g>" +
		"<g id='JC'>" +
			"<ellipse rx='24' ry='21' fill='url(#jg)'/>" +
			"<path d='M-13 0A13 11 0 0 1 13 0Z' fill='" + C.bell + "' fill-opacity='.55'/>" +
			"<path d='M-13 0A13 11 0 0 1 13 0' fill='none' stroke='" + C.rim + "' stroke-opacity='.78' stroke-width='1.5'/>" +
			"<path d='M-13 0q2.6 5 5.2 0q2.6 5 5.2 0q2.6 5 5.2 0q2.6 5 5.2 0' fill='none' stroke='" + C.rim + "' stroke-opacity='.5' stroke-width='1.1'/>" +
			"</g>" +
		"<g id='JTC'>" +
			"<g fill='none' stroke='" + C.ten + "' stroke-opacity='.6' stroke-width='1' stroke-linecap='round'>" +
			"<path d='M-11 0C-15 7 -12 12 -14 18'/><path d='M-6 0C-8 8 -5 14 -7 22'/><path d='M0 0C0 9 1 16 0 26'/>" +
			"<path d='M6 0C8 8 5 14 7 22'/><path d='M11 0C15 7 12 12 14 18'/>" +
			"</g></g>"
	);
}

/**
		 * Собрать документ сцены.
		 *
		 * Три слоя глубины: 0–340 самый светлый, 340–620 средний, 620–900 темнота
		 * и дно. Глубину читают не формой, а светом: кусты и моллюски стоят в
		 * нижней трети, медузы и косяки — в верхней.
		 *
		 * Стая строится от головы: несколько шеренг вбок, ряды вниз, общее время
		 * перехода. Члены с разбросом по X — это не стая, это россыпь.
		 *
		 * @param {object} run - живое состояние темы.
		 * @returns {string} готовый документ SVG.
		 */
		function buildOcean(run) {
			var light = run.scheme === "light";
			var C = SCHEMES[light ? "light" : "dark"];
			var t = run.tint;
			var s = [];
			s.push("<svg xmlns='http://www.w3.org/2000/svg' xmlns:xlink='http://www.w3.org/1999/xlink' viewBox='0 0 1600 900' width='1600' height='900' preserveAspectRatio='xMidYMid slice'>");
			s.push("<defs>");
			s.push("<linearGradient id='w' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='" + C.surf + "'/><stop offset='.32' stop-color='" + C.mid + "'/><stop offset='.7' stop-color='" + C.deep + "'/><stop offset='1' stop-color='" + C.floor + "'/></linearGradient>");
			// Лучи в референсе отчётливо видны и идут далеко вглубь: подъём
			// прозрачности больше, а затухание растянуто до нижней трети кадра.
			// Вся строка: строковый литерал нельзя разбивать переносом.
			s.push("<linearGradient id='sg' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='" + C.beam + "' stop-opacity='0'/><stop offset='.14' stop-color='" + C.beam + "' stop-opacity='" + round(0.4 * t) + "'/><stop offset='.42' stop-color='" + C.beam + "' stop-opacity='" + round(0.19 * t) + "'/><stop offset='.82' stop-color='" + C.beam + "' stop-opacity='" + round(0.05 * t) + "'/><stop offset='1' stop-color='" + C.beam + "' stop-opacity='0'/></linearGradient>");
			s.push("<linearGradient id='fl' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='" + C.floor + "' stop-opacity='0'/><stop offset='1' stop-color='" + C.floor + "' stop-opacity='.45'/></linearGradient>");
			s.push("<radialGradient id='gl'><stop offset='0' stop-color='" + C.glow + "' stop-opacity='" + round(0.4 * t) + "'/><stop offset='1' stop-color='" + C.glow + "' stop-opacity='0'/></radialGradient>");
			// Тело медузы. Пик был 0,34 от t, то есть при ручке по умолчанию 0,8
		// в центре колокола стояло 0,27, к краю — ноль. На пятидесяти семи
		// пикселях от медузы оставался бледный контур, а стоит она в верхней
		// трети кадра, где вода светлее всего, и бледный голубой на светлом
		// голубом не читается. Полупрозрачность остаётся — это её суть, — но
		// форма теперь различима: плотный центр, окрашенный край.
		// Тёмный контур вокруг крупного силуэта. Два тёмных тела, наложенные
		// друг на друга, без контура дают одно пятно, и глаз читает не два
		// тела, а одно.
		//
		// Контур строится фильтром, а не обводкой на путях: заливку задаёт
		// группа набора, и на каждый путь обводка повесилась бы отдельно —
		// вышла бы сетка внутренних линий. Раздуваем альфу, заливаем её
		// тёмным, оставляем заливку внутри и кладём контур ПОД силуэт.
		//
		// Радиус 2,2 единицы на масштабе крупного тела даёт около двух
		// пикселей: хватает, чтобы два тела разошлись границей, и мало,
		// чтобы силуэт не раздулся в кляксу.
		s.push("<filter id='hl' x='-30%' y='-30%' width='160%' height='160%'><feMorphology in='SourceAlpha' operator='dilate' radius='2.2' result='d'/><feFlood flood-color='" + C.body + "' result='c'/><feComposite in='c' in2='d' operator='in' result='o'/><feMerge><feMergeNode in='o'/><feMergeNode in='SourceGraphic'/></feMerge></filter>");
		s.push("<radialGradient id='jg'><stop offset='0' stop-color='" + C.jg + "' stop-opacity='" + round(0.62 * t) + "'/><stop offset='.6' stop-color='" + C.jg + "' stop-opacity='" + round(0.3 * t) + "'/><stop offset='1' stop-color='" + C.jg + "' stop-opacity='.12'/></radialGradient>");
			s.push("<radialGradient id='sc' cx='.5' cy='.26' r='.6'><stop offset='0' stop-color='" + (light ? "#ffffff" : "#00202f") + "' stop-opacity='" + round(0.15 * t) + "'/><stop offset='1' stop-color='" + (light ? "#ffffff" : "#00202f") + "' stop-opacity='0'/></radialGradient>");
			s.push("<radialGradient id='vg' cx='.5' cy='.5' r='.8'><stop offset='.6' stop-color='" + C.deep + "' stop-opacity='0'/><stop offset='1' stop-color='" + C.deep + "' stop-opacity='.3'/></radialGradient>");
			s.push(SCENE_STYLE);
			s.push(buildDefs(C));
			s.push("<g id='SQ' fill='" + C.body + "'><path d='M28 0C18 -12 -8 -13 -26 -5L-40 -18L-36 0L-40 18L-26 5C-8 13 18 12 28 0Z'/><path d='M26 2C34 6 40 12 44 22' fill='none' stroke='" + C.body + "' stroke-width='2' stroke-linecap='round'/><path d='M26 0C36 2 44 6 52 4M26 -2C36 -4 44 -8 50 -12' fill='none' stroke='" + C.body + "' stroke-width='2.4' stroke-linecap='round'/></g>");
			s.push("<g id='OC' fill='" + C.body + "'><ellipse cx='0' cy='-10' rx='24' ry='18'/><path d='M-14 -2C-26 6 -34 16 -38 26M-6 4C-12 16 -14 26 -12 32M2 6C2 18 4 26 8 33M10 4C14 16 20 24 26 30M18 0C28 8 36 16 42 24' fill='none' stroke='" + C.body + "' stroke-width='7' stroke-linecap='round'/></g>");
			s.push("<g id='SH' fill='" + C.body + "'><path d='M-20 0C-20 -15 -11 -23 0 -23C11 -23 20 -15 20 0Z'/><path d='M0 -23L0 0M-10 -19L-6 0M-16 -11L-10 0M10 -19L6 0M16 -11L10 0' fill='none' stroke='" + C.body2 + "' stroke-width='1.2' stroke-opacity='.55'/></g>");
			s.push("</defs>");
						s.push("<rect width='1600' height='900' fill='url(#w)'/>");
			// Слои глубины: в референсе за рыбами видны полосы более светлой
			// воды с волнистым краем. Без них кадр читался как одно полотно.
			for (var bd = 0; bd < 2; bd++) {
				var by = 250 + bd * 150;
				var ba = 26 - bd * 7;
				var seg = 120;
				var dd = "M-120 " + by;
				for (var bi = 0; bi < 14; bi++) {
					dd += " q " + round(seg * 0.4) + " " + round((bi % 2 === 0 ? -ba : ba)) + " " + round(seg) + " 0";
				}
				dd += " L 1760 900 L -120 900 Z";
				s.push("<path d='" + dd + "' fill='" + (bd === 0 ? C.band1 : C.band2) + "' fill-opacity='" + round((0.3 - bd * 0.12) * t) + "'/>");
			}
			// Дно: холмистый силуэт с округлыми вершинами, без острых углов.
			var bed = "M-120 900 L-120 862";
			for (var hb = 0; hb < 9; hb++) {
				var hx = -120 + hb * 215;
				var hh = 806 + Math.sin(hb * 1.7) * 26 + (hb % 3) * 9;
				bed += " C" + round(hx + 70) + " " + round(hh) + " " + round(hx + 145) + " " + round(hh) + " " + round(hx + 215) + " 862";
			}
			bed += " L 1760 900 Z";
									s.push("<path d='" + bed + "' fill='" + C.bed + "'/>");
			// Скалы ставятся сразу за силуэтом дна, то есть ДО рыб: они стоят
			// дальше их по глубине, и на листе общей композиции так же — гряды
			// по краям кадра, рыба перед ними.
			for (var rk = 0; rk < 5; rk++) {
				var far = rk % 2 === 0;
				s.push("<g transform='translate(" + round(60 + rk * 320 + rnd() * 150) + ",900) scale(" +
					round((far ? 0.5 : 0.78) * (0.8 + rnd() * 0.5)) + ") rotate(" +
					round((rnd() - 0.5) * 5) + ")' opacity='" + round(far ? 0.45 : 0.7) + "'>" +
					"<use xlink:href='" + (far ? "#RK2" : "#RK1") + "'/></g>");
			}
			// Корабль стоит после силуэта дна — лежит на нём, а не тонет в нём.
			// Сведение на 13 градусов: нос приподнят, корма ушла в грунт. Ровно
			// лежащий корпус читался бы как ящик, а не как обломок.
			s.push("<g transform='translate(430,856) rotate(-13) scale(0.9)' opacity='0.96'><use xlink:href='#WS'/></g>");
			// Обломок корпуса поодаль — та же деталь, но мельче и бледнее, чтобы
			// читалась вторая глубина.
			s.push("<g transform='translate(1215,872) rotate(-5) scale(0.4)' opacity='0.55'><use xlink:href='#WS'/></g>");
			if (!run.enabled) {
				s.push("<rect width='1600' height='900' fill='url(#sc)'/><rect width='1600' height='900' fill='url(#vg)'/></svg>");
				return s.join("");
			}

			var seed = 20240611;
			function rnd() {
				seed = (seed * 1664525 + 1013904223) % 4294967296;
				return seed / 4294967296;
			}
			/**
			 * Прозрачность: середина кадра остаётся под текст, края видны целиком.
			 * @returns {number} прозрачность 0..1.
			 */
			function op(x, y) {
				var nx = Math.abs(x / 1600 - 0.5) * 2;
				var ny = Math.abs(y / 900 - 0.5) * 2;
				// Середина кадра приглушена под текст, но не вычеркнута: при 0,62
				// центр читался пустым, и живность казалась есть только по краям.
				return round(0.78 + 0.22 * Math.min(1, Math.max(Math.pow(nx, 1.6), Math.pow(ny, 1.7))));
			}
			/**
		 * Время перехода по кадру: чем больше тело и чем спокойнее вид, тем
		 * дольше.
		 *
		 * Ссылка 0,12 — эталонная мелкая рыба. Прежняя ссылка была 8, от
		 * старых масштабов, когда самая большая рыба имела r около 8. При
		 * нынешних 0,06–0,38 член степени давал 0,02–0,11, то есть почти
		 * постоянен, и размер на скорость не влиял вообще: быстрая рыба шла
		 * ровно так же, как медленная.
		 *
		 * @param {number} r - масштаб тела.
		 * @param {number} k - характерный множитель вида.
		 * @returns {number} секунды.
		 */
			function dur(r, k) {
				return round(20 * k * (1 + Math.pow(Math.max(0.03, r) / 0.12, 0.75) * 0.9));
			}
			// Счётчик дорожек одиночных тел.
			var bpN = 0;
			/**
			 * Тело в свободном плавании: своё время, своя дорожка, свой крен.
			 *
			 * Раньше движение было анимацией одного translateX, то есть тело
			 * пересекало кадр строго по горизонтали, на постоянной высоте.
			 * Теперь у него свой путь — волнистая линия, размах тем больше,
			 * чем крупнее тело, — и движение отдано animateMotion, как у косяка.
			 *
			 * Поворот по касательной НЕ включён, и это решение, а не недосмотр:
			 * при rotate="auto" тело, идущее справа налево, разворачивается на
			 * 180 градусов, и светлое брюхо косатки уезжает наверх. Направление
			 * задаёт зеркало — ровно то, на котором уже трижды ломалось
			 * «плывёт хвостом вперёд».
			 *
			 * Смена курса читается по крену: медленное колебание наклона
			 * корпуса, вложенное внутрь animateMotion отдельной группой. Чем
			 * крупнее тело, тем медленнее крен: у кита около двадцати секунд,
			 * у мелкой рыбы около восьми. Тот же закон, что и с ходом.
			 *
			 * @param {string} id - вид.
			 * @param {number} x - прежняя точка входа, ныне только для прозрачности.
			 * @param {number} y - высота дорожки.
			 * @param {number} r - масштаб тела.
			 * @param {number} delay - задержка, секунды.
			 * @param {number} dir - направление хода: 1 вправо, -1 влево.
			 * @param {number} k - характерный множитель вида.
			 * @returns {string} фрагмент SVG.
			 */
			function swim(id, x, y, r, delay, dir, k) {
				var waves = 2 + Math.floor(rnd() * 2);
				var amp = 24 + r * 190;
				var bid = "bp" + bpN++;
				var x0 = dir > 0 ? -400 : 2000;
				var bstep = 2400 / waves;
				var bd = "M" + x0 + " " + round(y);
				var up = 1;
				for (var wi = 0; wi < waves; wi++) {
					bd += " q " + round(bstep * 0.5) + " " + round(up * amp) + " " + round(bstep) + " 0";
					up = -up;
				}
				var big = Math.min(1, r / 0.4);
				return "<g opacity='" + op(x, y) + "'>" +
					"<defs><path id='" + bid + "' d='" + bd + "'/></defs>" +
					"<g>" +
						// Вдвое медленнее, и только здесь: `dur` считается на всех,
						// и косяки идут через `school()` с собственной скоростью.
						// Множитель вынесен в имя, иначе «×2» через полгода
						// будет неотличимо от опечатки в коэффициенте.
						"<animateMotion dur='" + round(dur(r, k) * 2) + "s' begin='-" + round(delay) +
							"s' repeatCount='indefinite'>" +
							"<mpath xlink:href='#" + bid + "'/></animateMotion>" +
						"<g class='swr' style='animation-duration:" + round(7 + big * 14) +
							"s;animation-delay:-" + round(rnd() * 20) + "s'>" +
						"<g transform='scale(" + (dir > 0 ? r : -r) + "," + r + ")'>" +
						"<g class='bb' style='animation-duration:" + round(5 + rnd() * 5) +
							"s;animation-delay:-" + round(rnd() * 6) + "s'>" +
						"<g class='tn' style='animation-duration:" + round(7 + rnd() * 7) +
							"s;animation-delay:-" + round(rnd() * 6) + "s'>" +
						// Решётка обязательна: без неё ссылка ищет элемент с ИМЕНЕМ вида, а
// элемент называется по id, и адрес без решётки — это относительное имя.
// Пустой use не даёт ни ошибки, ни следа: дым проходит, а тела нет.
"<g filter='url(#hl)'><use xlink:href='#" + id + "'/></g></g></g></g></g>" +
					"</g></g>";
			}
			/**
			 * Особь косяка на общей дорожке.
			 *
			 * Движение отдано animateMotion с mpath: рыба едет ровно по пути
			 * косяка, носом по ходу, потому что rotate="auto" поворачивает
			 * наполнение вместе с касательной. Различаются только задержка вдоль
			 * пути и смещение поперёк — то есть строение стаи.
			 *
			 * @param {string} id - вид.
			 * @param {string} path - идентификатор дорожки.
			 * @param {number} course - время полного перехода, секунды.
			 * @param {number} delay - отставание от вожака, секунды.
			 * @param {number} r - масштаб тела.
			 * @param {number} across - смещение поперёк хода, единицы.
			 * @param {number} alpha - прозрачность.
			 * @param {number} plane - номер плоскости глубины.
			 * @param {number} turn - собственный угол наклона особи, градусы.
			 * @param {string} flt - фильтр яркости и мягкости по глубине и
			 * расстоянию до зрителя.
			 * @returns {string} фрагмент SVG.
			 */
			function school(id, path, course, delay, r, across, alpha, plane, turn, flt) {
				// Яркость и мягкость приезжают сюда из плоскости: они уже
				// учли и глубину, и расстояние до зрителя.
				return "<g class='pl" + plane + "' opacity='" + alpha + "' style='" + flt + "'>" +
					"<animateMotion dur='" + course + "s' begin='-" + round(delay) +
						"s' repeatCount='indefinite' rotate='auto'>" +
					"<mpath xlink:href='#" + path + "'/></animateMotion>" +
					"<g transform='translate(0," + round(across) + ")'>" +
					"<g transform='scale(" + Math.round(r * 1000) / 1000 + "," + Math.round(r * 1000) / 1000 + ")'>" +
					"<g transform='rotate(" + round(turn) + ")'>" +
					"<g class='bb' style='animation-duration:" + round(3.4 + rnd() * 2.6) + "s;animation-delay:-" + round(rnd() * 5) + "s'>" +
					"<g class='tn' style='animation-duration:" + round(4.5 + rnd() * 4) + "s;animation-delay:-" + round(rnd() * 5) + "s'>" +
					"<use xlink:href='#" + id + "'/></g></g></g></g></g></g>";
			}

			// ── свет ──
			for (var sh = 0; sh < 6; sh++) {
				var sx = 40 + rnd() * 1520;
				var wBeam = 80 + rnd() * 150;
				var lean = 180 + rnd() * 320;
				s.push("<g class='sh' style='animation-duration:" + round(16 + rnd() * 14) + "s;animation-delay:-" + round(rnd() * 20) + "s'>" +
					"<path d='M" + round(sx) + " 0C" + round(sx + wBeam * 0.2) + " 240 " + round(sx + wBeam * 0.4 + lean * 0.5) + " 500 " + round(sx + wBeam + lean) + " 820C" + round(sx + wBeam * 0.3 + lean * 0.5) + " 500 " + round(sx + wBeam * 0.1) + " 240 " + round(sx) + " 0Z' fill='url(#sg)'/></g>");
			}
			// Блик стартует ровно за левым краем и уходит за правый, поэтому
			// появления в кадре не бывает. Короткий ход у крупного эллипса
			// невозможен: чтобы он был за краем в обоих концах, ход должен
			// быть не меньше ширины кадра плюс два радиуса. Отсюда медленный
			// дрейф через весь кадр — для мягкого свечения незаметно.
			for (var d = 0; d < 4; d++) {
				var grx = 160 + d * 44;
				var gdx = 1600 + 2 * grx;
				var gx = grx;
				var gy = 30 + rnd() * 220;
				s.push("<g transform='translate(" + round(gx) + "," + round(gy) + ")'><g class='dp' style='--dx:" + gdx + "px;animation-duration:" + round(120 + d * 30) + "s;animation-delay:-" + round(d * 37) + "s'>" +
					"<ellipse cx='0' cy='0' rx='" + round(grx) + "' ry='" + round(60 + d * 18) + "' fill='url(#gl)'/></g></g>");
			}
			for (var cz = 0; cz < 6; cz++) {
				var cy = 40 + cz * 58;
				// Полоса перекрывает кадр при любом своём положении. Три
				// условия: начало левее нуля, конец правее 1600, и ход не
				// больше расстояния от начала до левого края. При ходе в 700
				// начало должно быть не правее −700, а длина полосы — от 2300.
				// Стало 2520: запас есть, край полосы в кадр не заходит.
				var path = "M-820 " + cy + " q 70 -18 140 0";
				for (var k = 0; k < 18; k++) path += " t 140 0";
				s.push("<path class='cz' style='animation-duration:" + round(9 + cz * 1.6) + "s;animation-delay:-" + round(cz * 1.7) + "s;opacity:" + round((0.44 - cz * 0.06) * t) + "' d='" + path + "' stroke='" + C.caustic + "'/>");
			}
			for (var sn = 0; sn < 34; sn++) {
				var sny = Math.pow(rnd(), 0.6) * 900;
				s.push("<g class='sn' style='animation-duration:" + round(40 + rnd() * 55) + "s;animation-delay:-" + round(rnd() * 90) + "s'>" +
					"<circle cx='" + round(rnd() * 1700 - 50) + "' cy='0' r='" + round(0.6 + rnd() * 1.8) + "' fill='" + C.snow + "' fill-opacity='" + round(0.1 + rnd() * 0.3 + sny / 900 * 0.2) + "'/></g>");
			}

			// ── дно: ракушки, кусты водорослей ──
			/**
			 * Куст водоросли. Три формы: стеблевая лопасть, широкий лист с
			 * отростками, тонкий кустик. Ризоид у основания, движение
			 * двухсегментное: низ качается широко, верх — втрое сильнее.
			 * @returns {void}
			 */
			function kelp(x, y, scale, fill, holdOp, swayA, plan) {
				s.push("<g transform='translate(" + round(x) + "," + round(y) + ") scale(" + round(scale) + ")' opacity='" + holdOp + "'>");
				s.push("<ellipse rx='10' ry='4' fill='" + C.hold + "' fill-opacity='.9'/>");
				var n = plan === 0 ? 3 + Math.floor(rnd() * 3) : plan === 2 ? 3 + Math.floor(rnd() * 2) : 3 + Math.floor(rnd() * 2);
				for (var i = 0; i < n; i++) {
					var form = rnd();
					var ang = -1.5708 + (rnd() - 0.5) * 1.7;
					var len, bend, w, split, leaf, seg;
					if (form < 0.4) {
						len = 120 + rnd() * 160; bend = (rnd() - 0.5) * 0.9; w = 11 + rnd() * 8;
						split = 0.55; leaf = false; seg = 5;
					} else if (form < 0.75) {
						len = 85 + rnd() * 90; bend = (rnd() - 0.5) * 1.2; w = 20 + rnd() * 12;
						split = 0.5; leaf = true; seg = 5;
					} else {
						len = 60 + rnd() * 70; bend = (rnd() - 0.5) * 1.6; w = 5 + rnd() * 3;
						split = 0.45; leaf = false; seg = 4;
					}
					var tip = spine(split, ang, len, bend);
					var ta = spineTan(split, ang, len, bend);
					var d1 = round(swayA * (0.9 + rnd() * 0.5));
					var d2 = round(d1 * (form < 0.4 ? 0.8 : 0.95));
					s.push("<g fill='" + fill + "' stroke='" + C.edge + "' stroke-width='.6' stroke-opacity='.3'><g class='wv' style='animation-duration:" + d1 + "s;animation-delay:-" + round(rnd() * 9) + "s'>");
					s.push(blade(0, split, ang, len, bend, w, seg));
					if (leaf) s.push(blade(0.2, 0.44, ang, len, bend, w * 1.35, 4));
					s.push("<g transform='translate(" + round(tip[0]) + "," + round(tip[1]) + ") rotate(" + round((ta - ang) * 57.2958) + ")'><g class='wv2' style='animation-duration:" + d2 + "s;animation-delay:-" + round(rnd() * 7) + "s'>");
					s.push(blade(0, 1, 0, len * 0.55, bend * 0.7, w * 0.6, seg - 1));
					s.push("</g></g></g></g>");
				}
				s.push("</g>");
			}

			var kelpN = Math.round(15 * run.density);
			for (var q = 0; q < kelpN; q++) {
				var kx = 20 + rnd() * 1560;
				var ky = 570 + rnd() * 320;
				var plan = q % 3;
				if (plan === 0) kelp(kx, ky, 0.55 + rnd() * 0.3, C.weedFar, round(0.44 + rnd() * 0.16), 7 + rnd() * 4, plan);
				else if (plan === 2) kelp(kx, ky, 1.05 + rnd() * 0.5, C.weedNear, round(0.78 + rnd() * 0.2), 4.5 + rnd() * 2.5, plan);
				else kelp(kx, ky, 0.78 + rnd() * 0.32, C.weedMid, round(0.6 + rnd() * 0.2), 5.5 + rnd() * 3, plan);
			}
			for (var shl = 0; shl < 12; shl++) {
				s.push("<g transform='translate(" + round(20 + rnd() * 1560) + "," + round(860 + rnd() * 30) + ") scale(" + round(0.5 + rnd() * 0.7) + ")' opacity='" + round(0.5 + rnd() * 0.4) + "'><use xlink:href='#SH'/></g>");
			}
			for (var oc = 0; oc < 2; oc++) {
				s.push("<g transform='translate(" + round(200 + rnd() * 1200) + "," + round(852 + rnd() * 20) + ") scale(" + round(0.8 + rnd() * 0.5) + ")' opacity='0.9'><g class='wv' style='animation-duration:" + round(6 + rnd() * 3) + "s;animation-delay:-" + round(rnd() * 6) + "s'><use xlink:href='#OC'/></g></g>");
			}

			/**
			 * Один всплывающий пузырёк.
			 * @returns {string} фрагмент SVG.
			 */
			/**
			 * Пузырь: поднимается, на подъёме растёт и у самой поверхности
			 * оставляет плоский всплеск. Всё держит один период и одна
			 * задержка, поэтому признаки совпадают по фазе, а не примерно.
			 *
			 * @param {number} x - координата по горизонтали.
			 * @param {number} r - радиус у дна.
			 * @param {number} dur2 - время подъёма, секунды.
			 * @param {number} delay - сдвиг фазы, секунды.
			 * @param {number} wob - период покачивания, секунды.
			 * @returns {string} фрагмент SVG.
			 */
			function bubble(x, r, dur2, delay, wob) {
				var beat = 'animation-duration:' + round(dur2) + 's;animation-delay:-' + round(delay) + 's';
				return "<g class='bk' style='" + beat + "'>" +
					"<g class='bg' style='" + beat + "'>" +
					"<g transform='translate(" + round(x) + ",0)'>" +
					"<g class='bw' style='animation-duration:" + round(wob) + "s;animation-delay:-" + round(rnd() * 5) + "s'>" +
					"<circle cx='0' cy='0' r='" + round(r) + "' fill='none' stroke='" + C.bub + "' stroke-opacity='.55' stroke-width='.7'/>" +
					"<circle cx='" + round(-r * 0.32) + "' cy='" + round(-r * 0.34) + "' r='" + round(r * 0.24) + "' fill='" + C.bub + "' fill-opacity='.65'/></g></g></g>" +
					"<g class='bs' style='" + beat + "'><g transform='translate(" + round(x) + ",3)'>" +
					"<ellipse cx='0' cy='0' rx='11' ry='2.4' fill='none' stroke='" + C.bub + "' stroke-opacity='.5' stroke-width='.8'/>" +
					"</g></g></g>";
			}
			for (var b = 0; b < 10; b++) {
				s.push(bubble(rnd() * 1620 - 10, 1 + rnd() * 2.6, 22 + rnd() * 30, rnd() * 45, 3 + rnd() * 3));
			}
			for (var st = 0; st < 10; st++) {
				var bx = rnd() * 1620 - 10;
				var members = 4 + Math.floor(rnd() * 5);
				for (var mm = 0; mm < members; mm++) {
					s.push(bubble(bx + (rnd() - 0.5) * 60, 0.5 + rnd() * 1.3, 18 + rnd() * 18, mm * 2.4 + rnd() * 3, 2.4 + rnd() * 2.2));
				}
			}
			// ПУЗЫРЬКИ ИЗО РТА РЫБ. Стайками по две-четыре, на глубинах, где
			// ходят косяки, и мельче обычного пузыря примерно вдвое: изо рта
			// выходит мелочь, крупный пузырь из рыбы выглядел бы неправдой.
			//
			// Точно привязать пузырь к конкретной рыбе нельзя — сцена статична
			// и пузырь не знает, где в этот момент косяк. Но косяки ходят по
			// всей ширине и по всем глубинам, а пузырьки поднимаются через все
			// эти глубины, и за цикл в двадцать-тридцать секунд они обязательно
			// оказываются рядом с рыбой. Честная привязка стоила бы пересчёта
			// СТОЛБЫ ПУЗЫРЕЙ СО ДНА. Идут от грунта кверху, и пузырьки в столбе
			// разного калибра, причём кверху крупнее — давление падает. Фоновые
			// пузыри шли равномерно по всей высоте и были одного размера, и
			// читались как дождь, а не как выделение газа из грунта.
			for (var vb = 0; vb < 5; vb++) {
				var vbx = 90 + vb * 320 + rnd() * 130;
				var vn = 9 + Math.floor(rnd() * 7);
				for (var vk = 0; vk < vn; vk++) {
					// Кверху пузырь крупнее: столб читается как восходящий поток.
					var grow = 0.5 + (vk / vn) * 1.5;
					s.push(bubble(
						vbx + (rnd() - 0.5) * (26 + vk * 5),
						(0.5 + rnd() * 1.1) * grow,
						30 + rnd() * 22,
						vk * 1.15 + rnd() * 0.6,
						2.6 + rnd() * 2.4
					));
				}
			}
			// пути в каждом кадре.
			for (var fb = 0; fb < 9; fb++) {
				var fpx = 20 + rnd() * 1560;
				var fn2 = 2 + Math.floor(rnd() * 3);
				for (var fk = 0; fk < fn2; fk++) {
					s.push(bubble(
						fpx + (rnd() - 0.5) * 12,
						0.45 + rnd() * 0.85,
						26 + rnd() * 20,
						fk * 1.7 + rnd() * 3,
						2.1 + rnd() * 2.1
					));
				}
			}

			// ── медузы: верхний светлый слой ──
// Схема в четыре группы: горизонталь → положение и размер →
// дрейф по глубине → пульс колокола. Возросла на три закрывающих
// тега, и это единственное место, где её легко сбить.
function jelly(p, r, bell, arms, pd, delay, dir, tilt, lane, bob) {
	s.push("<g opacity='" + round(0.55 + 0.45 * Math.min(1, r / 0.96)) + "'><g class='" +
		(dir > 0 ? "ln" : "lnr") + "' style='animation-duration:" + lane + "s;animation-delay:-" + round(delay) + "s'>" +
		"<g transform='translate(" + round(p[0]) + "," + round(p[1]) + ") scale(" + (dir > 0 ? r : -r) + "," + r + ") rotate(" + tilt + ")'>" +
		"<g class='jd' style='animation-duration:" + bob + "s;animation-delay:-" + round(rnd() * bob) + "s'>" +
			"<g class='jp' style='animation-duration:" + pd + "s;animation-delay:-" + round(rnd() * 4) + "s'>" +
			"<use xlink:href='#" + bell + "'/>" +
			"<g transform='translate(0," + round(11 * (bell === "J" ? 1 : bell === "JB" ? 0.8 : 0.6)) + ")'><g class='jw' style='animation-duration:" + round(pd * 0.92) + "s;animation-delay:-" + round(rnd() * 4) + "s'><use xlink:href='#" + arms + "'/></g></g>" +
			"</g></g></g></g></g>");
}
// Шесть штук, и порог получается сам собой: шесть и есть шесть.
// Разброс размера ровно тройной, 0,32…0,96: мелкая особь около
// семнадцати пикселей, крупная около пятидесяти.
//
// Глубина 70–630, от подповерхности до глубокой воды. Пять плоскостей
// косяков живут в тех же пределах, и медузы теперь ходят с ними в
// одной воде, а не над ними, как было в верхней трети.
var jellN = Math.round(6 * run.density);
for (var j = 0; j < jellN; j++) {
	var jr = 0.32 + rnd() * 0.64;
	var jpd = round(2.2 + rnd() * 2.8);
	var jbell = ["J", "JB", "JC"][j % 3];
	var jarms = jbell === "J" ? "JT" : jbell === "JB" ? "JTB" : "JTC";
	// Дрейф по глубине: своя долгота у каждой, от 22 до 48 секунд.
	var jbob = round(22 + rnd() * 26);
	// Проход вчетверо длиннее прежних 68–120 секунд.
	var jlane = round((55 + jr * 64 + rnd() * 40) * 4);
	// Задержка разведена по всей длине прохода, а не по первым его
	// секундам: при проходу в четыреста секунд сдвиг в сто тридцать
	// собрал бы всех шестерых в первой трети пути.
	jelly(
		[80 + rnd() * 1440, 70 + rnd() * 560],
		jr, jbell, jarms, jpd, rnd() * jlane, rnd() < 0.5 ? 1 : -1,
		round((rnd() - 0.5) * 0.5 * 57.2958), jlane, jbob
	);
}

			// ── кораллы на дне ──
			// Рядом с лопастями водорослей, но формой другие: ветвятся, а не
			// гнутся. Тринадцать кустов трёх родов, вперемешку с водорослями.
			for (var co = 0; co < 13; co++) {
				var ckind = ["CO1", "CO2", "CO3"][co % 3];
				s.push("<g opacity='" + round(0.55 + rnd() * 0.35) + "'>" +
					"<g transform='translate(" + round(50 + co * 118 + rnd() * 90) + ",902) scale(" +
						round(0.6 + rnd() * 0.6) + ") rotate(" + round((rnd() - 0.5) * 16) + ")'>" +
						"<g class='wv' style='animation-duration:" + round(6 + rnd() * 5) + "s;animation-delay:-" + round(rnd() * 6) + "s'>" +
							"<use xlink:href='#" + ckind + "'/></g></g></g>");
			}
			// ── дно: удильщики и коньки ──
			// Отдельными особями, а не в косяке: ни тот, ни другой стаями не ходит.
			// Конёк стоит вертикально и не зеркалится — зеркалить его нечего,
			// хвост завит в одну сторону.
			//
			// Удильщик дрейфует носом по ходу, поэтому при ходе влево
			// тело отражается: иначе он плыл бы задом наперёд.
			for (var an = 0; an < 2; an++) {
				var anr = 0.17 + rnd() * 0.08;
				var adir = an % 2 === 0 ? 1 : -1;
				s.push("<g opacity='" + round(0.5 + 0.3 * anr) + "'><g class='" +
					(adir > 0 ? "ln" : "lnr") + "' style='animation-duration:" + round(150 + an * 60) + "s;animation-delay:-" + round(rnd() * 140) + "s'>" +
					"<g transform='translate(" + round(220 + an * 760 + rnd() * 180) + "," + round(640 + an * 90) + ") scale(" + (adir > 0 ? anr : -anr) + "," + anr + ")'>" +
					"<use xlink:href='#AN'/></g></g></g>");
			}
			for (var se = 0; se < 4; se++) {
				s.push("<g opacity='" + round(0.6 + rnd() * 0.3) + "'>" +
					"<g transform='translate(" + round(120 + se * 380 + rnd() * 200) + "," + round(880) + ") scale(" + round(0.6 + rnd() * 0.3) + ")'>" +
					"<g class='sw' style='animation-duration:" + round(3.6 + rnd() * 3) + "s;animation-delay:-" + round(rnd() * 4) + "s'>" +
					"<use xlink:href='#SE'/></g></g></g>");
			}
			// ── нарвал, молот, парусник, пила ──
			// От 70 до 137 пикселей: много меньше кита, но силуэт узнаваемый,
			// и они читаются как отдельные виды, а не как пятна.
			//
			// Направление и знак зеркала берутся из одной переменной, иначе
			// тело поехало бы мордой в одну сторону, а ход в другую.
			var big = [
				["HB", 0.24 + rnd() * 0.1, 300, 1.05],
				["HB", 0.23 + rnd() * 0.09, 660, 0.95],
				["NA", 0.21 + rnd() * 0.09, 470, 1.0],
				["NA", 0.19 + rnd() * 0.08, 980, 0.92],
				["SF", 0.17 + rnd() * 0.09, 780, 0.8],
				["SW", 0.19 + rnd() * 0.08, 160, 0.85]
			];
			for (var bi = 0; bi < big.length; bi++) {
				var bdir = bi % 2 === 0 ? 1 : -1;
				s.push(swim(big[bi][0], 90 + rnd() * 1420, big[bi][3] > 1 ? 210 + rnd() * 190 : 380 + rnd() * 240, big[bi][1], rnd() * 150, bdir, big[bi][3]));
			}
			// Крабы и звёзды стоят на дне и только чуть покачиваются.
			for (var cb = 0; cb < 5; cb++) {
				s.push("<g opacity='" + round(0.62 + rnd() * 0.3) + "'>" +
					"<g transform='translate(" + round(90 + cb * 300 + rnd() * 190) + ",896) scale(" + round(0.34 + rnd() * 0.22) + ")'>" +
					"<g class='sw' style='animation-duration:" + round(4.4 + rnd() * 3) + "s;animation-delay:-" + round(rnd() * 4) + "s'>" +
					"<use xlink:href='#CR'/></g></g></g>");
			}
			for (var stx = 0; stx < 7; stx++) {
				s.push("<g opacity='" + round(0.5 + rnd() * 0.3) + "'>" +
					"<g transform='translate(" + round(60 + stx * 220 + rnd() * 160) + ",890) scale(" + round(0.4 + rnd() * 0.3) + ")'>" +
					"<use xlink:href='#ST'/></g></g>");
			}
			// ── косяки ──
			//
			// Косяк идёт по одному пути, и направление у группы общее. Поворот плавный,
			// потому что дорожка гладкая: в точке, где волна меняет наклон,
			// касательная горизонтальна, и угол не прыгает.
			//
			// Плоскостей пять. Глубина читается яркостью, размером и
			// расфокусировкой разом, а тень под телом даёт объём.
			//
			// Ни одна особь не смотрит строго по касательной: у каждой свой угол,
			// и чем дальше от вожака, тем сильнее поворот. Ровный строй по нитке
			// читается как схема, а не как косяк. Половина косяков идёт справа
			// налево — иначе весь океан плыл бы в одну сторону.
			/**
			 * Плоскость косяка.
			 *
			 * @param {number} i - индекс косяка.
			 * @returns {object} высота, масштаб, прозрачность и форма дорожки.
			 */
			function plane(i) {
				// ГЛУБИНА — это высота над дном, p от 0 до 4. Чем ниже, тем
				// темнее: это делает водную толщу толстой.
				//
				// РАССТОЯНИЕ — это насколько далеко от зрителя, z от 0 до 1.
				// Чем дальше, тем мельче, медленнее, темнее и мягче: это
				// делает кадр глубоким.
				//
				// Раньше это была одна шкала, и вода читалась как набор
				// горизонтальных полос. Теперь величины независимые, и косяк
				// может быть низко и близко или высоко и далеко.
				var p = i % 5;
				var z = ((i * 2 + Math.floor(i / 5)) % 3) / 2;
				// УЗЕЛ ВИДИМОСТИ. Замер по плоскостям давал произведение
				// прозрачности и яркости от 0,66 на верхней до 0,18 на нижней,
				// да ещё под размывкой почти в два пикселя на теле длиной
				// двадцать пять. На тёмной воде это фон, а не далёкая рыба.
				// Просили приглушить по глубине — приглушили за пределы
				// различимости.
				//
				// Теперь произведение от 0,96 до 0,45: градация осталась и вдвое
				// короче прежней по размаху, но нижний край различим.
				// Верхняя граница 0,9, а не 0,96: на самой верхней плоскости
				// светлый корпус уходит в цвет блика, и тёмный контур перестаёт
				// быть тёмным. Приглушение по глубине осталось.
				var dim = (1 - 0.06 * p) * (1 - 0.15 * z) * 0.94;
				// Размывка урезана с 2,2 до 1,1 пикселя: на двадцатипиксельной
				// рыбе это ещё размытие, дальше — размазывание.
				var soft = z * 0.6 + p * 0.12;
				return {
					y: 130 + p * 128,
					z: z,
					scale: 1.18 - p * 0.15,
					alpha: round((0.96 - p * 0.045) * (1 - 0.1 * z)),
					amp: 120 + p * 22,
					wave: 1.4 + p * 0.5,
					back: i % 2 === 1,
					filter: "filter:brightness(" + round(dim * 100) / 100 + ")" +
						(soft > 0.12 ? " blur(" + round(soft * 10) / 10 + "px)" : "")
				};
			}

			/**
			 * Дорожка косяка: пологая волна через весь кадр.
			 *
			 * В точке, где волна меняет наклон, касательная горизонтальна —
			 * поэтому ручки кубических сегментов симметричны и направление
			 * меняется плавно, без угла.
			 *
			 * @param {string} id - идентификатор пути.
			 * @param {number} y - средняя высота.
			 * @param {number} amp - размах волны.
			 * @param {number} wave - число полуволн.
			 * @param {boolean} back - идти справа налево.
			 * @returns {string} путь для defs.
			 */
			function swimPath(id, y, amp, wave, back) {
				// Встречная дорожка строится справа налево: animateMotion
				// развернёт рыбу по ходу, и косяк пойдёт в другую сторону без
				// зеркала и без отрицательного масштаба.
				var x0 = back ? 2000 : -400;
				var x1 = back ? -400 : 2000;
				var stepX = (x1 - x0) / wave;
				// Ручки на 0,42 шага, а не на 0,55: при 0,55 точки перегиба
				// получались острыми и поворот читался как ломаная. При 0,42 дуга
				// распрямляется и курс меняется без рывка — это и есть инерция.
				var h = stepX * 0.42;
				// Медленный уход по вертикали на всём пути: косяк не только идёт
				// вверх-вниз, но и постепенно смещается к другому слою воды.
				var drift = 70 + rnd() * 90;
				var d = "M" + round(x0) + " " + round(y - drift * 0.5);
				var done = 0;
				for (var i = 0; done < wave; i++) {
					var xa = x0 + done * stepX;
					var xb = xa + stepX;
					var dy = -drift * 0.5 + drift * (done / wave);
					var ya = y + dy + (i % 2 === 0 ? -amp : amp);
					var yb = y + dy + (i % 2 === 0 ? amp : -amp);
					d += "C" + round(xa + h) + " " + round(ya) + " " + round(xb - h) + " " +
						round(yb) + " " + round(xb) + " " + round(yb);
					done += 1;
				}
				return "<path id='" + id + "' d='" + d + "'/>";
			}

			/**
			 * Собственный наклон особи к курсу, градусы.
			 *
			 * Нос у всех силуэтов в +x, и `rotate="auto"` ставит эту ось по
			 * касательной пути. Наклон сверху — небольшое личное отклонение,
			 * не разворот: у края строя оно сильнее, потому что рыба в стае
			 * доворачивает позже косяка. Предел жёсткий, 14 градусов, —
			 * при большем наклоне рыба читается как плывущая боком.
			 *
			 * @param {number} row - номер ряда от вожака.
			 * @returns {number} градусы.
			 */
			function turnOf(row) {
				// Узкий передний конус. Рыба, повёрнутая на 80 градусов, — это
				// рыба, идущая боком, и именно она читалась как «хвостом вперёд».
				// Дальше от вожака доворачивает сильнее, но нос остаётся в
				// передней полусфере, и косяк не разваливается.
				var spread = 5 + row * 2.2;
				var base = (rnd() - 0.5) * 2 * spread;
				// Страховка от будущих правок: нос никогда не встаёт за корму.
				return Math.max(-14, Math.min(14, base));
			}

			var FISH = ["FA", "FB", "FC", "FD", "FE", "FF", "FG"];

// Шесть видов вместо четырёх: в референсе силуэтов заметно больше, и при
// четырёх весь косяк состоял из двух узнаваемых форм.
			// Десять косяков вместо шести: шесть на кадре 1600×900 оставляли
			// половину пустой, и живность читалась полосами от краёв.
			var schools = Math.max(1, Math.round(10 * run.density));
			s.push('<defs>');
			// Размер косяка считается здесь, один раз, и передаётся и дорожке,
			// и особям. Иначе число случайных выборов в построителе разошлось
			// бы с числом особей, и дорожка не совпала бы с косяком.
			//
			// Крупная рыба держит курс дольше: на дорожке меньше полуволн,
			// значит поворот растянут, и сама дорожка проходится медленнее.
			var schSize = [];
			var schGrow = [];
			for (var pd = 0; pd < schools; pd++) {
				var pa = plane(pd);
				var psz = (0.13 + rnd() * 0.08) * pa.scale * (1 - 0.42 * pa.z);
				var pgw = Math.max(0, Math.min(1, (psz - 0.05) / 0.19));
				schSize[pd] = psz;
				schGrow[pd] = pgw;
				s.push(swimPath("sp" + pd, pa.y + rnd() * 30, pa.amp + rnd() * 60,
					(pa.wave + rnd() * 1.4) * (1 - 0.3 * pgw), pa.back));
			}
			s.push('</defs>');

			for (var sk = 0; sk < schools; sk++) {
				var kind = FISH[sk % 7];
				var pl = plane(sk);
				// Рыба уменьшена до фонового размера: 18–30 единиц, то есть
				// 22–36 пикселей на экране. Плоскость масштабирует ещё и его.
				// Размер падает с расстоянием: дальний косяк мельче. Плоскость
				// масштабирует ещё и по глубине.
				var size = schSize[sk];
				var grow = schGrow[sk];
				// Максимальная скорость вдвое ниже прежней: у самой мелкой рыбы
				// время перехода выходит около ста двадцати секунд против
				// шестидесяти. Зависимость от расстояния смягчена с 1,6 до 0,5 —
				// иначе дальний косяк уходил бы за семь минут на проход.
				var course = (dur(size, 1) + rnd() * 5) * 3.6 * (1 + 0.5 * pl.z);
				var count = 8 + Math.floor(rnd() * 5);
				// Скорость дорожки нужна, чтобы перевести отставание в единицы:
				// задержка в секундах — это расстояние, делённое на скорость.
				var pace = 2400 / course;
				// Клин по первому листу референса: впереди крупный вожак, к хвоста
				// кли�� расширяется, и рыба в нём мельче. Прежняя была жёсткой
				// решёткой три в ряд с равными размерами и читалась как схема.
				for (var m = 0; m < count; m++) {
					var row = Math.floor(m / 3);
					var col = m % 3;
					// Шаг назад растёт вместе с поперечным разбросом: клин, а не
					// колонна. И к хвоста клина рыба мельче на семь процентов в ряду.
					var along = row * (24 + row * 4);
					var spread = 10 + row * 4.5;
					var across = (col - 1) * spread + (rnd() - 0.5) * 4;
					var shrink = (1 - row * 0.07) * (m === 0 ? 1.34 : 1);
					s.push(school(
						kind,
						"sp" + sk,
						course,
						// Фаза случайная и равномерная, а не ступенька по номеру:
						// иначе стаи вставали на дорожках друг за другом и в одном
						// месте оказывались две сразу.
						rnd() * course + along / pace + rnd() * 0.04,
						size * shrink * (0.92 + rnd() * 0.16),
						across,
						pl.alpha,
						sk % 5,
						// Крупная рыба почти не отклоняется от дорожки: инерция.
						turnOf(row) * (1 - 0.45 * grow),
						pl.filter
					));
				}
			}

			// ── крупное и моллюски: средний и нижний слои ──
			// Крупные тела снова крупные. Уменьшение в 15 раз, а потом ещё вчетверо
	// сработало и против них: кит стал 75–111 пикселей, дельфин с кальмаром —
	// 5–8, и ниже десяти пикселей силуэт не читается вовсе. Взята середина
	// между прежним и теперешним: кит 300–450 пикселей, то есть в десять
	// с лишним раз больше мелкой рыбы. Мелкая рыба и медузы не тронуты.
	//
	// Все тела уменьшены ещё вчетверо поверх уменьшения в 15 раз. Дельфин,
			// мелкая рыба и кальмар теперь 5–9 пикселей: ниже десяти силуэт уже
			// не читается, это точки. Киты, акулы, манты и медузы узнаваемы.
			//
			// Крупные тела уменьшены в 15 раз: кит 63–93 единицы, акула 37–59,
			// манта 34–48, дельфин 18–27, кальмар 15–23. Мелкая рыба после этого —
			// 18–30 единиц, то есть дельфин с кальмаром сравнялись с ней, а кит
			// стал примерно втрое больше. Размер больше не выражает дистанцию:
			// «крупное» отличается от «мелкого» только силуэтом.
			var sharkN = Math.round(3 * run.density);
			for (var h = 0; h < sharkN; h++) {
				s.push(swim(h % 3 === 0 ? "SB" : "SA", 120 + rnd() * 1360, 300 + rnd() * 280, 0.3 + rnd() * 0.17, rnd() * 140, rnd() < 0.5 ? 1 : -1, 1.15));
			}
			var dolphN = Math.round(4 * run.density);
			for (var dp = 0; dp < dolphN; dp++) {
				s.push(swim("DA", 120 + rnd() * 1360, 250 + rnd() * 260, 0.27 + rnd() * 0.13, rnd() * 150, rnd() < 0.5 ? 1 : -1, 0.6));
			}
			var squidN = Math.round(3 * run.density);
			for (var sq = 0; sq < squidN; sq++) {
				s.push(swim("SQ", 120 + rnd() * 1360, 420 + rnd() * 260, 0.2 + rnd() * 0.1, rnd() * 150, rnd() < 0.5 ? 1 : -1, 0.85));
			}
			// По одному каждого вида: три одинаковых силуэта читались как три
			// одинаковых ковра, а три разных вида показывают, что океан населён.
			// Свой коэффициент у каждого вида: силуэты разной длины, и при
			// общем трёхкратном уменьшении длинный синий вышел бы вдвое
			// крупнее короткой косатки. Здесь все три держатся 60–90 пикселей.
			var whaleN = Math.round(3 * run.density);
			for (var wl = 0; wl < whaleN; wl++) {
				var wr = [0.2 + rnd() * 0.06, 0.25 + rnd() * 0.07, 0.3 + rnd() * 0.08][wl % 3];
				s.push(swim(["WA", "WB", "WC"][wl % 3], 120 + rnd() * 1360, 430 + rnd() * 340, wr, rnd() * 150, rnd() < 0.5 ? 1 : -1, 1.1));
			}
			var rayN = Math.round(2 * run.density);
			for (var ry = 0; ry < rayN; ry++) {
				var rp = [120 + rnd() * 1360, 620 + rnd() * 190];
				var rr = 0.23 + rnd() * 0.13;
				var rdir = rnd() < 0.5 ? 1 : -1;
								s.push("<g opacity='" + op(rp[0], rp[1]) + "'><g class='" +
					(rdir > 0 ? "ln" : "lnr") + "' style='animation-duration:" + dur(rr, 2.3) + "s;animation-delay:-" + round(rnd() * 150) + "s'>" +
					"<g transform='translate(" + round(rp[0]) + "," + round(rp[1]) + ") scale(" + (rdir > 0 ? rr : -rr) + "," + rr + ")'>" +
					"<g class='wf' style='animation-duration:" + round(4 + rnd() * 3) + "s;animation-delay:-" + round(rnd() * 4) + "s'>" +
					"<use xlink:href='#RA'/></g></g></g></g>");
			}

			s.push("<rect width='1600' height='900' fill='url(#sc)'/>");
			s.push("<rect width='1600' height='900' fill='url(#vg)'/>");
			s.push("<rect width='1600' height='900' fill='url(#fl)'/>");
			s.push("</svg>");
			return s.join("");
		}

/** Собственные стили плагина: верхний слой воды и панель настроек. */
		var PLUGIN_CSS =
			".dsh-ocean-surface{position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none;z-index:0;}" +
			".dsh-ocean-panel{display:flex;flex-direction:column;gap:10px;min-width:260px;}" +
			".dsh-ocean-row{display:flex;align-items:center;gap:10px;font-size:12px;line-height:1.4;}" +
			".dsh-ocean-name{flex:0 0 128px;color:var(--dsw-alias-label-primary);}" +
			".dsh-ocean-track{flex:1 1 auto;display:flex;align-items:center;gap:8px;min-width:0;}" +
			".dsh-ocean-panel input[type=range]{flex:1 1 auto;min-width:0;accent-color:var(--dsw-alias-brand-primary);}" +
			".dsh-ocean-panel input[type=checkbox]{accent-color:var(--dsw-alias-brand-primary);width:15px;height:15px;}" +
			".dsh-ocean-value{flex:0 0 40px;text-align:right;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;}" +
			".dsh-ocean-mode{color:var(--dsw-alias-label-secondary);}"
			;

		/**
		 * Верхний слой: возмущение воды от курсора и мелкая рыбёшка.
		 *
		 * Сцена живёт под интерфейсом, а возмущение воды по определению происходит
		 * на поверхности — поэтому след и мелочь рисуются здесь. Отвечает только
		 * за реакцию, сцену не дублирует.
		 *
		 * ВОДА, А НЕ КРУГИ. Расходящихся колец здесь нет намеренно: концентрические
		 * окружности читаются как графический примитив, а не как движение воды.
		 * Вместо них — гребни. След от курсора раздваивается по форме Кильвина,
		 * позади тянется мелкая завихрённость, по клику в стороны расходятся
		 * короткие ломаные волны. Ни одна линия здесь не замкнута в кольцо.
		 * @returns {object} элемент React.
		 */
		function Surface(props) {
			var run = props.run;
			var host = React.useState(null);
			var node = host[0];
			var setNode = host[1];

			React.useEffect(function () {
				if (node === null) return;
				var doc = node.ownerDocument;
				if (doc === null || doc === undefined) return;
				var view = doc.defaultView;
				var dpr = view && typeof view.devicePixelRatio === "number" ? view.devicePixelRatio : 1;
				var g = node.getContext("2d");
				if (g === null) return;

				var DT = 1 / 30;
				var LIFE = 2.6;
				var T = 0;
				var W = 0;
				var H = 0;

				function resize() {
					var rect = node.getBoundingClientRect();
					W = rect.width || (view && view.innerWidth) || 1280;
					H = rect.height || (view && view.innerHeight) || 800;
					var scale = Math.max(0.4, Math.min(dpr, 1.25, 1600 / Math.max(1, W)));
					node.width = Math.max(1, Math.round(W * scale));
					node.height = Math.max(1, Math.round(H * scale));
					g.setTransform(scale, 0, 0, scale, 0, 0);
				}
				resize();
				var onResize = function () { resize(); };
				if (view) view.addEventListener("resize", onResize);

				var seed = 771103;
				function rnd() {
					seed = (seed * 1664525 + 1013904223) % 4294967296;
					return seed / 4294967296;
				}

				var darters = [];
				for (var i = 0; i < 16; i++) {
					darters.push({
						x: rnd() * W, y: rnd() * H, a: rnd() * 6.283,
						sp: 10 + rnd() * 15, cur: 12, r: 3.5 + rnd() * 4.5,
						ph: rnd() * 7, alarm: 0
					});
				}

				/**
				 * Возмущения воды. След ориентированный: в нём есть `a` — направление
				 * движения. Всплеск от клика без направления, лучи расходятся в стороны.
				 * @type {Array<{x:number,y:number,a:number,t0:number,s:number,burst:boolean,ph:number}>}
				 */
				// Расходящихся кругов больше нет: осталась только реакция рыбы.
	// Пена: мелкие пузырьки, которые вода поднимает за курсором.
	// @type {Array<{x:number,y:number,r:number,age:number,ph:number}>}
	// След от курсора: короткие открытые гребни, а не кольца.
	var wakes = [];
	var froth = [];
				var pool = { x: 0, y: 0, a: 0 };
				var px = -9999;
				var py = -9999;
				var lastX = -9999;
				var lastY = -9999;
				var lastT = -9;
				var lastA = 0;
				var primed = false;

				function angDiff(to, from) {
					var d = (to - from) % 6.283;
					if (d > 3.14159) d -= 6.283;
					if (d < -3.14159) d += 6.283;
					return d
				}

				/**
				 * Краска слоя для текущей палитры. В светлой теме гребни тёмные:
				 * светлые по светлому стеклу не видны нигде, кроме как над текстом —
				 * ровно тот случай, когда эффект нужен меньше всего.
				 * @returns {object} краска.
				 */
				function ink() {
					return run.scheme === "light"
						? { crest: "rgba(6,64,86,0.44)", crestLit: "rgba(255,255,255,0.8)", body: "#04364d", glow: "rgba(255,255,255,0.85)" }
						: { crest: "rgba(196,244,252,0.58)", crestLit: "rgba(255,255,255,0.45)", body: "#a9e9f7", glow: "rgba(150,232,248,0.34)" };
				}

				/**
				 * Один гребень: ломаная волна, уходящая из точки в направлении `ang`,
				 * с боковым размахом `amp`, который гаснет к концу.
				 *
				 * Вертикаль сжата в 0.55 раза: кадр смотрится чуть сверху, и без
				 * сжатия след расползается по горизонтали и теряет направление.
				 * @returns {void}
				 */
				/**
				 * Круговое возмущение от мыши: расходящиеся кольца на воде.
				 *
				 * Кольца намеренно небольшие и быстрые. Те, что пришлось удалить
				 * в прошлый раз, доходили до 270 единиц радиуса и держались, пока
				 * курсор стоит на месте, — отсюда и было «огромные кольца». Здесь
				 * радиус не превышает сотни единиц, заливки под курсором нет вовсе,
				 * а прозрачность втрое тиже прежней. Кольцо есть, но оно не
				 * перекрывает текст и не спорит с океаном.
				 *
				 * @param {object} n - запись следа.
				 * @param {number} age - возраст в секундах.
				 * @param {number} fade - затухание 0..1.
				 * @param {object} K - краска слоя.
				 * @param {number} power - сила возмущения.
				 * @returns {void}
				 */
				function drawRipple(n, age, fade, K, power) {
					var strength = n.s;
					// Круг расширяется медленно: за две с половиной секунды жизни
					// радиус доходит примерно до сотни единиц, то есть до 120
					// пикселей. Прежние доходили до 270 и держались, пока курсор стоит.
					var reach = 30 * strength;
					var base = 5 + age * 4;
					var rings = n.burst ? 3 : 2;
					// Втрое тише прежних колец и вдвое тише волн, которые заменили.
					var alpha = Math.max(0, fade * strength * 0.1 * power);
					if (alpha <= 0.0015) return;
					g.strokeStyle = K.crestLit;
					g.lineCap = "round";
					for (var k = 0; k < rings; k++) {
						var u = k / rings;
						var rad = base + u * 14 + age * reach;
						// Неровный край: настоящая рябь не бывает идеально круглой.
						// По вертикали круг сплюснут: кадр смотрится чуть сверху.
						g.lineWidth = Math.max(0.5, (1.1 - u * 0.3) * fade);
						g.globalAlpha = Math.max(0, alpha * (1 - u * 0.45));
						g.beginPath();
						for (var t = 0; t <= 40; t++) {
							var th = (t / 40) * 6.283;
							var wob = 1 + 0.05 * Math.sin(th * 3 + n.ph) +
								0.03 * Math.sin(th * 5 - n.ph * 1.3 + age * 1.8);
							var x = n.x + Math.cos(th) * rad * wob;
							var y = n.y + Math.sin(th) * rad * wob * 0.62;
							if (t === 0) g.moveTo(x, y);
							else g.lineTo(x, y);
						}
						g.closePath();
						g.stroke();
					}
				}

				function crest(x, y, ang, len, amp, freq, phase, alpha, width) {
					if (alpha <= 0.004) return;
					g.beginPath();
					var N = 22;
					for (var i = 0; i <= N; i++) {
						var u = i / N;
						var d = u * len;
						var off = Math.sin(u * freq - phase) * amp * (1 - u * 0.3);
						var ca = Math.cos(ang);
						var sa = Math.sin(ang);
						var cx = x + ca * d - sa * off;
						var cy = y + (sa * d + ca * off) * 0.55;
						if (i === 0) g.moveTo(cx, cy);
						else g.lineTo(cx, cy);
					}
					g.lineWidth = width;
					g.globalAlpha = alpha;
					g.stroke();
				}

				/**
				 * Отрисовать одно возмущение.
				 * @param {object} n - запись возмущения.
				 * @param {number} age - возраст в секундах.
				 * @param {number} fade - затухание 0..1.
				 * @param {object} K - краска слоя.
				 * @param {number} power - сила волн, отдельно от общей силы темы.
				 * @returns {void}
				 */


				/**
				 * Мелкая рыбёшка у самой поверхности.
				 * @returns {void}
				 */
				function drawFish(d, alpha) {
					var r = d.r;
					g.save();
					g.translate(d.x, d.y);
					g.rotate(d.a);
					g.globalAlpha = alpha;
					g.fillStyle = ink().body;
					g.beginPath();
					g.ellipse(0, 0, r * 1.3, r * 0.5, 0, 0, 6.283);
					g.fill();
					g.beginPath();
					g.moveTo(-r * 1.15, 0);
					g.lineTo(-r * 2.2, -r * 0.62);
					g.lineTo(-r * 2.2, r * 0.62);
					g.closePath();
					g.fill();
					g.beginPath();
					g.moveTo(-r * 0.1, -r * 0.4);
					g.lineTo(r * 0.35, -r * 1.05);
					g.lineTo(r * 0.75, -r * 0.3);
					g.closePath();
					g.fill();
					g.restore();
				}

				/**
				 * Один кадр верхнего слоя.
				 * @returns {void}
				 */
				function frame() {
					T += DT;
					if (doc.visibilityState === "hidden") return;
					g.clearRect(0, 0, W, H);
					if (!run.enabled) {
						g.globalAlpha = 1;
						return;
					}

					var power = 0.55 + 0.7 * run.tint;
					// Огромных кругов под курсором больше нет. Вздутие и расходящиеся
					// кольца вырезаны: первое держалось, пока курсор стоит, и перекрывало
					// текст, второе доходило до краёв кадра. Из реакции на курсор осталось
					// только то, что не круг по форме: рыбёшка разбегается и пена.
					// След идёт по всему пути мыши и перекрывает текст, поэтому волны
					// гасятся вчетверо против общей силы: гребни должны читаться как
					// движение воды, а не как светящийся след.
					var surge = power * 0.09;
					var K = ink();
					// Кольца от курсора: небольшие, быстрые и тихие.
					for (var i = wakes.length - 1; i >= 0; i--) {
						var n = wakes[i];
						var age = T - n.t0;
						if (age > LIFE) {
							wakes.splice(i, 1);
							continue;
						}
						var k = 1 - age / LIFE;
						drawRipple(n, age, k * k * (3 - 2 * k), K, power);
					}


					g.lineCap = "round";

for (var fb = froth.length - 1; fb >= 0; fb--) {
						var f0 = froth[fb];
						f0.age += DT;
						// Верхний предел — только страховка на случай, если курсор
						// окажется у самого верха. Дальше решает поверхность.
						if (f0.age > 9) { froth.splice(fb, 1); continue; }
						// Дошёл до воды: лопается плоским кольцом, расползающимся
						// по поверхности за полсекунды.
						if (f0.pop === undefined) {
							f0.y -= (16 + f0.r * 15) * DT;
							if (f0.y <= 3) { f0.y = 3; f0.pop = 0; }
						} else {
							f0.pop += DT;
							if (f0.pop > 0.5) { froth.splice(fb, 1); continue; }
							g.strokeStyle = K.crestLit;
							g.lineWidth = 0.7 * (1 - f0.pop / 0.5);
							g.globalAlpha = Math.max(0, (1 - f0.pop / 0.5) * 0.3 * power);
							g.beginPath();
							g.ellipse(f0.x, 2, 3 + f0.pop * 26, 0.8 + f0.pop * 4, 0, 0, 6.283);
							g.stroke();
							g.globalAlpha = 1;
							continue;
						}
						var fx0 = f0.x + Math.sin(f0.age * 2.2 + f0.ph) * 5;
						// На подъёме пузырь растёт: давление падает, и к
						// поверхности он доходит крупнее, чем оторвался.
						var fr0 = f0.r * (1 + Math.min(0.7, (860 - f0.y) / 2600));
						var fd0 = Math.min(1, f0.age * 3.5) * Math.min(1, (900 - f0.y) / 120);
						g.strokeStyle = K.crestLit;
						g.lineWidth = 0.7;
						g.globalAlpha = Math.max(0, fd0 * 0.32 * power);
						g.beginPath();
						g.arc(fx0, f0.y, fr0, 0, 6.283);
						g.stroke();
						// Блик: одна дуга у верхнего края. Без неё пузырь
						// читается как окружность, а с ней — как пузырь.
						g.globalAlpha = Math.max(0, fd0 * 0.4 * power);
						g.beginPath();
						g.arc(fx0 - fr0 * 0.3, f0.y - fr0 * 0.3, fr0 * 0.45, 3.6, 5.1);
						g.stroke();
}

					g.globalAlpha = 1;
					for (var d = 0; d < darters.length; d++) {
						var f = darters[d];
						f.alarm = Math.max(0, f.alarm - DT);
						if (f.alarm > 0) {
							var dx = f.x - px;
							var dy = f.y - py;
							var dist = Math.sqrt(dx * dx + dy * dy);
							if (dist > 0.5 && dist < 360) f.a += angDiff(Math.atan2(dy, dx), f.a) * Math.min(1, DT * 3.4);
						} else {
							f.a += Math.sin(T * 0.35 + f.ph) * DT * 0.55;
						}
						var want = f.sp * (1 + 3.2 * (f.alarm / 1.5));
						f.cur += (want - f.cur) * Math.min(1, DT * 2.4);
						f.x += Math.cos(f.a) * f.cur * DT;
						f.y += Math.sin(f.a) * f.cur * DT;
						if (f.x < -50) d.x = W + 50;
						if (d.x > W + 50) d.x = -50;
						if (d.y < -50) d.y = H + 50;
						if (d.y > H + 50) d.y = -50;
						drawFish(f, (0.2 + 0.6 * (f.alarm / 1.5)) * power);
					}
					g.globalAlpha = 1;
				}

				/**
				 * Оставить возмущение в воде.
				 * @returns {void}
				 */
				/**
				 * Оставить возмущение в воде.
				 *
				 * @param {number} x - координата.
				 * @param {number} y - координата.
				 * @param {number} a - угол движения курсора.
				 * @param {number} s - сила, по скорости движения.
				 * @param {boolean} burst - признак клика.
				 * @returns {void}
				 */
				function disturb(x, y, a, s, burst) {
					var strength = Math.min(1, s);
					if (strength < 0.08) return;
					wakes.push({ x: x, y: y, a: a, t0: T, s: strength, burst: burst === true, ph: T * 11.3 });
					if (wakes.length > 40) wakes.splice(0, wakes.length - 40);
				}

				/**
				 * След, а не набор всплесков: между прошлой и текущей точкой
				 * рассыпается гребень за гребнем, и сила каждого растёт со
				 * скоростью движения мыши.
				 * @returns {void}
				 */
				function onMove(event) {
					if (!run.enabled) return;
					var x = event.clientX;
					var y = event.clientY;
					px = x;
					py = y;
					if (!primed) {
						lastX = x;
						lastY = y;
						lastT = T;
						primed = true;
						return;
					}
					var dx = x - lastX;
					var dy = y - lastY;
					var dist = Math.sqrt(dx * dx + dy * dy);
					if (dist < 2) return;
					var gap = Math.max(0.006, T - lastT);
					var s = Math.min(1, 0.2 + (dist / gap) / 48);
					var steps = Math.min(10, Math.max(1, Math.round(dist / 16)));
					for (var k = 1; k <= steps; k++) {
						var u = k / steps;
						disturb(lastX + dx * u, lastY + dy * u, lastA, s * (0.35 + 0.65 * u), false);
					}
					if (froth.length < 70) {
	for (var fo = 0; fo < 3; fo++) {
		froth.push({ x: x + (rnd() - 0.5) * 14, y: y + 6 + rnd() * 10, r: 0.6 + rnd() * 1.4, age: 0, ph: rnd() * 7 });
	}
}
lastA = Math.atan2(dy, dx);
					pool.x = x;
					pool.y = y;
					pool.a = lastA;
					pool.t0 = T;
					for (var i = 0; i < darters.length; i++) {
						var d = darters[i];
						var ax = d.x - x;
						var ay = d.y - y;
						var dd = ax * ax + ay * ay;
						if (dd < 129600) {
							var level = 0.6 + (1 - Math.sqrt(dd) / 360) * 0.9;
							if (level > d.alarm) d.alarm = level;
						}
					}
					lastX = x;
					lastY = y;
					lastT = T;
				}

				/**
				 * Клик: всплеск во все стороны — тоже гребнями, не кольцом.
				 * @returns {void}
				 */
				function onDown(event) {
					if (!run.enabled) return;
					px = event.clientX;
					py = event.clientY;
					disturb(px, py, lastA, 1, true);
					pool.x = px;
					pool.y = py;
					pool.a = lastA;
					pool.t0 = T;
					for (var i = 0; i < darters.length; i++) {
						var d = darters[i];
						var ax = d.x - px;
						var ay = d.y - py;
						if (ax * ax + ay * ay < 144400) d.alarm = 1.5;
					}
				}

				doc.addEventListener("pointermove", onMove, { passive: true });
				doc.addEventListener("pointerdown", onDown, { passive: true });
				// Здесь обычный браузерный бандл, а не динамический пакет: глобальные
				// доступны, и кадры ведёт requestAnimationFrame — он же синхронизирован
				// с перерисовкой окна, в отличие от таймера с фиксированным шагом.
				var handle = globalThis.requestAnimationFrame(function step() {
					frame();
					handle = globalThis.requestAnimationFrame(step);
				});
				return function () {
					globalThis.cancelAnimationFrame(handle);
					doc.removeEventListener("pointermove", onMove);
					doc.removeEventListener("pointerdown", onDown);
					if (view) view.removeEventListener("resize", onResize);
				};
			}, [node]);

			return React.createElement("canvas", {
				ref: setNode,
				className: "dsh-ocean-surface",
				"aria-hidden": "true"
			});
		}

		/** Панель темы в общих настройках: выключатель и два ползунка. */
		function Controls(props) {
			var run = props.run;
			var saved = React.useState(0);
			var refresh = saved[1];
			/**
			 * Один ползунок панели.
			 * @returns {object} элемент React.
			 */
			function slider(label, value, min, max, onChange) {
				return React.createElement("label", { className: "dsh-ocean-row", key: label },
					React.createElement("span", { className: "dsh-ocean-name" }, label),
					React.createElement("span", { className: "dsh-ocean-track" },
						React.createElement("input", {
							type: "range",
							min: String(min),
							max: String(max),
							step: "5",
							value: String(value),
							onChange: function (event) {
								onChange(Number(event.target.value));
								props.persist();
								props.requestRepaint();
								refresh(function (n) { return n + 1; });
							}
						})
					),
					React.createElement("span", { className: "dsh-ocean-value" }, value + "%")
				);
			}
			return React.createElement("div", { className: "dsh-ocean-panel" },
				React.createElement("label", { className: "dsh-ocean-row" },
					React.createElement("span", { className: "dsh-ocean-name" }, "Океан"),
					React.createElement("span", { className: "dsh-ocean-track" },
						React.createElement("input", {
							type: "checkbox",
							checked: run.enabled,
							onChange: function (event) {
								run.enabled = Boolean(event.target.checked);
								props.persist();
								props.requestRepaint();
								refresh(function (n) { return n + 1; });
							}
						})
					),
					React.createElement("span", { className: "dsh-ocean-value" }, run.enabled ? "вкл" : "выкл")
				),
				slider("Плотность жизни", Math.round(run.density * 100), 0, 100, function (v) { run.density = v / 100; }),
				slider("Яркость воды", Math.round(run.tint * 100), 20, 100, function (v) { run.tint = v / 100; }),
				React.createElement("div", { className: "dsh-ocean-row" },
					React.createElement("span", { className: "dsh-ocean-name dsh-ocean-mode" }, "Палитра"),
					React.createElement("span", { className: "dsh-ocean-track dsh-ocean-mode" },
						run.scheme === "light" ? "мелкая, солнечная" : "глубина, ночная")
				),
					React.createElement("div", { className: "dsh-ocean-row" },
						React.createElement("span", { className: "dsh-ocean-name dsh-ocean-mode" }, "Сборка"),
						React.createElement("span", { className: "dsh-ocean-track dsh-ocean-mode" }, "v63: стекло переживает переключение схемы — тема и сцена больше не застывают")
					)
			);
		}

		/**
		 * Поднять тему: токены, фон документа, верхний слой и панель настроек.
		 * @param {object} ctx - контекст клиентского плагина.
		 * @returns {void}
		 */
		function apply(ctx) {
			// Ни сцена, ни слоты не ждут сервисы: они поднимаются всегда, а
			// доступ к теме и слотам берётся в собственных эффектах ниже —
			// браузерная половина грузится раньше, чем эти сервисы появляются.
			var prefs = loadPrefs();
			// Настройки приходят из localStorage сырыми. Раньше отсюда бралось
			// `enabled: false` как есть, и одна стылая запись выключала тему
			// навсегда — снаружи это неотличимо от «плагин сломался». Поэтому
			// значения зажимаются, а выключение вынесено в отдельное поле,
			// которым управляет только панель.
			var storedOff = prefs.turnedOff === true;
			var run = {
				enabled: !storedOff,
				density: clamp01(typeof prefs.density === "number" ? prefs.density : 1, 0.35, 1.6),
				tint: clamp01(typeof prefs.tint === "number" ? prefs.tint : 0.8, 0.2, 1),
				scheme: "dark"
			};

			var repaint = null;
			var repaintTimer = null;

			/** Отложить пересборку сцены: ползунок не должен перерисовывать фон на каждый пиксель. */
			function requestRepaint() {
				if (repaintTimer) repaintTimer();
				if (repaint === null) return;
				repaintTimer = ctx.timeout(function () {
					repaintTimer = null;
					if (repaint) repaint();
				}, 150);
			}

			ctx.effect(function () {
				var dropStyle = null;
				var dropLayer = null;
				var LAYER_CLASS = "dsh-ocean-layer";
				/**
				 * Слой картины.
				 *
				 * Отдельным элементом, а не фоном документа: оболочка кладёт
				 * непрозрачный фон на `#root`, и картинка на `html, body` оказывается
				 * за ним — плагин работает, а океана не видно. Слой с z-index -1
				 * внутри изолированного контекста body встаёт между фоном страницы
				 * и содержимым приложения.
				 *
				 * Слоя самого по себе мало: он виден, только если `#root` прозрачен,
				 * а прозрачность задаёт плагин — см. правила слоёв ниже. Пока этого
				 * не было, океан зависел от того, стеклянная ли сейчас тема
				 * оболочки, и пропадал после её обновления.
				 *
				 * @param {string} url - готовая ссылка на сцену.
				 * @param {object} page - документ.
				 * @returns {Function} снятие слоя.
				 */
				// Живой водолаз: холст внутри слоя и его состояние. Объявлено здесь,
				// а не внутри placeLayer, потому что к нему обращается и paint().
				var live = { node: null, stop: null, colors: null };

				function placeLayer(url, page) {
					// Слой переиспользуется, если он уже в документе: оболочка
					// пересобирает содержимое body, и прежняя версия добавляла
					// второй слой поверх, оставляя первый висеть навсегда.
					//
					// Ищем перебором, а не запросом по классу: слой всегда прямой
					// потомок body, обходить ровно один уровень, и код не зависит от
					// того, как оболочка реализует querySelector.
					var el = null;
					var kids = page.body.children || [];
					for (var ki = 0; ki < kids.length; ki++) {
						var name = kids[ki].className;
						if (name === LAYER_CLASS || (name && String(name).split(/\s+/).indexOf(LAYER_CLASS) >= 0)) {
							el = kids[ki];
							break;
						}
					}
					if (el === null) {
						el = page.createElement("div");
						el.className = LAYER_CLASS;
						el.setAttribute(CSS_ATTR, "layer");
						page.body.appendChild(el);
					}
					// Холст добавляется один раз и переиспользуется при перерисовке:
					// оболочка пересобирает содержимое body, и второй холст поверх
					// первого означал бы вдвое больше работы и вдвое прозрачнее фон.
					if (el.firstChild === null) {
						live.node = page.createElement("canvas");
						live.node.className = "dsh-ocean-live";
						live.node.setAttribute("aria-hidden", "true");
						el.appendChild(live.node);
					}
					el.style.backgroundImage = url;
					return function () {
						if (el.parentNode) el.parentNode.removeChild(el);
					};
				}
				// ── живой водолаз ──
				//
				// Всё, что здесь, считается по кадрам: маршрут случайный, курс поворачивает
				// по направлению движения, конечности двигаются. Запечённая сцена этого
				// не умеет: у элемента один путь, и он повторяется.
				var PX = 57;
				var MAXD = 3;
				// Модуль не бросает наружу ни на чём. Любая неудача — нет getContext,
				// нулевые размеры, неожиданный хост — даёт освободитель, который
				// ничего не делает, и плагин продолжает жить без водолаза.
				function startLive(colors) {
					try {
					if (live.node === null || live.stop !== null) return;
					var cv = live.node;
					var gc = cv.getContext("2d");
					if (gc === null) return;
					var view = globalThis.document.defaultView;
					var C = colors;
					var lseed = 246813;
					function r() {
						lseed = (lseed * 1664525 + 1013904223) % 4294967296;
						return lseed / 4294967296;
					}
					var W = 0;
					var H = 0;
					function fit() {
						var dpr = view && typeof view.devicePixelRatio === "number" ? view.devicePixelRatio : 1;
						var box = cv.getBoundingClientRect();
						W = box.width || (view && view.innerWidth) || 1280;
						H = box.height || (view && view.innerHeight) || 800;
						cv.width = Math.max(1, Math.round(W * dpr));
						cv.height = Math.max(1, Math.round(H * dpr));
						gc.setTransform(dpr, 0, 0, dpr, 0, 0);
					}
					fit();
					if (view) view.addEventListener("resize", fit);
					// Очередь: в очереди водолаз ещё не выныривал и ждёт своего выхода.
					var q = [];
					for (var qi = 0; qi < MAXD; qi++) {
						q.push({ wait: 6 + r() * 90 });
					}
					var sw = [];
					var last = 0;
					function spawn() {
						return {
							x: -PX * 2.5,
							y: H * (0.22 + r() * 0.6),
							hd: 0,
							sp: PX * (0.8 + r() * 0.9),
							turn: (r() - 0.5) * 0.5,
							tx: 0,
							ty: 0,
							tleft: 0,
							ph: r() * 6.3,
							kick: 0.5 + r() * 0.5,
							up: 0,
							hdTo: 0,
							scale: 0.86 + r() * 0.28
						};
					}
					function limb(gc2, d, ang, ox, oy) {
						gc.save();
						gc.translate(ox, oy);
						gc.rotate(ang);
						gc.translate(-ox, -oy);
						gc.beginPath();
						gc.moveTo(d[0], d[1]);
						gc.bezierCurveTo(d[2], d[3], d[4], d[5], d[6], d[7]);
						gc.bezierCurveTo(d[8], d[9], d[10], d[11], d[0], d[1]);
						gc.fillStyle = C.body;
						gc.fill();
						gc.restore();
					}
					function one(gc2, d) {
						gc.beginPath();
						gc.moveTo(d[0], d[1]);
						gc.bezierCurveTo(d[2], d[3], d[4], d[5], d[6], d[7]);
						gc.bezierCurveTo(d[8], d[9], d[10], d[11], d[0], d[1]);
						gc.fillStyle = C.body;
						gc.fill();
					}
					function draw(dv) {
						var u = (PX * dv.scale) / 74;
						var k = Math.sin(dv.ph);
						gc.save();
						gc.translate(dv.x, dv.y);
						gc.rotate(dv.hd);
						gc.scale(u, u);
						limb(gc, [-16, 3.2, -20, 4.8, -23.4, 7.4, -25.6, 10.2, -23.6, 6.2, -20.6, 3.8, -17.4, 2.2], k * 5, 0, 0);
						limb(gc, [-16, 0.8, -21, 1.2, -26, 1.4, -32, 1.2, -26, 3.4, -21, 3.8, -16, 3.2], -k * 5, 0, 0);
						one(gc, [-2, 5.2, -8, 8.4, -15, 8.4, -19, 5.2, -15, 2.2, -8, 2.2, -2, 5.2]);
						gc.beginPath();
						gc.moveTo(-3, 4.4);
						gc.bezierCurveTo(-7, 6.6, -13, 6.8, -17, 5);
						gc.bezierCurveTo(-13, 2.8, -7, 2.8, -3, 4.4);
						gc.strokeStyle = C.rim;
						gc.globalAlpha = 0.5;
						gc.lineWidth = 0.7;
						gc.stroke();
						gc.globalAlpha = 1;
						limb(gc, [8, 2.6, 13, 3.6, 18, 2.8, 23, 0.4, 21, 4.6, 15, 6.2, 7, 5.4], Math.sin(dv.ph * 0.42) * 9, 0, 0);
						limb(gc, [6, 4.4, 4, 8.4, 0, 11.4, -5, 12.6, -2, 8.6, -0.4, 5, 0.6, 2.4], -Math.sin(dv.ph * 0.42) * 14, 0, 0);
						gc.beginPath();
						gc.moveTo(10, 0);
						gc.bezierCurveTo(10, 3.6, 4, 5.6, -4, 5.6);
						gc.bezierCurveTo(-11, 5.6, -15, 3.4, -18, 1.8);
						gc.bezierCurveTo(-15, -2, -11, -4.4, -4, -4.8);
						gc.bezierCurveTo(4, -5.2, 10, -3.2, 10, 0);
						gc.fillStyle = C.body;
						gc.fill();
						gc.strokeStyle = C.rim;
						gc.globalAlpha = 0.28;
						gc.lineWidth = 0.5;
						gc.stroke();
						gc.globalAlpha = 1;
						gc.save();
						gc.translate(13, -1);
						gc.rotate(Math.sin(dv.ph * 0.5) * 5);
						gc.beginPath();
						gc.arc(1, 0, 3.6, 0, 6.283);
						gc.fillStyle = C.body;
						gc.fill();
						gc.beginPath();
						gc.moveTo(-3, -2.4);
						gc.bezierCurveTo(-0.4, -3.6, 2.6, -3, 3.8, -1.2);
						gc.bezierCurveTo(1.6, -1.6, -0.8, -1.8, -3, -1.6);
						gc.fill();
						gc.beginPath();
						gc.ellipse(3.6, -0.4, 2.6, 2, 0, 0, 6.283);
						gc.fillStyle = C.rim;
						gc.fill();
						gc.restore();
						limb(gc, [-31, 0.6, -38, -0.2, -45, -0.4, -52, 0.4, -45, 2.6, -38, 3.6, -31, 3.2], k * 15, -31, 2);
						limb(gc, [-26, 9.6, -32, 12, -38, 15, -43, 18, -37, 16.4, -31, 14.2, -26, 12.4], -k * 15, -26, 11);
						for (var bi = 0; bi < 3; bi++) {
							var bt = (dv.ph * 0.5 + bi * 0.33) % 1;
							gc.beginPath();
							gc.arc(20 - bt * 16, -9 - bt * 64, 1.7 - bt * 0.7, 0, 6.283);
							gc.fillStyle = C.bub;
							gc.globalAlpha = 0.42 * (1 - bt);
							gc.fill();
						}
						gc.globalAlpha = 1;
						gc.restore();
					}
					function step2(now) {
						// Шаг ограничен сверху: после сворачивания окна первый кадр не должен
						// отыграть минуту хода разом.
						var DT = last === 0 ? 0.033 : Math.min(0.05, (now - last) / 1000);
						last = now;
						for (var i = sw.length - 1; i >= 0; i--) {
							var dv = sw[i];
							dv.ph += dtKick(dv) * DT;
							if (dv.up > 0) {
								dv.hd += (dv.hdTo - dv.hd) * Math.min(1, 1.4 * DT);
								dv.x += Math.cos(dv.hd) * dv.sp * DT;
								dv.y += Math.sin(dv.hd) * dv.sp * DT;
								if (dv.y < -PX * 2.5) {
									q.push({ wait: 30 + r() * 90 });
									sw.splice(i, 1);
									continue;
								}
								continue;
							}
							dv.tleft -= DT;
							if (dv.tleft <= 0) {
								dv.tx = PX * 2 + r() * Math.max(1, W - PX * 4);
								dv.ty = H * (0.12 + r() * 0.74);
								dv.tleft = 3.5 + r() * 5;
							}
							// Блуждание двумя синусами разной частоты плюс подтягивание к точке.
							var tx = Math.cos(dv.tx - dv.x);
							var ty = Math.sin(dv.tx - dv.y);
							var tl = Math.sqrt(tx * tx + ty * ty) || 1;
							var want = Math.atan2(ty / tl, tx / tl);
							var w1 = Math.sin(dv.ph * 0.31) * 0.5;
							var w2 = Math.sin(dv.ph * 0.77 + 1.7) * 0.28;
							dv.hd += (w1 + w2 + dv.turn) * DT;
							dv.hd += (want - dv.hd) * 0.5 * DT;
							// У краёв кадра курс мягко заворачивается внутрь.
							if (dv.x < PX * 2) dv.hd += 0.8 * DT;
							if (dv.x > W - PX * 2) dv.hd -= 0.8 * DT;
							if (dv.y < H * 0.1) dv.hd -= 0.5 * DT;
							if (dv.y > H * 0.88) dv.hd += 0.5 * DT;
							dv.x += Math.cos(dv.hd) * dv.sp * DT;
							dv.y += Math.sin(dv.hd) * dv.sp * DT;
							if (r() < 0.0006) {
								// Решил вынырнуть: курс заворачивает вверх-влево, дальше только
								// ведёт его вверх до самого края.
								dv.up = 1;
								dv.hdTo = -1.82;
							}
							draw(dv);
						}
						if (sw.length < MAXD) {
							for (var k2 = 0; k2 < q.length; k2++) {
								q[k2].wait -= DT;
								if (q[k2].wait <= 0) {
									var nd = spawn();
									sw.push(nd);
									q.splice(k2, 1);
									break;
								}
							}
						}
					}
					function dtKick(dv) {
						return 2.4 * dv.kick;
					}
					// Кадры считает requestAnimationFrame: он синхронизирован с перерисовкой
					// окна и сам останавливается, когда вкладка уходит в фон.
					var hnd = 0;
						// Считаем подряд идущие неудачи: иначе модуль крутился бы и сыпал
						// ошибку в каждом кадре, ничего не рисуя.
						var fails = 0;
					function loop(now) {
						try {
							step2(now);
							fails = 0;
						} catch (err) {
							fails += 1;
							if (fails >= 6) {
								// Стоим и пишем один раз: иначе крутились бы и сыпали ошибку
								// в каждом кадре, ничего не рисуя.
								console.error("[ocean] живой водолаз встал после шести неудачных кадров", err);
								globalThis.cancelAnimationFrame(hnd);
								return;
							}
						}
						hnd = globalThis.requestAnimationFrame(loop);
					}
					hnd = globalThis.requestAnimationFrame(loop);
					return function () {
						globalThis.cancelAnimationFrame(hnd);
						if (view) view.removeEventListener("resize", fit);
					};
					} catch (err) {
						console.error("[ocean] живой водолаз сломался", err);
						return function () {};
					}
				}

				function paint() {
					if (dropStyle) {
						dropStyle();
						dropStyle = null;
					}
					if (dropLayer) {
						dropLayer();
						dropLayer = null;
					}
					// Прежний цикл останавливаем: paint() вызывается и при смене
					// темы, и два цикла на одном холсте рисовали бы в разные
					// цвета поверх друг друга.
					if (live.stop) {
						live.stop();
						live.stop = null;
					}					var scheme = SCHEMES[run.scheme === "light" ? "light" : "dark"];
					var url = 'url("data:image/svg+xml,' + encodeURIComponent(buildOcean(run)) + '")';
					var page = globalThis.document;
					// Цвет страницы ставится с !important: без него тема оболочки
				// перебивала его обычным правилом и подложка становилась светлой.
				dropStyle = insertStyle("document", "html,body{background-color:" + scheme.page + "!important}");
					if (page !== undefined && page.body !== undefined) {
						dropLayer = placeLayer(url, page);
					// Холст создан placeLayer в этом же вызове, и палитра берётся
					// та же, что и у сцены: на смене темы перерисовка идёт вся.
					// Необязательное последним и под защитой: живой водолаз не имеет
					// права уронить океан. Раньше исключение здесь обрывало
					// инициализацию, а с ней сторож и возврат фона — и океан
					// пропадал навсегда, а не до следующей перерисовки.
					if (live.node !== null) {
						try {
							live.stop = startLive(scheme);
						} catch (err) {
							console.error("[ocean] живой водолаз не запустился", err);
						}
					}
					} else {
						// Запасной путь: полотно на окно целиком, как и в слое. Иначе при
						// отказе слоя обрезка вернётся, и ватерлиня снова уедет за край.
dropStyle = insertStyle("document", "html,body{background-color:" + scheme.page + ";background-image:" + url + ";background-size:100% 100%;background-position:center center;background-repeat:no-repeat;background-attachment:fixed}");
					}
				}
				repaint = paint;
				paint();
				// Сторож фона: при перезагрузке графа хост снимает наш блок стиля.
				// Пока плагин жив, возвращаем фон на место — иначе океан пропадает
				// до самого перезапуска DSH.
				var guard = setInterval(function () {
								if (dropLayer === null && dropStyle === null) return;
								var page = globalThis.document;
							if (page === undefined || typeof page.querySelector !== "function") return;
							if (page.querySelector('[' + CSS_ATTR + '="layer"]') !== null) return;
					if (page.querySelector('style[' + CSS_ATTR + '="document"]') !== null) return;
								paint();
				}, 2500);
				return function () {
					clearInterval(guard);
					if (live.stop) live.stop();
					live.stop = null;
					repaint = null;
					if (dropStyle) dropStyle();
					if (dropLayer) dropLayer();
				};
			});

			ctx.effect(function () {
				return insertStyle("plugin", PLUGIN_CSS);
			});

			// Порядок слоёв задаём явно: body создаёт контекст наложения,
			// картина встаёт под содержимым, а #root поднимается над ней.
			ctx.effect(function () {
				return insertStyle(
					"layer",
					// Прозрачность `#root` задаёт плагин, а не штатная тема оболочки.
					// Пока прозрачным её делала тема оболочки, океан был виден;
					// обновление оболочки сделало `#root` непрозрачным — и океан
					// пропал при живом плагине и зарегистрированных слотах: его
					// просто закрывали. `!important` перебивает любой неважный стиль
					// оболочки независимо от порядка вставки.
					//
					// Снимается только background-color, а не background целиком: иначе
					// пропали бы стеклянные градиенты панелей, ради которых тема и
					// затевалась. Прозрачной становится сплошная подложка, а
					// изображения и градиенты остаются.
					"body{position:relative;isolation:isolate}" +
					"html,body{background-color:transparent!important}" +
					"#root{position:relative;z-index:10;background-color:transparent!important}" +
				// Внутренние подложки оболочки (рамка окна, тело рабочей области,
				// боковая колонка) берут заливку из токенов темы, и плагин
				// перекрывает их своим слоем: там rgba с альфой, сквозь которую
				// видно воду. Правила `#root *{background-color:transparent}` и
				// `#root>*{…}` здесь больше нет: они были вынужденной мерой, пока
				// слой токенов до оболочки не доходил, и стирали стекло у всех
				// панелей разом. Слой работает — значит, прозрачность не нужна.
				"#root input,#root textarea,#root select{backdrop-filter:blur(6px)}" +
					// Полотно растягивается ровно на окно, а не вписывается. Правило cover
// обрезает картинку по меньшему из размеров, и на окне шире 16:9 срезает
// верх и низ: ватерлиня (y=3) уезжает за край окна, всплески лопнувших
// пузырей не видно, и пузырь исчезает, не дойдя до воды. С полотном на
// всё окно ватерлиной становится верхний край, сцена видна целиком, и
// ни одно движущееся тело не пересекает невидимый срез.
// Правило собирается ОДНИМ куском. Оно склеено из двух строк, и
// вставка чего-либо между ними уводит объявления второго куска в
// конец следующего правила: слой остаётся без pointer-events:none и
// начинает перехватывать клики по всему экрану. Разрывать склейку
// здесь нечем.
".dsh-ocean-layer{position:fixed;inset:0;z-index:-1;" +
"background-size:100% 100%;background-position:center center;" +
"background-repeat:no-repeat;pointer-events:none}" +
// Живой холст лежит ВНУТРИ слоя, а не в накладке оболочки. Слой при
// z-index −1, значит и холст под интерфейсом. В накладке поверх
// панелей водолаз всплывал бы поверх окон.
".dsh-ocean-live{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}"
				);
			});


			// Тема — единственный сервис, от которого плагин зависит по-настоящему:
			// он несёт палитру стекла и признак светлой/тёмной схемы. Сервис берётся
			// здесь, в собственном эффекте, а не один раз в apply: браузерная
			// половина плагина садится в граф раньше, чем `theme` появляется, и
			// `ctx.get("theme")` в apply отдавал undefined. Работает это только
			// потому, что сервис объявлен в `exports.inject`: fiber ждёт его
			// появления и перезапускает эффект сам.
			//
			// Слой накладывается ОДИН раз. Перекладывать его на каждое событие
			// `theme/change` нельзя: `overrideTokens` сам публикует `theme/change`,
			// слушатель звал бы его снова, и стекло уходило в бесконечную рекурсию
			// (RangeError: Maximum call stack size exceeded). Работает форма слоя:
			// каждому токену заданы ОБЕ схемы, и тема выбирает нужную сама. На
			// событии остаётся узнать схему и перерисовать сцену.
			ctx.effect(function () {
				var theme = ctx.get("theme");
				if (theme === undefined || theme === null) return;

				/** Прочитать схему из снимка темы. */
				function schemeOf(snapshot) {
					return snapshot && snapshot.active && snapshot.active.colorScheme === "light" ? "light" : "dark";
				}

				var dropTokens = null;
				try {
					var scheme = schemeOf(theme.getTheme());
					if (scheme !== run.scheme) {
						run.scheme = scheme;
						// Схема читается до первой отрисовки сцены: с светлой темой
						// пользователь иначе увидел бы первый тёмный кадр, а потом вздрог.
						requestRepaint();
					}
					// Слой накладывается ОДИН раз и несёт ОБЕ схемы сразу: тема
					// выбирает нужную сама при публикации снимка. Раньше в пару
					// клалась одна и та же величина для обоих ключей — слой
					// замирал на первой схеме, и при переключении темы панели
					// оставались стеклом ночной воды.
					var dark = buildTokens(false);
					var light = buildTokens(true);
					var pair = {};
					for (var key in dark) pair[key] = { light: light[key], dark: dark[key] };
					dropTokens = theme.overrideTokens("dsh-ocean-theme", pair);
				} catch (error) {
					// Стекло — украшение. Ошибка темы не должна уносить океан.
					console.error("[ocean] токены темы не применились", error);
				}

				return ctx.on("theme/change", function (snapshot) {
					var next = schemeOf(snapshot);
					if (next === run.scheme) return;
					// Схема сцены меняется, а слой стекла остаётся прежним: обе
					// схемы в нём уже заданы, и тема выбрала нужную сама.
					run.scheme = next;
					requestRepaint();
				});
			});
			// Слотов в apply нет: `ctx.get("slots")` делал весь плагин реактивным
			// к появлению сервиса — и отсюда «океан появился, а потом исчезает»:
			// контекст протухал, эффекты снимались, и apply вызывался заново.
			// Теперь слоты ищет собственный эффект, и океан от их появления
			// не зависит. Раннего выхода нет: пока сервиса нет, эффект ничего
			// не делает и ждёт перезапуска, когда сервис появится.
			ctx.effect(function () {
				var slots = ctx.get("slots");
				if (slots === undefined || slots === null) return;
	// Регистрация слотов — единственное место, где клиентский код может
	// упасть уже после того, как фон вставлен. На пересборке графа слот может
	// быть занят, повторная регистрация с тем же id бросает исключение, а
	// исключение из apply уносит волокно вместе с фоном. Поэтому каждая
	// регистрация стоит в своём try: сбой панели не должен уносить океан.
try {
		slots.inject("shell.overlay", function () {
			return slots.register(
				{ name: "shell.overlay", id: "dsh-ocean", order: -100, label: "Океан" },
				function () {
					return React.createElement(Surface, { run: run });
				}
			);
		});
} catch (error) {
		console.error("[ocean] слой воды не зарегистрирован", error);
}

try {
		slots.inject("settings.general.item", function () {
			return slots.register(
				{ name: "settings.general.item", id: "dsh-ocean", order: 30, label: "Океан" },
				function () {
					return React.createElement(Controls, {
						run: run,
						persist: function () { savePrefs(run); },
						requestRepaint: requestRepaint
					});
				}
			);
		});
} catch (error) {
		console.error("[ocean] панель настроек не зарегистрирована", error);
}
			});
		}
		exports.apply = apply;
		// Объявленные сервисы — это не украшение, а условие работы: fiber
		// ждёт их появления, и только после этого ctx.get начинает отдавать
		// живой сервис. С пустым inject эффекты темы и слотов выполнялись
		// один раз, видели «сервиса нет» и больше не перезапускались —
		// стекло не накладывалось, панель настроек не появлялась.
		//
		// `timer` обязателен по той же причине, но с обратной стороны: без него
		// `ctx.timeout` бросает «cannot get property "timer" without inject»
		// (dsh-cordis-client-runner/lib/client.js:347). Падал он прямо в
		// слушателе `theme/change`, то есть ВНУТРИ рассылки события, — и
		// обрывал её до подписчика макета. Из-за этого тема не могла
		// переключиться: страница оставалась тёмной, хотя сервис снимок уже
		// собирал. Плюс requestRepaint() зовёт ctx.timeout на пересборку сцены.
		exports.inject = ['theme', 'slots', 'timer'];
		return module.exports;
	}
});

    // @@theme-end dsh-ocean-theme@@

    // @@theme-begin dsh-veil-of-ulgard@@
    // ── вклеенный образ: dsh-veil-of-ulgard (1.3.1) ──
// Тема «Покров Ульгарда» — браузерная половина локального плагина
// `dsh-veil-of-ulgard`.
//
// ФОРМА ФАЙЛА. Это не ESM. `dsh-client-modules` читает файл как текст, склеивает
// с соседними бандлами и отдаёт браузеру обычным скриптом. Скрипт на верхнем
// уровне только РЕГИСТРИРУЕТ фабрику; всё её тело выполняется при первом импорте.
// Внутри фабрики — обычный CJS: `require` отдаёт зарегистрированные модули,
// `module.exports` — то, что потом разберёт загрузчик. Поэтому здесь не может
// быть ни `import`, ни `export`, ни JSX.
//
// ЧТО ГДЕ ЖИВЁТ. Сцена — отдельный слой .dsh-veil-layer с z-index -1, то есть под
// всем интерфейсом: токен `--dsw-alias-bg-base` при этом становится
// полупрозрачным стеклом, и сквозь него видна ночь. Внутри слоя — живой холст,
// на котором фонарь идёт за курсором и разгоняет тьму вокруг себя. Токены темы
// переопределяются сразу для светлой и тёмной палитр, так что переключатель
// «Светлая/Тёмная/Системная» в настройках работает штатно.
//
// ПОЧЕМУ СЛОЙ, А НЕ ФОН ДОКУМЕНТА. Оболочка кладёт непрозрачный фон на `#root`,
// и картинка на `html, body` оказывается за ним — плагин работает, а ночи не
// видно. Слой с z-index -1 внутри изолированного контекста body встаёт между
// фоном страницы и содержимым приложения.

__soveroTheme({
	id: "dsh-veil-of-ulgard",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		var React;
		try {
			React = require("react");
		} catch (error) {
			React = globalThis.React;
		}

		/** Ключ настроек темы в localStorage: включение, плотность, яркость, фонарь. */
		var PREFS_KEY = "dsh-veil-of-ulgard.prefs";

		/** Атрибут, под которым вставляется собственный CSS плагина. */
		var CSS_ATTR = "data-dsh-veil-of-ulgard";

		/** Источник слоя токенов: по нему тема снимает прежнее переопределение. */
		var TOKEN_SOURCE = "dsh-veil-of-ulgard";

		/**
		 * Ключ панели в левой колонке.
		 *
		 * Одно и то же значение служит id иконки в `sidebar.panellist` и ключом
		 * страницы в `main`: оболочка связывает их именно по совпадению, и
		 * разные значения оставили бы иконку без панели. Значение своё, не
		 * совпадающее со штатными (`plugins`, `conversation`, `mnemon`):
		 * повтор чужого id встал бы в ЧУЖУЮ ячейку и заменил её.
		 */
		var PANEL_ID = "dsh-veil-of-ulgard";

		/** Пространство имён словарей темы в сервисе локализации оболочки. */
		var NS = "dsh-veil-of-ulgard";

		// ─────────────────────────────────────────────────────────────────────
		// Словари
		// ─────────────────────────────────────────────────────────────────────
		//
		// Английский — источник набора ключей: русский обязан нести те же ключи,
		// иначе часть интерфейса молча осталась бы английской. Баланс словарей
		// проверяет дым (`tools/smoke.mjs`), а не глаз.
		//
		// Ключи с точками: `panel.*` — пункт левой панели, `page.*` — страница,
		// `card.*` — заголовки карточек, `field.*` — подписи настроек,
		// `state.*` и `note.*` — пояснения, `swatch.*` — образец палитры.

		/** Английский словарь (источник набора ключей). */
		var en = {
			"panel.label": "Veil of Ulgard",
			"page.title": "Veil of Ulgard",
			"page.subtitle":
				"A night over a dead city: towers in three planes, a veiled moon, mist, ravens and ash. " +
				"The lantern follows the pointer and drives the darkness back.",
			"card.veil.title": "Veil",
			"field.enabled": "Theme enabled",
			"state.on": "the night of Ulgard",
			"state.off": "the darkness has receded",
			"note.on": "The scene and the lantern are running. Turning the veil off restores the shell's own background.",
			"note.off": "The background is returned to the shell. The settings below are kept and wait for the veil to return.",
			"card.scene.title": "Scene",
			"field.density": "Density",
			"field.gloom": "Gloom",
			"note.scene":
				"“Density” sets how many towers, ravens and ash motes fill the scene. " +
				"“Gloom” sets how deeply the screen edges sink.",
			"card.lantern.title": "Lantern",
			"field.light": "Light",
			"note.lantern": "The light follows the pointer. Ash caught in the pool flares up and drifts toward the lantern.",
			"card.palette.title": "Theme palette",
			"note.palette":
				"The colours follow the shell's scheme: the light and dark palettes carry their own values, " +
				"and the Light/Dark/System switch works as usual.",
			"action.reset": "Restore defaults",
			"hint.storage": "Settings are stored in the browser under dsh-veil-of-ulgard.prefs.",
			"swatch.brand": "accent",
			"swatch.base": "backdrop",
			"swatch.layer1": "layer 1",
			"swatch.layer2": "layer 2",
			"swatch.text": "text",
			"swatch.border": "border",
		};

		/** Русский словарь: тот же набор ключей, что и в английском. */
		var ru = {
			"panel.label": "Покров Ульгарда",
			"page.title": "Покров Ульгарда",
			"page.subtitle":
				"Ночь над мёртвым городом: башни в три плана, луна за покровом, мгла, вороны и пепел. " +
				"Фонарь идёт за курсором и разгоняет тьму.",
			"card.veil.title": "Покров",
			"field.enabled": "Тема включена",
			"state.on": "ночь Ульгарда",
			"state.off": "тьма отступила",
			"note.on": "Сцена и фонарь работают. Выключение возвращает фон оболочке.",
			"note.off": "Фон возвращён оболочке. Настройки ниже сохраняются и ждут возвращения.",
			"card.scene.title": "Сцена",
			"field.density": "Плотность",
			"field.gloom": "Сумрак",
			"note.scene":
				"«Плотность» задаёт число башен, воронов и пепла. " +
				"«Сумрак» — насколько глубоко тонут края экрана.",
			"card.lantern.title": "Фонарь",
			"field.light": "Свет",
			"note.lantern": "Свет идёт за курсором. Пепел, попав в пятно, разгорается и льнёт к фонарю.",
			"card.palette.title": "Палитра темы",
			"note.palette":
				"Цвета следуют схеме оболочки: светлая и тёмная несут свои значения, " +
				"а переключатель «Светлая/Тёмная/Системная» работает штатно.",
			"action.reset": "Вернуть умолчания",
			"hint.storage": "Настройки хранятся в браузере под ключом dsh-veil-of-ulgard.prefs.",
			"swatch.brand": "акцент",
			"swatch.base": "подложка",
			"swatch.layer1": "слой 1",
			"swatch.layer2": "слой 2",
			"swatch.text": "текст",
			"swatch.border": "граница",
		};

		/** Язык по умолчанию, когда сервиса локализации нет. */
		var FALLBACK_LANG = "en";

		/**
		 * Подставить параметры в строку: `{name}` заменяется значением.
		 *
		 * @param {string} text - шаблон.
		 * @param {object} params - значения.
		 * @returns {string} готовая строка.
		 */
		function interpolate(text, params) {
			if (!params || typeof text !== "string") return text;
			return text.replace(/\{(\w+)\}/g, function (match, name) {
				return Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match;
			});
		}

		/**
		 * Язык по языку браузера. Нужен только как запасной путь: пока сервис
		 * локализации жив, выбор делает он, а не догадка.
		 *
		 * @returns {string} "ru" или "en".
		 */
		function detectLang() {
			try {
				var nav = globalThis.navigator;
				var raw = nav && (nav.language || (nav.languages && nav.languages[0]));
				if (typeof raw === "string" && raw.toLowerCase().indexOf("ru") === 0) return "ru";
			} catch (error) {
				/* нет navigator — берём язык по умолчанию */
			}
			return FALLBACK_LANG;
		}

		/**
		 * Собрать переводчик.
		 *
		 * Когда сервис локализации доступен, перевод идёт через него: он сам
		 * выбирает активный язык и держит общую цепочку отката. Свои словари
		 * при этом остаются последним рубежом — если ключа нет в слое сервиса,
		 * показывается наш текст, а не голое имя ключа.
		 *
		 * Без сервиса переводчик работает по языку браузера: плагин обязан
		 * читаться и в урезанной сборке.
		 *
		 * @param {object} locale - сервис локализации или undefined.
		 * @returns {{ t: (key: string, params?: object) => string, bound: boolean }}
		 */
		function makeTranslate(locale) {
			var dicts = { en: en, ru: ru };
			var bound = null;
			if (locale !== undefined && locale !== null && typeof locale.bind === "function") {
				try {
					bound = locale.bind(NS);
				} catch (error) {
					bound = null;
				}
			}
			/**
			 * Перевод с последним рубежом: свои словари.
			 * @param {string} key - ключ.
			 * @param {object} [params] - параметры.
			 * @returns {string} текст.
			 */
			function t(key, params) {
				if (bound !== null) {
					try {
						var text = bound(key, params);
						// Сервис отдаёт сам ключ, когда словаря нет: это видно в
						// интерфейсе как `page.title`, поэтому подменяем своим текстом.
						if (typeof text === "string" && text !== key) return text;
					} catch (error) {
						/* падение словаря не должно уносить панель */
					}
				}
				var dict = dicts[detectLang()] || en;
				var own = Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : en[key];
				if (typeof own !== "string") return key;
				return interpolate(own, params);
			}
			return { t: t, bound: bound !== null };
		}

		/**
		 * Округление до десятых: координаты SVG не должны тащить длинные числа.
		 * @param {number} n - значение.
		 * @returns {number} округлённое.
		 */
		function round(n) {
			return Math.round(n * 10) / 10;
		}

		/**
		 * Округление альфы до сотых: прозрачность в градиенте — дробь с двумя
		 * знаками, и длинные хвосты вроде `0.666666666666` тащат байты на
		 * каждую ступень тьмы.
		 *
		 * @param {number} n - значение.
		 * @returns {number} округлённое.
		 */
		function round2(n) {
			return Math.round(n * 100) / 100;
		}

		/**
		 * Прочитать сохранённые настройки. Любая поломка — просто значения по
		 * умолчанию.
		 * @returns {{ enabled?: boolean, density?: number, tint?: number, lantern?: number }} прочитанное.
		 */
		function loadPrefs() {
			try {
				var raw = globalThis.localStorage.getItem(PREFS_KEY);
				if (!raw) return {};
				var parsed = JSON.parse(raw);
				return parsed && typeof parsed === "object" ? parsed : {};
			} catch (error) {
				return {};
			}
		}

		/**
		 * Зажать число в рабочий диапазон.
		 * @param {number} value - проверенное значение.
		 * @param {number} min - нижняя граница.
		 * @param {number} max - верхняя граница.
		 * @returns {number} число в границах.
		 */
		function clamp01(value, min, max) {
			if (typeof value !== "number" || !isFinite(value)) return (min + max) / 2;
			return Math.min(max, Math.max(min, value));
		}

		/**
		 * Сохранить настройки. Приватный режим браузера может запретить запись —
		 * это не повод ронять тему.
		 * @param {object} prefs - значения настроек.
		 * @returns {void}
		 */
		function savePrefs(prefs) {
			try {
				prefs.turnedOff = run.enabled === false;
				globalThis.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
			} catch (error) {
				/* остаёмся в памяти до конца сессии */
			}
		}

		/**
		 * Вставить или обновить блок CSS плагина.
		 * @param {string} id - идентификатор блока внутри атрибута.
		 * @param {string} css - текст правил.
		 * @returns {() => void} функция, удаляющая блок.
		 */
		function insertStyle(id, css) {
			var head = globalThis.document.head;
			var selector = "style[" + CSS_ATTR + "=" + JSON.stringify(id) + "]";
			var tag = head.querySelector(selector);
			if (tag === null) {
				tag = globalThis.document.createElement("style");
				tag.setAttribute(CSS_ATTR, id);
				head.appendChild(tag);
			}
			tag.textContent = css;
			return function () {
				if (tag.parentNode !== null) tag.parentNode.removeChild(tag);
			};
		}

		/**
		 * Детерминированный генератор: сцена обязана быть одинаковой при каждой
		 * перерисовке, иначе переключение схемы «перетасовывало» бы башни.
		 * @param {number} seed - зерно.
		 * @returns {() => number} генератор в диапазоне [0, 1).
		 */
		function rng(seed) {
			var s = seed >>> 0;
			return function () {
				s = (s * 1664525 + 1013904223) >>> 0;
				return s / 4294967296;
			};
		}

		// ─────────────────────────────────────────────────────────────────────
		// Палитры
		// ─────────────────────────────────────────────────────────────────────

		/**
		 * Палитры сцены. Тёмная — ночь Ульгарда; светлая — серое утро, когда
		 * покров истончился и пепел лежит на камне. Силуэты общие, цвета разные.
		 */
		var SCHEMES = {
			dark: {
				skyTop: "#000103",
				skyMid: "#03050a",
				skyLow: "#070b12",
				horizon: "#0e141d",
				glowWarm: "#22160a",
				moon: "#c4beac",
				moonGlow: "#e2d6b4",
				cloud: "#070b13",
				cloudEdge: "#131b2a",
				spireFar: "#111927",
				spireMid: "#0b1220",
				spireNear: "#070c16",
				gate: "#05080f",
				ground: "#080c14",
				crack: "#121a28",
				window: "#ffb44a",
				ember: "#e8a24a",
				emberHot: "#ffdca6",
				raven: "#060a11",
				mist: "#384154",
				lantern: "#f0c070",
				lanternCore: "#fff2cc",
				page: "#010206",
			},
			light: {
				skyTop: "#a6a194",
				skyMid: "#bcb5a4",
				skyLow: "#cdc5b1",
				horizon: "#dcd2b8",
				glowWarm: "#e0c89a",
				moon: "#fffdf6",
				moonGlow: "#fff6dc",
				cloud: "#c0baac",
				cloudEdge: "#ddd7c9",
				spireFar: "#9a9588",
				spireMid: "#7c7768",
				spireNear: "#403c33",
				gate: "#3a3529",
				ground: "#a6a092",
				crack: "#857f6d",
				window: "#7a4e14",
				ember: "#b06a24",
				emberHot: "#d99a4c",
				raven: "#25231d",
				mist: "#a6a092",
				lantern: "#c99436",
				lanternCore: "#fff6de",
				page: "#c6c0b2",
			},
		};

		/**
		 * Токены темы: стекло панелей, границы, свет фонаря как акцент.
		 *
		 * Стекло полупрозрачно ровно настолько, чтобы сквозь панели читалась
		 * сцена, но текст оставался контрастным. Обе схемы задаются сразу:
		 * тема выбирает нужную сама, и панели следуют за переключателем.
		 *
		 * @param {boolean} light - светлая ли схема.
		 * @returns {Record<string, string>} значения токенов.
		 */
		function buildTokens(light) {
			return {
				"--dsw-alias-bg-base": light ? "rgba(222,214,196,0.52)" : "rgba(5,7,12,0.50)",
				"--dsw-alias-bg-layer-1": light ? "rgba(255,251,240,0.78)" : "rgba(13,17,26,0.76)",
				"--dsw-alias-bg-layer-2": light ? "rgba(246,240,224,0.84)" : "rgba(17,22,33,0.82)",
				"--dsw-alias-bg-overlay": light ? "rgba(255,252,244,0.95)" : "rgba(9,12,19,0.95)",
				"--dsw-alias-border-l1": light ? "rgba(92,74,42,0.18)" : "rgba(206,174,112,0.14)",
				"--dsw-alias-border-l2": light ? "rgba(92,74,42,0.32)" : "rgba(206,174,112,0.28)",
				"--dsw-alias-brand-primary": light ? "#8a5a18" : "#d9a441",
				"--dsw-alias-label-primary": light ? "#2a2418" : "#e8e0d0",
				"--dsw-alias-label-secondary": light ? "#6a5f4a" : "#9a9186",
				"--dsw-alias-state-error-primary": light ? "#a8262a" : "#e05a5a",
				"--dsw-alias-state-success-primary": light ? "#3a6b34" : "#6aa84f",
				"--dsw-alias-state-warn-primary": light ? "#8a6410" : "#e0b040",
				"--dsw-specific-sidebar-fill": light ? "rgba(255,251,240,0.58)" : "rgba(7,10,17,0.56)",
			};
		}

		// ─────────────────────────────────────────────────────────────────────
		// Сцена
		// ─────────────────────────────────────────────────────────────────────

		/**
		 * Анимации сцены. Всё это CSS внутри SVG-фона, а не JS: движется сам
		 * браузер, и сцена не тратит кадры на то, что умеет композитор.
		 */
		var SCENE_STYLE =
			"<style>" +
			// Мгла идёт в две стороны: слои на разной глубине не должны
			// двигаться синхронно, иначе читаются как одна лента.
			"@keyframes vg-mist{from{transform:translateX(-320px)}to{transform:translateX(1920px)}}" +
			"@keyframes vg-mist-back{from{transform:translateX(1920px)}to{transform:translateX(-320px)}}" +
			// Пепел поднимается и гаснет: вверх, в сторону, в ничто.
			"@keyframes vg-rise{0%{transform:translateY(60px);opacity:0}" +
			"12%{opacity:1}70%{opacity:.85}100%{transform:translateY(-820px);opacity:0}}" +
			"@keyframes vg-flick{0%,100%{opacity:.35}50%{opacity:1}}" +
			// Ворон: каждое крыло вращается ВОКРУГ ПЛЕЧА, тело неподвижно.
			//
			// Прежний взмах сжимал по вертикали весь силуэт целиком
			// (`scaleY` на всей фигуре): тело тоже сплющивалось, и птица
			// читалась рычагом механизма, а не живым существом. Здесь крылья —
			// отдельные фигуры, выходящие из начала координат, поэтому
			// `rotate()` без указания центра вращает каждое вокруг собственного
			// плеча (у SVG-элемента `transform-origin` по умолчанию — начало
			// системы координат). Тело и хвост остаются на месте.
			//
			// Левое крыло — зеркало правого, поэтому знак угла обратный: иначе
			// крылья хлопали бы в одну сторону и птица кувыркалась.
			"@keyframes vg-wing-r{0%,100%{transform:rotate(-15deg)}45%{transform:rotate(21deg)}}" +
			"@keyframes vg-wing-l{0%,100%{transform:rotate(15deg)}45%{transform:rotate(-21deg)}}" +
			// Планирование: крылья почти неподвижны, лишь медленно дышат.
			// Половина воронов парит, половина машет — иначе стая выглядит
			// заводной игрушкой, выпущенной одним заводом.
			"@keyframes vg-glide-r{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(-1deg)}}" +
			"@keyframes vg-glide-l{0%,100%{transform:rotate(4deg)}50%{transform:rotate(1deg)}}" +
			"@keyframes vg-cross{from{transform:translateX(-200px)}to{transform:translateX(1800px)}}" +
			"@keyframes vg-cross-back{from{transform:translateX(1800px)}to{transform:translateX(-200px)}}" +
			// Луна за покровом: дыхание света, а не мигание.
			"@keyframes vg-halo{0%,100%{opacity:.55}50%{opacity:.9}}" +
			"@keyframes vg-sway{0%,100%{transform:translateY(0)}50%{transform:translateY(-14px)}}" +
			// Свет в окне: тёплое дыхание, а не ровная заливка. Разные окна
			// дышат вразнобой — одинаковый ритм читался бы гирляндой.
			"@keyframes vg-window{0%,100%{opacity:.72}50%{opacity:1}}" +
			"@keyframes vg-window-slow{0%,100%{opacity:.55}50%{opacity:.92}}" +
			"</style>";

		/**
		 * Изломанная башня: силуэт с рваной вершиной.
		 *
		 * @param {number} x - центр основания.
		 * @param {number} w - ширина.
		 * @param {number} h - высота.
		 * @param {number} base - ордината основания.
		 * @param {string} col - цвет заливки.
		 * @param {() => number} r - генератор.
		 * @returns {string} элемент path.
		 */
		function spire(x, w, h, base, col, r) {
			var top = base - h;
			var half = w / 2;
			var pts = [];
			// Левый склон: ступенчатые заломы, как у осыпавшейся кладки.
			var steps = 4 + Math.floor(r() * 3);
			for (var i = 0; i <= steps; i++) {
				var u = i / steps;
				var px = x - half * (1 - u * 0.28) + (r() - 0.5) * w * 0.16;
				var py = base - h * u;
				pts.push([px, py]);
			}
			// Рваная вершина.
			var crown = 2 + Math.floor(r() * 3);
			for (var c = 1; c <= crown; c++) {
				var t = c / (crown + 1);
				pts.push([x - half * 0.72 + w * 1.44 * t, top + (r() - 0.5) * h * 0.12]);
			}
			// Правый склон.
			for (var j = steps; j >= 0; j--) {
				var v = j / steps;
				pts.push([x + half * (1 - v * 0.28) + (r() - 0.5) * w * 0.16, base - h * v]);
			}
			var d = "M" + round(pts[0][0]) + " " + round(pts[0][1]);
			for (var k = 1; k < pts.length; k++) d += "L" + round(pts[k][0]) + " " + round(pts[k][1]);
			d += "Z";
			return "<path d='" + d + "' fill='" + col + "'/>";
		}

		/**
		 * Крепостная башня: тело с расширением книзу, ярус карниза и конический
		 * шпиль. Читается как архитектура, а не как камень: у силуэта есть
		 * вертикаль, сужение и завершение.
		 *
		 * @param {number} x - центр основания.
		 * @param {number} w - ширина у основания.
		 * @param {number} h - высота тела.
		 * @param {number} base - ордината основания.
		 * @param {string} col - цвет заливки.
		 * @param {string} edge - цвет кромки (свет со стороны луны).
		 * @param {boolean} lit - рисовать ли окна.
		 * @param {string} windowCol - цвет окон.
		 * @param {() => number} r - генератор.
		 * @returns {string} разметка башни.
		 */
		function tower(x, w, h, base, col, edge, lit, windowCol, r) {
			var top = base - h;
			var half = w / 2;
			var waist = half * 0.72;
			// Тело: трапеция с лёгким изломом — стены не бывают идеально прямыми.
			var body =
				"M" + round(x - half) + " " + round(base) +
				"L" + round(x - waist + (r() - 0.5) * 3) + " " + round(top + 14) +
				"L" + round(x + waist + (r() - 0.5) * 3) + " " + round(top + 14) +
				"L" + round(x + half) + " " + round(base) + "Z";
			var out = "<path d='" + body + "' fill='" + col + "'/>";
			// Кромка со стороны луны (луна справа): тонкая светлая грань.
			out +=
				"<path d='M" + round(x + waist) + " " + round(top + 14) +
				"L" + round(x + half) + " " + round(base) +
				"L" + round(x + half - 2.4) + " " + round(base) +
				"L" + round(x + waist - 2.4) + " " + round(top + 14) + "Z' fill='" + edge + "' opacity='.5'/>";
			// Карниз: короткая полка, отделяющая тело от шпиля.
			out +=
				"<rect x='" + round(x - waist - 3) + "' y='" + round(top + 6) + "' width='" + round(waist * 2 + 6) +
				"' height='5' fill='" + col + "'/>";
			// Конический шпиль.
			var sh = 26 + r() * 46;
			out +=
				"<path d='M" + round(x - waist) + " " + round(top + 6) +
				"L" + round(x) + " " + round(top + 6 - sh) +
				"L" + round(x + waist) + " " + round(top + 6) + "Z' fill='" + col + "'/>";
			// Окна: редкие, тёплые, только на средних и ближних башнях.
			//
			// Свет в окне — не прямоугольник, а ДВА слоя: широкий ореол и ядро.
			// Одна заливка читалась цветной наклейкой на камне; ореол вокруг
			// пятна даёт ощущение, что за окном горит огонь, а не светится
			// краска. Ореол рисуется через `filter='url(#vgWindowGlow)'`.
			//
			// Окна дышат вразнобой: у каждого своя длительность и своя задержка.
			// Одинаковый ритм превращал башню в гирлянду.
			if (lit) {
				var rows = Math.max(1, Math.floor(h / 110));
				// Ядро: яркая точка.
				out += "<g fill='" + windowCol + "'>";
				for (var ry = 0; ry < rows; ry++) {
					var wy = top + 44 + ry * (h / (rows + 1)) * 0.66;
					if (wy > base - 28) break;
					var cols = r() < 0.55 ? 1 : 2;
					for (var cx2 = 0; cx2 < cols; cx2++) {
						if (r() < 0.42) continue;
						var wx = x - (cols === 1 ? 0 : 7) + cx2 * 14 + (r() - 0.5) * 3;
						var ww = round(2.6 + r() * 1.4);
						var wh = round(4 + r() * 3);
						// Дыхание: медленное у одних, частое у других.
						var slow = r() < 0.5;
						var wdur = slow ? round(5 + r() * 4) : round(2.4 + r() * 2);
						var wdel = round(-r() * wdur);
						var wanim = slow ? "vg-window-slow" : "vg-window";
						// Ореол: то же пятно, но размытое и крупнее.
						out +=
							"<rect x='" + round(wx - ww) + "' y='" + round(wy - wh) + "' width='" + round(ww * 3) +
							"' height='" + round(wh * 3) + "' filter='url(#vgWindowGlow)' opacity='.5' " +
							"style='animation:" + wanim + " " + wdur + "s ease-in-out infinite;animation-delay:" +
							wdel + "s'/>";
						// Ядро.
						out +=
							"<rect x='" + round(wx) + "' y='" + round(wy) + "' width='" + ww + "' height='" + wh +
							"' style='animation:" + wanim + " " + wdur + "s ease-in-out infinite;animation-delay:" +
							wdel + "s'/>";
					}
				}
				out += "</g>";
			}
			return out;
		}

		/**
		 * Разрушенная арка врат: две опоры, стрельчатый свод и рваная правая
		 * опора.
		 *
		 * Пролом вырезан В САМОМ силуэте, а не наложен светлым пятном поверх:
		 * накладная фигура читалась заплатой, а не дырой в кладке — в светлой
		 * схеме особенно, где она совпадала по цвету с небом и выглядела
		 * графической ошибкой.
		 *
		 * @param {string} col - цвет камня.
		 * @param {string} dark - цвет проёма (небо за воротами).
		 * @returns {string} разметка.
		 */
		function gate(col, dark) {
			// Правая опора обломана ступенями: зубцы идут вниз к проёму.
			var outer =
				"M676 900 L676 700 Q676 610 760 566 Q800 546 800 512 " +
				"Q800 546 840 566 Q900 600 920 660 " +
				"L898 664 L910 700 L884 706 L896 748 L870 754 L880 800 L862 806 L870 900 Z";
			var inner =
				"M754 900 L754 706 Q754 656 800 626 Q846 656 846 706 L846 900 Z";
			var out = "<path d='" + outer + "' fill='" + col + "'/>";
			// Проём: небо за воротами, чуть плотнее фона — это тень свода.
			out += "<path d='" + inner + "' fill='" + dark + "' opacity='.94'/>";
			return out;
		}

		/**
		 * Ворон: тело и два отдельных крыла.
		 *
		 * Крылья выходят из НАЧАЛА КООРДИНАТ — это плечо. Благодаря этому
		 * `rotate()` во взмахе вращает каждое крыло вокруг плеча, а не вокруг
		 * центра фигуры: без этого приёма птица кувыркалась бы целиком.
		 *
		 * Тело рисуется последним, поверх крыльев: плечо оказывается скрыто
		 * тушкой, и стык не виден.
		 *
		 * @returns {{ wings: string, body: string }} разметка частей.
		 */
		function ravenParts() {
			// Правое крыло: от плеча вверх и вбок, с изломом у запястья и
			// расщеплёнными первостепенными перьями на конце.
			var wingR =
				"M0 0 C3 -5 8 -8 15 -9 C19 -9.6 22 -8.4 24 -6.4 " +
				"L26 -7.2 L25.4 -4.6 L27.6 -4.4 L26 -2 L28 -1.2 L25.6 0.6 " +
				"C21 0.2 15 0.6 10 2 C6 3.2 2.6 3.4 0 2.6 Z";
			// Левое крыло — зеркало правого по оси X.
			var wingL =
				"M0 0 C-3 -5 -8 -8 -15 -9 C-19 -9.6 -22 -8.4 -24 -6.4 " +
				"L-26 -7.2 L-25.4 -4.6 L-27.6 -4.4 L-26 -2 L-28 -1.2 L-25.6 0.6 " +
				"C-21 0.2 -15 0.6 -10 2 C-6 3.2 -2.6 3.4 0 2.6 Z";
			// Тушка с головой и хвостом: узкое веретено.
			var body =
				"M0 -3.2 C2.6 -3.2 4.4 -1.4 4.6 1.2 C4.8 3.4 3.6 5.6 1.8 7.4 " +
				"L0 9.6 L-1.8 7.4 C-3.6 5.6 -4.8 3.4 -4.6 1.2 C-4.4 -1.4 -2.6 -3.2 0 -3.2 Z";
			return { wings: "<path d='" + wingR + "'/><path d='" + wingL + "'/>", body: "<path d='" + body + "'/>" };
		}

		/**
		 * Слой тьмы.
		 *
		 * Чёрный прямоугольник с вертикальным градиентом, лёжащий поверх сцены.
		 * Не затемняет экран, а ГАСИТ свет: снизу (где лампы и окна) тянется
		 * мрак, сверху — ночное небо. Без него сцена читалась светлым пятном
		 * посреди оболочки и не давала ощущения глубины ночи.
		 *
		 * @param {boolean} light - светлая ли схема.
		 * @returns {string} разметка слоя.
		 */
		function gloomLayer(light) {
			// В светлой схеме слой тьмы нужен слабее: там утро, а не ночь, и
			// мрак не должен съедать все детали.
			//
			// Тень ложится в НИЗ, а не поверх всего: раньше альфа доходила до
			// 0.86 и глушила башни, окна и пепел — мрак съедал сцену. Теперь
			// уровень подобран так, что силуэты остаются читаемыми, а земля
			// уходит в черноту: мрак обязан быть глубиной, а не пеленой.
			var topAlpha = light ? 0.14 : 0.3;
			var midAlpha = light ? 0.26 : 0.46;
			var botAlpha = light ? 0.34 : 0.62;
			return (
				"<linearGradient id='vgGloom' x1='0' y1='0' x2='0' y2='1'>" +
				"<stop offset='0' stop-color='#000000' stop-opacity='" + topAlpha + "'/>" +
				"<stop offset='.42' stop-color='#000000' stop-opacity='" + midAlpha + "'/>" +
				"<stop offset='.72' stop-color='#000000' stop-opacity='" + botAlpha + "'/>" +
				"<stop offset='1' stop-color='#000000' stop-opacity='" + botAlpha + "'/>" +
				"</linearGradient>"
			);
		}

		/**
		 * Собрать сцену целиком.
		 *
		 * Слои идут от дальнего к ближнему: небо, звёзды, луна, дальняя мгла,
		 * дальние шпили, средняя мгла, средние шпили, врата, ближняя мгла, земля,
		 * вороны, пепел. Порядок и есть глубина — перспективы здесь нет, только
		 * перекрытие и размытие.
		 *
		 * @param {object} run - состояние темы.
		 * @returns {string} текст SVG.
		 */
		function buildScene(run) {
			var light = run.scheme === "light";
			var C = SCHEMES[light ? "light" : "dark"];
			var t = run.tint;
			var d = run.density;
			var r = rng(913377);
			var s = [];

			// Пространство имён xlink объявляется ОБЯЗАТЕЛЬНО: сцена едет в
			// data-URL и разбирается как XML, где неизвестный префикс — фатальная
			// ошибка. Без него весь документ не отрисуется целиком, и тема молча
			// исчезнет, хотя `<use>` в разметке есть.
			s.push(
				"<svg xmlns='http://www.w3.org/2000/svg' xmlns:xlink='http://www.w3.org/1999/xlink' " +
					"viewBox='0 0 1600 900' width='1600' height='900' " +
					"preserveAspectRatio='none'>"
			);
			s.push(SCENE_STYLE);
			s.push("<defs>");

			// Небо: от черноты зенита к пепельному свечению у горизонта.
			s.push(
				"<linearGradient id='vgSky' x1='0' y1='0' x2='0' y2='1'>" +
					"<stop offset='0' stop-color='" + C.skyTop + "'/>" +
					"<stop offset='.45' stop-color='" + C.skyMid + "'/>" +
					"<stop offset='.78' stop-color='" + C.skyLow + "'/>" +
					"<stop offset='1' stop-color='" + C.horizon + "'/>" +
					"</linearGradient>"
			);
			// Свет луны: ореол в ПЯТЬ ступеней — горячее ядро у диска, мягкий
			// венец и прозрачная периферия. С двумя ступенями ореол читался
			// ровным круговым пятном; пять дают ощущение источника света.
			s.push(
				"<radialGradient id='vgHalo' cx='.5' cy='.5' r='.5'>" +
					"<stop offset='0' stop-color='" + C.moonGlow + "' stop-opacity='.95'/>" +
					"<stop offset='.12' stop-color='" + C.moonGlow + "' stop-opacity='.55'/>" +
					"<stop offset='.34' stop-color='" + C.moonGlow + "' stop-opacity='.18'/>" +
					"<stop offset='.65' stop-color='" + C.moonGlow + "' stop-opacity='.06'/>" +
					"<stop offset='1' stop-color='" + C.moonGlow + "' stop-opacity='0'/>" +
					"</radialGradient>"
			);
			// Сам диск: не ровный круг, а градиент с блеском в левом-верхнем
			// крае. Единственная деталь, по которой диск читается телом.
			s.push(
				"<radialGradient id='vgMoonFace' cx='.38' cy='.32' r='.78'>" +
					"<stop offset='0' stop-color='#ffffff' stop-opacity='.9'/>" +
					"<stop offset='.38' stop-color='" + C.moon + "'/>" +
					"<stop offset='.84' stop-color='" + C.moon + "' stop-opacity='.72'/>" +
					"<stop offset='1' stop-color='" + C.skyLow + "' stop-opacity='.4'/>" +
					"</radialGradient>"
			);
			// Лента мглы: плотная в середине, растворяется по краям.
			s.push(
				"<linearGradient id='vgMist' x1='0' y1='0' x2='1' y2='0'>" +
					"<stop offset='0' stop-color='" + C.mist + "' stop-opacity='0'/>" +
					"<stop offset='.25' stop-color='" + C.mist + "' stop-opacity='.30'/>" +
					"<stop offset='.5' stop-color='" + C.mist + "' stop-opacity='.42'/>" +
					"<stop offset='.75' stop-color='" + C.mist + "' stop-opacity='.30'/>" +
					"<stop offset='1' stop-color='" + C.mist + "' stop-opacity='0'/>" +
					"</linearGradient>"
			);
			// Тёплое свечение у земли: гаснет к краям само, без блюра.
			s.push(
				"<radialGradient id='vgWarm' cx='.5' cy='.5' r='.5'>" +
					"<stop offset='0' stop-color='" + C.glowWarm + "' stop-opacity='.85'/>" +
					"<stop offset='.45' stop-color='" + C.glowWarm + "' stop-opacity='.34'/>" +
					"<stop offset='1' stop-color='" + C.glowWarm + "' stop-opacity='0'/>" +
					"</radialGradient>"
			);
			// Почва: светлая у кромки, чёрная у нижнего края окна.
			s.push(
				"<linearGradient id='vgGround' x1='0' y1='0' x2='0' y2='1'>" +
					"<stop offset='0' stop-color='" + C.ground + "'/>" +
					"<stop offset='.35' stop-color='" + C.ground + "'/>" +
					"<stop offset='1' stop-color='" + C.page + "'/>" +
					"</linearGradient>"
			);
			s.push(
				"<filter id='vgSoft' x='-25%' y='-60%' width='150%' height='220%'>" +
					"<feGaussianBlur stdDeviation='18'/>" +
					"</filter>"
			);
			// Свечение горизонта: отдельный, куда более широкий размыв. Общим
			// `vgSoft` тёплое пятно читалось жёсткой горчичной полосой поперёк
			// всего экрана — свет у земли обязан растворяться, а не лежать плашкой.
			s.push(
				"<filter id='vgGlow' x='-40%' y='-160%' width='180%' height='420%'>" +
					"<feGaussianBlur stdDeviation='64'/>" +
					"</filter>"
			);
			s.push(
				"<filter id='vgCloud' x='-60%' y='-300%' width='220%' height='700%'>" +
					"<feGaussianBlur stdDeviation='34'/>" +
					"</filter>"
			);
			s.push(
				"<filter id='vgHaze' x='-15%' y='-30%' width='130%' height='160%'>" +
					"<feGaussianBlur stdDeviation='7'/>" +
					"</filter>"
			);
			// Свечение окна: широкий мягкий ореол вокруг пятна. Общим `vgSoft`
			// свет окна расплывался бы на пол-башни и читался туманом; здесь
			// радиус подобран под размер окна, чтобы ореол оставался венчиком
			// вокруг огня, а не заливкой стены.
			s.push(
				"<filter id='vgWindowGlow' x='-120%' y='-120%' width='340%' height='340%'>" +
					"<feGaussianBlur stdDeviation='2.6'/>" +
					"</filter>"
			);
			// Градиент тьмы: лёг в самом низу defs, чтобы его видели все слои
			// сцены, идущие ниже.
			s.push(gloomLayer(light));
			// Силуэт ворона собирается из ДВУХ символов: крылья и тело.
			// Крылья обязаны быть отдельной фигурой с плечом в начале
			// координат — только тогда взмах вращает крыло вокруг плеча, а не
			// кувыркает всю птицу. Тело ставится последним, поверх плеча.
			var raven = ravenParts();
			s.push("<g id='vgWings'>" + raven.wings + "</g>");
			s.push("<g id='vgBody'>" + raven.body + "</g>");
			s.push("</defs>");

			// ── небо ──
			s.push("<rect width='1600' height='900' fill='url(#vgSky)'/>");
			// Тёплое свечение у горизонта: за холмом что-то горит — это и даёт
			// глубину, которой не хватало плоской заливке. Радиальный градиент, а
			// не залитый эллипс: сплошное пятно с блюром читалось горчичной
			// полосой поперёк экрана, а градиент гаснет сам и держит свет у земли.
			s.push(
				"<ellipse cx='800' cy='806' rx='620' ry='128' fill='url(#vgWarm)' opacity='" +
					(light ? 0.55 : 0.8) + "'/>"
			);

			// ── звёзды (только в тёмной схеме: днём их нет) ──
			if (!light) {
				var stars = Math.round(150 * d);
				s.push("<g fill='#ffffff'>");
				for (var st = 0; st < stars; st++) {
					var sx = round(r() * 1600);
					var sy = round(r() * 560);
					var sr = round(0.5 + r() * 1.3);
					var so = round(0.25 + r() * 0.6);
					// Тусклее к горизонту: у земли свет размыт мглой.
					var fade = 1 - sy / 640;
					s.push(
						"<circle cx='" + sx + "' cy='" + sy + "' r='" + sr +
							"' opacity='" + round(so * Math.max(0.15, fade)) + "'/>"
					);
				}
				s.push("</g>");
			}

			// ── луна за покровом ──
			// Ореол дышит, диск — нет: свет пульсирует, тело постоянно. Если
			// дышать и диску, луна читается живым существом, а не светилом.
			s.push(
				"<g style='animation:vg-halo 11s ease-in-out infinite'>" +
					"<circle cx='1276' cy='168' r='340' fill='url(#vgHalo)'/>" +
					"</g>"
			);
			// Диск побольше, чем был: 64 → 76. Мелкая луна уходила в угол и
			// читалась блёсткой, крупная становится источником света сцены.
			var MX = 1276;
			var MY = 168;
			var MR = 76;
			s.push(
				"<circle cx='" + MX + "' cy='" + MY + "' r='" + MR + "' fill='url(#vgMoonFace)'/>"
			);
			// Кратеры: тёмные пятна разного размера. Детерминированный
			// генератор, чтобы перерисовка не перетасовывала лунные моря.
			var mr = rng(2971031);
			s.push("<g fill='" + C.skyLow + "' opacity='.5'>");
			// Море Дождей и Большой Кратер: два крупных и несколько мелких.
			var craters = [
				["M" + MX - 22 + " " + (MY - 24) + " a13 10 0 1 0 .1 0 z", 1],
				["M" + (MX + 24) + " " + (MY + 14) + " a17 13 0 1 0 .1 0 z", 1],
				["M" + (MX - 6) + " " + (MY + 30) + " a8 6 0 1 0 .1 0 z", 1],
			];
			for (var ci = 0; ci < craters.length; ci++) {
				s.push("<path d='" + craters[ci][0] + "' opacity='" + craters[ci][1] + "'/>");
			}
			// Мелкая кратерность.
			for (var cm = 0; cm < 14; cm++) {
				var ca = mr() * 6.2832;
				var cd = 12 + mr() * (MR - 18);
				var cpx = MX + Math.cos(ca) * cd;
				var cpy = MY + Math.sin(ca) * cd;
				var csz = 1.6 + mr() * 3.6;
				s.push(
					"<circle cx='" + round(cpx) + "' cy='" + round(cpy) + "' r='" + round(csz) +
						"' opacity='" + round(0.3 + mr() * 0.4) + "'/>"
				);
			}
			s.push("</g>");
			// Канделябр: узкий венец света вокруг диска, обращённый к башням.
			// Отдельным кольцом, а не частью ореола: ореол мягкий и широкий,
			// венец плотный и тонкий — вместе они дают ощущение источника.
			s.push(
				"<circle cx='" + MX + "' cy='" + MY + "' r='" + (MR + 16) +
					"' fill='none' stroke='" + C.moonGlow + "' stroke-width='2.5' opacity='.28'/>"
			);
			// Кромка диска слева-сверху: голубая линия, как у настоящей луны.
			s.push(
				"<path d='M" + (MX - MR + 4) + " " + (MY - 20) + " a" + MR + " " + MR + " 0 0 1 24 -52' " +
					"fill='none' stroke='#ffffff' stroke-width='1.6' opacity='.5' stroke-linecap='round'/>"
			);
			// Покров: редкие перистые полосы, УВЕДЁННЫЕ от диска луны.
			//
			// Пять эллипсов вокруг луны давали концентрические кольца; сплошные
			// тучи — тёмные кляксы: полупрозрачная фигура на градиенте читается
			// своей формой, а не цветом. Поэтому полосы длинные, плоские, низкой
			// прозрачности и стоят ВВЕРХУ: тень оттуда падает как облако, а не
			// как клякса. Их четыре — три лишние сливались с мглой у горизонта.
			s.push("<g filter='url(#vgCloud)' opacity='.36'>");
			for (var cl = 0; cl < 4; cl++) {
				s.push(
					"<ellipse cx='" + round(140 + r() * 900) + "' cy='" + round(90 + r() * 260) +
						"' rx='" + round(240 + r() * 320) + "' ry='" + round(4 + r() * 6) +
						"' fill='" + C.cloudEdge + "'/>"
				);
			}
			s.push("</g>");

			// ── дальняя мгла ──
			s.push(
				"<g filter='url(#vgSoft)'>" +
					"<rect x='-320' y='520' width='2240' height='110' fill='url(#vgMist)' " +
					"style='animation:vg-mist 118s linear infinite'/>" +
					"</g>"
			);

			// ── дальние башни ──
			// Бледные, без окон: расстояние съедает деталь. Стоят на своей линии
			// горизонта, ниже средней гряды — это и есть воздушная перспектива.
			s.push("<g opacity='.55'>");
			var farN = 12;
			for (var f = 0; f < farN; f++) {
				var fx = round(-30 + (f + r() * 0.6) * (1660 / farN));
				var fw = round(30 + r() * 44);
				var fh = round(120 + r() * 200);
				s.push(tower(fx, fw, fh, 706, C.spireFar, C.spireFar, false, C.window, r));
			}
			s.push("</g>");

			// ── средняя мгла ──
			s.push(
				"<g filter='url(#vgSoft)' opacity='.75'>" +
					"<rect x='-320' y='618' width='2240' height='92' fill='url(#vgMist)' " +
					"style='animation:vg-mist-back 92s linear infinite'/>" +
					"</g>"
			);

			// ── средние башни ──
			// Уже с окнами: тёплые точки — единственный признак жизни в городе.
			s.push("<g opacity='.88'>");
			var midN = 8;
			for (var m = 0; m < midN; m++) {
				var mx = round(-50 + (m + r() * 0.7) * (1700 / midN));
				var mw = round(52 + r() * 76);
				var mh = round(210 + r() * 300);
				s.push(tower(mx, mw, mh, 792, C.spireMid, C.spireFar, r() < 0.7, C.window, r));
			}
			s.push("</g>");

			// ── врата ──
			// Стоят по центру и перекрывают часть средних башен: глаз читает их
			// как вход, а не как ещё одну башню.
			s.push("<g opacity='.99'>" + gate(C.gate, C.skyMid) + "</g>");

			// ── ближняя мгла ──
			s.push(
				"<g filter='url(#vgSoft)' opacity='.55'>" +
					"<rect x='-320' y='758' width='2240' height='86' fill='url(#vgMist)' " +
					"style='animation:vg-mist 74s linear infinite'/>" +
					"</g>"
			);

			// ── земля ──
			// Пологая линия, а не полоса: подъём к вратам слева и справа. Кромка
			// земли темнее тела: у самой линии горизонта свет ещё есть, а ниже
			// почва уходит в черноту — без этого земля читалась светлой плашкой
			// и весь низ сцены выглядел выцветшим.
			s.push(
				"<path d='M0 846 Q260 820 470 838 Q700 858 900 840 Q1220 812 1600 836 L1600 900 L0 900 Z' " +
					"fill='url(#vgGround)'/>"
			);
			// Трещины: короткие ломаные, расходящиеся от врат.
			s.push("<g stroke='" + C.crack + "' stroke-width='1.6' fill='none' opacity='.75'>");
			for (var cr = 0; cr < 10; cr++) {
				var cx0 = round(120 + r() * 1360);
				var cy0 = round(848 + r() * 44);
				var seg = 2 + Math.floor(r() * 3);
				var dd = "M" + cx0 + " " + cy0;
				var px2 = cx0;
				var py2 = cy0;
				for (var sg = 0; sg < seg; sg++) {
					px2 = round(px2 + (r() - 0.5) * 140);
					py2 = round(Math.min(898, py2 + r() * 24));
					dd += "L" + px2 + " " + py2;
				}
				s.push("<path d='" + dd + "'/>");
			}
			s.push("</g>");

			// ── вороны ──
			// Половина стаи парит, половина машет. Общий ритм читался бы
			// заводной игрушкой: живые птицы в стае не совпадают по фазе.
			var ravenN = Math.max(1, Math.round(6 * d));
			s.push("<g fill='" + C.raven + "'>");
			for (var v = 0; v < ravenN; v++) {
				var ry = round(140 + r() * 340);
				var rsc = round(0.42 + r() * 0.7);
				var rdur = round(52 + r() * 62);
				var rdel = round(-r() * rdur);
				var back = r() < 0.4;
				// Планирует ли эта птица. Парящие держат крылья почти
				// неподвижно, машущие хлопают с разным периодом.
				var glide = r() < 0.35;
				var flapDur = round(0.62 + r() * 0.55);
				var flapDel = round(-r() * flapDur);
				var wingR = glide ? "vg-glide-r" : "vg-wing-r";
				var wingL = glide ? "vg-glide-l" : "vg-wing-l";
				// Лёгкий крен корпуса: без него птица едет боком, как по рельсу.
				var bank = round((r() - 0.5) * 16);
				s.push(
					"<g style='animation:vg-sway " + round(5 + r() * 5) + "s ease-in-out infinite'>" +
						"<g transform='translate(" + round(r() * 1600) + "," + ry + ")'>" +
						"<g style='animation:" + (back ? "vg-cross-back" : "vg-cross") + " " + rdur +
						"s linear infinite;animation-delay:" + rdel + "s'>" +
						"<g transform='scale(" + rsc + ") rotate(" + bank + ")'>" +
						// Крылья вращаются вокруг плеча (начало координат), каждое
						// в свою сторону: левое — зеркало правого.
						"<use xlink:href='#vgWings' style='animation:" + wingR + " " + flapDur +
						"s ease-in-out infinite;animation-delay:" + flapDel + "s'/>" +
						// Тело поверх плеча, чтобы стык крыльев был скрыт.
						"<use xlink:href='#vgBody'/>" +
						"</g></g></g></g>"
				);
			}
			s.push("</g>");

			// ── пепел ──
			var emberN = Math.round(46 * d);
			s.push("<g>");
			for (var em = 0; em < emberN; em++) {
				var ex = round(r() * 1620 - 10);
				var ey = round(560 + r() * 340);
				var er = round(0.9 + r() * 2.2);
				var edur = round(9 + r() * 12);
				var edel = round(-r() * edur);
				var ecol = r() < 0.25 ? C.emberHot : C.ember;
				s.push(
					"<circle cx='" + ex + "' cy='" + ey + "' r='" + er + "' fill='" + ecol + "' opacity='.9' " +
						"style='animation:vg-rise " + edur + "s linear infinite,vg-flick " +
						round(1.4 + r() * 2.4) + "s ease-in-out infinite;animation-delay:" + edel + "s'/>"
				);
			}
			s.push("</g>");

			// ── слой тьмы ──
			// Последний: лёг поверх всей сцены, включая пепел и воронов. Без
			// него даже самая тёмная палитра читалась светлым пятном на оболочке.
			s.push("<rect width='1600' height='900' fill='url(#vgGloom)'/>");

			s.push("</svg>");
			return s.join("");
		}

		// ─────────────────────────────────────────────────────────────────────
		// Стили плагина
		// ─────────────────────────────────────────────────────────────────────

		var PLUGIN_CSS =
			".dsh-veil-panel{display:flex;flex-direction:column;gap:10px;min-width:264px;}" +
			".dsh-veil-row{display:flex;align-items:center;gap:10px;font-size:12px;line-height:1.4;}" +
			".dsh-veil-name{flex:0 0 132px;color:var(--dsw-alias-label-primary);}" +
			".dsh-veil-track{flex:1 1 auto;display:flex;align-items:center;gap:8px;min-width:0;}" +
			".dsh-veil-panel input[type=range]{flex:1 1 auto;min-width:0;accent-color:var(--dsw-alias-brand-primary);}" +
			".dsh-veil-panel input[type=checkbox]{accent-color:var(--dsw-alias-brand-primary);width:15px;height:15px;}" +
			".dsh-veil-value{flex:0 0 40px;text-align:right;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;}" +
			".dsh-veil-note{color:var(--dsw-alias-label-secondary);}" +
			// ── страница панели ──
			// Каркас повторяет штатные панели: прокручиваемое тело, шапка с
			// заголовком, контент в колонке с отступами. Своя вёрстка нужна
			// потому, что слот `main` отдаёт странице всю центральную колонку, и
			// без собственного `overflow` длинный список настроек уводил бы
			// прокрутку на всю оболочку.
			//
			// `container` объявлен на странице: по её ширине правила ниже
			// перестраивают сетку, а не по ширине окна — панель живёт в колонке,
			// и на узком окне ей нужен другой расклад, чем на широком.
			".dsh-veil-page{box-sizing:border-box;background:var(--dsw-alias-bg-base);" +
			"width:100%;min-width:0;height:100%;min-height:0;color:var(--dsw-alias-label-primary);" +
			"display:flex;flex-direction:column;font-size:13px;overflow:hidden;container:dsh-veil/inline-size;}" +
			".dsh-veil-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;scrollbar-gutter:stable;}" +
			".dsh-veil-content{padding:0 clamp(20px,4vw,44px) 40px;}" +
			// `padding-top` учитывает верхнюю кромку окна на macOS: без переменной
			// заголовок уезжал бы под светофоры.
			".dsh-veil-head{display:flex;flex-wrap:wrap;align-items:center;gap:16px;" +
			"margin-bottom:20px;padding-top:28px;}" +
			"[data-platform=darwin] .dsh-veil-head{padding-top:calc(28px + var(--dsh-frame-top-clearance,0px));}" +
			".dsh-veil-title{margin:0;font-size:20px;font-weight:500;line-height:28px;flex:0 auto;min-width:0;}" +
			".dsh-veil-sub{margin:-14px 0 18px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6;}" +
			// Карточка настроек: плотная, без «воздуха» ради воздуха.
			".dsh-veil-card{background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);" +
			"border-radius:10px;padding:14px 16px;margin-bottom:12px;}" +
			".dsh-veil-card-title{margin:0 0 12px;font-size:13px;font-weight:600;line-height:1.4;}" +
			".dsh-veil-card-note{margin:10px 0 0;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.55;}" +
			// Строка настройки: подпись, ползунок, значение. На узкой колонке
			// подпись уходит наверх, иначе ползунок сжимается в точку.
			".dsh-veil-field{display:flex;align-items:center;gap:12px;padding:7px 0;font-size:12px;line-height:1.4;}" +
			".dsh-veil-field+.dsh-veil-field{border-top:1px solid var(--dsw-alias-border-l1);}" +
			".dsh-veil-field-name{flex:0 0 130px;color:var(--dsw-alias-label-primary);}" +
			".dsh-veil-field-body{flex:1 1 auto;display:flex;align-items:center;gap:10px;min-width:0;}" +
			".dsh-veil-page input[type=range]{flex:1 1 auto;min-width:0;accent-color:var(--dsw-alias-brand-primary);}" +
			".dsh-veil-page input[type=checkbox]{accent-color:var(--dsw-alias-brand-primary);width:15px;height:15px;flex:none;}" +
			".dsh-veil-field-value{flex:0 0 44px;text-align:right;color:var(--dsw-alias-label-secondary);" +
			"font-variant-numeric:tabular-nums;}" +
			"@container dsh-veil (width<=560px){.dsh-veil-field{flex-wrap:wrap;}" +
			".dsh-veil-field-name{flex:1 1 100%;}}" +
			// Кнопки панели: сброс и предпросмотр схемы.
			".dsh-veil-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px;}" +
			".dsh-veil-btn{font:inherit;font-size:12px;cursor:pointer;border-radius:7px;padding:5px 14px;" +
			"border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);" +
			"color:var(--dsw-alias-label-primary);" +
			"transition:border-color var(--ds-transition-duration,.2s) var(--ds-ease-in-out,ease-in-out);}" +
			".dsh-veil-btn:hover{border-color:var(--dsw-alias-label-secondary);}" +
			// Образец палитры: видно, что тема даёт, не выходя из панели.
			".dsh-veil-swatches{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px;}" +
			".dsh-veil-swatch{width:34px;height:22px;border-radius:5px;" +
			"border:1px solid var(--dsw-alias-border-l2);}" +
			".dsh-veil-hint{margin:12px 0 0;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.55;}";

		// ─────────────────────────────────────────────────────────────────────
		// Панель настроек
		// ─────────────────────────────────────────────────────────────────────

		/**
		 * Хук: перерисовать компонент при смене языка.
		 *
		 * Подписи слотов — thunk, и владелец перечитывает их сам, но текст ВНУТРИ
		 * компонента (заголовки карточек, пояснения) так не обновится: React не
		 * знает, что словарь сменился. Поэтому компонент подписывается на смену
		 * языка и форсирует собственный ререндер.
		 *
		 * Без подписки панель осталась бы на прежнем языке до перезагрузки — а это
		 * ровно тот дефект, который в тестах не виден.
		 *
		 * @param {Function} subscribe - подписка на локаль; возвращает отписку.
		 * @returns {number} счётчик ревизий: меняется, когда язык сменился.
		 */
		function useLocaleTick(subscribe) {
			var state = React.useState(0);
			var tick = state[1];
			React.useEffect(function () {
				if (typeof subscribe !== "function") return undefined;
				var drop = null;
				try {
					drop = subscribe(function () {
						tick(function (n) {
							return n + 1;
						});
					});
				} catch (error) {
					return undefined;
				}
				return function () {
					if (typeof drop === "function") {
						try {
							drop();
						} catch (error) {
							/* отписка не должна уносить панель */
						}
					}
				};
			}, []);
			return state[0];
		}

		/**
		 * Короткая строка темы в разделе «Общие».
		 *
		 * @param {object} props - run, persist, requestRepaint, t, subscribeLocale.
		 * @returns {object} элемент React.
		 */
		function Controls(props) {
			var run = props.run;
			var t = props.t;
			var saved = React.useState(0);
			var refresh = saved[1];
			useLocaleTick(props.subscribeLocale);

			/**
			 * Строка со счётчиком и ползунком.
			 * @param {string} label - подпись.
			 * @param {number} value - значение.
			 * @param {number} min - минимум.
			 * @param {number} max - максимум.
			 * @param {number} step - шаг.
			 * @param {(v: number) => void} onChange - реакция.
			 * @returns {object} элемент React.
			 */
			function slider(label, value, min, max, step, onChange) {
				return React.createElement(
					"div",
					{ className: "dsh-veil-row", key: label },
					React.createElement("span", { className: "dsh-veil-name" }, label),
					React.createElement(
						"span",
						{ className: "dsh-veil-track" },
						React.createElement("input", {
							type: "range",
							min: min,
							max: max,
							step: step,
							value: value,
							onChange: function (event) {
								onChange(Number(event.target.value));
								refresh(function (n) {
									return n + 1;
								});
								props.persist();
								props.requestRepaint();
							},
						}),
						React.createElement(
							"span",
							{ className: "dsh-veil-value" },
							step < 1 ? value.toFixed(2) : String(Math.round(value))
						)
					)
				);
			}

			return React.createElement(
				"div",
				{ className: "dsh-veil-panel" },
				React.createElement(
					"div",
					{ className: "dsh-veil-row" },
					React.createElement("span", { className: "dsh-veil-name" }, t("card.veil.title")),
					React.createElement(
						"span",
						{ className: "dsh-veil-track" },
						React.createElement("input", {
							type: "checkbox",
							checked: run.enabled !== false,
							onChange: function (event) {
								run.enabled = event.target.checked;
								refresh(function (n) {
									return n + 1;
								});
								props.persist();
								props.requestRepaint();
							},
						}),
						React.createElement(
							"span",
							{ className: "dsh-veil-note" },
							run.enabled === false ? t("state.off") : t("state.on")
						)
					)
				),
				slider(t("field.density"), run.density, 0.2, 2, 0.05, function (v) {
					run.density = v;
				}),
				slider(t("field.gloom"), run.tint, 0, 1, 0.05, function (v) {
					run.tint = v;
				}),
				slider(t("field.light"), run.lantern, 0, 1, 0.05, function (v) {
					run.lantern = v;
				})
			);
		}

		// ─────────────────────────────────────────────────────────────────────
		// Панель в левой колонке
		// ─────────────────────────────────────────────────────────────────────

		/**
		 * Иконка пункта левой панели.
		 *
		 * Слот `sidebar.panellist` отдаёт размер и признак активности; `size`
		 * обязателен — по нему оболочка выравнивает иконку в ряду.
		 * `data-dsh-panel-entry` с нашим id оболочка читает как якорь: по нему
		 * она связывает иконку с панелью в центральной колонке.
		 *
		 * @param {object} props - `size` и `active` от владельца слота.
		 * @returns {object} элемент React.
		 */
		function VeilPanelIcon(props) {
			var size = props && typeof props.size === "number" ? props.size : 16;
			return React.createElement(
				"svg",
				{
					"data-dsh-panel-entry": PANEL_ID,
					viewBox: "0 0 16 16",
					width: size,
					height: size,
					fill: "none",
					stroke: "currentColor",
					strokeWidth: "1.3",
					strokeLinecap: "round",
					strokeLinejoin: "round",
					"aria-hidden": "true",
				},
				// Стрельчатая арка врат: узнаётся силуэтом и не путается с
				// иконками-документами и списками соседних панелей.
				React.createElement("path", { d: "M4 14V7.4C4 5.3 5.8 3.6 8 2.4c2.2 1.2 4 2.9 4 5V14" }),
				React.createElement("path", { d: "M6.4 14V8.6c0-1.1.7-1.9 1.6-2.5.9.6 1.6 1.4 1.6 2.5V14" }),
				// Луна над аркой: вторая узнаваемая черта темы.
				React.createElement("circle", { cx: "12.4", cy: "4.4", r: "1.5" })
			);
		}

		/**
		 * Строка настройки на странице панели: подпись, ползунок, значение.
		 *
		 * @param {object} props - label, value, min, max, step, onChange, format.
		 * @returns {object} элемент React.
		 */
		function VeilField(props) {
			return React.createElement(
				"div",
				{ className: "dsh-veil-field" },
				React.createElement("span", { className: "dsh-veil-field-name" }, props.label),
				React.createElement(
					"span",
					{ className: "dsh-veil-field-body" },
					React.createElement("input", {
						type: "range",
						min: props.min,
						max: props.max,
						step: props.step,
						value: props.value,
						onChange: function (event) {
							props.onChange(Number(event.target.value));
						},
					}),
					React.createElement(
						"span",
						{ className: "dsh-veil-field-value" },
						props.format ? props.format(props.value) : String(props.value)
					)
				)
			);
		}

		/**
		 * Страница темы в центральной колонке.
		 *
		 * Слот `main` отдаёт странице всю колонку, поэтому она сама отвечает за
		 * прокрутку и шапку. Разметка повторяет штатные панели: заголовок,
		 * карточки настроек, образец палитры.
		 *
		 * @param {object} props - run, persist, requestRepaint, t, subscribeLocale.
		 * @returns {object} элемент React.
		 */
		function VeilPage(props) {
			var run = props.run;
			var t = props.t;
			var saved = React.useState(0);
			var refresh = saved[1];
			useLocaleTick(props.subscribeLocale);

			/**
			 * Перерисовать страницу после изменения настройки.
			 * @param {() => void} mutate - что изменить в run.
			 * @returns {void}
			 */
			function change(mutate) {
				mutate();
				refresh(function (n) {
					return n + 1;
				});
				props.persist();
				props.requestRepaint();
			}

			var swatches = [
				["--dsw-alias-brand-primary", t("swatch.brand")],
				["--dsw-alias-bg-base", t("swatch.base")],
				["--dsw-alias-bg-layer-1", t("swatch.layer1")],
				["--dsw-alias-bg-layer-2", t("swatch.layer2")],
				["--dsw-alias-label-primary", t("swatch.text")],
				["--dsw-alias-border-l2", t("swatch.border")],
			];

			return React.createElement(
				"div",
				{ className: "dsh-veil-page", "data-dsh-veil-view": "" },
				React.createElement(
					"div",
					{ className: "dsh-veil-scroll" },
					React.createElement(
						"div",
						{ className: "dsh-veil-content" },
						React.createElement(
							"div",
							{ className: "dsh-veil-head" },
							React.createElement("h1", { className: "dsh-veil-title" }, t("page.title"))
						),
						React.createElement("p", { className: "dsh-veil-sub" }, t("page.subtitle")),

						// ── карточка «Покров» ──
						React.createElement(
							"div",
							{ className: "dsh-veil-card" },
							React.createElement("h2", { className: "dsh-veil-card-title" }, t("card.veil.title")),
							React.createElement(
								"div",
								{ className: "dsh-veil-field" },
								React.createElement("span", { className: "dsh-veil-field-name" }, t("field.enabled")),
								React.createElement(
									"span",
									{ className: "dsh-veil-field-body" },
									React.createElement("input", {
										type: "checkbox",
										checked: run.enabled !== false,
										onChange: function (event) {
											var next = event.target.checked;
											change(function () {
												run.enabled = next;
											});
										},
									}),
									React.createElement(
										"span",
										{ className: "dsh-veil-note" },
										run.enabled === false ? t("state.off") : t("state.on")
									)
								)
							),
							React.createElement(
								"p",
								{ className: "dsh-veil-card-note" },
								run.enabled === false ? t("note.off") : t("note.on")
							)
						),

						// ── карточка «Сцена» ──
						React.createElement(
							"div",
							{ className: "dsh-veil-card" },
							React.createElement("h2", { className: "dsh-veil-card-title" }, t("card.scene.title")),
							React.createElement(VeilField, {
								label: t("field.density"),
								value: run.density,
								min: 0.2,
								max: 2,
								step: 0.05,
								format: function (v) {
									return v.toFixed(2);
								},
								onChange: function (v) {
									change(function () {
										run.density = v;
									});
								},
							}),
							React.createElement(VeilField, {
								label: t("field.gloom"),
								value: run.tint,
								min: 0,
								max: 1,
								step: 0.05,
								format: function (v) {
									return v.toFixed(2);
								},
								onChange: function (v) {
									change(function () {
										run.tint = v;
									});
								},
							}),
							React.createElement("p", { className: "dsh-veil-card-note" }, t("note.scene"))
						),

						// ── карточка «Фонарь» ──
						React.createElement(
							"div",
							{ className: "dsh-veil-card" },
							React.createElement("h2", { className: "dsh-veil-card-title" }, t("card.lantern.title")),
							React.createElement(VeilField, {
								label: t("field.light"),
								value: run.lantern,
								min: 0,
								max: 1,
								step: 0.05,
								format: function (v) {
									return v.toFixed(2);
								},
								onChange: function (v) {
									change(function () {
										run.lantern = v;
									});
								},
							}),
							React.createElement("p", { className: "dsh-veil-card-note" }, t("note.lantern"))
						),

						// ── карточка «Палитра» ──
						React.createElement(
							"div",
							{ className: "dsh-veil-card" },
							React.createElement("h2", { className: "dsh-veil-card-title" }, t("card.palette.title")),
							React.createElement(
								"div",
								{ className: "dsh-veil-swatches" },
								swatches.map(function (pair) {
									return React.createElement("span", {
										key: pair[0],
										className: "dsh-veil-swatch",
										title: pair[1],
										style: { background: "var(" + pair[0] + ")" },
									});
								})
							),
							React.createElement("p", { className: "dsh-veil-card-note" }, t("note.palette"))
						),

						// ── действия ──
						React.createElement(
							"div",
							{ className: "dsh-veil-actions" },
							React.createElement(
								"button",
								{
									type: "button",
									className: "dsh-veil-btn",
									onClick: function () {
										change(function () {
											run.density = 1;
											run.tint = 0.45;
											run.lantern = 0.7;
											run.enabled = true;
										});
									},
								},
								t("action.reset")
							)
						),
						React.createElement("p", { className: "dsh-veil-hint" }, t("hint.storage"))
					)
				)
			);
		}

		// ─────────────────────────────────────────────────────────────────────
		// Точка входа
		// ─────────────────────────────────────────────────────────────────────

		/**
		 * Включить тему.
		 *
		 * Порядок эффектов важен: сцена и слой ставятся первыми, затем CSS
		 * панели, затем правила прозрачности, затем токены, затем слоты. Слоты
		 * последними — они единственное место, где клиентский код может упасть
		 * уже после того, как фон вставлен, и каждая регистрация завёрнута в свой
		 * try, чтобы сбой панели не уносил ночь.
		 *
		 * @param {object} ctx - контекст клиентского плагина.
		 * @returns {void}
		 */
		function apply(ctx) {
			var prefs = loadPrefs();
			var storedOff = prefs.turnedOff === true;
			var run = {
				scheme: "dark",
				enabled: typeof prefs.enabled === "boolean" ? prefs.enabled : !storedOff,
				density: clamp01(prefs.density, 0.2, 2),
				tint: clamp01(prefs.tint, 0, 1),
				lantern: clamp01(prefs.lantern, 0, 1),
			};
			// Умолчания, когда ключа ещё нет: плотность средняя, сумрак глубокий,
			// фонарь заметный — тема должна читаться сразу после установки.
			if (typeof prefs.density !== "number") run.density = 1;
			if (typeof prefs.tint !== "number") run.tint = 0.45;
			if (typeof prefs.lantern !== "number") run.lantern = 0.7;

			// ── локализация ──
			// Словари регистрируются ДО первого рендера панели: иначе первый кадр
			// показал бы английские подписи при русском интерфейсе, а второй —
			// русские, то есть видимый скачок текста.
			//
			// `register` берёт словари всех локалей одним вызовом: так баланс
			// набора ключей проверяется в одном месте, и пропущенный ключ в
			// русском словаре виден сразу, а не всплывает английской строкой
			// посреди русского интерфейса.
			//
			// Регистрация обёрнута в try: сервис локализации необязателен, и его
			// отсутствие или отказ не должны уносить тему целиком.
			var locale = ctx.get("locale");
			if (locale !== undefined && locale !== null && typeof locale.register === "function") {
				try {
					ctx.effect(function () {
						return locale.register(NS, { en: en, ru: ru });
					}, "veil: dictionaries");
				} catch (error) {
					console.error("[veil] словари не зарегистрированы", error);
				}
			}
			var translated = makeTranslate(locale);
			var t = translated.t;
			// Подписка на смену языка: без неё текст внутри панели остался бы на
			// прежнем языке до перезагрузки, потому что React не знает о смене
			// словаря. Сервис может не отдать `subscribe` — тогда это no-op.
			var subscribeLocale =
				locale !== undefined && locale !== null && typeof locale.subscribe === "function"
					? function (fn) {
							return locale.subscribe(fn);
						}
					: null;

			var repaint = null;
			var repaintTimer = null;

			/**
			 * Перерисовать сцену, схлопывая частые вызовы в один.
			 * @returns {void}
			 */
			function requestRepaint() {
				if (repaint === null) return;
				if (repaintTimer !== null) return;
				repaintTimer = ctx.timeout(function () {
					repaintTimer = null;
					if (repaint !== null) repaint();
				}, 120);
			}

			// ── сцена, слой и живой фонарь ──
			ctx.effect(function () {
				var dropStyle = null;
				var dropLayer = null;
				var LAYER_CLASS = "dsh-veil-layer";
				// Живой фонарь: холст внутри слоя и его состояние. Объявлено здесь,
				// а не внутри placeLayer, потому что к нему обращается и paint().
				var live = { node: null, stop: null, colors: null };

				/**
				 * Слой картины.
				 *
				 * Отдельным элементом, а не фоном документа: оболочка кладёт
				 * непрозрачный фон на `#root`, и картинка на `html, body` оказывается
				 * за ним — плагин работает, а ночи не видно. Слой с z-index -1
				 * внутри изолированного контекста body встаёт между фоном страницы
				 * и содержимым приложения.
				 *
				 * @param {string} url - готовая ссылка на сцену.
				 * @param {object} page - документ.
				 * @returns {Function} снятие слоя.
				 */
				function placeLayer(url, page) {
					// Слой переиспользуется, если он уже в документе: оболочка
					// пересобирает содержимое body, и второй слой поверх первого
					// означал бы вдвое больше работы и вдвое плотнее мглу.
					var el = null;
					var kids = page.body.children || [];
					for (var ki = 0; ki < kids.length; ki++) {
						var name = kids[ki].className;
						if (name === LAYER_CLASS || (name && String(name).split(/\s+/).indexOf(LAYER_CLASS) >= 0)) {
							el = kids[ki];
							break;
						}
					}
					if (el === null) {
						el = page.createElement("div");
						el.className = LAYER_CLASS;
						el.setAttribute(CSS_ATTR, "layer");
						page.body.appendChild(el);
					}
					// Холст добавляется один раз и переиспользуется при перерисовке.
					if (el.firstChild === null || el.firstChild === undefined) {
						live.node = page.createElement("canvas");
						live.node.className = "dsh-veil-live";
						live.node.setAttribute("aria-hidden", "true");
						el.appendChild(live.node);
					}
					el.style.backgroundImage = url;
					return function () {
						if (el.parentNode) el.parentNode.removeChild(el);
					};
				}

				/**
				 * Живой фонарь: свет идёт за курсором и разгоняет тьму.
				 *
				 * Сцена запечена, но фонарь обязан быть живым: он отвечает на
				 * движение, а не повторяет путь. Свет рисуется аддитивно
				 * (`lighter`), поэтому наложение пятен только ярче, и фонарь не
				 * оставляет грязных стыков. Пепел, попадая в пятно, разгорается —
				 * ровно то, ради чего тема и затевалась: искатель несёт свет во тьму.
				 *
				 * @param {object} colors - палитра текущей схемы.
				 * @returns {Function} остановка цикла.
				 */
				function startLantern(colors) {
					var cv = live.node;
					var gc = cv.getContext("2d");
					var view = globalThis.document.defaultView;
					var C = colors;
					var W = 0;
					var H = 0;
					var dpr = 1;
					var px = -9999;
					var py = -9999;
					var tx = -9999;
					var ty = -9999;
					var power = 0;
					var motes = [];
					var lseed = 20261013;
					function r() {
						lseed = (lseed * 1103515245 + 12345) & 0x7fffffff;
						return lseed / 0x7fffffff;
					}
					function fit() {
						dpr = view && typeof view.devicePixelRatio === "number" ? view.devicePixelRatio : 1;
						var box = cv.getBoundingClientRect();
						W = Math.max(1, Math.round(box.width));
						H = Math.max(1, Math.round(box.height));
						cv.width = Math.round(W * dpr);
						cv.height = Math.round(H * dpr);
						gc.setTransform(dpr, 0, 0, dpr, 0, 0);
					}
					fit();
					var onResize = function () {
						fit();
					};
					view.addEventListener("resize", onResize);

					// Пепел в живом слое: поднимается медленно, к фонарю льнёт.
					var moteN = 60;
					for (var i = 0; i < moteN; i++) {
						motes.push({
							x: r() * 1600,
							y: r() * 900,
							vx: (r() - 0.5) * 6,
							vy: -6 - r() * 14,
							ph: r() * 6.283,
							sz: 0.7 + r() * 1.7,
						});
					}

					var last = 0;
					var hnd = 0;
					function loop(now) {
						var dt = last === 0 ? 0.033 : Math.min(0.05, (now - last) / 1000);
						last = now;
						// Сглаживание: свет не должен дёргаться за каждым пикселем.
						if (tx < -9000) {
							tx = px;
							ty = py;
						}
						tx += (px - tx) * Math.min(1, dt * 7);
						ty += (py - ty) * Math.min(1, dt * 7);
						power += ((px > -9000 ? 1 : 0) - power) * Math.min(1, dt * 3);

						gc.clearRect(0, 0, W, H);
						var lx = tx;
						var ly = ty;
						var R = (170 + 130 * run.lantern) * (0.55 + 0.45 * power);

						// Тьма по краям: фонарь в центре внимания, углы тонут.
						//
						// Градиент четырёхступенчатый, а не двух: с двумя тьма
						// ложилась широким блюдом с заметным тиром. Здесь центр
						// чистый, дальний круг ещё светел (там работает ореол
						// фонаря), и только самый край уходит в мрак — тень
						// вырастает из угла, а не накрывает экран.
						if (run.tint > 0.05) {
							var isLight = C === SCHEMES.light;
							var cx2 = lx < -9000 ? W / 2 : lx;
							var cy2 = ly < -9000 ? H / 2 : ly;
							var vg = gc.createRadialGradient(cx2, cy2, R * 0.55, cx2, cy2, Math.max(W, H) * 0.95);
							// Пропорции тьмы: в светлой схеме гасить осторожнее,
							// иначе утро превращалось в сумерки и сцена меркла.
							var deep = isLight ? 0.16 : 0.52;
							var mid = isLight ? 0.3 : 0.7;
							var aDeep = deep * run.tint;
							var aMid = mid * run.tint;
							vg.addColorStop(0, "rgba(0,0,0,0)");
							vg.addColorStop(0.55, "rgba(0,0,0,0)");
							vg.addColorStop(0.72, "rgba(" + (isLight ? "120,112,92" : "0,0,0") + "," + round2(aMid * 0.35) + ")");
							vg.addColorStop(0.88, "rgba(" + (isLight ? "120,112,92" : "0,0,0") + "," + round2(aMid) + ")");
							vg.addColorStop(1, "rgba(" + (isLight ? "90,84,70" : "0,0,0") + "," + round2(aDeep) + ")");
							gc.fillStyle = vg;
							gc.fillRect(0, 0, W, H);
						}

						// Свет фонаря: два наложенных пятна — широкое и ядро.
						if (power > 0.01) {
							gc.globalCompositeOperation = "lighter";
							var halo = gc.createRadialGradient(lx, ly, 0, lx, ly, R * 1.5);
							halo.addColorStop(0, C.lanternCore);
							halo.addColorStop(0.14, C.lantern);
							halo.addColorStop(0.5, "rgba(217,164,65,0.13)");
							halo.addColorStop(1, "rgba(217,164,65,0)");
							gc.globalAlpha = 0.5 * power * (0.4 + 0.6 * run.lantern);
							gc.fillStyle = halo;
							gc.beginPath();
							gc.arc(lx, ly, R * 1.5, 0, 6.2832);
							gc.fill();

							// Язык пламени: узкое вытянутое пятно вверх, как у свечи.
							var core = gc.createRadialGradient(lx, ly, 0, lx, ly, R * 0.42);
							core.addColorStop(0, C.lanternCore);
							core.addColorStop(0.6, "rgba(255,242,204,0.30)");
							core.addColorStop(1, "rgba(255,242,204,0)");
							gc.globalAlpha = 0.75 * power;
							gc.fillStyle = core;
							gc.beginPath();
							gc.ellipse(lx, ly, R * 0.3, R * 0.44, 0, 0, 6.2832);
							gc.fill();
							gc.globalCompositeOperation = "source-over";
							gc.globalAlpha = 1;
						}

						// Пепел: живёт сам, но в свету разгорается и льнёт к фонарю.
						gc.globalCompositeOperation = "lighter";
						for (var k = 0; k < motes.length; k++) {
							var mo = motes[k];
							mo.ph += dt * 0.9;
							mo.y += mo.vy * dt;
							mo.x += (mo.vx + Math.sin(mo.ph) * 5) * dt;
							var dxm = lx - mo.x;
							var dym = ly - mo.y;
							var dm = Math.sqrt(dxm * dxm + dym * dym);
							var near = dm < R * 1.8 ? 1 - dm / (R * 1.8) : 0;
							if (near > 0) {
								mo.x += (dxm / (dm || 1)) * near * 16 * dt;
								mo.y += (dym / (dm || 1)) * near * 16 * dt;
							}
							if (mo.y < -20) {
								mo.y = H + 12;
								mo.x = r() * W;
							}
							if (mo.x < -20) mo.x = W + 12;
							if (mo.x > W + 20) mo.x = -12;
							var bright = 0.18 + 0.82 * near;
							gc.globalAlpha = bright * (0.35 + 0.5 * run.lantern);
							gc.fillStyle = near > 0.5 ? C.emberHot : C.ember;
							gc.beginPath();
							gc.arc(mo.x, mo.y, mo.sz * (1 + near * 0.9), 0, 6.2832);
							gc.fill();
						}
						gc.globalAlpha = 1;
						gc.globalCompositeOperation = "source-over";

						hnd = view.requestAnimationFrame(loop);
					}

					var onMove = function (event) {
						px = event.clientX;
						py = event.clientY;
					};
					view.addEventListener("pointermove", onMove, { passive: true });
					// Курсор ушёл из окна — фонарь гаснет, но не исчезает рывком.
					var onLeave = function () {
						px = -9999;
						py = -9999;
					};
					view.addEventListener("pointerleave", onLeave);

					hnd = view.requestAnimationFrame(loop);
					return function () {
						view.removeEventListener("resize", onResize);
						view.removeEventListener("pointermove", onMove);
						view.removeEventListener("pointerleave", onLeave);
						if (hnd) view.cancelAnimationFrame(hnd);
					};
				}

				/**
				 * Нарисовать сцену заново: снять прежний слой и поставить новый.
				 * @returns {void}
				 */
				function paint() {
					if (dropStyle) {
						dropStyle();
						dropStyle = null;
					}
					if (dropLayer) {
						dropLayer();
						dropLayer = null;
					}
					// Прежний цикл останавливаем: paint() вызывается и при смене
					// темы, и два цикла на одном холсте рисовали бы в разные
					// палитры поверх друг друга.
					if (live.stop) {
						live.stop();
						live.stop = null;
					}

					var scheme = SCHEMES[run.scheme === "light" ? "light" : "dark"];
					var page = globalThis.document;

					if (run.enabled === false) {
						// Тема выключена: фон возвращается оболочке, холст снят.
						dropStyle = insertStyle("document", "html,body{background-color:transparent!important}");
						return;
					}

					var url = 'url("data:image/svg+xml,' + encodeURIComponent(buildScene(run)) + '")';
					// Цвет страницы ставится с !important: без него тема оболочки
					// перебивала его обычным правилом и подложка становилась светлой.
					dropStyle = insertStyle("document", "html,body{background-color:" + scheme.page + "!important}");

					if (page !== undefined && page.body !== undefined) {
						dropLayer = placeLayer(url, page);
						// Холст создан placeLayer в этом же вызове, и палитра берётся
						// та же, что и у сцены: на смене темы перерисовка идёт вся.
						// Необязательное последним и под защитой: фонарь не имеет
						// права уронить сцену.
						if (live.node !== null) {
							try {
								live.stop = startLantern(scheme);
							} catch (err) {
								console.error("[veil] фонарь не запустился", err);
							}
						}
					}
				}

				repaint = paint;
				paint();

				// Сторож фона: при перезагрузке графа хост снимает наш блок стиля.
				// Пока плагин жив, возвращаем фон на место — иначе ночь пропадает
				// до самого перезапуска DSH.
				var guard = setInterval(function () {
					if (dropLayer === null && dropStyle === null) return;
					var page = globalThis.document;
					if (page === undefined || typeof page.querySelector !== "function") return;
					if (page.querySelector("[" + CSS_ATTR + '="layer"]') !== null) return;
					if (page.querySelector("style[" + CSS_ATTR + '="document"]') !== null) return;
					paint();
				}, 2500);

				return function () {
					clearInterval(guard);
					if (live.stop) live.stop();
					live.stop = null;
					repaint = null;
					if (dropStyle) dropStyle();
					if (dropLayer) dropLayer();
				};
			});

			// ── CSS панели ──
			ctx.effect(function () {
				return insertStyle("plugin", PLUGIN_CSS);
			});

			// ── порядок слоёв ──
			// body создаёт контекст наложения, картина встаёт под содержимым, а
			// `#root` поднимается над ней. Прозрачность `#root` задаёт плагин, а не
			// штатная тема оболочки: пока прозрачным его делала тема, ночь была
			// видна; обновление оболочки сделало `#root` непрозрачным — и ночь
			// пропала при живом плагине и зарегистрированных слотах.
			//
			// Снимается только background-color, а не background целиком: иначе
			// пропали бы стеклянные градиенты панелей, ради которых тема и
			// затевалась. Прозрачной становится сплошная подложка, а изображения и
			// градиенты остаются.
			ctx.effect(function () {
				return insertStyle(
					"layer",
					"body{position:relative;isolation:isolate}" +
						"html,body{background-color:transparent!important}" +
						"#root{position:relative;z-index:10;background-color:transparent!important}" +
						"#root input,#root textarea,#root select{backdrop-filter:blur(6px)}" +
						// Правило собирается ОДНИМ куском. Оно склеено из строк, и
						// вставка чего-либо между ними уводит объявления второго
						// куска в конец следующего правила: слой остаётся без
						// pointer-events:none и начинает перехватывать клики.
						".dsh-veil-layer{position:fixed;inset:0;z-index:-1;" +
						"background-size:100% 100%;background-position:center center;" +
						"background-repeat:no-repeat;pointer-events:none}" +
						// Живой холст лежит ВНУТРИ слоя, а не в накладке оболочки.
						// Слой при z-index −1, значит и холст под интерфейсом.
						".dsh-veil-live{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}"
				);
			});

			// ── токены темы ──
			// Слой накладывается ОДИН раз. Перекладывать его на каждое событие
			// `theme/change` нельзя: `overrideTokens` сам публикует `theme/change`,
			// слушатель звал бы его снова, и стекло уходило в бесконечную
			// рекурсию (RangeError: Maximum call stack size exceeded). Работает
			// форма слоя: каждому токену заданы ОБЕ схемы, и тема выбирает нужную
			// сама. На событии остаётся узнать схему и перерисовать сцену.
			ctx.effect(function () {
				var theme = ctx.get("theme");
				if (theme === undefined || theme === null) return;

				/**
				 * Прочитать схему из снимка темы.
				 * @param {object} snapshot - снимок.
				 * @returns {string} "light" или "dark".
				 */
				function schemeOf(snapshot) {
					return snapshot && snapshot.active && snapshot.active.colorScheme === "light" ? "light" : "dark";
				}

				try {
					var scheme = schemeOf(theme.getTheme());
					if (scheme !== run.scheme) {
						run.scheme = scheme;
						// Схема читается до первой отрисовки сцены: со светлой темой
						// пользователь иначе увидел бы первый тёмный кадр, а потом вздрог.
						requestRepaint();
					}
					var dark = buildTokens(false);
					var light = buildTokens(true);
					var pair = {};
					for (var key in dark) pair[key] = { light: light[key], dark: dark[key] };
					theme.overrideTokens(TOKEN_SOURCE, pair);
				} catch (error) {
					// Стекло — украшение. Ошибка темы не должна уносить ночь.
					console.error("[veil] токены темы не применились", error);
				}

				return ctx.on("theme/change", function (snapshot) {
					var next = schemeOf(snapshot);
					if (next === run.scheme) return;
					// Схема сцены меняется, а слой стекла остаётся прежним: обе
					// схемы в нём уже заданы, и тема выбрала нужную сама.
					run.scheme = next;
					requestRepaint();
				});
			});

			// ── слоты ──
			// Слотов в apply нет: `ctx.get("slots")` делал весь плагин реактивным
			// к появлению сервиса — и отсюда «ночь появилась, а потом исчезла»:
			// контекст протухал, эффекты снимались, и apply вызывался заново.
			// Теперь слоты ищет собственный эффект, и ночь от их появления не
			// зависит. Раннего выхода нет: пока сервиса нет, эффект ничего не
			// делает и ждёт перезапуска, когда сервис появится.
			ctx.effect(function () {
				var slots = ctx.get("slots");
				if (slots === undefined || slots === null) return;
				// Регистрация слотов — единственное место, где клиентский код может
				// упасть уже после того, как фон вставлен. На пересборке графа слот
				// может быть занят, повторная регистрация с тем же id бросает
				// исключение, а исключение из apply уносит волокно вместе с фоном.
				// Поэтому каждая регистрация стоит в своём try: сбой панели не
				// должен уносить ночь.
				//
				// Настройки живут в ДВУХ местах, и это не дублирование:
				//   • `sidebar.panellist` + `main` — своя страница в левой панели,
				//     где помещаются пояснения и образец палитры;
				//   • `settings.general.item` — короткая строка в «Настройках»,
				//     чтобы переключатель темы был там, где его ищут.
				// Обе половины читают один и тот же `run`, поэтому расхождению
				// взяться неоткуда.
				//
				// Подписи слотов — ФУНКЦИИ, а не строки: владелец слота перечитывает
				// thunk на каждой проекции, поэтому смена языка обновляет подпись
				// без повторной регистрации. Строка застыла бы на языке, который
				// был активен в момент регистрации.
				try {
					slots.inject("sidebar.panellist", function () {
						return slots.register(
							{
								name: "sidebar.panellist",
								id: PANEL_ID,
								order: 40,
								label: function () {
									return t("panel.label");
								},
							},
							VeilPanelIcon
						);
					});
				} catch (error) {
					console.error("[veil] иконка панели не зарегистрирована", error);
				}

				try {
					slots.inject("main", function () {
						return slots.register({ name: "main", key: PANEL_ID }, function () {
							return React.createElement(VeilPage, {
								run: run,
								t: t,
								subscribeLocale: subscribeLocale,
								persist: function () {
									savePrefs(run);
								},
								requestRepaint: requestRepaint,
							});
						});
					});
				} catch (error) {
					console.error("[veil] страница панели не зарегистрирована", error);
				}

				try {
					slots.inject("settings.general.item", function () {
						return slots.register(
							{
								name: "settings.general.item",
								id: "dsh-veil",
								order: 31,
								label: function () {
									return t("panel.label");
								},
							},
							function () {
								return React.createElement(Controls, {
									run: run,
									t: t,
									subscribeLocale: subscribeLocale,
									persist: function () {
										savePrefs(run);
									},
									requestRepaint: requestRepaint,
								});
							}
						);
					});
				} catch (error) {
					console.error("[veil] строка в настройках не зарегистрирована", error);
				}
			});
		}

		exports.apply = apply;
		// Объявленные сервисы — это не украшение, а условие работы: fiber ждёт их
		// появления, и только после этого ctx.get начинает отдавать живой сервис.
		// С пустым inject эффекты темы и слотов выполнялись один раз, видели
		// «сервиса нет» и больше не перезапускались — стекло не накладывалось,
		// панель настроек не появлялась.
		//
		// `timer` обязателен по той же причине, но с обратной стороны: без него
		// `ctx.timeout` бросает «cannot get property "timer" without inject», а
		// requestRepaint() зовёт ctx.timeout на пересборку сцены.
		//
		// `locale` — жёсткая зависимость, а не `ctx.get`: переводчик нужен обеим
		// половинам панели с первого кадра, и ждать появления сервиса честнее,
		// чем отрисовать английский текст при русском интерфейсе. Сам перевод
		// при этом терпим к отсутствию сервиса — см. makeTranslate.
		exports.inject = ["theme", "slots", "timer", "locale"];
		return module.exports;
	},
});

    // @@theme-end dsh-veil-of-ulgard@@

    // @@theme-begin dsh-poslanik-deep-space@@
    // ── вклеенный образ: dsh-poslanik-deep-space (1.5.2) ──
// Тема «Глубокий космос» для DSH — клиентская половина.
//
// Файл отдаётся движком как обычный скрипт и склеивается с client.js других
// плагинов в одну комбинацию. Поэтому: (1) ESM-синтаксис недопустим,
// (2) любой top-level идентификатор попадёт в общую область и может столкнуться
// с чужим — всё живёт внутри factory, (3) плагин регистрируется через
// window.__ModuleLoader__.load, иначе загрузчик считает файл неактивным.
//
// Разметка приложения не трогается. Слой темы — один div с канвасом на
// z-index: -1, а содержимое интерфейса поднимает наш CSS через #root.

__soveroTheme({
  id: 'dsh-poslanik-deep-space',
  factory: function (require) {
    const PLUGIN_ID = 'dsh-poslanik-deep-space'
    const THEME_ATTR = 'data-poslanik-deep-space'
    const STYLE_SELECTOR = `style[data-plugin-css="${PLUGIN_ID}/theme.css"]`
    const TAU = Math.PI * 2
    const LAYER_CLASS = 'pds-space'

    const rand = (min, max) => min + Math.random() * (max - min)
    const clamp = (value, min, max) => (value < min ? min : value > max ? max : value)
    const lerp = (from, to, share) => from + (to - from) * share

    // ── палитра и токены ───────────────────────────────────────────────────
    const TOKENS = Object.freeze({
      '--dsw-alias-bg-base': '#04060f',
      '--dsw-alias-bg-layer-1': '#070a1a',
      '--dsw-alias-bg-layer-2': '#0a0e20',
      '--dsw-alias-bg-layer-3': '#0d1226',
      '--dsw-alias-bg-module-platform': '#0b1020',
      '--dsw-alias-bg-overlay': '#0c1122',
      '--dsw-alias-bg-mask-1': 'rgba(3, 5, 12, 0.72)',
      '--dsw-alias-bg-mask-2': 'rgba(5, 8, 18, 0.5)',
      '--dsw-alias-border-l1': 'rgba(190, 214, 255, 0.12)',
      '--dsw-alias-border-l2': 'rgba(200, 220, 255, 0.2)',
      '--dsw-alias-border-l3': 'rgba(214, 230, 255, 0.3)',
      '--dsw-alias-brand-primary': '#eaf2ff',
      '--dsw-alias-brand-text': '#eef4ff',
      '--dsw-alias-label-primary': '#e8eeff',
      '--dsw-alias-label-primary-inverted': '#0a0e20',
      '--dsw-alias-label-secondary': '#b7c4dd',
      '--dsw-alias-label-tertiary': '#8593ad',
      '--dsw-alias-label-caption': '#93a1b8',
      '--dsw-alias-interactive-bg-hover': 'rgba(180, 205, 250, 0.1)',
      '--dsw-alias-interactive-bg-active': 'rgba(190, 212, 250, 0.16)',
      '--dsw-alias-scrollbar-bg-l1': '#1b2338',
      '--dsw-alias-scrollbar-bg-l2': '#26304a',
      '--dsw-alias-scrollbar-hover-l1': '#3c4a68',
      '--dsw-alias-scrollbar-hover-l2': '#4d5f80',
      '--dsw-alias-tooltip-bg': '#0f1426',
      '--dsw-alias-toast-bg': '#0f1426',
      '--dsw-specific-bubble': 'rgba(10, 14, 30, 0.88)',
      '--dsw-specific-bubble-highlight': 'rgba(22, 30, 54, 0.92)',
      '--dsw-specific-sidebar-fill': '#060a16',
    })

    // CSS по образцу официальной темы: слой снизу, содержимое интерфейса — над ним.
    const THEME_CSS = String.raw`
html[${THEME_ATTR}] {
  color-scheme: dark !important;
  background: transparent !important;
}

html[${THEME_ATTR}] body {
  position: relative;
  isolation: isolate;
  min-height: 100vh;
  color: var(--dsw-alias-label-primary);
  background: transparent !important;
}

/* Слой живёт прямо в <html>, а не в <body>: загрузчик интерфейса в конце
   старта перерисовывает содержимое body, и слой внутри него исчезал бы вместе
   с этим. Фон рисует сам канвас, поэтому html и body прозрачны.
   Ниже — базовая подложка под содержимым; рабочий режим переопределён ниже
   через mix-blend-mode: screen. */
html[${THEME_ATTR}] .${LAYER_CLASS} {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: -1;
  overflow: hidden;
  pointer-events: none;
}

/* Диагностическая точка удалена вместе с её разметкой: плагин проверен. */

html[${THEME_ATTR}] #root {
  position: relative;
  z-index: 10;
  min-height: 100vh;
  background: transparent !important;
}

html[${THEME_ATTR}] .${LAYER_CLASS} {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 2147483646;
  overflow: hidden;
  pointer-events: none;
  mix-blend-mode: screen;
  opacity: 0.34;
}

html[${THEME_ATTR}][data-pds-underlay] .${LAYER_CLASS} {
  z-index: -1;
  mix-blend-mode: normal;
  opacity: 1;
}

html[${THEME_ATTR}][data-pds-disabled] .${LAYER_CLASS} {
  display: none;
}

html[${THEME_ATTR}] #root > * {
  background-color: transparent !important;
  background-image: none !important;
}

html[${THEME_ATTR}] [class*='frame'],
html[${THEME_ATTR}] [class*='centerCol'],
html[${THEME_ATTR}] main,
html[${THEME_ATTR}] [class*='viewArea'] [class*='_scroll'],
html[${THEME_ATTR}] [class*='home'],
html[${THEME_ATTR}] [class*='Home'],
html[${THEME_ATTR}] [class*='welcome'],
html[${THEME_ATTR}] [class*='Welcome'] {
  background-color: transparent !important;
  background-image: none !important;
}

html[${THEME_ATTR}] [class*='_markdown_'],
html[${THEME_ATTR}] [class*='flowItem'],
html[${THEME_ATTR}] [class*='_bubble_'] {
  text-shadow: 0 1px 5px rgba(2, 4, 12, 0.8), 0 0 14px rgba(2, 4, 12, 0.5);
}

html[${THEME_ATTR}] pre,
html[${THEME_ATTR}] .md-code-block {
  color: #e8f0ff !important;
  background: linear-gradient(145deg, rgba(14, 19, 38, 0.86), rgba(6, 9, 20, 0.92)) !important;
  border: 1px solid rgba(200, 218, 255, 0.14) !important;
  border-radius: 14px;
}

/* Настройки живут в выпадающем окне. Строка собрана по образцу панели
   «Океан»: слева значок и подпись, справа управление, между ними ничего.
   Прежняя строка держала в ряд ещё и подсказку мелким шрифтом, из-за чего окно
   читалось как простыня текста, а длинные подписи переносились на три строки.
   Подсказки ушли в тултип за кнопкой «?»: строка осталась одноуровневой, а
   объяснение — под рукой, по наведению. */
html[${THEME_ATTR}] .pds-settings {
  display: flex;
  flex-direction: column;
  gap: 1px;
  width: 100%;
  min-width: 0;
  padding: 2px 0;
}

html[${THEME_ATTR}] .pds-message {
  margin: 2px 6px 6px;
  color: #ffc9a3;
  font-size: 11px;
  line-height: 15px;
}

/* Строка: значок, подпись, управление, значение, кнопка подсказки. Сетка ровно
   как в панели «Океан»: подпись занимает свою колонку, управление начинается
   сразу за ней, значение прижато вправо. Подписи стоят друг под другом,
   ползунки начинаются с одной вертикали, длинная подпись гаснет многоточием. */
html[${THEME_ATTR}] .pds-row {
  display: flex;
  align-items: center;
  gap: 8px;
  box-sizing: border-box;
  min-width: 0;
  min-height: 28px;
  padding: 2px 4px 2px 6px;
  border-radius: 8px;
  color: #dbe6fb;
  font-size: 12px;
  line-height: 17px;
}
html[${THEME_ATTR}] .pds-row:hover { background: var(--dsw-alias-interactive-bg-hover); }
html[${THEME_ATTR}] .pds-glyph { flex: none; display: block; }
html[${THEME_ATTR}] .pds-name {
  flex: 0 0 148px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
html[${THEME_ATTR}] .pds-control {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
html[${THEME_ATTR}] .pds-control input[type='checkbox'] {
  width: 15px;
  height: 15px;
  margin: 0;
  accent-color: #b9d4f7;
  cursor: pointer;
}
html[${THEME_ATTR}] .pds-control input[type='range'] { width: 118px; accent-color: #b9d4f7; }
html[${THEME_ATTR}] .pds-control input:disabled { opacity: 0.45; cursor: default; }
/* Значение ползунка — своя колонка, чтобы проценты не прыгали при перетаскивании. */
html[${THEME_ATTR}] .pds-value {
  flex: 0 0 44px;
  text-align: right;
  color: rgba(190, 204, 228, 0.85);
  font-size: 11px;
  line-height: 15px;
  font-variant-numeric: tabular-nums;
}

/* Выключенный тумблер гасит значок и подпись — иначе строка выглядит включённой. */
html[${THEME_ATTR}] .pds-row[data-on='false'] { color: rgba(196, 208, 228, 0.55); }
html[${THEME_ATTR}] .pds-row[data-on='false'] > .pds-glyph { opacity: 0.4; }

/* Подсказка: кнопка «?» в строке и карточка в портале. Панель прижата к краю
   окна, поэтому карточка встаёт СЛЕВА от кнопки, а если не поместилась — под
   строкой. Мышей она не ловится (pointer-events: none), чтобы подсказка не
   мешала тянуть ползунок, оказавшийся под ней. */
html[${THEME_ATTR}] .pds-hint {
  flex: none;
  display: grid;
  place-items: center;
  box-sizing: border-box;
  width: 18px;
  height: 18px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: none;
  color: rgba(183, 196, 220, 0.42);
  font: inherit;
  font-size: 10px;
  line-height: 1;
  cursor: help;
}
html[${THEME_ATTR}] .pds-hint:hover,
html[${THEME_ATTR}] .pds-hint:focus-visible {
  color: #cfe0ff;
  background: var(--dsw-alias-interactive-bg-active);
  outline: none;
}
html[${THEME_ATTR}] .pds-tip {
  position: fixed;
  z-index: 2147483647;
  box-sizing: border-box;
  max-width: 252px;
  padding: 7px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: rgba(11, 16, 34, 0.97);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.5);
  color: #cbd8ef;
  font-size: 11px;
  line-height: 15px;
  text-align: left;
  pointer-events: none;
}
/* Подпись под списком: язык панели не выбирается, он следует за интерфейсом. */
html[${THEME_ATTR}] .pds-note {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 8px 6px 2px;
  color: rgba(160, 176, 200, 0.6);
  font-size: 10px;
  line-height: 14px;
}
html[${THEME_ATTR}] .pds-select {
  width: 118px;
  box-sizing: border-box;
  padding: 3px 8px;
  border-radius: 8px;
  border: 1px solid rgba(190, 214, 255, 0.22);
  background: rgba(16, 22, 40, 0.75);
  color: #d8e6ff;
  font-size: 11px;
  line-height: 16px;
  cursor: pointer;
}
html[${THEME_ATTR}] .pds-select:disabled { opacity: 0.5; cursor: default; }

html[${THEME_ATTR}] .pds-anchor {
  display: flex;
  min-width: 0;
  flex: none;
}

html[${THEME_ATTR}] .pds-anchor > .pds-trigger {
  box-sizing: border-box;
  min-width: 0;
  overflow: hidden;
  border: 0;
  border-radius: 8px;
  background: none;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  font: inherit;
  font-size: 14px;
  line-height: 22px;
  text-align: left;
  /* Зазор между иконкой и подписью. Без него элементы шли встык: иконка
     рисуется SVG, а не текстом, поэтому браузер не вставляет между ними
     пробел сам — и пункт читался как «✧Deep space». Размер взят у соседних
     пунктов панели (панель задаёт gap 8px между глифом и подписью). */
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 2px;
  padding: 7px 8px;
}

html[${THEME_ATTR}] .pds-anchor > .pds-trigger:hover,
html[${THEME_ATTR}] .pds-anchor > .pds-trigger[aria-expanded='true'] {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}

html[${THEME_ATTR}] .pds-anchor > .pds-trigger > .pds-trigger-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Свёрнутая панель: остаётся только иконка, как у кнопок подвала. */
html[${THEME_ATTR}] .pds-anchor[data-rail='true'] { width: 36px; height: 36px; }
html[${THEME_ATTR}] .pds-anchor[data-rail='true'] > .pds-trigger {
  border-radius: 50%;
  justify-content: center;
  width: 36px;
  height: 36px;
  padding: 0;
  margin: 0;
  gap: 0;
}

/* Окно живёт вне потока: якорь у левой панели, а само окно — поверх всего. */
html[${THEME_ATTR}] .pds-popover {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  position: fixed;
  z-index: 2147483645;
  box-sizing: border-box;
  width: 420px;
  max-width: calc(100vw - 24px);
  max-height: min(640px, 82vh);
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 14px;
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.55);
  color: var(--dsw-alias-label-primary);
  background: rgba(9, 13, 27, 0.94);
  backdrop-filter: blur(18px) saturate(130%);
}

html[${THEME_ATTR}] .pds-popover-header {
  display: flex;
  gap: 8px;
  align-items: center;
  flex: none;
  padding: 8px 12px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  color: #eef4ff;
  font-size: 12px;
  font-weight: 500;
}

html[${THEME_ATTR}] .pds-popover-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 10px 12px 12px;
}

html[${THEME_ATTR}] .pds-popover-body .pds-settings {
  border-top: 0;
  padding: 0;
}
`

    // ── язык интерфейса темы ───────────────────────────────────────────────
    // Русский и английский равноправны, а выбор между ними в панели больше не
    // делается: язык панели следует за языком интерфейса хоста (см. hostLanguage
    // ниже). Поэтому словари живут в памяти плагина и переживают перезапуск
    // вместе с хостом, как и остальные настройки.
    const STRINGS = Object.freeze({
      ru: {
        panel: 'Звёздное небо',
        panelTitle: 'Звёздное небо',
        panelAria: 'Настройки звёздного неба',
        hintLabel: 'Что это значит',
        langNote: 'Язык панели — язык интерфейса.',
        enabled: 'Включена',
        enabledHint: 'Космос поверх интерфейса.',
        stars: 'Звёзды и туманности',
        starsHint: 'Три слоя глубины, мерцание.',
        ships: 'Корабли',
        shipsHint: 'Шлейф, смена курса, огонь навигации.',
        comets: 'Кометы и метеоры',
        cometsHint: 'Хвосты комет и пролетающие метеоры.',
        session: 'Отклик на работу агента',
        sessionHint: 'Двойная звезда при генерации, вспышка по завершении, красный отсвет при ошибке.',
        constellations: 'Созвездия',
        constellationsHint: 'Дальний план: фигуры за газом и звёздами, ниже планет.',
        constellationCount: 'Сколько созвездий',
        planets: 'Планеты',
        planetsHint: 'Медленный дрейф с терминатором и кольцом.',
        perturbation: 'Возмущение от мыши',
        perturbationHint: 'Пространство закручивается вокруг курсора.',
        underlay: 'Под текстом',
        underlayHint: 'Картина уходит под интерфейс. Выключено — светится поверх, текст читается.',
        suns: 'Солнца',
        sunsHint: 'Светила с короной, гранулами и протуберанцами.',
        blackholes: 'Чёрные дыры',
        blackholesHint: 'Тень, фотонное кольцо и раскручивающийся диск.',
        brightness: 'Яркость',
        brightnessHint: 'Плотность свечения картины. Меньше — тише, больше — светлее.',
        planetSpeed: 'Скорость планет',
        planetSpeedHint: 'Дрейф дисков по орбите. Вращение и спутники не затрагиваются.',
        frameRate: 'Частота кадров',
        frameRateHint: 'Потолок отрисовки. «Выкл» — частота экрана.',
        frameRateOff: 'Выкл',
        saveFailed: 'Не удалось сохранить настройку.',
        saveOffline: 'Настройка не сохранена: нет связи с хостом.',
      },
      en: {
        panel: 'Deep space',
        panelTitle: 'Deep space',
        panelAria: 'Deep space settings',
        hintLabel: 'What it means',
        langNote: 'The panel speaks the interface language.',
        enabled: 'Enabled',
        enabledHint: 'Deep space over the interface.',
        stars: 'Stars and nebulae',
        starsHint: 'Three depth layers, twinkling.',
        ships: 'Ships',
        shipsHint: 'Trails, course changes, navigation light.',
        comets: 'Comets and meteors',
        cometsHint: 'Comet tails and passing meteors.',
        session: 'Reacts to the agent',
        sessionHint: 'A binary star while it works, a flash when it finishes, a red flare on error.',
        constellations: 'Constellations',
        constellationsHint: 'Far plane: figures behind the gas and stars, below the planets.',
        constellationCount: 'How many constellations',
        planets: 'Planets',
        planetsHint: 'Slow drift with terminator and ring.',
        perturbation: 'Pointer perturbation',
        perturbationHint: 'Space swirls around the cursor.',
        underlay: 'Under the text',
        underlayHint: 'The scene moves behind the interface. Off — it glows on top and text stays readable.',
        suns: 'Suns',
        sunsHint: 'Stars with a corona, granulation and prominences.',
        blackholes: 'Black holes',
        blackholesHint: 'Shadow, photon ring and a spinning accretion disc.',
        brightness: 'Brightness',
        brightnessHint: 'How brightly the scene glows. Lower is calmer, higher is lighter.',
        planetSpeed: 'Planet speed',
        planetSpeedHint: 'Drift of the discs along their orbits. Rotation and moons are untouched.',
        frameRate: 'Frame rate',
        frameRateHint: 'Render cap. “Off” — the display refresh rate.',
        frameRateOff: 'Off',
        saveFailed: 'Could not save the setting.',
        saveOffline: 'Setting not saved: the host is unreachable.',
      },
    })

    // ── язык панели ────────────────────────────────────────────────────────
    // Переключателя в панели нет и не было нужды: язык интерфейса задаёт сам
    // хост (плагин @deepseek-ai/dsh-client-locale), и тот же выбор кладёт в
    // атрибут `lang` корневого элемента документа. Панель читает этот атрибут,
    // поэтому английский интерфейс даёт английскую панель, а русский —
    // русскую, без второго места, где язык можно расходиться с интерфейсом.
    // Браузерный `navigator.language` остаётся запасным путём на случай, пока
    // плагин локали не смонтирован.
    function detectLanguage() {
      const host = (document.documentElement.lang || '').toLowerCase()
      // Русский и английский у темы есть оба, поэтому выбор хода переносится
      // один в один: английский интерфейс — английская панель.
      if (host.startsWith('en')) return 'en'
      if (host.startsWith('ru')) return 'ru'
      // Языка, которого у темы нет (у хоста их всего два: en и zh), уводим на
      // язык браузера. Молча ставить русскую панель китайскому интерфейсу
      // значило бы соврать в подписи «язык панели — язык интерфейса».
      const browser = (navigator.language || '').toLowerCase()
      return browser.startsWith('en') ? 'en' : 'ru'
    }

    function translator(language) {
      return language === 'en' ? STRINGS.en : STRINGS.ru
    }

    // Наблюдатель за локалью хоста. Смена языка в настройках должна перевести
    // уже открытую панель, поэтому одного чтения при монтаже мало: подписка
    // пересобирает снимок настроек, а тот перерисовывает панель. Наблюдатель
    // создаётся на первого подписчика и снимается с последним.
    const hostLanguage = (() => {
      const listeners = new Set()
      let value = detectLanguage()
      let observer = null
      const refresh = () => {
        const next = detectLanguage()
        if (next === value) return
        value = next
        for (const listener of listeners) listener()
      }
      return {
        get: () => value,
        subscribe: (listener) => {
          if (observer === null && typeof MutationObserver !== 'undefined') {
            observer = new MutationObserver(refresh)
            observer.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] })
          }
          listeners.add(listener)
          return () => {
            listeners.delete(listener)
            if (listeners.size === 0 && observer !== null) {
              observer.disconnect()
              observer = null
            }
          }
        },
      }
    })()

    // ── настройки хоста ────────────────────────────────────────────────────
    // Потолок кадров: 0 — рисовать каждый кадр монитора, остальное — потолок.
    // Числа совпадают с перечислением в схеме хоста, неизвестное значение
    // молча уходит в безопасные 30, а не в полное отсутствие ограничения.
    const FPS_CHOICES = [0, 15, 30, 60]
    const DEFAULT_FPS = 30

    // Сколько фигур держим на небе. Верхняя граница равна длине CONSTELLATIONS:
    // созвездий в каталоге ровно столько, сколько в небе может стоять.
    const CONSTELLATION_COUNT_MIN = 0
    const CONSTELLATION_COUNT_MAX = 14
    const DEFAULT_CONSTELLATION_COUNT = 8

    // Созвездия лежат на дальнем плане — за газом и звёздами. Без приглушения
    // они читались как фигуры на стекле: слишком чисто для далёкого неба.
    const CONSTELLATION_FAR_ALPHA = 0.62
    // Слой по умолчанию светится на 40 % от «Яркости» (см. applySettings), и всё
    // нарисованное в нём гаснет почти вчетверо. Созвездия — единственное, что
    // обязано читаться и в этом режиме: линии и есть опознавательный признак
    // фигуры. При прежних числах нить 0.34 доходила до экрана с эффективной
    // яркостью 0.07, и на тёмном небе фигура превращалась в несколько бледных
    // точек: созвездий «не было видно».
    //
    // В режиме «под текстом» слой уходит ЗА интерфейс, и там числа прежние:
    // фигура должна остаться тихой, чтобы текст читался.
    const CONSTELLATION_STYLE = Object.freeze({
      over: Object.freeze({
        glow: 0.35, glowWidth: 4.5,
        thread: 0.95, threadWidth: 1.3,
        halo: 0.75, haloMid: 0.34,
        ray: 0.6,
        core: 1,
        shape: 0.19, shapeLine: 0.26,
      }),
      under: Object.freeze({
        glow: 0.09, glowWidth: 3.2,
        thread: 0.34, threadWidth: 1,
        halo: 0.5, haloMid: 0.24,
        ray: 0.28,
        core: 0.95,
        shape: 0.075, shapeLine: 0.1,
      }),
    })

    // Дальний план: приглушение целиком, а не по частям. Числа цветов остаются
    // те же — иначе пришлось бы переписывать каждую заливку.
    function constellationStyle() {
      return space.options.underlay === true ? CONSTELLATION_STYLE.under : CONSTELLATION_STYLE.over
    }
    // Доля неба под одну фигуру и множитель её точек. Далёкая фигура мельче и
    // тусклее ближней: иначе она читается как наклейка на стекле, а не как
    // часть звёздной системы за планетными дисками.
    //
    // Доля поднята с 0.12: на 1080p это было 130 px, и на фоне поля фигура
    // терялась не только по яркости, но и по размеру — линии не складывались в
    // узнаваемый рисунок. 0.16 даёт ~173 px, и это всё ещё дальний план.
    const CONSTELLATION_FAR_SIZE = 0.16
    const CONSTELLATION_FAR_STARS = 0.78

    function frameIntervalFrom(fps) {
      if (!FPS_CHOICES.includes(fps)) return 1 / DEFAULT_FPS
      return fps === 0 ? 0 : 1 / fps
    }

    const DEFAULT_SETTINGS = Object.freeze({
      enabled: true,
      stars: true,
      ships: true,
      comets: true,
      planets: true,
      perturbation: true,
      underlay: false,
      suns: true,
      blackholes: true,
      intensity: 0.85,
      fps: DEFAULT_FPS,
      session: true,
      constellations: true,
      constellationCount: DEFAULT_CONSTELLATION_COUNT,
      planetSpeed: 1,
    })

    function normalizeSettings(value) {
      const intensity = Number(value?.intensity)
      const planetSpeed = Number(value?.planetSpeed)
      const constellationCount = Number(value?.constellationCount)
      return Object.freeze({
        enabled: value?.enabled !== false,
        stars: value?.stars !== false,
        ships: value?.ships !== false,
        comets: value?.comets !== false,
        planets: value?.planets !== false,
        perturbation: value?.perturbation !== false,
        underlay: value?.underlay === true,
        suns: value?.suns !== false,
        blackholes: value?.blackholes !== false,
        intensity: Number.isFinite(intensity) ? Math.min(1.4, Math.max(0.2, intensity)) : DEFAULT_SETTINGS.intensity,
        fps: FPS_CHOICES.includes(value?.fps) ? value.fps : DEFAULT_FPS,
        session: value?.session !== false,
        constellations: value?.constellations !== false,
        // Дробное или запредельное число не пропускаем: на небе стоят только
        // целые фигуры, а 400 созвездий не существует.
        constellationCount: Number.isFinite(constellationCount)
          ? Math.min(CONSTELLATION_COUNT_MAX, Math.max(CONSTELLATION_COUNT_MIN, Math.round(constellationCount)))
          : DEFAULT_SETTINGS.constellationCount,
        planetSpeed: Number.isFinite(planetSpeed) ? Math.min(2, Math.max(0.1, planetSpeed)) : DEFAULT_SETTINGS.planetSpeed,
      })
    }

    // Хост владеет хранением: чужую форму не засеваем и дефолты не пишем.
    function createHostSettingsForm(ctx, entryId) {
      const listeners = new Set()
      const forms = new Map()
      const unavailable = Object.freeze({ status: 'unavailable', mode: 'host', writable: false })
      const current = () => forms.get('configForms') ?? forms.get('settingsScope')
      const notify = () => {
        for (const listener of listeners) listener()
      }
      const disposers = ['configForms', 'settingsScope'].map((service) =>
        ctx.inject([service], (child) => {
          child.effect(() => {
            const form =
              service === 'configForms' ? child.configForms.get(entryId) : child.settingsScope.bind({ namespace: entryId })
            forms.set(service, form)
            const off = form.subscribe(notify)
            notify()
            return () => {
              off()
              forms.delete(service)
              notify()
            }
          })
        }),
      )
      return {
        getSnapshot: () => current()?.getSnapshot() ?? unavailable,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
        mutate: (ops) => current()?.mutate(ops) ?? Promise.resolve(false),
        destroy: () => {
          listeners.clear()
          return Promise.all(disposers.map((fiber) => fiber.dispose()))
        },
      }
    }

    function createSettingsController(form) {
      const listeners = new Set()
      let saving = false
      let generation = 0
      let preview
      let error = ''
      let disposed = false
      let snapshot
      const sync = () => {
        if (disposed) return
        const host = form.getSnapshot()
        const ready = host.status === 'ready' && host.value !== undefined
        const value = preview ?? normalizeSettings(ready ? host.value : DEFAULT_SETTINGS)
        // Сообщения об ошибке переводим тем же языком, что и панель: он следует
        // за языком интерфейса хоста.
        const text = translator(hostLanguage.get())
        snapshot = Object.freeze({
          value,
          text,
          ready,
          // Новые тумблеры появляются только когда хост уже знает их схему:
          // до перезапуска хоста писать в них нечего.
          features: Object.freeze({
            suns: ready && Object.hasOwn(host.value, 'suns'),
            blackholes: ready && Object.hasOwn(host.value, 'blackholes'),
          }),
          editable: ready && host.mode === 'host' && host.writable,
          saving,
          error: error === '' ? '' : text[error],
        })
        for (const listener of listeners) listener()
      }
      const unsubscribe = form.subscribe(sync)
      // Смена языка интерфейса хоста пересобирает снимок: словари в панели
      // меняются, а значения настроек при этом те же.
      const stopLanguage = hostLanguage.subscribe(sync)
      sync()
      return {
        get: () => snapshot,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => {
            listeners.delete(listener)
          }
        },
        set: async (update) => {
          if (disposed || !snapshot.editable) return false
          const fields = Object.keys(DEFAULT_SETTINGS).filter((field) => Object.hasOwn(update, field))
          if (fields.length === 0) return false
          preview = normalizeSettings({ ...snapshot.value, ...update })
          const ops = fields.map((field) => ({ op: 'set', path: [field], value: preview[field] }))
          const current = ++generation
          saving = true
          error = ''
          sync()
          try {
            const accepted = await form.mutate(ops)
            if (!accepted && current === generation) error = 'saveFailed'
            return accepted
          } catch {
            if (current === generation) error = 'saveOffline'
            return false
          } finally {
            if (current === generation) {
              preview = undefined
              saving = false
              sync()
            }
          }
        },
        destroy: () => {
          disposed = true
          unsubscribe()
          stopLanguage()
          listeners.clear()
        },
      }
    }

    // ── космос: генераторы ─────────────────────────────────────────────────
    function createNebulae() {
      const count = 4 + Math.floor(Math.random() * 3)
      const hues = [214, 258, 196, 28, 320]
      return Array.from({ length: count }, (_, index) => ({
        x: Math.random(),
        y: Math.random(),
        radius: rand(0.22, 0.5),
        hue: hues[index % hues.length],
        alpha: rand(0.05, 0.11),
        drift: rand(0.0008, 0.0022),
      }))
    }

    function createStars(width, height) {
      const area = width * height
      const depths = [0.35, 0.65, 1]
      const densities = [0.00016, 0.0001, 0.00005]
      const sizes = [[0.35, 0.75], [0.7, 1.25], [1.1, 2.1]]
      const alphas = [[0.22, 0.45], [0.35, 0.65], [0.5, 0.9]]
      // Слои разведены по скорости: дальний еле ползёт, ближний идёт быстрее
      // всех. Максимум опущен с 44 до 22 — на 30 кадрах небо не «бежит», а
      // разрыв между слоями сохранён, иначе параллакс перестаёт читаться.
      const drifts = [5, 11, 22]
      const layers = depths.map((depth, layer) => ({
        depth,
        drift: drifts[layer],
        // Внутри слоя звёзды тоже идут не в ногу: у каждой своя скорость,
        // см. поле flow. Разброс убирает ощущение общего потока.
        stars: Array.from({ length: Math.max(24, Math.round(area * densities[layer])) }, () => ({
          x: Math.random() * width,
          y: Math.random() * height,
          radius: rand(sizes[layer][0], sizes[layer][1]),
          alpha: rand(alphas[layer][0], alphas[layer][1]),
          phase: Math.random() * TAU,
          twinkle: rand(0.4, 1.5),
          flow: 0.8 + Math.random() * 0.5,
        })),
      }))
      // Звёздные карты — самый дальний слой: они почти не сдвигаются и лежат
      // под остальными, иначе структуры расползлись бы вместе с равномерной сыпью.
      layers.push(createChartLayer(width, height))
      return layers
    }

    // ── светила ─────────────────────────────────────────────────────────────
    // Карлики: мелкие звёзды разной величины и цвета — от бурого до голубого.
    function createDwarfs() {
      const kinds = [
        { hue: 12, size: 0.7 },
        { hue: 28, size: 0.95 },
        { hue: 45, size: 1.05 },
        { hue: 205, size: 1.25 },
        { hue: 265, size: 1.1 },
      ]
      const count = 4 + Math.floor(Math.random() * 3)
      return Array.from({ length: count }, () => {
        const kind = kinds[Math.floor(Math.random() * kinds.length)]
        return {
          x: Math.random(),
          y: rand(0.06, 0.94),
          radius: rand(1.5, 4.2) * kind.size,
          hue: kind.hue + Math.floor(rand(-6, 6)),
          alpha: rand(0.35, 0.85),
          twinkle: rand(0.6, 2.2),
          phase: Math.random() * TAU,
          drift: rand(0.1, 0.5) * (Math.random() < 0.5 ? -1 : 1),
        }
      })
    }

    // Солнца: полноценные светила с короной, гранулами и протуберанцами.
    function createSuns() {
      const count = 1 + Math.floor(Math.random() * 2)
      return Array.from({ length: count }, () => ({
        x: rand(0.06, 0.94),
        y: rand(0.1, 0.9),
        radius: rand(7, 16),
        hue: rand(36, 52),
        pulse: rand(0.35, 1.1),
        phase: Math.random() * TAU,
        drift: rand(0.15, 0.6),
        granules: Array.from({ length: 6 }, () => ({
          x: rand(-0.6, 0.6),
          y: rand(-0.6, 0.6),
          r: rand(0.12, 0.3),
        })),
      }))
    }

    // Чёрные дыры: тень, фотонное кольцо и раскручивающийся аккреционный диск.
    function createBlackHoles() {
      if (Math.random() < 0.5) return []
      return Array.from({ length: 1 }, () => ({
        x: rand(0.14, 0.86),
        y: rand(0.16, 0.84),
        radius: rand(9, 17),
        disc: rand(2.3, 3.4),
        tilt: rand(-0.62, -0.24),
        spin: rand(0.5, 1.3),
        phase: Math.random() * TAU,
        drift: rand(-0.3, 0.3),
      }))
    }

    // Времена суток: один атмосферный слой, который очень медленно дрейфует
    // по палитре. Период — в минутах, альфа держится низкой, чтобы небесный
    // свет никогда не засветлял интерфейс.
    const ATMO_ALPHA = 0.16
    const ATMO_PERIOD = 900

    // Возвращает [hue, saturation, lightness, alpha] для фоновой дымки.
    // Рассвет держится на подъёме яркости первые секунды сессии.
    function atmosphereColor(time, dawn) {
      const phase = (time / ATMO_PERIOD) * TAU
      const hue = 222 + Math.sin(phase) * 18
      const saturation = 32 + Math.sin(phase * 0.5) * 6
      const lightness = 6 + (Math.cos(phase) * 0.5 + 0.5) * 3
      // Рассвет — короткий тёплый подъём, гаснущий примерно за 8 секунд.
      const dawnLift = dawn === undefined || dawn <= 0 ? 0 : Math.max(0, 1 - dawn / 8)
      const alpha = ATMO_ALPHA + dawnLift * 0.1
      return [hue, saturation, lightness + dawnLift * 3, alpha]
    }

    function drawAtmosphere(ctx, width, height) {
      const [hue, saturation, lightness, alpha] = atmosphereColor(
        space.time,
        space.dawn === undefined ? 0 : space.dawn,
      )
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      ctx.fillStyle = `hsla(${hue}, ${saturation}%, ${lightness}%, ${alpha})`
      ctx.fillRect(0, 0, width, height)
      ctx.restore()
    }

    function drawDwarfs(ctx, width, height) {
      if (space.options.stars === false) return
      ctx.save()
      for (const dwarf of space.dwarfs) {
        const x = (((dwarf.x + space.time * dwarf.drift * 0.0004) % 1.2) - 0.1) * width
        const y = dwarf.y * height
        const blink = 0.65 + 0.35 * Math.sin(space.time * dwarf.twinkle + dwarf.phase)
        const alpha = dwarf.alpha * blink
        const radius = dwarf.radius

        const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * 6)
        glow.addColorStop(0, `hsla(${dwarf.hue}, 95%, 82%, ${alpha})`)
        glow.addColorStop(0.3, `hsla(${dwarf.hue}, 90%, 68%, ${alpha * 0.35})`)
        glow.addColorStop(1, `hsla(${dwarf.hue}, 90%, 60%, 0)`)
        ctx.fillStyle = glow
        ctx.beginPath()
        ctx.arc(x, y, radius * 6, 0, TAU)
        ctx.fill()

        ctx.fillStyle = `hsla(${dwarf.hue}, 100%, 90%, ${alpha})`
        ctx.beginPath()
        ctx.arc(x, y, radius, 0, TAU)
        ctx.fill()

        // У более ярких карликов — короткие лучи: так читается разная величина.
        if (dwarf.alpha > 0.6) {
          const ray = radius * (3 + 2 * blink)
          ctx.strokeStyle = `hsla(${dwarf.hue}, 95%, 80%, ${alpha * 0.3})`
          ctx.lineWidth = 0.8
          ctx.beginPath()
          ctx.moveTo(x - ray, y)
          ctx.lineTo(x + ray, y)
          ctx.moveTo(x, y - ray * 0.6)
          ctx.lineTo(x, y + ray * 0.6)
          ctx.stroke()
        }
      }
      ctx.restore()
    }

    function drawSuns(ctx, width, height) {
      if (space.options.suns === false) return
      ctx.save()
      for (const sun of space.suns) {
        const x = (((sun.x + space.time * sun.drift * 0.0004) % 1.2) - 0.1) * width
        const y = sun.y * height
        const breath = 1 + 0.05 * Math.sin(space.time * sun.pulse + sun.phase)
        const radius = sun.radius * breath

        // Корона: широкая, медленно «дышащая».
        const corona = ctx.createRadialGradient(x, y, radius * 0.9, x, y, radius * 7)
        corona.addColorStop(0, `hsla(${sun.hue}, 100%, 74%, 0.5)`)
        corona.addColorStop(0.22, `hsla(${sun.hue + 6}, 100%, 66%, 0.18)`)
        corona.addColorStop(1, `hsla(${sun.hue + 10}, 100%, 60%, 0)`)
        ctx.fillStyle = corona
        ctx.beginPath()
        ctx.arc(x, y, radius * 7, 0, TAU)
        ctx.fill()

        // Диск: ядро почти белое, к краю уходит в цвет звезды.
        const disc = ctx.createRadialGradient(x, y, 0, x, y, radius)
        disc.addColorStop(0, 'rgba(255, 255, 248, 0.95)')
        disc.addColorStop(0.55, `hsla(${sun.hue}, 100%, 78%, 0.8)`)
        disc.addColorStop(1, `hsla(${sun.hue - 6}, 100%, 66%, 0.5)`)
        ctx.fillStyle = disc
        ctx.beginPath()
        ctx.arc(x, y, radius, 0, TAU)
        ctx.fill()

        // Гранулы: мелкие светлые пятна на поверхности.
        ctx.save()
        ctx.beginPath()
        ctx.arc(x, y, radius, 0, TAU)
        ctx.clip()
        for (const granule of sun.granules) {
          const wobble = 0.6 + 0.4 * Math.sin(space.time * 0.8 + granule.x * 9)
          ctx.fillStyle = `hsla(${sun.hue + 10}, 100%, 88%, ${0.1 * wobble})`
          ctx.beginPath()
          ctx.arc(x + granule.x * radius, y + granule.y * radius, radius * granule.r, 0, TAU)
          ctx.fill()
        }
        ctx.restore()

        // Протуберанцы: короткие дуги на краю, живут своей жизнью.
        for (let index = 0; index < 2; index += 1) {
          const flick = 0.5 + 0.5 * Math.sin(space.time * (1.6 + index * 0.7) + sun.phase + index)
          const angle = sun.phase + index * 2.2 + space.time * 0.12
          ctx.strokeStyle = `hsla(${sun.hue + 14}, 100%, 72%, ${0.18 + 0.3 * flick})`
          ctx.lineWidth = Math.max(0.7, radius * 0.1)
          ctx.beginPath()
          ctx.arc(x, y, radius * (1 + 0.08 * flick), angle, angle + 0.5 + 0.3 * flick)
          ctx.stroke()
        }
      }
      ctx.restore()
    }

    // Круг Эйнштейна: настоящего преломления пикселей здесь нет — вместо
    // него дуги дальней полосы, повёрнутые вокруг горизонта событий. Дёшево
    // и узнаваемо: у чёрной дыры появляется оправа из искажённого неба.
    function lensingArcs(hole) {
      return [
        { startAngle: Math.PI * 0.82, endAngle: Math.PI * 1.18, scale: 1.72 },
        { startAngle: Math.PI * 1.82, endAngle: Math.PI * 2.18, scale: 1.94 },
      ]
    }

    function drawLensing(ctx) {
      if (space.options.blackholes === false) return
      if (space.bandsSignature === null) return
      const band = space.bands.far.canvas
      if (band === undefined || band.width === 0) return
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (const hole of space.blackHoles) {
        const x = (((hole.x + space.time * hole.drift * 0.0005) % 1.2) - 0.1) * space.width
        const y = hole.y * space.height
        for (const arc of lensingArcs(hole)) {
          // Кусок дальнего неба, повёрнутый и сжатый в кольцо вокруг тени.
          ctx.save()
          ctx.translate(x, y)
          ctx.rotate(arc.startAngle)
          ctx.globalAlpha = 0.3
          const size = hole.radius * arc.scale * 2
          ctx.drawImage(
            band,
            0,
            0,
            band.width,
            band.height,
            0,
            -size / 2,
            size,
            size,
          )
          ctx.restore()
        }
        // Тонкий светящийся обод тени: без него оправа не читается как линза.
        const ring = ctx.createRadialGradient(x, y, hole.radius * 0.92, x, y, hole.radius * 1.9)
        ring.addColorStop(0, 'rgba(255, 236, 200, 0.3)')
        ring.addColorStop(1, 'rgba(255, 190, 120, 0)')
        ctx.fillStyle = ring
        ctx.beginPath()
        ctx.arc(x, y, hole.radius * 1.9, 0, TAU)
        ctx.fill()
      }
      ctx.restore()
    }

    function drawBlackHoles(ctx, width, height) {
      if (space.options.blackholes === false) return
      ctx.save()
      for (const hole of space.blackHoles) {
        const x = (((hole.x + space.time * hole.drift * 0.0005) % 1.2) - 0.1) * width
        const y = hole.y * height
        const r = hole.radius
        const inner = r * 1.45
        const outer = r * hole.disc

        // Ошибка агента вспыхивает у ближайшей дыры красным. Гаснет сама:
        // яркость берётся из затухающего счётчика, а не из флага.
        if (state.error > 0) {
          const flare = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 3.4)
          flare.addColorStop(0, `rgba(255, 90, 70, ${clamp(state.error * 0.34, 0, 1)})`)
          flare.addColorStop(0.45, `rgba(220, 60, 50, ${clamp(state.error * 0.14, 0, 1)})`)
          flare.addColorStop(1, 'rgba(180, 40, 40, 0)')
          ctx.save()
          ctx.globalCompositeOperation = 'lighter'
          ctx.fillStyle = flare
          ctx.beginPath()
          ctx.arc(x, y, r * 3.4, 0, TAU)
          ctx.fill()
          ctx.restore()
        }

        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(hole.tilt)
        ctx.scale(1, 0.2)

        // Вещество падает к тени: белое ядро, затем охра, затем темнота.
        const disc = ctx.createRadialGradient(0, 0, inner * 0.55, 0, 0, outer)
        disc.addColorStop(0, 'rgba(255, 248, 230, 0.95)')
        disc.addColorStop(0.22, 'rgba(255, 210, 140, 0.62)')
        disc.addColorStop(0.62, 'rgba(255, 140, 70, 0.2)')
        disc.addColorStop(1, 'rgba(170, 55, 30, 0)')
        ctx.fillStyle = disc
        ctx.beginPath()
        ctx.arc(0, 0, outer, 0, TAU)
        ctx.arc(0, 0, inner * 0.82, 0, TAU, true)
        ctx.fill()

        // Спиральные рукава диска: короткие дуги, бегущие с разной скоростью.
        for (let index = 0; index < 3; index += 1) {
          const radius = r * (1.7 + index * 0.55)
          const angle = space.time * hole.spin * (index % 2 === 0 ? 1 : -1) + hole.phase + index
          ctx.strokeStyle = `rgba(255, ${208 - index * 26}, ${150 - index * 38}, ${0.3 - index * 0.06})`
          ctx.lineWidth = r * 0.17
          ctx.beginPath()
          ctx.arc(0, 0, radius, angle, angle + 0.85)
          ctx.stroke()
        }
        ctx.restore()

        // Фотонное кольцо: тонкая яркая окружность на границе тени.
        ctx.strokeStyle = 'rgba(255, 240, 205, 0.9)'
        ctx.lineWidth = Math.max(0.7, r * 0.085)
        ctx.beginPath()
        ctx.arc(x, y, r, 0, TAU)
        ctx.stroke()
        ctx.strokeStyle = 'rgba(255, 200, 140, 0.35)'
        ctx.lineWidth = Math.max(0.5, r * 0.04)
        ctx.beginPath()
        ctx.arc(x, y, r * 1.06, 0, TAU)
        ctx.stroke()

        // Сама тень ничего не закрашивает: режим screen не умеет темнеть.
      }
      ctx.restore()
    }

    // Планеты живут в пикселях и подчиняются взаимной гравитации.
    //
    // Прежние «полосы неба» зажимали только вертикаль, и на общей границе двух
    // полос обе планеты оказывались в одной точке — так они и наезжали. Полосы
    // остались только как зона появления. Настоящее разделение теперь жёсткое:
    // если две планеты всё же сблизились, они раздвигаются симметрично.
    const PLANET_SIDES = ['left', 'right', 'top', 'bottom']
    // Притяжение намеренно слабое. Раньше потолок ускорения стоял на 5 px/с²
    // при стартовой скорости 4–11 px/с, и притяжение разгоняло планету втрое
    // от собственной скорости: импульсы строго симметричны, система
    // консервативна, и захваченная пара честно кружила по орбите — отсюда
    // «три планеты встретились и стали летать по кругу». Замер на 40
    // симуляциях по 600 с: петля (мера замкнутости траектории, 0 — прямая)
    // p90 0.289 при потолке 5 и 0.031 при потолке 0.06.
    const PLANET_G = 2200
    // Смягчение: притяжение почти постоянно и не взрывается вблизи. Взято
    // по той же сетке — с 400 притяжение вблизи было втрое резче, чем нужно
    // для «слегка согнутый путь».
    const PLANET_SOFTEN = 1200
    // Потолок ускорения, px/с². 0.06 — это примерно одно «смазывание пути»
    // за встречу: видно, что планете стало тесно, но курс не заворачивает.
    const PLANET_MAX_ACCEL = 0.06
    // Потолок скорости, px/с: планета обязана выглядеть медленной.
    const PLANET_MAX_SPEED = 42
    // Зазор между дисками: планеты не должны касаться даже краями.
    const PLANET_GAP = 26
    // Личное пространство планеты: во сколько раз «сумма двух радиусов» диски
    // держат друг друга на расстоянии. Без этого симметричная гравитация
    // допускает устойчивую тройку: у связанной группы есть форма, которая не
    // распадается, и планеты стояли рядом минутами — это и читалось как «все
    // планеты в одной тройке». Внутри личного пространства притяжение
    // сменяется отталкиванием, и куча перестаёт быть устойчивым состоянием.
    const PLANET_PERSONAL = 3.4
    // Потолок отталкивания, px/с². Вчетверо больше потолка притяжения: разойтись
    // надо сильнее, чем сойтись, иначе группа снова собирается следом.
    const PLANET_REPEL = 0.24
    // Крейсерская скорость и опорный радиус. Скорость обратно пропорциональна
    // радиусу: чем массивнее планета, тем медленнее она ползёт. Считается
    // как CRUISE * (REF_RADIUS / radius), поэтому планета вдвое крупнее
    // эталонной едет вдвое медленнее. Значения подобраны так, чтобы самая
    // мелкая (34 px) шла ~11 px/с, самая крупная (92 px) — ~4 px/с.
    const PLANET_CRUISE = 8
    const PLANET_REF_RADIUS = 60
    // Скорость не «прилипает» к крейсерской сразу: гомеостаз подтягивает её
    // плавно, с постоянной времени 1/RELAX секунд. Экспоненциальное
    // сглаживание, а не скачок — иначе гравитация и раздвижение выбивали бы
    // планету из заданной скорости каждый кадр.
    const PLANET_RELAX = 0.35
    // Отдача при столкновении. Раздвижение двигает диски, но не возвращает
    // энергию, поэтому пара схлопывалась в вечный контакт: «слипание» 0.879
    // долей кадров при притяге 0.25. Отдача 0.6 даёт 0.136 — планеты
    // расходятся и больше не липнут.
    const PLANET_RESTITUTION = 0.6
    // Блуждание курса: процесс Орнса–Уле́нбека медленно поворачивает вектор
    // скорости. Это единственное необратимое воздействие в модели — именно
    // оно ломает повторяемость замкнутого конфига. Величина в градусах в
    // секунду; скорость процесса 1.6, разброс 0.9, потолок поворота 3.
    const PLANET_WANDER = 1.6
    const PLANET_WANDER_JITTER = 0.9
    const PLANET_WANDER_MAX = 3

    function spawnPlanet(planet, width, height) {
      const side = PLANET_SIDES[Math.floor(Math.random() * PLANET_SIDES.length)]
      planet.side = side
      // Угол внутрь кадра: от стороны отмеряем небольшой разброс, чтобы
      // траектории не шли строго по нормали.
      const spread = rand(-0.45, 0.45)
      const aim = { left: 0, right: Math.PI, top: Math.PI / 2, bottom: -Math.PI / 2 }[side]
      const angle = aim + spread
      // Крейсерская скорость этой планеты: обратно пропорциональна размеру.
      const speed = planetCruiseSpeed(planet)
      planet.vx = Math.cos(angle) * speed
      planet.vy = Math.sin(angle) * speed * 0.55
      // Начальное отклонение блуждания: у планет разный характер, иначе они
      // поворачивали бы синхронно и синхронно уходили в круг.
      planet.wander = rand(-1, 1)
      // Старт — за границей кадра на своей стороне, чтобы появление читалось.
      const margin = planet.radius + 60
      if (side === 'left') planet.x = -margin
      else if (side === 'right') planet.x = width + margin
      else planet.x = Math.random() * width
      if (side === 'top') planet.y = -margin
      else if (side === 'bottom') planet.y = height + margin
      else planet.y = planet.laneTop * height + (planet.laneBottom - planet.laneTop) * height * rand(0.15, 0.85)
      return planet
    }

    // Стартовое разнесение: планета ставится в своей полосе, но не ближе
    // суммы радиусов к уже стоящим. Это гарантия на первый кадр, когда
    // гравитация ещё ничего не успела развести.
    function placePlanets(planets, width, height) {
      for (let attempt = 0; attempt < 40; attempt += 1) {
        let fits = true
        for (let index = 0; index < planets.length; index += 1) {
          const planet = planets[index]
          for (let other = 0; other < index; other += 1) {
            const neighbour = planets[other]
            const need = planet.radius + neighbour.radius + PLANET_GAP
            if (Math.hypot(planet.x - neighbour.x, planet.y - neighbour.y) < need) {
              fits = false
            }
          }
        }
        if (fits) return
        // Не подошло — сдвигаем по очереди: крайние уходят за экран, а те,
        // что уже на экране, разводятся по своей полосе.
        for (let index = 0; index < planets.length; index += 1) {
          const planet = planets[index]
          if (planet.x > -planet.radius && planet.x < width + planet.radius) {
            planet.x = rand(0, width)
          }
          if (planet.y > -planet.radius && planet.y < height + planet.radius) {
            const top = planet.laneTop * height + planet.radius
            const bottom = planet.laneBottom * height - planet.radius
            planet.y = top < bottom ? rand(top, bottom) : rand(0, height)
          }
        }
      }
    }

    // Взаимное притяжение. Импульс симметричен: минус у второй планеты, иначе
    // система тащила бы энергию из ниоткуда.
    //
    // Масса нормализована: берётся (r / 100)², то есть у планеты 34–92 px масса
    // 0.12–0.85. Раньше масса считалась как r²·r², произведение выходило
    // порядка 65 миллионов, и планета за один кадр получала десятки тысяч
    // пикселей в секунду: она перелетала экран, упиралась в край и
    // перерождалась — отсюда «снаряды» и мелькание.
    //
    // Закон мягкий: притяжение делится на расстояние, а не на квадрат, и
    // смягчение большое. Ускорение и скорость ограничены потолком, поэтому
    // разогнаться планеты не могут в принципе, сколько бы кадров ни шло.
    function planetMass(planet) {
      const scaled = planet.radius / 100
      return scaled * scaled
    }

    // Множитель дрейфа планет: 1 — как задумано, 0.5 — вдвое медленнее.
    // Настройка приходит из настроек темы; без неё поведение прежнее.
    function planetDriftScale() {
      const value = Number(space.options?.planetSpeed)
      return Number.isFinite(value) && value > 0 ? value : 1
    }

    // Крейсерская скорость планеты. Обратно пропорциональна радиусу: крупная
    // планета ползёт медленнее мелкой, как массивный камень на глине. Отношение
    // обратное, а не «1 минус доля размера»: только так скорость падает тем
    // заметнее, чем крупнее диск, и сохраняет связь при любых радиусах.
    // Проверено на 300 выборках: r≈44 → 11.05 px/с, r≈81 → 5.98 px/с,
    // отношение 1.85×. Множитель глубины и настройки темы — как прежде.
    function planetCruiseSpeed(planet) {
      const inverse = PLANET_REF_RADIUS / Math.max(1, planet.radius)
      return PLANET_CRUISE * inverse * planet.speedBias * planet.depth * planetDriftScale()
    }

    // Гомеостаз скорости: модуль скорости подтягивается к крейсерскому, и
    // гравитация с раздвижением больше не могут увести планету с её темпа.
    // Экспоненциальное сглаживание устойчиво при любом dt — в том числе при
    // низком FPS, где крупный шаг за секунду обычным множителем прыгнул бы
    // мимо цели и разогнал бы планету обратно.
    function settlePlanetSpeed(planet, dt) {
      const target = planetCruiseSpeed(planet)
      const speed = Math.hypot(planet.vx, planet.vy)
      // Полностью погашенная планета не имеет направления: задаём случайное,
      // иначе она стояла бы столбом, пока гравитация её не раскачает.
      if (speed < 1e-4) {
        const angle = Math.random() * Math.PI * 2
        planet.vx = Math.cos(angle) * target
        planet.vy = Math.sin(angle) * target
        return
      }
      const blend = 1 - Math.exp(-PLANET_RELAX * dt)
      const scale = (speed + (target - speed) * blend) / speed
      planet.vx *= scale
      planet.vy *= scale
    }

    // Блуждание курса. Процесс Орнса–Уле́нбека: ускорение затухает к нулю, а
    // шум подмешивается на каждом шаге, поэтому угол поворота ограничен и не
    // «дёргается». Это единственное необратимое воздействие модели: без него
    // система консервативна (импульсы симметричны, а раздвижение энергию
    // только отнимает) и любой захваченный конфиг повторялся бы вечно — то
    // есть круг был не дефектом отрисовки, а следствием законов сохранения.
    function wanderPlanetHeading(planet, dt) {
      planet.wander = planet.wander * (1 - PLANET_WANDER_JITTER) + rand(-1, 1) * PLANET_WANDER_JITTER
      const bounded = Math.max(-PLANET_WANDER_MAX, Math.min(PLANET_WANDER_MAX, planet.wander))
      const angle = (bounded * PLANET_WANDER * dt * Math.PI) / 180
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      const vx = planet.vx * cos - planet.vy * sin
      planet.vy = planet.vx * sin + planet.vy * cos
      planet.vx = vx
    }

    function applyPlanetGravity(dt) {
      const planets = space.planets
      // Притяжение — часть темпа неба, поэтому тянется тем же множителем, что и
      // дрейф. Раньше оно не зависело от настройки, и ползунок «Скорость
      // планет» на низком значении делал ровно обратное задуманному: планеты
      // еле ползли, а стягивало их полной силой — тройка сбивалась в кучу и
      // жила в ней минутами.
      const drift = planetDriftScale()
      for (let i = 0; i < planets.length; i += 1) {
        for (let j = i + 1; j < planets.length; j += 1) {
          const a = planets[i]
          const b = planets[j]
          const dx = b.x - a.x
          const dy = b.y - a.y
          const d = Math.max(1, Math.hypot(dx, dy))
          const contact = a.radius + b.radius
          const reach = contact * PLANET_PERSONAL
          // Мягкое ядро. Ближе личного пространства планеты не тянутся, а
          // отталкиваются, и толчок растёт к самому касанию. На краю зоны
          // отталкивание ровно нулевое, поэтому снаружи закон прежний и путь
          // по-прежнему слегка искривляется.
          const force =
            d < reach
              ? -PLANET_REPEL * ((reach - d) / Math.max(1, reach - contact))
              : Math.min(PLANET_MAX_ACCEL, (PLANET_G * planetMass(a) * planetMass(b)) / (d + PLANET_SOFTEN)) * drift
          const fx = (dx / d) * force * dt
          const fy = (dy / d) * force * dt
          a.vx += fx
          a.vy += fy
          b.vx -= fx
          b.vy -= fy
        }
      }
    }

    // Жёсткое разделение. Гравитация сама по себе лишь искривляет путь и при
    // малых скоростях сводит планеты в точку, поэтому наезд пресекается здесь:
    // при пересечении дисков обе планеты получают одинаковый толчок наружу.
    //
    // Вместе с толчком даётся отдача по навстречу сближению. Без неё
    // разделение работает как губка: позиции раздвигаются, а импульс,
    // направленный внутрь, остаётся и подпитывает следующее сближение. Замер:
    // доля кадров в раздвижении была 0.879 при слабом притяге, а с отдачей
    // 0.136 — планеты расходятся после встречи и больше не липнут.
    function separatePlanets() {
      const planets = space.planets
      for (let i = 0; i < planets.length; i += 1) {
        for (let j = i + 1; j < planets.length; j += 1) {
          const a = planets[i]
          const b = planets[j]
          const dx = b.x - a.x
          const dy = b.y - a.y
          const need = a.radius + b.radius + PLANET_GAP
          const d = Math.hypot(dx, dy)
          if (d >= need) continue
          // Совпадение точек — случай вырожденный: берём фиксированное
          // направление, иначе деление на ноль даст NaN и планету выбросит.
          const nx = d > 0.001 ? dx / d : 1
          const ny = d > 0.001 ? dy / d : 0
          const push = (need - d) / 2
          a.x -= nx * push
          a.y -= ny * push
          b.x += nx * push
          b.y += ny * push
          // Отдача. Скорость сближения — это проекция относительной скорости
          // на ось между центрами; положительное значение означает расхождение
          // и отдачу не требует. Импульс делится пополам: он общий.
          const approach = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
          if (approach < 0) {
            const impulse = (-approach * PLANET_RESTITUTION) / 2
            a.vx -= nx * impulse
            a.vy -= ny * impulse
            b.vx += nx * impulse
            b.vy += ny * impulse
          }
        }
      }
    }

    function updatePlanets(dt, width, height) {
      for (const planet of space.planets) {
        planet.x += planet.vx * dt
        planet.y += planet.vy * dt
        const margin = planet.radius + 60
        if (planet.x < -margin || planet.x > width + margin) spawnPlanet(planet, width, height)
        else if (planet.y < -margin || planet.y > height + margin) spawnPlanet(planet, width, height)
      }
      applyPlanetGravity(dt)
      separatePlanets()
      // Потолок скорости применяется ПОСЛЕ всех сил, а не до них: иначе между
      // ограничением и концом кадра гравитация снова набирала бы скорость выше
      // предела. Теперь скорость не превышает потолок ни в один момент кадра, и
      // планета не может перелететь экран и переродиться — отсюда был «мелькающий»
      // перелёт снарядом.
      for (const planet of space.planets) {
        // 1) Темп. Скорость подтягивается к крейсерской, а крейсерская обратно
        // пропорциональна радиусу. Пока притяжение и раздвижение умели уводить
        // скорость произвольно, модуль скорости плавал от 4 до 42 px/с, а
        // крупная планета из-за большей массы притягивала соседей сильнее —
        // ровно наоборот задуманному «массивнее — медленнее».
        settlePlanetSpeed(planet, dt)
        // 2) Потолок. Применяется ПОСЛЕ всех сил, иначе между ограничением и
        // концом кадра гравитация снова набирала бы скорость выше предела.
        const speed = Math.hypot(planet.vx, planet.vy)
        const limit = PLANET_MAX_SPEED * planetDriftScale()
        if (speed > limit) {
          const scale = limit / speed
          planet.vx *= scale
          planet.vy *= scale
        }
        // 3) Блуждание — после потолка, чтобы поворот курса не мог быть срезан
        // ограничением по модулю.
        wanderPlanetHeading(planet, dt)
      }
    }

    function createPlanets(width, height) {
      const count = 2 + Math.floor(Math.random() * 2)
      const kinds = ['gas', 'rock', 'ice']
      const baseHue = { gas: 28, rock: 18, ice: 198 }
      return Array.from({ length: count }, (_, index) => {
        const kind = kinds[index % kinds.length]
        const hue = baseHue[kind] + Math.floor(rand(-8, 8))
        const planet = {
          depth: rand(0.45, 1),
          radius: rand(34, 92),
          // Разброс вокруг крейсерской скорости. Обратная пропорция радиусу
          // даёт закон, а этот множитель — характер: две планеты одного
          // размера всё равно ползут чуть по-разному, иначе небо читалось бы
          // как механизм с одинаковыми шестернями.
          speedBias: rand(0.85, 1.15),
          // Начальное отклонение блуждания задаётся при появлении.
          wander: rand(-1, 1),
          hue,
          kind,
          lightAngle: rand(-2.6, -0.5),
          // Вращение вокруг оси: медленное и в разные стороны, знак задаёт
          // видимое направление. Углов наклон не путает с lightAngle — это
          // другая ось, она продолжает задавать освещение.
          spin: rand(0.02, 0.085) * (Math.random() < 0.5 ? -1 : 1),
          spinAngle: Math.random() * TAU,
          ring: kind === 'gas' && index % 2 === 0,
          tilt: rand(-0.5, -0.2),
          alpha: kind === 'gas' ? 0.5 : 0.42,
        }
        // Каждая планета получает свою полосу неба, и py зажат в неё, поэтому
        // две планеты физически не могут оказаться рядом ни при рождении, ни
        // на лету. Полосы делят высоту экрана, а небо — ваньки-встаньку: сосед
        // сверху или снизу всё равно далеко по вертикали.
        planet.laneTop = index / count
        planet.laneBottom = (index + 1) / count
        if (kind === 'gas') {
          // Полосы газового гиганта: их больше и они контрастнее прежних
          // 0.06–0.14, которые после умножения на alpha планеты давали 0.03 —
          // рельефа не было видно вовсе.
          planet.bands = Array.from({ length: 9 }, (_, band) => ({
            offset: rand(-0.72, 0.72),
            height: rand(0.035, 0.1),
            hue: hue + Math.floor(rand(-22, 22)),
            alpha: rand(0.2, 0.42),
            // Полосы разной ширины: тонкие и толстые, иначе диск выглядит
            // ровно покрашенным.
            weight: band % 3 === 0 ? 1.5 : 1,
          }))
        } else {
          // Пятна и кратеры: часть вытянута, часть круглая, альфа заметная.
          planet.spots = Array.from({ length: 11 }, () => ({
            x: rand(-0.78, 0.78),
            y: rand(-0.78, 0.78),
            r: rand(0.05, 0.17),
            squash: rand(0.55, 1),
            hue: hue + Math.floor(rand(-30, 30)),
            alpha: rand(0.18, 0.4),
          }))
          // Спутники заводятся не у всех планет: пустому небу кольца не нужны.
          // У части планет по одному–три, у каждого своя орбита и своя скорость.
          if (Math.random() < 0.55) {
            const moons = 1 + Math.floor(Math.random() * 3)
            planet.orbitTilt = rand(-0.45, 0.1)
            planet.orbiters = Array.from({ length: moons }, (_, index) => {
              const orbit = planet.radius * (1.85 + index * 0.8 + rand(0, 0.35))
              return {
                r: orbit,
                // Ближние орбиты быстрее дальних — так и ведёт себя Кеплер,
                // и глаз это считывает как движение, а не как вращение диска.
                speed: 0.42 / Math.pow(orbit / (planet.radius * 2), 1.5) * rand(0.8, 1.25),
                phase: Math.random() * TAU,
                size: Math.max(0.9, planet.radius * rand(0.05, 0.115)),
                hue: 206 + Math.floor(rand(-24, 24)),
                alpha: rand(0.5, 0.9),
              }
            })
          }
          // Тёмные моря — крупные низкопрозрачные пятна, дающие масштаб.
          planet.seas = Array.from({ length: 3 }, () => ({
            x: rand(-0.6, 0.6),
            y: rand(-0.6, 0.6),
            r: rand(0.2, 0.42),
            squash: rand(0.6, 1),
            hue: hue + Math.floor(rand(-40, -10)),
            alpha: rand(0.12, 0.24),
          }))
          // Огни городов. Живут на НОЧНОЙ стороне: точка гаснет на светлой
          // стороне, тускнеет к терминатору и прижимается к краю диска. У
          // земного облика города собраны в скопления, а не рассыпаны.
          planet.cities = Array.from({ length: 14 }, () => {
            // Скопление: сперва выбирается центр, потом точка рядом с ним.
            const clusterX = rand(-0.62, 0.62)
            const clusterY = rand(-0.62, 0.62)
            return {
              x: clamp(clusterX + rand(-0.22, 0.22), -0.82, 0.82),
              y: clamp(clusterY + rand(-0.22, 0.22), -0.82, 0.82),
              // Размер считается от радиуса планеты. Прежние 0.006–0.017 при
              // радиусе 34–92 px давали 0.2–1.5 пикселя — точка меньше
              // пикселя не рисуется вовсе, и городов просто не было видно.
              r: rand(0.022, 0.055),
              hue: 38 + Math.floor(rand(-6, 8)),
              alpha: rand(0.6, 1),
            }
          })
        }
        return spawnPlanet(planet, width, height)
      })
    }

    // Кометы: три размера и три типа хвоста. Маленькие быстрые с коротким
    // пылевым хвостом, средние — самые обычные, крупные медленные с длинным
    // ионовым. Скорость задаётся базой, помноженной на класс, а размер внутри
    // класса — глубиной, поэтому дальняя большая всё равно мельче ближней.
    const COMET_CLASSES = Object.freeze({
      wisp: Object.freeze({ head: 0.55, speed: 1.65, length: 0.5, width: 1.5 }),
      bearer: Object.freeze({ head: 1, speed: 1, length: 1, width: 2.4 }),
      giant: Object.freeze({ head: 1.9, speed: 0.55, length: 1.7, width: 3.6 }),
    })

    // dust — широкий тусклый пылевой, ion — узкий яркий и резкий,
    // plasma — двуцветный с коротким противотоком.
    const COMET_VARIANTS = Object.freeze(['dust', 'ion', 'plasma'])

    // Появление кометы: курс полный — и вверх, и вниз, — а голова входит в кадр
    // с края, а не возникает посреди неба.
    //
    // Раньше знак ставила сама строка `vy: rand(2, 7) * spec.speed`: положительный
    // всегда, поэтому кометы летели только сверху вниз, а `y` при появлении
    // брался из верхних двух третей кадра. Ни документ, ни код это не обещали —
    // просто так сложилось, и небо смотрелось односторонним.
    const COMET_MARGIN = 0.1
    function launchComet(comet) {
      const spec = COMET_CLASSES[comet.className]
      const right = Math.random() < 0.5
      const down = Math.random() < 0.5
      comet.vx = rand(9, 20) * spec.speed * (right ? 1 : -1)
      comet.vy = rand(2, 7) * spec.speed * (down ? 1 : -1)
      comet.wobble = Math.random() * TAU
      // Вход по преобладающей оси: у пологой кометы это боковой край, и она
      // появляется сразу, а не после долгого пути над кадром.
      if (Math.abs(comet.vx) >= Math.abs(comet.vy)) {
        comet.x = right ? -COMET_MARGIN : 1 + COMET_MARGIN
        comet.y = rand(0.15, 0.85)
      } else {
        comet.x = rand(0.15, 0.85)
        comet.y = down ? -COMET_MARGIN : 1 + COMET_MARGIN
      }
      return comet
    }

    function createComets() {
      const names = Object.keys(COMET_CLASSES)
      const count = 4 + Math.floor(Math.random() * 3)
      return Array.from({ length: count }, (_, index) => {
        const name = names[index % names.length]
        const spec = COMET_CLASSES[name]
        const depth = rand(0.4, 1)
        return launchComet({
          className: name,
          variant: COMET_VARIANTS[index % COMET_VARIANTS.length],
          depth,
          head: spec.head * depth,
          lineWidth: spec.width * depth,
          length: rand(160, 320) * spec.length,
          alpha: rand(0.35, 0.6),
        })
      })
    }

    // Звёздные карты: узнаваемые структуры на фиксированных местах неба
    // вместо равномерной сыпи. Каждая — детерминированный генератор от
    // зерна, поэтому при перезапуске окна карта не прыгает.
    const CHART_SPOTS = Object.freeze([
      Object.freeze({ name: 'spiral', x: 0.18, y: 0.24, scale: 1, tilt: -0.32 }),
      Object.freeze({ name: 'globular', x: 0.79, y: 0.71, scale: 0.85, tilt: 0 }),
      Object.freeze({ name: 'andromeda', x: 0.52, y: 0.9, scale: 1.25, tilt: -0.5 }),
      Object.freeze({ name: 'pleiades', x: 0.88, y: 0.18, scale: 0.7, tilt: 0.18 }),
    ])

    // Логарифмическая спираль с ветвлением: рукава отходят от ядра плавно.
    function chartSpiral(seed, spot) {
      const stars = []
      const arms = 2
      const steps = 130
      const reach = 0.11 * spot.scale
      for (let step = 0; step < steps; step += 1) {
        const t = step / steps
        const radius = reach * Math.pow(t, 1.7)
        for (let arm = 0; arm < arms; arm += 1) {
          const angle = t * 5.2 + (arm / arms) * TAU + spot.tilt
          const jitter = ((seed * 9301 + step * 49297 + arm * 233) % 233280) / 233280
          stars.push({
            x: spot.x + Math.cos(angle) * radius + (jitter - 0.5) * 0.004,
            y: spot.y + Math.sin(angle) * radius * 0.72 + (jitter - 0.5) * 0.004,
            radius: 0.4 + t * 0.9,
            alpha: 0.16 + (1 - t) * 0.4,
            twinkle: 0.4 + jitter,
            phase: jitter * TAU,
          })
        }
      }
      // Ядро — плотное скопление в центре.
      for (let index = 0; index < 26; index += 1) {
        const jitter = ((seed * 7919 + index * 104729) % 104729) / 104729
        const angle = jitter * TAU
        const radius = 0.018 * spot.scale * Math.sqrt(jitter)
        stars.push({
          x: spot.x + Math.cos(angle) * radius,
          y: spot.y + Math.sin(angle) * radius * 0.72,
          radius: 0.5 + jitter * 0.5,
          alpha: 0.5,
          twinkle: 0.6,
          phase: jitter * TAU,
        })
      }
      return stars
    }

    // Шаровое скопление: плотное ядро и разреженная кромка.
    function chartGlobular(seed, spot) {
      const stars = []
      const count = 190
      for (let index = 0; index < count; index += 1) {
        const jitter = ((seed * 15485863 + index * 32452843) % 999983) / 999983
        const angle = jitter * TAU
        // Кубический закон: центр забит, край пустеет.
        const radius = 0.075 * spot.scale * Math.pow(jitter, 0.42)
        stars.push({
          x: spot.x + Math.cos(angle) * radius,
          y: spot.y + Math.sin(angle) * radius,
          radius: 0.35 + (1 - Math.pow(jitter, 0.42)) * 0.75,
          alpha: 0.22 + (1 - Math.pow(jitter, 0.6)) * 0.5,
          twinkle: 0.4 + jitter * 0.9,
          phase: jitter * TAU,
        })
      }
      return stars
    }

    // Андромеда: наклонённый эллипс с ядром и разреженной пылью.
    function chartAndromeda(seed, spot) {
      const stars = []
      for (let index = 0; index < 150; index += 1) {
        const jitter = ((seed * 49979687 + index * 67867967) % 1000003) / 1000003
        const spread = Math.pow(jitter, 0.6)
        const angle = jitter * TAU
        const along = Math.cos(angle) * 0.14 * spot.scale * spread
        const across = Math.sin(angle) * 0.032 * spot.scale * spread
        stars.push({
          x: spot.x + along * Math.cos(spot.tilt) - across * Math.sin(spot.tilt),
          y: spot.y + along * Math.sin(spot.tilt) + across * Math.cos(spot.tilt),
          radius: 0.3 + spread * 0.7,
          alpha: 0.12 + spread * 0.42,
          twinkle: 0.3 + jitter * 0.7,
          phase: jitter * TAU,
        })
      }
      for (let index = 0; index < 40; index += 1) {
        const jitter = ((seed * 86028121 + index * 179424673) % 1000033) / 1000033
        const angle = jitter * TAU
        const along = Math.cos(angle) * 0.2 * spot.scale
        const across = Math.sin(angle) * 0.07 * spot.scale
        stars.push({
          x: spot.x + along * Math.cos(spot.tilt) - across * Math.sin(spot.tilt),
          y: spot.y + along * Math.sin(spot.tilt) + across * Math.cos(spot.tilt),
          radius: 0.28,
          alpha: 0.1,
          twinkle: 0.5,
          phase: jitter * TAU,
        })
      }
      return stars
    }

    // Плеяды: сцепленная группа из семи ярких звёзд с ореолом — их холодный
    // синий отлив отличает скопление от рассеянной пыли.
    function chartPleiades(seed, spot) {
      const stars = []
      for (let index = 0; index < 7; index += 1) {
        const jitter = ((seed * 32452843 + index * 49979687) % 999983) / 999983
        const angle = jitter * TAU
        const radius = 0.038 * spot.scale * (0.4 + jitter)
        stars.push({
          x: spot.x + Math.cos(angle) * radius,
          y: spot.y + Math.sin(angle) * radius * 0.85,
          radius: 1.1 + jitter * 0.7,
          alpha: 0.72 + jitter * 0.28,
          twinkle: 0.5 + jitter * 0.8,
          phase: jitter * TAU,
          cool: true,
        })
      }
      for (let index = 0; index < 60; index += 1) {
        const jitter = ((seed * 86028121 + index * 32452843) % 1000033) / 1000033
        const angle = jitter * TAU
        const radius = 0.07 * spot.scale * Math.sqrt(jitter)
        stars.push({
          x: spot.x + Math.cos(angle) * radius,
          y: spot.y + Math.sin(angle) * radius * 0.85,
          radius: 0.3 + jitter * 0.4,
          alpha: 0.1 + jitter * 0.2,
          twinkle: 0.4 + jitter,
          phase: jitter * TAU,
          cool: true,
        })
      }
      return stars
    }

    const CHART_BUILDERS = Object.freeze({
      spiral: chartSpiral,
      globular: chartGlobular,
      andromeda: chartAndromeda,
      pleiades: chartPleiades,
    })

    // Собирает все карты в плоский список звёзд. Зерно обязательно: без него
    // карта пересобиралась бы заново при каждом resize и дёргалась бы.
    function chartBodies(seed) {
      const stars = []
      CHART_SPOTS.forEach((spot, index) => {
        stars.push(...CHART_BUILDERS[spot.name](seed + index * 7919, spot))
      })
      return stars
    }

    function createChartLayer(width, height) {
      const drift = 1.1
      return {
        // Глубина обязательна: warpField берёт её у слоя, и без неё возмущение
        // от курсора посчиталось бы по undefined.
        depth: 0.15,
        drift,
        stars: chartBodies(20260928).map((star) => ({
          x: star.x * width,
          y: star.y * height,
          radius: star.radius,
          alpha: star.alpha,
          twinkle: star.twinkle,
          phase: star.phase,
          flow: 0.8 + Math.random() * 0.5,
          cool: star.cool === true,
        })),
      }
    }

    // Созвездия: узнаваемые фигуры из настоящих ярких звёзд. Координаты
    // заданы внутри квадрата фигуры (0…1) и переносятся в точку неба.
    //
    // Главное правило: все звёзды фигуры смещаются ОДНИМ и тем же сдвигом.
    // Иначе фигура расползлась бы и перестала быть узнаваемой.
    const CONSTELLATIONS = Object.freeze([
      Object.freeze({
        name: 'Большая Медведица',
        x: 0.06,
        y: 0.74,
        scale: 1,
        // Медведица: ковш. mag — видимая величина, 1 самая яркая.
        stars: Object.freeze([
          [0.97, 0.06, 1.8], [0.79, 0.19, 2.2], [0.61, 0.3, 1.8],
          [0.44, 0.26, 3.3], [0.29, 0.44, 2.4], [0.11, 0.4, 2.4], [0.07, 0.18, 1.8],
        ]),
        links: Object.freeze([[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]]),
      }),
      Object.freeze({
        name: 'Орион',
        x: 0.3,
        y: 0.04,
        scale: 0.92,
        stars: Object.freeze([
          [0.04, 0.12, 1.6], [0.31, 0.05, 2.1], [0.41, 0.4, 2.4],
          [0.5, 0.44, 2.2], [0.59, 0.48, 2.6], [0.44, 0.88, 2.5], [0.74, 0.92, 0.4],
        ]),
        // Пояс Ориона — три звезды в линию, главный его признак.
        links: Object.freeze([
          [0, 2], [1, 4], [2, 3], [3, 4], [4, 6], [2, 5], [0, 1],
        ]),
      }),
      Object.freeze({
        name: 'Кассиопея',
        x: 0.62,
        y: 0.36,
        scale: 0.86,
        // Буква W — её узнают мгновенно.
        stars: Object.freeze([
          [0.03, 0.52, 2.4], [0.24, 0.18, 2.2], [0.46, 0.62, 2.5],
          [0.68, 0.18, 2.5], [0.94, 0.58, 3.4],
        ]),
        links: Object.freeze([[0, 1], [1, 2], [2, 3], [3, 4]]),
      }),
      Object.freeze({
        name: 'Южный Крест',
        x: 0.9,
        y: 0.6,
        scale: 0.8,
        stars: Object.freeze([
          [0.5, 0.03, 1.3], [0.5, 0.97, 1.7], [0.22, 0.38, 2.8],
          [0.78, 0.6, 2.7], [0.86, 0.12, 3.1],
        ]),
        // Два конца креста и его перекладина.
        links: Object.freeze([[0, 1], [2, 3], [0, 4]]),
      }),
      Object.freeze({
        name: 'Лев',
        x: 0.02,
        y: 0.32,
        scale: 0.9,
        // Серп и треугольник хвоста — фигура читается сразу.
        stars: Object.freeze([
          [0.1, 0.62, 2.6], [0.2, 0.4, 2.4], [0.36, 0.24, 2.7],
          [0.58, 0.18, 2.5], [0.8, 0.26, 2.3], [0.84, 0.52, 2.6],
          [0.66, 0.68, 3.3], [0.42, 0.6, 3.4], [0.16, 0.82, 1.4],
        ]),
        links: Object.freeze([
          [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0], [7, 8],
        ]),
      }),
      Object.freeze({
        name: 'Скорпион',
        x: 0.28,
        y: 0.56,
        scale: 0.88,
        // Длинное изогнутое тело и жало; Антарес — красная звезда в поясе.
        stars: Object.freeze([
          [0.06, 0.2, 2.9], [0.16, 0.34, 2.6], [0.3, 0.45, 2.7],
          [0.45, 0.5, 1.1], [0.6, 0.48, 2.5], [0.72, 0.38, 2.8],
          [0.8, 0.22, 2.6], [0.88, 0.08, 2.9], [0.96, 0.2, 3.2],
        ]),
        links: Object.freeze([[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [6, 8]]),
      }),
      Object.freeze({
        name: 'Близнецы',
        x: 0.44,
        y: 0.06,
        scale: 0.8,
        // Две параллельные цепочки и головы — «близнецы» читаются по схожести.
        stars: Object.freeze([
          [0.12, 0.12, 1.6], [0.2, 0.4, 1.6], [0.12, 0.66, 1.6], [0.08, 0.86, 1.9],
          [0.62, 0.1, 1.2], [0.56, 0.38, 1.6], [0.7, 0.64, 1.6], [0.62, 0.86, 2.3],
          [0.34, 0.28, 2.8], [0.4, 0.52, 2.8],
        ]),
        links: Object.freeze([[0, 1], [1, 2], [2, 3], [4, 5], [5, 6], [6, 7], [0, 4], [8, 9]]),
      }),
      Object.freeze({
        name: 'Орел',
        x: 0.74,
        y: 0.5,
        scale: 0.78,
        // Треугольник-крылья и звезда под ними — тело на согнутых крыльях.
        stars: Object.freeze([
          [0.04, 0.12, 2.7], [0.5, 0.3, 0.8], [0.96, 0.12, 2.7],
          [0.5, 0.82, 3.1], [0.26, 0.46, 3.4], [0.76, 0.46, 3.5],
        ]),
        links: Object.freeze([[0, 1], [1, 2], [0, 2], [1, 3], [0, 4], [2, 5]]),
      }),
      Object.freeze({
        name: 'Дракон',
        x: 0.52,
        y: 0.66,
        scale: 0.94,
        // Зигзаг: голова, шея, тело и хвост вниз.
        stars: Object.freeze([
          [0.06, 0.08, 3.1], [0.22, 0.16, 2.8], [0.4, 0.12, 2.7],
          [0.58, 0.22, 3.0], [0.7, 0.4, 2.6], [0.62, 0.58, 2.8],
          [0.44, 0.64, 2.9], [0.26, 0.6, 3.0], [0.12, 0.72, 3.1], [0.06, 0.9, 2.8],
        ]),
        links: Object.freeze([[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9]]),
      }),
      Object.freeze({
        name: 'Лебедь',
        x: 0.36,
        y: 0.3,
        scale: 0.82,
        // Северный крест: длинное крыло, поперечная перекладина, голова.
        stars: Object.freeze([
          [0.5, 0.02, 1.8], [0.5, 0.5, 2.2], [0.5, 0.98, 2.5],
          [0.18, 0.42, 2.6], [0.84, 0.56, 2.7], [0.5, 0.78, 3.2],
        ]),
        links: Object.freeze([[0, 1], [1, 2], [3, 1], [1, 4]]),
      }),
      Object.freeze({
        name: 'Центавр',
        x: 0.66,
        y: 0.86,
        scale: 0.9,
        // Гигант рядом с Южным Крестом; здесь та же длинная вытянутость.
        stars: Object.freeze([
          [0.06, 0.24, 2.6], [0.3, 0.3, 2.4], [0.56, 0.4, 1.1],
          [0.78, 0.5, 2.5], [0.92, 0.66, 2.3], [0.5, 0.78, 2.6],
          [0.26, 0.7, 2.7],
        ]),
        links: Object.freeze([[0, 1], [1, 2], [2, 3], [3, 4], [2, 5], [5, 6], [6, 1]]),
      }),
      Object.freeze({
        name: 'Пёс Большой',
        x: 0.06,
        y: 0.9,
        scale: 0.86,
        // Сириус — самая яркая звезда неба, нос собаки.
        stars: Object.freeze([
          [0.06, 0.78, 0.4], [0.22, 0.66, 2.2], [0.42, 0.52, 2.6],
          [0.64, 0.38, 1.8], [0.84, 0.24, 2.1], [0.7, 0.12, 2.5],
          [0.46, 0.16, 3.0],
        ]),
        links: Object.freeze([[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6]]),
      }),
      Object.freeze({
        name: 'Лира',
        x: 0.7,
        y: 0.2,
        scale: 0.7,
        // Маленький параллелограмм с Вегой — крошечная, но узнаваемая.
        stars: Object.freeze([
          [0.14, 0.16, 0.3], [0.2, 0.62, 3.6], [0.66, 0.72, 3.3],
          [0.82, 0.26, 3.2], [0.52, 0.1, 4.2],
        ]),
        links: Object.freeze([[0, 1], [1, 2], [2, 3], [3, 0], [0, 4]]),
      }),
      Object.freeze({
        name: 'Персей',
        x: 0.82,
        y: 0.86,
        scale: 0.84,
        // Изогнутая цепочка к Мирафу — фигура «подплывает» к Южному Кресту.
        stars: Object.freeze([
          [0.08, 0.86, 2.2], [0.22, 0.66, 2.4], [0.4, 0.52, 2.8],
          [0.62, 0.4, 2.2], [0.84, 0.24, 2.3], [0.7, 0.12, 2.9],
        ]),
        links: Object.freeze([[0, 1], [1, 2], [2, 3], [3, 4], [3, 5]]),
      }),
    ])

    // Силуэты-подсказки. Не иллюстрация, а намёк: полупрозрачная форма,
    // наложенная на фигуру, чтобы тот, кто знает созвездие, угадал, а остальные
    // ничего не заметили. Поэтому они еле видны и лежат ПОД звёздами.
    //
    // Три примитива, чтобы не тащить в проект графику:
    //   poly   — замкнутая область,
    //   stroke — линия переменной толщины (лапы, хвост, шея),
    //   disc   — круг (голова, глаз).
    // Все координаты — в той же системе 0…1, что и звёзды фигуры.
    // Бледность самого силуэта задаёт CONSTELLATION_STYLE: shape и shapeLine.
    // Отдельных констант больше нет, чтобы число нельзя было прочитать в одном
    // месте, а рисовать по другому.

    const CONSTELLATION_SILHOUETTES = Object.freeze({
      'Большая Медведица': Object.freeze({
        // Медведь: тело вдоль ковша, голова у морды, четыре лапы, короткий хвост.
        marks: Object.freeze([
          { kind: 'poly', points: Object.freeze([[0.14, 0.26], [0.5, 0.18], [0.66, 0.34], [0.5, 0.54], [0.2, 0.5]]) },
          { kind: 'disc', x: 0.1, y: 0.19, r: 0.11, alpha: 1.15 },
          { kind: 'poly', points: Object.freeze([[0.02, 0.14], [0.1, 0.08], [0.13, 0.2], [0.05, 0.22]]) },
          { kind: 'stroke', width: 0.035, points: Object.freeze([[0.22, 0.5], [0.2, 0.66]]) },
          { kind: 'stroke', width: 0.035, points: Object.freeze([[0.34, 0.54], [0.33, 0.7]]) },
          { kind: 'stroke', width: 0.035, points: Object.freeze([[0.5, 0.54], [0.5, 0.7]]) },
          { kind: 'stroke', width: 0.035, points: Object.freeze([[0.62, 0.44], [0.66, 0.58]]) },
          { kind: 'stroke', width: 0.02, points: Object.freeze([[0.66, 0.3], [0.8, 0.16], [0.9, 0.24]]) },
        ]),
      }),
      'Орион': Object.freeze({
        // Охотник: голова, плечи, туловище, ПОЯС поперёк и сабля вниз.
        marks: Object.freeze([
          { kind: 'disc', x: 0.17, y: 0.08, r: 0.075, alpha: 1.15 },
          { kind: 'poly', points: Object.freeze([[0.03, 0.14], [0.3, 0.05], [0.4, 0.36], [0.3, 0.46], [0.1, 0.34]]) },
          { kind: 'poly', alpha: 1.5, points: Object.freeze([[0.37, 0.4], [0.63, 0.46], [0.62, 0.54], [0.36, 0.48]]) },
          { kind: 'stroke', width: 0.04, points: Object.freeze([[0.1, 0.16], [0.24, 0.36]]) },
          { kind: 'stroke', width: 0.04, points: Object.freeze([[0.3, 0.08], [0.34, 0.3]]) },
          { kind: 'stroke', width: 0.05, points: Object.freeze([[0.42, 0.5], [0.44, 0.88]]) },
          { kind: 'stroke', width: 0.05, points: Object.freeze([[0.6, 0.54], [0.74, 0.9]]) },
          { kind: 'stroke', width: 0.03, alpha: 1.3, points: Object.freeze([[0.49, 0.5], [0.52, 0.72]]) },
        ]),
      }),
      'Кассиопея': Object.freeze({
        // Царица на троне: изгиб W — её сидящая поза, сверху корона.
        marks: Object.freeze([
          { kind: 'poly', points: Object.freeze([[0.1, 0.62], [0.3, 0.28], [0.5, 0.66], [0.7, 0.28], [0.9, 0.6], [0.86, 0.8], [0.14, 0.8]]) },
          { kind: 'disc', x: 0.46, y: 0.42, r: 0.08, alpha: 1.15 },
          { kind: 'poly', alpha: 1.3, points: Object.freeze([[0.36, 0.32], [0.56, 0.3], [0.54, 0.2], [0.38, 0.22]]) },
          { kind: 'stroke', width: 0.03, points: Object.freeze([[0.5, 0.5], [0.26, 0.24]]) },
          { kind: 'stroke', width: 0.03, points: Object.freeze([[0.5, 0.5], [0.72, 0.24]]) },
        ]),
      }),
      'Южный Крест': Object.freeze({
        marks: Object.freeze([
          { kind: 'poly', alpha: 1.3, points: Object.freeze([[0.45, 0.06], [0.55, 0.06], [0.55, 0.94], [0.45, 0.94]]) },
          { kind: 'poly', alpha: 1.3, points: Object.freeze([[0.24, 0.4], [0.76, 0.58], [0.74, 0.68], [0.22, 0.5]]) },
        ]),
      }),
      'Лев': Object.freeze({
        // Голова льва у когтя Регула, грива дугой, хвост уходит вверх.
        marks: Object.freeze([
          { kind: 'disc', x: 0.16, y: 0.8, r: 0.13, alpha: 1.1 },
          { kind: 'poly', alpha: 0.8, points: Object.freeze([[0.02, 0.6], [0.3, 0.54], [0.32, 0.96], [0.04, 0.98]]) },
          { kind: 'poly', points: Object.freeze([[0.1, 0.7], [0.24, 0.68], [0.26, 0.9], [0.1, 0.92]]) },
          { kind: 'stroke', width: 0.03, points: Object.freeze([[0.3, 0.56], [0.5, 0.26]]) },
          { kind: 'stroke', width: 0.025, points: Object.freeze([[0.78, 0.28], [0.88, 0.1], [0.96, 0.18]]) },
        ]),
      }),
      'Скорпион': Object.freeze({
        // Изогнутое тело, клешни у головы и жало на конце хвоста.
        marks: Object.freeze([
          { kind: 'stroke', width: 0.07, points: Object.freeze([[0.1, 0.22], [0.3, 0.45], [0.5, 0.5], [0.72, 0.4], [0.86, 0.2]]) },
          { kind: 'poly', points: Object.freeze([[0.04, 0.16], [0.16, 0.2], [0.1, 0.3], [0.02, 0.24]]) },
          { kind: 'poly', points: Object.freeze([[0.06, 0.36], [0.18, 0.34], [0.12, 0.46], [0.02, 0.44]]) },
          { kind: 'stroke', width: 0.04, points: Object.freeze([[0.86, 0.2], [0.97, 0.16], [0.93, 0.3]]) },
        ]),
      }),
      'Близнецы': Object.freeze({
        // Две фигуры рядом: у каждой голова, торс и две ноги.
        marks: Object.freeze([
          { kind: 'disc', x: 0.12, y: 0.1, r: 0.06, alpha: 1.15 },
          { kind: 'poly', points: Object.freeze([[0.06, 0.18], [0.2, 0.16], [0.22, 0.58], [0.04, 0.6]]) },
          { kind: 'stroke', width: 0.03, points: Object.freeze([[0.09, 0.6], [0.08, 0.86]]) },
          { kind: 'stroke', width: 0.03, points: Object.freeze([[0.18, 0.58], [0.2, 0.86]]) },
          { kind: 'disc', x: 0.6, y: 0.08, r: 0.06, alpha: 1.15 },
          { kind: 'poly', points: Object.freeze([[0.54, 0.16], [0.68, 0.14], [0.7, 0.56], [0.52, 0.58]]) },
          { kind: 'stroke', width: 0.03, points: Object.freeze([[0.57, 0.58], [0.56, 0.86]]) },
          { kind: 'stroke', width: 0.03, points: Object.freeze([[0.66, 0.56], [0.68, 0.86]]) },
        ]),
      }),
      'Орел': Object.freeze({
        // Раскинутые крылья — широкий треугольник, тело и голова в центре.
        marks: Object.freeze([
          { kind: 'poly', points: Object.freeze([[0.03, 0.1], [0.5, 0.3], [0.97, 0.1], [0.74, 0.44], [0.5, 0.34], [0.26, 0.44]]) },
          { kind: 'poly', points: Object.freeze([[0.42, 0.26], [0.58, 0.26], [0.56, 0.8], [0.44, 0.8]]) },
          { kind: 'disc', x: 0.5, y: 0.22, r: 0.06, alpha: 1.15 },
        ]),
      }),
      'Дракон': Object.freeze({
        // Голова, длинное тело по зигзагу и хвост вниз.
        marks: Object.freeze([
          { kind: 'poly', points: Object.freeze([[0.03, 0.05], [0.2, 0.03], [0.24, 0.16], [0.08, 0.18]]) },
          { kind: 'stroke', width: 0.06, points: Object.freeze([[0.14, 0.14], [0.4, 0.12], [0.62, 0.24], [0.66, 0.46], [0.44, 0.64], [0.2, 0.6]]) },
          { kind: 'stroke', width: 0.04, points: Object.freeze([[0.2, 0.6], [0.1, 0.74], [0.06, 0.92]]) },
        ]),
      }),
      'Лебедь': Object.freeze({
        // Длинная шея вдоль канала Креста, крылья по бокам.
        marks: Object.freeze([
          { kind: 'stroke', width: 0.06, points: Object.freeze([[0.5, 0.06], [0.5, 0.9]]) },
          { kind: 'poly', points: Object.freeze([[0.5, 0.4], [0.2, 0.34], [0.24, 0.6], [0.5, 0.56]]) },
          { kind: 'poly', points: Object.freeze([[0.5, 0.4], [0.8, 0.48], [0.76, 0.7], [0.5, 0.6]]) },
          { kind: 'disc', x: 0.5, y: 0.05, r: 0.05, alpha: 1.2 },
          { kind: 'stroke', width: 0.025, points: Object.freeze([[0.54, 0.04], [0.64, 0.02]]) },
        ]),
      }),
      'Центавр': Object.freeze({
        // Человеческая часть справа, вытянутое тело лошади и четыре ноги.
        marks: Object.freeze([
          { kind: 'poly', points: Object.freeze([[0.62, 0.2], [0.78, 0.22], [0.8, 0.46], [0.64, 0.48]]) },
          { kind: 'disc', x: 0.7, y: 0.14, r: 0.055, alpha: 1.15 },
          { kind: 'poly', points: Object.freeze([[0.1, 0.28], [0.6, 0.3], [0.62, 0.52], [0.14, 0.5]]) },
          { kind: 'stroke', width: 0.03, points: Object.freeze([[0.2, 0.5], [0.18, 0.74]]) },
          { kind: 'stroke', width: 0.03, points: Object.freeze([[0.32, 0.52], [0.3, 0.76]]) },
          { kind: 'stroke', width: 0.03, points: Object.freeze([[0.46, 0.52], [0.48, 0.76]]) },
          { kind: 'stroke', width: 0.03, points: Object.freeze([[0.56, 0.5], [0.58, 0.74]]) },
        ]),
      }),
      'Пёс Большой': Object.freeze({
        // Собака вдоль диагонали: морда у Сириуса, спина, лапы, хвост.
        marks: Object.freeze([
          { kind: 'poly', points: Object.freeze([[0.26, 0.66], [0.62, 0.4], [0.72, 0.56], [0.36, 0.8]]) },
          { kind: 'disc', x: 0.18, y: 0.74, r: 0.08, alpha: 1.1 },
          { kind: 'poly', points: Object.freeze([[0.08, 0.66], [0.2, 0.7], [0.16, 0.86], [0.06, 0.82]]) },
          { kind: 'stroke', width: 0.03, points: Object.freeze([[0.36, 0.8], [0.34, 0.94]]) },
          { kind: 'stroke', width: 0.03, points: Object.freeze([[0.58, 0.66], [0.6, 0.8]]) },
          { kind: 'stroke', width: 0.03, points: Object.freeze([[0.66, 0.54], [0.86, 0.3], [0.94, 0.36]]) },
        ]),
      }),
      'Лира': Object.freeze({
        // Лира: рама из двух плавных стоек и звукосборной коробки.
        marks: Object.freeze([
          { kind: 'poly', points: Object.freeze([[0.22, 0.26], [0.78, 0.26], [0.7, 0.7], [0.3, 0.7]]) },
          { kind: 'stroke', width: 0.05, points: Object.freeze([[0.2, 0.64], [0.18, 0.26], [0.5, 0.1], [0.82, 0.26], [0.8, 0.64]]) },
          { kind: 'stroke', width: 0.015, alpha: 0.7, points: Object.freeze([[0.32, 0.66], [0.68, 0.66]]) },
        ]),
      }),
      'Персей': Object.freeze({
        // Фигура с поднятой рукой — Мираф держит над головой меч.
        marks: Object.freeze([
          { kind: 'disc', x: 0.42, y: 0.34, r: 0.06, alpha: 1.15 },
          { kind: 'poly', points: Object.freeze([[0.34, 0.42], [0.52, 0.4], [0.56, 0.66], [0.32, 0.68]]) },
          { kind: 'stroke', width: 0.035, points: Object.freeze([[0.34, 0.46], [0.18, 0.3], [0.12, 0.16]]) },
          { kind: 'stroke', width: 0.03, points: Object.freeze([[0.36, 0.68], [0.26, 0.88]]) },
          { kind: 'stroke', width: 0.03, points: Object.freeze([[0.52, 0.66], [0.62, 0.84]]) },
          { kind: 'stroke', width: 0.025, alpha: 1.3, points: Object.freeze([[0.16, 0.14], [0.08, 0.04]]) },
        ]),
      }),
    })

    // Фигуры собираются один раз в пикселях холста. Сдвиг у всех один:
    // координаты хранятся относительно сдвинутого начала фигуры.
    function createConstellationLayer(width, height) {
      // Фигура стоит на дальнем плане, за газом и звёздами, поэтому она мельче
      // и бледнее ближних светил: прежние 0.17 делали её похожей на фигуру,
      // наклеенную на стекло, а 0.22 вовсе тонули в фоновой сыпи.
      const size = Math.max(96, Math.min(width, height) * CONSTELLATION_FAR_SIZE)
      const figures = CONSTELLATIONS.map((figure) => ({
        name: figure.name,
        ox: figure.x * width,
        oy: figure.y * height,
        size: size * figure.scale,
        // Звёзды приводятся к экранным координатам на месте: dx/dy прибавляются
        // в момент отрисовки, и вся фигура едет как одно целое.
        stars: figure.stars.map(([sx, sy, mag]) => ({
          x: sx,
          y: sy,
          // Ярчесть превращается в радиус: mag 1 — самая большая точка.
          // Именованные звёзды крупнее фоновых, иначе фигура тонет в сыпи.
          radius: Math.max(1.5, 4.4 - mag * 0.72),
        })),
        links: figure.links,
      }))
      // Дрейф медленный: небосклон ползёт, а не едет. 0.6 px/с — фигура за
      // минуту смещается на треть экрана и не отвлекает от работы.
      return { drift: 0.6, figures }
    }

    // Силуэт рисуется первым, под звёздами и линиями. Он настолько бледный,
    // что виден только тем, кто уже знает, что это за фигура.
    function drawSilhouette(ctx, figure, ox, oy, size, style) {
      const shape = CONSTELLATION_SILHOUETTES[figure.name]
      if (shape === undefined) return
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      for (const mark of shape.marks) {
        const weight = mark.alpha === undefined ? 1 : mark.alpha
        if (mark.kind === 'poly') {
          ctx.beginPath()
          for (let index = 0; index < mark.points.length; index += 1) {
            const [px, py] = mark.points[index]
            if (index === 0) ctx.moveTo(ox + px * size, oy + py * size)
            else ctx.lineTo(ox + px * size, oy + py * size)
          }
          ctx.closePath()
          ctx.fillStyle = `rgba(126, 168, 235, ${style.shape * weight})`
          ctx.fill()
        } else if (mark.kind === 'disc') {
          ctx.beginPath()
          ctx.arc(ox + mark.x * size, oy + mark.y * size, Math.max(0.5, mark.r * size), 0, TAU)
          ctx.fillStyle = `rgba(126, 168, 235, ${style.shape * weight})`
          ctx.fill()
        } else {
          ctx.beginPath()
          for (let index = 0; index < mark.points.length; index += 1) {
            const [px, py] = mark.points[index]
            if (index === 0) ctx.moveTo(ox + px * size, oy + py * size)
            else ctx.lineTo(ox + px * size, oy + py * size)
          }
          ctx.strokeStyle = `rgba(150, 190, 250, ${style.shapeLine * weight})`
          ctx.lineWidth = Math.max(0.6, mark.width * size)
          ctx.stroke()
        }
      }
      ctx.restore()
    }

    // Фигуры рисуются одним сдвигом на небо. Линии заметные: они и есть
    // опознавательный признак — без них фигура не читается как созвездие.
    function drawConstellations(ctx, width, time) {
      if (space.options.constellations === false) return
      const layer = space.constellations
      if (layer === undefined) return
      // Сколько фигур держим на небе — настройка пользователя. 0 — пустое небо,
      // а хвост каталога обрезается, если хост прислал больше, чем есть фигур.
      const wanted = Number(space.options.constellationCount)
      const limit = Math.min(
        layer.figures.length,
        Math.max(
          0,
          Number.isFinite(wanted) ? Math.round(wanted) : DEFAULT_CONSTELLATION_COUNT,
        ),
      )
      if (limit === 0) return
      const dx = (((0 - time * layer.drift) % width) + width) % width
      const style = constellationStyle()
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      // Дальний план: фигура приглушена целиком, а не по частям. В режиме «под
      // текстом» приглушение прежнее, а в обычном режиме его съедает ещё и слой
      // на 40 % — поэтому там линии и точки идут со своими числами, а общий
      // множитель снят.
      ctx.globalAlpha = space.options.underlay === true ? CONSTELLATION_FAR_ALPHA : 1
      for (const figure of layer.figures.slice(0, limit)) {
        // Подсказка идёт первой: силуэт лежит под звёздами и линиями.
        drawSilhouette(ctx, figure, figure.ox + dx, figure.oy, figure.size, style)
        for (const [from, to] of figure.links) {
          const a = figure.stars[from]
          const b = figure.stars[to]
          if (a === undefined || b === undefined) continue
          const x1 = figure.ox + dx + a.x * figure.size
          const y1 = figure.oy + a.y * figure.size
          const x2 = figure.ox + dx + b.x * figure.size
          const y2 = figure.oy + b.y * figure.size
          // Два прохода: широкое бледное свечение и тонкая яркая нить поверх.
          // Одной нити на тёмном небе почти не видно.
          ctx.strokeStyle = `rgba(140, 178, 240, ${style.glow})`
          ctx.lineWidth = style.glowWidth
          ctx.beginPath()
          ctx.moveTo(x1, y1)
          ctx.lineTo(x2, y2)
          ctx.stroke()
          ctx.strokeStyle = `rgba(186, 214, 255, ${style.thread})`
          ctx.lineWidth = style.threadWidth
          ctx.beginPath()
          ctx.moveTo(x1, y1)
          ctx.lineTo(x2, y2)
          ctx.stroke()
        }
        for (const star of figure.stars) {
          const x = figure.ox + dx + star.x * figure.size
          const y = figure.oy + star.y * figure.size
          // Дальний план: точка мельче той же звезды вблизи. Порог лучей
          // остаётся по собственной яркости звезды, а не по размеру точки.
          const radius = star.radius * CONSTELLATION_FAR_STARS
          const halo = ctx.createRadialGradient(x, y, 0, x, y, radius * 3.4)
          halo.addColorStop(0, `rgba(226, 240, 255, ${style.halo})`)
          halo.addColorStop(0.35, `rgba(180, 212, 255, ${style.haloMid})`)
          halo.addColorStop(1, 'rgba(140, 180, 255, 0)')
          ctx.fillStyle = halo
          ctx.beginPath()
          ctx.arc(x, y, radius * 3.4, 0, TAU)
          ctx.fill()
          // Крестообразный луч у самых ярких — те же лучи, что у диффракции.
          if (star.radius > 3) {
            const len = radius * 3.6
            ctx.strokeStyle = `rgba(220, 236, 255, ${style.ray})`
            ctx.lineWidth = 0.9
            ctx.beginPath()
            ctx.moveTo(x - len, y)
            ctx.lineTo(x + len, y)
            ctx.moveTo(x, y - len)
            ctx.lineTo(x, y + len)
            ctx.stroke()
          }
          ctx.fillStyle = `rgba(255, 255, 255, ${style.core})`
          ctx.beginPath()
          ctx.arc(x, y, radius, 0, TAU)
          ctx.fill()
        }
      }
      ctx.restore()
    }

    function createField() {
      return { x: -9999, y: -9999, targetX: -9999, targetY: -9999, energy: 0, radius: 190, rings: [], cooldown: 0, seeded: false }
    }

    // ── космос: поле курсора ───────────────────────────────────────────────
    // Возмущение держится рядом с курсором: радиус небольшой, закручивание
    // слабое, свечение тихое — поле заметно, но не перетягивает внимание.
    function steerField(field, x, y, dt) {
      const dx = x - field.targetX
      const dy = y - field.targetY
      const speed = Math.hypot(dx, dy) / Math.max(dt, 0.001)
      if (Number.isFinite(speed)) field.energy = clamp(field.energy + speed * 0.00008, 0, 1)
      field.targetX = x
      field.targetY = y
      if (!field.seeded) {
        field.x = x
        field.y = y
        field.seeded = true
      }
    }

    function updateField(field, dt) {
      field.x = lerp(field.x, field.targetX, 1 - Math.pow(0.0015, dt))
      field.y = lerp(field.y, field.targetY, 1 - Math.pow(0.0015, dt))
      // Поле гаснет быстрее прежнего и держится теснее: возмущение от мыши —
      // тонкий намёк, а не светящийся шар под курсором.
      field.energy *= Math.pow(0.02, dt)
      if (field.energy < 0.002) field.energy = 0
      field.radius = 70 + field.energy * 58
      field.cooldown -= dt
      if (field.energy > 0.72 && field.cooldown <= 0) {
        field.rings.push({ age: 0, life: 0.9 + field.energy * 0.5 })
        field.cooldown = 0.5 - field.energy * 0.18
      }
      field.rings = field.rings.filter((ring) => {
        ring.age += dt
        return ring.age < ring.life
      })
    }

    function warpField(field, x, y, depth) {
      if (field.energy <= 0) return null
      const dx = x - field.x
      const dy = y - field.y
      const distance = Math.hypot(dx, dy)
      if (distance > field.radius) return null
      const sigma = field.radius * 0.42
      const falloff = Math.exp(-(distance * distance) / (2 * sigma * sigma)) * field.energy * (0.35 + depth * 0.65)
      const angle = falloff * 0.42
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      const rx = dx * cos - dy * sin
      const ry = dx * sin + dy * cos
      const push = falloff * 11 * (1 - distance / field.radius)
      return { x: x + rx * 0.09 + push * 0.35, y: y + ry * 0.09 + push * 0.15, glow: falloff }
    }

    // ── космос: отрисовка ──────────────────────────────────────────────────
    // Прямой путь: небо и все туманности одним махом, без кэша. Обычный кадр
    // сюда не ходит — он берёт готовые полосы. Остался на случай, когда кэш
    // ещё не собран (нулевой размер слоя, сломанный getContext).
    function drawBackground(ctx, width, height, time) {
      paintSky(ctx, width, height, 0)
      if (space.options.stars === false) return
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (const nebula of space.nebulae) {
        const cx = (((nebula.x + time * nebula.drift) % 1.2) - 0.1) * width
        const cy = nebula.y * height
        const radius = nebula.radius * Math.max(width, height)
        const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius)
        glow.addColorStop(0, `hsla(${nebula.hue}, 70%, 62%, ${nebula.alpha})`)
        glow.addColorStop(0.55, `hsla(${nebula.hue}, 70%, 50%, ${nebula.alpha * 0.35})`)
        glow.addColorStop(1, 'hsla(0, 0%, 0%, 0)')
        ctx.fillStyle = glow
        ctx.fillRect(0, 0, width, height)
      }
      ctx.restore()
    }

    // ── космос: кэшированные полосы параллакса ─────────────────────────────
    // Небо и туманности прежде перерисовывались каждый кадр: одна заливка
    // неба плюс четыре-шесть радиальных градиентов на весь экран. Теперь они
    // живут в трёх канвасах-полосах и пересобираются только при смене размера
    // или dpr, а в кадре остаётся три блита.
    //
    // Движение сохранено. Полоса сдвигается вправо на доли экрана в секунду
    // (дальняя медленнее ближней), а картина в ней повторяется с шагом
    // BAND_PERIOD — ровно с тем, с каким ходят сами туманности. Поэтому
    // сдвиг в пределах периода показывает ту же картину: ни края, ни стыка.
    const BAND_PERIOD = 1.2
    const BAND_DRIFT = Object.freeze({ far: 1.6, mid: 3, near: 5.4 })
    const BAND_DUST = 110

    function bandSignature(width, height, dpr) {
      return `${Math.round(width)}x${Math.round(height)}@${dpr}`
    }

    function createBand() {
      const canvas = document.createElement('canvas')
      return { canvas, ctx: canvas.getContext('2d'), signature: null }
    }

    // Сдвиг полосы по кругу шириной периода: содержимое полосы повторяется с
    // этим шагом, поэтому возврат на ноль не виден глазу.
    function bandShift(time, speed, period) {
      if (!(period > 0)) return 0
      const raw = time * speed
      return ((raw % period) + period) % period
    }

    // Пыль и далёкое зерно ставятся по индексу, а не случайно: иначе пересборка
    // полосы на ресайзе переставляла бы картину.
    function hash01(seed) {
      const value = Math.sin(seed * 12.9898) * 43758.5453
      return value - Math.floor(value)
    }

    function paintSky(ctx, width, height, period) {
      const sky = ctx.createLinearGradient(0, 0, 0, height)
      sky.addColorStop(0, '#04060f')
      sky.addColorStop(0.55, '#070a1a')
      sky.addColorStop(1, '#0a0c1e')
      ctx.fillStyle = sky
      // Заливка на окно [−period, width + period]: столько нужно, чтобы полоса
      // осталась непрозрачной при любом сдвиге. Градиент вертикальный, по
      // горизонтали цвет тот же, поэтому лишнее не видно.
      ctx.fillRect(-period, 0, width + period * 2, height)
    }

    // Срез туманностей [from, to) в полосу: те же радиальные градиенты, тот же
    // lighter и тот же дрейф, что и в прямом пути. Копии кладутся ровно на
    // период — с ними сдвиг полосы не меняет картину, а значит не бывает ни
    // обрыва на краю холста, ни щелчка на переходе через ноль.
    function paintNebulae(ctx, width, height, period, from, to) {
      if (space.options.stars === false || to <= from) return
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      const reach = Math.max(width, height)
      for (let index = from; index < to; index += 1) {
        const nebula = space.nebulae[index]
        if (nebula === undefined) continue
        const base = (((nebula.x + space.time * nebula.drift) % 1.2) - 0.1) * width
        const cy = nebula.y * height
        const radius = nebula.radius * reach
        const first = Math.ceil((-radius - base) / period)
        const last = Math.floor((width + period + radius - base) / period)
        for (let step = first; step <= last; step += 1) {
          const cx = base + step * period
          const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius)
          glow.addColorStop(0, `hsla(${nebula.hue}, 70%, 62%, ${nebula.alpha})`)
          glow.addColorStop(0.55, `hsla(${nebula.hue}, 70%, 50%, ${nebula.alpha * 0.35})`)
          glow.addColorStop(1, 'hsla(0, 0%, 0%, 0)')
          ctx.fillStyle = glow
          // Вне круга градиент прозрачен, поэтому заливаем только его
          // прямоугольник — картинка та же, а работы заметно меньше.
          ctx.fillRect(-period, cy - radius, width + period * 2, radius * 2)
        }
      }
      ctx.restore()
    }

    // Ближняя пыль у самой камеры. Намеренно слабая: полоса должна добавить
    // глубины, а не поменять картину. Раскладывается сразу по всему окну
    // отрисовки, копии ей не нужны — у пыли нет жёсткого края.
    function paintNearDust(ctx, width, height, period) {
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      ctx.fillStyle = 'rgb(214, 226, 255)'
      for (let index = 0; index < BAND_DUST; index += 1) {
        const x = -period + hash01(index * 7 + 1) * (width + period * 2)
        const y = hash01(index * 13 + 5) * height
        const radius = 0.5 + hash01(index * 29 + 11) * 1.7
        ctx.globalAlpha = 0.025 + hash01(index * 31 + 3) * 0.045
        ctx.beginPath()
        ctx.arc(x, y, radius, 0, TAU)
        ctx.fill()
      }
      ctx.restore()
    }

    // Далёкие облака: большие цветные кляксы на самом дальнем плане, между небом
    // и туманностями. Прежние туманности — мягкие пятна вроде дымки; эти
    // читаются как скопления звёзд: у них есть плотное ядро, размытая оболочка
    // и неровный край, поэтому силуэт не похож на ровный круг.
    //
    // Настоящая «переливка» — не анимация цвета, а движение самого пятна:
    // каждое облако живёт по своей орбите малого радиуса, поэтому оно и
    // дрейфует вместе с полосой, и медленно покачивается внутри картины.
    // Скорость и амплитуда разведены по облакам, иначе они пульсировали бы
    // синхронно и карта выглядела бы механической.
    const CLOUD_COUNT = 7
    const CLOUD_HUES = [204, 268, 186, 322, 42, 240, 154]
    // Радиус в долях большей стороны экрана. Облака намеренно крупнее
    // туманностей (0.22–0.5): они должны читаться как массы, а не как дымка.
    const CLOUD_MIN = 0.34
    const CLOUD_MAX = 0.78

    function createClouds() {
      return Array.from({ length: CLOUD_COUNT }, (_, index) => ({
        x: Math.random(),
        y: rand(0.05, 0.95),
        radius: rand(CLOUD_MIN, CLOUD_MAX),
        hue: CLOUD_HUES[index % CLOUD_HUES.length],
        alpha: rand(0.07, 0.16),
        drift: rand(0.0008, 0.0022),
        // Дыхание: чем медленнее, тем глубже провал — как у настоящей
        // туманности, которую то видно, то нет.
        breatheRate: rand(0.05, 0.13),
        breathePhase: Math.random() * TAU,
        breatheDepth: rand(0.25, 0.6),
        // Пятна в оболочке: из них и берётся неровный край.
        lobes: Array.from({ length: 4 + Math.floor(Math.random() * 4) }, (unused, lobe) => ({
          angle: (lobe / 5) * TAU + rand(-0.5, 0.5),
          reach: rand(0.35, 0.85),
          size: rand(0.2, 0.55),
        })),
        grain: Array.from({ length: 14 }, (unused, k) => ({
          x: rand(-0.8, 0.8),
          y: rand(-0.6, 0.6),
          size: rand(0.03, 0.09),
        })),
      }))
    }

    // Небольшое ореол вокруг ядра: именно оно делает пятно выпуклым и
    // «облачным», а не круглым пятном градиента.
    function paintCloudGlow(ctx, cx, cy, radius, cloud, alpha) {
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius)
      core.addColorStop(0, `hsla(${cloud.hue}, 78%, 68%, ${alpha})`)
      core.addColorStop(0.4, `hsla(${cloud.hue}, 74%, 56%, ${alpha * 0.6})`)
      core.addColorStop(0.78, `hsla(${cloud.hue + 12}, 70%, 48%, ${alpha * 0.22})`)
      core.addColorStop(1, 'hsla(0, 0%, 0%, 0)')
      ctx.fillStyle = core
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2)

      for (const lobe of cloud.lobes) {
        const lx = cx + Math.cos(lobe.angle) * radius * lobe.reach
        const ly = cy + Math.sin(lobe.angle) * radius * lobe.reach * 0.62
        const lr = radius * lobe.size
        const puff = ctx.createRadialGradient(lx, ly, 0, lx, ly, lr)
        puff.addColorStop(0, `hsla(${cloud.hue + 8}, 76%, 64%, ${alpha * 0.5})`)
        puff.addColorStop(1, 'hsla(0, 0%, 0%, 0)')
        ctx.fillStyle = puff
        ctx.fillRect(lx - lr, ly - lr, lr * 2, lr * 2)
      }
    }

    // Зёрна внутри облака: скопление звёзд, а не однородная краска. Точки
    // ставятся по индексу через hash01, поэтому пересборка полосы на ресайзе
    // не переставляет картину.
    function paintCloudGrain(ctx, cx, cy, radius, cloud, alpha, time) {
      ctx.fillStyle = `hsla(${cloud.hue + 20}, 90%, 88%, ${alpha * 1.6})`
      for (let index = 0; index < cloud.grain.length; index += 1) {
        const grain = cloud.grain[index]
        const wobble = Math.sin(time * cloud.breatheRate * 3 + index) * 0.12
        const gx = cx + (grain.x + wobble) * radius
        const gy = cy + (grain.y + wobble * 0.6) * radius * 0.7
        const size = Math.max(0.6, grain.size * radius * 0.05)
        ctx.globalAlpha = 0.4 + hash01(index * 31 + cloud.hue) * 0.5
        ctx.beginPath()
        ctx.arc(gx, gy, size, 0, TAU)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }

    // Далёкие облака рисуются в кадре, а не в кэше полос. Полосы пересобираются
    // только при смене размера и dpr — ради скорости: семь полноэкранных
    // градиентов за кадр это уже не градиенты, а расход. Но облака должны
    // дышать, а в кэше время стоит: картинка застыла бы навсегда. Поэтому у
    // них свой слой в кадре и собственный медленный дрейф — тот же приём, что
    // у созвездий, которые тоже минуют кэш.
    function paintClouds(ctx, width, height, time) {
      if (space.options.stars === false) return
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      const reach = Math.max(width, height)
      for (const cloud of space.clouds) {
        const base = (((cloud.x + time * cloud.drift) % 1.2) - 0.1) * width
        // Покачивание и дыхание — по времени, поэтому картинка живая, но
        // медленная: полный цикл дыхания 50–125 с.
        const sway = Math.sin(time * cloud.breatheRate + cloud.breathePhase)
        const breathe = 1 - cloud.breatheDepth * 0.5 * (1 - Math.cos(time * cloud.breatheRate + cloud.breathePhase))
        const radius = cloud.radius * reach * breathe
        const cy = (cloud.y + sway * 0.03) * height
        // Облако шире экрана: копии кладутся слева и справа, иначе на краю
        // неба был бы обрыв вместо уходящей за горизонт массы.
        const first = Math.ceil((-radius - base) / width)
        const last = Math.floor((width + radius - base) / width)
        for (let step = first; step <= last; step += 1) {
          const cx = base + step * width
          paintCloudGlow(ctx, cx, cy, radius, cloud, cloud.alpha)
          paintCloudGrain(ctx, cx, cy, radius, cloud, cloud.alpha, time)
        }
      }
      ctx.restore()
    }

    function renderBands() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const width = space.width
      const height = space.height
      const signature = bandSignature(width, height, dpr)
      // Пока размер, dpr и режим звёзд те же — перерисовки нет вовсе.
      if (space.bandsSignature === signature && space.bandsStars === space.options.stars) return
      // Без 2d-контекста кэша нет: подпись не ставим, кадр уйдёт в прямой путь.
      if (space.bands.far.ctx === null || space.bands.mid.ctx === null || space.bands.near.ctx === null) {
        space.bandsSignature = null
        return
      }
      space.bandsSignature = signature
      space.bandsStars = space.options.stars
      const period = Math.max(1, BAND_PERIOD * width)
      for (const key of ['far', 'mid', 'near']) {
        const band = space.bands[key]
        band.canvas.width = Math.max(1, Math.round(width * dpr))
        band.canvas.height = Math.max(1, Math.round(height * dpr))
        band.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        band.signature = signature
      }
      const count = space.nebulae.length
      const far = Math.ceil(count / 3)
      const mid = Math.ceil((count - far) / 2)
      // Дальняя полоса несёт небо — она непрозрачна и кладётся первой,
      // средняя и ближняя добавляют своё поверх через lighter. Облака сюда не
      // кладутся: полоса кэшируется, а облака должны дышать.
      paintSky(space.bands.far.ctx, width, height, period)
      paintNebulae(space.bands.far.ctx, width, height, period, 0, far)
      paintNebulae(space.bands.mid.ctx, width, height, period, far, far + mid)
      paintNebulae(space.bands.near.ctx, width, height, period, far + mid, count)
      paintNearDust(space.bands.near.ctx, width, height, period)
    }

    // Порог яркой звезды: всё крупнее считается пробивающим газ и рисуется
    // поверх туманностей, остальное тонет в её дымке.
    const BRIGHT_RADIUS = 1.2

    function isBrightStar(star) {
      return star.radius >= BRIGHT_RADIUS
    }

    // Крестообразные лучи яркой звезды: короткие, тонкие и только у самых
    // крупных. Именно они читаются как дифракция на подсвеченном газе.
    function drawStarFlare(ctx, x, y, radius, alpha) {
      const len = radius * 5.5
      const width = Math.max(0.6, radius * 0.35)
      ctx.globalCompositeOperation = 'lighter'
      ctx.strokeStyle = `rgba(226, 240, 255, ${clamp(alpha * 0.5, 0, 1)})`
      ctx.lineWidth = width
      ctx.beginPath()
      ctx.moveTo(x - len, y)
      ctx.lineTo(x + len, y)
      ctx.moveTo(x, y - len)
      ctx.lineTo(x, y + len)
      ctx.stroke()
    }

    // Фильтр mode разводит звёзды по слоям кадра: 'dim' уходят за газ и
    // туманность их приглушает, 'bright' идут поверх и дают лучи.
    function drawStars(ctx, width, time, mode) {
      if (space.options.stars === false) return
      const bright = mode === 'bright'
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (const layer of space.stars) {
        for (const star of layer.stars) {
          const isBright = isBrightStar(star)
          if (isBright !== bright) continue
          const drifted = (((star.x - time * layer.drift * star.flow) % width) + width) % width
          const twinkle = 0.72 + 0.28 * Math.sin(time * star.twinkle + star.phase)
          const warped = space.options.perturbation ? warpField(space.field, drifted, star.y, layer.depth) : null
          const x = warped === null ? drifted : warped.x
          const y = warped === null ? star.y : warped.y
          const alpha = star.alpha * twinkle * (warped === null ? 1 : 1 + warped.glow * 0.16)
          const radius = star.radius * (warped === null ? 1 : 1 + warped.glow * 0.06)
          // Плеяды горят холоднее: синеватый отлив отличает скопление от
          // рассеянных звёзд вокруг.
          ctx.fillStyle = star.cool === true
            ? `rgba(196, 222, 255, ${clamp(alpha, 0, 1)})`
            : `rgba(226, 236, 255, ${clamp(alpha, 0, 1)})`
          ctx.beginPath()
          ctx.arc(x, y, radius, 0, TAU)
          ctx.fill()
          if (bright && radius > 1.5) drawStarFlare(ctx, x, y, radius, alpha)
        }
      }
      ctx.restore()
    }

    // Кольцо рисуется двумя половинами: дальняя — до диска, ближняя — после.
    // Между половинами остаётся тонкий зазор — кольцо читается как объёмное.
    function drawRing(ctx, planet, x, y, radius, half) {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(planet.tilt)
      ctx.scale(1, 0.16)
      const from = half === 'back' ? Math.PI : 0
      const to = half === 'back' ? TAU : Math.PI
      for (const ring of [
        { r: radius * 1.42, w: radius * 0.11, a: 0.9 },
        { r: radius * 1.62, w: radius * 0.07, a: 0.6 },
      ]) {
        const glow = ctx.createLinearGradient(-ring.r, 0, ring.r, 0)
        glow.addColorStop(0, `hsla(${planet.hue}, 45%, 80%, ${planet.alpha * ring.a * 0.25})`)
        glow.addColorStop(0.5, `hsla(${planet.hue + 10}, 55%, 88%, ${planet.alpha * ring.a})`)
        glow.addColorStop(1, `hsla(${planet.hue}, 45%, 80%, ${planet.alpha * ring.a * 0.25})`)
        ctx.strokeStyle = glow
        ctx.lineWidth = ring.w
        ctx.beginPath()
        ctx.arc(0, 0, ring.r, from, to)
        ctx.stroke()
      }
      ctx.restore()
    }

    // Спутники. Половина орбиты — за планетой, половина — перед ней, поэтому
    // они рисуются в двух местах кадра: near решает, какая половина сейчас
    // на экране. Орбита сплюснута по вертикали — так она читается как
    // наклонённая, а не как круг, нарисованный сбоку.
    function drawOrbiters(ctx, planet, x, y, near) {
      if (planet.orbiters === undefined) return
      const tilt = planet.orbitTilt ?? 0
      const cos = Math.cos(tilt)
      const sin = Math.sin(tilt)
      for (const orbiter of planet.orbiters) {
        const angle = orbiter.phase + space.time * orbiter.speed
        const along = Math.cos(angle) * orbiter.r
        const across = Math.sin(angle) * orbiter.r * 0.34
        if ((across >= 0) !== near) continue
        const ox = x + along * cos - across * sin
        const oy = y + along * sin + across * cos
        const halo = ctx.createRadialGradient(ox, oy, 0, ox, oy, orbiter.size * 3.2)
        halo.addColorStop(0, `hsla(${orbiter.hue}, 85%, 88%, ${orbiter.alpha * 0.5})`)
        halo.addColorStop(0.4, `hsla(${orbiter.hue}, 80%, 72%, ${orbiter.alpha * 0.22})`)
        halo.addColorStop(1, `hsla(${orbiter.hue}, 80%, 66%, 0)`)
        ctx.fillStyle = halo
        ctx.beginPath()
        ctx.arc(ox, oy, orbiter.size * 3.2, 0, TAU)
        ctx.fill()
        ctx.fillStyle = `hsla(${orbiter.hue}, 70%, 92%, ${orbiter.alpha})`
        ctx.beginPath()
        ctx.arc(ox, oy, orbiter.size, 0, TAU)
        ctx.fill()
      }
    }

    // Дорожки орбит — очень тусклые: по ним и видно, что спутник летит, а не
    // просто висит. Без них вращение не читается.
    function drawOrbitTracks(ctx, planet, x, y) {
      if (planet.orbiters === undefined) return
      const tilt = planet.orbitTilt ?? 0
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (const orbiter of planet.orbiters) {
        ctx.beginPath()
        ctx.ellipse(
          x,
          y,
          orbiter.r,
          orbiter.r * 0.34,
          tilt,
          0,
          TAU,
        )
        ctx.strokeStyle = `hsla(${orbiter.hue}, 60%, 70%, 0.07)`
        ctx.lineWidth = 0.7
        ctx.stroke()
      }
      ctx.restore()
    }

    function drawPlanets(ctx, width, height, step) {
      if (space.options.planets === false) return
      ctx.save()
      for (const planet of space.planets) {
        // Движение и разделение живут в updatePlanets: здесь только картинка.
        planet.spinAngle += planet.spin * step
        const x = planet.x
        const y = planet.y
        const radius = planet.radius
        const lx = Math.cos(planet.lightAngle)
        const ly = Math.sin(planet.lightAngle)

        // Дальние спутники идут за диском: иначе они проплывали бы поверх.
        drawOrbiters(ctx, planet, x, y, false)
        drawOrbitTracks(ctx, planet, x, y)
        if (planet.ring) drawRing(ctx, planet, x, y, radius, 'back')

        // Тонкий ободок атмосферы со стороны света.
        const halo = ctx.createRadialGradient(x, y, radius * 0.9, x, y, radius * 1.3)
        halo.addColorStop(0, `hsla(${planet.hue}, 80%, 72%, ${planet.alpha * 0.42})`)
        halo.addColorStop(1, 'hsla(0, 0%, 0%, 0)')
        ctx.fillStyle = halo
        ctx.beginPath()
        ctx.arc(x, y, radius * 1.3, 0, TAU)
        ctx.fill()

        ctx.save()
        ctx.beginPath()
        ctx.arc(x, y, radius, 0, TAU)
        ctx.clip()

        // Светотень. Слой рисуется с mix-blend-mode: screen, поэтому «тьма» —
        // это незакрашенная область: гасим градиентом в прозрачный, а не чёрный.
        const body = ctx.createLinearGradient(
          x + lx * radius * 1.15,
          y + ly * radius * 1.15,
          x - lx * radius * 1.2,
          y - ly * radius * 1.2,
        )
        body.addColorStop(0, `hsla(${planet.hue}, 90%, 82%, ${clamp(planet.alpha * 2.1, 0, 1)})`)
        body.addColorStop(0.34, `hsla(${planet.hue}, 74%, 64%, ${planet.alpha * 1.1})`)
        body.addColorStop(0.6, `hsla(${planet.hue}, 62%, 50%, ${planet.alpha * 0.3})`)
        body.addColorStop(0.78, `hsla(${planet.hue}, 60%, 44%, ${planet.alpha * 0.05})`)
        body.addColorStop(1, 'hsla(0, 0%, 0%, 0)')
        ctx.fillStyle = body
        ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)

        // Рельеф: у газовых гигантов — полосы, у каменных и ледяных — пятна.
        // Полосы параллельны экватору и не поворачиваются вместе с диском: их
        // вращение читается по бегущим бликам вдоль экватора. Пятна лежат на
        // поверхности, поэтому вращаются вместе с осью.
        if (planet.kind === 'gas') {
          for (const band of planet.bands) {
            ctx.fillStyle = `hsla(${band.hue}, 80%, 72%, ${planet.alpha * band.alpha})`
            ctx.beginPath()
            ctx.ellipse(
              x,
              y + band.offset * radius,
              radius * 1.02,
              radius * band.height * band.weight,
              0,
              0,
              TAU,
            )
            ctx.fill()
            // Блик, обегающий полосу: смещение по синусу даёт равномерный
            // обход диска, а у краёв блик гаснет — как на настоящем шаре.
            const travel = Math.sin(planet.spinAngle + band.offset * 4)
            const streakX = x + travel * radius * 0.62
            const edge = Math.abs(travel)
            const fade = (1 - edge * edge) * 0.5
            ctx.fillStyle = `hsla(${band.hue + 18}, 90%, 88%, ${planet.alpha * band.alpha * fade})`
            ctx.beginPath()
            ctx.ellipse(
              streakX,
              y + band.offset * radius,
              radius * 0.34 * (0.4 + 0.6 * (1 - edge)),
              radius * band.height * 0.7,
              0,
              0,
              TAU,
            )
            ctx.fill()
          }
        } else {
          ctx.save()
          ctx.translate(x, y)
          ctx.rotate(planet.spinAngle)
          // Сначала тёмные моря: они лежат под поверхностью и дают масштаб,
          // поэтому рисуются до пятен, иначе пятна тонут в их пятне.
          for (const sea of planet.seas) {
            ctx.fillStyle = `hsla(${sea.hue}, 45%, 30%, ${planet.alpha * sea.alpha})`
            ctx.beginPath()
            ctx.ellipse(
              sea.x * radius,
              sea.y * radius,
              radius * sea.r,
              radius * sea.r * sea.squash,
              0,
              0,
              TAU,
            )
            ctx.fill()
          }
          for (const spot of planet.spots) {
            ctx.fillStyle = `hsla(${spot.hue}, 70%, 82%, ${planet.alpha * spot.alpha})`
            ctx.beginPath()
            ctx.ellipse(
              spot.x * radius,
              spot.y * radius,
              radius * spot.r,
              radius * spot.r * spot.squash,
              0,
              0,
              TAU,
            )
            ctx.fill()
          }
          // Огни городов видны только там, где ночь. Направление на свет в
          // повёрнутой системе координат — это угол освещения минус угол
          // собственного вращения, иначе маска ехала бы вместе с планетой.
          const lightLocal = planet.lightAngle - planet.spinAngle
          const lightX = Math.cos(lightLocal)
          const lightY = Math.sin(lightLocal)
          ctx.save()
          ctx.globalCompositeOperation = 'lighter'
          for (const city of planet.cities) {
            // Проекция на направление света: минус — глубокая ночь.
            const toward = city.x * lightX + city.y * lightY
            const night = clamp(-toward * 2.4, 0, 1)
            if (night <= 0.03) continue
            // У самого края диска город сжимается и бледнеет: сферическое
            // искажение, без него точки вылезали бы за силуэт планеты.
            const edge = Math.sqrt(Math.max(0, 1 - city.x * city.x - city.y * city.y))
            // Итоговая альфа усилена: на тёмной стороне иначе огни тонули в
            // градиенте тени, и диск выглядел пустым.
            const alpha = clamp(
              planet.alpha * city.alpha * night * Math.min(1, edge * 3) * 2.6,
              0,
              1,
            )
            if (alpha <= 0.01) continue
            ctx.fillStyle = `hsla(${city.hue}, 92%, 72%, ${alpha})`
            ctx.beginPath()
            ctx.ellipse(
              city.x * radius,
              city.y * radius,
              radius * city.r * (0.35 + 0.65 * edge),
              radius * city.r * 0.75 * (0.35 + 0.65 * edge),
              0,
              0,
              TAU,
            )
            ctx.fill()
          }
          ctx.restore()
          ctx.restore()
        }
        ctx.restore()

        // Лимб: тонкая светящаяся дуга там, где диск ловит свет.
        // Силуэт: тонкая окружность по всему диску задаёт резкий контур,
        // дуга по освещённому краю — блик лимба.
        ctx.strokeStyle = `hsla(${planet.hue}, 70%, 70%, ${planet.alpha * 0.3})`
        ctx.lineWidth = Math.max(0.5, radius * 0.01)
        ctx.beginPath()
        ctx.arc(x, y, radius, 0, TAU)
        ctx.stroke()

        const lit = Math.atan2(ly, lx)
        ctx.strokeStyle = `hsla(${planet.hue}, 96%, 90%, ${planet.alpha * 1.5})`
        ctx.lineWidth = Math.max(0.6, radius * 0.022)
        ctx.beginPath()
        ctx.arc(x, y, radius * 0.985, lit - 1.05, lit + 1.05)
        ctx.stroke()
        ctx.strokeStyle = `hsla(${planet.hue + 12}, 100%, 94%, ${planet.alpha * 0.8})`
        ctx.lineWidth = Math.max(0.5, radius * 0.009)
        ctx.beginPath()
        ctx.arc(x, y, radius * 0.985, lit - 0.35, lit + 0.35)
        ctx.stroke()

        if (planet.ring) drawRing(ctx, planet, x, y, radius, 'front')
        // Ближние спутники идут после диска — эта половина орбиты впереди.
        drawOrbiters(ctx, planet, x, y, true)
      }
      ctx.restore()
    }

    // Корабли живут по-настоящему: их положение интегрируется по кадрам,
    // поэтому у них есть и шлейф, и запас энергии на поворот.
    //
    // Курс задаётся маршрутной точкой, а не накоплением случайных доворотов.
    // Прежний код копил замысел (`targetHeading += rand(-0.8, 0.8)`), и при
    // скорости 2–16 px/с корабль доворачивал раньше, чем успевал уйти из поля
    // зрения: длина дуги оказывалась короче пройденного пути, и траектория
    // визуально замыкалась в круг. Теперь корабль выбирает точку назначения
    // на расстоянии в пол-экрана и летит к ней — путь получается ломаной с
    // настоящими переходами, и глаз читает движение, а не вращение.
    function createShips() {
      const count = 3 + Math.floor(Math.random() * 2)
      return Array.from({ length: count }, () => {
        const depth = rand(0.25, 1)
        const heading = Math.random() * TAU
        // Скорость поднята: при прежних 2–16 px/с корабль за 30 секунд — то
        // время, за которое глаз его замечает, — проходил 8 % ширины экрана и
        // выглядел застрявшим в пятне. Теперь дальний проходит треть экрана
        // за полминуты и читается как корабль, а не как точка.
        const speed = 14 + depth * 46
        const ship = {
          x: Math.random(),
          y: rand(0.1, 0.9),
          depth,
          size: 3 + depth * 10,
          speed,
          vx: Math.cos(heading) * speed,
          vy: Math.sin(heading) * speed,
          heading,
          energy: rand(0.3, 1),
          cooldown: 0,
          navPhase: Math.random() * TAU,
          navRate: rand(0.6, 1.6),
          throttle: 1,
          bank: 0,
          turning: false,
          trail: [],
        }
        pickWaypoint(ship)
        return ship
      })
    }

    // Точка назначения отсчитывается ОТ КОРАБЛЯ, а не от центра экрана. Разница
    // измерима: при цели от центра маршрут замыкается вокруг середины неба —
    // корабль возвращается в одни и те же четверти экрана (медианный бокс
    // траектории за 30 с — 0.44 ширины экрана, 41 % окон меньше 0.4). Цель от
    // корабля уводит маршрут прочь: p90 бокса растёт с 0.71 до 1.16 экрана.
    // Длина перехода 0.35–1.2 экрана: короче — корабль мечется, длиннее —
    // переход растягивается почти на минуту.
    function pickWaypoint(ship) {
      const angle = Math.random() * TAU
      const reach = 0.35 + Math.random() * 0.85
      ship.goalX = ship.x + Math.cos(angle) * reach
      ship.goalY = ship.y + Math.sin(angle) * reach * 0.5625
    }

    // Положение корабля с лёгким покачиванием: физика считается в x/y, а рисуется
    // он с небольшим боковым смещением, поэтому шлейф и корпус остаются едиными.
    function shipPoint(ship, width, height) {
      return {
        x: ship.x * width,
        y: ship.y * height + Math.sin(space.time * 0.35 + ship.navPhase) * 2.5 * ship.depth,
      }
    }

    // Инерция корабля. Раньше вектор скорости пересчитывался из курса каждый
    // кадр (`vx = cos(heading) * speed`), то есть скорость всегда совпадала с
    // курсом и корабль менял направление мгновенно. Теперь скорость — это
    // состояние: она поворачивается с ограничением по углу, её модуль тянется
    // к тяге с ограничением по ускорению, и на вираже тяга проседает.
    const SHIP_ACCEL = 24
    const SHIP_TURN = 0.55

    function updateShips(dt, width, height) {
      for (const ship of space.ships) {
        // Энергия восстанавливается сама и тратится на разворот.
        ship.energy = Math.min(1, ship.energy + 0.16 * dt)
        ship.cooldown -= dt

        // Куда корабль летит: к точке назначения, а не «примерно туда же».
        // Добежал — взял новую цель; по пути цель можно сменить и досрочно,
        // но не чаще, чем раз в несколько секунд, иначе траектория дрожит.
        const goalDx = (ship.goalX - ship.x) * width
        const goalDy = (ship.goalY - ship.y) * height
        const goalDistance = Math.hypot(goalDx, goalDy)
        if (goalDistance < Math.max(90, ship.speed * 2.2) || ship.cooldown <= 0) {
          pickWaypoint(ship)
          ship.cooldown = rand(5, 12)
        }
        // Малый случайный снос — корабль обходит препятствия и не идёт
        // по безупречной прямой. Он намеренно мал: большой снос возвращает
        // прежнюю болтанку на месте.
        const targetHeading = Math.atan2(goalDy, goalDx) + rand(-0.18, 0.18)

        // Куда корабль летит СЕЙЧАС, а не куда собирается.
        const current = Math.hypot(ship.vx, ship.vy)
        const currentAngle = current > 0.0001 ? Math.atan2(ship.vy, ship.vx) : ship.heading
        const difference = ((targetHeading - currentAngle + Math.PI * 3) % TAU) - Math.PI
        ship.turning = Math.abs(difference) > 0.02

        // Поворот ограничен по углу: чем больше энергии, тем маневреннее корабль.
        // Ограничение и есть инерция — резко сменить направление он не может.
        const maxTurn = (SHIP_TURN * (0.5 + 0.5 * ship.energy)) * dt
        const applied = clamp(difference, -maxTurn, maxTurn)
        const nextAngle = currentAngle + applied

        // Тяга дышит сама и сбавляется на вираже — так движение выглядит живым.
        const wanted = ship.turning ? 0.66 : 0.9 + 0.16 * Math.sin(space.time * 0.6 + ship.navPhase)
        ship.throttle = lerp(ship.throttle, wanted, 1 - Math.pow(0.25, dt))
        // Модуль скорости не прыгает: он разгоняется и тормозит с ускорением.
        const target = ship.speed * ship.throttle
        const nextSpeed = current + clamp(target - current, -SHIP_ACCEL * dt, SHIP_ACCEL * dt)

        ship.vx = Math.cos(nextAngle) * nextSpeed
        ship.vy = Math.sin(nextAngle) * nextSpeed
        // Нос смотрит туда, куда корабль реально летит, и потому на вираже
        // отстаёт от замысла — инерция видна глазом, без разрывов пути.
        ship.heading = nextAngle
        // Крен следует за фактической скоростью поворота и сглаживается.
        const rate = applied / Math.max(dt, 0.001)
        ship.bank = lerp(ship.bank, clamp(rate * 0.55, -0.6, 0.6), 1 - Math.pow(0.08, dt))

        ship.x += (ship.vx * dt) / width
        ship.y += (ship.vy * dt) / height
        if (ship.x < -0.15 || ship.x > 1.15 || ship.y < -0.15 || ship.y > 1.15) {
          // Улетел за край — возвращается с противоположной стороны, шлейф
          // чистый. Цель берётся заново: иначе корабль, вошедший в экран тем
          // же курсом, каким вышел, читался бы как замкнутая петля.
          ship.x = ((ship.x % 1.2) + 1.2) % 1.2 - 0.1
          ship.y = rand(0.1, 0.9)
          pickWaypoint(ship)
          ship.cooldown = rand(5, 12)
          ship.trail.length = 0
        }

        const point = shipPoint(ship, width, height)
        const last = ship.trail[ship.trail.length - 1]
        if (last === undefined || Math.hypot(point.x - last.x, point.y - last.y) > Math.max(4, ship.size * 0.7)) {
          ship.trail.push(point)
          if (ship.trail.length > 34) ship.trail.shift()
        }
      }
    }

    function drawShips(ctx, width, height) {
      if (space.options.ships === false) return

      // Шлейфы рисуем первыми, поверх «screen»-смешивания они дают мягкий след.
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      ctx.lineCap = 'round'
      for (const ship of space.ships) {
        const trail = ship.trail
        for (let index = 1; index < trail.length; index += 1) {
          const from = trail[index - 1]
          const to = trail[index]
          const share = index / trail.length
          ctx.strokeStyle = `rgba(140, 190, 255, ${(0.2 * share * ship.depth).toFixed(3)})`
          ctx.lineWidth = Math.max(0.4, ship.size * 0.55 * share)
          ctx.beginPath()
          ctx.moveTo(from.x, from.y)
          ctx.lineTo(to.x, to.y)
          ctx.stroke()
        }
      }
      ctx.restore()

      for (const ship of space.ships) {
        const point = shipPoint(ship, width, height)
        const size = ship.size
        const alpha = 0.16 + ship.depth * 0.22
        // Крен подмешивается в поворот корпуса: на вираже корабль слегка «ложится».
        const bank = ship.bank * 0.22

        ctx.save()
        ctx.translate(point.x, point.y)
        ctx.rotate(ship.heading + bank)
        ctx.scale(ship.depth, ship.depth * (1 - Math.abs(ship.bank) * 0.18))

        // След двигателя тянется назад по курсу и дышит вместе с тягой.
        const plume = size * (1.1 + ship.throttle * 0.5)
        const thrust = ctx.createRadialGradient(-size * 0.8, 0, 0, -size * 0.8, 0, plume)
        thrust.addColorStop(0, `rgba(170, 210, 255, ${alpha * 0.85 * ship.throttle})`)
        thrust.addColorStop(0.4, `rgba(120, 175, 255, ${alpha * 0.3 * ship.throttle})`)
        thrust.addColorStop(1, 'rgba(80, 140, 255, 0)')
        ctx.fillStyle = thrust
        ctx.beginPath()
        ctx.ellipse(-size * 0.85, 0, plume * 0.9, plume * 0.34, 0, 0, TAU)
        ctx.fill()

        // Корпус: узкий фюзеляж, стреловидные крылья, два двигателя в хвосте.
        ctx.fillStyle = `rgba(206, 220, 244, ${alpha})`
        ctx.beginPath()
        ctx.moveTo(size, 0)
        ctx.lineTo(size * 0.18, -size * 0.15)
        ctx.lineTo(-size * 0.42, -size * 0.5)
        ctx.lineTo(-size * 0.6, -size * 0.2)
        ctx.lineTo(-size * 0.78, -size * 0.1)
        ctx.lineTo(-size * 0.78, size * 0.1)
        ctx.lineTo(-size * 0.6, size * 0.2)
        ctx.lineTo(-size * 0.42, size * 0.5)
        ctx.lineTo(size * 0.18, size * 0.15)
        ctx.closePath()
        ctx.fill()

        // Кокпит — слабая искра у носа.
        ctx.fillStyle = `rgba(190, 225, 255, ${alpha * 0.7})`
        ctx.beginPath()
        ctx.ellipse(size * 0.42, 0, size * 0.16, size * 0.07, 0, 0, TAU)
        ctx.fill()

        // Двигатели: две точки выхлопа в хвосте.
        ctx.fillStyle = `rgba(230, 240, 255, ${alpha * ship.throttle})`
        for (const side of [-1, 1]) {
          ctx.beginPath()
          ctx.arc(-size * 0.8, side * size * 0.12, Math.max(0.5, size * 0.08), 0, TAU)
          ctx.fill()
        }

        const blink = 0.5 + 0.5 * Math.sin(space.time * ship.navRate * 2 + ship.navPhase)
        ctx.fillStyle = `rgba(255, 120, 110, ${alpha * blink})`
        ctx.beginPath()
        ctx.arc(size * 0.55, -size * 0.1, Math.max(0.5, size * 0.06), 0, TAU)
        ctx.fill()

        // Дуга запаса энергии: видна, только когда корабль реально поворачивает.
        if (ship.turning && ship.energy > 0.05) {
          ctx.strokeStyle = `rgba(255, 214, 140, ${(0.16 * ship.energy * ship.depth).toFixed(3)})`
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.arc(0, 0, size * 1.8, -Math.PI / 2, -Math.PI / 2 + TAU * ship.energy)
          ctx.stroke()
        }

        ctx.restore()
      }
    }

    // Хвост рисуется по варианту кометы: пылевой широкий и тусклый, ионовый
    // узкий и резкий, плазменный двуцветный с коротким противотоком. Все три
    // работают через один и тот же вектор скорости, поэтому комета всегда
    // «смотрит» туда, куда летит.
    function drawCometTail(ctx, comet, headX, headY, tailX, tailY) {
      if (comet.variant === 'dust') {
        const tail = ctx.createLinearGradient(tailX, tailY, headX, headY)
        tail.addColorStop(0, 'rgba(120, 190, 255, 0)')
        tail.addColorStop(0.7, `rgba(150, 205, 255, ${comet.alpha * 0.22})`)
        tail.addColorStop(1, `rgba(230, 245, 255, ${comet.alpha * 0.5})`)
        ctx.strokeStyle = tail
        ctx.lineWidth = comet.lineWidth * 1.6
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(tailX, tailY)
        ctx.lineTo(headX, headY)
        ctx.stroke()
        return
      }

      if (comet.variant === 'ion') {
        // Два луча слегка расходятся: раствор хвоста на кончике уже головы.
        const half = comet.length * 0.04
        for (const skew of [-1, 1]) {
          const tipX = tailX - (headY - tailY) * half * skew * 0.02
          const tipY = tailY + (headX - tailX) * half * skew * 0.02
          const tail = ctx.createLinearGradient(tipX, tipY, headX, headY)
          tail.addColorStop(0, 'rgba(90, 150, 255, 0)')
          tail.addColorStop(0.6, `rgba(130, 190, 255, ${comet.alpha * 0.42})`)
          tail.addColorStop(1, 'rgba(245, 252, 255, 0.9)')
          ctx.strokeStyle = tail
          ctx.lineWidth = comet.lineWidth * 0.7
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(tipX, tipY)
          ctx.lineTo(headX, headY)
          ctx.stroke()
        }
        return
      }

      // plasma: широкий тёплый след позади и узкий холодный впереди.
      const warm = ctx.createLinearGradient(tailX, tailY, headX, headY)
      warm.addColorStop(0, 'rgba(255, 150, 90, 0)')
      warm.addColorStop(0.65, `rgba(255, 186, 120, ${comet.alpha * 0.3})`)
      warm.addColorStop(1, `rgba(255, 236, 210, ${comet.alpha * 0.55})`)
      ctx.strokeStyle = warm
      ctx.lineWidth = comet.lineWidth * 1.35
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(tailX, tailY)
      ctx.lineTo(headX, headY)
      ctx.stroke()

      // Противоток: короткий выброс по другую сторону головы.
      const antiX = headX + (headX - tailX) * 0.12
      const antiY = headY + (headY - tailY) * 0.12
      const anti = ctx.createLinearGradient(headX, headY, antiX, antiY)
      anti.addColorStop(0, `rgba(190, 225, 255, ${comet.alpha * 0.4})`)
      anti.addColorStop(1, 'rgba(190, 225, 255, 0)')
      ctx.strokeStyle = anti
      ctx.lineWidth = comet.lineWidth * 0.8
      ctx.beginPath()
      ctx.moveTo(headX, headY)
      ctx.lineTo(antiX, antiY)
      ctx.stroke()
    }

    function drawComets(ctx, width, height, dt) {
      if (space.options.comets === false) return
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (const comet of space.comets) {
        comet.x += (comet.vx * dt) / width
        comet.y += (comet.vy * dt) / height
        comet.wobble += dt * 0.6
        if (comet.x < -0.25 || comet.x > 1.25 || comet.y < -0.3 || comet.y > 1.3) launchComet(comet)

        const headX = comet.x * width
        const headY = comet.y * height + Math.sin(comet.wobble) * 6
        const speed = Math.hypot(comet.vx, comet.vy) || 1
        const tailX = headX - (comet.vx / speed) * comet.length
        const tailY = headY - (comet.vy / speed) * comet.length

        drawCometTail(ctx, comet, headX, headY, tailX, tailY)

        // Комa — ореол вокруг ядра, радиус зависит от класса.
        const coma = 22 * comet.head
        const glow = ctx.createRadialGradient(headX, headY, 0, headX, headY, coma)
        glow.addColorStop(0, `rgba(240, 250, 255, ${comet.alpha})`)
        glow.addColorStop(0.35, `rgba(160, 210, 255, ${comet.alpha * 0.5})`)
        glow.addColorStop(1, 'rgba(120, 180, 255, 0)')
        ctx.fillStyle = glow
        ctx.beginPath()
        ctx.arc(headX, headY, coma, 0, TAU)
        ctx.fill()

        // Ядро: маленькая плотная точка, чтобы комета не выглядела каплей.
        ctx.fillStyle = `rgba(255, 255, 255, ${clamp(comet.alpha * 1.2, 0, 1)})`
        ctx.beginPath()
        ctx.arc(headX, headY, Math.max(0.6, 1.5 * comet.head), 0, TAU)
        ctx.fill()
      }
      ctx.restore()
    }

    function drawMeteors(ctx, width, dt) {
      if (space.options.comets === false) return
      space.meteorTimer -= dt
      if (space.meteorTimer <= 0) {
        space.meteorTimer = rand(2.5, 9)
        const angle = rand(0.1, 0.5) * (Math.random() < 0.5 ? 1 : -1)
        const speed = rand(700, 1300)
        space.meteors.push({
          x: Math.random() * width,
          y: -20,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: rand(0.45, 0.9),
          duration: 0.9,
        })
      }
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (const meteor of space.meteors) {
        meteor.life -= dt
        meteor.x += meteor.vx * dt
        meteor.y += meteor.vy * dt
        const share = clamp(meteor.life / meteor.duration, 0, 1)
        const trailX = meteor.x - meteor.vx * 0.12
        const trailY = meteor.y - meteor.vy * 0.12
        const trail = ctx.createLinearGradient(trailX, trailY, meteor.x, meteor.y)
        trail.addColorStop(0, 'rgba(255, 220, 170, 0)')
        trail.addColorStop(1, `rgba(255, 236, 200, ${0.75 * share})`)
        ctx.strokeStyle = trail
        ctx.lineWidth = 1.6
        ctx.beginPath()
        ctx.moveTo(trailX, trailY)
        ctx.lineTo(meteor.x, meteor.y)
        ctx.stroke()
      }
      space.meteors = space.meteors.filter((meteor) => meteor.life > 0)
      ctx.restore()
    }

    // ── отклик на работу агента ───────────────────────────────────────────
    // Состояние приходит с хоста: клиент не знает текущую сессию и угадать
    // её не может. Порядок проверок важен — ошибка важнее генерации.
    const SESSION_POLL_MS = 1000
    const STATE_PATH = '/api/dsh-poslanik-deep-space.state'

    function modeFromSnapshot(snapshot) {
      if (snapshot.error !== null && snapshot.error !== undefined) return 'error'
      if (snapshot.running === true) return 'running'
      return 'awaiting'
    }

    // Сводит список сессий в одно состояние сцены: генерация важнее покоя,
    // ошибка важнее генерации, а завершившийся ход замечен по счётчику.
    function stateFromPayload(payload, previous) {
      const list = Array.isArray(payload?.sessions) ? payload.sessions : []
      const busy = list.filter((entry) => entry.running === true)
      const failed = list.filter((entry) => entry.error !== null && entry.error !== undefined)
      const reference = failed[0] ?? busy[0] ?? list[0]
      const settled = typeof payload?.settled === 'number' ? payload.settled : 0
      return {
        mode: reference === undefined ? 'awaiting' : modeFromSnapshot(reference),
        settled,
        // Рост счётчика означает, что ход только что закончился.
        settledUp: previous !== undefined && settled > previous.settled,
        busy: busy.length,
        failed: failed.length,
      }
    }

    function applyReaction(reaction, state) {
      if (reaction === 'done') state.burst = 1
      if (reaction === 'error') state.error = 1
      return state
    }

    function bindSessionState(ctx) {
      state.sessionId = null
      state.failures = 0
      // Маршрут свой собственный, а не вызов общего канала: канал /api
      // принадлежит dsh-api-gateway и перехватчик у него один. Ходить по
      // своему пути безопаснее, чем претендовать на чужой.
      const request = () => window.fetch(STATE_PATH, { method: 'GET' }).then((response) => {
        if (!response.ok) throw new Error(`состояние недоступно: ${response.status}`)
        return response.json()
      })
      let stopped = false
      const timer = window.setInterval(() => {
        if (stopped || space.options.session === false) return
        // Отвечает не сразу и может умереть вместе с соединением, поэтому
        // любая ошибка — тихий отказ: тема продолжает рисоваться как раньше.
        request()
          .then((payload) => {
            if (stopped) return
            const next = stateFromPayload(payload, state)
            if (next.settledUp && next.mode !== 'running') applyReaction('done', state)
            if (next.mode === 'error') applyReaction('error', state)
            state.mode = next.mode
            state.busy = next.busy
            state.failed = next.failed
            state.settled = next.settled
            state.connected = true
          })
          .catch(() => {
            state.failures += 1
            state.connected = false
          })
      }, SESSION_POLL_MS)
      return () => {
        stopped = true
        window.clearInterval(timer)
      }
    }

    // Состояние сцены живёт отдельно от настроек: его пишет мост с хоста.
    const state = {
      mode: 'awaiting',
      settled: 0,
      busy: 0,
      failed: 0,
      connected: false,
      failures: 0,
      reason: null,
      sessionId: null,
      burst: 0,
      error: 0,
    }

    // Двойная звезда при генерации. Якорь выводится из зерна, а не из
    // Math.random, иначе звезда прыгала бы при каждом populate.
    function createDoubleStar(seed) {
      const at = (step) => ((seed * 9301 + step * 49297) % 233280) / 233280
      return {
        anchorX: 0.18 + at(1) * 0.64,
        anchorY: 0.16 + at(2) * 0.3,
        phase: at(3) * TAU,
        orbit: 0.4 + at(4) * 0.3,
        // Звёзды разного цвета: пара читается как система, а не как две точки.
        warm: 30 + Math.floor(at(5) * 20),
        cool: 200 + Math.floor(at(6) * 30),
      }
    }

    function updateReactions(dt) {
      // Вспышки гаснут сами: иначе красная вспышка у дыры не отпустила бы.
      state.burst = Math.max(0, state.burst - dt * 0.7)
      state.error = Math.max(0, state.error - dt * 0.5)
    }

    function drawDoubleStar(ctx) {
      if (state.mode !== 'running') return
      const star = space.doubleStar
      const x = star.anchorX * space.width
      const y = star.anchorY * space.height
      // Одна звезда даёт опорный свет, вторая обращается вокруг неё.
      const breath = 0.5 + 0.5 * Math.sin(space.time * 2.1 + star.phase)
      const spin = space.time * star.orbit + star.phase
      const partnerX = x + Math.cos(spin) * 26
      const partnerY = y + Math.sin(spin) * 10
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      const glowAt = (cx, cy, radius, hue, alpha) => {
        const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius)
        glow.addColorStop(0, `hsla(${hue}, 90%, 88%, ${alpha})`)
        glow.addColorStop(0.4, `hsla(${hue}, 90%, 70%, ${alpha * 0.45})`)
        glow.addColorStop(1, `hsla(${hue}, 90%, 60%, 0)`)
        ctx.fillStyle = glow
        ctx.beginPath()
        ctx.arc(cx, cy, radius, 0, TAU)
        ctx.fill()
      }
      const base = 0.35 + breath * 0.35
      glowAt(x, y, 34 + breath * 10, star.warm, base)
      glowAt(partnerX, partnerY, 20 + breath * 7, star.cool, base * 0.8)
      ctx.restore()
    }

    // Вспышка по завершении хода: расходящееся кольцо светящейся пыли.
    function drawDust(ctx) {
      if (state.burst <= 0) return
      const x = space.width * 0.5
      const y = space.height * 0.42
      const life = 1 - state.burst
      const radius = 40 + life * Math.max(space.width, space.height) * 0.28
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      ctx.strokeStyle = `rgba(190, 220, 255, ${clamp(state.burst * 0.5, 0, 1)})`
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, TAU)
      ctx.stroke()
      // Частицы по кольцу: точка за точкой расходятся от вспышки.
      for (let index = 0; index < 18; index += 1) {
        const angle = (index / 18) * TAU + space.doubleStar.phase
        const drift = radius + (index % 3) * 14
        const px = x + Math.cos(angle) * drift
        const py = y + Math.sin(angle) * drift * 0.7
        ctx.fillStyle = `rgba(214, 234, 255, ${clamp(state.burst * 0.7, 0, 1)})`
        ctx.beginPath()
        ctx.arc(px, py, 1.6, 0, TAU)
        ctx.fill()
      }
      ctx.restore()
    }

    function drawField(ctx) {
      if (space.options.perturbation === false) return
      const field = space.field
      if (field.energy <= 0 && field.rings.length === 0) return
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      if (field.energy > 0) {
        const radius = field.radius
        const glow = ctx.createRadialGradient(field.x, field.y, 0, field.x, field.y, radius)
        glow.addColorStop(0, `rgba(120, 180, 255, ${clamp(field.energy * 0.03, 0, 0.035)})`)
        glow.addColorStop(0.4, `rgba(90, 140, 255, ${clamp(field.energy * 0.012, 0, 0.018)})`)
        glow.addColorStop(1, 'rgba(60, 110, 255, 0)')
        ctx.fillStyle = glow
        ctx.beginPath()
        ctx.arc(field.x, field.y, radius, 0, TAU)
        ctx.fill()

        ctx.strokeStyle = `rgba(140, 190, 255, ${clamp(field.energy * 0.05, 0, 0.06)})`
        ctx.lineWidth = 1
        for (let index = 0; index < 2; index += 1) {
          const ringRadius = radius * (0.4 + index * 0.26)
          ctx.beginPath()
          ctx.arc(field.x, field.y, ringRadius, field.energy * 2 + index, field.energy * 2 + index + Math.PI * 1.1)
          ctx.stroke()
        }

        ctx.fillStyle = `rgba(220, 238, 255, ${clamp(field.energy * 0.12, 0, 0.14)})`
        ctx.beginPath()
        ctx.arc(field.x, field.y, 1.2 + field.energy * 1.2, 0, TAU)
        ctx.fill()
      }
      for (const ring of field.rings) {
        const share = 1 - ring.age / ring.life
        ctx.strokeStyle = `rgba(150, 200, 255, ${clamp(share * 0.05, 0, 0.06)})`
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.arc(field.x, field.y, field.radius * (0.5 + (1 - share) * 1.5), 0, TAU)
        ctx.stroke()
      }
      ctx.restore()
    }

    // ── движок ─────────────────────────────────────────────────────────────
    const space = {
      canvas: null,
      context: null,
      width: 0,
      height: 0,
      time: 0,
      lastFrame: 0,
      running: false,
      frame: 0,
      drawn: false,
      reducedMotion: false,
      // Отсчёт рассвета: сцена стартует на пике, затем свет гаснет за ~8с.
      dawn: 0,
      dawnSince: 0,
      doubleStar: createDoubleStar(7),
      // Потолок кадров: frameInterval — минимальный интервал между
      // отрисованными кадрами, 0 значит «каждый кадр монитора».
      accumulator: 0,
      frameInterval: frameIntervalFrom(DEFAULT_FPS),
      options: normalizeSettings(),
      nebulae: [],
      clouds: [],
      // Кэш фона: три полосы параллакса. Пересобираются только при смене
      // размера, dpr или режима звёзд, в кадре с них берутся три блита.
      bands: { far: createBand(), mid: createBand(), near: createBand() },
      bandsSignature: null,
      bandsStars: true,
      stars: [],
      planets: [],
      ships: [],
      comets: [],
      meteors: [],
      meteorTimer: 2,
      field: createField(),

      resize() {
        if (this.canvas === null) return
        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        // Размер берём у самого слоя: окно на старте может быть ещё не готово.
        const rect = this.layer?.getBoundingClientRect()
        this.width = Math.max(1, Math.round(rect?.width ?? window.innerWidth))
        this.height = Math.max(1, Math.round(rect?.height ?? window.innerHeight))
        this.canvas.width = Math.round(this.width * dpr)
        this.canvas.height = Math.round(this.height * dpr)
        this.canvas.style.width = `${this.width}px`
        this.canvas.style.height = `${this.height}px`
        this.context.setTransform(dpr, 0, 0, dpr, 0, 0)
        this.stars = createStars(this.width, this.height)
        this.constellations = createConstellationLayer(this.width, this.height)
        renderBands()
      },

      populate() {
        this.nebulae = createNebulae()
        this.clouds = createClouds()
        this.planets = createPlanets(this.width, this.height)
        // Стартовое разнесение: на первом кадре гравитация ещё ничего не
        // успела развести, поэтому наезд исключается заранее.
        placePlanets(this.planets, this.width, this.height)
        this.dwarfs = createDwarfs()
        this.suns = createSuns()
        this.blackHoles = createBlackHoles()
        this.ships = createShips()
        this.comets = createComets()
        this.meteors = []
        this.meteorTimer = rand(1.5, 4)
        // Туманности только что пересобраны — кэш полос устарел, перерисовываем.
        this.bandsSignature = null
        renderBands()
      },

      render(dt) {
        if (this.context === null) return
        // Потолок кадров: копим время и пропускаем кадр целиком, а не часть
        // слоёв, — иначе на 15 кадрах в секунду картина мерцала бы наполовину.
        //
        // Важно: и время сцены, и интегрирование движений идут по
        // НАКОПЛЕННОМУ шагу. Иначе при потолке 30 на 60-герцевом экране слои,
        // считающие по space.time, спешили бы вдвое, а корабли, кометы и метеоры,
        // считающие по dt, наоборот, ползли бы вдвое медленнее.
        let step = dt
        if (this.frameInterval > 0) {
          this.accumulator += dt
          if (this.accumulator < this.frameInterval) return
          step = this.accumulator
          this.accumulator -= this.frameInterval
        }
        this.time += step
        updateField(this.field, step)
        const ctx = this.context
        // Слой мог получить размер позже, чем первый кадр: ловим это здесь.
        if (this.layer !== undefined && this.layer !== null && this.width > 0) {
          const rect = this.layer.getBoundingClientRect()
          if (rect.width > 0 && Math.abs(rect.width - this.width) > 2) this.resize()
        }
        if (!this.drawn) {
          this.drawn = true
          trace('первый кадр отрисован', `качественная=${this.reducedMotion} прозрачность=${this.options.enabled}`)
        }
        ctx.clearRect(0, 0, this.width, this.height)
        // Созвездия — дальний план: они идут первыми, под газом, звёздами и
        // всеми телами. Раньше слой лежал после ярких звёзд и оказывался
        // поверх планетных дисков, будто наклеенный на стекло перед ними.
        drawConstellations(ctx, this.width, this.time)
        // Тусклые звёзды рисуются ДО полос: газ над ними и есть дымка, которая
        // их приглушает. Яркие идут после и свет сквозь газ пробивается.
        drawStars(ctx, this.width, this.time, 'dim')
        // Фон и туманности больше не строятся в кадре: три блита из кэша
        // полос вместо семи полноэкранных заливок. Прямой путь остаётся
        // только на случай, когда кэш ещё не собран.
        if (this.bandsSignature === null) {
          drawBackground(ctx, this.width, this.height, this.time)
        } else {
          const width = this.width
          const height = this.height
          const period = Math.max(1, BAND_PERIOD * width)
          ctx.drawImage(space.bands.far.canvas, bandShift(this.time, BAND_DRIFT.far, period), 0, width, height)
          // Средняя и ближняя полосы сложены поверх дальней аддитивно, как их
          // рисовали с lighter по кадру.
          ctx.globalCompositeOperation = 'lighter'
          ctx.drawImage(space.bands.mid.canvas, bandShift(this.time, BAND_DRIFT.mid, period), 0, width, height)
          ctx.drawImage(space.bands.near.canvas, bandShift(this.time, BAND_DRIFT.near, period), 0, width, height)
          ctx.globalCompositeOperation = 'source-over'
        }
        // Далёкие облака ложатся поверх газа, но под звёздами и всеми телами:
        // они и есть скопления звёзд, просто слишком далёкие, чтобы разойтись
        // на отдельные точки. Ниже тусклых звёзд — иначе газ не приглушал бы
        // их ярче, чем тусклые звезды приглушает.
        paintClouds(ctx, this.width, this.height, this.time)
        drawStars(ctx, this.width, this.time, 'bright')
        // Атмосфера ложится поверх газа, но под звёздами: это дымка неба, а не
        // вуаль поверх сцены. Подъём при первом содержательном ходе — рассвет.
        if (this.dawn === undefined) this.dawn = 0
        if (this.time - this.dawnSince < 0.0001) this.dawnSince = this.time
        this.dawn = this.time - this.dawnSince
        drawAtmosphere(ctx, this.width, this.height)
        // Линзы идут до дисков: кольцо Эйнштейна огибает горизонт событий
        // и не должно ложиться поверх аккреционного диска.
        drawLensing(ctx)
        drawDwarfs(ctx, this.width, this.height)
        drawSuns(ctx, this.width, this.height)
        drawBlackHoles(ctx, this.width, this.height)
        if (this.options.planets !== false) updatePlanets(step, this.width, this.height)
        drawPlanets(ctx, this.width, this.height, step)
        drawComets(ctx, this.width, this.height, step)
        drawMeteors(ctx, this.width, step)
        if (this.options.ships !== false) updateShips(step, this.width, this.height)
        drawShips(ctx, this.width, this.height)
        updateReactions(step)
        drawDoubleStar(ctx)
        drawDust(ctx)
        drawField(ctx)
      },

      start() {
        if (this.running || this.canvas === null) return
        this.running = true
        this.lastFrame = performance.now()
        if (this.reducedMotion) {
          this.render(0.016)
          return
        }
        const tick = (timestamp) => {
          const dt = clamp((timestamp - this.lastFrame) / 1000, 0, 0.05)
          this.lastFrame = timestamp
          this.render(dt)
          this.frame = window.requestAnimationFrame(tick)
        }
        this.frame = window.requestAnimationFrame(tick)
      },

      stop() {
        if (!this.running) return
        this.running = false
        window.cancelAnimationFrame(this.frame)
      },
    }

    // ── установка темы ─────────────────────────────────────────────────────
    function installStyle() {
      const existing = document.querySelector(STYLE_SELECTOR)
      if (existing !== null) return existing
      const style = document.createElement('style')
      style.dataset.plugin = PLUGIN_ID
      style.dataset.pluginCss = `${PLUGIN_ID}/theme.css`
      style.textContent = THEME_CSS
      document.head.append(style)
      return style
    }

    function installTokens() {
      const targets = [document.documentElement, document.body]
      const previous = new Map()
      const applyTokens = () => {
        for (const target of targets) {
          for (const [name, value] of Object.entries(TOKENS)) {
            const key = `${target === document.body ? 'body' : 'root'}:${name}`
            if (!previous.has(key)) {
              previous.set(key, {
                target,
                name,
                value: target.style.getPropertyValue(name),
                priority: target.style.getPropertyPriority(name),
              })
            }
            target.style.setProperty(name, value)
          }
        }
      }
      applyTokens()
      return {
        restore: () => {
          for (const item of previous.values()) item.target.style.setProperty(item.name, item.value, item.priority)
        },
      }
    }

    function installLayer() {
      const layer = document.createElement('div')
      layer.className = LAYER_CLASS
      layer.setAttribute('aria-hidden', 'true')
      const canvas = document.createElement('canvas')
      canvas.style.cssText = 'display:block;width:100%;height:100%;'
      layer.append(canvas)
      // Вне body: загрузчик интерфейса не должен иметь доступа к этому узлу.
      document.documentElement.insertBefore(layer, document.body)
      return { layer, canvas }
    }

    // ── значки настроек ─────────────────────────────────────────────────────
    // В наборе примитивов интерфейса нет ни планеты, ни кометы, ни чёрной дыры,
    // а подставлять «Архив» или «Часы» значило бы врать. Поэтому значки
    // собственные, нарисованы одним штрихом 1.5 px в размере 16 и ведут себя
    // как текст: следуют за `currentColor`, наследуют размер и не тянут за собой
    // ни одного внешнего запроса.
    const GLYPHS = Object.freeze({
      enabled: 'M8 1.6 14.4 13H1.6z',
      stars: 'M8 1.2 9.5 6.1 14.4 6.4 10.5 9.7 11.8 14.6 8 11.9 4.2 14.6 5.5 9.7 1.6 6.4 6.5 6.1z',
      constellations: 'M2.6 3.4 6.2 2.2 9.4 5.6 13.6 4.2 12.2 8.4 14.4 12.8 10 13.4 6.6 10.2 3 11.4 4.4 7.6z',
      ships: 'M1.4 8 14.6 8 12 12.4 4 12.4z M8 3.2 10.4 6.4 5.6 6.4z',
      comets: 'M11 2.2 13.8 5 7 11.8 4.2 9z M2.6 13.4 5.4 10.6 M4 14.4 6.6 11.8',
      planets: 'M8 4.4 12 8 8 11.6 4 8z M1.6 9.2 14.4 6.8 14.4 8 1.6 10.4z',
      suns: 'M8 5.4 10.6 8 8 10.6 5.4 8z M8 1 8 2.6 M8 13.4 8 15 M1 8 2.6 8 M13.4 8 15 8 M2.9 2.9 4.1 4.1 M11.9 11.9 13.1 13.1 M13.1 2.9 11.9 4.1 M4.1 11.9 2.9 13.1',
      blackholes: 'M8 4.6 11.4 8 8 11.4 4.6 8z M2.2 5.6 13.8 10.4',
      perturbation: 'M3.4 3.4 6.4 6.4 3 9.8 6 13.2 12.6 12.4 9.6 9 13 5.6 8.8 4.4 6.4 6.4',
      underlay: 'M1.4 12.6 6 8 14.6 8 M1.4 12.6 1.4 4.6 M1.4 12.6 9 12.6',
      session: 'M2.4 11 8 3.2 13.6 11z M4.4 14 11.6 6',
      frameRate: 'M8 1.8 A6.2 6.2 0 1 0 8 14.2 A6.2 6.2 0 1 0 8 1.8 M8 4.6 8 8 10.6 9.6',
      brightness: 'M8 4.6 11.4 8 8 11.4 4.6 8z M8 1 8 2.4 M8 13.6 8 15 M1 8 2.4 8 M13.6 8 15 8',
      constellationCount: 'M1.8 5.4 4.4 5.4 4.4 12.4 6.8 12.4 M6 3 6 15',
      note: 'M8 1.8 A6.2 6.2 0 1 0 8 14.2 A6.2 6.2 0 1 0 8 1.8 M8 7 8 10.6 M8 5 8 5.4',
    })

    function glyphIcon(name) {
      const path = GLYPHS[name]
      if (path === undefined) return null
      const React = require('react')
      return React.createElement('svg', {
        className: 'pds-glyph',
        viewBox: '0 0 16 16',
        width: 16,
        height: 16,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.5,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        focusable: 'false',
      }, path.split(' M').map((part, index) =>
        React.createElement('path', { key: index, d: index === 0 ? part : `M${part}` }),
      ))
    }

    // ── настройки в левой панели ────────────────────────────────────────────
    // Пункт живёт в подвале панели (`sidebar.footer.action`), а не в общем окне
    // настроек: здесь для него есть штатный якорь с выпадающим окном. Клик по
    // пункту открывает окно, а не большую панель на всё поле — иначе пришлось бы
    // регистрировать тело в слоте `main`, и это уже другой сценарий.
    const POPOVER_MARGIN = 12
    const POPOVER_GAP = 6

    // ── подсказка строки ───────────────────────────────────────────────────
    // Объяснение настройки раньше стояло в строке вторым текстом мелким шрифтом,
    // и окно читалось как простыня. Теперь его несёт кнопка «?»: карточка уходит
    // в портал (тело окна прокручивается и обрезает всё, что не в потоке) и
    // встаёт СЛЕВА от кнопки, потому что панель прижата к краю экрана.
    const TIP_MARGIN = 10

    function HintButton(props) {
      const React = require('react')
      const { createPortal } = require('react-dom')
      const [open, setOpen] = React.useState(false)
      const [at, setAt] = React.useState(null)
      const anchorRef = React.useRef(null)
      const tipRef = React.useRef(null)

      React.useLayoutEffect(() => {
        if (open === false) {
          setAt(null)
          return undefined
        }
        const place = () => {
          const anchor = anchorRef.current
          const tip = tipRef.current
          if (anchor === null || tip === null) return
          const rect = anchor.getBoundingClientRect()
          const size = tip.getBoundingClientRect()
          // Слева карточка влезает не всегда: у самого края экрана она ушла бы
          // в поле, и тогда встаёт под строкой.
          const beside = rect.left - size.width - 8 >= TIP_MARGIN
          setAt({
            left: Math.round(
              beside
                ? rect.left - size.width - 8
                : Math.min(Math.max(TIP_MARGIN, rect.left - 40), window.innerWidth - size.width - TIP_MARGIN),
            ),
            top: Math.round(
              beside
                ? rect.top + rect.height / 2 - size.height / 2
                : Math.min(rect.bottom + 6, window.innerHeight - size.height - TIP_MARGIN),
            ),
          })
        }
        place()
        window.addEventListener('resize', place)
        window.addEventListener('scroll', place, true)
        return () => {
          window.removeEventListener('resize', place)
          window.removeEventListener('scroll', place, true)
        }
      }, [open, props.text])

      return React.createElement(
        React.Fragment,
        null,
        React.createElement(
          'button',
          {
            ref: anchorRef,
            type: 'button',
            className: 'pds-hint',
            'aria-label': props.label,
            'aria-expanded': open,
            onMouseEnter: () => setOpen(true),
            onMouseLeave: () => setOpen(false),
            onFocus: () => setOpen(true),
            onBlur: () => setOpen(false),
            onClick: () => setOpen((was) => !was),
          },
          '?',
        ),
        open === true
          ? createPortal(
              React.createElement(
                'div',
                {
                  ref: tipRef,
                  className: 'pds-tip',
                  role: 'tooltip',
                  // До замера карточка невидима: иначе она мигнула бы в углу.
                  style: at === null ? { visibility: 'hidden', left: 0, top: 0 } : { left: at.left, top: at.top },
                },
                props.text,
              ),
              document.body,
            )
          : null,
      )
    }

    function DeepSpaceSettings(props) {
      const React = require('react')
      const state = React.useSyncExternalStore(props.controller.subscribe, props.controller.get, props.controller.get)
      const value = state.value
      const text = state.text
      const message = state.error
      const percent = Math.round(value.intensity * 100)
      const speedPercent = Math.round(value.planetSpeed * 100)

      // Строка настройки: значок, подпись, управление справа, кнопка подсказки.
      // Подпись — метка управления, поэтому клик по названию переключает
      // тумблер. Кнопка подсказки стоит рядом с меткой, но не внутри неё:
      // внутри `<label>` нажатие на «?» переключало бы тумблер вместо показа
      // подсказки, а у ползунка — тянуло бы его.
      const shell = (key, title, hint, control, on) =>
        React.createElement(
          'div',
          { className: 'pds-row', 'data-on': on === undefined ? undefined : on ? 'true' : 'false' },
          glyphIcon(key),
          React.createElement('label', { className: 'pds-name', htmlFor: `pds-${key}` }, title),
          React.createElement('div', { className: 'pds-control' }, control),
          React.createElement(HintButton, { text: hint, label: text.hintLabel }),
        )

      const switchRow = (key, title, hint) =>
        shell(
          key,
          title,
          hint,
          React.createElement('input', {
            id: `pds-${key}`,
            type: 'checkbox',
            disabled: !state.editable,
            checked: value[key],
            onChange: (event) => {
              props.controller.set({ [key]: event.target.checked })
            },
          }),
          value[key],
        )

      const sliderRow = (key, title, hint, bounds, readout, onInput) =>
        shell(key, title, hint, [
          React.createElement('input', {
            id: `pds-${key}`,
            key: 'range',
            type: 'range',
            min: String(bounds.min),
            max: String(bounds.max),
            step: String(bounds.step),
            value: readout,
            disabled: !value.enabled || !state.editable,
            onChange: (event) => {
              onInput(Number(event.target.value))
            },
          }),
          React.createElement('span', { key: 'value', className: 'pds-value' }, readout),
        ])
      return React.createElement(
        'section',
        { className: 'pds-settings', 'data-pds-settings': '' },
        message ? React.createElement('div', { className: 'pds-message', role: 'alert' }, message) : null,
        switchRow('enabled', text.enabled, text.enabledHint),
        sliderRow('brightness', text.brightness, text.brightnessHint, { min: 20, max: 140, step: 1 }, percent, (next) => {
          props.controller.set({ intensity: next / 100 })
        }),
        sliderRow('planets', text.planetSpeed, text.planetSpeedHint, { min: 10, max: 200, step: 5 }, speedPercent, (next) => {
          props.controller.set({ planetSpeed: next / 100 })
        }),
        shell(
          'frameRate',
          text.frameRate,
          text.frameRateHint,
          React.createElement(
            'select',
            {
              id: 'pds-frameRate',
              className: 'pds-select',
              disabled: !value.enabled || !state.editable,
              value: String(value.fps),
              onChange: (event) => {
                props.controller.set({ fps: Number(event.target.value) })
              },
            },
            FPS_CHOICES.map((choice) =>
              React.createElement('option', { key: choice, value: String(choice) }, choice === 0 ? text.frameRateOff : String(choice)),
            ),
          ),
        ),
        switchRow('stars', text.stars, text.starsHint),
        state.features.suns ? switchRow('suns', text.suns, text.sunsHint) : null,
        state.features.blackholes ? switchRow('blackholes', text.blackholes, text.blackholesHint) : null,
        switchRow('ships', text.ships, text.shipsHint),
        switchRow('comets', text.comets, text.cometsHint),
        switchRow('planets', text.planets, text.planetsHint),
        switchRow('perturbation', text.perturbation, text.perturbationHint),
        switchRow('underlay', text.underlay, text.underlayHint),
        switchRow('session', text.session, text.sessionHint),
        switchRow('constellations', text.constellations, text.constellationsHint),
        value.constellations
          ? sliderRow(
              'constellationCount',
              text.constellationCount,
              text.constellationsHint,
              { min: CONSTELLATION_COUNT_MIN, max: CONSTELLATION_COUNT_MAX, step: 1 },
              value.constellationCount,
              (next) => {
                props.controller.set({ constellationCount: next })
              },
            )
          : null,
        React.createElement(
          'div',
          { className: 'pds-note' },
          glyphIcon('note'),
          React.createElement('span', null, text.langNote),
        ),
      )
    }

    // Окно привязывается к кнопке подвала само: хук `useAnchoredPosition` из
    // общих примитивов оболочки в текущей сборке DSH убран (там остался только
    // `useAnchoredMaxHeight`). Держим свою версию рядом с единственным
    // потребителем: положение над якорем с прижимом к краям окна и
    // переворотом вниз, когда сверху не помещается.
    /**
     * @param {object} options — open, anchorRef, panelRef, side, align, gap, margin.
     * @returns {object | null} стиль окна в координатах окна браузера.
     */
    function useAnchoredPosition(options) {
      const React = require('react')
      const open = options.open
      const anchorRef = options.anchorRef
      const panelRef = options.panelRef
      const side = options.side === undefined ? 'bottom' : options.side
      const align = options.align === undefined ? 'start' : options.align
      const gap = options.gap === undefined ? 6 : options.gap
      const margin = options.margin === undefined ? 12 : options.margin
      const [style, setStyle] = React.useState(null)
      React.useLayoutEffect(() => {
        if (!open) {
          setStyle(null)
          return undefined
        }
        const view = globalThis.document.defaultView
        const place = () => {
          const anchor = anchorRef.current
          const panel = panelRef.current
          if (anchor === null || panel === null) return
          const rect = anchor.getBoundingClientRect()
          const width = panel.offsetWidth
          const height = panel.offsetHeight
          const viewWidth = view === null || view === undefined ? 1280 : view.innerWidth
          const viewHeight = view === null || view === undefined ? 800 : view.innerHeight
          const wanted = align === 'end' ? rect.right - width : rect.left
          const left = Math.min(Math.max(wanted, margin), Math.max(margin, viewWidth - width - margin))
          let top = side === 'top' ? rect.top - gap - height : rect.bottom + gap
          if (top < margin) top = rect.bottom + gap
          if (top + height > viewHeight - margin) top = Math.max(margin, viewHeight - height - margin)
          setStyle({ left: left + 'px', top: top + 'px' })
        }
        place()
        view?.addEventListener('resize', place)
        view?.addEventListener('scroll', place, true)
        const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(place) : null
        if (observer !== null) {
          observer.observe(panelRef.current)
          observer.observe(anchorRef.current)
        }
        return () => {
          view?.removeEventListener('resize', place)
          view?.removeEventListener('scroll', place, true)
          observer?.disconnect()
        }
      }, [open, anchorRef, panelRef, side, align, gap, margin])
      return style
    }

    // Кнопка в подвале левой панели + окно настроек. Окно уходит в портал:
    // якорь лежит в панели, а само окно обязано перекрывать всё поле, иначе
    // список сессий накрыл бы его снизу.
    function DeepSpaceAction(props) {
      const React = require('react')
      const { createPortal } = require('react-dom')
      const primitives = require('@deepseek-ai/dsh-client-ui-primitives')
      const state = React.useSyncExternalStore(props.controller.subscribe, props.controller.get, props.controller.get)
      const text = state.text
      const [open, setOpen] = React.useState(false)
      const rootRef = React.useRef(null)
      const triggerRef = React.useRef(null)
      const panelRef = React.useRef(null)

      primitives.useDismissOnOutsidePointer(rootRef, open, setOpen, panelRef)
      const position = useAnchoredPosition({
        open,
        anchorRef: rootRef,
        panelRef,
        side: 'top',
        align: 'start',
        gap: POPOVER_GAP,
        margin: POPOVER_MARGIN,
      })

      const close = () => {
        setOpen(false)
        triggerRef.current?.focus()
      }
      React.useEffect(() => {
        if (!open) return undefined
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            close()
          }
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => document.removeEventListener('keydown', onKeyDown, true)
      }, [open])

      return React.createElement(
        'div',
        { className: 'pds-anchor', 'data-rail': props.wide === true ? undefined : '', ref: rootRef },
        React.createElement(
          'button',
          {
            type: 'button',
            className: 'pds-trigger',
            ref: triggerRef,
            'aria-label': text.panelAria,
            'aria-expanded': open,
            title: text.panelTitle,
            onClick: () => setOpen((value) => !value),
          },
          React.createElement(primitives.IconSparkleRegular, { size: props.wide === true ? 16 : 18 }),
          props.wide === true ? React.createElement('span', { className: 'pds-trigger-label' }, text.panel) : null,
        ),
        open
          ? createPortal(
              React.createElement(
                'section',
                {
                  ref: panelRef,
                  className: 'pds-popover',
                  'data-pds-popover': '',
                  'aria-label': text.panelTitle,
                  role: 'dialog',
                  // До первой разметки окно невидимо, но уже в нужном месте:
                  // иначе оно мигнуло бы в углу экрана.
                  style: position ?? { visibility: 'hidden', left: 0, top: 0 },
                },
                React.createElement(
                  'header',
                  { className: 'pds-popover-header' },
                  React.createElement(primitives.IconSparkleRegular, { size: 14 }),
                  React.createElement('span', null, text.panelTitle),
                ),
                React.createElement('div', { className: 'pds-popover-body' }, React.createElement(DeepSpaceSettings, { controller: props.controller })),
              ),
              document.body,
            )
          : null,
      )
    }

    // Диагностические маяки: хост переносит их в logs/harness.log, поэтому путь
    // плагина читается без доступа к экрану.
    function trace(step, detail) {
      try {
        console.error(`[pds] ${step}${detail === undefined ? '' : ` ${detail}`}`)
      } catch {}
    }

    function isOpaqueBackground(computed) {
      if (computed.backgroundImage !== 'none') return true
      const color = computed.backgroundColor
      if (color === '' || color === 'transparent' || color === 'rgba(0, 0, 0, 0)') return false
      const match = /rgba?\(([^)]+)\)/u.exec(color)
      if (match === null) return true
      const parts = match[1].split(',').map((part) => Number.parseFloat(part.trim()))
      return parts.length < 4 || parts[3] > 0.02
    }

    // Список селекторов у официальной темы неполон для этой сборки интерфейса:
    // фон держит контейнер, который ни одним из них не ловится. Поэтому ищем
    // его сами — но только фон. Ни position, ни z-index чужим узлам не трогаем:
    // именно это раньше уводило интерфейс в пустоту.
    function clearOpaqueBackdrops(state) {
      const width = window.innerWidth
      const height = window.innerHeight
      const found = []
      const visit = (element, depth) => {
        if (depth > 4) return
        for (const child of element.children) {
          if (child === state.layer) continue
          const rect = child.getBoundingClientRect()
          if (rect.width >= width * 0.85 && rect.height >= height * 0.85) {
            if (isOpaqueBackground(window.getComputedStyle(child))) found.push(child)
          }
          visit(child, depth + 1)
        }
      }
      if (document.body !== null) visit(document.body, 0)
      for (const element of found) {
        if (state.remembered.has(element)) continue
        state.remembered.set(element, element.style.background)
        element.style.background = 'transparent'
      }
      return found.length
    }

    function apply(ctx) {
      trace('apply вызван', `слоты=${typeof ctx.slots}`)
      if (typeof document === 'undefined') return

      ctx.effect(() => {
        trace('эффект начат')
        const style = installStyle()
        const tokens = installTokens()
        const { layer, canvas } = installLayer()
        document.documentElement.setAttribute(THEME_ATTR, '')

        // Тема не имеет светлой схемы: космос всегда тёмный. Но хост в светлой
        // схеме подставляет светлый набор токенов и не ставит атрибут тёмной
        // схемы, поэтому всё, что тема не перекрыла своим списком (композер,
        // меню, диалоги), оставалось белым на тёмной сцене. Здесь тёмный набор
        // и атрибут возвращаются после каждой записи хоста: только так светлая
        // схема выглядит как космос, а не как белый лист со звёздами.
        let observer = null
        let scheduled = false
        let enforcing = false
        const forceTokens = () => {
          for (const target of [document.documentElement, document.body]) {
            for (const [name, value] of Object.entries(TOKENS)) target.style.setProperty(name, value)
          }
        }
        const enforce = () => {
          if (enforcing) return
          enforcing = true
          try {
            if (observer !== null) observer.disconnect()
            forceTokens()
            if (!document.body.hasAttribute('data-ds-dark-theme')) document.body.setAttribute('data-ds-dark-theme', '')
          } finally {
            if (observer !== null) {
              observer.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme', 'style'] })
            }
            enforcing = false
          }
        }
        const schedule = () => {
          if (scheduled) return
          scheduled = true
          window.requestAnimationFrame(() => {
            scheduled = false
            enforce()
          })
        }
        observer = new MutationObserver((records) => {
          if (enforcing) return
          for (const record of records) {
            if (record.type !== 'attributes') continue
            if (record.attributeName === 'data-ds-dark-theme' && !document.body.hasAttribute('data-ds-dark-theme')) {
              schedule()
              return
            }
            if (record.attributeName === 'style') {
              schedule()
              return
            }
          }
        })
        observer.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme', 'style'] })
        enforce()
        const stopEnforce = typeof ctx.on === 'function' ? ctx.on('theme/change', schedule) : () => {}

        space.canvas = canvas
        space.context = canvas.getContext('2d', { alpha: true })
        space.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
        space.resize()
        space.populate()
        trace('канвас готов', `${canvas.width}x${canvas.height} слойВDom=${layer.isConnected}`)

        // Подложки проходятся несколько раз: интерфейс дорисовывает их уже
        // после старта, когда первый проход ещё ничего не видел.
        const remembered = new Map()
        const state = { layer, remembered }
        const clearBackdrops = () => clearOpaqueBackdrops(state)
        clearBackdrops()
        const timers = [600, 2000, 5000, 12000].map((delay) => window.setTimeout(clearBackdrops, delay))

        const form = createHostSettingsForm(ctx, PLUGIN_ID)
        const controller = createSettingsController(form)
        const applySettings = () => {
          const value = controller.get().value
          space.options = value
          // Полосы кэша хранят туманности, значит галочка «звёзды» меняет их
          // содержимое. bandsStars здесь НЕ трогаем: renderBands сам увидит
          // расхождение с space.options.stars и пересоберёт полосы, а при
          // неизменных настройках выйдет немедленно.
          renderBands()
          // Потолок кадров живёт в движке, а не в настройках: пересчитываем
          // интервал из нормализованной частоты, чтобы движок не знал о схеме.
          space.frameInterval = frameIntervalFrom(value.fps)
          layer.toggleAttribute('data-disabled', value.enabled === false)
          layer.style.opacity = String(value.underlay === true ? value.intensity : value.intensity * 0.4)
          // Режим «под текстом» ставит слой на z-index: -1; режим по умолчанию
          // оставляет картину поверх, но с blend: screen — так её видно всегда.
          document.documentElement.toggleAttribute('data-pds-underlay', value.underlay === true)
          if (value.enabled === false) space.stop()
          else space.start()
        }
        applySettings()
        const unsubscribe = controller.subscribe(applySettings)
        trace('настройки получены', JSON.stringify(controller.get().value))

        const onPointerMove = (event) => {
          if (space.options.perturbation === false) return
          steerField(space.field, event.clientX, event.clientY, 0.016)
        }
        const onResize = () => {
          space.resize()
          clearBackdrops()
        }
        const onVisibility = () => {
          if (document.hidden) space.stop()
          else space.start()
        }
        window.addEventListener('pointermove', onPointerMove, { passive: true })
        window.addEventListener('resize', onResize, { passive: true })
        document.addEventListener('visibilitychange', onVisibility)

        // Пункт живёт в подвале левой панели, рядом с кнопкой настроек:
        // там штатный якорь с выпадающим окном, а `wide` сам решает, показывать
        // подпись или только иконку в свёрнутом виде.
        ctx.slots.inject('sidebar.footer.action', () =>
          ctx.slots.register(
            { name: 'sidebar.footer.action', id: 'poslanik-deep-space', inject: () => ({ controller }) },
            DeepSpaceAction,
          ),
        )
        trace('пункт левой панели зарегистрирован')

        // Мост к хосту включается последним: к этому моменту сцена уже
        // работает, и если канала не будет, тема просто останется спокойной.
        const stopBridge = bindSessionState(ctx)
        trace('мост состояния', state.connected ? 'отвечает' : `ждёт: ${state.reason ?? 'первый ответ'}`)

        return () => {
          space.stop()
          stopBridge()
          for (const timer of timers) window.clearTimeout(timer)
          for (const [element, previous] of remembered) element.style.background = previous
          unsubscribe()
          controller.destroy()
          form.destroy()
          window.removeEventListener('pointermove', onPointerMove)
          window.removeEventListener('resize', onResize)
          document.removeEventListener('visibilitychange', onVisibility)
          layer.remove()
          observer.disconnect()
          stopEnforce()
          if (document.documentElement.dataset.dsThemeSource === 'light' && document.body.hasAttribute('data-ds-dark-theme')) {
            document.body.removeAttribute('data-ds-dark-theme')
          }
          tokens.restore()
          style?.remove()
          document.documentElement.removeAttribute(THEME_ATTR)
        }
      }, 'poslanik-deep-space: stars, ships, comets, planets and pointer field')
    }

    return { inject: ['slots'], apply }
  },
})

    // @@theme-end dsh-poslanik-deep-space@@

    /** Панель: id строки левого меню и keyed-слота `main`. */
    const PANEL_ID = 'sovero-themes'
    /** Пространство имён переводов панели. */
    const NS = 'sovero-themes'
    /** Порядок строки: «Плагины» — 0, «Расписание» — 10, доска задач — 20. */
    const PANEL_ORDER = 25
    /** Ключ выбранного образа в localStorage. */
    const STORAGE_KEY = 'dsh-sovero-themes.active'

    // @@catalog-begin@@
    /**
     * Образы, найденные сборкой в репозитории. Массив пишет
     * `tools/build-client.mjs` из блока `dsh.theme` манифестов тем;
     * руками его править бессмысленно — перезапишется.
     */
    const SHIPPED = [
      {
        id: "dsh-theme-claude-code",
        version: "1.0.3",
        chips: ["#1b1a18","#262624","#d97757","#ece8de"],
        label: { ru: "Claude Code", en: "Claude Code" },
        summary: { ru: "Тёплый графит, коралловый акцент, светлая палитра цвета слоновой кости. Переключатель в «Настройках → Общие» управляет только этой темой.", en: "Warm graphite, a coral accent and an ivory light palette. The switch in Settings → General controls this theme only." },
      },
      {
        id: "dsh-ocean-theme",
        version: "1.0.2",
        chips: ["#08202e","#0d3247","#4fb8c9","#d8f1f4"],
        label: { ru: "Океан", en: "Ocean" },
        summary: { ru: "Живой океан: косяки рыбы, киты, акулы, медузы, кельп, кораллы и затонувший корабль; наведение мыши расходится рябью.", en: "A living ocean: fish schools, whales, sharks, jellyfish, kelp, corals and a shipwreck; the pointer breaks the surface into ripples." },
      },
      {
        id: "dsh-veil-of-ulgard",
        version: "1.3.1",
        chips: ["#101014","#1c1c22","#c9a227","#e8e3d8"],
        label: { ru: "Покров Ульгарда", en: "Veil of Ulgard" },
        summary: { ru: "Ночь над мёртвым городом: башни в три плана, луна за покровом, вороны и пепел; фонарь искателя идёт за курсором.", en: "A night over a dead city: towers in three planes, a veiled moon, ravens and ash; a seeker lantern follows the pointer." },
      },
      {
        id: "dsh-poslanik-deep-space",
        version: "1.5.2",
        chips: ["#05060f","#10122a","#7b6cff","#dfe3ff"],
        label: { ru: "Глубокий космос", en: "Deep space" },
        summary: { ru: "Звёзды, туманности, чёрные дыры, планеты и корабли со шлейфами; движение мыши возмущает пространство.", en: "Stars, nebulae, black holes, planets and ships with trails; pointer movement perturbs the space." },
      },
    ]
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
