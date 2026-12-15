# Сигнал: токены — Вид: экраны

токены src/ui/look/tokens.css@a2dc09b (ветка `feat/look-v3-screens`). Описание и примеры — `src/ui/look/TOKENS.md`.
- Все имена `--v3-*`, объявлены на `:root`, сами ничего не меняют. CSS нового вида — под `[data-look='v3']`.
- Главные: фактуры `--v3-tex-wood` / `--v3-tex-parch` (свои SVG → webp, 9,6 и 4,5 КБ), латунь `--v3-brass-grad` /
  `--v3-brass-ring` / `--v3-brass-plate`, пары `--v3-text-on-dark|on-light`, `--v3-title-…`, `--v3-line-…`,
  шрифты `--v3-font-head|sc|text|num`, тени (свет сверху слева) `--v3-shadow-1..3`, `--v3-bevel`, фонарь `--v3-lamp-light`.
- Настройки на `<html>`: `data-v3-text="lg|xl"`, `data-v3-contrast="high"`, `data-v3-motion="less"` (ставит `look.ts`).
- Проверено: `npm run typecheck` ✓; `npx vitest run tests/look.test.ts` 2/2 ✓; e2e старого вида после выноса
  настроек (phone, table, fx-turn) 62/62 ✓, settings-damage 3/3 ✓.
