# Составитель задания «Анимации» — доказательства и правки плана

Задание: `SP/plan21/prompts/animacii.md`, 7989 байт (`wc -c`).

## Проверено в SP/rev-repo (21.12)
- `feat/fx-ships` (17f67d1b) и `feat/fx-print-face` (93771ae4) не в integration: `git merge-base --is-ancestor` → нет. fx-ships входит в fx-print-face → да. `git merge-tree --write-tree origin/integration/2026-12 origin/feat/fx-print-face` — без конфликтов; с `feat/card-play` (#138) — тоже без конфликтов. Прогонов CI и PR нет (отчёт e3).
- `git diff --stat integration...fx-ships`: 9 файлов `src/ui/game/fx/` (boatFx.ts 256, boatPoints.ts 128, volley.ts, misc.ts …), +749/−86.
- PORTING.md на integration и fx-ships одинаков; он требует «переноси код эталона», а бой на кораблях в эталоне `level1/` не описан → правило «эталон боя — сайт» поставлено в шаг 1 (а не в конец, как в плане).
- Английские слова: `misc.ts:963` `PLAY.fallback` → `tag(..., c.type || c.kind ...)`. Число «16 событий» не проверено.
- Погружение: `look/d3-sea:docs/progress/animacii-d3.md:209` — «dive | v3 | корабль не опускается, а становится прозрачным (2,2–3,5 с); в 3,5 с скачок раскладки». Код — `boatDive`, `boatFx.ts:200`.
- Звук: `src/ui/sound/clips.ts:5–7,28–31` — `SEA`, `TEAM` вручную, «as those numbers are not exported».
- Замер: `animacii-d3.md:25–26, 256–257` — скрипт `report/animacii/d3/fps.mjs` не в git, прежний пропал. `?fps=1` — `src/ui/game/perf/state.ts:26`. `e2e/perf-guard.spec.ts` есть.
- kit: `claude/fervent-fermat-pzvh53:tools/card-art/scenes/kit/env.cjs` — `foam` 333, `splash` 403, `smoke` 516, `fire` 547, `muzzleFlash` 605, ещё `fog`. Отдельной функции обломков НЕТ (только `fire({fuel:true})` — горящие доски; щепы `beakJag` у гальюна «Голландца» в ship.cjs). Матросов в kit НЕТ — `tools/card-art/scenes/print/lib/people.cjs` (`figure`). kit — SVG с feTurbulence → в игре только заранее отрисованные webp (RULES п. 2, 4, 16). Тот же kit — в `look/d2-chart` (diff пуст) и `look/d3-sea`; образец рендера — `look/d3-sea:tools/look-d3/render.mjs`.
- Печатное лицо карт моря: `feat/fx-print-face:src/ui/print-card/face.ts` (`SeaCardInstance`, «КОЛОДА МОРЯ»).
- Образцы проверяющего — все существуют в `coord/board:docs/coord/shots/` (`git cat-file -e`).

## Правки плана (раздел «Анимации»)
- «Влить fx-ships и fx-print-face» → «влить одну `feat/fx-print-face`; PR и CI нет ни у одной» → merge-base / merge-tree выше.
- «Обновить эталон или правило» → перенести в первый шаг → PORTING.md противоречит уже сделанному бою.
- «Эффекты из печатной библиотеки» → пометить «после решения автора "эффекты: kit"» и «обломков и матросов в kit нет» → grep выше.
- «Скрипт замера» → назвать 8 сцен: plain, hot, card, sink, dive, repair, armada, stand-burn (ids из `scenes.js`, `scenes-wave2.js`).
- «Табличка Залпа» → отдельная задача после ответа «Залп: табличка / строка» (вопрос в `status/animacii.md`, e1 №6).
- «16 событий» → число не проверено; список даёт `validate.cjs` на дампе `--rules full`.
