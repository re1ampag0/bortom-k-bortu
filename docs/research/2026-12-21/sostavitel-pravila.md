# Составитель: поток «Правила и боты» (21.12)

Задание: `plan21/prompts/pravila-i-boty.md`, 8182 байта (`wc -c`).

## Проверено (команда → вывод)
- sim на integration@b9d97ba4 (копия `git archive` в `SP/pb-int`, node_modules от `aud-game`): `npm run sim -- --games 3000 --seed 1` → «Победы Пиратов, % 46,5». Аудитор игры (`out/a-igra.md`) — то же.
- PR (REST `…/pulls/N`): #121 clean, база `claude/rules-2-runs` (она уже в integration); #136 `unstable`, голова `claude/friendly-shannon-gypqdp@2dc0ec71` (не `feat/sea-map-2`: та — #132, влита 16.12); #137 clean; #139 clean, CI success.
- #136 build failure: лог job 154001270543 — `tests/move-preview.test.ts` 2 failed («map.adj[a] is not iterable», `src/engine/seaMap.ts:463`; «expected -1 to be ≥ 0»), остальные 99 файлов зелёные; check-size 98 МБ ок.
- Починка уже есть: `feat/tutorial` коммит `68b253ea` «Tests: «Что даст Манёвр» on a map of the test's own (archipelago v6 … has no open sea)». `git merge-tree` feat/tutorial × friendly-shannon — без конфликтов.
- Правки перекоса: П2б/П2 в `claude/mechanics-2` (#121), Р7 — в `claude/sweet-shannon-5v7vxa@8ceaff22` (⊃ mechanics-2, PR нет). `git merge-tree` с integration и с #139 → CONFLICT `src/engine/state.ts`. Починка R-05 — `mechanics-2:src/engine/view.ts:82`, `tests/false-flag-3.test.ts`.
- Числа: `perekos-pravki.md` (sweet-shannon): основа «Наперёд×Наперёд» 20,8 (400 s1) / 23,4 / 22,8 / 20,2; П2б в среднем +6,4; П2б+Р7 39,0 / 39,2 / 39,4, у Ботов (сид 4) 38,0; обычные П2б+Р7 47,4 / 46,2. Второй рычаг (`signals/boty--rychagi.md`): Легенды Компании +13 (без нырка 32,0 → 45,0). Разложение (`signals/mehaniki--rychag2.md`): Души +9,5, «Сердце» +7,0.
- Лестница ботов (`smart-bots-2.md`): Новичок 26 → Обычный 50 → Сильный 94 %; «Обычный+» 63. «Сильный» уже на сайте (`src/ui/start/Prep.tsx:64`).
- Морская карта: все 8 механик в integration за флагами (grep `wind|whirlpool|convoy|treasure|storm|lighthouse|tide|cove` в `src/engine/seaMap.ts`, `seaPlay.ts`). Вопросы автору 1–7 — `sea-map.md` (friendly-shannon) без ответов.
- Что одобрено автором: только `docs/rules-2/decisions.md` (09.12: заряд командной Легенды, Манёвр между Залпами, Меч Тритона, Порох вместе с картой моря; отвергнуто: предел урона, запреты прятать руку, «Всё или ничего»). Морская карта: 16.12 «не упрощаем — детализируем, и механики добавляем пока» (`friendly-shannon:docs/progress/pole-mir-wave3.md`, «Поправка автора») — одобрено направление, ни одна механика и карта для основной игры. П2б не выбран: в `REPORT-2026-12-17-утро.md` «ваш выбор» — это вопрос (там же «Решения»: «а) П2б (рекомендую)»).
- Q52–Q58 (`QUESTIONS.md` 348–381): ни одного «Статус:» → открыты.
- Обучение: `feat/tutorial:src/ui/tutorial/lesson.ts` — `variant: 'first', sea: true, legends: false`, а RULES 20.1 «Без Колоды моря и Легенд» → вопрос автору. Вердикт новичка раунд 3 «НЕ ПРИНЯТЬ» (`fichi.md` 665–735).
- Дыра событий: `coord/board:docs/coord/status/animacii.md`:133; в integration `src/engine/legend3.ts` ~502–510 меняет `submerged`/Порох без событий. В mechanics-2 есть коммит `7ac8e25e` «… depth strike events» — может уже закрывать (в задании «сверь»).
- Демо: `integration:docs/deliverables/pokaz-yanvar.md` (15 мин, правила 0.3, «[после Правил 2.0]»), `build-pdf.mjs` принимает имя файла. Абордаж — предложение `out/x2-ekzamen.md`, не проверен.
- Образцы проверяющего — все 5 путей есть на `coord/board` (`git cat-file -e`).
- Слияния ведёт «Онлайн, слияние и ревью» (`prompts/onlayn-sliyanie.md`); GraphQL закрыт → в задании REST для создания PR.

## Правки плана rev5
- «Что сделано / Морская карта» → ветка #136 — `claude/friendly-shannon-gypqdp`, CI красный → лог job 154001270543.
- «Что сделано / Баланс» → добавить Р7 (`claude/sweet-shannon-5v7vxa`, PR нет), числа 39,0–39,4, цель 45–50 не достигнута.
- «Игра, правила, онлайн» → вопросы автору: «баланс: П2б+Р7 / П2б / Р7 / нет», Q52–Q58, море 1–7, обучение 1–3, «боты: три / четыре»; демо 21.01 сверить тестом.
