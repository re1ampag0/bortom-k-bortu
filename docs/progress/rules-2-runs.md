# Журнал окна А «Правила 2.0 — прогоны» (08–09.12)

Ветка `claude/rules-2-runs` (от `claude/relaxed-babbage-1u0rw2`). Итог — `docs/rules-2/runs-2026-12.md`.

## 08.12

- Прочитаны team-variants.md, bot-stats, README, sim-rules2.ts, бот. `npm ci`, контроль `npm run sim` = 46,5 %.
- В `scripts/sim-rules2.ts` добавлены замеры: средний раунд первого потопления, доля ходов с одним кораблём.
- A: `Redesign.regroupBeforeVolley`; бот с приёмом (`off: trick:regroup`). Прогоны 1–2.
- B1/B2/B4: `firstSink`, `hullCap`, `finalRound`, `doubleCrew` (капитан играет 2 карты и 2 Реакции). Боты: потопить ценнее (30 / 14 вместо 6), спасти Реакцией ценнее (20 / 10 вместо 4), учитывают предел урона. Прогоны 3–8. Контроль 46,5 %.
