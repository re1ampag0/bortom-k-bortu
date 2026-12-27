# Устройство кода (черновик)

Снимок ветки `integration/2026-12` @ `b9d97ba4` (16.12). Клон неполный (shallow).

## Поток данных

```
 игрок / бот (src/engine/ai, src/net/strongBot.ts в Web Worker)
        | действие
        v
 LocalGame (src/net/local.ts)  или  сервер server/table.ts  <-- ws /ws -- NetGame (src/net/ws.ts)
        |                              (проверка server/permissions.ts)
        v
 движок: applyAction (src/engine/engine.ts) --> новое состояние + события
        |                                       (случай: src/engine/rng.ts)
        v
 view.ts: viewFor(состояние) / eventsFor(события)  -- режет скрытое для каждого зрителя
        |
        v
 клиент src/ui/game/Game.tsx
   |-- кнопки, «можно ли»  <- настоящее состояние
   |-- анимации: planFx.ts -> очередь FxLayer.tsx -> display.ts (планшеты по отображаемому)
   |                 '-- cue.ts (onCue) --+
   '-- звук: src/ui/sound/gameSound.ts <--+  без анимаций — по событиям (sound/events.ts)
```

## Блоки

**Движок** `src/engine/`. Чистые функции без React и Node API. Вход: `createGame` (`setup.ts`), `applyAction` (`engine.ts`); скрытое режут `viewFor`/`eventsFor` (`view.ts`). Случай — только `rng.ts` (mulberry32, состояние внутри `GameState`). Правила-кандидаты — за флагами `GameOptions` (`redesign`, `seaMap`), по умолчанию выключены. Утечки: `tests/view.test.ts`, `tests/revizor-leaks.test.ts`, `tests/server.test.ts`.

**Данные** `data/game-data.json` — числа и тексты карт; загрузка и проверка — `src/engine/data.ts`, `src/ui/data.ts`. Ещё `data/maps/*.json`, `data/bots/best.json`. Эталон баланса считается на замороженной копии `tests/fixtures/game-data.v0.3.json` (`scripts/sim-check.ts`). Проверка: `tests/data.test.ts`, `tests/main-data.test.ts`.

**Вид / UI** `src/ui/` (React 18, Vite). Вход `main.tsx` → `App.tsx`; стол — `game/Game.tsx`, `Table.tsx`, `Hand.tsx`; меню — `menus/`, `start/`; вид v3 — `look/look.ts`, `game/v3/`; море — `seamap/`. Правила — `docs/ui/RULES.md`. Проверка: e2e `table.spec.ts`, `phone.spec.ts`.

**Флаги адреса** (`git grep URLSearchParams` по `src/`):
- вид: `?look=v3|classic|old`, `&table=a|b|night` (`game/v3/lookV3.ts`: комментарий говорит «a по умолчанию», код — `b`), `?seaChart=old`, `?main=1|0`, `?gamescale=0`, `?liveSea`;
- игра: `?seed=`, `?seaGame=<карта>` (`seed.ts`), `?bots=strong|normal`, `?hints=` (`start/Prep.tsx`), `?speed=instant|0|<скорость>`, `?room=`, `?show[=сид]`;
- отдельные экраны: `?admin`, `?seaMap` (+`&map=`, `&mech=`), `?helper`;
- звук: `?sound=on|off`, `?soundLog=1`;
- отладка: `?perf=1`, `?fps=1`, `?cueLog=1`, `?wxStill=1`; только dev/e2e: `?fxScene=` с 11 подфлагами (`game/fx/FxScene.tsx`), `?hand=`, `?ready=`.
- Флага `?board=…` в integration нет: `?board=print` есть только на `feat/print-cards`/`feat/card-play` (`src/ui/game/Overlays.tsx`). Там же `?play=drag|tap|window`; на `feat/tutorial` — `?tutorial=1|sea`.

