# Карта рисунка: где что лежит

Ведёт окно «Свод рисунка». Сверено с ветками 15.12.2026 (`integration/2026-12@4990422`, `main`).
Правила — `docs/art/RULES.md`, история по датам — `docs/art/HISTORY.md`, текст арт-директора — `docs/art/REVIEWER.md`.

Обозначения:
- **main / int** — есть ли в `main` и в `integration/2026-12` («да» / «нет»). Всё, что «да» в main, сейчас на сайте.
- **Лучшая версия** — где брать, если нужно доработать.
- **Статус** — принято (автор сам слил PR в `main` — у всех слитых PR `merged_by` = владелец репозитория — или сказал словами; источник указан) /
  отвергнуто (только словами автора, с источником) / остановлено агентом (решения автора нет) / в работе / решения не было.
- **Источник решения** — слова автора или запись агента о решении с датой («решение пользователя 12.11» в журнале или документе); запись агента так и помечена.
- **Даты** — у PR день слияния (UTC); у ветки без PR — день коммитов. Ссылки на доску — без номера строки (доску правят все окна), с цитатой.
- **Ветка / PR** — тот PR, который добавил файлы (сверено по `gh api repos/…/pulls/<N>/files` для каждого файла строки, 15.12; если файлы строки добавили разные PR — названо, какой что); правки позже — «доработка #N». У цепочки #96 → #99 → #100 список файлов PR показывает только разницу с базой: «есть и в #99, #100» проверено по веткам.
- Ветки, которых больше нет в `git branch -r`, читаются через PR: `git fetch origin pull/<N>/head:refs/remotes/pr/<N>`.

## 1. Корабли

Четыре корабля: «Чёрная жемчужина» (Ж, Пираты), «Месть королевы Анны» (М, Пираты), «Индевор» (И, Компания),
«Летучий голландец» (Г, Компания). Цвета колод (решение автора 31.10, `task/menus-ships: docs/tasks/ships-real.md`):
Ж `#26221F`, М `#8A2E1C`, И `#9C7A2C`, Г `#2C6658` — реализм добавляется формой, светом и деталями, не новой гаммой.

### 1.1. Меню

