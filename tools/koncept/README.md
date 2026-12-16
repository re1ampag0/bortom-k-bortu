# Концепт стола — исходники эскизов

Статичные эскизы шести концептов стола (окно «Концепт стола», 17.12). Это **не код игры**: страницы ничего не делают,
только показывают одно и то же состояние партии шестью способами. Описание концептов, оценки и рекомендация —
`docs/ui/koncept/README.md`. Картинки — в `report/koncept/` (не в git) и на доске `docs/coord/shots/koncept/`.

## Что где

- `page/` — страница эскизов (`index.html?k=1..6`, `&pc` — ПК-вид, `&flat` — плоская раскладка K5 для перспективы).
  `common.ts` — общее состояние партии и единая система элементов (главная кнопка, кнопка, табличка, монета, дорожка,
  печатная карта из `src/ui/print-card`); `k1.ts` … `k6.ts` — раскладки.
- `print/` — выгрузка печатных деталей из `tools/print` (схема, морская карта, гравированные значки, ленты, флаги).
- `gen/` — корабли из библиотеки kit (`ships.cjs`), растр SVG→PNG, съёмка (`shoot.cjs <k> [pc]`), перспектива K5
  (`warp.py`), своя проверка рамок (`check.cjs`: блоки в экране, зазоры ≥ 8 px, ничего поверх корабля).
- `check/koncept.targets.json` — настройки art-check для эскизов (печатная карта — картинка, веер руки — задуманное
  наложение, как `.hand-cards .hcard` у сайта).

## Как запустить (Linux, Node 22)

1. Рабочая копия ветки `feat/print-cards` (в ней печатное лицо карты): `git worktree add ../pc origin/feat/print-cards`,
   `npm ci`, папку `page/` скопировать в `../pc/koncept/`.
2. Выгрузка печати — из рабочей копии `claude/fervent-fermat-pzvh53`: `print/*.ts` через `npx vite-node`, результат —
   в `report/koncept/assets/`. Корабли: `node gen/ships.cjs`, затем `node gen/raster.cjs`.
3. В `../pc/public/` ссылка `k` → `report/koncept`; `npx vite --port 5199 --host 127.0.0.1` в `../pc`.
4. Съёмка: `node gen/shoot.cjs 1` … `6` (телефон 430×932 @2), `node gen/shoot.cjs 4 pc` (ПК 1366×768).
5. Проверка: `node gen/check.cjs`; art-check из `art/library`:
   `node art-check.mjs --targets koncept.targets.json --url 'http://127.0.0.1:5199/bortom-k-bortu/koncept/index.html?k=1' --box '.scr,.scr>*:not(style)'`.

Пути в скриптах `gen/` — как в сессии, где эскизы делались (`/home/user/bortom-k-bortu/report/koncept`); поправьте под себя.
