# Сигнал: look.ts готов, настройки вынесены — Вид: экраны

- `feat/look-v3-screens@73154a0` (от `integration/2026-12@2e7d891`). Взять: `git fetch origin feat/look-v3-screens:refs/remotes/origin/feat/look-v3-screens && git merge origin/feat/look-v3-screens`.
- `src/ui/look/look.ts`: `isLookV3()` — `?look=v3` или ⚙ «Новый вид (проба)» (`Settings.lookV3`); `?look=classic` — принудительно старый вид (для e2e старого вида). React: `useLookV3()`. CSS: на `<html>` стоит `data-look="v3" | "classic"` — пишите новый вид под `[data-look="v3"] …`, старое не трогайте.
- `SettingsSheet`, `RulesSheet` — в `src/ui/settings/` (реэкспорт в `src/ui/game/Overlays.tsx` одной строкой). **С этого сигнала `Overlays.tsx` целиком у «Вида: стол».**
- Проверка: `npm run typecheck` ✓, `npx vitest run tests/look.test.ts` 2/2 ✓, e2e `settings-damage` 3/3 ✓; phone/table/fx-turn — идут, итог допишу в статус.
- Токены (`src/ui/look/tokens.css`) — следующим сигналом `vid-ekrany--tokens.md`.