| Что | Путь | Ветка | main / int | Лучшая версия | Статус |
|---|---|---|---|---|---|
| Корабли сцен меню, вид сбоку | `src/ui/menus/art/Boat_{pearl,revenge,endeavour,dutch}-asset-ship_*.svg` | main (загрузил автор сам («Add files via upload», в main — с #77 menus-mockup, 25.10), на нынешний путь перенёс #78 menus-all) | да / да | эта | принято: PR слит автором; макеты меню — «Макеты, утверждённые пользователем 24.10» (описание PR #77) |
| Корабли у причала (сцена подготовки) | `src/ui/menus/art/Dock_*-asset-ship_*.svg` | main (#78) | да / да | эта | принято: PR слит автором; макеты меню — «Макеты, утверждённые пользователем 24.10» (описание PR #77) |
| Гравированный корабль чернилами | `src/ui/menus/art/Boat_engraved_ink-asset-ship_engraved_ink.svg` | main (#78) | да / да | эта | принято: PR слит автором; макеты меню — «Макеты, утверждённые пользователем 24.10» (описание PR #77) |
| Растровые копии кораблей меню | `src/ui/menus/posters/Boat_*.webp`, `Dock_*.webp` | main (#81 menus-speed) | да / да | SVG выше — исходник | принято: PR слит автором (скорость, 26.10) |
| Исходники кораблей макета меню | `docs/mockups/menus/assets/ships/*` (9: 7 SVG, `preview.png`, `README.txt`) | main (загрузил автор сам («Add files via upload», в main — с #77 menus-mockup, 25.10), на нынешний путь перенёс #78 menus-all) | да / да | `src/ui/menus/art` | макет, решения не было |
| «Корабли по-настоящему» (пропорции, свет с любой стороны — `light: 'left' \| 'right'`, корпуса по типу) | задание `docs/tasks/ships-real.md` | `task/menus-ships` (только задание) | нет / нет | — | в работе: задание с решениями автора 31.10, рисунок не делался |

### 1.2. Стол

| Что | Путь | Ветка | main / int | Лучшая версия | Статус |
|---|---|---|---|---|---|
| Большие корабли на воде стола, v3 (+ панорама Победы на `bigships.json`; сама панорама рисуется в `pano.ts` — строка «Медали…») | `src/ui/game/art/bigShips.ts`, `bigships.json` | main (#42, 19.10; v3 — доработка #46 a5-art3) | да / да | эта | принято: PR слит автором (план a5-art3 «утверждён 19.10.2026» — `docs/progress/a5-art3.md:4`) |
| Значки кораблей у планшетов | `src/ui/game/art/ships.ts` (ships3) | main (#40; v3 — доработка #46) | да / да | эта | принято: PR слиты автором; v3 — план a5-art3 «утверждён 19.10.2026» (`docs/progress/a5-art3.md:4`) |
| Корабли для иконок погоды | `src/ui/game/art/ship3wx.json` | main (#46) | да / да | эта | принято: PR слиты автором; v3 — план a5-art3 «утверждён 19.10.2026» (`docs/progress/a5-art3.md:4`) |
| Корабли стилей-проб | `docs/ui/look/assets/ships/*` (40 webp), `docs/ui/look2/assets/ships/*` (40) | `look/` — `proto/look` (#111); `look2/` — добавлен в #118 (`proto/ui-full`; у `proto/look-2` своего PR нет), в integration — через #120 | нет / да | не брать (вывод свода) | решения автора о них нет; автор снял прототип `proto/ui-full` 15.12 (`coord/board: docs/coord/BOARD.md`, таблица окон: «прототип снят автором») с правилом «рисовка иконок, кораблей, дизайн должен быть на высшем уровне и совпадать или превосходить детализацию имеющихся» (задание волны от автора — `art/library: docs/progress/svod-task.md:147–148`; то же на доске — `coord/board: docs/coord/BOARD.md`, «Отзыв автора о снятом прототипе»); о прототипах `proto/look`, `proto/look-2` в задании свода ничего нет. «Не брать» — вывод свода: растр того же корабля, что SVG в библиотеке (раздел 8). Сами рендеры — того же корабля, что SVG в библиотеке (раздел 8) |
| Корабли прототипа ui-full | `docs/ui/full/shared/*` (рисуются кодом) | `proto/ui-full` (#118) | нет / да | не брать | отвергнуто 15.12: «довольно плачевный интерфейс… почему они настолько всё упростили» (задание волны от автора — `art/library: docs/progress/svod-task.md:147–148`; то же на доске — `coord/board: docs/coord/BOARD.md`, «Отзыв автора о снятом прототипе») |

### 1.3. Окно корабля

| Что | Путь | Ветка | main / int | Лучшая версия | Статус |
|---|---|---|---|---|---|
| Сцены окна корабля (корпус, крупный план, медаль, особенности, Легенда) | `src/ui/game/ship-window/art/{Dutchman,Endeavour,Revenge,Main,Phone}-*.svg`, `src/ui/game/ship-window/art/track-*` (всего 44 файла) | main (#75, 24.10) | да / да | эта | принято: слито автором в main; окно «извлечено из принятого макета» #72 mockups-windows — `docs/progress/ship-window.md:23` |
| Постеры окна корабля (растр) | `src/ui/game/ship-window/posters/{pearl,revenge,endeavour,dutchman}.webp` | main (#84 fix-after-polish, 27.10) | да / да | эта | принято: PR слит автором |
| Общие кадры сцен окон (корабль, погода, меню) | `src/ui/game/scene-window/art/art-*.webp` (637 файлов, 15,5 МБ) | main (#81 menus-speed) | да / да | эта | принято: PR слит автором (скорость) |
| Макет окна корабля | `docs/mockups/ship-window/assets/*` (14) | main (#72) | да / да | `src/ui/game/ship-window` | принято: PR слит автором (макет) |

### 1.4. Печать

| Что | Путь | Ветка | main / int | Лучшая версия | Статус |
|---|---|---|---|---|---|
| Планшеты кораблей v2/v3: борт, порты, ванты, эмблема, оборот «Затонул» | `tools/print/parts/boards/{pearl,revenge,endeavour,dutch,emblem,frame,paint,wreck*}.ts` | `claude/fervent-fermat-pzvh53`: корабли, `frame`, `paint` — #99; `emblem`, `wreck*` — #100 (он же доработал `endeavour`, `frame`) | нет / нет | #100 | в работе: печать не трогать (задание волны 15.12, `docs/progress/svod-task.md:93`), типография — «пока нет» (`coord/board: docs/coord/BOARD.md`, «Типография — пока нет») |
| Гнёзда под жетоны кораблей на «Схеме боя» (латунные проёмы 33 мм под жетон 30 × 30; сами жетоны — буква на цветном круге, `tools/print/parts/tokens-art.ts`) | `tools/print/parts/scheme.ts` | #100 | нет / нет | #100 | в работе: печать не трогать (`art/library: docs/progress/svod-task.md:93`) |
| Задники карт кораблей | `docs/mockups/print/art/back-{pearl,revenge,endeavour,dutch}.jpg` | #96 `claude/epic-keller-w73ykl` (открыт; есть и в #99, #100 — они от него) | нет / нет | #100 | в работе |
| Справка по кораблям-образцам | `docs/mockups/print/ships-refs.md`, `docs/mockups/print/V2ship.{html,jpg}` | #96 (есть и в #99, #100) | нет / нет | #100 | справка, решения не было |

## 2. Иконки

### 2.1. Стол

| Что | Путь | Ветка | main / int | Лучшая версия | Статус |
|---|---|---|---|---|---|
| Погружение и Душа | `src/ui/game/art/icons/{dive,soul}.svg` | main (#57 ui-5, 22.10) | да / да | эта | принято: PR слит автором |
| Оснастка стола: пушка у кнопки, ядра, бухта каната, решётка, фонарь, порты, свеча, чернильница | `src/ui/game/art/rig/*.svg` (9), `src/ui/game/art/cannon.ts`, `src/ui/game/art/knot.ts` | main (#47 rig, 19.10) | да / да | эта | принято: «План утверждён пользователем 19.10.2026», правки автора по якорю и фонарю (`docs/progress/rig.md`) |
| Доски стола, плитка палубы, дуб | `src/ui/game/art/table.ts`, `deckTile.ts`, `oak.ts` | main (#40 a5-table, #47) | да / да | эта | принято: PR слит автором |
| Значки статусов кораблей: Пожар, Чёрная метка, Блокада, переговоры, вуду, «без Реакции», под водой, всплыл (ключи `fire`, `mark`, `blockade`, `parley`, `voodoo`, `noReact`, `under`, `surfaced`; в `status.ts` ещё `sunk`); значки Корпуса HULL / HULL_X — в `cells.ts` (строка ниже) | `src/ui/game/art/status.ts`, `status3.ts` | main (`status.ts` — #40, доработки #47, #49; `status3.ts` — #47 rig) | да / да | `status3.ts` | принято: PR слит автором |
| Иконки погоды WX2 | `src/ui/game/art/wx.ts` | main (#46) | да / да | эта | принято: PR слит автором |
| Медали, печать «Чёрная метка», веер, огонь, клетки шкал (в `cells.ts` — и значки Корпуса HULL / HULL_X), панорама, рисунки Легенд | `src/ui/game/art/{medal,medals,seal,fan,fire,cells,pano,legendArt}.ts` | main (#40: `medals`, `seal`, `fan`, `cells`; #41: `fire`; #42: `legendArt`; #45: `medal`, `pano`; доработки #44, #46, #47, #62) | да / да | эти | принято: PR слит автором (Чёрная метка: «печать, а не водяной знак» — `main:docs/PROGRESS.md:279`) |
| Иконки меню (Правила, Карты, Настройки, Матч ботов, режимы игры) | `docs/mockups/menus/assets/icons/*` (26) → в коде меню | main: 13 значков (`ic_bell`, `ic_book`, `ic_cards`, `ic_compass`…) — коммит агента в #77 menus-mockup (#78 доработал 9 из них); 13 (`ic_autohelm`, `ic_bomb`, `ic_cannon`, `ic_chart`…) — загрузил автор сам («Add files via upload» в #77), на нынешний путь перенёс #78 menus-all | да / да | эта | принято: PR слит автором (макеты меню) |
| Картинки окна погоды: корабли сцен погоды, карта, свисток (`art/*`) и постеры погод (`posters/*.webp`) | `src/ui/game/weather-window/art/*` (32), `src/ui/game/weather-window/posters/*.webp` (18) | main (`art/*` — #76, 25.10; `posters/*` — #84 fix-after-polish, 27.10) | да / да | эта | принято: слито автором в main; PR #76 «weather-window: the sea window from the accepted mockup», «План подтверждён» — `docs/progress/weather-window.md:4` |
| Иконки прототипов (стили) | `docs/ui/proto/assets/icons/*` (26), `docs/ui/proto/assets/svg/*` (34) | `proto/ui-styles` (#109) | нет / да | `svg/*` — это гравюрные значки печатного набора (#96 → #100 `tools/print/parts/icons.ts`); `icons/*` — растр, не брать (вывод свода) | решения автора о прототипе нет; «не брать» — вывод свода: `icons/*` — растр, `svg/*` есть в печатном наборе |
| Иконки концепта «лёгкая гравюра» | `docs/mockups/ui-rework/C-light/icons/*.svg` (18: crew, guns, hull, sails, powder, souls, fire, legend, фазы, эмблемы) | `claude/print-art-online` (без PR) | нет / нет | только как образец толщин | решения не было (концепт 03.12) |

### 2.2. Печать

| Что | Путь | Ветка | main / int | Лучшая версия | Статус |
|---|---|---|---|---|---|
| Гравюрный набор значков печати (Порох, Душа-фляга, Пушки, Паруса, Команда, Корпус, типы карт) | `tools/print/icons.ts`, `tools/print/parts/icons*.ts`, лист `docs/mockups/print/Icons2.{html,jpg}` | `tools/print/icons.ts` и лист `Icons2` — #96; `tools/print/parts/icons*.ts` — #100 | нет / нет | #100 | в работе: печать не трогать |
| Медали типов карт: Заряд, Приказ, Реакция, Ремонт | `docs/mockups/menus/assets/icons/{ic_t_charge,ic_t_order,ic_t_reaction,ic_t_repair}.svg` | main (загрузил автор сам («Add files via upload», в main — с #77 menus-mockup, 25.10), на нынешний путь перенёс #78 menus-all); те же байты — `docs/mockups/print/icons/` в цепочке печати #96 → #98/#99 → #100 (пришли из её основы) и ещё в `art/smooth-figures` (#108), `task/print-kit`, `claude/bortom-card-art-d9h4y7`, `claude/inspiring-dijkstra-v95qc6` | да / да | эта (в коде сайта не используется) | принято: PR слит автором (макет меню) |
| Фляга Душ печатных карт | `docs/mockups/print/icons/soul-flask.svg` | #96 (есть и в #99, #100; копии — в `art/smooth-figures`, `task/print-kit`, `claude/print-kit-boards-memo-wxfnxa`, `claude/bortom-card-art-d9h4y7`) | нет / нет | библиотека `src/ui/art/library/types/` | в работе |
| Карта Карибов (пергамент) | `tools/print/map/{caribbean.json,chart.ts,build-map.ts}` | #100 | нет / нет | #100 | в работе |
| Жетоны и монета Чёрной метки | `tools/print/parts/{tokens,tokens-art,mark-coin}.ts` | `tokens.ts` — #96 (доработан в #99, #100); `tokens-art.ts`, `mark-coin.ts` — #100 | нет / нет | #100 | в работе |

### 2.3. Карты (значки на картах)

| Что | Путь | Ветка | main / int | Лучшая версия | Статус |
|---|---|---|---|---|---|
| Значки на карте сайта (тип, стоимость Пороха) | `src/ui/CardView.tsx`, `src/ui/card-art.css` | main (`CardView.tsx` — #2, значки на карте в нём и `card-art.css` — #83 card-art) | да / да | эта | принято: PR слит автором |
| «Простые» значки печати карт | — | `card-art-detail` (#92) | убраны | — | убраны агентом 30.10 (коммит c8cbcb0 «Drop the simple print icons: the game's own icons stay»; слов автора об этом не нашёл) |

## 3. Картинки карт

| Что | Путь | Ветка | main / int | Лучшая версия | Статус |
|---|---|---|---|---|---|
| Картинки карт сайта (81 + миниатюры) | `src/ui/art/cards/*.webp`, `src/ui/art/cards/thumb/*.webp` | main (картинки — #83 card-art, 27.10; миниатюры `thumb/` — #84 fix-after-polish) | да / да | эта | принято: PR слит автором |
| Исходники сцен карт (генератор) | `tools/card-art/scenes/*.cjs`, `tools/card-art/export.mjs` | main (#86 card-art-sources) | да / да | эта | принято: PR слит автором |
| Макеты картинок «было / стало» | `docs/mockups/2026-10-26/card-art/*` (81 webp + `manifest.json` и 2 css) | main | да / да | `src/ui/art/cards` | принято: «Макеты 26.10.2026 (утверждены владельцем)» (`docs/mockups/2026-10-26/README.md:1`) |
| Печатные сцены: больше света и деталей, камера на карту | `tools/card-art/scenes/portrait.cjs` | #92 card-art-detail (30.10; сам файл и остальные `scenes/*.cjs` добавил #86 card-art-sources, 29.10) | да / да | эта | принято: PR слит автором |
| Портретные печатные картинки, все 75 карт | `tools/card-art/scenes/portrait-*.cjs` | PR #94 (`claude/kind-ramanujan-jr1725`), #95 (`claude/zealous-hypatia-c4wmj5`); те же файлы добавлены и в #96 | нет / нет | #100 (взял лучшие сцены) | устарели по оценке Интеграции (рекомендует закрыть без слияния; решения автора нет — `coord/board: docs/coord/status/integraciya.md`: «Закрыть без слияния #94, #95, #98 (устарели)? Рекомендую да.»); образцы уровня — 6 карт из `portrait.cjs` (STYLE.md) |
| Печатные картинки, проход 3 и s5 (Сундук, Компас Джека, Чёрная метка) | `tools/card-art/scenes/print/*.cjs`, `tools/card-art/scenes/portrait-*.cjs` | `print/*.cjs`: #96 (89), #97 (15; влит в #96), #98 `claude/new-session-5168ks` (ещё 29 и правки 18); `portrait-*.cjs` — #94 (те же в #95, #96); s5 (`*-v5.cjs`, 6 файлов) — `claude/bortom-card-art-d9h4y7`, без PR | нет / нет | #100 | устарели / в работе в #100 |
| Руки и лица «гладко» (3D-манекен, тон, гравюра) | `tools/card-art/experiments/3d/frag/podkup-*.svg` (4) | `art/smooth-figures` (#108) | нет / нет | не брать (вывод свода) | остановлено агентом 09.12 (решения автора нет): коммит 5ca26df5 «blind review prefers the accepted hands» — остаются нарисованные кулаки Норрингтона; в заголовке PR «do not merge» |
| Тонировка «пергамент» для печати | `ART_TONE=parchment` | `art/smooth-figures` (#108) | нет / нет | — | проба, выключена по умолчанию, решения не было |
| Библия стиля печатных картинок | `docs/mockups/print/STYLE.md` (+ `docs/mockups/print/style/da-*`, `docs/mockups/print/style/net-*`) | #96 (в #99, #100 тот же файл) | нет / нет | #100 | в работе: #96 не слит, решения автора о самом документе нет; в нём записаны два решения пользователя 12.11 (тёмное можно, печать без подъёма теней — §4; запись агента) |

## 4. Афиши и сцены меню

| Что | Путь | Ветка | main / int | Лучшая версия | Статус |
|---|---|---|---|---|---|
| Сцены меню (ночная гавань, крепость, корабли), фон-карта | `src/ui/menus/posters/{Main,Phone,Pirates,Company,Deep,Blood,Panel,…}.webp` (10 сцен; в той же папке ещё растры `Boat_*`, `Dock_*`, `Chart_*` — строки 1.1 и ниже) | main (#81 menus-speed, 26.10: растр сцен меню из SVG #78) | да / да | эта | принято: PR слит автором |
| Карта-фон меню («Карибское море», роза ветров) | `src/ui/menus/art/chart-{main,net,prep,phone,phone-main}.webp`, `src/ui/menus/posters/Chart_*.webp` | main (`chart-*` — #78, `Chart_*` — #81) | да / да | эта | принято: PR слит автором |
| Украшения меню | `src/ui/menus/art/{flourish,bunting,swap-anchor,swap-arrows}.svg` | main (`flourish`, `bunting` — #78 menus-all; `swap-anchor`, `swap-arrows` — #82 ui-polish) | да / да | эта | принято: PR слит автором |
| Стартовая карта | `public/art/start-map.svg` | main (#9) | да / да | эта | принято: PR слит автором |
| Макеты экранов меню | `docs/mockups/menus/{artboards,assets/bg,previews}` | main: 23 файла (доски `*.dc.html`, `canvas.json`, `support.js`, `vendor/`, превью `laptop.png`, `phone.png`) — коммит агента в #77 menus-mockup; 18 (`assets/bg`, 9 превью, светлые доски `MainLight`, `StartPhoneLight`) — загрузил автор сам («Add files via upload» в #77), на нынешние пути перенёс #78 menus-all; #78 доработал доски | да / да | `src/ui/menus` | принято: «Макеты, утверждённые пользователем 24.10» — описание PR #77; оба PR слиты автором |
| Светлая тема меню («день») | задание `docs/tasks/menus-light.md` | `task/menus-ships` (только задание, 31.10) | нет / нет | — | в работе: задание есть, рисунок не делался |

## 5. Эталон анимаций

| Что | Путь | Ветка | main / int | Лучшая версия | Статус |
|---|---|---|---|---|---|
| Эталон уровня 1: сцены, модули, тайминги | `docs/mockups/anim/level1/` (`anim-demo.html`, `*.js`, `PORTING.md`) | main (#12 p0-setup, 14.10; правки — #22 `re1ampag0-patch-1`, загружено автором через сайт GitHub) | да / да | эта | принято: эталон анимаций (CLAUDE.md) |
| Правила рисования анимаций | `docs/mockups/anim/RULES.md` | main (#65) | да / да | эта | принято: PR слит автором |
| Перенос в игру | `src/ui/game/fx/**` | main (#14 a1-fx-data, #23–#71: по файлу на этап анимаций) | да / да | эта | принято: PR слит автором |
| Кожи анимаций стилей-проб | `docs/ui/look2/ANIM.md` (разбор) и страницы `docs/ui/look2/{sheet,table}.html`, `docs/ui/look2/kit/anim.js` | `proto/look-2` | нет / да | не брать (вывод свода) | решения автора нет |

## 6. Маркеры и трекеры (3D-печать)

| Что | Путь | Ветка | main / int | Лучшая версия | Статус |
|---|---|---|---|---|---|
| Фишки шкал, бегунок Корпуса, кораблики Схемы боя (OpenSCAD, STL) | `tools/3d-markers/{pawn,icons,slider,ship}.scad` (фишки, значки на них, бегунок Корпуса, кораблики), `tools/3d-markers/stl/{pawn,ship,slider}-*.stl`, `tools/3d-markers/pilot-strip.{svg,pdf}` | `claude/3d-markers` (без PR; в integration — через #120) | нет / да | эта | решение автора 02.12 (запись в журнале окна, в main не влито): «02.12 — решение автора: фишки на все шкалы + пробный бегунок Корпуса + 4 кораблика для Схемы боя» (`docs/progress/okno-4-3d-markers.md`) |
| Трекеры: магнитные фишки, колесо, скоба, рельс (14 вариантов) | `tools/3d-markers/{dial,clip,rail}.scad`, `docs/ideas/trackers*` | `claude/trackers` (#115) | нет / да | эта | в работе: сравнение вариантов, решения не было |

## 7. Прототипы стилей

Все — только в `integration/2026-12` как документы (кроме `print-art-online`). Автор словами снял только `proto/ui-full`
(15.12, `coord/board: docs/coord/BOARD.md`, таблица окон: «прототип снят автором»); правило задания свода про него (`art/library: docs/progress/svod-task.md:147, 153`):
из прототипа можно брать только карту экранов и содержимое (что где лежит), не рисунок. Об остальных прототипах в задании свода
и на доске ничего нет: «решения автора нет».

| Что | Путь | Ветка | main / int | Лучшая версия | Статус |
|---|---|---|---|---|---|
| Интерфейс в трёх стилях: «Лоция и латунь» (chart), «Порох и закат» (dusk), «Плакат» (poster) | `docs/ui/full/` (`docs/ui/full/app.html`, `docs/ui/full/table.html`, `docs/ui/full/tokens/`) | `proto/ui-full` (#118) | нет / да | не брать (кроме карты экранов) | **отвергнуто 15.12**: «довольно плачевный интерфейс и меню, почему они настолько всё упростили… столы вообще уродливы — как на таких столах будут проигрываться наши анимации» (задание волны от автора — `art/library: docs/progress/svod-task.md:147–148`; то же на доске — `coord/board: docs/coord/BOARD.md`, «Отзыв автора о снятом прототипе») |
| Семь стилей интерфейса, три доработаны | `docs/ui/look/` | `proto/look` (#111) | нет / да | — | решения не было (09.12: «автор не ответил за 2 часа» — `docs/progress/look.md:12`) |
| Пять стилей («Тропический полдень», «Витраж», «Плакат», «Порох и закат»…) | `docs/ui/look2/` | `proto/look-2` | нет / да | — | решения автора нет |
| Три стиля: печать, бумажный театр, фонарь | `docs/ui/proto/` | `proto/ui-styles` (#109) | нет / да | `docs/ui/proto/assets/svg/*` — гравюрные значки печатного набора; остальное — — | решения автора нет |
| Раскладка стола и жесты | `docs/ui/ux/` | `proto/ux` (#110) | нет / да | — | решения автора нет |
| Стол без лишних кнопок | `docs/ui/ux2/` | `proto/ux-2` (#114) | нет / да | — | решения автора нет |
| Концепт переделки интерфейса: схема боя, планки, «лёгкая гравюра» | `docs/mockups/ui-rework/{A-scheme,B-planks,C-light}` | `claude/print-art-online` (без PR, 03.12) | нет / нет | — | решения не было |
| Макеты стола A5 (автор загрузил сам, #38, #43) и «было / стало» 26.10 | `docs/mockups/a5/`, `docs/mockups/2026-10-26/` | main: `a5/` — загрузил автор сам (#38, #43); `2026-10-26/` — загрузил автор сам без PR («Add files via upload», 26.10) | да / да | эта | **принято**: эталон автора; «Макеты 26.10.2026 (утверждены владельцем)» — это планка, не прототип |

## 8. Библиотека (окно «Свод рисунка»)

Лучшие версии, которых не было в integration, собраны генератором `node scripts/art-library.mjs` из ветки #100
(`claude/fervent-fermat-pzvh53@99b54b1`, через `git archive`, ветку не меняет). Импорт — `src/ui/art/library/index.ts`.
15.12 Интеграция влила библиотеку в integration (`e27c6a13`). Игра её не использует, пока окно-владелец экрана не подключит её (за `?look=v3`).

| Что | Путь | Ветка | main / int | Лучшая версия | Статус |
|---|---|---|---|---|---|
| Четыре корабля печатного набора: ванты с выбленками, штаги, реи и паруса со светотенью, обшивка, порты, фонари кормы, флаги по ветру; свет сверху слева | `src/ui/art/library/ships/{pearl,revenge,endeavour,dutch}.svg` (в integration до библиотеки этот корабль был только растром: `docs/ui/look/assets/ships/*.webp`) | `art/library` (исходник — `tools/card-art/scenes/kit/ship.cjs`: добавлен в #96, доработан в #100; взят из #100) | нет / да | эта | влито в integration (`e27c6a13`, Интеграция, 15.12), в main нет; игра не использует; арт-директор его ещё не оценивал; детальнее кораблей меню (path 709–1167 против 239–279, градиентов 255–367 против 5) |
| Те же корабли на воде: небо, вода, пена, отражение | `src/ui/art/library/ships/*-sea.webp` | `art/library` | нет / да | эта | влито в integration (`e27c6a13`, Интеграция, 15.12), в main нет; игра не использует |
| Силуэты кораблей (проверка «узнаётся на 64 px») | `src/ui/art/library/ships/*-silhouette.svg` | `art/library` | нет / да | эта | влито в integration (`e27c6a13`, Интеграция, 15.12), в main нет; игра не использует |
| Гравюрные значки печатного набора, которых нет в integration: «Быстрее ветра», «Меч Тритона», «Казна Компании», «Вечная служба» и четыре Легенды (Джек ускользает, Корабль в бутылке, Армада Компании, Кракен) (8; остальные 26 уже есть — `docs/ui/proto/assets/svg/icon-*.svg`) | `src/ui/art/library/icons/*.svg` | `art/library` (исходник — #100 `tools/print/parts/icons.ts`, `icons-story.ts`) | нет / да | эта | влито в integration (`e27c6a13`, Интеграция, 15.12), в main нет; игра не использует |
| Фляга Душ печатных карт | `src/ui/art/library/types/soul-flask.svg` | `art/library` (байт в байт из ветки `claude/fervent-fermat-pzvh53`; до библиотеки в integration были только растры `docs/ui/proto/assets/icons/flask*.webp`) | нет / да | эта | влито в integration (`e27c6a13`, Интеграция, 15.12), в main нет; игра не использует |
| Корабли v3 (третья волна, 16.12): корабли стола и меню, доработанные — выбленки, штаги, реи с тенью, объём парусов, пояса досками, резьба кормы латунью, три фонаря, вымпелы, отражение корпуса, пена; у «Мести» латинская бизань и блинд | `src/ui/art/library/ships-v3/{revenge,dutch}.svg` (+ `pearl.svg`, `endeavour.svg` — запись попытки, `index.ts` их не отдаёт); генератор `scripts/art-ships-v3.py` | `art/library` | нет / нет | «Месть», «Голландец» — эта; «Жемчужина», «Индевор» — нынешние `src/ui/game/art/bigships.json` | в работе: арт-директор вслепую (3 раунда, запись агента о решении в `docs/progress/svod.md`, «Третья волна») принял «Месть» и «Голландца», «Жемчужину» и «Индевор» — нет (силуэт на 64 px); решения автора не было; игра не использует |
| Значки v3 (третья волна, 16.12): шкалы стола (Корпус, Паруса, Пушки, Команда, Порох) и зоны морской карты (Открытое море, Остров, Риф, Мель, Течение, Туман, Форт, Обломки); сетка 24, три толщины | `src/ui/art/library/icons-v3/*.svg` (13) + `index.ts`; генератор `scripts/art-icons-v3.mjs` | `art/library` | нет / нет | не брать (вывод свода): нынешние `src/ui/game/art/cells.ts` и знаки `ZoneIcon` | остановлено агентом: арт-директор вслепую, 2 захода (второй разрешил автор 16.12: «Разрешить заход значков»; записи агента в `docs/progress/svod.md`, «Третья волна») — оба «не принять»: сетка, чтение на 16 px, вес, манера; игра не использует |

## Дубли (одинаковые файлы в нескольких ветках, сверено по blob-sha)

- `docs/mockups/print/icons/*.svg` (5 файлов) — одинаковые в `#100`, `#99`, `task/print-kit`, `art/smooth-figures`,
  `claude/bortom-card-art-d9h4y7`; четыре из них (`ic_t_*`) — те же байты, что `docs/mockups/menus/assets/icons/ic_t_*.svg` в main.
- `src/ui/menus/posters/Boat_*.webp` — растр из `src/ui/menus/art/Boat_*.svg`; исходник — SVG.
- `docs/mockups/ui-rework/assets/*` (`claude/print-art-online`) повторяет `docs/ui/proto/assets/*` (`proto/ui-styles`).
