основа: integration/2026-12@e27c6a13 с #122

- 15.12 вечер: влиты `feat/look-v3-screens@a2dc09bd` (настройки и правила в `src/ui/settings/`, `isLookV3()`, токены — по сигналам vid-ekrany--look/--tokens) и `art/library@51363e74` (svod--gotovo). Проверки на e27c6a13: typecheck ✓ · тесты 86/898 ✓ · sim 46,5 % ✓ · build ✓ · build:server ✓ · check-size 97 МБ ✓ · e2e старого вида (settings-damage, phone, table, fx-turn, clarity, turn-steps, ship-notes, sea-map-setup, u3-layout, ship-window, ui4-panels) — 94 passed.
- Что внутри (кроме прежнего): PR #122 «морская карта в настоящей партии» + правка импорта json (без неё e2e собирал 0 тестов) + `Object.hasOwn` в `seaMaps.ts` (находка Ревизора 2); передача Удобства целиком («Шаги хода», «Не забыли?», «Что это?», «Морская карта (проба правил)» в «Ещё», `?fps=1`); feat/online-features-2@48466ec; claude/mechanics-2@434ee11 (PR #121).
- Проверки на babebc93: typecheck ✓ · тесты 85/896 ✓ · sim 46,5 % ✓ · FULL 51,7 ✓ · набор 53,6 ✓ · build ✓ · build:server ✓ · fuzz FULL 500 — 0 сбоев. Полный e2e Chromium 210/210 — на c2df73dd (тот же интерфейс).
- Как взять: `git fetch origin integration/2026-12 && git switch -c <ваша-ветка> origin/integration/2026-12`.
- Кому: всем окнам второй волны. Новый sha после каждого вливания — в этой же строке.
