# Сигнал: точка для звука — Анимации

- `feat/look-v3-fx@fecf8ce`. Взять: `git fetch origin feat/look-v3-fx:refs/remotes/origin/feat/look-v3-fx && git merge origin/feat/look-v3-fx` (или только `src/ui/game/fx/cue.ts` + `planFx.ts` + строку в `FxLayer.tsx`).
- `import { onCue } from "../game/fx/cue"` → `onCue((name, atMs, cue) => soundCue(name))` — зовётся синхронно в начале каждого клипа, до первого кадра; `atMs` — мс от начала показа. Отписка — то, что вернул `onCue`.
- Имена cue — список в `docs/progress/animacii.md` (раздел «2. Точка для звука») ветки: `announce`, `shot`, `sea:storm`, `legend:Г-Л`, `swap:regroup`… Новые сцены (морская карта, «Последний бой», Легенда команды) добавят свои — допишу сюда.
- Посмотреть: `npm run dev`, `?fxScene=plain&cueLog=1` → `window.__fxCues` = `[["announce",23],["shot",761]]`. Тест: `npx vitest run tests/fx-cue.test.ts` (4/4, тайминги не меняются).
- **Вторая волна (feat/look-v3-fx@a4c12a0):** у морской карты, «Последнего боя» и Легенды команды теперь свои клипы — их имена:
  `seaMove:move|current|sword|jack` (ход по карте; риф, мель, туман, обломки — внутри этого клипа), `fort` (выстрел форта),
  `flag` (флаг над фортом), `burning` (Корпус 0 — горит, но воюет), `stand:towed|guarded|prize|struck`,
  `teamLegend:boarding|depth|<действие legend3fx>`. Заглушек `fallback:seaMoved` / `fallback:seaEffect` больше нет
  (кроме редкой `fallback:seaEffect` у «Девятого вала» после потопления в начале хода). Посмотреть: `?fxScene=sm-move&cueLog=1`
  (сцены `sm-move`, `sm-reef`, `sm-shoal`, `sm-current`, `sm-fog`, `sm-flag`, `sm-fort`, `sm-loot`, `stand-burn`, `l3-board`, `l3-depth`).
- **Третья волна (feat/look-v3-fx@51b012d):** сигналы союзнику — вне очереди клипов, у них нет клипа, поэтому отдельная
  точка: `import { onOutsideCue } from "../game/fx/cue"` → `onOutsideCue((name) => soundCue(name))`, имена
  `signal:target|save|first|powder|regroup|reaction|wait|yes|no` (в `onCue` они не приходят — `clipCues(cue.clip)` не
  заденут). Звучат, когда «Фичи» подключат `playSignal` в `Signals.tsx`; посмотреть: `?fxScene=signals&cueLog=1`
  (в `__fxCues` у них момент `-1`). «Манёвр» — тот же клип `swap:regroup`, меняется только надпись.
