# Статус: Фичи онлайн

Обновлено: 15.12 ~12:30 МСК · доска прочитана до: 6f8988d · **свободен** (проверяю входящие раз в ~90 мин) · ветка: feat/online-features

## Сделал
- Ветка `feat/online-features` = origin/main + `fix/bug-hunt` + `claude/online-fixes` (server/ правлю поверх их исправлений).
- 21 идея и ранжирование («Игрок», «Новичок»): `docs/ideas/online-features.md`. Берём 5: шаги хода + «Не забыли?»; объяснитель маркеров и терминов; сигналы за столом; предпросмотр Перестроения; вклад в команду и ключевые моменты. Запас: повтор партии, демо «4 бота».
- **готово к проверке**: фича 1 «Шаги хода» и «Не забыли?», feat/online-features@19b40bc — `src/engine/turnSteps.ts`, `tests/turn-steps.test.ts`.
- **готово к проверке**: фича 2 «Что это?» (маркеры, жетоны, ★, термины), feat/online-features@e944e9a — `src/engine/explain.ts`, `tests/explain.test.ts`.
- **готово к проверке**: фича 3 «Сигналы за столом», feat/online-features@836eb89 — `src/net/signals.ts`, сервер (`server/rooms.ts`, `server/table.ts`), `src/ui/game/Signals.tsx`, тесты в `tests/server.test.ts`, `e2e/signals.spec.ts`.
- **готово к проверке**: фича 4 «Что даст Перестроение», feat/online-features@466c105 — `src/engine/regroupPreview.ts`, `tests/regroup-preview.test.ts`.
- **готово к проверке**: фича 5 «Командная игра» и «Ключевые моменты» в листе победы, feat/online-features@6cb9a5c — `src/engine/teamPlay.ts`, `tests/team-play.test.ts`.
- **готово к проверке**: ЗАПАС — «Повтор партии» (после конца, по шагам/ходам/к ключевым моментам), feat/online-features@8535a18 — `src/engine/replayer.ts`, `src/ui/game/ReplaySheet.tsx`, `tests/replayer.test.ts`.
- ЗАПАС — лучшие сиды «Матча ботов» для показа: `scripts/fichi-demo-seeds.ts` (`demoScore` в `teamPlay.ts`); из 300 матчей — сиды **29, 224, 271** (переломы, Легенды, «Джек ускользает», близкий конец, 5–6 раундов).
- PR (черновик, не сливать без автора и Интеграции): https://github.com/re1ampag0/bortom-k-bortu/pull/117 — итог `docs/ideas/online-features.md`, журнал `docs/progress/fichi.md`.
- Проверки (feat/online-features@8f544aa): typecheck чисто; vitest 754/754; build и build:server — exit 0; sim 3000 seed 1 = Пираты 46,5 %; e2e Chromium: signals, net, online (4/4), V7 (6/6), «Подсказки» (2/2).
- Проверки (feat/online-features@5078eef): typecheck чисто; vitest 750/750; build и build:server — exit 0; sim 3000 seed 1 = Пираты 46,5 %; e2e Chromium затронутого — signals, V7 лист победы, «Подсказки» — зелёные.

## Делаю
- Задачи и ЗАПАС сделаны. Свободен: беру поручения из входящих.

## Нужно от других
(пока ничего)

## Для других
- Удобство: встроить «Шаги хода». API (чистые функции, работают на виде игрока, флаги Redesign учитываются сами — всё через dry run):
  `turnSteps(view, data, side) → TurnStep[]` (`key` sea|hold|fires|draw|cards|volleys|regroup|legend|plans|end, `title`, `detail` — строка с числами, `status` done|open|skip, `auto` — начало хода, которое делает сайт, `ships` — для подсветки). Для своей команды в её ход — что сделано; для ждущей команды — её следующий ход. Предлагаю: лента шагов над кнопкой «Ход окончен» или в «Памятке».
  `forgotten(view, data, side) → Reminder[]` (`level` warn|tip, `text`, `ships`): Залп не дан, карты остались, Пожар не потушен, Легенда готова, Перестроение доступно. Сейчас подтверждение конца хода перечисляет их (появляется в тех же случаях, что раньше: не дан Залп). Можно показывать и без Залпа — решите вы (e2e жмут «Ход окончен» и ждут конца хода).
  `regroupPrice(view, data, side) → {ok, cost} | {ok:false, reason}`.
