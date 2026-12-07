/**
 * dsh-token-economizer — client half (settings page).
 */
window.__ModuleLoader__.load({
  id: 'dsh-token-economizer',
  factory: (require) => {
    const React = require('react')
    const { createElement, useState, useEffect } = React

    const SECTION_ID = 'token-economizer'

    function SettingsPanel({ settings, locale }) {
      const [config, setConfig] = useState({})
      const [status, setStatus] = useState('')

      useEffect(() => {
        // Load current config
        settings.describe?.().then(docs => {
          const te = docs.find(d => d.ns === 'token-economizer')
          if (te) setConfig(te.values ?? {})
        })
      }, [settings])

      const updateSetting = async (key, value) => {
        try {
          await settings.update('token-economizer', { [key]: value })
          setConfig(c => ({ ...c, [key]: value }))
          setStatus(`Updated ${key}`)
          setTimeout(() => setStatus(''), 2000)
        } catch (e) {
          setStatus(`Error: ${e.message}`)
        }
      }

      const schema = [
        { key: 'microskills', label: 'Micro-skills', type: 'select', options: ['off', 'on', 'envfacts'], desc: 'Learn repo facts from sessions and inject at start' },
        { key: 'toolprune', label: 'Tool pruning', type: 'select', options: ['off', 'on', 'propose'], desc: 'Disable tools unused for many prompts/sessions' },
        { key: 'loopguard', label: 'Failure-loop guard', type: 'select', options: ['off', 'on'], desc: 'Detect repeated failures and nudge agent' },
        { key: 'microskills_propose_every', label: 'Propose facts every N sessions', type: 'number', min: 1, max: 20, desc: 'Frequency of fact proposal' },
        { key: 'toolprune_evidence', label: 'Unused prompts before prune', type: 'number', min: 1, max: 100, desc: 'Prompts a tool must go unused' },
        { key: 'toolprune_min_sessions', label: 'Min sessions for prune', type: 'number', min: 1, max: 10, desc: 'Sessions evidence must span' },
        { key: 'toolprune_sessions', label: 'Max sessions for prune', type: 'number', min: 1, max: 20, desc: 'Or this many sessions of any length' },
        { key: 'toolprune_quiet_minutes', label: 'Idle minutes before write', type: 'number', min: 1, max: 1440, desc: 'Idle time before writing deny list' },
        { key: 'loopguard_envelope_min_samples', label: 'Min turns before guard acts', type: 'number', min: 1, max: 50, desc: 'Turns needed to learn typical length' },
        { key: 'loopguard_judge_confidence', label: 'Judge confidence threshold', type: 'number', min: 0.1, max: 1, step: 0.05, desc: 'How sure judge must be' },
        { key: 'loopguard_nudges', label: 'Redirects per turn', type: 'number', min: 0, max: 5, desc: 'Max redirects before telling user' },
        { key: 'loopguard_backstop_mult', label: 'Backstop length multiplier', type: 'number', min: 1, max: 10, step: 0.1, desc: 'Turn length multiplier for forced redirect' },
      ]

      return createElement('section', { style: { padding: 20, maxWidth: 720 } },
        createElement('h2', null, 'TokenEconomizer'),
        createElement('p', null, 'Experience-driven token cost control: micro-skills, tool pruning, failure-loop intervention.'),
        status && createElement('div', { style: { padding: 8, background: 'var(--dsw-alias-state-success-bg, #e6f4ea)', borderRadius: 4, marginBottom: 16 } }, status),
        createElement('table', { style: { width: '100%', borderCollapse: 'collapse' } },
          createElement('thead', null,
            createElement('tr', null,
              createElement('th', { style: { textAlign: 'left', padding: '8 12', borderBottom: '1px solid var(--dsw-alias-border-l2)' } }, 'Setting'),
              createElement('th', { style: { textAlign: 'left', padding: '8 12', borderBottom: '1px solid var(--dsw-alias-border-l2)' } }, 'Value'),
              createElement('th', { style: { textAlign: 'left', padding: '8 12', borderBottom: '1px solid var(--dsw-alias-border-l2)' } }, 'Description'),
            )
          ),
          createElement('tbody', null,
            schema.map(s => createElement('tr', { key: s.key, style: { borderBottom: '1px solid var(--dsw-alias-border-l1)' } },
              createElement('td', { style: { padding: '12', fontWeight: 500 } }, s.label),
              createElement('td', { style: { padding: '12' } },
                s.type === 'select' ? createElement('select', {
                  value: config[s.key] ?? '',
                  onChange: e => updateSetting(s.key, e.target.value),
                  style: { padding: '4 8', borderRadius: 4, border: '1px solid var(--dsw-alias-border-l2)' }
                }, s.options.map(o => createElement('option', { key: o, value: o }, o))) :
                s.type === 'number' ? createElement('input', {
                  type: 'number',
                  value: config[s.key] ?? '',
                  onChange: e => updateSetting(s.key, Number(e.target.value) || 0),
                  min: s.min,
                  max: s.max,
                  step: s.step || 1,
                  style: { padding: '4 8', width: 80, borderRadius: 4, border: '1px solid var(--dsw-alias-border-l2)' }
                }) : null
              ),
              createElement('td', { style: { padding: '12', color: 'var(--dsw-alias-label-secondary)' } }, s.desc),
            ))
          )
        )
      )
    }

    return {
      inject: ['settings', 'locale'],
      apply(ctx) {
        ctx.slots?.inject?.('settings.section', () =>
          ctx.slots?.register?.(
            { name: 'settings.section', id: SECTION_ID, order: 95, label: 'TokenEconomizer' },
            () => React.createElement(SettingsPanel, { settings: ctx.settings, locale: ctx.locale })
          )
        )
      },
    }
  },
})