/**
 * dsh-token-economizer — client half (settings page).
 *
 * DSH 0.3 has no client-side `settings` service: a plugin settings page is a
 * plain `settings.section` slot entry, and the host half of this plugin has no
 * editable configuration yet (the options are read from the plugin row config).
 * The page therefore reports what the host half actually does instead of
 * showing controls backed by a service that does not exist.
 */
window.__ModuleLoader__.load({
  id: 'dsh-token-economizer',
  factory: (require) => {
    const React = require('react')
    const { createElement: h } = React

    const SECTION_ID = 'token-economizer'

    function SettingsPanel() {
      return h('section', { style: { padding: 20, maxWidth: 720 } },
        h('h2', null, 'TokenEconomizer'),
        h('p', null, 'Experience-driven token cost control for DSH agents.'),
        h('p', null, 'Active in this build: per-session event accounting and per-repository facts, tool usage and failure patterns saved under ~/.tokeneconomizer/.'),
        h('p', { style: { color: 'var(--dsw-alias-label-secondary)' } }, 'Micro-skill injection, tool pruning and failure-loop intervention are not available on DSH 0.3 yet: their previous host hooks relied on an API that was removed, so they are switched off and have no editable options here.'),
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('settings.section', () =>
          ctx.slots.register(
            { name: 'settings.section', id: SECTION_ID, order: 95, label: 'TokenEconomizer' },
            SettingsPanel,
          )
        )
      },
    }
  },
})
