# Общие договорённости (контракты)

Правит Штурман. Предложить или изменить контракт — раздел «Для других → Штурман» в своём статусе, с текстом правки.
Владелец раздела — окно, которое его предлагает; остальные читают. Статус раздела: **черновик** → **принят**.

## 1. Флаги правил — принят

- Всё, что меняет игру, живёт за флагом в `GameOptions.redesign` (тип `Redesign`, `src/engine/state.ts`). Без флага
  игра — как в RULES.md: `npm run sim -- --games 3000 --seed 1` = Пираты 46,5 %. Это проверяет каждое окно перед пушем.
- Каждое окно объявляет **тип** своего флага в своём модуле (`src/engine/<модуль>.ts`), а в `Redesign` добавляет **одну
  строку** `имя?: Тип; // <окно>`. Все флаги по умолчанию выключены (`undefined`).
- Свои наборы флагов для прогонов — в своём файле `scripts/<окно>-configs.ts` (как `scripts/battlefield-configs.ts`),
  а не правкой общих `scripts/sim-rules2.ts`.
- `data/game-data.json`, `RULES.md`, печать — без «да» автора не трогать. Числа флага — в его типе/конфиге.
- Новые поля событий — через `eventsFor`, тест на утечки (`tests/view.test.ts`, `tests/server.test.ts`) расширять.
  Случайность — только `src/engine/rng.ts`.

| Флаг (`Redesign.…`) | Окно | Что делает | Где |
|---|---|---|---|
| `SET_0912` (набор: `maneuver`, `revengeShot`, `legend3`…) | Механики | Набор 09.12: бесплатный манёвр после первого Залпа, «Месть» отвечает выстрелом, Порох одним шагом с картой моря, командная Легенда | `src/engine/rules2.ts`, `docs/rules-2/decisions.md` |
| `legend3: { p: 'boarding', c: 'depth', n }` | Механики | Легенда 4: «На абордаж всей командой» / «Удар из глубины» | `rules-2-runs: docs/rules-2/itog.md` |
| `survival: { lastStand }` | Механики | «Последний бой»: Корпус 0 — воюет до конца хода своей команды, Залпы +1, бить только Залпом по Пушкам | `rules-survival: docs/rules-2/survival.md` |
| `field: FieldRules` | Поле и мир | Поле Д: три колонки, «вне выстрела», один бесплатный Манёвр до Залпов | `battlefield: docs/rules-2/battlefield.md` |
| `field: { kind: 'sea', sea: SeaRules }` | Поле и мир | Морская карта «Морские зоны», вариант zK; `seaRedesign('zK', <карта>)` | `claude/sea-map: scripts/pole-mir-configs.ts`, `docs/rules-2/sea-map.md` |
| `legend3` + «Ложный флаг» 3, `depthDutch` | Механики | «Ложный флаг» 3; «Удар из глубины» только у «Голландца» | `claude/mechanics-2: docs/rules-2/false-flag-3.md`, `legend4-variants.md` |
| `team: TeamRules` | Механики | Новые командные механики, финалист И4 «Залп эскадры» | `claude/mechanics-2: docs/rules-2/team-ideas.md` |
| `FULL` (конфиг) | — | Всё вместе: набор + Легенда 4 + «Последний бой» | `scripts/battlefield-configs.ts` |

## 2. Данные поля из клеток (морская карта) — принят, формат v2, владелец «Поле и мир»

Принят 15.12 (круг 1), уже работает в коде `claude/sea-map@4d91a50`. Черновик v1 Штурмана отменён.

- Файл `data/maps/<id>.json` (не в game-data.json): `{ id, name, version, grid: "zones"|"hex"|"square", w, h,
  cells: [строки], zones: [{ id (1 символ), type, label?, to? (течение: id зоны), loot? }],
  starts: { ПИРАТЫ: [id, id], КОМПАНИЯ: [id, id] }, notes }`.
- Зоны рисуются «пиксельной» картой из мелких гексов (нечётный ряд сдвинут вправо на полгекса): символ в `cells` =
  id зоны, `.` = суша, пробел = вне карты. Соседство зон — общая сторона гексов. Тот же формат читают экран и печать.
- Типы: `sea, island, reef, shoal, current, fog, fort, wreck, cove, deep` (в работе: sea, reef, shoal, current, fog,
  fort + `loot`).
- `loadMap(file): SeaMap` → `{ cells[{id,type,x,y,to,loot,label}], adj, dist, starts, hexes, land }` — чистая функция,
  `src/engine/seaMap.ts`; `mapOf(file)` — с кэшем. У корабля `pos` = индекс зоны.