**Анимации** `src/ui/game/fx/`. Планировщик `planFx.ts` (события → клипы, порт `docs/mockups/anim/level1/planfx.js`), очередь `FxLayer.tsx` + `queue.ts`, отображаемое состояние `display.ts`. Эталон — `docs/mockups/anim/level1/anim-demo.html`, правила — `level1/PORTING.md`, `docs/mockups/anim/RULES.md`. Проверка: `npx vite-node scripts/dump-fx-events.ts -- --games 100 --seed 1001 --out tmp/fx-games.json`, затем `node docs/mockups/anim/level1/validate.cjs tmp/fx-games.json data/game-data.json`; кадры эталона — `level1/capture.mjs`; тесты `tests/fx-*.test.ts`, e2e `e2e/fx-*.spec.ts`.

**Звук** `src/ui/sound/`: `engine.ts` (WebAudio, 3 канала), `gameSound.ts`, `clips.ts` (по `onCue`), `events.ts` (по событиям), `catalog.json`; 53 mp3 в `public/sfx/` (`npm run sound:build`). Проверка: `tests/sound.test.ts`, `e2e/sound.spec.ts`, `npm run sound:measure`.

**Сервер и сеть.** Протокол — `src/net/protocol.ts` (JSON по WebSocket `/ws`); сервер `server/index.ts` (сайт из `dist/` + ws), `rooms.ts` (комнаты, 24 ч), `table.ts` (партия, только `viewFor`), `permissions.ts`, `main.ts`. Сборка `npm run build:server` (`vite.server.config.ts` → `dist-server/`), Wi-Fi — `npm run lan`, VPS — `Dockerfile`, `docker-compose*.yml`, `Caddyfile`, инструкция `DEPLOY.md`. Проверка: `tests/server.test.ts`, e2e `online.spec.ts`, `net.spec.ts`, `invite.spec.ts`.

**Боты и симуляция.** Базовый бот — `src/engine/ai/bot.ts` (порт `reference/sim.py`), сильный — `ai/strongMove.ts`, `ai/ahead.ts`, морской — `ai/seaBot.ts`; партии — `src/engine/sim/sim.ts`. Проверка: `npm run sim -- --games 3000 --seed 1` (Пираты 46,5 %), в CI — `npm run sim:check`; `tests/bots.test.ts`, `tests/strong-bot.test.ts`.

**Тесты.** Vitest: 99 файлов `tests/*.test.ts` (`npm test`). Playwright: 41 файл `e2e/*.spec.ts` (`playwright.config.ts`: сайт `127.0.0.1:4173`, сервер 8090); кадры — `e2e-shots/` (в `.gitignore`).

**CI** `.github/workflows/pages.yml`: задача `changes` решает, нужен ли e2e; `build` — `check-size.mjs`, `typecheck`, `test`, `sim:check`, `build`, `build:server`; `e2e` — Chromium и WebKit, кадры выкладываются артефактом `e2e-screenshots`; `deploy` — Pages после push в `main`. `scripts/check-size.mjs` запрещает `docs/screenshots/`, `docs/measurements/`, `report/`, `e2e-shots/`, файл > 5 МБ, `docs/` > 100 МБ.

**Печатный набор.** В integration `tools/print/` нет (0 файлов); есть только `tools/card-art/` (10 файлов, `npm run card-art`) и `tools/3d-markers/`. Полный набор — на `claude/fervent-fermat-pzvh53`: `tools/print/` (69 файлов, `npm run print` → `out/print/`, PDF через Chromium) и `tools/card-art/` (~150 файлов). CI-фильтр упоминает `scripts/print` — таких файлов нет.

## Что лежит вне integration

Проверка: `git merge-base --is-ancestor` и `gh api .../compare/integration/2026-12...<ветка>`.

