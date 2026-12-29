// Client half of dsh-shield: a native right-sidebar tab in the same visual
// language as dsh-camera-live. Plain browser JavaScript, no imports, no JSX;
// React comes from the DSH module table.
window.__ModuleLoader__.load({
  id: 'dsh-shield',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'dsh-shield'
    const TAB_ID = 'dsh-shield'
    const API = '/api/dsh-shield'
    const VERSION = '1.1.0'

    const RU = {
      trigger: 'Щит',
      title: 'Щит',
      guideDesc: 'Проверки путей, секретов и опасных команд, маскирование вывода.',
      loading: 'Загрузка…',
      active: 'Активен',
      inactive: 'Выключен',
      masterSwitch: 'Активен',
      refresh: 'Обновить',
      rulesTitle: 'ПРАВИЛА ЗАЩИТЫ',
      ruleOutsideTitle: 'Не выпускать за пределы папки проекта',
      ruleOutsideDesc: 'Блокирует пути C:\\Users\\…, ~/…, /… в файловых инструментах и shell.',
      ruleSecretsTitle: 'Блокировать секретные файлы (.env, ключи, SSH)',
      ruleSecretsDesc: 'Разрешает безопасные шаблоны вроде .env.example.',
      ruleCommandTitle: 'Блокировать опасные команды',
      ruleCommandDesc: 'Останавливает rm -rf /, Remove-Item -Recurse -Force, git push --force и curl | sh.',
      ruleMaskTitle: 'Скрывать API-ключи и токены в выводе',
      ruleMaskDesc: 'Маскирует sk-…, ghp_…, токены Telegram/AWS/Slack и пароли БД до отправки в облако.',
      whitelistTitle: 'ИСКЛЮЧЕНИЯ (БЕЛЫЙ СПИСОК)',
      whitelistPlaceholder: 'По одному пути или имени файла в строке',
      whitelistHint: 'Пути и имена файлов · до 200 строк',
      whitelistNote: 'Белый список не отключает правило опасных команд и маскирование.',
      save: 'Сохранить',
      saving: 'Сохранение…',
      saved: 'Сохранено',
      logTitle: 'ЖУРНАЛ ПЕРЕХВАТОВ',
      logEmpty: 'Пока чисто — ни одной попытки утечки или выхода за пределы папки.',
      logClear: 'Очистить',
      logClearing: 'Очистка…',
      logOutsideLabel: 'Вне папки',
      logSecretLabel: 'Секрет',
      logCommandLabel: 'Команда',
      logMaskLabel: 'Маскирование',
      offNote: 'Защита выключена: инструменты не проверяются, вывод не маскируется.',
      errTitle: 'Не получилось',
      errNetwork: 'Нет связи с DSH. Попробуйте ещё раз.',
      errGeneric: 'Не удалось выполнить действие. Попробуйте ещё раз.',
    }
    const EN = {
      trigger: 'Shield',
      title: 'Shield',
      guideDesc: 'Path, secret and dangerous-command checks plus output masking.',
      loading: 'Loading…',
      active: 'Active',
      inactive: 'Off',
      masterSwitch: 'Active',
      refresh: 'Refresh',
      rulesTitle: 'PROTECTION RULES',
      ruleOutsideTitle: 'Keep work inside the project folder',
      ruleOutsideDesc: 'Blocks paths C:\\Users\\…, ~/…, /… in file tools and shell.',
      ruleSecretsTitle: 'Block secret files (.env, keys, SSH)',
      ruleSecretsDesc: 'Allows safe templates such as .env.example.',
      ruleCommandTitle: 'Block dangerous commands',
      ruleCommandDesc: 'Stops rm -rf /, Remove-Item -Recurse -Force, git push --force and curl | sh.',
      ruleMaskTitle: 'Hide API keys and tokens in output',
      ruleMaskDesc: 'Masks sk-…, ghp_…, Telegram/AWS/Slack tokens and DB passwords before sending to the cloud.',
      whitelistTitle: 'EXCEPTIONS (ALLOWLIST)',
      whitelistPlaceholder: 'One path or file name per line',
      whitelistHint: 'Paths and file names · up to 200 lines',
      whitelistNote: 'The allowlist does not disable dangerous-command checks or masking.',
      save: 'Save',
      saving: 'Saving…',
      saved: 'Saved',
      logTitle: 'INTERCEPTION LOG',
      logEmpty: 'All clear — no leak attempts or escapes from the project folder yet.',
      logClear: 'Clear',
      logClearing: 'Clearing…',
      logOutsideLabel: 'Outside',
      logSecretLabel: 'Secret',
      logCommandLabel: 'Command',
      logMaskLabel: 'Masked',
      offNote: 'Protection is off: tools are not checked and output is not masked.',
      errTitle: 'Something went wrong',
      errNetwork: 'Lost connection to DSH. Try again.',
      errGeneric: 'The action could not be completed. Try again.',
    }
    const DICTS = { ru: RU, en: EN }
    const RULE_DEFS = [
      { key: 'blockOutside', title: 'ruleOutsideTitle', desc: 'ruleOutsideDesc' },
      { key: 'blockSecrets', title: 'ruleSecretsTitle', desc: 'ruleSecretsDesc' },
      { key: 'blockDangerous', title: 'ruleCommandTitle', desc: 'ruleCommandDesc' },
      { key: 'maskOutput', title: 'ruleMaskTitle', desc: 'ruleMaskDesc' },
    ]
    const KIND_KEYS = {
      outside: 'logOutsideLabel',
      secret: 'logSecretLabel',
      command: 'logCommandLabel',
      mask: 'logMaskLabel',
    }
    const POLL_MS = 3500
    const MAX_LOG_ROWS = 20

    const CSS = `.dsh-shield-rightPane{box-sizing:border-box;width:100%;height:100%;min-width:0;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;padding:8px;background:var(--dsw-alias-bg-base)}
.dsh-shield-panel{width:100%;max-width:100%;min-width:0;box-sizing:border-box;margin:0;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:0 1px 2px color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);overflow:hidden;font-size:13px;line-height:1.4;container-type:inline-size}
.dsh-shield-panel *,.dsh-shield-panel *::before,.dsh-shield-panel *::after{box-sizing:border-box}
.dsh-shield-panel button:focus-visible,.dsh-shield-panel textarea:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.dsh-shield-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);background:transparent}
.dsh-shield-heading{display:flex;align-items:center;gap:7px;font-weight:650;font-size:13px;min-width:0;white-space:nowrap}
.dsh-shield-heading svg{flex:0 0 auto;width:16px;height:16px;color:var(--dsw-alias-label-secondary)}
.dsh-shield-version{display:inline-flex;align-items:center;padding:0 6px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;font-size:10px;font-weight:600;line-height:1.6;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);white-space:nowrap;font-variant-numeric:tabular-nums}
.dsh-shield-headRight{display:flex;align-items:center;gap:5px;min-width:0}
.dsh-shield-chip{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-2);font-size:11px;font-weight:600;line-height:1.35;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.dsh-shield-chip::before{content:"";width:6px;height:6px;flex:0 0 auto;border-radius:50%;background:var(--dsw-alias-state-idle-primary)}
.dsh-shield-chip[data-tone="on"]{color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 55%,var(--dsw-alias-label-primary));border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 35%,var(--dsw-alias-border-l1))}
.dsh-shield-chip[data-tone="on"]::before{background:var(--dsw-alias-state-success-primary)}
.dsh-shield-iconbtn{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary);width:24px;height:24px;border-radius:6px;cursor:pointer;display:inline-grid;place-items:center;padding:0;flex:0 0 auto}
.dsh-shield-iconbtn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent));color:var(--dsw-alias-label-primary)}
.dsh-shield-iconbtn:disabled{opacity:.48;cursor:default}
.dsh-shield-body{padding:12px;display:flex;flex-direction:column;gap:10px}
.dsh-shield-section{display:flex;flex-direction:column;gap:6px;min-width:0}
.dsh-shield-sectionHead{display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0}
.dsh-shield-sectionTitle{margin:0;font-size:11px;font-weight:650;text-transform:uppercase;letter-spacing:.06em;color:var(--dsw-alias-label-secondary)}
.dsh-shield-card{background:transparent;border:0;border-radius:0;overflow:visible}
.dsh-shield-rule{display:flex;align-items:flex-start;gap:8px;padding:10px 0}
.dsh-shield-rule:first-child{padding-top:2px}
.dsh-shield-rule + .dsh-shield-rule{border-top:1px solid var(--dsw-alias-border-l1)}
.dsh-shield-ruleText{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:1px}
.dsh-shield-ruleTitle{font-size:12.5px;font-weight:600;line-height:1.35;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}
.dsh-shield-ruleDesc{font-size:11px;line-height:1.4;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.dsh-shield-switch{appearance:none;position:relative;flex:0 0 auto;width:32px;height:18px;margin:1px 0 0;padding:2px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-secondary) 24%,var(--dsw-alias-bg-layer-2));cursor:pointer;transition:background .16s ease,border-color .16s ease}
.dsh-shield-switch:hover:not(:disabled){border-color:var(--dsw-alias-border-l2)}
.dsh-shield-switch[data-on="1"]{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary)}
.dsh-shield-switch:disabled{opacity:.5;cursor:default}
.dsh-shield-switchKnob{display:block;width:12px;height:12px;border-radius:50%;background:var(--dsw-alias-label-primary-foreground,var(--dsw-alias-bg-layer-1));box-shadow:0 1px 2px color-mix(in srgb,var(--dsw-alias-label-primary) 25%,transparent);transform:translateX(0);transition:transform .16s ease}
.dsh-shield-switch[data-on="1"] .dsh-shield-switchKnob{transform:translateX(14px)}
.dsh-shield-whitelist{display:flex;flex-direction:column;gap:6px;min-width:0}
.dsh-shield-textarea{display:block;width:100%;min-height:72px;max-height:200px;resize:vertical;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);padding:8px 9px;font:11.5px/1.45 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;outline:none}
.dsh-shield-textarea::placeholder{color:var(--dsw-alias-label-secondary)}
.dsh-shield-textarea:disabled{opacity:.6}
.dsh-shield-saveRow{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.dsh-shield-saveActions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.dsh-shield-btn{appearance:none;min-height:30px;padding:0 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap}
.dsh-shield-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent))}
.dsh-shield-btn:disabled{opacity:.48;cursor:default}
.dsh-shield-btn.primary{background:var(--dsw-alias-button-primary-fill,var(--dsw-alias-brand-primary));border-color:transparent;color:var(--dsw-alias-label-primary-foreground,var(--dsw-alias-bg-base))}
.dsh-shield-btn.primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover,var(--dsw-alias-brand-primary))}
.dsh-shield-btn.ghost{min-height:24px;padding:0 6px;background:transparent;border-color:transparent;color:var(--dsw-alias-label-secondary);font-size:11px}
.dsh-shield-btn.ghost:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent));color:var(--dsw-alias-label-primary)}
.dsh-shield-muted{margin:0;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.45}
.dsh-shield-saved{color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 55%,var(--dsw-alias-label-primary));font-size:11px;font-weight:600}
.dsh-shield-logList{display:flex;flex-direction:column}
.dsh-shield-logItem{display:flex;flex-direction:column;gap:2px;padding:9px 0;min-width:0}
.dsh-shield-logItem:first-child{padding-top:2px}
.dsh-shield-logItem + .dsh-shield-logItem{border-top:1px solid var(--dsw-alias-border-l1)}
.dsh-shield-logMeta{display:flex;align-items:center;gap:5px;flex-wrap:wrap;min-width:0}
.dsh-shield-logTime{font:10.5px/1.4 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.dsh-shield-logTool{font:10.5px/1.4 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--dsw-alias-label-secondary);min-width:0;overflow-wrap:anywhere}
.dsh-shield-badge{display:inline-flex;align-items:center;padding:0 5px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1);font-size:10px;font-weight:650;line-height:1.5;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);white-space:nowrap}
.dsh-shield-badge[data-kind="outside"]{color:color-mix(in srgb,var(--dsw-alias-state-warn-label,var(--dsw-alias-state-warn-primary)) 55%,var(--dsw-alias-label-primary));border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 35%,var(--dsw-alias-border-l1))}
.dsh-shield-badge[data-kind="secret"],.dsh-shield-badge[data-kind="command"]{color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 55%,var(--dsw-alias-label-primary));border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 35%,var(--dsw-alias-border-l1))}
.dsh-shield-badge[data-kind="mask"]{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 35%,var(--dsw-alias-border-l1))}
.dsh-shield-logSummary{margin:0;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.4;overflow-wrap:anywhere}
.dsh-shield-logEmpty{padding:8px 0;margin:0}
.dsh-shield-error{display:flex;gap:6px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 42%,var(--dsw-alias-border-l1));border-radius:8px;padding:7px 9px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 7%,var(--dsw-alias-bg-layer-1));color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 55%,var(--dsw-alias-label-primary));font-size:11.5px;line-height:1.4}
.dsh-shield-error strong{flex:0 0 auto;font-weight:650}
.dsh-shield-off{margin:0;padding:10px 0 0;border:0;border-top:1px solid var(--dsw-alias-border-l1);border-radius:0;background:transparent;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.4}
@container (max-width:430px){.dsh-shield-rightPane{padding:6px}.dsh-shield-panel{border-radius:12px}.dsh-shield-head{gap:6px;padding:9px 10px}.dsh-shield-headRight{gap:4px}.dsh-shield-chip{padding:2px 6px;font-size:10.5px}.dsh-shield-body{padding:10px;gap:8px}.dsh-shield-rule{padding:8px 0;gap:7px}}
@container (max-width:330px){.dsh-shield-heading{font-size:12.5px}.dsh-shield-headRight .dsh-shield-chip{font-size:10px;padding:1px 5px}.dsh-shield-body{padding:10px;gap:8px}.dsh-shield-ruleTitle{font-size:12px}.dsh-shield-ruleDesc{font-size:10.5px}}
`

    function tr(t, key, vars) {
      let out = typeof t === 'function' ? t(key) : (RU[key] || key)
      if (out === undefined || out === null || out === key) out = RU[key] || key
      out = String(out)
      if (vars) for (const k of Object.keys(vars)) out = out.replace('{' + k + '}', String(vars[k]))
      return out
    }
    function createFallbackT(locale) {
      const id = String(locale || 'ru').slice(0, 2)
      const dict = DICTS[id] || RU
      return (key) => dict[key] || RU[key] || key
    }
    function currentLocale(ctx) {
      try {
        const snap = ctx && ctx.locale && typeof ctx.locale.getSnapshot === 'function' ? ctx.locale.getSnapshot() : null
        const id = snap && (snap.locale || snap.id || snap.active || snap.current)
        return typeof id === 'string' ? id.slice(0, 2) : 'ru'
      } catch { return 'ru' }
    }
    function clock(timestamp, locale) {
      try {
        const lang = String(locale || 'ru').slice(0, 2)
        const intlLocale = lang === 'ru' ? 'ru-RU' : lang === 'en' ? 'en-GB' : lang
        return new Intl.DateTimeFormat(intlLocale, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date(timestamp))
      } catch {
        try { return new Date(timestamp).toLocaleTimeString() } catch { return '' }
      }
    }
    function log(level, message, extra) {
      try { console[level]('dsh-shield: ' + message, extra === undefined ? '' : extra) } catch {}
    }
    function errorText(t, error) {
      if (!error) return ''
      if (typeof error.message === 'string' && error.message.trim()) return error.message
      if (error.code === 'network') return tr(t, 'errNetwork')
      return tr(t, 'errGeneric')
    }
    function parseWhitelist(text) {
      if (typeof text !== 'string') return []
      const out = []
      for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim()
        if (line) out.push(line)
      }
      return out
    }

    async function api(path, body) {
      const init = { method: body !== undefined ? 'POST' : 'GET', cache: 'no-store', headers: {} }
      if (body !== undefined) {
        init.headers['content-type'] = 'application/json'
        init.body = JSON.stringify(body)
      }
      let response
      try { response = await fetch(API + path, init) } catch { return { ok: false, error: { code: 'network', message: '' } } }
      let payload = null
      try { payload = await response.json() } catch {}
      if (payload && typeof payload === 'object' && typeof payload.ok === 'boolean') return payload
      return { ok: false, error: { code: response.status === 401 || response.status === 403 ? 'network' : 'generic', message: '' } }
    }

    let ctxGet = null
    let pendingShieldOpen = null

    // ── Icons ───────────────────────────────────────────────────────────────
    function ShieldIcon(props) {
      const size = props && props.size ? props.size : 16
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('path', { d: 'M12 3.2 19.4 6v6.2c0 4.4-2.8 7.5-7.4 9.4-4.6-1.9-7.4-5-7.4-9.4V6L12 3.2Z' }),
        h('path', { d: 'm8.7 11.8 2.2 2.2 4.5-4.8' }))
    }
    function RefreshIcon(props) {
      const size = props && props.size ? props.size : 16
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('path', { d: 'M20 11a8 8 0 0 0-14.6-3.6L4 9' }),
        h('path', { d: 'M4 4v5h5' }),
        h('path', { d: 'M4 13a8 8 0 0 0 14.6 3.6L20 15' }),
        h('path', { d: 'M20 20v-5h-5' }))
    }

    function Switch({ checked, onChange, disabled, label }) {
      return h('button', {
        type: 'button',
        role: 'switch',
        className: 'dsh-shield-switch',
        'aria-checked': checked ? 'true' : 'false',
        'aria-label': label,
        title: label,
        'data-on': checked ? '1' : '0',
        disabled: Boolean(disabled),
        onClick: () => { if (!disabled) onChange(!checked) },
      }, h('span', { className: 'dsh-shield-switchKnob', 'aria-hidden': 'true' }))
    }

    function SidebarTrigger({ t }) {
      return h(React.Fragment, null, h('style', null, CSS), h(ShieldIcon, { size: 18 }))
    }

    function MainBridge() {
      React.useEffect(() => {
        const layout = ctxGet?.('layout')
        const right = ctxGet?.('sidebarRight')
        try { layout?.selectPanel?.(null) }
        catch (error) { log('error', 'restore conversation panel failed', error) }

        if (pendingShieldOpen && pendingShieldOpen.timer !== null) clearTimeout(pendingShieldOpen.timer)
        const request = { timer: null, attempts: 0 }
        pendingShieldOpen = request
        const attempt = () => {
          if (pendingShieldOpen !== request) return
          try {
            const mountedSessionId = right?.mounted?.getSnapshot?.()
            if (!mountedSessionId) {
              if (++request.attempts < 30) request.timer = setTimeout(attempt, 80)
              else pendingShieldOpen = null
              return
            }
            let tab = (right.openTabs?.getSnapshot?.() || []).find((row) => row.sessionId === mountedSessionId && row.kind === TAB_ID)
            if (!tab) {
              right.openTab(TAB_ID)
              tab = (right.openTabs?.getSnapshot?.() || []).find((row) => row.sessionId === mountedSessionId && row.kind === TAB_ID)
            }
            if (!tab) {
              if (++request.attempts < 30) request.timer = setTimeout(attempt, 80)
              else pendingShieldOpen = null
              return
            }
            right.focus?.(tab.tabId)
            if (right.isExpanded && !right.isExpanded()) right.toggleExpanded?.()
            pendingShieldOpen = null
          } catch (error) {
            log('error', 'open shield pane failed', error)
            if (++request.attempts < 30) request.timer = setTimeout(attempt, 160)
            else pendingShieldOpen = null
          }
        }
        attempt()
        return () => {
          if (pendingShieldOpen === request) {
            if (request.timer !== null) clearTimeout(request.timer)
            pendingShieldOpen = null
          }
        }
      }, [])
      return null
    }

    function RightPane(props) {
      return h(React.Fragment, null, h('style', null, CSS), h(Widget, props))
    }

    function Widget(props) {
      let t = props && props.t
      if (typeof t !== 'function') t = createFallbackT('ru')
      const [state, setState] = React.useState(null)
      const [error, setError] = React.useState(null)
      const [busy, setBusy] = React.useState('')
      const [whitelistText, setWhitelistText] = React.useState('')
      const [dirty, setDirty] = React.useState(false)
      const [saved, setSaved] = React.useState(false)
      const aliveRef = React.useRef(true)
      const busyRef = React.useRef(false)
      const seqRef = React.useRef(0)
      const dirtyRef = React.useRef(false)

      const applyServerState = React.useCallback((next) => {
        if (!next || typeof next !== 'object' || !next.config || typeof next.config !== 'object') return
        const normalized = {
          version: typeof next.version === 'string' ? next.version : VERSION,
          config: next.config,
          log: Array.isArray(next.log) ? next.log : [],
        }
        setState(normalized)
        if (!dirtyRef.current) {
          const list = Array.isArray(normalized.config.whitelist) ? normalized.config.whitelist : []
          setWhitelistText(list.join('\n'))
        }
      }, [])

      React.useEffect(() => {
        let alive = true
        aliveRef.current = true
        let timer = 0
        const tick = async () => {
          if (!alive) return
          if (!busyRef.current) {
            const seq = ++seqRef.current
            let result
            try { result = await api('/state') } catch { result = { ok: false, error: { code: 'network', message: '' } } }
            if (!alive || seq !== seqRef.current) return
            if (result && result.ok && result.value) {
              applyServerState(result.value)
              setError(null)
            } else if (result && !result.ok) {
              setError(result.error || { code: 'generic', message: '' })
            }
          }
          if (!alive) return
          timer = setTimeout(tick, POLL_MS)
        }
        void tick()
        return () => {
          alive = false
          aliveRef.current = false
          clearTimeout(timer)
        }
      }, [applyServerState])

      async function runAction(tag, action) {
        if (busyRef.current) return
        busyRef.current = true
        seqRef.current += 1
        setBusy(tag)
        setError(null)
        try {
          let result
          try { result = await action() } catch { result = { ok: false, error: { code: 'network', message: '' } } }
          if (!aliveRef.current) return
          if (result && result.ok && result.value) {
            applyServerState(result.value)
            setError(null)
          } else if (result && !result.ok) {
            setError(result.error || { code: 'generic', message: '' })
          } else if (result && result.ok) {
            setError(null)
          }
        } finally {
          busyRef.current = false
          seqRef.current += 1
          if (aliveRef.current) setBusy('')
        }
      }

      function toggleRule(key, value) {
        if (busyRef.current) return
        void runAction(key, () => api('/config', { [key]: value }))
      }
      function refresh() {
        if (busyRef.current) return
        void runAction('refresh', () => api('/state'))
      }
      function clearLog() {
        if (busyRef.current) return
        void runAction('clear', () => api('/log/clear', {}))
      }
      function onWhitelistChange(event) {
        const value = event.target.value
        setWhitelistText(value)
        setSaved(false)
        const serverList = state && state.config && Array.isArray(state.config.whitelist) ? state.config.whitelist : []
        const serverText = serverList.join('\n')
        const changed = value !== serverText
        dirtyRef.current = changed
        setDirty(changed)
      }
      function saveWhitelist() {
        if (busyRef.current || !dirty) return
        const list = parseWhitelist(whitelistText)
        setSaved(false)
        void runAction('whitelist', async () => {
          const result = await api('/config', { whitelist: list })
          if (result && result.ok) {
            dirtyRef.current = false
            if (aliveRef.current) { setDirty(false); setSaved(true) }
          }
          return result
        })
      }

      const config = state && state.config && typeof state.config === 'object' ? state.config : null
      const logEntries = state && Array.isArray(state.log) ? state.log : []
      const enabled = Boolean(config && config.enabled === true)
      let locale = 'ru'
      try { locale = String(document.documentElement.lang || navigator.language || 'ru').slice(0, 2) } catch {}
      const statusText = !config ? tr(t, 'loading') : (enabled ? tr(t, 'active') : tr(t, 'inactive'))

      const content = []
      if (error) {
        content.push(h('div', { className: 'dsh-shield-error', role: 'alert', key: 'error' },
          h('strong', null, tr(t, 'errTitle') + ':'),
          h('span', null, errorText(t, error))))
      }
      if (!config) {
        content.push(h('p', { className: 'dsh-shield-muted', key: 'loading' }, tr(t, 'loading')))
      } else {
        if (!enabled) content.push(h('p', { className: 'dsh-shield-off', key: 'off' }, tr(t, 'offNote')))

        const ruleRows = RULE_DEFS.map((rule) => {
          const checked = Boolean(config[rule.key] === true)
          return h('div', { className: 'dsh-shield-rule', key: rule.key },
            h('div', { className: 'dsh-shield-ruleText' },
              h('span', { className: 'dsh-shield-ruleTitle' }, tr(t, rule.title)),
              h('span', { className: 'dsh-shield-ruleDesc' }, tr(t, rule.desc))),
            h(Switch, {
              checked,
              disabled: Boolean(busy),
              label: tr(t, rule.title),
              onChange: (value) => toggleRule(rule.key, value),
            }))
        })
        content.push(h('div', { className: 'dsh-shield-section', key: 'rules' },
          h('h3', { className: 'dsh-shield-sectionTitle' }, tr(t, 'rulesTitle')),
          h('div', { className: 'dsh-shield-card' }, ruleRows)))

        const savingWhitelist = busy === 'whitelist'
        content.push(h('div', { className: 'dsh-shield-section', key: 'whitelist' },
          h('h3', { className: 'dsh-shield-sectionTitle' }, tr(t, 'whitelistTitle')),
          h('textarea', {
            className: 'dsh-shield-textarea',
            'aria-label': tr(t, 'whitelistTitle'),
            placeholder: tr(t, 'whitelistPlaceholder'),
            spellCheck: false,
            rows: 4,
            value: whitelistText,
            disabled: savingWhitelist,
            onChange: onWhitelistChange,
          }),
          h('div', { className: 'dsh-shield-saveRow' },
            h('span', { className: 'dsh-shield-muted' }, tr(t, 'whitelistHint')),
            h('div', { className: 'dsh-shield-saveActions' },
              saved && !dirty ? h('span', { className: 'dsh-shield-saved', role: 'status', key: 'saved' }, tr(t, 'saved')) : null,
              h('button', {
                type: 'button',
                className: 'dsh-shield-btn primary',
                disabled: Boolean(busy) || !dirty,
                onClick: saveWhitelist,
              }, savingWhitelist ? tr(t, 'saving') : tr(t, 'save')))),
          h('p', { className: 'dsh-shield-muted' }, tr(t, 'whitelistNote'))))

        const logRows = logEntries.slice(0, MAX_LOG_ROWS).map((entry, index) => {
          if (!entry || typeof entry !== 'object') return null
          const kind = typeof entry.kind === 'string' ? entry.kind : 'command'
          return h('div', { className: 'dsh-shield-logItem', key: (entry.id || 'entry') + '-' + index },
            h('div', { className: 'dsh-shield-logMeta' },
              h('span', { className: 'dsh-shield-logTime' }, clock(entry.time, locale)),
              h('span', { className: 'dsh-shield-badge', 'data-kind': kind }, tr(t, KIND_KEYS[kind] || 'logCommandLabel')),
              entry.tool ? h('span', { className: 'dsh-shield-logTool' }, String(entry.tool)) : null),
            h('p', { className: 'dsh-shield-logSummary' }, typeof entry.summary === 'string' ? entry.summary : ''))
        }).filter(Boolean)
        const logHead = [h('h3', { className: 'dsh-shield-sectionTitle', key: 'title' }, tr(t, 'logTitle'))]
        if (logEntries.length > 0) {
          logHead.push(h('button', {
            type: 'button',
            className: 'dsh-shield-btn ghost',
            key: 'clear',
            disabled: Boolean(busy),
            onClick: clearLog,
          }, busy === 'clear' ? tr(t, 'logClearing') : tr(t, 'logClear')))
        }
        content.push(h('div', { className: 'dsh-shield-section', key: 'log' },
          h('div', { className: 'dsh-shield-sectionHead' }, logHead),
          h('div', { className: 'dsh-shield-card' },
            logRows.length > 0
              ? h('div', { className: 'dsh-shield-logList' }, logRows)
              : h('p', { className: 'dsh-shield-muted dsh-shield-logEmpty' }, tr(t, 'logEmpty')))))
      }

      return h('section', { className: 'dsh-shield-panel', 'aria-label': tr(t, 'title') },
        h('div', { className: 'dsh-shield-head' },
          h('div', { className: 'dsh-shield-heading' },
            h(ShieldIcon, { size: 16 }),
            h('span', null, tr(t, 'title')),
            h('span', { className: 'dsh-shield-version' }, 'v' + VERSION)),
          h('div', { className: 'dsh-shield-headRight' },
            h('span', { className: 'dsh-shield-chip', 'data-tone': enabled ? 'on' : 'off', role: 'status' }, statusText),
            h(Switch, {
              checked: enabled,
              disabled: Boolean(busy) || !config,
              label: tr(t, 'masterSwitch'),
              onChange: (value) => toggleRule('enabled', value),
            }),
            h('button', {
              type: 'button',
              className: 'dsh-shield-iconbtn',
              'aria-label': tr(t, 'refresh'),
              title: tr(t, 'refresh'),
              disabled: Boolean(busy) || !config,
              onClick: refresh,
            }, h(RefreshIcon, { size: 16 })))),
        h('div', { className: 'dsh-shield-body' }, content))
    }

    function installLocale(ctx) {
      let locale = null
      try { locale = ctx && typeof ctx.get === 'function' ? ctx.get('locale') : null } catch {}
      if (!locale || typeof locale.register !== 'function') return () => {}
      const disposers = []
      for (const id of Object.keys(DICTS)) {
        try {
          const dispose = locale.register(NS, id, DICTS[id])
          if (typeof dispose === 'function') disposers.push(dispose)
        } catch (error) { log('error', 'locale register failed', error) }
      }
      return () => { for (const dispose of disposers.reverse()) { try { dispose() } catch {} } }
    }

    return {
      inject: ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'],
      apply(ctx) {
        const getter = ctx && typeof ctx.get === 'function' ? ctx.get.bind(ctx) : null
        ctxGet = getter
        const disposeLocale = installLocale(ctx)
        const slots = getter ? getter('slots') : (ctx && ctx.slots)
        if (!slots || typeof slots.register !== 'function') {
          log('error', 'slots service unavailable')
          try { disposeLocale() } catch {}
          ctxGet = null
          return () => {}
        }
        const sidebar = getter ? getter('sidebarRight') : null
        const sidebarTabs = getter ? getter('sidebarRightTabs') : null
        const off = []
        let disposed = false
        const pushOff = (fn) => { if (typeof fn === 'function') off.push(fn) }
        const titleOf = (key, fallback) => () => {
          try { return createFallbackT(currentLocale(ctx))(key) } catch { return fallback }
        }
        try {
          pushOff(slots.inject('sidebar.panellist', () => slots.register({
            name: 'sidebar.panellist', id: TAB_ID, order: 104,
            label: titleOf('trigger', 'Щит'), locale: NS,
          }, SidebarTrigger)))
          pushOff(slots.inject('main', () => slots.register({ name: 'main', key: TAB_ID }, MainBridge)))
        } catch (error) { log('error', 'sidebar action registration failed', error) }
        try {
          if (typeof sidebar?.openTab === 'function' && typeof sidebarTabs?.register === 'function') {
            pushOff(sidebarTabs.register({
              id: TAB_ID,
              kind: TAB_ID,
              keepMounted: true,
              priority: 'extension',
              title: titleOf('title', 'Щит'),
              guide: [{
                id: TAB_ID,
                order: 44,
                title: titleOf('title', 'Щит'),
                description: titleOf('guideDesc', 'Проверки путей, секретов и опасных команд, маскирование вывода.'),
              }],
            }))
            pushOff(slots.inject('sidebar.right.pane.tab', () => slots.register({
              name: 'sidebar.right.pane.tab', key: TAB_ID,
              inject: (sessionId) => ({ sessionId, t: createFallbackT(currentLocale(ctx)) }),
            }, RightPane)))
          }
        } catch (error) { log('error', 'right pane registration failed', error) }

        const cleanup = () => {
          if (disposed) return
          disposed = true
          if (pendingShieldOpen && pendingShieldOpen.timer !== null) clearTimeout(pendingShieldOpen.timer)
          pendingShieldOpen = null
          for (const dispose of off.reverse()) { try { dispose() } catch {} }
          ctxGet = null
          try { disposeLocale() } catch {}
        }
        if (ctx && typeof ctx.effect === 'function') {
          try { ctx.effect(() => cleanup, 'dsh-shield: client UI') } catch {}
        }
        return cleanup
      },
    }
  },
})
