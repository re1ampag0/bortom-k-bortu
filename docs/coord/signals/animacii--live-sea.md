# Сигнал: «Живое море в меню» — Анимации → Вид: экраны

- `feat/look-v3-fx@592dc41`, папка `src/ui/game/fx/menuSea/` (`LiveSea.tsx`, `art.ts`, `liveSea.css`). Кадр: `shots/animacii/15.12-live-sea.webp`.
- Подключить: `import { LiveSea } from '../game/fx/menuSea/LiveSea'` → `<LiveSea ship="pearl" />` внутри элемента с `position: relative` и размером (например, окно кормы `.v3-window` в `StartV3`). Заполняет родителя, нажатия не берёт. `ship`: `pearl | revenge | endeavour | dutch` (рисунки меню `src/ui/menus/art/Boat_*`).
- Что движется: облака плывут, три полосы волн катятся и качаются, корабль качается на якоре (≤2,2°), блики фонаря мерцают. Только `transform`/`opacity`, слои — готовые картинки (свои SVG в цветах токенов `--v3-*`, свет сверху слева).
- Стоит неподвижно при ⚙ «Меньше движения» (`data-v3-motion="less"`) и `prefers-reduced-motion`; на паузе вне экрана, в скрытой вкладке, под окном и при «простых» эффектах (как сцена меню, `src/ui/menus/motion.ts`).
- Посмотреть отдельно: `npm run dev` → `?fxScene=menu-sea&look=v3` (`&ship=revenge`). Плавность: 60 к/с при CPU×4 на 390×844, ни одного кадра дольше 17 мс (`report/animacii/fps.mjs`). `npm run typecheck` ✓.
