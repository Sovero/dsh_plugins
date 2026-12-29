// Client half of dsh-camera-live: a camera action in the left sidebar panel
// list and a live-frame tab in the right sidebar pane. Plain browser JavaScript,
// no imports and no JSX; React comes from the DSH module table.
window.__ModuleLoader__.load({
  id: 'dsh-camera-live',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'dsh-camera-live'
    const CAMERA_TAB_ID = 'dsh-camera-live'
    const API = '/camera-live-api'
    const VERSION = '0.5.0'

    const RU = {
      trigger: 'Камера',
      title: 'Камера',
      versionLabel: 'Версия {version}',
      off: 'Камера выключена',
      offTitle: 'Выберите источник',
      offHint: 'Включите камеру компьютера или смартфона. Кадры будут приходить в эту сессию.',
      noFreshChip: 'Нет новых кадров',
      receivingFrame: 'Получаем кадр…',
      connectionLost: 'Связь потеряна',
      lostTitle: 'Связь с камерой потеряна',
      lostText: 'Кадры не поступают. Если камера и Wi‑Fi доступны, связь восстановится сама — держите страницу камеры открытой.',
      newLink: 'Создать новую ссылку',
      pc: 'Включить камеру ПК',
      pcHint: 'Откроется в обычном браузере — окно DSH не запрашивает доступ к камере.',
      phone: 'Подключить телефон',
      phoneHint: 'QR-код для камеры смартфона в той же Wi‑Fi.',
      phoneWaitTitle: 'Подключите телефон',
      phoneWaitText: 'Наведите камеру телефона на QR-код или откройте ссылку. После открытия нажмите «Включить камеру».',
      pcWaitTitle: 'Окно камеры открыто в браузере',
      pcWaitText: 'Нажмите «Включить камеру» на открывшейся странице. Если окно не открылось, откройте его ещё раз.',
      openAgain: 'Открыть окно ещё раз',
      copyLink: 'Скопировать ссылку',
      copied: 'Ссылка скопирована',
      certHint: 'Телефон откроет локальный HTTPS с самоподписанным сертификатом. В своей Wi‑Fi при предупреждении выберите «Дополнительно» → «Перейти»; не обходите его в общей или чужой сети.',
      expires: 'Ссылка действует до {time}',
      cancel: 'Отмена',
      waiting: 'Ожидаем камеру',
      connecting: 'Подключение…',
      live: 'LIVE',
      liveTitle: 'Камера включена',
      sourcePc: 'камера ПК',
      sourcePhone: 'смартфон',
      updated: 'Кадр обновлён в {time}',
      connectedStale: 'Камера подключена, новых кадров нет · последний в {time}',
      stale: 'Нет новых кадров · последний в {time}',
      previewAlt: 'Текущий кадр с камеры',
      noFrame: 'Ждём первый кадр…',
      promptPlaceholder: 'Что спросить о кадре? (необязательно)',
      send: 'Спросить о кадре',
      sending: 'Отправляем…',
      auto: 'Автоанализ',
      autoEvery: 'каждые',
      autoOff: 'выключен',
      autoWaiting: 'ждём свежий кадр',
      autoAnalyzing: 'анализируем…',
      autoQueued: 'кадр отправлен · следующий через {sec} с',
      autoQueuedNow: 'кадр отправлен',
      autoError: 'ошибка автоанализа',
      autoHint: 'Каждый кадр автоанализа сохраняется в истории сессии и отправляется выбранной модели.',
      privacyHint: 'В историю попадают только отправленные кадры. Они сохраняются в сессии DSH.',
      stop: 'Выключить камеру',
      minimize: 'Свернуть',
      open: 'Открыть',
      collapsed: '● Камера включена',
      collapsedAuto: '● Камера включена · автоанализ',
      collapsedAutoError: '● Камера включена · ошибка автоанализа',
      collapsedLost: '● Связь с камерой потеряна',
      sent: 'Кадр отправлен ассистенту — ответ появится в чате.',
      secondsShort: '{n} с',
      errNoFrame: 'Кадр ещё не получен. Включите камеру и подождите пару секунд.',
      errStale: 'Последний кадр устарел. Проверьте, что камера включена и не стоит на паузе.',
      errNoAgent: 'Сессия ещё не готова. Повторите через секунду.',
      errBusy: 'Предыдущий кадр ещё отправляется. Подождите секунду.',
      errNoAttachments: 'Хранилище вложений DSH недоступно.',
      errVision: 'Выбранная модель не принимает изображения. Выберите мультимодальную модель и повторите.',
      errSend: 'Не удалось отправить кадр. Попробуйте ещё раз.',
      errNoLan: 'Не найден адрес компьютера в локальной сети. Подключите Wi‑Fi или Ethernet и повторите.',
      errServer: 'Не удалось запустить приём кадров. Проверьте журнал DSH.',
      errNetwork: 'Нет связи с DSH. Попробуйте ещё раз.',
      errGeneric: 'Не удалось выполнить действие. Попробуйте ещё раз.',
      errCancelled: 'Отправка отменена.',
      errTooLarge: 'Кадр слишком большой. Уменьшите разрешение или перезапустите камеру.',
      errCopy: 'Не удалось скопировать ссылку. Выделите её и скопируйте вручную.',
      errTitle: 'Не получилось',
      offline: 'Связь с DSH потеряна',
    }
    const EN = {
      trigger: 'Camera',
      title: 'Camera',
      versionLabel: 'Version {version}',
      off: 'Camera is off',
      offTitle: 'Choose a source',
      offHint: 'Turn on your computer or phone camera. Frames will arrive in this session.',
      noFreshChip: 'No new frames',
      receivingFrame: 'Receiving frame…',
      connectionLost: 'Connection lost',
      lostTitle: 'Camera connection lost',
      lostText: 'No frames are arriving. If the camera and Wi‑Fi are available, the feed will resume automatically — keep the camera page open.',
      newLink: 'Create a new link',
      pc: 'Turn on PC camera',
      pcHint: 'Opens in your regular browser — the DSH window does not request camera access.',
      phone: 'Connect phone',
      phoneHint: 'QR code for a phone camera on the same Wi‑Fi.',
      phoneWaitTitle: 'Connect your phone',
      phoneWaitText: 'Point your phone camera at the QR code or open the link. Then tap “Turn on camera”.',
      pcWaitTitle: 'Camera page opened in your browser',
      pcWaitText: 'Click “Turn on camera” on the page that opened. If it did not open, try again below.',
      openAgain: 'Open the page again',
      copyLink: 'Copy link',
      copied: 'Link copied',
      certHint: 'The phone opens a local HTTPS page with a self-signed certificate. On your own Wi‑Fi, choose “Advanced” → “Proceed” if warned; never bypass the warning on a shared or untrusted network.',
      expires: 'Link valid until {time}',
      cancel: 'Cancel',
      waiting: 'Waiting for camera',
      connecting: 'Connecting…',
      live: 'LIVE',
      liveTitle: 'Camera is on',
      sourcePc: 'PC camera',
      sourcePhone: 'phone',
      updated: 'Frame updated at {time}',
      connectedStale: 'Camera connected, no new frames · last at {time}',
      stale: 'No new frames · last at {time}',
      previewAlt: 'Current camera frame',
      noFrame: 'Waiting for the first frame…',
      promptPlaceholder: 'Ask about the frame (optional)',
      send: 'Ask about frame',
      sending: 'Sending…',
      auto: 'Auto analysis',
      autoEvery: 'every',
      autoOff: 'off',
      autoWaiting: 'waiting for a fresh frame',
      autoAnalyzing: 'analyzing…',
      autoQueued: 'frame sent · next in {sec}s',
      autoQueuedNow: 'frame sent',
      autoError: 'auto analysis error',
      autoHint: 'Each auto-analysis frame is saved in session history and sent to the selected model.',
      privacyHint: 'Only frames you send enter history. They are stored in the DSH session.',
      stop: 'Turn off camera',
      minimize: 'Minimize',
      open: 'Open',
      collapsed: '● Camera is on',
      collapsedAuto: '● Camera is on · auto analysis',
      collapsedAutoError: '● Camera is on · auto analysis error',
      collapsedLost: '● Camera connection lost',
      sent: 'Frame sent to the assistant — the reply will appear in chat.',
      secondsShort: '{n}s',
      errNoFrame: 'No frame yet. Turn on the camera and wait a second.',
      errStale: 'The last frame is stale. Make sure the camera is on and not paused.',
      errNoAgent: 'The session is not ready yet. Try again in a moment.',
      errBusy: 'The previous frame is still being sent. Wait a second.',
      errNoAttachments: 'The DSH attachment store is unavailable.',
      errVision: 'The selected model does not accept images. Choose a multimodal model and try again.',
      errSend: 'Could not send the frame. Try again.',
      errNoLan: 'No local network address was found. Connect Wi‑Fi or Ethernet and try again.',
      errServer: 'Could not start frame receiving. Check the DSH log.',
      errNetwork: 'Lost connection to DSH. Try again.',
      errGeneric: 'The action could not be completed. Try again.',
      errCancelled: 'Sending was cancelled.',
      errTooLarge: 'The frame is too large. Reduce the resolution or restart the camera.',
      errCopy: 'Could not copy the link. Select it and copy manually.',
      errTitle: 'Something went wrong',
      offline: 'Lost connection to DSH',
    }
    const ZH = {
      trigger: '摄像头',
      title: '摄像头',
      versionLabel: '版本 {version}',
      off: '摄像头已关闭',
      offTitle: '选择画面来源',
      offHint: '打开电脑或手机摄像头，画面将传入当前会话。',
      noFreshChip: '没有新画面',
      receivingFrame: '正在接收画面…',
      connectionLost: '连接中断',
      lostTitle: '摄像头连接已断开',
      lostText: '没有收到新画面。若摄像头和 Wi‑Fi 可用，连接会自动恢复——请保持摄像头页面打开。',
      newLink: '创建新链接',
      pc: '打开电脑摄像头',
      pcHint: '会在普通浏览器中打开；DSH 窗口本身不会请求摄像头权限。',
      phone: '连接手机',
      phoneHint: '用同一 Wi‑Fi 下的手机扫描二维码。',
      phoneWaitTitle: '连接手机',
      phoneWaitText: '用手机扫描二维码或打开链接，然后点击“开启摄像头”。',
      pcWaitTitle: '摄像头页面已在浏览器中打开',
      pcWaitText: '在打开的页面里点击“开启摄像头”。如果没有打开，请再试一次。',
      openAgain: '再次打开页面',
      copyLink: '复制链接',
      copied: '链接已复制',
      certHint: '手机将打开使用本地自签名证书的 HTTPS 页面。仅在您自己的 Wi‑Fi 下遇到提示时选择“高级”→“继续前往”；不要在公共或不可信网络中绕过警告。',
      expires: '链接有效期至 {time}',
      cancel: '取消',
      waiting: '等待摄像头',
      connecting: '连接中…',
      live: '实时',
      liveTitle: '摄像头已开启',
      sourcePc: '电脑摄像头',
      sourcePhone: '手机',
      updated: '画面更新于 {time}',
      connectedStale: '摄像头已连接，但没有新画面 · 最后一帧 {time}',
      stale: '没有新画面 · 最后一帧 {time}',
      previewAlt: '当前摄像头画面',
      noFrame: '等待第一帧…',
      promptPlaceholder: '想问关于画面的什么？（可选）',
      send: '让助手查看画面',
      sending: '发送中…',
      auto: '自动分析',
      autoEvery: '每',
      autoOff: '已关闭',
      autoWaiting: '等待新画面',
      autoAnalyzing: '分析中…',
      autoQueued: '已发送 · 下一次在 {sec} 秒后',
      autoQueuedNow: '已发送',
      autoError: '自动分析出错',
      autoHint: '每次自动分析的画面都会保存到会话历史并发送给所选模型。',
      privacyHint: '只有已发送的画面会进入历史，并保存在 DSH 会话中。',
      stop: '关闭摄像头',
      minimize: '收起',
      open: '打开',
      collapsed: '● 摄像头已开启',
      collapsedAuto: '● 摄像头已开启 · 自动分析',
      collapsedAutoError: '● 摄像头已开启 · 自动分析出错',
      collapsedLost: '● 摄像头连接已断开',
      sent: '画面已发送给助手，回复将显示在对话中。',
      secondsShort: '{n} 秒',
      errNoFrame: '还没有收到画面。请开启摄像头并等待几秒。',
      errStale: '最后一帧已过期。请确认摄像头已开启且没有暂停。',
      errNoAgent: '会话尚未就绪，请稍后重试。',
      errBusy: '上一帧仍在发送，请稍等。',
      errNoAttachments: 'DSH 附件存储不可用。',
      errVision: '当前模型不支持图片输入，请切换到多模态模型后重试。',
      errSend: '画面发送失败，请重试。',
      errNoLan: '未找到局域网地址。请连接 Wi‑Fi 或以太网后重试。',
      errServer: '无法启动画面接收服务，请查看 DSH 日志。',
      errNetwork: '与 DSH 的连接中断，请重试。',
      errGeneric: '操作未完成，请重试。',
      errCancelled: '发送已取消。',
      errTooLarge: '画面过大。请降低分辨率或重新启动摄像头。',
      errCopy: '无法复制链接。请手动选中并复制。',
      errTitle: '出现问题',
      offline: '与 DSH 的连接中断',
    }
    const DICTS = { ru: RU, en: EN, zh: ZH }
    const ERROR_KEYS = {
      'no-frame': 'errNoFrame', 'stale-frame': 'errStale', 'no-agent': 'errNoAgent',
      'busy': 'errBusy', 'no-attachments': 'errNoAttachments', 'vision-unsupported': 'errVision',
      'send-failed': 'errSend', 'no-lan': 'errNoLan', 'server-failed': 'errServer',
      'network': 'errNetwork', 'cancelled': 'errCancelled', 'too-large': 'errTooLarge',
      'bad-session': 'errGeneric', 'bad-mode': 'errGeneric', 'bad-request': 'errGeneric',
      'internal': 'errGeneric', 'not-found': 'errGeneric', 'generic': 'errGeneric',
      'copy-failed': 'errCopy',
    }

    const CSS = `.dsh-cam-rightPane{box-sizing:border-box;width:100%;height:100%;min-width:0;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;padding:8px;background:var(--dsw-alias-bg-base)}
.dsh-cam-panel{width:100%;max-width:100%;min-width:0;box-sizing:border-box;margin:0;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:0 1px 2px color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);overflow:hidden;font-size:13px;line-height:1.4;container-type:inline-size}
.dsh-cam-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);background:transparent}
.dsh-cam-heading{display:flex;align-items:center;gap:7px;font-weight:650;font-size:13px;min-width:0;white-space:nowrap}
.dsh-cam-heading svg{flex:0 0 auto;width:16px;height:16px;color:var(--dsw-alias-label-secondary)}
.dsh-cam-version{display:inline-flex;align-items:center;flex:0 0 auto;padding:0 6px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:10px;font-weight:600;line-height:1.6;letter-spacing:.02em;font-variant-numeric:tabular-nums}
.dsh-cam-headRight{display:flex;align-items:center;gap:6px;min-width:0}
.dsh-cam-chip{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-2);font-size:11px;font-weight:600;line-height:1.35;color:var(--dsw-alias-label-secondary);white-space:nowrap;max-width:180px;overflow:hidden;text-overflow:ellipsis}
.dsh-cam-chip::before{content:"";width:6px;height:6px;flex:0 0 auto;border-radius:50%;background:var(--dsw-alias-state-idle-primary)}
.dsh-cam-chip[data-tone="live"]{color:var(--dsw-alias-state-success-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 35%,var(--dsw-alias-border-l1))}
.dsh-cam-chip[data-tone="live"]::before{background:var(--dsw-alias-state-success-primary)}
.dsh-cam-chip[data-tone="wait"]{color:var(--dsw-alias-state-warn-label,var(--dsw-alias-state-warn-primary))}
.dsh-cam-chip[data-tone="wait"]::before{background:var(--dsw-alias-state-warn-primary)}
.dsh-cam-iconbtn{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-tertiary);width:24px;height:24px;border-radius:6px;cursor:pointer;font-size:16px;line-height:1;display:inline-grid;place-items:center}
.dsh-cam-iconbtn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.dsh-cam-body{padding:12px;display:flex;flex-direction:column;gap:10px}
.dsh-cam-intro{display:flex;flex-direction:column;gap:1px}
.dsh-cam-intro strong{font-size:13px;font-weight:650}
.dsh-cam-intro span{color:var(--dsw-alias-label-secondary);font-size:11.5px}
.dsh-cam-sourceGrid{display:flex;flex-direction:column;gap:0;border-top:1px solid var(--dsw-alias-border-l1)}
.dsh-cam-source{appearance:none;box-sizing:border-box;text-align:left;display:flex;align-items:center;gap:10px;min-width:0;width:100%;padding:10px 2px;border:0;border-bottom:1px solid var(--dsw-alias-border-l1);border-radius:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer;min-height:0}
.dsh-cam-source span{display:block;flex:1 1 auto;min-width:0;overflow-wrap:anywhere}
.dsh-cam-source:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.dsh-cam-source:disabled{opacity:.55;cursor:default}
.dsh-cam-source svg{flex:0 0 auto;width:18px;height:18px;color:var(--dsw-alias-label-secondary)}
.dsh-cam-source strong{display:block;font-size:12.5px;font-weight:600;line-height:1.35}
.dsh-cam-source small{display:block;margin-top:2px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.4;font-weight:400}
.dsh-cam-source.primary svg{color:var(--dsw-alias-brand-primary)}
.dsh-cam-pair{display:grid;grid-template-columns:auto 1fr;gap:14px;align-items:center}
.dsh-cam-pairText{min-width:0;display:flex;flex-direction:column;gap:5px}
.dsh-cam-pairText strong{font-size:13px;font-weight:650}
.dsh-cam-pairText p{margin:0;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.45}
.dsh-cam-qrCard{padding:8px;border-radius:12px;border:1px solid var(--dsw-alias-border-l1);width:140px;height:140px;background:var(--dsw-alias-bg-base)}
.dsh-cam-qrCard svg{display:block;width:100%;height:100%}
.dsh-cam-link{display:block;width:100%;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);padding:5px 7px;font:10.5px/1.4 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dsh-cam-muted{color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.45;margin:0}
.dsh-cam-pairPc{padding:10px 0 0;border:0;border-top:1px solid var(--dsw-alias-border-l1);border-radius:0;display:flex;align-items:center;gap:10px;background:transparent}
.dsh-cam-pairPc .dsh-cam-pairPcIcon{width:36px;height:36px;border-radius:10px;display:grid;place-items:center;flex:0 0 auto;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 11%,transparent);color:var(--dsw-alias-brand-primary)}
.dsh-cam-pairPc svg{width:19px;height:19px}
.dsh-cam-pairPc .dsh-cam-pairText{flex:1 1 auto;min-width:0}
.dsh-cam-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.dsh-cam-btn{appearance:none;min-height:30px;padding:0 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap}
.dsh-cam-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.dsh-cam-btn:disabled{opacity:.48;cursor:default}
.dsh-cam-btn.primary{background:var(--dsw-alias-button-primary-fill,var(--dsw-alias-brand-primary));border-color:transparent;color:var(--dsw-alias-label-primary-foreground)}
.dsh-cam-btn.primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover,var(--dsw-alias-brand-primary))}
.dsh-cam-btn.danger{color:var(--dsw-alias-state-error-primary)}
.dsh-cam-btn.ghost{background:transparent;border-color:transparent;color:var(--dsw-alias-label-secondary)}
.dsh-cam-preview{position:relative;width:100%;aspect-ratio:16/9;max-height:280px;border-radius:12px;overflow:hidden;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);display:flex;align-items:center;justify-content:center}
.dsh-cam-preview img{width:100%;height:100%;object-fit:contain;display:block}
.dsh-cam-preview[data-tone="stale"] img{opacity:.55}
.dsh-cam-previewOverlay{position:absolute;left:8px;right:8px;bottom:8px;display:flex;justify-content:center;pointer-events:none}
.dsh-cam-previewOverlay span{background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);border-radius:999px;padding:3px 7px;font-size:10.5px;font-weight:600;box-shadow:0 2px 10px color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent)}
.dsh-cam-placeholder{display:flex;flex-direction:column;align-items:center;gap:5px;color:var(--dsw-alias-label-tertiary);font-size:11.5px}
.dsh-cam-placeholder svg{width:22px;height:22px;opacity:.7}
.dsh-cam-stateRow{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.dsh-cam-state{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;color:var(--dsw-alias-label-secondary);min-width:0}
.dsh-cam-state::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-success-primary);flex:0 0 auto}
.dsh-cam-state[data-tone="stale"]::before{background:var(--dsw-alias-state-warn-primary)}
.dsh-cam-state[data-tone="stale"]{color:var(--dsw-alias-state-warn-label,var(--dsw-alias-label-secondary))}
.dsh-cam-promptRow{display:flex;gap:6px;align-items:stretch}
.dsh-cam-prompt{flex:1 1 auto;min-width:0;height:30px;box-sizing:border-box;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);padding:0 8px;font:inherit;font-size:12px}
.dsh-cam-prompt::placeholder{color:var(--dsw-alias-label-secondary)}
.dsh-cam-prompt:disabled{opacity:.6}
.dsh-cam-autoRow{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:10px 0 0;border:0;border-top:1px solid var(--dsw-alias-border-l1);border-radius:0;background:transparent}
.dsh-cam-autoLabel{display:inline-flex;align-items:center;gap:5px;font-size:12.5px;font-weight:600;cursor:pointer}
.dsh-cam-autoLabel input{width:14px;height:14px;margin:0;accent-color:var(--dsw-alias-brand-primary)}
.dsh-cam-autoLabel input:disabled{opacity:.5;cursor:default}
.dsh-cam-select{height:26px;border-radius:7px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:11.5px;padding:0 4px}
.dsh-cam-select:disabled{opacity:.5}
.dsh-cam-autoStatus{margin-left:auto;font-size:11px;color:var(--dsw-alias-label-secondary);min-width:0;overflow-wrap:anywhere}
.dsh-cam-autoRow[data-on="1"] .dsh-cam-autoStatus{color:var(--dsw-alias-label-secondary)}
.dsh-cam-autoRow[data-error="1"] .dsh-cam-autoStatus{color:var(--dsw-alias-state-error-primary)}
.dsh-cam-footer{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;flex-wrap:wrap}
.dsh-cam-footer .dsh-cam-muted{flex:1 1 200px}
.dsh-cam-notice{font-size:11px;color:var(--dsw-alias-state-success-primary);margin:0}
.dsh-cam-error{display:flex;gap:6px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 42%,var(--dsw-alias-border-l1));border-radius:8px;padding:7px 9px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 7%,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-state-error-primary);font-size:11.5px;line-height:1.4}
.dsh-cam-error strong{flex:0 0 auto;font-weight:650}
.dsh-cam-collapsed{display:flex;align-items:center;justify-content:space-between;gap:8px;max-width:720px;width:100%;box-sizing:border-box;margin:0 auto;padding:6px 8px 6px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font-size:11.5px;font-weight:600}
.dsh-cam-collapsedText{display:inline-flex;align-items:center;gap:6px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsh-cam-collapsedText svg{width:14px;height:14px;flex:0 0 auto}
.dsh-cam-collapsed .dsh-cam-row{flex:0 0 auto}
@container (max-width:430px){.dsh-cam-rightPane{padding:6px}.dsh-cam-panel{border-radius:12px}.dsh-cam-head{padding:9px 10px;gap:6px}.dsh-cam-body{padding:10px;gap:8px}.dsh-cam-pair{grid-template-columns:minmax(0,1fr);justify-items:stretch;gap:10px}.dsh-cam-pairText{width:100%}.dsh-cam-pairText strong,.dsh-cam-pairText p,.dsh-cam-intro strong,.dsh-cam-intro span{min-width:0;overflow-wrap:anywhere}.dsh-cam-qrCard{width:min(48cqw,150px);height:auto;aspect-ratio:1;margin-inline:auto}.dsh-cam-source small{overflow-wrap:anywhere}.dsh-cam-promptRow{flex-wrap:wrap}.dsh-cam-prompt{flex-basis:100%}.dsh-cam-promptRow .dsh-cam-btn{flex:1 1 auto}.dsh-cam-autoStatus{margin-left:0;flex-basis:100%}.dsh-cam-headRight .dsh-cam-chip{max-width:140px}.dsh-cam-preview{max-height:220px}}
@container (max-width:330px){.dsh-cam-heading{font-size:12.5px}.dsh-cam-headRight .dsh-cam-chip{max-width:105px;padding:1px 6px;font-size:10px}.dsh-cam-body{padding:10px;gap:8px}.dsh-cam-preview{max-height:180px}.dsh-cam-source{padding:9px 2px}}
`

    function tr(t, key, vars) {
      let out = typeof t === 'function' ? t(key) : (RU[key] || key)
      if (out === key) out = RU[key] || key
      if (vars) for (const k of Object.keys(vars)) out = out.replace('{' + k + '}', String(vars[k]))
      return out
    }
    function createFallbackT(locale) {
      const dict = DICTS[locale] || RU
      return (key) => dict[key] || RU[key] || key
    }
    function currentLocale(ctx) {
      try {
        const snap = ctx.locale && typeof ctx.locale.getSnapshot === 'function' ? ctx.locale.getSnapshot() : null
        const id = snap && (snap.locale || snap.id || snap.active || snap.current)
        return typeof id === 'string' ? id.slice(0, 2) : 'ru'
      } catch { return 'ru' }
    }
    function clock(timestamp, locale) {
      try {
        return new Intl.DateTimeFormat(locale === 'ru' ? 'ru-RU' : locale === 'zh' ? 'zh-CN' : 'en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(timestamp))
      } catch { return new Date(timestamp).toLocaleTimeString() }
    }
    function log(level, message, extra) {
      try { console[level]('camera-live: ' + message, extra === undefined ? '' : extra) } catch {}
    }
    let ctxGet = null
    let pendingCameraOpen = null

    // ── Shared session view store ──────────────────────────────────────────
    const store = (() => {
      const views = new Map()
      const listeners = new Map()
      function get(sessionId) {
        const id = String(sessionId || '')
        let view = views.get(id)
        if (!view) {
          view = { open: false, info: null, frameUrl: null, frameSeq: 0, error: null, notice: '', prompt: '', autoInterval: null, busy: '' }
          views.set(id, view)
        }
        return view
      }
      function update(sessionId, patch) {
        const id = String(sessionId || '')
        const next = Object.assign({}, get(id), patch)
        views.set(id, next)
        const set = listeners.get(id)
        if (set) for (const fn of Array.from(set)) { try { fn() } catch {} }
      }
      function subscribe(sessionId, fn) {
        const id = String(sessionId || '')
        let set = listeners.get(id)
        if (!set) { set = new Set(); listeners.set(id, set) }
        set.add(fn)
        return () => { set.delete(fn); if (set.size === 0) listeners.delete(id) }
      }
      return { get, update, subscribe, all: () => Array.from(views.entries()) }
    })()
    const pendingDisconnects = new Map()
    function disconnectSessionQuietly(sessionId) {
      const current = store.get(sessionId)
      if (current && current.frameUrl) { try { URL.revokeObjectURL(current.frameUrl) } catch {} }
      try {
        fetch(API + '/disconnect', {
          method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId }),
        }).catch(() => {})
      } catch {}
      store.update(sessionId, { info: null, frameUrl: null, frameSeq: 0, open: false, error: null, busy: '' })
    }
    function useView(sessionId) {
      const subscribe = React.useCallback((fn) => store.subscribe(sessionId, fn), [sessionId])
      const get = React.useCallback(() => store.get(sessionId), [sessionId])
      return React.useSyncExternalStore(subscribe, get, get)
    }

    async function api(path, body) {
      const init = { method: body ? 'POST' : 'GET', cache: 'no-store', headers: {} }
      if (body) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body) }
      let response
      try { response = await fetch(API + path, init) } catch { return { ok: false, error: { code: 'network', message: '' } } }
      let payload = null
      try { payload = await response.json() } catch {}
      if (payload && typeof payload === 'object' && typeof payload.ok === 'boolean') return payload
      return { ok: false, error: { code: response.status === 401 || response.status === 403 ? 'network' : 'generic', message: '' } }
    }

    const frameFetching = new Map()
    function syncFrame(sessionId, info) {
      const seq = info && info.frame ? info.frame.seq : 0
      const current = store.get(sessionId)
      if (!seq) {
        if (current.frameUrl) { try { URL.revokeObjectURL(current.frameUrl) } catch {} }
        if (current.frameUrl || current.frameSeq) store.update(sessionId, { frameUrl: null, frameSeq: 0 })
        return
      }
      if (current.frameSeq === seq) return
      if (frameFetching.get(sessionId) === seq) return
      frameFetching.set(sessionId, seq)
      fetch(API + '/frame?sessionId=' + encodeURIComponent(sessionId) + '&seq=' + seq, { cache: 'no-store' })
        .then(async (response) => {
          if (!response.ok) return
          const blob = await response.blob()
          const url = URL.createObjectURL(blob)
          const latest = store.get(sessionId)
          if (seq <= latest.frameSeq) { try { URL.revokeObjectURL(url) } catch {} return }
          if (latest.frameUrl) { try { URL.revokeObjectURL(latest.frameUrl) } catch {} }
          store.update(sessionId, { frameUrl: url, frameSeq: seq })
        })
        .catch(() => {})
        .finally(() => { if (frameFetching.get(sessionId) === seq) frameFetching.delete(sessionId) })
    }
    function applyInfo(sessionId, info) {
      if (!info || typeof info !== 'object') return
      const patch = { info }
      const current = store.get(sessionId)
      if (current.autoInterval === null && info.auto && Number(info.auto.intervalSec)) patch.autoInterval = Number(info.auto.intervalSec)
      if (!current.busy && info.auto && info.auto.enabled && Number(info.auto.intervalSec) && current.autoInterval !== Number(info.auto.intervalSec)) {
        patch.autoInterval = Number(info.auto.intervalSec)
      }
      store.update(sessionId, patch)
      syncFrame(sessionId, info)
    }
    async function refreshState(sessionId) {
      const result = await api('/state?sessionId=' + encodeURIComponent(sessionId))
      if (result.ok && result.value) applyInfo(sessionId, result.value)
      return result
    }
    function useSessionPolling(sessionId) {
      React.useEffect(() => {
        let alive = true
        let timer = 0
        let running = false
        async function loop() {
          if (!alive) return
          if (!running) {
            running = true
            try { await refreshState(sessionId) } catch {}
            running = false
          }
          if (!alive) return
          const v = store.get(sessionId)
          const fast = v.open || Boolean(v.info && (v.info.client.connected || (v.info.pair && !v.info.pair.expired)))
          timer = setTimeout(loop, fast ? 1200 : 2600)
        }
        void loop()
        return () => { alive = false; clearTimeout(timer) }
      }, [sessionId])
    }
    async function runAction(sessionId, tag, action) {
      if (store.get(sessionId).busy) return
      store.update(sessionId, { busy: tag, error: null })
      try {
        await action()
      } catch (error) {
        log('error', 'action failed', error)
        store.update(sessionId, { error: { code: 'network', message: '' } })
      } finally {
        store.update(sessionId, { busy: '' })
      }
    }
    function showNotice(sessionId, notice) {
      store.update(sessionId, { notice })
      if (notice) setTimeout(() => { if (store.get(sessionId).notice === notice) store.update(sessionId, { notice: '' }) }, 2800)
    }
    function errorText(t, error) {
      if (!error) return ''
      const key = ERROR_KEYS[error.code]
      if (key) return tr(t, key)
      return tr(t, 'errGeneric')
    }
    async function copyText(text) {
      try { await navigator.clipboard.writeText(text); return true } catch { return false }
    }
    function qrPath(rows) {
      let d = ''
      for (let r = 0; r < rows.length; r++) {
        const row = rows[r]
        let c = 0
        while (c < row.length) {
          if (row[c] === '1') {
            const start = c
            while (c < row.length && row[c] === '1') c++
            d += 'M' + start + ' ' + r + 'h' + (c - start) + 'v1h-' + (c - start) + 'z'
          } else c++
        }
      }
      return d
    }

    // ── Icons ───────────────────────────────────────────────────────────────
    function CameraIcon(props) {
      const size = props && props.size ? props.size : 16
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('path', { d: 'M4 8.5A2.5 2.5 0 0 1 6.5 6h7A2.5 2.5 0 0 1 16 8.5v7A2.5 2.5 0 0 1 13.5 18h-7A2.5 2.5 0 0 1 4 15.5z' }),
        h('path', { d: 'm16 10 4-2.2v8.4L16 14' }))
    }
    function MonitorIcon(props) {
      const size = props && props.size ? props.size : 18
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('rect', { x: 3, y: 4, width: 18, height: 12.5, rx: 2 }),
        h('path', { d: 'M8 20h8M12 16.5V20' }))
    }
    function PhoneIcon(props) {
      const size = props && props.size ? props.size : 18
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('rect', { x: 7, y: 2.5, width: 10, height: 19, rx: 2.2 }),
        h('path', { d: 'M10.5 5.5h3M11 18.5h2' }))
    }

    function SidebarTrigger({ t }) {
      return h(React.Fragment, null, h('style', null, CSS), h(CameraIcon, { size: 18 }))
    }

    function CameraMainBridge() {
      React.useEffect(() => {
        const layout = ctxGet?.('layout')
        const right = ctxGet?.('sidebarRight')
        // `null` is the host's reserved id for the Conversation main panel.
        // The right sidebar is mounted only while no global main panel is
        // selected (activePanelId === null), so 'conversation' is not a valid
        // replacement and would leave both columns unavailable.
        try { layout?.selectPanel?.(null) }
        catch (error) { log('error', 'restore conversation panel failed', error) }

        if (pendingCameraOpen && pendingCameraOpen.timer !== null) clearTimeout(pendingCameraOpen.timer)
        const request = { timer: null, attempts: 0 }
        pendingCameraOpen = request
        const attempt = () => {
          if (pendingCameraOpen !== request) return
          try {
            const mountedSessionId = right?.mounted?.getSnapshot?.()
            if (!mountedSessionId) {
              if (++request.attempts < 30) request.timer = setTimeout(attempt, 80)
              else pendingCameraOpen = null
              return
            }
            let tab = right.openTabs?.getSnapshot?.().find((row) => row.sessionId === mountedSessionId && row.kind === CAMERA_TAB_ID)
            if (!tab) {
              right.openTab(CAMERA_TAB_ID)
              tab = right.openTabs?.getSnapshot?.().find((row) => row.sessionId === mountedSessionId && row.kind === CAMERA_TAB_ID)
            }
            if (!tab) {
              if (++request.attempts < 30) request.timer = setTimeout(attempt, 80)
              else pendingCameraOpen = null
              return
            }
            right.focus?.(tab.tabId)
            if (right.isExpanded && !right.isExpanded()) right.toggleExpanded?.()
            pendingCameraOpen = null
          } catch (error) {
            log('error', 'open camera pane failed', error)
            if (++request.attempts < 30) request.timer = setTimeout(attempt, 160)
            else pendingCameraOpen = null
          }
        }
        attempt()
      }, [])
      return null
    }

    function CameraRightPane({ sessionId, t }) {
      useSessionPolling(sessionId)
      return h('div', { className: 'dsh-cam-rightPane' }, h(Panel, { sessionId, t }))
    }

    function Qr({ rows, label }) {
      if (!Array.isArray(rows) || rows.length === 0) return null
      const n = rows.length
      return h('svg', { viewBox: '0 0 ' + n + ' ' + n, role: 'img', 'aria-label': label, shapeRendering: 'crispEdges' },
        h('rect', { width: n, height: n, fill: '#fff' }),
        h('path', { d: qrPath(rows), fill: '#0a1014' }))
    }

    function Panel({ sessionId, t }) {
      const view = useView(sessionId)
      const [now, setNow] = React.useState(Date.now())
      const locale = (function () { try { return document.documentElement.lang || 'ru' } catch { return 'ru' } })()
      const info = view.info
      const busy = view.busy

      React.useEffect(() => {
        const id = setInterval(() => setNow(Date.now()), 1000)
        return () => clearInterval(id)
      }, [])

      const connected = Boolean(info && info.client.connected)
      const pair = info && info.pair ? info.pair : null
      const frame = info && info.frame ? info.frame : null
      const fresh = Boolean(frame && frame.fresh)
      const auto = info && info.auto ? info.auto : { enabled: false, intervalSec: 10, status: 'idle' }
      function connect(mode) {
        return runAction(sessionId, 'connect', async () => {
          const result = await api('/connect', { sessionId, mode, open: mode === 'pc', lang: String(locale || 'ru').slice(0, 2) })
          if (!result.ok) { store.update(sessionId, { error: result.error || { code: 'generic', message: '' } }); return }
          if (result.value && result.value.status) applyInfo(sessionId, result.value.status)
          else await refreshState(sessionId)
          if (result.value && result.value.opened === false && mode === 'pc') {
            // The page may still have opened; the waiting view offers "Open again".
          }
        })
      }
      function cancelPair() {
        return runAction(sessionId, 'disconnect', async () => {
          const result = await api('/disconnect', { sessionId })
          if (result.ok && result.value && result.value.status) applyInfo(sessionId, result.value.status)
          else await refreshState(sessionId)
          store.update(sessionId, { error: null, notice: '' })
        })
      }
      function disconnect() {
        return runAction(sessionId, 'disconnect', async () => {
          const result = await api('/disconnect', { sessionId })
          if (!result.ok) { store.update(sessionId, { error: result.error || { code: 'generic', message: '' } }); return }
          if (result.value && result.value.status) applyInfo(sessionId, result.value.status)
          else await refreshState(sessionId)
          store.update(sessionId, { error: null, notice: '' })
        })
      }
      function send() {
        return runAction(sessionId, 'send', async () => {
          const result = await api('/send', { sessionId, prompt: store.get(sessionId).prompt.trim() })
          if (!result.ok) { store.update(sessionId, { error: result.error || { code: 'generic', message: '' } }); return }
          showNotice(sessionId, 'sent')
          await refreshState(sessionId).catch(() => {})
        })
      }
      function setAutoEnabled(enabled) {
        return runAction(sessionId, 'auto', async () => {
          const intervalSec = store.get(sessionId).autoInterval || auto.intervalSec || 10
          const result = await api('/auto', { sessionId, enabled, intervalSec, instruction: store.get(sessionId).prompt.trim() })
          if (!result.ok) { store.update(sessionId, { error: result.error || { code: 'generic', message: '' } }); return }
          await refreshState(sessionId).catch(() => {})
        })
      }
      function changeInterval(value) {
        const sec = Number(value) || 10
        store.update(sessionId, { autoInterval: sec })
        if (auto.enabled) {
          return runAction(sessionId, 'auto', async () => {
            const result = await api('/auto', { sessionId, enabled: true, intervalSec: sec, instruction: store.get(sessionId).prompt.trim() })
            if (!result.ok) { store.update(sessionId, { error: result.error || { code: 'generic', message: '' } }); return }
            await refreshState(sessionId).catch(() => {})
          })
        }
        return undefined
      }
      function copy() {
        if (!pair || !pair.url) return
        return copyText(pair.url).then((ok) => { if (ok) showNotice(sessionId, 'copied'); else store.update(sessionId, { error: { code: 'copy-failed', message: '' } }) })
      }

      let chipTone = 'idle'
      let chipText = tr(t, 'off')
      const lost = Boolean(pair && pair.bound && !connected)
      if (connected && fresh) { chipTone = 'live'; chipText = tr(t, 'live') }
      else if (connected) { chipTone = 'wait'; chipText = tr(t, frame ? 'noFreshChip' : 'receivingFrame') }
      else if (lost) { chipTone = 'wait'; chipText = tr(t, 'connectionLost') }
      else if (pair && !pair.expired) { chipTone = 'wait'; chipText = tr(t, 'waiting') }

      const body = []
      if (view.error) {
        body.push(h('div', { className: 'dsh-cam-error', role: 'alert', key: 'error' },
          h('strong', null, tr(t, 'errTitle') + ':'), h('span', null, errorText(t, view.error))))
      }

      if (!pair && !connected) {
        body.push(h('div', { className: 'dsh-cam-body', key: 'off' },
          h('div', { className: 'dsh-cam-intro' }, h('strong', null, tr(t, 'offTitle')), h('span', null, tr(t, 'offHint'))),
          h('div', { className: 'dsh-cam-sourceGrid' },
            h('button', { type: 'button', className: 'dsh-cam-source primary', disabled: Boolean(busy), onClick: () => connect('pc') },
              h(MonitorIcon, { size: 18 }), h('span', null, h('strong', null, busy === 'connect' ? tr(t, 'connecting') : tr(t, 'pc')), h('small', null, tr(t, 'pcHint')))),
            h('button', { type: 'button', className: 'dsh-cam-source', disabled: Boolean(busy), onClick: () => connect('phone') },
              h(PhoneIcon, { size: 18 }), h('span', null, h('strong', null, tr(t, 'phone')), h('small', null, tr(t, 'phoneHint'))))),
          h('p', { className: 'dsh-cam-muted' }, tr(t, 'privacyHint'))))
      } else if (pair && !connected && pair.bound) {
        body.push(h('div', { className: 'dsh-cam-body', key: 'lost' },
          h('div', { className: 'dsh-cam-pairPc' },
            h('div', { className: 'dsh-cam-pairPcIcon' }, pair.mode === 'phone' ? h(PhoneIcon, { size: 22 }) : h(MonitorIcon, { size: 22 })),
            h('div', { className: 'dsh-cam-pairText' },
              h('strong', null, tr(t, 'lostTitle')),
              h('p', null, tr(t, 'lostText')),
              h('div', { className: 'dsh-cam-row' },
                h('button', { type: 'button', className: 'dsh-cam-btn primary', disabled: Boolean(busy), onClick: () => connect(pair.mode) }, busy === 'connect' ? tr(t, 'connecting') : tr(t, 'newLink')),
                h('button', { type: 'button', className: 'dsh-cam-btn ghost', disabled: Boolean(busy), onClick: cancelPair }, tr(t, 'stop'))))),
          h('p', { className: 'dsh-cam-muted' }, tr(t, 'privacyHint'))))
      } else if (pair && !connected) {
        const expires = pair.expiresAt ? clock(pair.expiresAt, locale) : ''
        if (pair.mode === 'phone') {
          const pairText = h('div', { className: 'dsh-cam-pairText' },
            h('strong', null, tr(t, 'phoneWaitTitle')),
            h('p', null, tr(t, 'phoneWaitText')),
            h('code', { className: 'dsh-cam-link', title: pair.url }, pair.url),
            h('div', { className: 'dsh-cam-row' },
              h('button', { type: 'button', className: 'dsh-cam-btn primary', disabled: Boolean(busy), onClick: () => connect('phone') }, tr(t, 'phone')),
              h('button', { type: 'button', className: 'dsh-cam-btn', onClick: copy }, tr(t, view.notice === 'copied' ? 'copied' : 'copyLink')),
              h('button', { type: 'button', className: 'dsh-cam-btn ghost', disabled: Boolean(busy), onClick: cancelPair }, tr(t, 'cancel'))),
            h('p', { className: 'dsh-cam-muted' }, tr(t, 'certHint') + (expires ? ' · ' + tr(t, 'expires', { time: expires }) : '')))
          body.push(h('div', { className: 'dsh-cam-body', key: 'pairPhone' },
            h('div', { className: 'dsh-cam-pair' },
              h('div', { className: 'dsh-cam-qrCard', style: { background: '#fff' } }, h(Qr, { rows: pair.qrRows, label: tr(t, 'phoneWaitTitle') })),
              pairText)))
        } else {
          body.push(h('div', { className: 'dsh-cam-body', key: 'pairPc' },
            h('div', { className: 'dsh-cam-pairPc' },
              h('div', { className: 'dsh-cam-pairPcIcon' }, h(MonitorIcon, { size: 22 })),
              h('div', { className: 'dsh-cam-pairText' },
                h('strong', null, tr(t, 'pcWaitTitle')),
                h('p', null, tr(t, 'pcWaitText')),
                h('code', { className: 'dsh-cam-link', title: pair.url }, pair.url),
                h('div', { className: 'dsh-cam-row' },
                  h('button', { type: 'button', className: 'dsh-cam-btn primary', disabled: Boolean(busy), onClick: () => connect('pc') }, busy === 'connect' ? tr(t, 'connecting') : tr(t, 'openAgain')),
                  h('button', { type: 'button', className: 'dsh-cam-btn', onClick: copy }, tr(t, view.notice === 'copied' ? 'copied' : 'copyLink')),
                  h('button', { type: 'button', className: 'dsh-cam-btn ghost', disabled: Boolean(busy), onClick: cancelPair }, tr(t, 'cancel'))),
                expires ? h('p', { className: 'dsh-cam-muted' }, tr(t, 'expires', { time: expires })) : null)),
            h('p', { className: 'dsh-cam-muted' }, tr(t, 'privacyHint'))))
        }
      } else if (connected) {
        const source = info.client.mode === 'phone' ? tr(t, 'sourcePhone') : tr(t, 'sourcePc')
        const frameTime = frame ? clock(frame.at, locale) : ''
        const stateText = fresh
          ? tr(t, 'liveTitle') + ' · ' + source + (frame ? ' · ' + tr(t, 'updated', { time: frameTime }) : '')
          : (frame ? tr(t, 'connectedStale', { time: frameTime }) : tr(t, 'receivingFrame'))
        const autoStatusText = !auto.enabled ? tr(t, 'autoOff')
          : auto.status === 'analyzing' ? tr(t, 'autoAnalyzing')
          : auto.status === 'queued' ? (auto.nextRunAt ? tr(t, 'autoQueued', { sec: Math.max(1, Math.ceil((auto.nextRunAt - now) / 1000)) }) : tr(t, 'autoQueuedNow'))
          : auto.status === 'error' ? tr(t, 'autoError')
          : tr(t, 'autoWaiting')
        const swatches = [5, 10, 30, 60];
        (function () { const cur = Number(view.autoInterval || auto.intervalSec || 10); if (swatches.indexOf(cur) < 0) swatches.push(cur); swatches.sort((a, b) => a - b) })()
        body.push(h('div', { className: 'dsh-cam-body', key: 'live' },
          h('div', { className: 'dsh-cam-preview', 'data-tone': fresh ? 'live' : 'stale' },
            view.frameUrl
              ? h('img', { src: view.frameUrl, alt: tr(t, 'previewAlt') })
              : h('div', { className: 'dsh-cam-placeholder' }, h(CameraIcon, { size: 25 }), h('span', null, tr(t, 'noFrame'))),
            !fresh && frame ? h('div', { className: 'dsh-cam-previewOverlay' }, h('span', null, tr(t, 'stale', { time: frameTime }))) : null),
          h('div', { className: 'dsh-cam-stateRow' },
            h('span', { className: 'dsh-cam-state', 'data-tone': fresh ? 'live' : 'stale', role: 'status' },
              stateText),
            null),
          h('div', { className: 'dsh-cam-promptRow' },
            h('input', {
              type: 'text', className: 'dsh-cam-prompt', value: view.prompt, maxLength: 2000,
              placeholder: tr(t, 'promptPlaceholder'), 'aria-label': tr(t, 'promptPlaceholder'),
              disabled: Boolean(busy), onChange: (event) => store.update(sessionId, { prompt: event.target.value }),
              onKeyDown: (event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); if (!busy && fresh) void send() } },
            }),
            h('button', { type: 'button', className: 'dsh-cam-btn primary', disabled: Boolean(busy) || !fresh, onClick: send },
              busy === 'send' ? tr(t, 'sending') : tr(t, 'send'))),
          h('div', { className: 'dsh-cam-autoRow', 'data-on': auto.enabled ? '1' : '0', 'data-error': auto.status === 'error' ? '1' : '0' },
            h('label', { className: 'dsh-cam-autoLabel' },
              h('input', { type: 'checkbox', checked: auto.enabled, disabled: Boolean(busy), onChange: (event) => setAutoEnabled(event.target.checked) }),
              h('span', null, tr(t, 'auto'))),
            h('span', { className: 'dsh-cam-muted' }, tr(t, 'autoEvery')),
            h('select', { className: 'dsh-cam-select', value: String(view.autoInterval || auto.intervalSec || 10), disabled: Boolean(busy), 'aria-label': tr(t, 'auto'), onChange: (event) => changeInterval(event.target.value) },
              swatches.map((sec) => h('option', { key: sec, value: String(sec) }, tr(t, 'secondsShort', { n: sec })))),
            h('span', { className: 'dsh-cam-autoStatus', 'aria-live': 'polite' }, autoStatusText)),
          auto.enabled ? h('p', { className: 'dsh-cam-muted' }, tr(t, 'autoHint')) : null,
          view.notice === 'sent' ? h('p', { className: 'dsh-cam-notice', role: 'status' }, tr(t, 'sent')) : null,
          h('div', { className: 'dsh-cam-footer' },
            h('p', { className: 'dsh-cam-muted' }, tr(t, 'privacyHint')),
            h('button', { type: 'button', className: 'dsh-cam-btn ghost danger', disabled: Boolean(busy), onClick: disconnect }, tr(t, 'stop')))))
      }

      return h('section', { className: 'dsh-cam-panel', 'aria-label': tr(t, 'title'), 'data-state': connected ? (fresh ? 'live' : 'stale') : lost ? 'lost' : pair ? 'pair' : 'off' },
        h('div', { className: 'dsh-cam-head' },
          h('div', { className: 'dsh-cam-heading' }, h(CameraIcon, { size: 16 }), h('span', null, tr(t, 'title')), h('span', { className: 'dsh-cam-version', 'aria-label': tr(t, 'versionLabel', { version: VERSION }) }, 'v' + VERSION)),
          h('div', { className: 'dsh-cam-headRight' },
            h('span', { className: 'dsh-cam-chip', 'data-tone': chipTone, role: 'status' }, chipText))),
        body)
    }

    function installLocale(ctx) {
      const locale = ctx.get && ctx.get('locale')
      if (!locale || typeof locale.register !== 'function') return () => {}
      const disposers = []
      for (const id of ['ru', 'en', 'zh']) {
        try { const dispose = locale.register(NS, id, DICTS[id]); if (typeof dispose === 'function') disposers.push(dispose) } catch (error) { log('error', 'locale register failed', error) }
      }
      return () => { for (const dispose of disposers.reverse()) { try { dispose() } catch {} } }
    }

    return {
      inject: ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'],
      apply(ctx) {
        ctxGet = typeof ctx.get === 'function' ? ctx.get.bind(ctx) : null
        const disposeLocale = installLocale(ctx)
        const slots = typeof ctx.get === 'function' ? ctx.get('slots') : ctx.slots
        if (!slots) { log('error', 'slots service unavailable'); disposeLocale(); return }
        const sidebar = typeof ctx.get === 'function' ? ctx.get('sidebarRight') : null
        const sidebarTabs = typeof ctx.get === 'function' ? ctx.get('sidebarRightTabs') : null
        const off = []
        try {
          off.push(slots.inject('sidebar.panellist', () => slots.register({
            name: 'sidebar.panellist', id: CAMERA_TAB_ID, order: 100,
            label: () => { try { return createFallbackT(currentLocale(ctx))('trigger') } catch { return 'Камера' } },
            locale: NS,
          }, SidebarTrigger)))
          off.push(slots.inject('main', () => slots.register({ name: 'main', key: CAMERA_TAB_ID }, CameraMainBridge)))
        } catch (error) { log('error', 'sidebar action registration failed', error) }
        try {
          if (typeof sidebar?.openTab === 'function' && typeof sidebarTabs?.register === 'function') {
            const disposers = []
            try {
              disposers.push(sidebarTabs.register({
                id: CAMERA_TAB_ID,
                kind: CAMERA_TAB_ID,
                keepMounted: true,
                priority: 'extension',
                title: () => { try { return createFallbackT(currentLocale(ctx))('title') } catch { return 'Камера' } },
                guide: [{ id: CAMERA_TAB_ID, order: 80, title: () => { try { return createFallbackT(currentLocale(ctx))('title') } catch { return 'Камера' } } }],
              }))
              disposers.push(slots.inject('sidebar.right.pane.tab', () => slots.register({
                name: 'sidebar.right.pane.tab', key: CAMERA_TAB_ID,
                inject: (sessionId) => ({ sessionId, t: createFallbackT(currentLocale(ctx)) }),
              }, CameraRightPane)))
            } catch (error) {
              for (const dispose of disposers.reverse()) { try { dispose() } catch {} }
              ctxGet = null
              log('error', 'right pane registration failed', error)
            }
            return () => {
              for (const dispose of disposers.reverse()) { try { dispose() } catch {} }
              for (const dispose of off.reverse()) { try { dispose() } catch {} }
              ctxGet = null
              disposeLocale()
            }
          }
        } catch (error) { log('error', 'right pane registration failed', error) }
        const onPageHide = () => {
          try {
            for (const [sid, view] of store.all()) {
              if (view.info && (view.info.client.connected || (view.info.pair && !view.info.pair.expired) || (view.info.auto && view.info.auto.enabled))) {
                navigator.sendBeacon(API + '/disconnect', new Blob([JSON.stringify({ sessionId: sid })], { type: 'application/json' }))
              }
            }
          } catch {}
        }
        window.addEventListener('pagehide', onPageHide)
        ctx.effect(() => () => {
          window.removeEventListener('pagehide', onPageHide)
          if (pendingCameraOpen && pendingCameraOpen.timer !== null) clearTimeout(pendingCameraOpen.timer)
          pendingCameraOpen = null
          for (const timer of pendingDisconnects.values()) clearTimeout(timer)
          pendingDisconnects.clear()
          for (const dispose of off.reverse()) { try { dispose() } catch {} }
          ctxGet = null
          disposeLocale()
        }, 'camera-live: client UI')
      },
    }
  },
})
