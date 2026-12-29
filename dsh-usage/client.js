// Client half of dsh-usage ("Расход"): a launcher in the left sidebar panel
// list and a native right-pane tab. Plain browser JavaScript, no imports and
// no JSX; React comes from the DSH module table. Design mirrors dsh-camera-live:
// same panel/head/body/card structure, theme tokens only (--dsw-alias-*).
window.__ModuleLoader__.load({
  id: 'dsh-usage',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'dsh-usage'
    const TAB_ID = 'dsh-usage'
    const API = '/api/dsh-usage'
    const VERSION_LABEL = 'v1.1.0'
    const CURRENCY_KEY = 'dsh-usage:currency'

    const RU = {
      trigger: 'Расход',
      title: 'Расход',
      guide: 'Учёт токенов DeepSeek, стоимость по UTC-тарифу и баланс API',
      loading: 'Загружаем данные…',
      errorTitle: 'Не получилось',
      retry: 'Повторить',
      empty: 'Пока нет вызовов DeepSeek',
      syncing: 'Синхронизация…',
      balanceTitle: 'Общий остаток',
      refreshBalance: 'Обновить баланс',
      balanceLoading: 'Обновляем баланс…',
      balanceUpdated: 'Обновлено в {time}',
      balanceStale: 'Последнее успешное обновление в {time}',
      balanceErrorGeneric: 'Не удалось обновить баланс.',
      balanceNoKey: 'Ключ DeepSeek API не найден. Сохраните ключ, чтобы видеть баланс.',
      balanceAuthError: 'DeepSeek отклонил ключ. Проверьте ключ DeepSeek API и сохраните его снова.',
      balanceNetworkError: 'Не удалось связаться с api.deepseek.com. Проверьте подключение к интернету.',
      balanceTimeoutError: 'Сервис баланса DeepSeek не ответил вовремя.',
      balancePayloadError: 'DeepSeek вернул неожиданный ответ. Попробуйте обновить баланс позже.',
      keyLabel: 'Ключ DeepSeek API',
      keyPlaceholder: 'DEEPSEEK_API_KEY',
      keySave: 'Сохранить ключ',
      keySaving: 'Сохраняем…',
      keyHint: 'Ключ хранится в хранилище учётных данных DSH и не показывается в интерфейсе.',
      keySaved: 'Ключ сохранён',
      rateUsd: 'Курс доллара',
      rateCny: 'Курс юаня',
      rateUsdUnit: '₽/$',
      rateCnyUnit: '₽/¥',
      ratesLabel: 'Курсы валют',
      rateUsdAria: 'Курс доллара — рублей за доллар',
      rateCnyAria: 'Курс юаня — рублей за юань',
      rateInvalid: 'Курс должен быть числом больше 0 и не больше 10 000.',
      tokensTitle: 'Токены',
      tokensTotal: 'Всего',
      tokensNewInput: 'Новые входные',
      tokensCache: 'Кэш',
      tokensOutput: 'Выходные',
      cacheHitAria: 'Доля попаданий в кэш: {percent}',
      tariffNow: 'Тариф сейчас · UTC',
      cheap: 'Дешёвое время',
      expensive: 'Дорогое время',
      callsLabel: 'Вызовов модели',
      currencyGroup: 'Валюта отображения',
      currencyUsd: 'Валюта',
      currencyRub: 'Рубли',
      priceNote: 'Цены DeepSeek API на {date}. Тариф вызова фиксируется при отправке запроса (UTC).',
      priceNoteNoDate: 'Тариф вызова фиксируется при отправке запроса (UTC).',
      pricesLine: 'За 1 млн токенов: вход {input}, кэш {cache}, выход {output}.',
      offline: 'Нет связи с плагином. Проверьте, что DSH запущен.',
      unknownError: 'Не удалось выполнить действие. Попробуйте ещё раз.',
      keyInvalid: 'Введите ключ DeepSeek API — одной строкой без пробелов.',
      keyUnavailable: 'Сервис учётных данных DSH недоступен: ключ сохранить нельзя.',
      keySaveFailed: 'Не удалось сохранить ключ в хранилище DSH. Попробуйте ещё раз.',
      payloadTooLarge: 'Слишком большой запрос.',
      badRequest: 'Некорректный запрос.',
    }
    const EN = {
      trigger: 'Usage',
      title: 'Usage',
      guide: 'DeepSeek token usage, UTC-tariff cost and API balance',
      loading: 'Loading…',
      errorTitle: 'Something went wrong',
      retry: 'Retry',
      empty: 'No DeepSeek calls yet',
      syncing: 'Syncing…',
      balanceTitle: 'Total balance',
      refreshBalance: 'Refresh balance',
      balanceLoading: 'Refreshing balance…',
      balanceUpdated: 'Updated at {time}',
      balanceStale: 'Last successful update at {time}',
      balanceErrorGeneric: 'Could not refresh the balance.',
      balanceNoKey: 'No DeepSeek API key found. Save a key to see your balance.',
      balanceAuthError: 'DeepSeek rejected the key. Check the DeepSeek API key and save it again.',
      balanceNetworkError: 'Could not reach api.deepseek.com. Check your internet connection.',
      balanceTimeoutError: 'The DeepSeek balance service did not respond in time.',
      balancePayloadError: 'DeepSeek returned an unexpected response. Try refreshing the balance later.',
      keyLabel: 'DeepSeek API key',
      keyPlaceholder: 'DEEPSEEK_API_KEY',
      keySave: 'Save key',
      keySaving: 'Saving…',
      keyHint: 'The key is stored in the DSH credential store and is never shown in the interface.',
      keySaved: 'Key saved',
      rateUsd: 'Dollar rate',
      rateCny: 'Yuan rate',
      rateUsdUnit: '₽/$',
      rateCnyUnit: '₽/¥',
      ratesLabel: 'Currency rates',
      rateUsdAria: 'Dollar rate — rubles per dollar',
      rateCnyAria: 'Yuan rate — rubles per yuan',
      rateInvalid: 'The rate must be a number greater than 0 and not greater than 10,000.',
      tokensTitle: 'Tokens',
      tokensTotal: 'Total',
      tokensNewInput: 'New input',
      tokensCache: 'Cache',
      tokensOutput: 'Output',
      cacheHitAria: 'Cache hit rate: {percent}',
      tariffNow: 'Tariff now · UTC',
      cheap: 'Off-peak time',
      expensive: 'Peak time',
      callsLabel: 'Model calls',
      currencyGroup: 'Display currency',
      currencyUsd: 'Currency',
      currencyRub: 'Rubles',
      priceNote: 'DeepSeek API prices as of {date}. Each call keeps the tariff fixed at request send time (UTC).',
      priceNoteNoDate: 'Each call keeps the tariff fixed at request send time (UTC).',
      pricesLine: 'Per 1M tokens: input {input}, cache {cache}, output {output}.',
      offline: 'Cannot reach the plugin. Make sure DSH is running.',
      unknownError: 'The action could not be completed. Try again.',
      keyInvalid: 'Enter the DeepSeek API key as one line without spaces.',
      keyUnavailable: 'The DSH credential service is unavailable: the key cannot be saved.',
      keySaveFailed: 'Could not save the key in the DSH credential store. Try again.',
      payloadTooLarge: 'The request is too large.',
      badRequest: 'Invalid request.',
    }
    const DICTS = { ru: RU, en: EN }
    const ERROR_KEYS = {
      network: 'offline',
      generic: 'unknownError',
      'bad-rates': 'rateInvalid',
      'bad-key': 'keyInvalid',
      'credentials-unavailable': 'keyUnavailable',
      'key-save-failed': 'keySaveFailed',
      'payload-too-large': 'payloadTooLarge',
      'bad-json': 'badRequest',
      'bad-body': 'badRequest',
      'bad-request': 'badRequest',
      'internal': 'unknownError',
      'not-found': 'unknownError',
      'method-not-allowed': 'unknownError',
    }
    const BALANCE_REASON_KEYS = {
      'no-key': 'balanceNoKey',
      auth: 'balanceAuthError',
      network: 'balanceNetworkError',
      timeout: 'balanceTimeoutError',
      payload: 'balancePayloadError',
    }

    const CSS = `.dsh-usage-rightPane{box-sizing:border-box;width:100%;height:100%;min-width:0;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;padding:8px;background:var(--dsw-alias-bg-base)}
.dsh-usage-panel,.dsh-usage-panel *,.dsh-usage-panel *::before,.dsh-usage-panel *::after{box-sizing:border-box}
.dsh-usage-panel{width:100%;max-width:100%;min-width:0;margin:0;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:0 1px 2px color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);overflow:hidden;font-size:13px;line-height:1.4;container-type:inline-size}
.dsh-usage-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);background:transparent}
.dsh-usage-heading{display:flex;align-items:center;gap:7px;font-weight:650;font-size:13px;min-width:0;white-space:nowrap}
.dsh-usage-heading svg{flex:0 0 auto;width:16px;height:16px;color:var(--dsw-alias-label-secondary)}
.dsh-usage-badge{display:inline-flex;align-items:center;padding:0 6px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-2);font-size:10px;font-weight:600;letter-spacing:.02em;line-height:1.6;color:var(--dsw-alias-label-secondary);white-space:nowrap;font-variant-numeric:tabular-nums}
.dsh-usage-headRight{display:flex;align-items:center;gap:6px;min-width:0}
.dsh-usage-chip{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-2);font-size:11px;font-weight:600;line-height:1.35;color:var(--dsw-alias-label-secondary);white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}
.dsh-usage-chip::before{content:"";width:6px;height:6px;flex:0 0 auto;border-radius:50%;background:var(--dsw-alias-state-idle-primary)}
.dsh-usage-chip[data-tone="cheap"]{color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 55%,var(--dsw-alias-label-primary));border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 35%,var(--dsw-alias-border-l1))}
.dsh-usage-chip[data-tone="cheap"]::before{background:var(--dsw-alias-state-success-primary)}
.dsh-usage-chip[data-tone="expensive"]{color:color-mix(in srgb,var(--dsw-alias-state-warn-label,var(--dsw-alias-state-warn-primary)) 55%,var(--dsw-alias-label-primary));border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 35%,var(--dsw-alias-border-l1))}
.dsh-usage-chip[data-tone="expensive"]::before{background:var(--dsw-alias-state-warn-primary)}
.dsh-usage-chip[data-tone="wait"]{color:color-mix(in srgb,var(--dsw-alias-state-warn-label,var(--dsw-alias-state-warn-primary)) 55%,var(--dsw-alias-label-primary))}
.dsh-usage-chip[data-tone="wait"]::before{background:var(--dsw-alias-state-warn-primary)}
.dsh-usage-iconbtn{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary);width:24px;height:24px;border-radius:6px;cursor:pointer;display:inline-grid;place-items:center;flex:0 0 auto;padding:0}
.dsh-usage-iconbtn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.dsh-usage-iconbtn:disabled{opacity:.55;cursor:default}
.dsh-usage-spin{animation:dsh-usage-spin 1s linear infinite}
@keyframes dsh-usage-spin{to{transform:rotate(360deg)}}
.dsh-usage-body{padding:12px;display:flex;flex-direction:column;gap:10px;min-width:0}
.dsh-usage-hero{display:flex;flex-direction:column;gap:1px;padding:0;min-width:0}
.dsh-usage-heroMain{font-size:27px;font-weight:700;line-height:1.12;letter-spacing:-.015em;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.dsh-usage-heroSub{font-size:11.5px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.dsh-usage-hint{margin:1px 0 0;font-size:11px;line-height:1.4;color:var(--dsw-alias-label-secondary)}
.dsh-usage-card{display:flex;flex-direction:column;gap:8px;min-width:0;background:transparent;border:0;border-top:1px solid var(--dsw-alias-border-l1);border-radius:0;padding:10px 0 0}
.dsh-usage-cardHead{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:22px}
.dsh-usage-title{margin:0;font-size:11px;font-weight:650;text-transform:uppercase;letter-spacing:.06em;line-height:1.4;color:var(--dsw-alias-label-secondary)}
.dsh-usage-meta{margin:0;font-size:11.5px;line-height:1.4;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.dsh-usage-meta[data-tone="warn"]{color:color-mix(in srgb,var(--dsw-alias-state-warn-label,var(--dsw-alias-state-warn-primary)) 55%,var(--dsw-alias-label-primary))}
.dsh-usage-meta[data-tone="error"]{color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 55%,var(--dsw-alias-label-primary))}
.dsh-usage-balanceAmounts{display:flex;align-items:baseline;flex-wrap:wrap;gap:1px 8px;min-width:0}
.dsh-usage-balanceMain{font-size:18px;font-weight:700;letter-spacing:-.01em;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.dsh-usage-balanceSub{font-size:11.5px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.dsh-usage-balanceMeta{display:flex;flex-direction:column;gap:2px;min-width:0}
.dsh-usage-keyForm{display:flex;flex-wrap:nowrap;gap:6px;align-items:stretch;min-width:0}
.dsh-usage-input{flex:1 1 140px;min-width:0;height:30px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);padding:0 8px;font:inherit;font-size:12px}
.dsh-usage-input::placeholder{color:var(--dsw-alias-label-secondary)}
.dsh-usage-input:disabled{opacity:.6}
.dsh-usage-btn{appearance:none;min-height:30px;padding:0 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap;flex:0 0 auto}
.dsh-usage-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.dsh-usage-btn:disabled{opacity:.48;cursor:default}
.dsh-usage-btn.primary{background:var(--dsw-alias-button-primary-fill,var(--dsw-alias-brand-primary));border-color:transparent;color:var(--dsw-alias-label-primary-foreground,var(--dsw-alias-bg-base))}
.dsh-usage-btn.primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover,var(--dsw-alias-brand-primary))}
.dsh-usage-rateRow{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}
.dsh-usage-rateRow+.dsh-usage-rateRow{padding-top:8px;border-top:1px solid var(--dsw-alias-border-l1)}
.dsh-usage-rateLabel{font-size:12px;color:var(--dsw-alias-label-secondary);min-width:0}
.dsh-usage-rateField{display:inline-flex;align-items:center;gap:5px;flex:0 0 auto;min-width:0}
.dsh-usage-rateUnit{font-size:11px;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.dsh-usage-rateInput{width:72px;height:28px;border-radius:7px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);padding:0 6px;font:inherit;font-size:12px;font-weight:600;text-align:right;font-variant-numeric:tabular-nums}
.dsh-usage-rateInput:disabled{opacity:.6}
.dsh-usage-bar{display:flex;width:100%;height:6px;border-radius:999px;overflow:hidden;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1)}
.dsh-usage-bar span{display:block;height:100%;min-width:0}
.dsh-usage-barInputNew{background:var(--dsw-alias-brand-primary)}
.dsh-usage-barCache{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 38%,transparent)}
.dsh-usage-barOutput{background:var(--dsw-alias-state-warn-primary)}
.dsh-usage-tokenRows{display:flex;flex-direction:column;gap:7px;min-width:0}
.dsh-usage-tokenRow{display:flex;align-items:baseline;justify-content:space-between;gap:8px;min-width:0}
.dsh-usage-tokenLabel{font-size:12px;color:var(--dsw-alias-label-secondary);min-width:0}
.dsh-usage-tokenValue{display:inline-flex;align-items:baseline;gap:6px;font-size:12.5px;font-weight:650;font-variant-numeric:tabular-nums;white-space:nowrap}
.dsh-usage-pill{display:inline-flex;align-items:center;padding:0 5px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:10px;font-weight:600;line-height:1.5;white-space:nowrap}
.dsh-usage-strip{display:flex;align-items:center;justify-content:space-between;gap:6px 10px;flex-wrap:wrap;min-width:0;padding:10px 0 0;border:0;border-top:1px solid var(--dsw-alias-border-l1);border-radius:0;background:transparent}
.dsh-usage-stripSide{display:flex;align-items:center;flex-wrap:wrap;gap:6px;min-width:0}
.dsh-usage-stripLabel{font-size:11px;font-weight:650;text-transform:uppercase;letter-spacing:.06em;line-height:1.4;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.dsh-usage-calls{font-size:11px;font-weight:650;text-transform:uppercase;letter-spacing:.06em;line-height:1.4;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;white-space:nowrap}
.dsh-usage-segmentWrap{display:flex;justify-content:center;min-width:0}
.dsh-usage-segment{display:grid;grid-template-columns:1fr 1fr;gap:2px;width:100%;max-width:220px;padding:2px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2)}
.dsh-usage-segBtn{appearance:none;min-height:26px;padding:0 10px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap}
.dsh-usage-segBtn:hover:not([aria-pressed="true"]){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.dsh-usage-segBtn[aria-pressed="true"]{background:var(--dsw-alias-button-primary-fill,var(--dsw-alias-brand-primary));color:var(--dsw-alias-label-primary-foreground,var(--dsw-alias-bg-base))}
.dsh-usage-foot{display:flex;flex-direction:column;gap:2px;min-width:0;padding:0}
.dsh-usage-error{display:flex;gap:6px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 42%,var(--dsw-alias-border-l1));border-radius:8px;padding:7px 9px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 7%,var(--dsw-alias-bg-layer-1));color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 55%,var(--dsw-alias-label-primary));font-size:11.5px;line-height:1.4;overflow-wrap:anywhere}
.dsh-usage-error strong{flex:0 0 auto;font-weight:650}
.dsh-usage-notice{margin:0;font-size:11px;color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 55%,var(--dsw-alias-label-primary))}
.dsh-usage-loading{display:flex;align-items:center;gap:6px;color:var(--dsw-alias-label-secondary);font-size:12px;padding:4px 0}
.dsh-usage-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.dsh-usage-panel button:focus-visible,.dsh-usage-panel input:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
@media (prefers-reduced-motion:reduce){.dsh-usage-spin{animation:none}}
@container (max-width:430px){.dsh-usage-rightPane{padding:6px}.dsh-usage-panel{border-radius:12px}.dsh-usage-head{gap:6px;padding:9px 10px}.dsh-usage-body{padding:10px;gap:8px}.dsh-usage-heroMain{font-size:24px}.dsh-usage-card{padding-top:8px;gap:7px}.dsh-usage-rateRow{flex-wrap:wrap;gap:4px}.dsh-usage-rateField{margin-left:auto}.dsh-usage-strip{align-items:flex-start;flex-direction:column}.dsh-usage-calls{white-space:normal}.dsh-usage-keyForm .dsh-usage-btn{padding:0 8px}.dsh-usage-headRight .dsh-usage-chip{max-width:140px}}
@container (max-width:330px){.dsh-usage-heading{font-size:12.5px}.dsh-usage-headRight .dsh-usage-chip{max-width:110px;font-size:10px;padding:2px 6px}.dsh-usage-heroMain{font-size:22px}.dsh-usage-heroSub{font-size:11px}.dsh-usage-foot{display:none}.dsh-usage-input{flex-basis:100px}.dsh-usage-rateInput{width:64px}.dsh-usage-btn{padding:0 8px}}
`

    // ── Helpers ──────────────────────────────────────────────────────────────
    const NBSP = '\u00A0'

    function tr(t, key, vars) {
      let out = typeof t === 'function' ? t(key) : (RU[key] || key)
      if (typeof out !== 'string' || out === key) out = RU[key] || key
      if (vars) for (const k of Object.keys(vars)) out = out.replace('{' + k + '}', String(vars[k]))
      return out
    }
    function createFallbackT(locale) {
      const dict = DICTS[locale] || RU
      return (key) => dict[key] || RU[key] || key
    }
    function currentLocale(ctx) {
      try {
        const locale = ctx && (ctx.locale || (typeof ctx.get === 'function' ? ctx.get('locale') : null))
        const snap = locale && typeof locale.getSnapshot === 'function'
          ? locale.getSnapshot()
          : locale && typeof locale.getLocale === 'function' ? locale.getLocale() : null
        const id = snap && (snap.active || snap.locale || snap.id || snap.current)
        return typeof id === 'string' ? id.slice(0, 2) : 'ru'
      } catch { return 'ru' }
    }
    function log(level, message) {
      try { console[level]('usage: ' + message) } catch { /* ignore */ }
    }

    function formatNumber(value, digits) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
      const d = typeof digits === 'number' && digits >= 0 && digits <= 12 ? digits : 2
      const negative = value < 0
      const fixed = Math.abs(value).toFixed(d)
      const dot = fixed.indexOf('.')
      const intPart = dot === -1 ? fixed : fixed.slice(0, dot)
      const fracPart = dot === -1 ? '' : fixed.slice(dot + 1)
      const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP)
      return (negative ? '−' : '') + grouped + (fracPart ? ',' + fracPart : '')
    }
    function formatRub(amountRub, digits) {
      if (typeof amountRub !== 'number' || !Number.isFinite(amountRub)) return '—'
      return (amountRub < 0 ? '−' : '') + formatNumber(Math.abs(amountRub), digits === undefined ? 2 : digits) + NBSP + '₽'
    }
    function formatUsd(amountUsd, digits) {
      if (typeof amountUsd !== 'number' || !Number.isFinite(amountUsd)) return '—'
      return (amountUsd < 0 ? '−' : '') + '$' + formatNumber(Math.abs(amountUsd), digits === undefined ? 4 : digits)
    }
    function formatPercent(value, digits) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
      return formatNumber(value, digits === undefined ? 1 : digits) + '%'
    }
    function formatTokens(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
      return formatNumber(Math.round(value), 0)
    }
    function formatRate(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return ''
      let text = formatNumber(value, 4)
      if (text.indexOf(',') >= 0) text = text.replace(/0+$/, '').replace(/,$/, '')
      return text
    }
    function parseRateInput(text) {
      const raw = String(text === undefined || text === null ? '' : text).trim().replace(',', '.')
      if (raw === '') return null
      const value = Number(raw)
      if (!Number.isFinite(value) || value <= 0 || value > 10000) return null
      return value
    }
    function clock(timestamp, locale) {
      try {
        const tag = String(locale || 'ru').slice(0, 2) === 'ru' ? 'ru-RU' : String(locale || 'en').slice(0, 2) === 'en' ? 'en-GB' : String(locale || 'ru').slice(0, 2) + '-' + String(locale || 'ru').slice(0, 2).toUpperCase()
        return new Intl.DateTimeFormat(tag, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(timestamp))
      } catch { return new Date(timestamp).toLocaleTimeString() }
    }

    // UTC tariff, same semantics as lib/pricing.js (client modules cannot import ESM).
    function tariffNow(date) {
      const d = date instanceof Date ? date : new Date(date)
      let expensive = false
      if (Number.isFinite(d.getTime())) {
        const day = d.getUTCDay()
        const minutes = d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60 + d.getUTCMilliseconds() / 60000
        expensive = day >= 1 && day <= 5 && ((minutes >= 60 && minutes < 240) || (minutes >= 360 && minutes < 600))
      }
      return expensive
        ? { kind: 'expensive', multiplier: 2, labelKey: 'expensive' }
        : { kind: 'cheap', multiplier: 0.5, labelKey: 'cheap' }
    }
    function readCurrencyMode() {
      try { return window.localStorage.getItem(CURRENCY_KEY) === 'usd' ? 'usd' : 'rub' } catch { return 'rub' }
    }
    function saveCurrencyMode(mode) {
      try { window.localStorage.setItem(CURRENCY_KEY, mode === 'usd' ? 'usd' : 'rub') } catch { /* storage may be blocked */ }
    }
    function errorText(t, error) {
      if (!error) return ''
      const key = typeof error.code === 'string' ? ERROR_KEYS[error.code] : undefined
      if (key) return tr(t, key)
      if (typeof error.message === 'string' && error.message.trim()) return error.message
      return tr(t, 'unknownError')
    }
    function balanceErrorText(t, balance) {
      const reason = balance && typeof balance.reason === 'string' ? balance.reason : ''
      const key = reason ? BALANCE_REASON_KEYS[reason] : undefined
      if (key) return tr(t, key)
      if (balance && typeof balance.error === 'string' && balance.error.trim()) return balance.error
      return tr(t, 'balanceErrorGeneric')
    }

    // ── Icons ────────────────────────────────────────────────────────────────
    function UsageIcon(props) {
      const size = props && props.size ? props.size : 16
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('path', { d: 'M4 8.5A2.5 2.5 0 0 1 6.5 6h9A2 2 0 0 1 17.5 8v.5' }),
        h('path', { d: 'M4 8.5v8A2.5 2.5 0 0 0 6.5 19h11a2.5 2.5 0 0 0 2.5-2.5v-5a2 2 0 0 0-2-2H6.5A2.5 2.5 0 0 1 4 8.5z' }),
        h('path', { d: 'M15.5 14.25h2.5' }))
    }
    function RefreshIcon(props) {
      const size = props && props.size ? props.size : 16
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true', className: props && props.spinning ? 'dsh-usage-spin' : undefined },
        h('path', { d: 'M20 11a8 8 0 0 0-14.6-4.2L4 8' }),
        h('path', { d: 'M4 4v4h4' }),
        h('path', { d: 'M4 13a8 8 0 0 0 14.6 4.2L20 16' }),
        h('path', { d: 'M20 20v-4h-4' }))
    }

    // ── HTTP ─────────────────────────────────────────────────────────────────
    async function api(path, body) {
      const init = { method: body !== undefined ? 'POST' : 'GET', cache: 'no-store', headers: {} }
      if (body !== undefined) {
        init.headers['Content-Type'] = 'application/json'
        init.body = JSON.stringify(body)
      }
      let response
      try { response = await fetch(API + path, init) } catch { return { ok: false, error: { code: 'network', message: '' } } }
      let payload = null
      try { payload = await response.json() } catch { /* non-JSON answer */ }
      if (payload && typeof payload === 'object' && typeof payload.ok === 'boolean') return payload
      return { ok: false, error: { code: 'generic', message: '' } }
    }

    let ctxGet = null
    let pendingOpen = null

    // ── Sidebar launcher + main bridge (mirrors dsh-camera-live) ─────────────
    function UsageLauncher() {
      return h(React.Fragment, null, h('style', null, CSS), h(UsageIcon, { size: 18 }))
    }

    function UsageMainBridge() {
      React.useEffect(() => {
        const layout = ctxGet ? ctxGet('layout') : null
        const right = ctxGet ? ctxGet('sidebarRight') : null
        // `null` is the host's reserved id for the Conversation main panel; the
        // right sidebar is mounted only while no global main panel is selected.
        try { if (layout && typeof layout.selectPanel === 'function') layout.selectPanel(null) }
        catch (error) { log('error', 'restore conversation panel failed') }

        if (pendingOpen && pendingOpen.timer !== null) clearTimeout(pendingOpen.timer)
        const request = { timer: null, attempts: 0 }
        pendingOpen = request
        const attempt = () => {
          if (pendingOpen !== request) return
          try {
            const mountedSessionId = right && right.mounted && typeof right.mounted.getSnapshot === 'function'
              ? right.mounted.getSnapshot()
              : null
            if (!mountedSessionId) {
              if (++request.attempts < 30) request.timer = setTimeout(attempt, 80)
              else pendingOpen = null
              return
            }
            const readTabs = () => {
              const rows = right.openTabs && typeof right.openTabs.getSnapshot === 'function' ? right.openTabs.getSnapshot() : []
              return Array.isArray(rows) ? rows : []
            }
            let tab = readTabs().find((row) => row && row.sessionId === mountedSessionId && row.kind === TAB_ID)
            if (!tab) {
              right.openTab(TAB_ID)
              tab = readTabs().find((row) => row && row.sessionId === mountedSessionId && row.kind === TAB_ID)
            }
            if (!tab) {
              if (++request.attempts < 30) request.timer = setTimeout(attempt, 80)
              else pendingOpen = null
              return
            }
            if (typeof right.focus === 'function') right.focus(tab.tabId)
            if (typeof right.isExpanded === 'function' && !right.isExpanded() && typeof right.toggleExpanded === 'function') right.toggleExpanded()
            pendingOpen = null
          } catch (error) {
            log('error', 'open usage pane failed')
            if (++request.attempts < 30) request.timer = setTimeout(attempt, 160)
            else pendingOpen = null
          }
        }
        attempt()
        return () => {
          if (pendingOpen === request) {
            if (request.timer !== null) clearTimeout(request.timer)
            pendingOpen = null
          }
        }
      }, [])
      return null
    }

    function UsageRightPane(props) {
      return h(React.Fragment, null,
        h('style', null, CSS),
        h('div', { className: 'dsh-usage-rightPane' }, h(UsagePanel, props)))
    }

    // ── Panel ────────────────────────────────────────────────────────────────
    function UsagePanel(props) {
      const t = props.t
      const [state, setState] = React.useState(null)
      const [loadError, setLoadError] = React.useState(null)
      const [actionError, setActionError] = React.useState(null)
      const [busy, setBusy] = React.useState('')
      const [keyInput, setKeyInput] = React.useState('')
      const [notice, setNotice] = React.useState('')
      const [ratesError, setRatesError] = React.useState('')
      const [rateDrafts, setRateDrafts] = React.useState({ usdRub: '', cnyRub: '' })
      const [currency, setCurrency] = React.useState(readCurrencyMode)
      const [now, setNow] = React.useState(Date.now())

      const mountedRef = React.useRef(true)
      const dirtyRef = React.useRef({ usdRub: false, cnyRub: false })
      const busyRef = React.useRef('')
      const rateDraftsRef = React.useRef({ usdRub: '', cnyRub: '' })
      const pendingRateRef = React.useRef(null)
      const noticeTimerRef = React.useRef(null)
      const pollRef = React.useRef({ syncing: false, balanceStatus: 'none' })

      const tariffInfo = tariffNow(now)
      const locale = (function () { try { return document.documentElement.lang || 'ru' } catch { return 'ru' } })()
      // busyRef is the synchronous lock; `busy` state mirrors it for disabled UI.
      rateDraftsRef.current = rateDrafts

      const syncing = Boolean(state && state.syncing)
      const balanceStatusRaw = state && state.balance && typeof state.balance.status === 'string' ? state.balance.status : 'none'
      const shouldPoll = syncing || balanceStatusRaw === 'loading'
      pollRef.current = { syncing, balanceStatus: balanceStatusRaw }

      function applyServerState(value) {
        if (!value || typeof value !== 'object') return
        if (mountedRef.current) setState(value)
        const rates = value.rates && typeof value.rates === 'object' ? value.rates : null
        if (!rates) return
        setRateDrafts((prev) => {
          const next = { usdRub: prev.usdRub, cnyRub: prev.cnyRub }
          let changed = false
          for (const field of ['usdRub', 'cnyRub']) {
            if (dirtyRef.current[field]) continue
            const formatted = formatRate(rates[field])
            if (next[field] !== formatted) { next[field] = formatted; changed = true }
          }
          return changed ? next : prev
        })
      }

      function showNotice(key) {
        if (!mountedRef.current) return
        setNotice(key)
        if (noticeTimerRef.current !== null) clearTimeout(noticeTimerRef.current)
        noticeTimerRef.current = setTimeout(() => {
          noticeTimerRef.current = null
          if (mountedRef.current) setNotice((current) => (current === key ? '' : current))
        }, 3000)
      }

      function releaseBusy() {
        busyRef.current = ''
        if (mountedRef.current) setBusy('')
        const nextField = pendingRateRef.current
        if (nextField !== null) {
          pendingRateRef.current = null
          if (dirtyRef.current[nextField]) {
            setTimeout(() => {
              if (mountedRef.current && !busyRef.current) void commitRate(nextField)
            }, 0)
          }
        }
      }

      async function loadInitial() {
        if (!mountedRef.current) return
        setLoadError(null)
        const result = await api('/state')
        if (!mountedRef.current) return
        if (result.ok && result.value) applyServerState(result.value)
        else setLoadError(result.error || { code: 'generic', message: '' })
      }

      async function refreshBalanceAction() {
        if (busyRef.current) return
        busyRef.current = 'refresh'
        setBusy('refresh')
        setActionError(null)
        try {
          const result = await api('/balance/refresh', {})
          if (!mountedRef.current) return
          if (!result.ok) { setActionError(result.error || { code: 'generic', message: '' }); return }
          applyServerState(result.value)
        } catch {
          if (mountedRef.current) setActionError({ code: 'generic', message: '' })
        } finally {
          releaseBusy()
        }
      }

      async function saveKeyAction(event) {
        if (event && typeof event.preventDefault === 'function') event.preventDefault()
        if (busyRef.current) return
        const key = keyInput.trim()
        if (!key) { setActionError({ code: 'bad-key', message: '' }); return }
        busyRef.current = 'key'
        setBusy('key')
        setActionError(null)
        setNotice('')
        try {
          const result = await api('/key', { key })
          if (!mountedRef.current) return
          if (!result.ok) { setActionError(result.error || { code: 'generic', message: '' }); return }
          setKeyInput('')
          applyServerState(result.value)
          showNotice('keySaved')
        } catch {
          if (mountedRef.current) setActionError({ code: 'generic', message: '' })
        } finally {
          releaseBusy()
        }
      }

      async function commitRate(field) {
        if (busyRef.current) { pendingRateRef.current = field; return }
        if (!dirtyRef.current[field]) return
        const value = parseRateInput(rateDraftsRef.current[field])
        if (value === null) {
          setRatesError(tr(t, 'rateInvalid'))
          return
        }
        busyRef.current = 'rate-' + field
        setBusy('rate-' + field)
        setRatesError('')
        setActionError(null)
        try {
          const result = await api('/rates', { [field]: value })
          if (mountedRef.current && result.ok && result.value) {
            dirtyRef.current[field] = false
            applyServerState(result.value)
          } else if (result.error && result.error.code === 'bad-rates') {
            if (mountedRef.current) setRatesError(tr(t, 'rateInvalid'))
          } else if (mountedRef.current) {
            setActionError(result.error || { code: 'generic', message: '' })
          }
        } catch {
          if (mountedRef.current) setActionError({ code: 'generic', message: '' })
        } finally {
          releaseBusy()
        }
      }

      function onRateChange(field, text) {
        dirtyRef.current[field] = true
        rateDraftsRef.current = { ...rateDraftsRef.current, [field]: text }
        setRateDrafts((prev) => ({ ...prev, [field]: text }))
        if (ratesError) setRatesError('')
      }
      function onRateBlur(field) {
        if (!dirtyRef.current[field]) return
        if (busyRef.current) { pendingRateRef.current = field; return }
        void commitRate(field)
      }
      function onRateKeyDown(event, field) {
        if (!event || event.key !== 'Enter') return
        if (event.nativeEvent && event.nativeEvent.isComposing) return
        if (typeof event.preventDefault === 'function') event.preventDefault()
        if (!dirtyRef.current[field]) return
        if (busyRef.current) { pendingRateRef.current = field; return }
        void commitRate(field)
      }
      function setCurrencyMode(mode) {
        const next = mode === 'usd' ? 'usd' : 'rub'
        setCurrency(next)
        saveCurrencyMode(next)
      }

      // Initial load + cleanup of the mounted flag.
      React.useEffect(() => {
        mountedRef.current = true
        void loadInitial()
        return () => {
          mountedRef.current = false
          if (noticeTimerRef.current !== null) { clearTimeout(noticeTimerRef.current); noticeTimerRef.current = null }
        }
      }, [])

      // Tick the tariff chip; it only changes at UTC window boundaries.
      React.useEffect(() => {
        const id = setInterval(() => { if (mountedRef.current) setNow(Date.now()) }, 1000)
        return () => clearInterval(id)
      }, [])

      // Poll /state every 2 s while history is syncing, and every 1.2 s while
      // the first balance refresh is in flight.
      React.useEffect(() => {
        if (!shouldPoll) return undefined
        let alive = true
        let timer = 0
        async function tick() {
          if (!alive) return
          const cur = pollRef.current
          if (!cur.syncing && cur.balanceStatus !== 'loading') return
          const delay = cur.balanceStatus === 'loading' && !cur.syncing ? 1200 : 2000
          timer = setTimeout(async () => {
            if (!alive) return
            const result = await api('/state')
            if (alive && result.ok && result.value) applyServerState(result.value)
            if (alive) await tick()
          }, delay)
        }
        void tick()
        return () => { alive = false; clearTimeout(timer) }
      }, [shouldPoll])

      // ── Derived display values ────────────────────────────────────────────
      const totals = state && state.totals && typeof state.totals === 'object' ? state.totals : null
      const rates = state && state.rates && typeof state.rates === 'object' ? state.rates : null
      const prices = state && state.prices && typeof state.prices === 'object' ? state.prices : null
      const balance = state && state.balance && typeof state.balance === 'object' ? state.balance : { status: 'none' }
      const currencyMode = currency === 'usd' ? 'usd' : 'rub'

      const children = []
      const visibleError = actionError || loadError
      if (visibleError) {
        children.push(h('div', { className: 'dsh-usage-error', role: 'alert', key: 'error' },
          h('strong', null, tr(t, 'errorTitle') + ':'),
          h('span', null, errorText(t, visibleError))))
      }

      if (!state || !totals || !rates) {
        children.push(h('div', { className: 'dsh-usage-loading', key: 'loading', 'aria-busy': 'true' },
          h(UsageIcon, { size: 16 }),
          h('span', null, tr(t, 'loading'))))
        if (loadError) {
          children.push(h('div', { className: 'dsh-usage-row', key: 'retry' },
            h('button', { type: 'button', className: 'dsh-usage-btn', onClick: () => { void loadInitial() } }, tr(t, 'retry'))))
        }
      } else {
        const calls = Number(totals.calls) || 0
        const usd = Number(totals.usd) || 0
        const rub = Number(totals.rub) || 0
        const tokens = totals.tokens && typeof totals.tokens === 'object'
          ? totals.tokens
          : { total: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, newInput: 0 }
        const cacheHitRate = Number(totals.cacheHitRate) || 0
        const heroMain = currencyMode === 'usd' ? formatUsd(usd, 4) : formatRub(rub, 2)
        const heroSub = currencyMode === 'usd' ? formatRub(rub, 2) : formatUsd(usd, 4)

        // 1. Big amount in the chosen currency.
        children.push(h('div', { className: 'dsh-usage-hero', key: 'hero' },
          h('div', { className: 'dsh-usage-heroMain' }, heroMain),
          h('div', { className: 'dsh-usage-heroSub' }, heroSub),
          calls === 0 ? h('p', { className: 'dsh-usage-hint' }, tr(t, 'empty')) : null))

        // 2. Balance card.
        const balanceHasAmounts = typeof balance.usd === 'number' && Number.isFinite(balance.usd)
          && typeof balance.rub === 'number' && Number.isFinite(balance.rub)
        const balanceStatus = typeof balance.status === 'string' ? balance.status : 'none'
        const balanceMeta = []
        if (balanceStatus === 'loading' || balanceStatus === 'none') {
          balanceMeta.push(h('p', { className: 'dsh-usage-meta', key: 'meta' }, tr(t, 'balanceLoading')))
        } else if (balanceStatus === 'ok') {
          if (balanceHasAmounts && typeof balance.updatedAt === 'number') {
            balanceMeta.push(h('p', { className: 'dsh-usage-meta', key: 'meta' }, tr(t, 'balanceUpdated', { time: clock(balance.updatedAt, locale) })))
          } else {
            balanceMeta.push(h('p', { className: 'dsh-usage-meta', key: 'meta', 'data-tone': 'warn' }, tr(t, 'balanceErrorGeneric')))
          }
        } else if (balanceStatus === 'unavailable') {
          if (balanceHasAmounts && typeof balance.updatedAt === 'number') {
            balanceMeta.push(h('p', { className: 'dsh-usage-meta', key: 'meta' }, tr(t, 'balanceStale', { time: clock(balance.updatedAt, locale) })))
          }
          balanceMeta.push(h('p', { className: 'dsh-usage-meta', key: 'err', 'data-tone': 'warn' }, balanceErrorText(t, balance)))
        } else {
          if (balanceHasAmounts && typeof balance.updatedAt === 'number') {
            balanceMeta.push(h('p', { className: 'dsh-usage-meta', key: 'meta' }, tr(t, 'balanceStale', { time: clock(balance.updatedAt, locale) })))
          }
          balanceMeta.push(h('p', { className: 'dsh-usage-meta', key: 'err', 'data-tone': 'error' }, balanceErrorText(t, balance)))
        }
        children.push(h('div', { className: 'dsh-usage-card dsh-usage-balance', key: 'balance', 'data-status': balanceStatus },
          h('div', { className: 'dsh-usage-cardHead' },
            h('h3', { className: 'dsh-usage-title' }, tr(t, 'balanceTitle')),
            h('button', {
              type: 'button', className: 'dsh-usage-iconbtn',
              'aria-label': tr(t, 'refreshBalance'), title: tr(t, 'refreshBalance'),
              disabled: busy === 'refresh',
              onClick: () => { void refreshBalanceAction() },
            }, h(RefreshIcon, { size: 16, spinning: busy === 'refresh' || balanceStatus === 'loading' }))),
          balanceHasAmounts
            ? h('div', { className: 'dsh-usage-balanceAmounts' },
                h('span', { className: 'dsh-usage-balanceMain' }, formatRub(balance.rub, 2)),
                h('span', { className: 'dsh-usage-balanceSub' }, formatUsd(balance.usd, 4)))
            : null,
          balanceMeta.length > 0 ? h('div', { className: 'dsh-usage-balanceMeta' }, balanceMeta) : null))

        if (notice === 'keySaved') {
          children.push(h('p', { className: 'dsh-usage-notice', role: 'status', key: 'notice' }, tr(t, 'keySaved')))
        }

        // 3. API key form — only when there is no key or authorization failed.
        const needKey = balanceStatus === 'unavailable' || (balanceStatus === 'error' && balance.reason === 'auth')
        if (needKey) {
          children.push(h('form', { className: 'dsh-usage-keyForm', key: 'keyForm', onSubmit: saveKeyAction, noValidate: true },
            h('input', {
              type: 'password', className: 'dsh-usage-input', name: 'deepseek-api-key',
              value: keyInput, placeholder: tr(t, 'keyPlaceholder'), 'aria-label': tr(t, 'keyLabel'),
              autoComplete: 'off', autoCapitalize: 'off', spellCheck: false, maxLength: 512,
              disabled: busy === 'key',
              onChange: (event) => setKeyInput(event.target.value),
            }),
            h('button', { type: 'submit', className: 'dsh-usage-btn primary', disabled: busy === 'key' || keyInput.trim() === '' },
              busy === 'key' ? tr(t, 'keySaving') : tr(t, 'keySave'))))
          children.push(h('p', { className: 'dsh-usage-meta', key: 'keyHint' }, tr(t, 'keyHint')))
        }

        // 4. Editable rates.
        const rateFields = [
          { field: 'usdRub', label: 'rateUsd', unit: 'rateUsdUnit', aria: 'rateUsdAria' },
          { field: 'cnyRub', label: 'rateCny', unit: 'rateCnyUnit', aria: 'rateCnyAria' },
        ]
        children.push(h('div', { className: 'dsh-usage-card dsh-usage-rates', key: 'rates', role: 'group', 'aria-label': tr(t, 'ratesLabel') },
          rateFields.map(({ field, label, unit, aria }) => h('div', { className: 'dsh-usage-rateRow', key: field },
            h('label', { className: 'dsh-usage-rateLabel', htmlFor: 'dsh-usage-rate-' + field }, tr(t, label)),
            h('div', { className: 'dsh-usage-rateField' },
              h('span', { className: 'dsh-usage-rateUnit', 'aria-hidden': 'true' }, tr(t, unit)),
              h('input', {
                id: 'dsh-usage-rate-' + field, type: 'text', className: 'dsh-usage-rateInput',
                inputMode: 'decimal', autoComplete: 'off', spellCheck: false, maxLength: 12,
                value: rateDrafts[field],
                'aria-label': tr(t, aria),
                disabled: busy === 'rate-' + field,
                onChange: (event) => onRateChange(field, event.target.value),
                onBlur: () => onRateBlur(field),
                onKeyDown: (event) => onRateKeyDown(event, field),
              })))),
          ratesError ? h('p', { className: 'dsh-usage-meta', 'data-tone': 'error', role: 'alert', key: 'ratesError' }, ratesError) : null))

        // 5. Tokens.
        const tokenTotal = Number(tokens.total) || 0
        const newInput = Number(tokens.newInput) || 0
        const cacheRead = Number(tokens.cacheRead) || 0
        const output = Number(tokens.output) || 0
        const barSegments = []
        if (tokenTotal > 0) {
          if (newInput > 0) barSegments.push(h('span', { key: 'in', className: 'dsh-usage-barInputNew', style: { width: (newInput / tokenTotal * 100) + '%' } }))
          if (cacheRead > 0) barSegments.push(h('span', { key: 'cache', className: 'dsh-usage-barCache', style: { width: (cacheRead / tokenTotal * 100) + '%' } }))
          if (output > 0) barSegments.push(h('span', { key: 'out', className: 'dsh-usage-barOutput', style: { width: (output / tokenTotal * 100) + '%' } }))
        }
        const cachePercent = formatPercent(cacheHitRate)
        children.push(h('div', { className: 'dsh-usage-card dsh-usage-tokens', key: 'tokens' },
          h('h3', { className: 'dsh-usage-title' }, tr(t, 'tokensTitle')),
          tokenTotal > 0 ? h('div', { className: 'dsh-usage-bar', 'aria-hidden': 'true' }, barSegments) : null,
          h('div', { className: 'dsh-usage-tokenRows' },
            h('div', { className: 'dsh-usage-tokenRow' },
              h('span', { className: 'dsh-usage-tokenLabel' }, tr(t, 'tokensTotal')),
              h('span', { className: 'dsh-usage-tokenValue' }, formatTokens(tokenTotal))),
            h('div', { className: 'dsh-usage-tokenRow' },
              h('span', { className: 'dsh-usage-tokenLabel' }, tr(t, 'tokensNewInput')),
              h('span', { className: 'dsh-usage-tokenValue' }, formatTokens(newInput))),
            h('div', { className: 'dsh-usage-tokenRow' },
              h('span', { className: 'dsh-usage-tokenLabel' }, tr(t, 'tokensCache')),
              h('span', { className: 'dsh-usage-tokenValue' }, formatTokens(cacheRead),
                h('span', { className: 'dsh-usage-pill', title: tr(t, 'cacheHitAria', { percent: cachePercent }), 'aria-label': tr(t, 'cacheHitAria', { percent: cachePercent }) }, cachePercent))),
            h('div', { className: 'dsh-usage-tokenRow' },
              h('span', { className: 'dsh-usage-tokenLabel' }, tr(t, 'tokensOutput')),
              h('span', { className: 'dsh-usage-tokenValue' }, formatTokens(output))))))

        // 6. Current tariff + real call count.
        const cheapNow = tariffInfo.kind === 'cheap'
        const tariffText = tr(t, cheapNow ? 'cheap' : 'expensive') + ' · ×' + (cheapNow ? '0.5' : '2')
        children.push(h('div', { className: 'dsh-usage-strip', key: 'tariff' },
          h('div', { className: 'dsh-usage-stripSide' },
            h('span', { className: 'dsh-usage-stripLabel' }, tr(t, 'tariffNow')),
            h('span', { className: 'dsh-usage-chip', 'data-tone': cheapNow ? 'cheap' : 'expensive', role: 'status' }, tariffText)),
          h('span', { className: 'dsh-usage-calls' }, tr(t, 'callsLabel') + ' ' + formatNumber(calls, 0))))

        // 7. Currency segment.
        children.push(h('div', { className: 'dsh-usage-segmentWrap', key: 'currency' },
          h('div', { className: 'dsh-usage-segment', role: 'group', 'aria-label': tr(t, 'currencyGroup') },
            h('button', { type: 'button', className: 'dsh-usage-segBtn', 'aria-pressed': currencyMode === 'usd', onClick: () => setCurrencyMode('usd') }, tr(t, 'currencyUsd')),
            h('button', { type: 'button', className: 'dsh-usage-segBtn', 'aria-pressed': currencyMode === 'rub', onClick: () => setCurrencyMode('rub') }, tr(t, 'currencyRub')))))

        // 8. Footnote: price date + fixed-tariff rule + configured base prices.
        const priceNote = prices && typeof prices.priceNote === 'string' && prices.priceNote ? prices.priceNote : ''
        const priceLine = prices
          ? tr(t, 'pricesLine', {
              input: formatUsd(Number(prices.inputUsd) || 0, 2),
              cache: formatUsd(Number(prices.cacheReadUsd) || 0, 3),
              output: formatUsd(Number(prices.outputUsd) || 0, 2),
            })
          : ''
        children.push(h('div', { className: 'dsh-usage-foot', key: 'foot' },
          h('p', { className: 'dsh-usage-meta' }, priceNote ? tr(t, 'priceNote', { date: priceNote }) : tr(t, 'priceNoteNoDate')),
          priceLine ? h('p', { className: 'dsh-usage-meta' }, priceLine) : null))
      }

      return h(React.Fragment, null,
        h('style', null, CSS),
        h('section', {
          className: 'dsh-usage-panel',
          'aria-label': tr(t, 'title'),
          'aria-busy': state ? undefined : 'true',
          'data-syncing': syncing ? '1' : '0',
        },
          h('div', { className: 'dsh-usage-head' },
            h('div', { className: 'dsh-usage-heading' },
              h(UsageIcon, { size: 16 }),
              h('span', null, tr(t, 'title')),
              h('span', { className: 'dsh-usage-badge' }, VERSION_LABEL)),
            h('div', { className: 'dsh-usage-headRight' },
              syncing ? h('span', { className: 'dsh-usage-chip', 'data-tone': 'wait', role: 'status' }, tr(t, 'syncing')) : null)),
          h('div', { className: 'dsh-usage-body' }, children)))
    }

    // ── Registration ─────────────────────────────────────────────────────────
    function installLocale(ctx) {
      const locale = ctx && (ctx.locale || (typeof ctx.get === 'function' ? ctx.get('locale') : null))
      if (!locale || typeof locale.register !== 'function') return () => {}
      const disposers = []
      for (const id of ['ru', 'en']) {
        try {
          const dispose = locale.register(NS, id, DICTS[id])
          if (typeof dispose === 'function') disposers.push(dispose)
        } catch (error) { log('error', 'locale register failed') }
      }
      return () => { for (const dispose of disposers.reverse()) { try { dispose() } catch { /* ignore */ } } }
    }

    return {
      inject: ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'],
      apply(ctx) {
        ctxGet = typeof ctx.get === 'function' ? ctx.get.bind(ctx) : null
        const disposeLocale = installLocale(ctx)
        const slots = ctxGet ? ctxGet('slots') : ctx.slots
        if (!slots) {
          log('error', 'slots service unavailable')
          ctxGet = null
          disposeLocale()
          return
        }
        const sidebar = ctxGet ? ctxGet('sidebarRight') : null
        const sidebarTabs = ctxGet ? ctxGet('sidebarRightTabs') : null
        const off = []
        const disposers = []
        try {
          off.push(slots.inject('sidebar.panellist', () => slots.register({
            name: 'sidebar.panellist', id: TAB_ID, order: 102,
            label: () => { try { return createFallbackT(currentLocale(ctx))('trigger') } catch { return 'Расход' } },
            locale: NS,
          }, UsageLauncher)))
          off.push(slots.inject('main', () => slots.register({ name: 'main', key: TAB_ID }, UsageMainBridge)))
        } catch (error) { log('error', 'sidebar action registration failed') }

        try {
          if (sidebar && typeof sidebar.openTab === 'function' && sidebarTabs && typeof sidebarTabs.register === 'function') {
            try {
              disposers.push(sidebarTabs.register({
                id: TAB_ID,
                kind: TAB_ID,
                keepMounted: true,
                priority: 'extension',
                title: () => { try { return createFallbackT(currentLocale(ctx))('title') } catch { return 'Расход' } },
                guide: [{
                  id: TAB_ID, order: 42,
                  title: () => { try { return createFallbackT(currentLocale(ctx))('title') } catch { return 'Расход' } },
                  description: () => { try { return createFallbackT(currentLocale(ctx))('guide') } catch { return 'Учёт расходов DeepSeek' } },
                }],
              }))
              disposers.push(slots.inject('sidebar.right.pane.tab', () => slots.register({
                name: 'sidebar.right.pane.tab', key: TAB_ID,
                inject: (sessionId) => ({ sessionId, t: createFallbackT(currentLocale(ctx)) }),
              }, UsageRightPane)))
            } catch (error) {
              for (const dispose of disposers.reverse()) { try { dispose() } catch { /* ignore */ } }
              disposers.length = 0
              log('error', 'right pane registration failed')
            }
          }
        } catch (error) { log('error', 'right pane registration failed') }

        return () => {
          if (pendingOpen && pendingOpen.timer !== null) clearTimeout(pendingOpen.timer)
          pendingOpen = null
          for (const dispose of disposers.reverse()) { try { dispose() } catch { /* ignore */ } }
          for (const dispose of off.reverse()) { try { dispose() } catch { /* ignore */ } }
          ctxGet = null
          disposeLocale()
        }
      },
    }
  },
})