- Дальность (zK): **своя зона — в упор** («напротив», абордаж, полный урон); **соседняя или через одну — на дистанции**
  (−1, как диагональ); дальше — вне выстрела; туман — только в упор и из соседней зоны. Шаги — по воде.
- Карты сейчас: `open-sea`, `archipelago` (v5), `fort-strait`.

## 3. Токены стиля — принят заново 15.12 (вторая волна), владелец «Вид: экраны»

- Токены прототипа Удобства (`proto/ui-full: docs/ui/full/tokens/`) **сняты** вместе с прототипом (отзыв автора: «плачевный
  интерфейс… столы уродливы»). Не брать.
- **Эталон вида — нынешний сайт и печатный набор** (карта Карибов, пергамент, латунь, гравюрные значки). Новое — только
  детальнее, не проще. Направление нового стиля — «Каюта капитана».
- Флаг вида — `src/ui/look/look.ts`, функция `isLookV3()`. Токены — `src/ui/look/tokens.css`. Владелец — «Вид: экраны».
- Включение: адрес `?look=v3` и пункт настроек «Новый вид (проба)». **Старый вид по умолчанию** — без флага сайт как был.
- Код нового вида пишет цвета и размеры только через токены из `tokens.css`; старый вид не трогает.
- Только свои SVG/CSS, без эмодзи. Правила интерфейса — `docs/ui/RULES.md`; правила рисунка — `docs/art/` от «Свода».

## 4. API движка — принят

- `src/engine/` — чистые функции без React и Node API.
- Скрытое режется в `viewFor` / `eventsFor` на сервере.
- Анимации — по событиям и `fx`, эталон `docs/mockups/anim/level1/` (сначала `PORTING.md` и `docs/mockups/anim/RULES.md`).
  Плавные анимации на телефоне уже исправлены — не ломать.

## 5. Запрос прогона к «Боты и баланс» — принят

Пишется в свой статус, раздел «Для других → Боты и баланс»:

```
ПРОГОН: <короткое имя>
ветка/коммит: <ветка>@<sha>
флаги: <конфиг из scripts/<окно>-configs.ts или литерал Redesign>
боты: обычные | сильные П | сильные К | оба сильные
партий/сиды: 500 отсев | 3000 seed 1 и 2 | сильные 400
мерить: доля Пиратов ±, раунды, первое потопление, ходы одним кораблём, <своё>
ответить: <окно>
```

Сильный бот одной командой (ветка `claude/smart-bots-2`, `scripts/smart-bots-2.ts`):
`npm run sim:smart2 -- --config <окно>:<имя> --pirates strong --company strong --games 400 --jobs 4` (≈17 мин);
`<имя>` — объект, ключ `SETS.x` или вызов функции из `scripts/<окно>-configs.ts`, например
`"pole-mir:seaRedesign(zK,open-sea)"`. Подробно — `docs/rules-2/smart-bots-2.md`. Мерки сильными — всё равно у Ботов.

Лесенка: отсев 500 → кандидаты 3000 (seed 1 и 2) → сильные по 400 только финалистам. Ответ — в статусе Ботов строкой
«ПРОГОН <имя>: …» с путём к отчёту.

## 6. Ветки, журналы, отчёты — принят

- Каждое окно — своя ветка. В чужие ветки не коммитить, чужой код — `git show` или merge в свою ветку (и записать).
- Журнал окна — `docs/progress/<окно>.md` в своей ветке. `docs/PROGRESS.md` не трогать.
- Картинки — `report/<окно>/` (не в git). Ничего не сливать в main. PR — один раз, когда работа дня готова.
- Интеграционная ветка — `integration/2026-12` (окно «Интеграция»). Берёт только помеченное «готово к проверке».
- `docs/` — не больше 100 МБ (`scripts/check-size.mjs`), уже ~94 МБ. Видео, png, кадры — только в `report/<окно>/`.
- В `.claude/settings.json` не класть запреты `Edit/Write(./src/**)` в ветки, которые идут в integration или main.
- Готовое к проверке помечать в статусе: «**готово к проверке**: <что>, <ветка>@<sha>, <как смотреть>».

## 7. Вторая волна (15.12) — владение и точки стыка, принят

Пока окна не уточнили в статусе «мои файлы», действует таблица ниже. Окно, которому нужен чужой файл, пишет владельцу
через «Для других», а не правит сам. Список «мои файлы» — в первом статусе каждого окна; Штурман переносит его сюда.