| Ветка | Влита? | Опережает / отстаёт | Что трогает (без `docs/`) |
|---|---|---|---|
| `feat/sea-map-2` | да | 0 / 184 | — |
| `feat/fx-ships` | нет | 10 / 0 | 9 файлов `src/ui/game/fx/` (`boatFx.ts`, `stand.ts`, `volley.ts`…) |
| `feat/fx-print-face` | нет | 21 / 0 | всё `fx-ships` + печатные карты (как `print-cards`) |
| `feat/print-cards` | нет | 6 / 0 | `src/ui/print-card/*`, `src/ui/print-board/*`, `src/shared/print/*`, `CardView.tsx`, `Hand.tsx`, `Overlays.tsx`, 220 файлов `src/ui/art/*` |
| `feat/card-play` (PR #138) | нет | 25 / 0 | то же + `src/ui/game/cardPlay/*`, `Game.tsx`, `Panels.tsx`, `e2e/card-play.spec.ts` |
| `feat/sound` | нет | 1 / 246 | только `docs/progress/zvuk.md`; целиком входит в `feat/sound-looks` |
| `feat/sound-looks` (PR #135) | нет | 19 / 0 | `src/ui/sound/*` (7), 31 mp3 `public/sfx/d1…d3-*`, `scripts/sound-*.mjs`, `tests/sound.test.ts` |
| `feat/tutorial` (PR #137) | нет | 22 / 0 | `src/engine/tutorial.ts`, `src/ui/tutorial/*`, `App.tsx`, `src/ui/settings/*` (2), тесты |
| `claude/mechanics-2` (PR #121 → `claude/rules-2-runs`) | нет | 18 / 627 | правила (`turn.ts`, `volley.ts`, `holes.ts`, `legend3.ts` и др., новый `perekos.ts`); `ai/ahead.ts`, `ai/strongMove.ts` |
| `claude/smart-bots-2` | нет | 15 / 655 | `ai/ahead.ts`, `ai/strongMove.ts`, `scripts/smart-bots-2.ts`, новый `scripts/strong-runs.mjs` |
| `claude/smart-bots-2-sea` | нет | 9 / 272 | `ai/ahead.ts`, `tests/ahead.test.ts` |
| `claude/fervent-fermat-pzvh53` | нет | 474 / 745 | `tools/print/` (69), `tools/card-art/` (145), а также `package.json`, `pages.yml`, `check-size.mjs` |

**Где будут конфликты:**
1. `feat/print-cards`, `feat/fx-print-face`, `feat/card-play` несут одни и те же изменения печатных карт разными коммитами (не предки друг друга). После слияния первой две другие столкнутся в `src/ui/game/Hand.tsx` (у `card-play` +94 строки), `Overlays.tsx`, `src/ui/print-card/PrintCard.tsx`, `hand.css`, `css.ts`, `print-board.css`. Вливать одну линию: `card-play`, затем только fx-часть.
2. `feat/fx-ships` целиком входит в `feat/fx-print-face` — сливать одну из них.
3. `claude/mechanics-2`, `claude/smart-bots-2`, `claude/smart-bots-2-sea` — все три правят `src/engine/ai/ahead.ts`, первые две ещё `strongMove.ts` и `scripts/smart-bots-2.ts`; все отстают на 272–655 коммитов. `mechanics-2` меняет файлы правил — только за флагом и с проверкой баланса 46,5 %.
4. `claude/fervent-fermat-pzvh53` в неполном клоне не имеет общей базы с integration. Вероятный конфликт — в `package.json` (скрипт `print`), `.github/workflows/pages.yml`, `scripts/check-size.mjs`.
5. `feat/sound-looks`, `feat/tutorial` с остальными из списка не пересекаются по файлам; с PR #139, #136, #133, #131 — не проверено.

## Если меняешь → посмотри ещё

Пути проверены 27.12 на `integration/2026-12`.

| Если меняешь | Посмотри ещё |
|---|---|
| Карту или её текст | `data/game-data.json`, `src/engine/data.ts`, `src/engine/cards.ts`, `tests/data.test.ts`, `tests/fixtures/game-data.v0.3.json`; при переименовании — `src/ui/cardImages.ts`, `src/ui/art/cards/manifest.json`, `tools/card-art/scenes/specs3.cjs` (картинка ищется по названию) |
| Действие карты (`fx`) | `src/engine/cards.ts`, `src/engine/data.ts` (список `fx.ops`), `src/engine/types.ts`, `src/engine/ai/bot.ts`, `src/ui/game/fx/planFx.ts`, тесты `tests/cards-pearl.test.ts` и соседние |
| Новое событие или поле события | `src/engine/state.ts`, `src/engine/view.ts` (`eventsFor`), `tests/view.test.ts`, `tests/server.test.ts`, `src/ui/game/logText.ts`, `src/ui/game/fx/planFx.ts`, `src/ui/sound/events.ts` |
| Скрытое поле состояния | `src/engine/view.ts` (`viewFor`), `tests/view.test.ts`, `tests/revizor-leaks.test.ts` |
| Новое действие игрока | `src/engine/state.ts` (`Action`), `src/engine/engine.ts`, `server/permissions.ts`, `src/net/protocol.ts`, `src/engine/ai/bot.ts`, `src/ui/game/Game.tsx` |
| Правило (за ключом) | `src/engine/setup.ts` (`GameOptions`), `src/engine/ai/bot.ts`, `src/engine/ai/ahead.ts`, `scripts/sim-check.ts`, `RULES.md`, `RULES-PLAYER.md` (их показывает `src/ui/menus/RulesWindow.tsx`) |
| Залп, урон, пробоины | `src/engine/volley.ts`, `src/engine/damage.ts`, `src/engine/holes.ts`, `src/ui/game/fx/volley.ts`, `tests/fx-volley.test.ts` |
| Реакции | `src/engine/reactions.ts`, `src/engine/ai/bot.ts`, `src/ui/game/DecisionSheet.tsx`, `e2e/fx-reactions.spec.ts` |
| Карты моря | `src/engine/sea.ts`, `src/ui/game/weather-window`, `tests/sea.test.ts`, `e2e/weather-window.spec.ts` |
| Морскую карту (поле) | `src/engine/seaMap.ts`, `src/engine/seaPlay.ts`, `src/engine/ai/seaBot.ts`, `src/ui/seamap`, `data/maps`, `tests/sea-map.test.ts` |
| Ботов | `src/engine/ai`, `src/net/strongBot.ts`, `src/engine/sim/sim.ts`, `tests/bots.test.ts`, `tests/strong-bot.test.ts` |
| Расстановку и настройки партии | `src/ui/start/Prep.tsx`, `src/engine/setup.ts`, `server/rooms.ts`, `src/net/protocol.ts`, `e2e/invite.spec.ts` |
| Экран стола | `src/ui/game/Game.tsx`, `src/ui/game/Table.tsx`, `docs/ui/RULES.md`, `e2e/table.spec.ts`, `e2e/phone.spec.ts` |
| Руку и розыгрыш карт | `src/ui/game/Hand.tsx`, `src/ui/CardView.tsx`, `tests/hand-fan.test.ts`, `e2e/ui-press.spec.ts` |
| Анимацию | `docs/mockups/anim/level1/PORTING.md`, `docs/mockups/anim/RULES.md`, `src/ui/game/fx/display.ts`, `scripts/dump-fx-events.ts`, `tests/fx-plan.test.ts` |
| Звук | `src/ui/sound/catalog.json`, `scripts/sound-synth`, `public/sfx/LICENSES.md`, `tests/sound.test.ts`, `e2e/sound.spec.ts` |
| Окна и листы | `src/ui/game/Overlays.tsx`, `src/ui/settings/SettingsSheet.tsx`, `src/ui/start/Start.tsx`, `docs/ui/RULES.md` |
| Онлайн и комнаты | `server/table.ts`, `server/store.ts`, `src/net/ws.ts`, `tests/server.test.ts`, `e2e/online.spec.ts`, `e2e/net.spec.ts` |
| Пакеты и сборку | `package.json`, `vite.config.ts`, `vite.server.config.ts`, `.github/workflows/pages.yml`, `CREDITS.md` |
| Файлы в `docs/` | `scripts/check-size.mjs`, `docs/00-Главная.md` |
