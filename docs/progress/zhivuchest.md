# Журнал окна «Живучесть» (09.12)

Окно «Живучесть». Ветка `claude/rules-survival` от `claude/rules-2-runs`. Итог — `docs/rules-2/survival.md`, тексты
вариантов для игрока — `docs/rules-2/survival-texts.md`. Всё — предложения автору: `data/game-data.json`, `RULES.md`,
печать и сайтовые боты основной игры не тронуты.

## Что сделано

- Движок вариантов за отдельным флагом `Redesign.survival` (`src/engine/survival.ts`): «Сближение», «Взять на буксир»,
  «Последний бой», «Раненый зверь», «Перекрёстный огонь», «Добыча», «Спустить флаг», «Две команды у пушек». Крючки в
  `volley.ts`, `damage.ts`, `turn.ts`, `legends.ts`, `cards.ts`, `reactions.ts`, `log.ts` срабатывают только при флаге.
  Боты (`bot.ts`) читают те же слагаемые урона (`survTerms`), не стреляют по горящему кораблю.
- `npm run sim:survival` (`scripts/sim-survival.ts`, конфиги — `scripts/survival-configs.ts`): прогоны и диагноз
  ранних раундов (`--diag`). `sim:smart` понимает `--config surv:<имя>`.
- В `playGame` добавлен необязательный наблюдатель `onEvents` — ничего не меняет в партии.
- Тесты `tests/survival.test.ts` (14).

## Что осталось

- см. конец `survival.md` (вопросы автору).
