// Self-contained capture page served by the plugin's pairing listener.
// The pairing secret travels in the URL fragment and is sent only to capture API endpoints.
export const CAPTURE_HTML = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark light">
<title data-i18n="title">Камера для DSH</title>
<style>
  :root { color-scheme: dark; --bg:#0c1014; --card:#141b22; --line:#26323d; --text:#eff5f7; --muted:#97a8b4; --accent:#67d3b3; --accent-ink:#06261f; --danger:#ff837c; --warn:#ffca6b; --radius:22px; --overlay:rgba(13,19,24,.9); --overlay-line:rgba(255,255,255,.15); --overlay-text:#eff5f7; --overlay-accent:#67d3b3; --overlay-btn:rgba(255,255,255,.07); }
  @media (prefers-color-scheme: light) { :root { color-scheme: light; --bg:#eef3f1; --card:#ffffff; --line:#d6e1dd; --text:#14201f; --muted:#5b6d6a; --accent:#0d8a70; --accent-ink:#ffffff; --danger:#bc3f38; --warn:#93610b; --overlay:rgba(255,255,255,.92); --overlay-line:rgba(20,32,31,.14); --overlay-text:#14201f; --overlay-accent:#0d8a70; --overlay-btn:rgba(20,32,31,.05); } }
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  html, body { margin:0; min-height:100%; background:var(--bg); color:var(--text); font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  body { min-height:100dvh; display:flex; justify-content:center; padding: max(16px, env(safe-area-inset-top)) 14px max(18px, env(safe-area-inset-bottom)); }
  .shell { width:100%; max-width:560px; min-height:100%; display:flex; flex-direction:column; gap:14px; }
  header { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:2px 4px; }
  .brand { display:flex; align-items:center; gap:9px; font-size:13px; font-weight:650; letter-spacing:.02em; color:var(--muted); }
  .brand svg { width:18px; height:18px; color:var(--accent); }
  .pill { display:inline-flex; align-items:center; gap:7px; border:1px solid var(--line); border-radius:999px; padding:6px 11px; font-size:12px; font-weight:650; line-height:1; color:var(--muted); background:var(--card); white-space:nowrap; }
  .pill::before { content:""; width:7px; height:7px; border-radius:50%; background:var(--muted); }
  .pill[data-state="live"] { color:var(--accent); border-color:color-mix(in srgb, var(--accent) 40%, var(--line)); }
  .pill[data-state="live"]::before { background:var(--accent); box-shadow:0 0 0 4px color-mix(in srgb, var(--accent) 18%, transparent); animation:pulse 1.8s ease-in-out infinite; }
  .pill[data-state="paused"] { color:var(--warn); }
  .pill[data-state="paused"]::before { background:var(--warn); }
  .pill[data-state="error"] { color:var(--danger); }
  .pill[data-state="error"]::before { background:var(--danger); }
  @keyframes pulse { 50% { opacity:.45; } }
  @media (prefers-reduced-motion: reduce) { .pill[data-state="live"]::before { animation:none; } }
  .viewport { position:relative; width:100%; aspect-ratio:4/3; max-height:60dvh; border-radius:var(--radius); overflow:hidden; background:#090d11; border:1px solid var(--line); box-shadow:0 18px 50px rgba(0,0,0,.22); }
  .viewport.is-live { touch-action:none; }
  video { width:100%; height:100%; object-fit:contain; display:block; background:#090d11; transform-origin:center center; }
  .zoomBar { position:absolute; left:50%; bottom:8px; transform:translateX(-50%); z-index:3; display:grid; grid-template-columns:44px minmax(56px,1fr) 44px auto; align-items:center; gap:6px; width:min(360px, calc(100% - 16px)); padding:4px; border:1px solid var(--overlay-line); border-radius:16px; background:var(--overlay); color:var(--overlay-text); box-shadow:0 8px 24px rgba(0,0,0,.28); -webkit-backdrop-filter:blur(12px); backdrop-filter:blur(12px); }
  .zoomBar[hidden] { display:none; }
  .zoomBar button { width:44px; min-width:44px; height:44px; min-height:44px; padding:0; border-radius:12px; border-color:var(--overlay-line); background:var(--overlay-btn); color:var(--overlay-text); font-size:20px; line-height:1; user-select:none; -webkit-user-select:none; -webkit-tap-highlight-color:transparent; }
  .zoomBar button.zoomReset { width:auto; min-width:58px; padding:0 10px; font-size:13px; font-weight:700; font-variant-numeric:tabular-nums; color:var(--overlay-accent); }
  .zoomBar button:focus-visible { outline-color:var(--overlay-accent); }
  .zoomRange { width:100%; min-width:0; height:44px; margin:0; padding:0; appearance:none; -webkit-appearance:none; background:transparent; accent-color:var(--overlay-accent); cursor:pointer; }
  .zoomRange:focus-visible { outline:2px solid var(--overlay-accent); outline-offset:-4px; border-radius:10px; }
  .zoomRange::-webkit-slider-runnable-track { height:4px; border-radius:999px; background:var(--overlay-line); }
  .zoomRange::-webkit-slider-thumb { -webkit-appearance:none; width:22px; height:22px; margin-top:-9px; border-radius:50%; background:var(--overlay-accent); border:2px solid var(--overlay); box-shadow:0 1px 4px rgba(0,0,0,.3); }
  .zoomRange::-moz-range-track { height:4px; border-radius:999px; background:var(--overlay-line); }
  .zoomRange::-moz-range-thumb { width:22px; height:22px; border-radius:50%; background:var(--overlay-accent); border:2px solid var(--overlay); box-shadow:0 1px 4px rgba(0,0,0,.3); }
  .zoomRange:disabled { cursor:default; opacity:.5; }
  .zoomHint { margin:-6px 4px 0; font-size:12px; line-height:1.4; color:var(--muted); }
  .empty { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; gap:16px; padding:26px; background:radial-gradient(120% 120% at 50% 0%, #1c2a33 0%, #0b1015 68%); color:#eff5f7; }
  .empty[hidden] { display:none; }
  .viewport:has(> .empty:not([hidden])) { aspect-ratio:auto; max-height:none; height:auto; }
  .viewport:has(> .empty:not([hidden])) .empty { position:relative; inset:auto; }
  .viewport:has(> .empty:not([hidden])) video { position:absolute; inset:0; }
  .emptyIcon { width:62px; height:62px; border-radius:20px; display:grid; place-items:center; background:rgba(103,211,179,.13); color:#67d3b3; border:1px solid rgba(103,211,179,.26); }
  .emptyIcon svg { width:30px; height:30px; }
  .empty h1 { margin:0; font-size:clamp(22px, 6vw, 29px); line-height:1.12; letter-spacing:-.025em; max-width:17ch; }
  .empty p { margin:0; max-width:33ch; font-size:14px; line-height:1.55; color:#a9bac4; }
  .hint { font-size:12px; color:var(--muted); }
  .note { display:flex; gap:10px; align-items:flex-start; padding:12px 2px 0; color:var(--muted); font-size:12.5px; line-height:1.5; }
  .note svg { flex:0 0 auto; width:16px; height:16px; margin-top:1px; color:var(--accent); }
  h2 { margin:0 0 5px; font-size:19px; line-height:1.25; letter-spacing:-.01em; }
  .detail { margin:0; color:var(--muted); font-size:14px; line-height:1.55; }
  .detail[hidden] { display:none; }
  .actions { display:flex; flex-wrap:wrap; gap:10px; }
  .actions[hidden] { display:none; }
  button { appearance:none; min-height:48px; border-radius:14px; border:1px solid var(--line); background:var(--card); color:var(--text); font:inherit; font-size:14px; font-weight:650; padding:0 18px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:8px; transition:transform .12s ease, opacity .12s ease, background .12s ease; touch-action:manipulation; }
  button:active { transform:scale(.98); }
  button:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
  button[disabled] { opacity:.5; cursor:default; }
  button.primary { background:var(--accent); border-color:transparent; color:var(--accent-ink); }
  button.ghost { background:transparent; }
  button.danger { color:var(--danger); }
  .grow { flex:1 1 auto; }
  .errorBox { display:none; border:1px solid color-mix(in srgb, var(--danger) 42%, var(--line)); border-radius:16px; padding:12px 14px; font-size:13px; line-height:1.5; color:var(--danger); background:color-mix(in srgb, var(--danger) 8%, var(--card)); }
  .errorBox[data-show="1"] { display:block; }
  footer { margin-top:auto; padding-top:4px; }
  @media (max-height:680px) { .viewport { aspect-ratio:auto; height:44dvh; } .note { display:none; } }
</style>
</head>
<body>
<main class="shell">
  <header>
    <div class="brand">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h7A2.5 2.5 0 0 1 16 8.5v7A2.5 2.5 0 0 1 13.5 18h-7A2.5 2.5 0 0 1 4 15.5z"/><path d="m16 10 4-2.2v8.4L16 14"/></svg>
      <span data-i18n="brand">DSH · Камера</span>
    </div>
    <span class="pill" id="pill" data-state="idle" data-i18n="stateIdle">Не подключено</span>
  </header>

  <section class="viewport" aria-label="Предпросмотр камеры" data-i18n-aria="previewLabel">
    <video id="video" autoplay muted playsinline></video>
    <div class="empty" id="empty">
      <div class="emptyIcon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h7A2.5 2.5 0 0 1 16 8.5v7A2.5 2.5 0 0 1 13.5 18h-7A2.5 2.5 0 0 1 4 15.5z"/><path d="m16 10 4-2.2v8.4L16 14"/></svg>
      </div>
      <div>
        <h1 id="emptyTitle" data-i18n="emptyTitle">Камера для ассистента</h1>
        <p id="emptyText" data-i18n="emptyText">Нажмите кнопку ниже. Браузер спросит разрешение на камеру — без него страница ничего не передаёт.</p>
      </div>
      <button class="primary" id="startBtn" type="button" data-i18n="start">Включить камеру</button>
      <span class="hint" id="emptyHint" data-i18n="emptyHint">Нажмите один раз — дальше кадр обновляется сам</span>
    </div>
    <div class="zoomBar" id="zoomBar" role="group" aria-label="Управление масштабом камеры" aria-describedby="zoomHint" data-i18n-aria="zoomControls" hidden>
      <button id="zoomOutBtn" type="button" aria-label="Уменьшить масштаб" data-i18n-aria="zoomOut">−</button>
      <input class="zoomRange" id="zoomRange" type="range" min="1" max="4" step="0.1" value="1" aria-label="Масштаб камеры" aria-valuetext="1.0×" data-i18n-aria="zoomRange">
      <button id="zoomInBtn" type="button" aria-label="Увеличить масштаб" data-i18n-aria="zoomIn">+</button>
      <button class="zoomReset" id="zoomResetBtn" type="button" aria-label="Сбросить масштаб" data-i18n-aria="zoomReset">1.0×</button>
    </div>
  </section>
  <p class="zoomHint" id="zoomHint" data-i18n="zoomHint" hidden>Щипок по кадру — приблизить</p>

  <div class="errorBox" id="errorBox" role="alert"></div>

  <section aria-live="polite">
    <h2 id="heading" data-i18n="idleHeading">Камера выключена</h2>
    <p class="detail" id="detail" data-i18n="idleDetail">Кадры пойдут только в ту сессию DSH, из которой открыта эта страница.</p>
  </section>

  <div class="actions" id="actions" hidden>
    <button class="primary grow" id="pauseBtn" type="button" data-i18n="pause">Пауза</button>
    <button id="switchBtn" type="button" data-i18n="switchCamera">Сменить камеру</button>
    <button class="danger" id="stopBtn" type="button" data-i18n="stop">Выключить</button>
  </div>

  <footer class="note">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 5 6v5c0 4.4 2.8 8.1 7 10 4.2-1.9 7-5.6 7-10V6z"/><path d="m9 12 2 2 4-4"/></svg>
    <span data-i18n="footer">Это предпросмотр: в историю попадают только кадры, отправленные из DSH — вручную или включённым автоанализом. Закрытие страницы выключает камеру.</span>
  </footer>
</main>
<script>
(function () {
  'use strict';
  var LOCALES = {
    ru: {
      title: 'Камера для DSH',
      brand: 'DSH · Камера',
      previewLabel: 'Предпросмотр камеры',
      stateIdle: 'Не подключено',
      stateConnecting: 'Подключение…',
      stateLive: 'В эфире',
      statePaused: 'Пауза',
      stateStopped: 'Выключено',
      stateNoLink: 'Нет ссылки',
      stateNoAccess: 'Нет доступа',
      stateConnectionLost: 'Связь потеряна',
      start: 'Включить камеру',
      retry: 'Повторить',
      requesting: 'Запрашиваем доступ…',
      pause: 'Пауза',
      resume: 'Продолжить',
      switchCamera: 'Сменить камеру',
      stop: 'Выключить',
      zoomControls: 'Управление масштабом камеры',
      zoomOut: 'Уменьшить масштаб',
      zoomIn: 'Увеличить масштаб',
      zoomRange: 'Масштаб камеры',
      zoomReset: 'Сбросить масштаб',
      zoomHint: 'Щипок по кадру — приблизить',
      emptyTitle: 'Камера для ассистента',
      emptyText: 'Нажмите кнопку ниже. Браузер спросит разрешение на камеру — без него страница ничего не передаёт.',
      emptyHint: 'Нажмите один раз — дальше кадр обновляется сам',
      idleHeading: 'Камера выключена',
      idleDetail: 'Кадры пойдут только в ту сессию DSH, из которой открыта эта страница.',
      errorDetail: 'Разрешите доступ к камере в браузере или вернитесь в DSH и создайте новую ссылку.',
      closedDetail: 'Закройте эту страницу. Для новой трансляции откройте новую ссылку из DSH.',
      endedTitle: 'Показ завершён',
      notStartedTitle: 'Камера не включена',
      incompleteTitle: 'Ссылка неполная',
      incompleteText: 'Вернитесь в DSH, нажмите «Подключить телефон» или «Включить камеру ПК» и откройте новую ссылку.',
      requestingHeading: 'Запрашиваем доступ к камере',
      requestingDetail: 'Подтвердите разрешение во всплывающем окне браузера.',
      liveHeading: 'Камера включена',
      liveDetail: 'Кадры обновляются. Отправьте кадр ассистенту кнопкой в панели DSH.',
      liveDetailAuto: 'Камера передаёт кадры. В DSH включён автоанализ — ответы появятся в чате.',
      resumedDetail: 'Кадры снова обновляются. Отправьте кадр ассистенту кнопкой в панели DSH.',
      pausedHeading: 'Камера на паузе',
      pausedDetail: 'Новые кадры в DSH не передаются. Предпросмотр остаётся на этом устройстве. В DSH показан последний переданный кадр.',
      footer: 'Это предпросмотр: в историю попадают только кадры, отправленные из DSH — вручную или включённым автоанализом. Закрытие страницы выключает камеру.',
      errPermission: 'Браузер не дал доступ к камере. Разрешите камеру для этой страницы в настройках сайта и нажмите «Повторить».',
      errNotFound: 'Камера не найдена. Подключите камеру и нажмите «Повторить».',
      errBusy: 'Камера занята другим приложением. Закройте его и нажмите «Повторить».',
      errOverconstrained: 'Камера не поддерживает выбранный режим. Нажмите «Повторить».',
      errCameraUnknown: 'Не удалось включить камеру. Нажмите «Повторить».',
      errUnsupported: 'Браузер не умеет захватывать камеру на этой странице. Откройте ссылку в актуальном Chrome, Edge или Safari.',
      errSwitch: 'Не удалось переключить камеру. Оставлена прежняя.',
      errNetwork: 'Нет связи с DSH. Проверьте, что компьютер и телефон в одной сети. Как только связь вернётся, кадры снова пойдут автоматически.',
      errFrameBadImage: 'Кадр не принят: изображение повреждено или имеет неподдерживаемый формат. Уменьшите разрешение или перезапустите камеру.',
      errFrameTooLarge: 'Кадр не принят: размер слишком большой. Уменьшите разрешение или перезапустите камеру.',
      errFrameGeneric: 'Сервер не принял кадр. Попробуйте ещё раз.',
      errPairRejected: 'Ссылка не принята (HTTP {status}). Создайте новую ссылку в DSH.',
      errLinkExpired: 'Ссылка больше не действует. Вернитесь в DSH и создайте новую ссылку.',
      errDeviceBusy: 'Эту камеру уже использует другая вкладка. Вернитесь в DSH и создайте новую ссылку.',
      errTrackEnded: 'Камера отключилась. Вернитесь в DSH и создайте новую ссылку, чтобы продолжить.',
      stoppedText: 'Камера выключена. Вернитесь в DSH, чтобы начать снова.'
    },
    en: {
      title: 'Camera for DSH',
      brand: 'DSH · Camera',
      previewLabel: 'Camera preview',
      stateIdle: 'Not connected',
      stateConnecting: 'Connecting…',
      stateLive: 'Live',
      statePaused: 'Paused',
      stateStopped: 'Off',
      stateNoLink: 'No link',
      stateNoAccess: 'No access',
      stateConnectionLost: 'Connection lost',
      start: 'Turn on camera',
      retry: 'Try again',
      requesting: 'Requesting access…',
      pause: 'Pause',
      resume: 'Resume',
      switchCamera: 'Switch camera',
      stop: 'Turn off',
      zoomControls: 'Camera zoom controls',
      zoomOut: 'Zoom out',
      zoomIn: 'Zoom in',
      zoomRange: 'Camera zoom',
      zoomReset: 'Reset zoom',
      zoomHint: 'Pinch the preview to zoom in',
      emptyTitle: 'Camera for the assistant',
      emptyText: 'Press the button below. Your browser will ask for camera permission — without it, this page sends nothing.',
      emptyHint: 'Press once — frames update automatically from then on',
      idleHeading: 'Camera is off',
      idleDetail: 'Frames will go only to the DSH session that opened this page.',
      errorDetail: 'Allow camera access in your browser, or return to DSH and create a new link.',
      closedDetail: 'Close this page. To start a new stream, open a new link from DSH.',
      endedTitle: 'Preview ended',
      notStartedTitle: 'Camera not started',
      incompleteTitle: 'Incomplete link',
      incompleteText: 'Return to DSH, select “Connect phone” or “Turn on PC camera”, and open a new link.',
      requestingHeading: 'Requesting camera access',
      requestingDetail: 'Confirm the permission in your browser’s prompt.',
      liveHeading: 'Camera is on',
      liveDetail: 'Frames are updating. Send a frame to the assistant using the button in the DSH panel.',
      liveDetailAuto: 'The camera is sending frames. Auto-analysis is on in DSH — replies will appear in the chat.',
      resumedDetail: 'Frames are updating again. Send a frame to the assistant using the button in the DSH panel.',
      pausedHeading: 'Camera is paused',
      pausedDetail: 'No new frames are sent to DSH. The preview stays on this device. DSH shows the last frame sent.',
      footer: 'This is a preview: only frames sent from DSH enter history — manually or with auto-analysis enabled. Closing the page turns off the camera.',
      errPermission: 'The browser denied camera access. Allow camera access for this page in site settings and select “Try again”.',
      errNotFound: 'No camera found. Connect a camera and select “Try again”.',
      errBusy: 'The camera is in use by another app. Close it and select “Try again”.',
      errOverconstrained: 'The camera does not support the selected mode. Select “Try again”.',
      errCameraUnknown: 'Could not turn on the camera. Select “Try again”.',
      errUnsupported: 'This browser cannot capture the camera on this page. Open the link in a current version of Chrome, Edge, or Safari.',
      errSwitch: 'Could not switch the camera. The previous camera is still active.',
      errNetwork: 'No connection to DSH. Make sure the computer and phone are on the same network. Frames will resume automatically when the connection returns.',
      errFrameBadImage: 'Frame rejected: the image is damaged or in an unsupported format. Lower the resolution or restart the camera.',
      errFrameTooLarge: 'Frame rejected: it is too large. Lower the resolution or restart the camera.',
      errFrameGeneric: 'The server did not accept the frame. Try again.',
      errPairRejected: 'The link was not accepted (HTTP {status}). Create a new link in DSH.',
      errLinkExpired: 'This link is no longer valid. Return to DSH and create a new link.',
      errDeviceBusy: 'Another tab is already using this camera. Return to DSH and create a new link.',
      errTrackEnded: 'The camera disconnected. Return to DSH and create a new link to continue.',
      stoppedText: 'Camera turned off. Return to DSH to start again.'
    },
    zh: {
      title: 'DSH 摄像头',
      brand: 'DSH · 摄像头',
      previewLabel: '摄像头预览',
      stateIdle: '未连接',
      stateConnecting: '正在连接…',
      stateLive: '实时',
      statePaused: '已暂停',
      stateStopped: '已关闭',
      stateNoLink: '缺少链接',
      stateNoAccess: '无访问权限',
      stateConnectionLost: '连接中断',
      start: '开启摄像头',
      retry: '重试',
      requesting: '正在请求权限…',
      pause: '暂停',
      resume: '继续',
      switchCamera: '切换摄像头',
      stop: '关闭',
      zoomControls: '摄像头缩放控制',
      zoomOut: '缩小画面',
      zoomIn: '放大画面',
      zoomRange: '摄像头缩放',
      zoomReset: '重置缩放',
      zoomHint: '在预览画面上双指捏合即可放大',
      emptyTitle: '助手摄像头',
      emptyText: '请按下方按钮。浏览器会请求摄像头权限；未授权时，此页面不会发送任何内容。',
      emptyHint: '按一次即可，之后画面会自动更新',
      idleHeading: '摄像头已关闭',
      idleDetail: '画面只会发送到打开此页面的 DSH 会话。',
      errorDetail: '请在浏览器中允许访问摄像头，或返回 DSH 创建新链接。',
      closedDetail: '请关闭此页面。如需重新传输，请从 DSH 打开新链接。',
      endedTitle: '预览已结束',
      notStartedTitle: '摄像头未开启',
      incompleteTitle: '链接不完整',
      incompleteText: '请返回 DSH，点击“连接手机”或“开启电脑摄像头”，然后打开新链接。',
      requestingHeading: '正在请求摄像头权限',
      requestingDetail: '请在浏览器弹窗中确认授权。',
      liveHeading: '摄像头已开启',
      liveDetail: '画面正在更新。请使用 DSH 面板中的按钮将画面发送给助手。',
      liveDetailAuto: '摄像头正在发送画面。DSH 已开启自动分析，回复会显示在聊天中。',
      resumedDetail: '画面已恢复更新。请使用 DSH 面板中的按钮将画面发送给助手。',
      pausedHeading: '摄像头已暂停',
      pausedDetail: '不会向 DSH 发送新画面。预览仅保留在此设备上。DSH 显示上次发送的画面。',
      footer: '这只是预览：只有从 DSH 发送的帧才会进入历史记录——手动发送或开启自动分析时发送。关闭页面会关闭摄像头。',
      errPermission: '浏览器未授予摄像头访问权限。请在网站设置中允许此页面使用摄像头，然后点击“重试”。',
      errNotFound: '未找到摄像头。请连接摄像头，然后点击“重试”。',
      errBusy: '摄像头正被其他应用占用。请关闭该应用，然后点击“重试”。',
      errOverconstrained: '摄像头不支持所选模式。请点击“重试”。',
      errCameraUnknown: '无法开启摄像头。请点击“重试”。',
      errUnsupported: '此浏览器无法在此页面捕获摄像头。请使用最新版 Chrome、Edge 或 Safari 打开链接。',
      errSwitch: '无法切换摄像头，仍使用之前的摄像头。',
      errNetwork: '无法连接到 DSH。请确认电脑和手机位于同一网络。连接恢复后，画面会自动继续发送。',
      errFrameBadImage: '画面未被接受：图像已损坏或格式不受支持。请降低分辨率或重新启动摄像头。',
      errFrameTooLarge: '画面未被接受：文件过大。请降低分辨率或重新启动摄像头。',
      errFrameGeneric: '服务器未接受此画面。请重试。',
      errPairRejected: '链接未被接受（HTTP {status}）。请在 DSH 中创建新链接。',
      errLinkExpired: '链接已失效。请返回 DSH 创建新链接。',
      errDeviceBusy: '另一个标签页正在使用此摄像头。请返回 DSH 创建新链接。',
      errTrackEnded: '摄像头已断开连接。请返回 DSH 创建新链接以继续。',
      stoppedText: '摄像头已关闭。请返回 DSH 重新开始。'
    }
  };
  function hasKey(object, key) { return Object.prototype.hasOwnProperty.call(object, key); }
  var requestedLang = '';
  try {
    requestedLang = String(new URLSearchParams(location.search).get('lang') || '').toLowerCase();
  } catch (_e) {}
  var lang = hasKey(LOCALES, requestedLang) ? requestedLang : 'ru';
  var L = LOCALES[lang];
  function t(key, vars) {
    var text = hasKey(L, key) ? L[key] : LOCALES.ru[key];
    if (text == null) text = key;
    text = String(text);
    if (vars) {
      for (var name in vars) {
        if (hasKey(vars, name)) text = text.split('{' + name + '}').join(String(vars[name]));
      }
    }
    return text;
  }
  document.documentElement.lang = lang;
  document.title = t('title');
  var i18nNodes = document.querySelectorAll('[data-i18n]');
  for (var i = 0; i < i18nNodes.length; i++) {
    i18nNodes[i].textContent = t(i18nNodes[i].getAttribute('data-i18n'));
  }
  var ariaNodes = document.querySelectorAll('[data-i18n-aria]');
  for (var j = 0; j < ariaNodes.length; j++) {
    ariaNodes[j].setAttribute('aria-label', t(ariaNodes[j].getAttribute('data-i18n-aria')));
  }

  var token = '';
  try {
    var raw = location.hash ? location.hash.slice(1) : '';
    token = decodeURIComponent(raw);
  } catch (_e) { token = ''; }
  var deviceId = '';
  try {
    deviceId = sessionStorage.getItem('dsh-camera-device') || '';
    if (!deviceId) {
      deviceId = (window.crypto && typeof crypto.randomUUID === 'function')
        ? crypto.randomUUID()
        : 'dev-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
      sessionStorage.setItem('dsh-camera-device', deviceId);
    }
  } catch (_e) { deviceId = 'dev-' + Date.now().toString(36); }

  var $ = function (id) { return document.getElementById(id); };
  var video = $('video');
  var empty = $('empty');
  var emptyTitle = $('emptyTitle');
  var emptyText = $('emptyText');
  var startBtn = $('startBtn');
  var emptyHint = $('emptyHint');
  var pill = $('pill');
  var heading = $('heading');
  var detail = $('detail');
  var actions = $('actions');
  var pauseBtn = $('pauseBtn');
  var switchBtn = $('switchBtn');
  var stopBtn = $('stopBtn');
  var errorBox = $('errorBox');
  var viewport = document.querySelector('.viewport');
  var zoomBar = $('zoomBar');
  var zoomRange = $('zoomRange');
  var zoomOutBtn = $('zoomOutBtn');
  var zoomInBtn = $('zoomInBtn');
  var zoomResetBtn = $('zoomResetBtn');
  var zoomHint = $('zoomHint');

  var FRAME_MS = 650;
  var stream = null;
  var switchCandidate = null;
  var captureTimer = 0;
  var heartbeatTimer = 0;
  var started = false;
  var paused = false;
  var inFlight = false;
  var leaving = false;
  var touch = (navigator.maxTouchPoints || 0) > 0 || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '');
  var facingMode = touch ? 'environment' : 'user';
  var lastSentAt = 0;
  var generation = 0;
  var startPending = false;
  var startSeq = 0;
  var switchSeq = 0;
  var ZOOM_SOFT_MAX = 4;
  var ZOOM_NATIVE_MAX = 8;
  var ZOOM_BUTTON_STEP = 0.5;
  var ZOOM_APPLY_GAP_MS = 80;
  var ZOOM_APPLY_TIMEOUT_MS = 1200;
  var zoomValue = 1;
  var zoomMode = 'software';
  var zoomTrack = null;
  var zoomNative = { min: 1, max: ZOOM_SOFT_MAX, step: 0.1 };
  var zoomEpoch = 0;
  var zoomApplied = 1;
  var zoomApplyTimer = 0;
  var zoomApplyWatchdog = 0;
  var zoomApplyPromise = null;
  var zoomLastApplyAt = 0;
  var pinch = null;
  var gestureActive = false;
  var gestureBaseZoom = 1;

  function setPill(state, text) { pill.dataset.state = state; pill.textContent = text; }
  function showError(message) {
    if (message) { errorBox.textContent = message; errorBox.dataset.show = '1'; }
    else { errorBox.textContent = ''; errorBox.dataset.show = '0'; }
  }
  function setHeading(title, text) { heading.textContent = title; detail.textContent = text; }

  function stopMedia(media) {
    if (!media) return;
    try {
      media.getTracks().forEach(function (track) {
        try { track.onended = null; } catch (_e) {}
        try { track.stop(); } catch (_e) {}
      });
    } catch (_e) {}
  }
  function stopTracks() {
    var media = stream;
    var pending = switchCandidate;
    stream = null;
    switchCandidate = null;
    stopMedia(media);
    if (pending && pending !== media) stopMedia(pending);
    try { video.pause(); } catch (_e) {}
    video.srcObject = null;
  }
  function releaseCandidate(media) {
    if (!media) return;
    stopMedia(media);
    try {
      if (video.srcObject === media) {
        try { video.pause(); } catch (_e) {}
        video.srcObject = null;
      }
    } catch (_e) {}
    if (stream === media) stream = null;
    if (switchCandidate === media) switchCandidate = null;
  }
  function bindTrackEnded(media) {
    if (!media) return;
    try {
      media.getVideoTracks().forEach(function (track) {
        track.onended = function () {
          if (!started || leaving || stream !== media) return;
          endWith(t('errTrackEnded'));
        };
      });
    } catch (_e) {}
  }
  function clearZoomTimers() {
    if (zoomApplyTimer) { clearTimeout(zoomApplyTimer); zoomApplyTimer = 0; }
    // Do not cancel a watchdog for an applyConstraints promise that is already
    // in flight: it must settle even after stop/switch, otherwise a stale tick
    // could keep inFlight=true and block the next camera session.
  }
  function clearTimers() {
    if (captureTimer) { clearTimeout(captureTimer); captureTimer = 0; }
    if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = 0; }
    clearZoomTimers();
  }

  function formatZoom(value) { return value.toFixed(1) + '×'; }
  function zoomMax() { return zoomMode === 'native' ? zoomNative.max : ZOOM_SOFT_MAX; }
  function clampZoom(value) {
    if (!isFinite(value)) value = 1;
    return Math.max(1, Math.min(zoomMax(), value));
  }
  function quantizeZoom(value) {
    value = clampZoom(value);
    if (zoomMode !== 'native') return Math.round(value * 1000) / 1000;
    var step = zoomNative.step;
    var q = zoomNative.min + Math.round((value - zoomNative.min) / step) * step;
    if (value >= zoomNative.max - 1e-9 || q > zoomNative.max) q = zoomNative.max;
    return Math.round(clampZoom(q) * 1000) / 1000;
  }
  function updateZoomControls() {
    var max = zoomMax();
    zoomRange.min = '1';
    zoomRange.max = String(max);
    zoomRange.step = zoomMode === 'native' ? String(zoomNative.step) : '0.1';
    zoomRange.value = String(zoomValue);
    zoomRange.disabled = !started || leaving;
    zoomRange.setAttribute('aria-valuetext', formatZoom(zoomValue));
    zoomOutBtn.disabled = !started || leaving || zoomValue <= 1.0005;
    zoomInBtn.disabled = !started || leaving || zoomValue >= max - 0.0005;
    zoomResetBtn.textContent = formatZoom(zoomValue);
    zoomResetBtn.setAttribute('aria-label', t('zoomReset') + ': ' + formatZoom(zoomValue));
    if (zoomMode === 'software' && zoomValue > 1.0005) video.style.transform = 'scale(' + zoomValue + ')';
    else video.style.transform = '';
  }
  function syncZoomVisibility() {
    var active = started && !leaving;
    zoomBar.hidden = !active;
    zoomHint.hidden = !active;
    viewport.classList.toggle('is-live', active);
  }
  function resetZoom() {
    zoomEpoch += 1;
    clearZoomTimers();
    zoomValue = 1;
    zoomMode = 'software';
    zoomTrack = null;
    zoomNative = { min: 1, max: ZOOM_SOFT_MAX, step: 0.1 };
    zoomApplied = 1;
    zoomApplyPromise = null;
    zoomLastApplyAt = 0;
    pinch = null;
    gestureActive = false;
    gestureBaseZoom = 1;
    updateZoomControls();
    syncZoomVisibility();
  }
  function failNativeZoom(epoch, track) {
    if (epoch !== zoomEpoch || zoomMode !== 'native' || zoomTrack !== track) return;
    // Best effort: undo any hardware zoom before applying the software crop.
    // Some browsers reject applyConstraints, some ignore it silently; a
    // rejected or unsupported native path must never break the stream.
    try {
      var resetRequest = track.applyConstraints({ advanced: [{ zoom: zoomNative.min }] });
      if (resetRequest && typeof resetRequest.catch === 'function') resetRequest.catch(function () {});
    } catch (_e) {}
    zoomEpoch += 1;
    clearZoomTimers();
    zoomMode = 'software';
    zoomTrack = null;
    zoomNative = { min: 1, max: ZOOM_SOFT_MAX, step: 0.1 };
    zoomApplied = 1;
    zoomApplyPromise = null;
    zoomValue = clampZoom(zoomValue);
    updateZoomControls();
    syncZoomVisibility();
  }
  function applyNativeZoom(target, epoch) {
    var track = zoomTrack;
    if (!track) return Promise.resolve();
    zoomLastApplyAt = Date.now();
    return new Promise(function (resolve) {
      var settled = false;
      var watchdog = setTimeout(function () {
        if (settled) return;
        settled = true;
        if (zoomApplyWatchdog === watchdog) zoomApplyWatchdog = 0;
        if (epoch === zoomEpoch) failNativeZoom(epoch, track);
        resolve();
      }, ZOOM_APPLY_TIMEOUT_MS);
      zoomApplyWatchdog = watchdog;
      function finish(ok) {
        if (settled) return;
        settled = true;
        clearTimeout(watchdog);
        if (zoomApplyWatchdog === watchdog) zoomApplyWatchdog = 0;
        if (epoch === zoomEpoch && zoomMode === 'native' && zoomTrack === track && started && !leaving) {
          if (ok) zoomApplied = target;
          else failNativeZoom(epoch, track);
        }
        resolve();
      }
      try {
        var request = track.applyConstraints({ advanced: [{ zoom: target }] });
        if (request && typeof request.then === 'function') request.then(function () { finish(true); }, function () { finish(false); });
        else finish(true);
      } catch (_e) { finish(false); }
    });
  }
  async function ensureNativeZoom() {
    if (zoomMode !== 'native' || !zoomTrack) return;
    var epoch = zoomEpoch;
    while (zoomMode === 'native' && epoch === zoomEpoch && started && !leaving) {
      var target = quantizeZoom(zoomValue);
      if (zoomApplied === target && !zoomApplyPromise) return;
      if (zoomApplyPromise) {
        try { await zoomApplyPromise; } catch (_e) {}
        continue;
      }
      var promise = applyNativeZoom(target, epoch);
      zoomApplyPromise = promise;
      await promise;
      if (zoomApplyPromise === promise) zoomApplyPromise = null;
    }
  }
  function scheduleNativeZoom(delay) {
    if (zoomMode !== 'native' || !started || leaving || zoomApplyTimer) return;
    var wait = typeof delay === 'number' ? delay : Math.max(0, ZOOM_APPLY_GAP_MS - (Date.now() - zoomLastApplyAt));
    zoomApplyTimer = setTimeout(function () {
      zoomApplyTimer = 0;
      void ensureNativeZoom();
    }, wait);
  }
  function setZoom(value) {
    if (!started || leaving) return;
    var next = quantizeZoom(value);
    var changed = Math.abs(next - zoomValue) > 0.0005;
    zoomValue = next;
    updateZoomControls();
    if (changed && zoomMode === 'native') scheduleNativeZoom();
  }
  function activateZoomFor(media) {
    resetZoom();
    var track = null;
    try {
      var tracks = media && typeof media.getVideoTracks === 'function' ? media.getVideoTracks() : [];
      if (tracks && tracks.length) track = tracks[0];
    } catch (_e) {}
    if (track && typeof track.applyConstraints === 'function' && typeof track.getCapabilities === 'function') {
      var caps = null;
      try { caps = track.getCapabilities(); } catch (_e) {}
      var z = caps && caps.zoom;
      var min = z && Number(z.min);
      var max = z && Number(z.max);
      var step = z && Number(z.step);
      if (isFinite(min) && isFinite(max) && min <= 1.05 && max > 1.1) {
        if (!isFinite(step) || step <= 0) step = 0.1;
        step = Math.max(0.01, Math.min(1, step));
        zoomMode = 'native';
        zoomTrack = track;
        zoomNative = { min: 1, max: Math.min(ZOOM_NATIVE_MAX, max), step: step };
        zoomApplied = NaN;
      }
    }
    updateZoomControls();
    syncZoomVisibility();
    if (zoomMode === 'native') scheduleNativeZoom(0);
  }

  async function post(path, body, keepalive) {
    var headers = { 'Content-Type': 'application/json' };
    if (path === '/api/frame') {
      headers['X-Camera-Token'] = token;
      headers['X-Camera-Device'] = deviceId;
    }
    var response = await fetch(path, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(body),
      keepalive: keepalive === true,
      cache: 'no-store',
    });
    var payload = null;
    try { payload = await response.json(); } catch (_e) {}
    return { status: response.status, ok: response.ok && payload && payload.ok === true, payload: payload || {} };
  }

  function explainCameraError(error) {
    var name = error && error.name ? error.name : '';
    if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') return t('errPermission');
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return t('errNotFound');
    if (name === 'NotReadableError' || name === 'TrackStartError') return t('errBusy');
    if (name === 'OverconstrainedError') return t('errOverconstrained');
    return t('errCameraUnknown');
  }

  function showMissingLink() {
    empty.hidden = false;
    actions.hidden = true;
    startBtn.hidden = true;
    startBtn.disabled = false;
    emptyHint.hidden = true;
    emptyTitle.textContent = t('incompleteTitle');
    emptyText.textContent = t('incompleteText');
    setPill('error', t('stateNoLink'));
    setHeading(t('idleHeading'), t('idleDetail'));
  }

  function showIdleError(message) {
    started = false;
    paused = false;
    generation += 1;
    clearTimers();
    stopTracks();
    resetZoom();
    empty.hidden = false;
    actions.hidden = true;
    startBtn.hidden = false;
    startBtn.disabled = false;
    startBtn.textContent = t('retry');
    emptyHint.hidden = false;
    emptyTitle.textContent = t('notStartedTitle');
    emptyText.textContent = message;
    setPill('error', t('stateNoAccess'));
    setHeading(t('idleHeading'), t('errorDetail'));
    switchBtn.disabled = false;
    pauseBtn.textContent = t('pause');
  }

  function showLanding() {
    started = false;
    paused = false;
    clearTimers();
    stopTracks();
    resetZoom();
    showError('');
    empty.hidden = false;
    actions.hidden = true;
    startBtn.hidden = false;
    startBtn.disabled = false;
    startBtn.textContent = t('start');
    emptyHint.hidden = false;
    emptyTitle.textContent = t('emptyTitle');
    emptyText.textContent = t('emptyText');
    pauseBtn.textContent = t('pause');
    switchBtn.disabled = false;
    setPill('idle', t('stateIdle'));
    setHeading(t('idleHeading'), t('idleDetail'));
  }

  function endWith(message) {
    started = false;
    paused = false;
    startPending = false;
    generation += 1;
    clearTimers();
    stopTracks();
    resetZoom();
    empty.hidden = false;
    actions.hidden = true;
    startBtn.hidden = true;
    startBtn.disabled = false;
    emptyHint.hidden = true;
    switchBtn.disabled = false;
    pauseBtn.textContent = t('pause');
    emptyTitle.textContent = t('endedTitle');
    emptyText.textContent = message;
    setPill('idle', t('stateStopped'));
    setHeading(t('idleHeading'), t('closedDetail'));
    showError('');
  }

  function handleExpired(status, payload) {
    if (leaving) return false;
    if (status === 410 || (payload && payload.error === 'pair-expired')) {
      endWith(t('errLinkExpired'));
      return true;
    }
    if (status === 409 || (payload && payload.error === 'device-mismatch')) {
      endWith(t('errDeviceBusy'));
      return true;
    }
    return false;
  }

  function makeFrame() {
    var vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh) return null;
    var maxSide = 1280;
    var scale = Math.min(1, maxSide / Math.max(vw, vh));
    var w = Math.max(1, Math.round(vw * scale));
    var h = Math.max(1, Math.round(vh * scale));
    var canvas = makeFrame.canvas || (makeFrame.canvas = document.createElement('canvas'));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    var ctx = canvas.getContext('2d', { alpha: false });
    var factor = zoomMode === 'software' ? Math.max(1, zoomValue) : 1;
    if (factor > 1.0005) {
      var sw = vw / factor, sh = vh / factor;
      ctx.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, w, h);
    } else {
      ctx.drawImage(video, 0, 0, w, h);
    }
    return { image: canvas.toDataURL('image/jpeg', 0.76), width: w, height: h };
  }

  async function sendHeartbeat() {
    if (!started || leaving) return;
    var gen = generation;
    try {
      var result = await post('/api/heartbeat', { token: token, deviceId: deviceId });
      if (gen !== generation || !started || leaving) return;
      if (!result.ok) handleExpired(result.status, result.payload);
    } catch (_e) {}
  }

  function scheduleTick(delay) {
    if (!started || paused || leaving) return;
    if (captureTimer) clearTimeout(captureTimer);
    captureTimer = setTimeout(tick, delay);
  }

  async function tick() {
    captureTimer = 0;
    if (!started || paused || leaving) return;
    if (inFlight) { scheduleTick(120); return; }
    var gen = generation;
    inFlight = true;
    try {
      if (zoomMode === 'native') {
        await ensureNativeZoom();
        if (!started || paused || leaving || gen !== generation) return;
      }
      var frame = makeFrame();
      if (!frame) { scheduleTick(150); return; }
      var result = await post('/api/frame', { token: token, deviceId: deviceId, image: frame.image, width: frame.width, height: frame.height });
      if (gen !== generation || !started || leaving) return;
      if (!result.ok) {
        if (handleExpired(result.status, result.payload)) return;
        var code = result.payload.error || ('http-' + result.status);
        if (code === 'too-large') {
          showError(t('errFrameTooLarge'));
        } else if (code === 'bad-image') {
          showError(t('errFrameBadImage'));
        } else if (code !== 'rate-limited') {
          showError(t('errFrameGeneric'));
        }
        if (result.status >= 500 || result.status === 0) setPill('error', t('stateConnectionLost'));
      } else {
        lastSentAt = Date.now();
        showError('');
        if (!paused) {
          setPill('live', t('stateLive'));
          detail.textContent = result.payload.auto === true ? t('liveDetailAuto') : t('liveDetail');
        }
      }
    } catch (_error) {
      if (gen === generation && started && !paused && !leaving) {
        setPill('error', t('stateConnectionLost'));
        showError(t('errNetwork'));
      }
    } finally {
      inFlight = false;
    }
    if (started && !paused && gen === generation) scheduleTick(FRAME_MS);
  }

  async function start() {
    showError('');
    if (leaving) return;
    if (!token) {
      showMissingLink();
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      showIdleError(t('errUnsupported'));
      return;
    }
    if (startPending || started) return;
    startPending = true;
    var op = ++startSeq;
    var gen = ++generation;
    var candidate = null;
    function current() {
      return op === startSeq && gen === generation && !started && !leaving;
    }
    startBtn.disabled = true;
    startBtn.textContent = t('requesting');
    setPill('idle', t('stateConnecting'));
    setHeading(t('requestingHeading'), t('requestingDetail'));
    try {
      candidate = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 960 } },
      });
      if (!current()) { stopMedia(candidate); candidate = null; return; }
      stream = candidate;
      video.srcObject = candidate;
      await new Promise(function (resolve) {
        if (video.readyState >= 2 && video.videoWidth > 0) { resolve(); return; }
        var done = false;
        var finish = function () { if (!done) { done = true; resolve(); } };
        video.addEventListener('loadedmetadata', finish, { once: true });
        setTimeout(finish, 2500);
      });
      if (!current()) { releaseCandidate(candidate); candidate = null; return; }
      try { await video.play(); } catch (_e) {}
      if (!current()) { releaseCandidate(candidate); candidate = null; return; }
      var paired = await post('/api/pair', { token: token, deviceId: deviceId });
      if (!current()) { releaseCandidate(candidate); candidate = null; return; }
      if (!paired.ok) {
        var expired = handleExpired(paired.status, paired.payload);
        if (!expired) {
          releaseCandidate(candidate);
          candidate = null;
          showIdleError(t('errPairRejected', { status: paired.status }));
        }
        return;
      }
      bindTrackEnded(candidate);
      started = true;
      paused = false;
      startPending = false;
      activateZoomFor(candidate);
      empty.hidden = true;
      actions.hidden = false;
      startBtn.disabled = false;
      startBtn.textContent = t('retry');
      pauseBtn.textContent = t('pause');
      switchBtn.disabled = false;
      setPill('live', t('stateLive'));
      setHeading(t('liveHeading'), t('liveDetail'));
      showError('');
      scheduleTick(80);
    } catch (error) {
      if (candidate) {
        releaseCandidate(candidate);
        candidate = null;
      }
      if (op === startSeq && gen === generation && !started && !leaving) {
        showIdleError(explainCameraError(error));
      }
    } finally {
      if (op === startSeq) {
        startPending = false;
        if (!started) startBtn.disabled = false;
      }
    }
  }

  async function togglePause() {
    if (!started || leaving) return;
    paused = !paused;
    if (paused) {
      if (captureTimer) { clearTimeout(captureTimer); captureTimer = 0; }
      pauseBtn.textContent = t('resume');
      setPill('paused', t('statePaused'));
      setHeading(t('pausedHeading'), t('pausedDetail'));
      if (!heartbeatTimer) heartbeatTimer = setInterval(sendHeartbeat, 2500);
      sendHeartbeat();
    } else {
      if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = 0; }
      pauseBtn.textContent = t('pause');
      setPill('live', t('stateLive'));
      setHeading(t('liveHeading'), t('resumedDetail'));
      scheduleTick(60);
    }
  }

  async function switchCamera() {
    if (!started || leaving) return;
    facingMode = facingMode === 'user' ? 'environment' : 'user';
    var old = stream;
    var gen = generation;
    var op = ++switchSeq;
    var candidate = null;
    function current() {
      return op === switchSeq && gen === generation && started && !leaving;
    }
    switchBtn.disabled = true;
    try {
      candidate = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 960 } },
      });
      if (!current() || stream !== old) {
        stopMedia(candidate);
        candidate = null;
        return;
      }
      switchCandidate = candidate;
      video.srcObject = candidate;
      try { await video.play(); } catch (_e) {}
      if (!current() || stream !== old || switchCandidate !== candidate) {
        releaseCandidate(candidate);
        candidate = null;
        return;
      }
      stream = candidate;
      switchCandidate = null;
      bindTrackEnded(candidate);
      stopMedia(old);
      activateZoomFor(stream);
      candidate = null;
      showError('');
    } catch (_error) {
      if (candidate) {
        releaseCandidate(candidate);
        candidate = null;
      }
      if (current()) {
        if (stream === old && old && video.srcObject !== old) {
          try { video.srcObject = old; } catch (_e) {}
          try {
            var replay = video.play();
            if (replay && typeof replay.catch === 'function') replay.catch(function () {});
          } catch (_e) {}
        } else if (stream !== old && old) {
          stream = old;
          try { video.srcObject = old; } catch (_e) {}
          try {
            var replay = video.play();
            if (replay && typeof replay.catch === 'function') replay.catch(function () {});
          } catch (_e) {}
        }
        showError(t('errSwitch'));
      }
    } finally {
      if (op === switchSeq) switchBtn.disabled = false;
    }
  }

  async function stop(silent) {
    if (!started) return;
    started = false;
    paused = false;
    generation += 1;
    clearTimers();
    stopTracks();
    resetZoom();
    actions.hidden = true;
    empty.hidden = false;
    switchBtn.disabled = false;
    pauseBtn.textContent = t('pause');
    if (!silent) {
      try { await post('/api/stop', { token: token, deviceId: deviceId }, true); } catch (_e) {}
      if (leaving) return;
      endWith(t('stoppedText'));
    }
  }

  startBtn.addEventListener('click', function () { void start(); });
  pauseBtn.addEventListener('click', function () { void togglePause(); });
  switchBtn.addEventListener('click', function () { void switchCamera(); });
  stopBtn.addEventListener('click', function () { void stop(false); });
  zoomRange.addEventListener('input', function () { setZoom(parseFloat(zoomRange.value)); });
  zoomOutBtn.addEventListener('click', function () { setZoom(zoomValue - ZOOM_BUTTON_STEP); });
  zoomInBtn.addEventListener('click', function () { setZoom(zoomValue + ZOOM_BUTTON_STEP); });
  zoomResetBtn.addEventListener('click', function () { setZoom(1); });

  function touchDistance(touches) {
    var a = touches[0], b = touches[1];
    if (!a || !b) return 0;
    var dx = a.clientX - b.clientX, dy = a.clientY - b.clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }
  function isZoomControl(target) {
    return !!(target && target.closest && target.closest('button, input'));
  }
  viewport.addEventListener('touchstart', function (event) {
    if (!started || leaving) return;
    if (pinch) {
      if (event.touches && event.touches.length >= 2) event.preventDefault();
      return;
    }
    if (event.touches && event.touches.length >= 2) {
      event.preventDefault();
      if (gestureActive) return;
      var distance = touchDistance(event.touches);
      if (distance > 0) pinch = { distance: distance, zoom: zoomValue };
      return;
    }
    if (isZoomControl(event.target)) return;
  }, { passive: false });
  viewport.addEventListener('touchmove', function (event) {
    if (!started || leaving) { pinch = null; return; }
    if (gestureActive) {
      pinch = null;
      if (event.touches && event.touches.length >= 2) event.preventDefault();
      return;
    }
    if (!pinch) return;
    event.preventDefault();
    if (!event.touches || event.touches.length < 2) return;
    var distance = touchDistance(event.touches);
    if (distance > 0) setZoom(pinch.zoom * distance / pinch.distance);
  }, { passive: false });
  function finishTouchPinch(event) {
    if (!pinch) return;
    event.preventDefault();
    pinch = null;
  }
  viewport.addEventListener('touchend', finishTouchPinch, { passive: false });
  viewport.addEventListener('touchcancel', finishTouchPinch, { passive: false });

  // iOS Safari reports a second, gesture-based stream for pinch. Use it as the
  // single source of zoom change while active, and suppress touch pinch then.
  viewport.addEventListener('gesturestart', function (event) {
    if (!started || leaving) return;
    event.preventDefault();
    pinch = null;
    gestureActive = true;
    gestureBaseZoom = zoomValue;
  }, { capture: true, passive: false });
  viewport.addEventListener('gesturechange', function (event) {
    if (!started || leaving) return;
    event.preventDefault();
    if (!gestureActive) {
      gestureActive = true;
      gestureBaseZoom = zoomValue;
    }
    var scale = Number(event.scale);
    if (isFinite(scale) && scale > 0) setZoom(gestureBaseZoom * scale);
  }, { capture: true, passive: false });
  viewport.addEventListener('gestureend', function (event) {
    if (!started || leaving) return;
    event.preventDefault();
    gestureActive = false;
    pinch = null;
  }, { capture: true, passive: false });

  viewport.addEventListener('wheel', function (event) {
    if (!started || leaving || !event.ctrlKey) return;
    event.preventDefault();
    if (!event.deltaY) return;
    var delta = Math.max(-240, Math.min(240, event.deltaY));
    setZoom(zoomValue * Math.exp(-delta * 0.002));
  }, { passive: false });

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden' && started) {
      // Keep the stream alive briefly; if the browser freezes the tab, the host
      // marks the feed stale after a few seconds. Do not invalidate on app switch.
    }
  });
  window.addEventListener('pagehide', function () {
    leaving = true;
    generation += 1;
    startSeq += 1;
    startPending = false;
    var wasStarted = started;
    started = false;
    paused = false;
    clearTimers();
    stopTracks();
    resetZoom();
    if (!wasStarted) return;
    try {
      var blob = new Blob([JSON.stringify({ token: token, deviceId: deviceId })], { type: 'application/json' });
      navigator.sendBeacon('/api/stop', blob);
    } catch (_e) {}
  });
  window.addEventListener('pageshow', function (event) {
    if (event.persisted) {
      leaving = false;
      showLanding();
    }
  });

  // If the link is already visibly invalid, fail before asking for the camera.
  updateZoomControls();
  syncZoomVisibility();
  if (!token) showMissingLink();
})();
</script>
</body>
</html>`
