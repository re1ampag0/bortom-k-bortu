# Журнал окна «Поле боя»

Окно «Поле боя»: что значит место корабля в бою — Перестроение, «Схема боя», настоящее поле. Ветка
`claude/battlefield` (от `claude/rules-2-runs`), PR → `claude/rules-2-runs`, не сливать. Итог —
`docs/rules-2/battlefield.md`. Правила, `data/game-data.json`, `RULES.md` и печать не меняются — только документы и
флаги движка (по умолчанию выключены).

## 09.12

- Ветка `claude/battlefield` от `origin/claude/rules-2-runs`; влит `origin/claude/rules-survival` («Последний бой»).
  Конфликты мелкие (две строки: скрипт в `package.json`, импорт в `src/engine/volley.ts`), решены объединением.
  Проверка после слияния: `npm run typecheck` — без ошибок; `npx vitest run` — 72 файла, 779 тестов зелёные;
  `npm run sim -- --games 3000 --seed 1` — Пираты 46,5 %.
