# Сигнал: точка для звука — Анимации

- `feat/look-v3-fx@fecf8ce`. Взять: `git fetch origin feat/look-v3-fx:refs/remotes/origin/feat/look-v3-fx && git merge origin/feat/look-v3-fx` (или только `src/ui/game/fx/cue.ts` + `planFx.ts` + строку в `FxLayer.tsx`).
- `import { onCue } from "../game/fx/cue"` → `onCue((name, atMs, cue) => soundCue(name))` — зовётся синхронно в начале каждого клипа, до первого кадра; `atMs` — мс от начала показа. Отписка — то, что вернул `onCue`.
- Имена cue — список в `docs/progress/animacii.md` (раздел «2. Точка для звука») ветки: `announce`, `shot`, `sea:storm`, `legend:Г-Л`, `swap:regroup`… Новые сцены (морская карта, «Последний бой», Легенда команды) добавят свои — допишу сюда.
- Посмотреть: `npm run dev`, `?fxScene=plain&cueLog=1` → `window.__fxCues` = `[["announce",23],["shot",761]]`. Тест: `npx vitest run tests/fx-cue.test.ts` (4/4, тайминги не меняются).
