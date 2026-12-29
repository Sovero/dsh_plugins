// Client half of "Снимки" (dsh-snapshots): a "Снимки" launcher in the left
// sidebar panel list and a right-side tab with shadow snapshots, rollback and tests.
// Plain browser JavaScript, no imports and no JSX; React comes from the DSH
// module table. Visual language follows dsh-camera-live.
window.__ModuleLoader__.load({
  id: 'dsh-snapshots',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'dsh-snapshots'
    const TAB_ID = 'dsh-snapshots'
    const API = '/api/dsh-snapshots'
    const VERSION = '1.1.0'
    const MAX_SHOWN = 30
    const CONFIRM_MS = 5000

    const RU = {
      trigger: 'Снимки',
      title: 'Снимки',
      guideDescription: 'Теневые снимки проекта, откат и тесты.',
      refresh: 'Обновить',
      loading: 'Загружаем снимки…',
      noSession: 'Сессия не выбрана.',
      projectChip: 'Проект: {name}',
      sessionChip: 'Сессия: {title}',
      untitled: 'Без названия',
      noCommits: 'без обычных коммитов',
      noGit: 'без git · снимки отдельно',
      changesChip: 'Кол-во изменённых файлов после последнего снимка: {n}',
      makeSnapshot: 'Сделать снимок',
      snapshotting: 'Снимаем…',
      runTests: 'Прогнать тесты',
      testsRunning: 'Тесты идут…',
      startingTests: 'Запускаем…',
      testsNeedCommand: 'Сначала сохраните команду тестов',
      autoLabel: 'Авто-снимок перед каждым ходом агента',
      autoHint: 'Снимки не засоряют git log и не трогают .env / node_modules.',
      testsSection: 'ТЕСТЫ ПРОЕКТА',
      commandPlaceholder: 'Например: npm test или pytest',
      commandAria: 'Команда тестов',
      save: 'Сохранить',
      saving: 'Сохраняем…',
      testsEmpty: 'Команда не задана — тесты не запускаются.',
      output: 'Вывод',
      runPassed: 'Пройдены',
      runFailed: 'Ошибка',
      runTimeout: 'Таймаут',
      runError: 'Не запустились',
      runRunning: 'Выполняются…',
      exitCode: 'Код выхода: {code}',
      noExitCode: 'Код выхода: —',
      snapshotsSection: 'СНИМКИ ДЛЯ ОТКАТА',
      clearSnapshots: 'Очистить снимки',
      clearing: 'Очищаем…',
      confirmClear: 'Точно очистить?',
      clearHint: 'Нажмите ещё раз в течение 5 секунд: снимки этого проекта и теневое хранилище будут удалены, команда тестов и авто-снимок сохранятся.',
      confirmWindow: 'Подтвердите в течение {n} с.',
      snapshotsEmpty: 'Снимков пока нет. Сделайте первый снимок перед изменениями.',
      rollback: 'Откатить',
      confirmRollback: 'Подтвердить откат',
      rollingBack: 'Откатываем…',
      rollbackHint: 'Несохранённые изменения управляемых файлов будут заменены файлами снимка. Перед откатом автоматически создаётся safety-снимок; .env, node_modules и .git не затрагиваются.',
      cancel: 'Отмена',
      kindAuto: 'Авто перед ходом агента',
      kindManual: 'Вручную',
      kindSafety: 'Перед откатом',
      badgeAuto: 'Авто',
      badgeManual: 'Вручную',
      badgeSafety: 'Страховочный',
      filesCount: '{n} ф.',
      noticeSnapshot: 'Снимок сделан.',
      noticeUnchanged: 'Изменений нет — новый снимок не нужен.',
      noticeRolledBack: 'Файлы восстановлены. Состояние перед откатом сохранено в safety-снимке.',
      noticeRollbackUnchanged: 'Файлы уже совпадают со снимком.',
      noticeCommandSaved: 'Команда тестов сохранена.',
      noticeCommandCleared: 'Команда тестов очищена.',
      noticeCleared: 'Снимки очищены.',
      shownOf: 'Показаны последние {shown} из {total}.',
      footerHint: 'Снимки хранятся вне проекта — в ~/.dsh/dsh-snapshots.',
      warningPrefix: 'Внимание: ',
      errorTitle: 'Не получилось',
      errNetwork: 'Нет связи с DSH. Попробуйте ещё раз.',
      errGeneric: 'Не удалось выполнить действие. Попробуйте ещё раз.',
      errNoProject: 'Не удалось определить папку проекта для этой сессии.',
      errForbiddenProject: 'Корневую папку, диск или домашний каталог целиком снимать нельзя.',
      errConfirm: 'Действие нужно подтвердить ещё раз.',
      errNotFound: 'Снимок не найден. Возможно, список снимков был очищен.',
      errRunning: 'Тесты уже выполняются. Дождитесь завершения.',
      errNoCommand: 'Сначала сохраните команду тестов.',
      errTooLarge: 'Проект слишком большой для снимка.',
      errUnreadable: 'Не удалось прочитать файлы проекта. Проверьте права доступа.',
      errGit: 'Хранилище снимков недоступно. Убедитесь, что git установлен, и повторите.',
      errConflict: 'Откат отменён: на пути файлов снимка есть папка или символическая ссылка.',
      errBadCommand: 'Команда тестов слишком длинная или содержит недопустимый символ.',
      errBadSession: 'Сессия не найдена. Откройте вкладку «Снимки» в активной сессии.',
    }
    const EN = {
      trigger: 'Snapshots',
      title: 'Snapshots',
      guideDescription: 'Shadow snapshots of the project, rollback and tests.',
      refresh: 'Refresh',
      loading: 'Loading snapshots…',
      noSession: 'No session selected.',
      projectChip: 'Project: {name}',
      sessionChip: 'Session: {title}',
      untitled: 'Untitled',
      noCommits: 'no regular commits',
      noGit: 'no git · snapshots stored separately',
      changesChip: 'Changed files since the last snapshot: {n}',
      makeSnapshot: 'Take snapshot',
      snapshotting: 'Snapshotting…',
      runTests: 'Run tests',
      testsRunning: 'Tests running…',
      startingTests: 'Starting…',
      testsNeedCommand: 'Save a test command first',
      autoLabel: 'Auto snapshot before every agent turn',
      autoHint: 'Snapshots do not clutter git log and never touch .env / node_modules.',
      testsSection: 'PROJECT TESTS',
      commandPlaceholder: 'For example: npm test or pytest',
      commandAria: 'Test command',
      save: 'Save',
      saving: 'Saving…',
      testsEmpty: 'No command saved — tests are not run.',
      output: 'Output',
      runPassed: 'Passed',
      runFailed: 'Failed',
      runTimeout: 'Timed out',
      runError: 'Could not start',
      runRunning: 'Running…',
      exitCode: 'Exit code: {code}',
      noExitCode: 'Exit code: —',
      snapshotsSection: 'SNAPSHOTS TO ROLL BACK TO',
      clearSnapshots: 'Clear snapshots',
      clearing: 'Clearing…',
      confirmClear: 'Really clear?',
      clearHint: 'Click again within 5 seconds: snapshots of this project and its shadow repository will be deleted; the test command and auto snapshot setting stay.',
      confirmWindow: 'Confirm within {n}s.',
      snapshotsEmpty: 'No snapshots yet. Take the first one before making changes.',
      rollback: 'Roll back',
      confirmRollback: 'Confirm rollback',
      rollingBack: 'Rolling back…',
      rollbackHint: 'Unsaved changes in managed files will be replaced by the snapshot. A safety snapshot is created automatically; .env, node_modules and .git are not touched.',
      cancel: 'Cancel',
      kindAuto: 'Auto before agent turn',
      kindManual: 'Manual',
      kindSafety: 'Before rollback',
      badgeAuto: 'Auto',
      badgeManual: 'Manual',
      badgeSafety: 'Safety',
      filesCount: '{n} files',
      noticeSnapshot: 'Snapshot taken.',
      noticeUnchanged: 'Nothing changed — no new snapshot needed.',
      noticeRolledBack: 'Files restored. The previous state was saved as a safety snapshot.',
      noticeRollbackUnchanged: 'Files already match the snapshot.',
      noticeCommandSaved: 'Test command saved.',
      noticeCommandCleared: 'Test command cleared.',
      noticeCleared: 'Snapshots cleared.',
      shownOf: 'Showing the latest {shown} of {total}.',
      footerHint: 'Snapshots are stored outside the project in ~/.dsh/dsh-snapshots.',
      warningPrefix: 'Warning: ',
      errorTitle: 'Something went wrong',
      errNetwork: 'Lost connection to DSH. Try again.',
      errGeneric: 'The action could not be completed. Try again.',
      errNoProject: 'Could not determine the project folder for this session.',
      errForbiddenProject: 'A drive root, the filesystem root or the whole home directory cannot be snapshotted.',
      errConfirm: 'The action needs one more confirmation.',
      errNotFound: 'Snapshot not found. The snapshot list may have been cleared.',
      errRunning: 'Tests are already running. Wait for them to finish.',
      errNoCommand: 'Save a test command first.',
      errTooLarge: 'The project is too large for a snapshot.',
      errUnreadable: 'Could not read the project files. Check the access permissions.',
      errGit: 'The snapshot storage is unavailable. Make sure git is installed and try again.',
      errConflict: 'Rollback cancelled: a folder or a symbolic link is in the way of a snapshot file.',
      errBadCommand: 'The test command is too long or contains an unsupported character.',
      errBadSession: 'Session not found. Open the Snapshots tab in an active session.',
    }
    const DICTS = { ru: RU, en: EN }
    const ERROR_KEYS = {
      'network': 'errNetwork',
      'bad-session': 'errBadSession',
      'no-project': 'errNoProject',
      'forbidden-project': 'errForbiddenProject',
      'confirm-required': 'errConfirm',
      'not-found': 'errNotFound',
      'run-in-progress': 'errRunning',
      'no-command': 'errNoCommand',
      'too-large': 'errTooLarge',
      'unreadable': 'errUnreadable',
      'git-failed': 'errGit',
      'storage-failed': 'errGit',
      'rollback-conflict': 'errConflict',
      'rollback-failed': 'errConflict',
      'corrupt-snapshot': 'errGit',
      'bad-command': 'errBadCommand',
    }
    const KIND_KEYS = { auto: 'kindAuto', manual: 'kindManual', safety: 'kindSafety' }
    const BADGE_KEYS = { auto: 'badgeAuto', manual: 'badgeManual', safety: 'badgeSafety' }
    const RUN_KEYS = { running: 'runRunning', passed: 'runPassed', failed: 'runFailed', timeout: 'runTimeout', error: 'runError' }

    let ctxGet = null
    let pendingOpen = null

    const CSS = `.dsh-snapshots-rightPane{box-sizing:border-box;width:100%;height:100%;min-width:0;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;padding:8px;background:var(--dsw-alias-bg-base)}
.dsh-snapshots-panel{width:100%;max-width:100%;min-width:0;box-sizing:border-box;margin:0;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:0 1px 2px color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);overflow:hidden;font-size:13px;line-height:1.4;container-type:inline-size}
.dsh-snapshots-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);background:transparent}
.dsh-snapshots-heading{display:flex;align-items:center;gap:7px;font-weight:650;font-size:13px;min-width:0;white-space:nowrap}
.dsh-snapshots-heading svg{flex:0 0 auto;width:16px;height:16px;color:var(--dsw-alias-label-secondary)}
.dsh-snapshots-version{flex:0 0 auto;padding:0 6px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:10px;font-weight:600;line-height:1.6;letter-spacing:0;font-variant-numeric:tabular-nums}
.dsh-snapshots-headRight{display:flex;align-items:center;gap:6px;min-width:0}
.dsh-snapshots-iconbtn{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary);width:24px;height:24px;border-radius:6px;cursor:pointer;font-size:16px;line-height:1;display:inline-grid;place-items:center}
.dsh-snapshots-iconbtn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.dsh-snapshots-iconbtn:disabled{opacity:.5;cursor:default}
.dsh-snapshots-body{padding:12px;display:flex;flex-direction:column;gap:10px}
.dsh-snapshots-chips{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;min-width:0}
.dsh-snapshots-chip{display:inline-block;box-sizing:border-box;max-width:100%;min-width:0;padding:0;border:0;border-radius:0;background:transparent;color:var(--dsw-alias-label-secondary);font-size:11.5px;font-weight:500;line-height:1.4;white-space:normal;overflow:visible;overflow-wrap:anywhere;vertical-align:middle}
.dsh-snapshots-chip + .dsh-snapshots-chip::before{content:"·";margin-right:6px;color:var(--dsw-alias-label-tertiary)}
.dsh-snapshots-chip[data-tone="warn"]{flex:1 1 100%}
.dsh-snapshots-chip[data-tone="warn"]::before{content:none;margin:0}
.dsh-snapshots-chip[data-tone="warn"]{color:color-mix(in srgb,var(--dsw-alias-state-warn-label,var(--dsw-alias-state-warn-primary)) 55%,var(--dsw-alias-label-primary));font-weight:600}
.dsh-snapshots-chip[data-tone="idle"]{color:var(--dsw-alias-label-secondary)}
.dsh-snapshots-actions{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.dsh-snapshots-btn{appearance:none;min-height:30px;padding:0 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap}
.dsh-snapshots-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.dsh-snapshots-btn:disabled{opacity:.48;cursor:default}
.dsh-snapshots-btn.primary{background:var(--dsw-alias-button-primary-fill,var(--dsw-alias-brand-primary));border-color:transparent;color:var(--dsw-alias-label-primary-foreground,var(--dsw-alias-bg-base))}
.dsh-snapshots-btn.primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover,var(--dsw-alias-brand-primary))}
.dsh-snapshots-btn.danger{color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 55%,var(--dsw-alias-label-primary))}
.dsh-snapshots-btn.ghost{background:transparent;border-color:transparent;color:var(--dsw-alias-label-secondary)}
.dsh-snapshots-btn.ghost:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.dsh-snapshots-autoRow{display:flex;align-items:flex-start;gap:10px;padding:10px 0;border:0;border-top:1px solid var(--dsw-alias-border-l1);border-radius:0;background:transparent}
.dsh-snapshots-switch{position:relative;flex:0 0 auto;width:32px;height:18px;margin:1px 0 0;padding:2px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-2);cursor:pointer;transition:background .15s ease,border-color .15s ease}
.dsh-snapshots-switch:disabled{opacity:.5;cursor:default}
.dsh-snapshots-switchThumb{display:block;width:12px;height:12px;border-radius:50%;background:var(--dsw-alias-label-secondary);transition:transform .15s ease,background .15s ease}
.dsh-snapshots-switch[data-on="1"]{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary)}
.dsh-snapshots-switch[data-on="1"] .dsh-snapshots-switchThumb{transform:translateX(14px);background:var(--dsw-alias-label-primary-foreground,var(--dsw-alias-bg-base))}
.dsh-snapshots-autoText{display:flex;flex-direction:column;gap:1px;min-width:0;flex:1 1 auto}
.dsh-snapshots-autoLabel{font-size:12.5px;font-weight:600;line-height:1.35;color:var(--dsw-alias-label-primary)}
.dsh-snapshots-autoText small{font-size:11px;line-height:1.4;color:var(--dsw-alias-label-secondary)}
.dsh-snapshots-section{display:flex;flex-direction:column;gap:6px;min-width:0}
.dsh-snapshots-sectionHead{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
.dsh-snapshots-sectionTitle{margin:0;font-size:11px;font-weight:650;letter-spacing:.06em;text-transform:uppercase;color:var(--dsw-alias-label-secondary)}
.dsh-snapshots-commandRow{display:flex;gap:6px;align-items:stretch;min-width:0}
.dsh-snapshots-input{flex:1 1 auto;min-width:0;height:30px;box-sizing:border-box;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);padding:0 8px;font:inherit;font-size:12px}
.dsh-snapshots-input::placeholder{color:var(--dsw-alias-label-secondary)}
.dsh-snapshots-input:disabled{opacity:.6}
.dsh-snapshots-muted{margin:0;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.45}
.dsh-snapshots-notice{margin:0;font-size:11px;line-height:1.4;color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 55%,var(--dsw-alias-label-primary))}
.dsh-snapshots-error{display:flex;gap:6px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 42%,var(--dsw-alias-border-l1));border-radius:8px;padding:7px 9px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 7%,var(--dsw-alias-bg-layer-1));color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 55%,var(--dsw-alias-label-primary));font-size:11.5px;line-height:1.4}
.dsh-snapshots-error strong{flex:0 0 auto;font-weight:650}
.dsh-snapshots-warnbox{margin:0;border:1px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary) 42%,var(--dsw-alias-border-l1));border-radius:8px;padding:7px 9px;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 8%,var(--dsw-alias-bg-layer-1));color:color-mix(in srgb,var(--dsw-alias-state-warn-label,var(--dsw-alias-state-warn-primary)) 55%,var(--dsw-alias-label-primary));font-size:11px;line-height:1.4}
.dsh-snapshots-list{display:flex;flex-direction:column;gap:0;min-width:0}
.dsh-snapshots-card{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px 8px;min-width:0;padding:10px 0;border:0;border-top:1px solid var(--dsw-alias-border-l1);border-radius:0;background:transparent}
.dsh-snapshots-card:first-child{border-top:0;padding-top:3px}
.dsh-snapshots-card[data-pending="1"]{padding:9px 10px;border-top-color:transparent;border-radius:9px;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 8%,var(--dsw-alias-bg-layer-1))}
.dsh-snapshots-cardMain{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1 1 160px}
.dsh-snapshots-cardTitleRow{display:flex;align-items:center;flex-wrap:wrap;gap:5px;min-width:0}
.dsh-snapshots-cardTitle{font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-primary);min-width:0;overflow-wrap:anywhere}
.dsh-snapshots-badge{flex:0 0 auto;padding:0 5px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:9.5px;font-weight:650;line-height:1.5;white-space:nowrap}
.dsh-snapshots-badge[data-kind="auto"],.dsh-snapshots-badge[data-kind="safety"]{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 36%,var(--dsw-alias-border-l1))}
.dsh-snapshots-cardMeta{display:flex;flex-wrap:wrap;align-items:center;gap:2px 8px;font-size:11px;line-height:1.4;color:var(--dsw-alias-label-secondary);min-width:0}
.dsh-snapshots-time{font-variant-numeric:tabular-nums}
.dsh-snapshots-sha{font:10px/1.45 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--dsw-alias-label-secondary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);border-radius:4px;padding:0 3px}
.dsh-snapshots-cardActions{display:flex;flex-wrap:wrap;align-items:center;gap:5px;flex:0 0 auto;margin-left:auto}
.dsh-snapshots-confirmHint{margin:0;font-size:11px;line-height:1.4;color:color-mix(in srgb,var(--dsw-alias-state-warn-label,var(--dsw-alias-state-warn-primary)) 55%,var(--dsw-alias-label-primary));flex:1 1 100%}
.dsh-snapshots-empty{margin:0;font-size:11.5px;line-height:1.45;color:var(--dsw-alias-label-secondary)}
.dsh-snapshots-runCard{display:flex;flex-direction:column;gap:4px;min-width:0;padding:10px 0 0;border:0;border-top:1px solid var(--dsw-alias-border-l1);border-radius:0;background:transparent}
.dsh-snapshots-runHead{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:3px 6px;min-width:0}
.dsh-snapshots-runStatus{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:650;color:var(--dsw-alias-label-secondary);min-width:0}
.dsh-snapshots-runStatus::before{content:"";width:6px;height:6px;flex:0 0 auto;border-radius:50%;background:var(--dsw-alias-state-idle-primary)}
.dsh-snapshots-runStatus[data-status="passed"]{color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 55%,var(--dsw-alias-label-primary))}
.dsh-snapshots-runStatus[data-status="passed"]::before{background:var(--dsw-alias-state-success-primary)}
.dsh-snapshots-runStatus[data-status="failed"]{color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 55%,var(--dsw-alias-label-primary))}
.dsh-snapshots-runStatus[data-status="failed"]::before{background:var(--dsw-alias-state-error-primary)}
.dsh-snapshots-runStatus[data-status="timeout"],.dsh-snapshots-runStatus[data-status="error"]{color:color-mix(in srgb,var(--dsw-alias-state-warn-label,var(--dsw-alias-state-warn-primary)) 55%,var(--dsw-alias-label-primary))}
.dsh-snapshots-runStatus[data-status="timeout"]::before,.dsh-snapshots-runStatus[data-status="error"]::before{background:var(--dsw-alias-state-warn-primary)}
.dsh-snapshots-runStatus[data-status="running"]{color:var(--dsw-alias-brand-primary)}
.dsh-snapshots-runStatus[data-status="running"]::before{background:var(--dsw-alias-brand-primary)}
.dsh-snapshots-runMeta{font-size:11px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.dsh-snapshots-runCommand{margin:0;font:11px/1.4 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;overflow-wrap:anywhere}
.dsh-snapshots-runError{margin:0;font-size:11px;line-height:1.4;color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 55%,var(--dsw-alias-label-primary))}
.dsh-snapshots-output{min-width:0}
.dsh-snapshots-output summary{cursor:pointer;font-size:11px;font-weight:600;color:var(--dsw-alias-label-secondary);user-select:none}
.dsh-snapshots-output summary:hover{color:var(--dsw-alias-label-primary)}
.dsh-snapshots-output pre{margin:4px 0 0;padding:6px 8px;max-height:200px;overflow:auto;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-label-primary);font:11px/1.4 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere}
.dsh-snapshots-footer{margin:0;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.45}
.dsh-snapshots-panel button:focus-visible,.dsh-snapshots-panel input:focus-visible,.dsh-snapshots-panel summary:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
@container (max-width:430px){.dsh-snapshots-rightPane{padding:6px}.dsh-snapshots-panel{border-radius:12px}.dsh-snapshots-head{gap:6px;padding:9px 10px}.dsh-snapshots-body{padding:10px;gap:8px}.dsh-snapshots-actions .dsh-snapshots-btn{flex:1 1 auto}.dsh-snapshots-commandRow{flex-wrap:wrap}.dsh-snapshots-input{flex-basis:100%}.dsh-snapshots-commandRow .dsh-snapshots-btn{flex:1 1 auto}.dsh-snapshots-cardActions{flex:1 1 100%}.dsh-snapshots-cardActions .dsh-snapshots-btn{flex:1 1 auto}.dsh-snapshots-autoLabel{overflow-wrap:anywhere}}
@container (max-width:330px){.dsh-snapshots-heading{font-size:12.5px}.dsh-snapshots-body{padding:10px;gap:8px}.dsh-snapshots-cardMain{flex-basis:120px}.dsh-snapshots-cardActions .dsh-snapshots-btn,.dsh-snapshots-actions .dsh-snapshots-btn{padding:0 8px}.dsh-snapshots-footer{display:none}.dsh-snapshots-autoText small{font-size:10.5px}}
`

    function tr(t, key, vars) {
      let out = typeof t === 'function' ? t(key) : (RU[key] || key)
      if (out === key) out = RU[key] || key
      if (typeof out !== 'string') out = RU[key] || key
      if (vars) for (const k of Object.keys(vars)) out = out.split('{' + k + '}').join(String(vars[k]))
      return out
    }
    function createFallbackT(locale) {
      const dict = DICTS[locale] || RU
      return (key) => dict[key] || RU[key] || key
    }
    function currentLocale(ctx) {
      try {
        const snapshot = ctx.locale && typeof ctx.locale.getSnapshot === 'function' ? ctx.locale.getSnapshot() : null
        const id = snapshot && (snapshot.locale || snapshot.id || snapshot.active || snapshot.current)
        return typeof id === 'string' ? id.slice(0, 2) : 'ru'
      } catch { return 'ru' }
    }
    function docLocale() {
      try { return String(document.documentElement.lang || 'ru').slice(0, 2) } catch { return 'ru' }
    }
    function log(level) {
      try {
        const logger = typeof console !== 'undefined' ? console : null
        if (logger && typeof logger[level] === 'function') {
          const args = Array.prototype.slice.call(arguments, 1)
          logger[level].apply(logger, ['[dsh-snapshots]'].concat(args))
        }
      } catch {}
    }
    function errorText(t, error) {
      if (!error) return tr(t, 'errGeneric')
      const key = ERROR_KEYS[error.code]
      if (key) return tr(t, key)
      if (typeof error.message === 'string' && error.message !== '') return error.message
      return tr(t, 'errGeneric')
    }
    function pad2(n) { return n < 10 ? '0' + n : String(n) }
    function formatClock(timestamp) {
      const date = new Date(Number(timestamp))
      if (!Number.isFinite(date.getTime())) return '—'
      return pad2(date.getHours()) + ':' + pad2(date.getMinutes()) + ':' + pad2(date.getSeconds())
    }
    function formatFull(timestamp, locale) {
      try { return new Date(Number(timestamp)).toLocaleString(locale === 'ru' ? 'ru-RU' : 'en-US') } catch { return formatClock(timestamp) }
    }
    function formatBytes(bytes, locale) {
      const value = Number(bytes)
      if (!Number.isFinite(value) || value < 0) return '0 ' + (locale === 'ru' ? 'Б' : 'B')
      const units = locale === 'ru' ? ['Б', 'КБ', 'МБ'] : ['B', 'KB', 'MB']
      if (value < 1024) return Math.round(value) + ' ' + units[0]
      if (value < 1024 * 1024) return (value / 1024).toFixed(value < 10240 ? 1 : 0).replace('.', locale === 'ru' ? ',' : '.') + ' ' + units[1]
      return (value / (1024 * 1024)).toFixed(1).replace('.', locale === 'ru' ? ',' : '.') + ' ' + units[2]
    }
    function formatDuration(ms, locale) {
      const value = Number(ms)
      if (!Number.isFinite(value) || value < 0) return ''
      const sep = locale === 'ru' ? ',' : '.'
      if (value < 1000) return Math.round(value) + (locale === 'ru' ? ' мс' : ' ms')
      if (value < 60000) return (value / 1000).toFixed(1).replace('.', sep) + (locale === 'ru' ? ' с' : ' s')
      const minutes = Math.floor(value / 60000)
      const seconds = Math.round((value % 60000) / 1000)
      return minutes + (locale === 'ru' ? ' мин ' : ' min ') + seconds + (locale === 'ru' ? ' с' : ' s')
    }

    async function api(path, body) {
      const init = body === undefined
        ? { method: 'GET', cache: 'no-store' }
        : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' }
      let response
      try {
        response = await fetch(API + path, init)
      } catch (error) {
        log('warn', 'request failed', error)
        return { ok: false, error: { code: 'network', message: '' } }
      }
      let payload = null
      try { payload = await response.json() } catch {}
      if (response.ok && payload && payload.ok === true) return { ok: true, value: payload.value }
      const error = payload && payload.error && typeof payload.error === 'object'
        ? payload.error
        : { code: 'http-' + response.status, message: '' }
      return { ok: false, error }
    }

    // ── Icons ───────────────────────────────────────────────────────────────
    function SnapshotsIcon(props) {
      const size = props && props.size ? props.size : 16
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('path', { d: 'M4 8.5a2 2 0 0 1 2-2h2.1l1.1-1.7h5.6L15.9 6.5H18a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z' }),
        h('circle', { cx: 12, cy: 12.6, r: 3.1 }),
        h('path', { d: 'M18.6 4.2v3.2M17 5.8h3.2' }))
    }
    function RefreshIcon(props) {
      const size = props && props.size ? props.size : 15
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('path', { d: 'M20 11.5A8 8 0 0 0 5.6 7.2L4 9M4 5v4h4' }),
        h('path', { d: 'M4 12.5a8 8 0 0 0 14.4 4.3L20 15M20 19v-4h-4' }))
    }

    function SidebarTrigger(props) {
      return h(React.Fragment, null, h('style', null, CSS), h(SnapshotsIcon, { size: 18 }))
    }

    // Native main-panel bridge: opens the right tab of the mounted session.
    function SnapshotsMainBridge() {
      React.useEffect(() => {
        const layout = ctxGet?.('layout')
        const right = ctxGet?.('sidebarRight')
        // `null` is the host's reserved id for the Conversation main panel; the
        // right sidebar is mounted only when no global main panel is selected.
        try { layout?.selectPanel?.(null) }
        catch (error) { log('error', 'restore conversation panel failed', error) }

        if (pendingOpen && pendingOpen.timer !== null) clearTimeout(pendingOpen.timer)
        const request = { timer: null, attempts: 0 }
        pendingOpen = request
        const attempt = () => {
          if (pendingOpen !== request) return
          try {
            const mountedSessionId = right?.mounted?.getSnapshot?.()
            if (!mountedSessionId) {
              if (++request.attempts < 30) request.timer = setTimeout(attempt, 80)
              else pendingOpen = null
              return
            }
            let tab = right.openTabs?.getSnapshot?.().find((row) => row.sessionId === mountedSessionId && row.kind === TAB_ID)
            if (!tab) {
              right.openTab(TAB_ID)
              tab = right.openTabs?.getSnapshot?.().find((row) => row.sessionId === mountedSessionId && row.kind === TAB_ID)
            }
            if (!tab) {
              if (++request.attempts < 30) request.timer = setTimeout(attempt, 80)
              else pendingOpen = null
              return
            }
            right.focus?.(tab.tabId)
            if (right.isExpanded && !right.isExpanded()) right.toggleExpanded?.()
            pendingOpen = null
          } catch (error) {
            log('error', 'open snapshots pane failed', error)
            if (++request.attempts < 30) request.timer = setTimeout(attempt, 160)
            else pendingOpen = null
          }
        }
        attempt()
      }, [])
      return null
    }

    function SnapshotsRightPane(props) {
      return h('div', { className: 'dsh-snapshots-rightPane' }, h(Panel, { sessionId: props.sessionId, t: props.t }))
    }

    function Panel({ sessionId, t }) {
      const locale = docLocale()
      const [data, setData] = React.useState(null)
      const [error, setError] = React.useState(null)
      const [busy, setBusy] = React.useState('')
      const [notice, setNotice] = React.useState('')
      const [draft, setDraft] = React.useState('')
      const [pending, setPending] = React.useState(null)
      const [now, setNow] = React.useState(Date.now())
      const aliveRef = React.useRef(true)
      const dataRef = React.useRef(null)
      const busyRef = React.useRef('')
      const sessionRef = React.useRef(sessionId)
      const draftDirtyRef = React.useRef(false)
      const refreshRef = React.useRef(null)
      dataRef.current = data
      busyRef.current = busy
      sessionRef.current = sessionId

      function applyState(value) {
        if (!value || typeof value !== 'object') return
        dataRef.current = value
        setData(value)
        if (!draftDirtyRef.current) setDraft(typeof value.testCommand === 'string' ? value.testCommand : '')
      }
      refreshRef.current = async (silent) => {
        const sid = sessionRef.current
        if (!sid) { setData(null); return null }
        const result = await api('/state?sessionId=' + encodeURIComponent(sid))
        if (!aliveRef.current || sessionRef.current !== sid) return null
        if (!result.ok) {
          if (!silent) setError(result.error || { code: 'generic', message: '' })
          return null
        }
        setError(null)
        applyState(result.value)
        return result.value
      }

      React.useEffect(() => {
        aliveRef.current = true
        sessionRef.current = sessionId
        draftDirtyRef.current = false
        dataRef.current = null
        busyRef.current = ''
        setData(null)
        setDraft('')
        setError(null)
        setNotice('')
        setPending(null)
        setBusy('')
        refreshRef.current(false)
        return () => { aliveRef.current = false }
      }, [sessionId])

      const running = Boolean(data && data.lastRun && data.lastRun.status === 'running')
      React.useEffect(() => {
        if (!running) return undefined
        const timer = setInterval(() => { refreshRef.current(true) }, 1200)
        return () => clearInterval(timer)
      }, [running, sessionId])

      React.useEffect(() => {
        if (!notice) return undefined
        const timer = setTimeout(() => { if (aliveRef.current) setNotice('') }, 5000)
        return () => clearTimeout(timer)
      }, [notice])

      React.useEffect(() => {
        if (!pending) return undefined
        setNow(Date.now())
        const tick = setInterval(() => setNow(Date.now()), 500)
        const timer = setTimeout(() => {
          setPending((current) => (current && current.until === pending.until ? null : current))
        }, Math.max(0, pending.until - Date.now()) + 30)
        return () => { clearInterval(tick); clearTimeout(timer) }
      }, [pending])

      function showNotice(text) { setNotice(text || '') }

      async function run(key, fn) {
        if (busyRef.current) return
        busyRef.current = key
        setBusy(key)
        setError(null)
        try { await fn() } catch (err) { log('error', 'action failed', err); if (aliveRef.current) setError({ code: 'generic', message: '' }) }
        finally { busyRef.current = ''; if (aliveRef.current) setBusy('') }
      }

      function refreshAction() {
        return run('refresh', async () => {
          const result = await api('/state?sessionId=' + encodeURIComponent(sessionId))
          if (!aliveRef.current) return
          if (!result.ok) { setError(result.error || { code: 'generic', message: '' }); return }
          setError(null)
          applyState(result.value)
        })
      }

      function takeSnapshot() {
        return run('snapshot', async () => {
          const result = await api('/snapshot', { sessionId })
          if (!aliveRef.current) return
          if (!result.ok) { setError(result.error || { code: 'generic', message: '' }); return }
          applyState(result.value)
          const info = result.value && result.value.result ? result.value.result : null
          showNotice(info && info.created === false ? tr(t, 'noticeUnchanged') : tr(t, 'noticeSnapshot'))
        })
      }

      function saveCommand() {
        return run('save-command', async () => {
          const command = draft.trim()
          const result = await api('/test-command', { sessionId, command })
          if (!aliveRef.current) return
          if (!result.ok) { setError(result.error || { code: 'generic', message: '' }); return }
          draftDirtyRef.current = false
          applyState(result.value)
          showNotice(command === '' ? tr(t, 'noticeCommandCleared') : tr(t, 'noticeCommandSaved'))
        })
      }

      function runTests() {
        return run('tests', async () => {
          const result = await api('/test-run', { sessionId })
          if (!aliveRef.current) return
          if (!result.ok) { setError(result.error || { code: 'generic', message: '' }); return }
          applyState(result.value)
        })
      }

      function toggleAuto() {
        const current = dataRef.current
        if (!current) return undefined
        const next = !current.autoSnapshot
        return run('auto', async () => {
          const result = await api('/auto', { sessionId, enabled: next })
          if (!aliveRef.current) return
          if (!result.ok) { setError(result.error || { code: 'generic', message: '' }); return }
          if (result.value && Array.isArray(result.value.snapshots) && result.value.project) applyState(result.value)
          else await refreshRef.current(true)
        })
      }

      function askRollback(snapshotId) {
        setPending({ type: 'rollback', id: snapshotId, until: Date.now() + CONFIRM_MS })
        setNow(Date.now())
      }
      function cancelPending() { setPending(null) }

      function confirmRollback(snapshotId) {
        if (busyRef.current) return
        return run('rollback', async () => {
          const result = await api('/rollback', { sessionId, snapshotId, confirm: true })
          if (!aliveRef.current) return
          setPending(null)
          if (!result.ok) { setError(result.error || { code: 'generic', message: '' }); return }
          applyState(result.value)
          const info = result.value && result.value.result ? result.value.result : null
          showNotice(info && info.unchanged ? tr(t, 'noticeRollbackUnchanged') : tr(t, 'noticeRolledBack'))
        })
      }

      function askClear() {
        setPending({ type: 'clear', id: null, until: Date.now() + CONFIRM_MS })
        setNow(Date.now())
      }
      function confirmClear() {
        if (busyRef.current) return
        return run('clear', async () => {
          const result = await api('/clear', { sessionId, confirm: true })
          if (!aliveRef.current) return
          setPending(null)
          if (!result.ok) { setError(result.error || { code: 'generic', message: '' }); return }
          applyState(result.value)
          showNotice(tr(t, 'noticeCleared'))
        })
      }

      const project = data && data.project ? data.project : null
      const session = data && data.session ? data.session : null
      const snapshots = data && Array.isArray(data.snapshots) ? data.snapshots : []
      const lastRun = data && data.lastRun ? data.lastRun : null
      const command = data && typeof data.testCommand === 'string' ? data.testCommand : ''
      const autoEnabled = Boolean(data && data.autoSnapshot)
      const changed = data ? data.changedCount : null
      const changedNumber = typeof changed === 'number' ? changed : null
      const busyAny = Boolean(busy)
      const pendingClear = Boolean(pending && pending.type === 'clear')
      const pendingRollback = pending && pending.type === 'rollback' ? pending.id : null
      const secondsLeft = pending ? Math.max(0, Math.ceil((pending.until - now) / 1000)) : 0

      const body = []

      if (error) {
        body.push(h('div', { className: 'dsh-snapshots-error', role: 'alert', key: 'error' },
          h('strong', null, tr(t, 'errorTitle') + ':'), h('span', null, errorText(t, error))))
      }

      if (!data) {
        body.push(h('p', { className: 'dsh-snapshots-empty', key: 'loading' }, tr(t, 'loading')))
      } else {
        // Chips: project, session, branch, changed files.
        const projectName = project ? (project.name || project.cwd || '—') : '—'
        const sessionTitle = session && session.title ? session.title : tr(t, 'untitled')
        const branchText = project && project.git && project.branch
          ? project.branch + ' · ' + tr(t, 'noCommits')
          : tr(t, 'noGit')
        const changedText = tr(t, 'changesChip', { n: changedNumber === null ? '—' : changedNumber })
        body.push(h('div', { className: 'dsh-snapshots-chips', key: 'chips' },
          h('span', { className: 'dsh-snapshots-chip', title: project ? project.cwd : '' }, tr(t, 'projectChip', { name: projectName })),
          h('span', { className: 'dsh-snapshots-chip', title: session && session.title ? session.title : '' }, tr(t, 'sessionChip', { title: sessionTitle })),
          h('span', { className: 'dsh-snapshots-chip', title: project ? project.cwd : '' }, branchText),
          h('span', { className: 'dsh-snapshots-chip', 'data-tone': changedNumber !== null && changedNumber > 0 ? 'warn' : (changedNumber === null ? 'idle' : 'ok') }, changedText)))

        // Primary actions.
        body.push(h('div', { className: 'dsh-snapshots-actions', key: 'actions' },
          h('button', { type: 'button', className: 'dsh-snapshots-btn primary', disabled: busyAny, onClick: takeSnapshot },
            busy === 'snapshot' ? tr(t, 'snapshotting') : tr(t, 'makeSnapshot')),
          h('button', {
            type: 'button', className: 'dsh-snapshots-btn',
            disabled: busyAny || running || command.trim() === '',
            title: command.trim() === '' ? tr(t, 'testsNeedCommand') : undefined,
            onClick: runTests,
          }, running ? tr(t, 'testsRunning') : busy === 'tests' ? tr(t, 'startingTests') : tr(t, 'runTests'))))

        // Auto snapshot switch.
        body.push(h('div', { className: 'dsh-snapshots-autoRow', key: 'auto' },
          h('button', {
            type: 'button', role: 'switch', className: 'dsh-snapshots-switch',
            'aria-checked': autoEnabled ? 'true' : 'false', 'aria-label': tr(t, 'autoLabel'),
            'data-on': autoEnabled ? '1' : '0', disabled: busyAny, onClick: toggleAuto,
          }, h('span', { className: 'dsh-snapshots-switchThumb', 'aria-hidden': 'true' })),
          h('div', { className: 'dsh-snapshots-autoText' },
            h('span', { className: 'dsh-snapshots-autoLabel' }, tr(t, 'autoLabel')),
            h('small', null, tr(t, 'autoHint')))))

        if (data.warning) {
          body.push(h('p', { className: 'dsh-snapshots-warnbox', role: 'status', key: 'warning' }, tr(t, 'warningPrefix') + String(data.warning)))
        }
        if (notice) {
          body.push(h('p', { className: 'dsh-snapshots-notice', role: 'status', key: 'notice' }, notice))
        }

        // Project tests section.
        const testsChildren = [
          h('h3', { className: 'dsh-snapshots-sectionTitle', key: 'title' }, tr(t, 'testsSection')),
          h('div', { className: 'dsh-snapshots-commandRow', key: 'command' },
            h('input', {
              type: 'text', className: 'dsh-snapshots-input', value: draft, maxLength: 500,
              placeholder: tr(t, 'commandPlaceholder'), 'aria-label': tr(t, 'commandAria'),
              disabled: busyAny, spellCheck: false, autoComplete: 'off',
              onChange: (event) => {
                const value = event.target.value
                setDraft(value)
                draftDirtyRef.current = value.trim() !== command.trim()
              },
              onKeyDown: (event) => {
                if (event.key === 'Enter' && !event.nativeEvent?.isComposing) { event.preventDefault(); if (!busyRef.current && draft.trim() !== command) void saveCommand() }
              },
            }),
            h('button', { type: 'button', className: 'dsh-snapshots-btn', disabled: busyAny || draft.trim() === command, onClick: saveCommand },
              busy === 'save-command' ? tr(t, 'saving') : tr(t, 'save'))),
        ]
        if (lastRun && command.trim() !== '') {
          const status = typeof lastRun.status === 'string' ? lastRun.status : 'error'
          const meta = []
          if (lastRun.exitCode !== null && typeof lastRun.exitCode === 'number') meta.push(tr(t, 'exitCode', { code: lastRun.exitCode }))
          else if (status !== 'running') meta.push(tr(t, 'noExitCode'))
          if (status !== 'running' && typeof lastRun.durationMs === 'number') meta.push(formatDuration(lastRun.durationMs, locale))
          testsChildren.push(h('div', { className: 'dsh-snapshots-runCard', 'data-status': status, key: 'run' },
            h('div', { className: 'dsh-snapshots-runHead' },
              h('span', { className: 'dsh-snapshots-runStatus', 'data-status': status, role: 'status' }, tr(t, RUN_KEYS[status] || 'runError')),
              h('span', { className: 'dsh-snapshots-runMeta' }, meta.join(' · '))),
            lastRun.command ? h('code', { className: 'dsh-snapshots-runCommand', title: lastRun.command }, lastRun.command) : null,
            lastRun.error ? h('p', { className: 'dsh-snapshots-runError' }, String(lastRun.error)) : null,
            lastRun.output ? h('details', { className: 'dsh-snapshots-output' },
              h('summary', null, tr(t, 'output')),
              h('pre', null, lastRun.output)) : null))
        } else if (command.trim() === '') {
          testsChildren.push(h('p', { className: 'dsh-snapshots-muted', key: 'testsEmpty' }, tr(t, 'testsEmpty')))
        }
        body.push(h('section', { className: 'dsh-snapshots-section', 'aria-label': tr(t, 'testsSection'), key: 'tests' }, testsChildren))

        // Snapshots list.
        const shown = snapshots.slice(0, MAX_SHOWN)
        const snapshotsChildren = [
          h('div', { className: 'dsh-snapshots-sectionHead', key: 'head' },
            h('h3', { className: 'dsh-snapshots-sectionTitle' }, tr(t, 'snapshotsSection')),
            snapshots.length > 0
              ? h('button', {
                type: 'button', className: 'dsh-snapshots-btn ghost danger', disabled: busyAny,
                onClick: pendingClear ? confirmClear : askClear,
              }, busy === 'clear' ? tr(t, 'clearing') : pendingClear ? tr(t, 'confirmClear') : tr(t, 'clearSnapshots'))
              : null),
        ]
        if (pendingClear) {
          snapshotsChildren.push(h('p', { className: 'dsh-snapshots-confirmHint', role: 'status', key: 'clearHint' }, tr(t, 'clearHint') + ' ' + tr(t, 'confirmWindow', { n: secondsLeft })))
        }
        if (shown.length === 0) {
          snapshotsChildren.push(h('p', { className: 'dsh-snapshots-empty', key: 'empty' }, tr(t, 'snapshotsEmpty')))
        } else {
          snapshotsChildren.push(h('div', { className: 'dsh-snapshots-list', key: 'list' }, shown.map((snapshot) => {
            const isPending = pendingRollback === snapshot.id
            const kind = snapshot.kind === 'auto' || snapshot.kind === 'safety' ? snapshot.kind : 'manual'
            return h('article', { className: 'dsh-snapshots-card', key: snapshot.id, 'data-kind': kind, 'data-pending': isPending ? '1' : '0' },
              h('div', { className: 'dsh-snapshots-cardMain' },
                h('div', { className: 'dsh-snapshots-cardTitleRow' },
                  h('strong', { className: 'dsh-snapshots-cardTitle' }, tr(t, KIND_KEYS[kind] || 'kindManual')),
                  kind === 'manual' ? null : h('span', { className: 'dsh-snapshots-badge', 'data-kind': kind }, tr(t, BADGE_KEYS[kind] || 'badgeAuto'))),
                h('div', { className: 'dsh-snapshots-cardMeta' },
                  h('span', { className: 'dsh-snapshots-time', title: formatFull(snapshot.createdAt, locale) }, formatClock(snapshot.createdAt)),
                  h('code', { className: 'dsh-snapshots-sha', title: snapshot.id }, snapshot.short),
                  h('span', null, tr(t, 'filesCount', { n: snapshot.fileCount })),
                  h('span', null, formatBytes(snapshot.bytes, locale)))),
              h('div', { className: 'dsh-snapshots-cardActions' },
                isPending
                  ? h(React.Fragment, null,
                    h('button', { type: 'button', className: 'dsh-snapshots-btn primary', disabled: busyAny, onClick: () => confirmRollback(snapshot.id) },
                      busy === 'rollback' ? tr(t, 'rollingBack') : tr(t, 'confirmRollback')),
                    h('button', { type: 'button', className: 'dsh-snapshots-btn ghost', disabled: busyAny, onClick: cancelPending }, tr(t, 'cancel')))
                  : h('button', { type: 'button', className: 'dsh-snapshots-btn', disabled: busyAny, onClick: () => askRollback(snapshot.id) }, tr(t, 'rollback'))),
              isPending
                ? h('p', { className: 'dsh-snapshots-confirmHint' }, tr(t, 'rollbackHint') + ' ' + tr(t, 'confirmWindow', { n: secondsLeft }))
                : null)
          })))
          if (snapshots.length > shown.length) {
            snapshotsChildren.push(h('p', { className: 'dsh-snapshots-muted', key: 'more' }, tr(t, 'shownOf', { shown: shown.length, total: snapshots.length })))
          }
        }
        body.push(h('section', { className: 'dsh-snapshots-section', 'aria-label': tr(t, 'snapshotsSection'), key: 'snapshots' }, snapshotsChildren))

        body.push(h('p', { className: 'dsh-snapshots-footer', key: 'footer' }, tr(t, 'footerHint')))
      }

      const section = h('section', { className: 'dsh-snapshots-panel', 'aria-label': tr(t, 'title'), 'data-state': data ? (running ? 'running' : 'ready') : 'loading' },
        h('div', { className: 'dsh-snapshots-head' },
          h('div', { className: 'dsh-snapshots-heading' }, h(SnapshotsIcon, { size: 16 }), h('span', null, tr(t, 'title')), h('span', { className: 'dsh-snapshots-version' }, 'v' + VERSION)),
          h('div', { className: 'dsh-snapshots-headRight' },
            h('button', {
              type: 'button', className: 'dsh-snapshots-iconbtn', 'aria-label': tr(t, 'refresh'), title: tr(t, 'refresh'),
              disabled: busyAny, onClick: refreshAction,
            }, h(RefreshIcon, { size: 15 })))),
        h('div', { className: 'dsh-snapshots-body' }, body))
      return h(React.Fragment, null, h('style', null, CSS), section)
    }

    function installLocale(ctx) {
      const locale = ctx.get && ctx.get('locale')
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
        ctxGet = typeof ctx.get === 'function' ? ctx.get.bind(ctx) : null
        const disposeLocale = installLocale(ctx)
        const slots = typeof ctx.get === 'function' ? ctx.get('slots') : ctx.slots
        if (!slots) { log('error', 'slots service unavailable'); disposeLocale(); return }
        const sidebar = typeof ctx.get === 'function' ? ctx.get('sidebarRight') : null
        const sidebarTabs = typeof ctx.get === 'function' ? ctx.get('sidebarRightTabs') : null
        const off = []
        let cleaned = false
        const cleanup = () => {
          if (cleaned) return
          cleaned = true
          if (pendingOpen && pendingOpen.timer !== null) clearTimeout(pendingOpen.timer)
          pendingOpen = null
          for (const dispose of off.reverse()) { try { dispose() } catch {} }
          off.length = 0
          try { disposeLocale() } catch {}
          ctxGet = null
        }
        const titleOf = (key, fallback) => () => { try { return createFallbackT(currentLocale(ctx))(key) } catch { return fallback } }
        try {
          off.push(slots.inject('sidebar.panellist', () => slots.register({
            name: 'sidebar.panellist', id: TAB_ID, order: 103,
            label: titleOf('trigger', 'Снимки'),
            locale: NS,
          }, SidebarTrigger)))
          off.push(slots.inject('main', () => slots.register({ name: 'main', key: TAB_ID }, SnapshotsMainBridge)))
        } catch (error) { log('error', 'sidebar action registration failed', error) }
        try {
          if (typeof sidebar?.openTab === 'function' && typeof sidebarTabs?.register === 'function') {
            try {
              off.push(sidebarTabs.register({
                id: TAB_ID,
                kind: TAB_ID,
                keepMounted: true,
                priority: 'extension',
                title: titleOf('title', 'Снимки'),
                guide: [{ id: TAB_ID, order: 43, title: titleOf('title', 'Снимки'), description: titleOf('guideDescription', 'Теневые снимки проекта, откат и тесты.') }],
              }))
              off.push(slots.inject('sidebar.right.pane.tab', () => slots.register({
                name: 'sidebar.right.pane.tab', key: TAB_ID,
                inject: (sessionId) => ({ sessionId, t: createFallbackT(currentLocale(ctx)) }),
              }, SnapshotsRightPane)))
            } catch (error) { log('error', 'right pane registration failed', error) }
          }
        } catch (error) { log('error', 'right pane registration failed', error) }
        if (typeof ctx.effect === 'function') ctx.effect(() => cleanup, 'snapshots: client UI')
        else return cleanup
      },
    }
  },
})
