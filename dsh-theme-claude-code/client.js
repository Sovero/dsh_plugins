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

window.__ModuleLoader__.load({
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
