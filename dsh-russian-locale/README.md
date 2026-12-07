# dsh-russian-locale

Русский языковой пакет для DeepSeek Harness (DSH). Добавляет в список языков
DSH пункт «Русский» и регистрирует русские словари в неймспейсах установленных
плагинов: маркет (dsh-market), память (mnemon), контекст (dsh-context),
скиллы (dsh-skill-explorer), xdpool.

## Установка

dsh plugin --profile desktop add link:D:/Projects/dsh_plgn/dsh-russian-locale

или через plugin_manager (spec: link:D:/Projects/dsh_plgn/dsh-russian-locale).
После установки перезапустите DSH или переустановите бандл.

## Использование

Настройки → «Русский язык» → кнопка «Выбрать русский». Выбор сохраняется.

## Пополнение словарей (новые плагины)

Пайплайн в корне репозитория (D:\Projects\dsh_plgn):

1. node tools/extract-dicts.mjs      — перехват словарей из бандлов плагинов
2. node tools/build-ru.mjs plan      — новые ключи → чанки tools/ru-pending/*.json
3. перевод чанков (субагенты)        — результаты в tools/ru-done/
4. node tools/build-ru.mjs merge     — готовые чанки → кэш tools/ru/<ns>.json
5. node tools/build-ru.mjs emit-plugin — генерация lib/client.js этого плагина

Кэш tools/ru/ персистентен: повторный перевод не затирает существующие
строки — обрабатываются только новые ключи.

## Ограничения

- Переводятся только строки, которые плагины отдают через locale-сервис DSH.
  Жёстко зашитые строки и ядро DSH остаются на исходном языке.
- Словари zh/en самих плагинов не изменяются — регистрируется незанятая локаль ru.