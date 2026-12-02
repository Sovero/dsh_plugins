# dsh_devbench — стенд разработчика DSH

Четыре инструмента для работы, которая до этого делалась руками по десять
shell-вызовов за цикл: проверка папки плагина, перезагрузка бандла, публикация в
GitHub и скриншот живого GUI.

Плагин host-only: клиентской половины нет, страницу перезагружать не нужно.

## Инструменты

### `dev_check`

`{ folder, suites?: ["syntax"|"structure"|"tests"] }`

Разбирает каждый `.js/.mjs/.cjs` папки через `node --check`, затем запускает
`tools/check-client.mjs` и `tools/test-store.mjs`, если они есть. Возвращает
счётчики и **первую настоящую ошибку** каждой проверки, а не простыню вывода.

### `dev_reload`

`{ bundle, bump?: "patch"|"minor"|"major", waitMs? }`

Поднимает версию пакета (если просили), выключает строку бандла, включает её
обратно и ждёт `applied`. Возвращает этапы, версию, предупреждения и ошибку.
Строку бандла не оставляет выключенной даже при сбое.

### `dev_publish`

`{ folder, message, repo?, branch?, mirror?, bump?, dryRun? }`

- зеркальный клон в `%LOCALAPPDATA%\dsh-devbench\mirror\<repo>` — второй раз
  делается `fetch`, а не `clone`;
- синхронизация папки с исключением `node_modules`, `.git`, `.dsh-project-memory`;
- коммит из временного файла UTF-8 **без BOM**;
- `push` ветки и `--force-with-lease` по актуальному sha для зеркальной ветки;
- проверка `ls-remote`: обе головы должны совпасть с локальным коммитом.

Репозиторий по умолчанию берётся из `.devbench/publish.json` в корне мастерской:

```json
{ "repo": "https://github.com/Sovero/dsh_plugins", "branch": "main", "mirror": "master" }
```

`dryRun: true` показывает список изменённых файлов и откатывает зеркало.

### `dev_shot`

`{ url?, hash?, selector?, theme?, width?, height?, waitMs? }`

Поднимает приватный headless Chrome, подписывает cookie браузер-сессии из
`~/.dsh/.credentials.yaml`, открывает GUI, ждёт селектор и сохраняет PNG.
Возвращает `{ path, width, height }` — файл читается `read_image`, а в ответе
показывается по адресу `/api/file?path=…`.

Chrome ищется в стандартных местах; свой путь — переменная `DSH_DEV_CHROME`.
Процесс и временный профиль гасятся в `finally`, чужой браузер не затрагивается.

## Установка

```json
// ~/.dsh/profiles/desktop/package.json
"dependencies": { "dsh_devbench": "link:D:/Projects/dsh_plgn/dsh-devbench" },
"dsh": { "profile": { "bundles": [ …, "dsh_devbench" ] } }
```

затем один `pnpm install` в папке профиля.

## Проверка

```powershell
node tools/selfcheck.mjs
```

## Лицензия

MIT. Драйвер CDP в `lib/shot.js` — переработка `tools/gui.cjs` из
`dsh_experts_plgn` того же автора.