| Окно (файл) | Владеет |
|---|---|
| Свод рисунка (svod) | `docs/art/**` (MAP, RULES, REVIEWER, HISTORY), `scripts/art-*.mjs`, `src/ui/art/library/**` |
| Вид: экраны (vid-ekrany) | `src/ui/look/**`, `src/ui/settings/**`, `src/ui/menus/**`, `src/ui/start/**`, `src/ui/net/**` (лобби), `src/ui/Catalog.tsx`, `src/ui/styles.css`, `src/ui/game/Victory.tsx` + `victory.css`, поле `lookV3` в `src/ui/storage.ts`, `docs/ui/v3/**` |
| Вид: стол (vid-stol) | `src/ui/game/**` кроме `fx/`, `perf/`, `Victory.tsx`, `victory.css`; `Overlays.tsx` (сигнал `vid-ekrany--look` подан); `src/ui/game/v3/**`, `src/ui/ShipView.tsx`, `CardView.tsx`, `CardArt.tsx`, `card-art.css`, `table-polish-2.css`, `docs/ui/v3/BAR-table.md` |
| Анимации (animacii) | `src/ui/game/fx/**`, `src/ui/game/perf/**`, `docs/mockups/anim/**`, `scripts/dump-fx-events.ts`; «живое море в меню» — `src/ui/game/fx/menuSea/` (отдаёт «Виду: экраны») |
| Звук (zvuk) | `src/ui/sound.ts` (вход), `src/ui/sound/**`, `public/sfx/**`, `scripts/sound-*`, `tests/sound.test.ts` |
| Поле и мир 2 (pole-mir) | `src/ui/seamap/`, `src/engine/seaMap*.ts`, `src/engine/seaPlay.ts`, `data/maps/`; точки привязки на морской карте |
| Фичи онлайн 2 (fichi) | логика фич `src/engine/<фича>.ts`, `src/ui/helper/**`, `src/net/` (в т. ч. `strongBot.ts` + worker), сервер фич; установка на телефон (`public/` manifest, service worker) |
| Боты и баланс (boty) | `src/engine/ai/`, `scripts/smart-bots-2.ts`, прогоны сильными |
| Ревизор (revizor) | кода игры не пишет: `docs/review/2026-12.md`, `tests/revizor-*.test.ts`, блок «Ревизор» в `tests/server.test.ts`; вердикт «PR #120», список «что вынести из `docs/`» |
| Интеграция (integraciya) | `integration/2026-12`, `package.json`, CI, `.claude/settings.json` |

- **Строки в чужих файлах (объявлены, владельцы их не трогают):** Звук — 2 строки в `src/ui/game/Game.tsx`
  (`useGameSound`), 3 скрипта в `package.json`; Фичи — 7 строк в `src/ui/App.tsx` (`?helper`) и `bots?` в
  `src/engine/match.ts`. `src/ui/App.tsx` ничей — правки только объявленные, сводит Интеграция.
- **Сигналы второй волны поданы (15.12):** `vid-ekrany--look`, `vid-ekrany--tokens`, `vid-stol--fx-anchors`,
  `pole-mir--fx-anchors`, `animacii--cues` (`onCue(name, atMs)`), `zvuk--cues/settings/listen`, `boty--entry`
  (`strongMove(state, data, { msPerMove })`), `svod--v1/reviewer/art-check/gotovo`, `integraciya--osnova`.
- **Первый коммит «Вида: экраны»** — вынести `SettingsSheet` и `RulesSheet` из `src/ui/game/Overlays.tsx` в
  `src/ui/settings/`. После этого — сигнал `signals/vid-ekrany--look.md` (там же: `isLookV3()` и `tokens.css` готовы).
- **Точки привязки эффектов** (куда летит ядро, где горит корабль): на столе — атрибуты `data-fx-*` от «Вида: стол»; на
  морской карте — от «Поля и мира 2». Адресат — «Анимации». Список точек — в сигнале `<окно>--fx-anchors.md`.
- **Звук:** `soundCue(name)` из `src/ui/sound/`. Где начинается эффект (момент для звука) — от «Анимаций», сигнал
  `animacii--cues.md` со списком имён cue; «Звук» отвечает своим `zvuk--cues.md`.
- **Сильный бот на сайте:** точку входа (Web Worker, предел времени на ход) даёт «Боты» сигналом `boty--strong-entry.md`;
  «Фичи онлайн 2» подключают уровень сложности, «Вид: экраны» — переключатель в настройках.
- **Проверяющие:** порядок — из заданий окон; откалиброванный текст проверяющего-арт-директора — `docs/art/REVIEWER.md`
  от «Свода» (до него — проверять по эталону: нынешний сайт и печать, «детальнее, не проще»).
- **Сигналы:** `docs/coord/signals/<окно>--<что>.md`. **Кадры:** `docs/coord/shots/<окно>/` (`<экран>-<old|v3>-<phone|pc>.png`,
  ≤ 400 КБ). Отчёт автору ссылается на них.
- База кода второй волны — `integration/2026-12`, если задание окна не называет другую.
