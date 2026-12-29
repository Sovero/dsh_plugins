# DSH plugins

Плагины для [DSH Desktop](https://www.deepseek.com/harness/): темы, инструменты,
расширения. Каждый плагин лежит в собственной папке и устанавливается официальной
командой DSH.

| Плагин | Что делает | Версия |
| --- | --- | --- |
| [`dsh-poslanik-deep-space`](dsh-poslanik-deep-space) | Тема «Глубокий космос»: звёзды, туманности, карлики, солнца, чёрные дыры, планеты, корабли со шлейфами, кометы, метеоры. Движение мыши вносит электромагнитное возмущение пространства. Панель настроек двуязычная. | 1.4.0 |
| [`dsh-ocean-theme`](dsh-ocean-theme) | Тема «Океан»: косяки мелкой рыбы, киты, акулы, медузы, кельп, кораллы и затонувший корабль на дне. Движение мыши расходится по воде рябью. Тёмная и светлая схемы. | 1.0.1 |
| [`dsh-restart-buttons`](dsh-restart-buttons) | Кнопки «перезагрузка» в подвале боковой панели: перезагрузка интерфейса и полный перезапуск DSH Desktop на Windows через отвязанный воркер. Русский, английский и китайский интерфейс, двухшаговое подтверждение, четырёхсторонний забор безопасности; воркер учитывает случайный порт desktop-хоста. | 1.1.2 |
| [`dsh-veil-of-ulgard`](dsh-veil-of-ulgard) | Тема «Покров Ульгарда»: ночь над мёртвым городом — башни в три плана, луна за покровом, мгла, вороны и пепел. Живой фонарь искателя идёт за курсором, разгоняет тьму, и пепел в его свету разгорается. Выразительная луна с кратерами, свет в окнах, слои мрака. Своя панель настроек в левой колонке, русский и английский. Тёмная и светлая схемы. | 1.3.0 |
| [`dsh-theme-claude-code`](dsh-theme-claude-code) | Тема «Claude Code»: тёплый графит вместо синевато-серого, коралловый акцент `#d97757`, светлая схема цвета слоновой кости и код-блоки в палитре терминала Claude Dark. Слой токенов — следует настройке «Светлая / Тёмная / Системная», переключатель в «Настройках → Общие», русский и английский. Показывает активную схему и системную. | 1.0.2 |
| [`dsh-sovero-themes`](dsh-sovero-themes) | Панель «Темы от Sovero» в левом меню: все темы Sovero в одном месте — строка «Сейчас: <тема>» отвечает, что включено, переключатель на карточке применяет выбранную тему и гасит остальные, недостающие темы ставятся из репозитория, отдельная карточка со своим переключателем возвращает штатное оформление. | 1.0.5 |
| [`dsh-experts-plgn`](dsh-experts-plgn) | «Эксперты»: 139 встроенных экспертов (318 одиночных WorkBuddy-ролей влиты в профильные карточки как «Смежные специализации») и 15 выверенных команд — разработка ПО и 1С, аналитика и данные, дизайн и UX, качество и надёжность, архитектура и платформа, игры, продукт, HR, исследования, маркетинг, контент и SEO, дистрибуция, видео и промо, презентации и документы. Кнопка «ЭКСПЕРТЫ» слева от выбора модели назначает роль диалогу, в настройках роли включаются и отключаются. В меню роли две вкладки — «Эксперты» и «Команды». Если задача вне направления роли, эксперт вызывает `delegate`: архитектор или продакт-менеджер назначает узкого специалиста, а поле роли переключается автоматически. Если подходящего эксперта нет, плагин предлагает создать его с подтверждением. Переключатели на карточках включают экспертов и команды; включение команды включает её участников. Единый отчёт с разделами «Итог / Что сделано / Проверка / Риски и следующий шаг», персональные задачи исполнителям и согласование рода по каталогу. Карточки работы показывают только событие вызова, без повторного снимка всех активных исполнителей; поля task/assignments/note/artifact — по-русски; внутренние рассуждения не выводятся в ленту; подписи карточек «сама/сам», «закончила/закончил» согласуются по роду; всплывающие уведомления компактные, в одну строку. Портреты фильтруются по полу, 48 групповых иконок, генерация описания нейросетью. | 1.36.5 |
| [`dsh-deft-mcp`](dsh-deft-mcp) | MCP-каталог UI-навыков Deft для DSH: `search_skills`, `get_skill`, `list_topics`, `browse_topic`; бесплатный read-only эндпоинт `usedeft.dev/mcp`. Эксперты обращаются к нему по контексту UI/UX/дизайна и читают SKILL.md перед решением. | 1.0.0 |
| [`dsh-token-economizer`](dsh-token-economizer) | Контроль токенных затрат: механизмы учатся на прошлых сессиях и подсказывают, где сократить контекст. | 0.1.0 |
| [`dsh-camera-live`](dsh-camera-live) | «Камера в сессию»: кадры с камеры ПК или смартфона через локальную ссылку или QR, живой предпросмотр в DSH, зум камеры щипком, вопрос о кадре, автоанализ по интервалу и инструмент `camera_live`; интерфейс на русском, английском и китайском. | 0.5.0 |
| [`dsh-tariff`](dsh-tariff) | «Тариф»: индикатор дорогого и дешёвого времени DeepSeek по UTC, множители ×2/×0.5, обратный отсчёт до смены, часы, выбор пояса и расписание, ручной предпросмотр режима. Правая панель в стиле камеры. | 1.1.0 |
| [`dsh-usage`](dsh-usage) | «Расход»: счётчик реальных токенов DeepSeek и стоимости по тарифу UTC, число вызовов, кэш и доли входа/выхода, редактируемые курсы валют, переключатель ₽/$ и живой баланс по API-ключу. | 1.1.0 |
| [`dsh-snapshots`](dsh-snapshots) | «Снимки»: теневые git-снимки проекта вне репозитория, счётчик изменённых файлов, авто-снимок перед ходом агента, безопасный откат со страховочным снимком, сохранение и запуск тестовой команды. | 1.1.0 |
| [`dsh-shield`](dsh-shield) | «Щит»: защита папки проекта от выхода путей и опасных команд, блокировка `.env`/ключей/SSH, маскирование токенов в выводе инструментов, белый список и журнал перехватов. | 1.1.0 |

## Моды Claude Code

Кроме плагинов DSH, здесь лежит набор модов для Claude Code.

| Набор | Что делает | Версия |
| --- | --- | --- |
| [`claude-code-sovero-mods`](claude-code-sovero-mods) | Маркетплейс `sovero-mods` из пяти модов: `pulse` (чем занят Claude и сколько это длится), `next-step` (кнопки «Далее», «Запусти», «Закоммить»), `course` (приоритеты проекта на виду и в памяти), `key-vault` (ключ из сообщения уходит в зашифрованное хранилище), `expert-teams` (команды экспертов через `/team`). Подключение и подробности — в README набора. | 0.1.0 |

## Установка плагинов DSH

Из этого репозитория (указывается подпуть к пагине):

```bash
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-poslanik-deep-space
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-ocean-theme
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-restart-buttons
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-veil-of-ulgard
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-theme-claude-code
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-sovero-themes
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-experts-plgn
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-token-economizer
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-camera-live
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-tariff
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-usage
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-snapshots
dsh plugin --profile web add github:Sovero/dsh_plugins#path:dsh-shield
```

После установки перезапустите DSH Desktop: хост собирает конфигурацию профиля
при старте. Удаление — `dsh plugin --profile web remove <идентификатор плагина>`.

Если подпуть не поддерживается вашей версией DSH, распакуйте архив релиза и
установите из локального пути:

```bash
dsh plugin --profile web add /absolute/path/to/dsh-poslanik-deep-space
dsh plugin --profile web add /absolute/path/to/dsh-ocean-theme
dsh plugin --profile web add /absolute/path/to/dsh-restart-buttons
dsh plugin --profile web add /absolute/path/to/dsh-veil-of-ulgard
dsh plugin --profile web add /absolute/path/to/dsh-theme-claude-code
dsh plugin --profile web add /absolute/path/to/dsh-sovero-themes
dsh plugin --profile web add /absolute/path/to/dsh-experts-plgn
dsh plugin --profile web add /absolute/path/to/dsh-camera-live
dsh plugin --profile web add /absolute/path/to/dsh-tariff
dsh plugin --profile web add /absolute/path/to/dsh-usage
dsh plugin --profile web add /absolute/path/to/dsh-snapshots
dsh plugin --profile web add /absolute/path/to/dsh-shield
```

## Магазин DSH: подключение репозитория как индекса

В корне лежит [`index.json`](index.json) — индекс магазина DSH формата 1 со
всеми плагинами магазина (сейчас 15). Каждая версия привязана к коммиту, в котором
лежит актуальное состояние плагина, поэтому установка из магазина идёт по
точному закреплённому коммиту и подкаталогу.

Подключение в DSH: **Плагины → Discover → Index sources → Добавить источник**,
указать одно из:

- Git-репозиторий: `git+https://github.com/Sovero/dsh_plugins.git` — DSH сам
  прочитает `index.json` в корне ветки по умолчанию (`main`);
- прямой JSON: `https://raw.githubusercontent.com/Sovero/dsh_plugins/main/index.json`.

Либо прописать источник в `cordis.patch.yml` профиля в строку `plugin-market`:

```yaml
- id: plugin-market
  name: "@deepseek-ai/dsh-plugin-market"
  config:
    indexes:
      - git+https://github.com/Sovero/dsh_plugins.git
```

После добавления или изменения плагина пересоберите индекс:

```bash
node tools/build-market-index.mjs          # обновить index.json
node tools/build-market-index.mjs --check  # проверить, что index.json актуален
```

Генератор берёт название, версию, автора, ключевые слова и `engines.dsh` из
`package.json` каждого бандла, а коммит и время публикации — из последнего
коммита, затронувшего папку плагина. Названия, описания и категории для
витрины задаются в `tools/build-market-index.mjs`. Индекс проходит проверку
официального валидатора DSH `@deepseek-ai/dsh-plugin-market-index`.

### Автоматическая проверка и обновление

Workflow [`.github/workflows/market-index.yml`](.github/workflows/market-index.yml)
запускается при push в `main`, в pull request и вручную:

- при push в `main` (и при ручном запуске) пересобирает `index.json` и, если он
  изменился, коммитит результат обратно в `main` от имени `github-actions[bot]`;
- в pull request проверяет, что `index.json` актуален, иначе завершает проверку
  с ошибкой и показывает разницу;
- выгружает полную историю (`fetch-depth: 0`): генератору нужны SHA и время
  последнего коммита каталога плагина.

Чтобы выпустить новую версию, поднимите `version` в `package.json` плагина,
закоммитьте и отправьте в `main`. Workflow обновит `index.json`, после чего
DSH увидит новую версию из индекса (кэш индекса по умолчанию — 10 минут;
обновить можно повторным открытием Discover или кнопкой обновления). Копия,
установленная из GitHub с пином на полный SHA, обновляется штатной кнопкой
обновления в окне плагинов; копию из локальной папки или другого источника
нужно переустановить. Если защита ветки запрещает push от `GITHUB_TOKEN`,
разрешите Actions запись в `main` или замените автокоммит на создание PR.

## Лицензия

MIT — см. [LICENSE](dsh-poslanik-deep-space/LICENSE) рядом с плагином.