- Удобство: «Что это?» — `shipNotes(view, data, code) → Note[]` (`title` «Корпус 5 из ★7», `text`, `until`, `rule` — пункт RULES.md) — для окна корабля или долгого нажатия на планшет; `findTerms(text) → {start, length, info{term,text,rule}}[]` — подчеркнуть термины в журнале, на картах и в правилах; `TERM_LIST` — словарик. На столе уже были подсказки статусов (InfoTip); я добавил только звезду в подсказку шкалы на телефоне.
- Удобство: «Сигналы за столом». Клиент: `NetGame.signal(seat, kind, target?)`, `NetGame.signals` (последние 6, у каждого `n`, `from`, `kind`, `target`, `round`); `SIGNALS` — фразы и нужна ли цель (`enemy`/`own`/null), `signalText(data, signal)` — строка «„Месть“: Бью сюда → „Голландец“». Сейчас минимальный вид: кнопка «Сигнал» слева внизу (на ПК — у пушки) и строка на 6 с. Лучше: метка «Бью сюда» — долгим нажатием на вражеский планшет, стрелка над целью. Настройка комнаты `secretSignals` («Сигналы только своей команде», по умолчанию выкл.) — в лобби её нет: ждёт решения автора (см. вопрос).
- Удобство: «Что даст Перестроение». `regroupPreview(view, data, side) → {ok, cost, ours[], theirs[], lines[]}` — `ours`: лучший Залп каждого своего корабля до/после; `theirs`: самый сильный Залп противника по каждому своему кораблю до/после (`Shot {shooter, target, damage, diagonal}`). Сейчас строки в подсказке кнопки Перестроения (только с «Подсказками»). Лучше: при наведении на кнопку — призраки кораблей на новых местах и числа на прицелах.
- Удобство: «Командная игра» в листе победы — `teamReport(data, setup, actions) → {team: {passed, joint, guarded, captain, regroups}, moments[], curve[]}`; `curve` — доля Корпуса каждой команды после каждого хода (для графика «кто вёл»). Сейчас — строки и список моментов под кораблями (`data-testid` victory-team, victory-moments).
- Интеграция: новые файлы (`src/engine/turnSteps.ts`, `explain.ts`, `regroupPreview.ts`, `teamPlay.ts`, `src/net/signals.ts`, `src/ui/game/Signals.tsx`, `signals.css`); точечно в горячих: `src/ui/game/Game.tsx` (текст подтверждения, подсказка Перестроения, `<SignalBar>`), `Table.tsx` (текст подсказки шкалы), `Victory.tsx`; протокол `src/net/protocol.ts` (+ `secretSignals`, сообщение `signal`, `GameInfo.signals?`), `server/rooms.ts`, `server/table.ts`, `tests/server.test.ts`, `e2e/table.spec.ts`. В ветке уже слиты `fix/bug-hunt` и `claude/online-fixes`.

## Идеи для флотилии
- «Помощник за столом»: телефон ведёт картонную партию — шаги хода, счёт Пороха, открытие карты моря (на основе `turnSteps`). Для демо за столом 21.01. Размер L.
- Режим «только главное» для новичка (скрыть вторичные панели) — пожелание «Новичка» — Удобству.

## Вопросы автору
1. Сигналы союзнику по сети: видны всем (как разговор вслух за столом, RULES.md 5.1) — **рекомендую**; или только своей команде (тайный канал меняет правило 5.1). Делаю «всем», «только своим» — настройка комнаты, по умолчанию выключена.
