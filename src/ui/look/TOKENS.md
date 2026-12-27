# Токены нового вида «Каюта капитана» (`src/ui/look/tokens.css`)

Владелец — окно «Вид: экраны». Просьба добавить или поменять токен — в свой статус на доске, «Для других → Вид: экраны».

## Как включается новый вид

- `isLookV3()` / `useLookV3()` из `src/ui/look/look.ts`: адрес `?look=v3` или ⚙ «Новый вид (проба)» (`Settings.lookV3`).
  `?look=classic` — принудительно нынешний вид (для e2e старого вида).
- На `<html>` стоит `data-look="v3"` или `data-look="classic"`. **CSS нового вида пишите только под
  `[data-look='v3'] …`**, старый CSS не трогайте. Токены объявлены на `:root` с приставкой `--v3-` и сами по себе ничего
  не меняют.
- `tokens.css` подключает `look.ts` (его грузят настройки, меню и стол) — отдельно импортировать не нужно.

## Свет и материалы

- Один источник света — **сверху слева**: тени уходят вправо-вниз (`--v3-shadow-*`), блик латуни — слева сверху
  (`--v3-brass-grad`, `--v3-brass-ring`), фонарь — `--v3-lamp-light`.
- Тени и размытие — только у неподвижного (`docs/ui/RULES.md` п. 17). У движущегося — нарисованная тень.
- Фактуры — свои SVG (`src/ui/look/tex/src/*.svg`), отрисованы в webp: `--v3-tex-wood` (тёмный дуб каюты: доски,
  волокно с годичными кольцами, швы со светом сверху, латунные нагели; 512×512, 9,6 КБ),
  `--v3-tex-parch` (пергамент: пятна, волокна, «лисьи» точки; 512×512, 4,5 КБ). Плитка бесшовная.
  Пример: `background: var(--v3-lamp-light), var(--v3-tex-wood) 0 0 / var(--v3-tex-wood-size), var(--v3-wood-700);`

## Цвета

| Группа | Токены |
|---|---|
| Дуб | `--v3-wood-900 … --v3-wood-500`, `--v3-wood-grain` |
| Латунь | `--v3-brass-hi`, `-light`, `--v3-brass`, `-mid`, `-lo`, `-deep`; градиенты `--v3-brass-grad`, `--v3-brass-ring`, `--v3-brass-plate` |
| Пергамент | `--v3-parch-hi`, `--v3-parch`, `-mid`, `-edge`, `-burn`; край `--v3-burn-edge` |
| Ночь и море | `--v3-night-900 … -600`, `--v3-sea` |
| Свет | `--v3-lamp`, `--v3-lamp-glow`, `--v3-lamp-light` |
| Состояния | `--v3-bordo`, `-hi`, `-deep`, `--v3-bordo-grad`, `--v3-ok`, `--v3-danger` |
| Типы карт | `--v3-charge`, `--v3-order`, `--v3-repair`, `--v3-reaction`, `--v3-sea-card`, `--v3-legend` |
| Корабли | `--v3-ship-pearl`, `--v3-ship-revenge`, `--v3-ship-endeavour`, `--v3-ship-dutch` |

### Пары «на тёмном / на светлом»

Одна роль — два значения: на дубе и ночи (`-on-dark`) и на пергаменте (`-on-light`).

| Роль | на тёмном | на светлом |
|---|---|---|
| текст | `--v3-text-on-dark` #f3e6c8 | `--v3-text-on-light` #2a1c0c |
| второй текст | `--v3-text-soft-on-dark` | `--v3-text-soft-on-light` |
| заголовок | `--v3-title-on-dark` (золото) | `--v3-title-on-light` (бордо) |
| ссылка | `--v3-link-on-dark` | `--v3-link-on-light` |
| линия | `--v3-line-on-dark` | `--v3-line-on-light` |
| фокус | `--v3-focus-on-dark` | `--v3-focus-on-light` |
| подложка текста над рисунком | `--v3-veil-on-dark` | `--v3-veil-on-light` |

## Шрифты и размеры

- `--v3-font-head` (Alegreya), `--v3-font-sc` (Alegreya SC: кнопки, ярлыки), `--v3-font-text` (Alegreya Sans),
  `--v3-font-num` (Old Standard TT: числа). Других нет (`docs/art/RULES.md` 3.3).
- `--v3-fs-xs` 12 · `-sm` 14 · `-md` 16 · `-lg` 20 · `-xl` 26 · `-xxl` 40 px, умножены на `--v3-text-scale`;
  `--v3-fs-title` — заголовок экрана.
- Линии `--v3-stroke-hair` 1 · `--v3-stroke` 2 · `--v3-stroke-heavy` 3 px; углы `--v3-r-sm` 4 · `-md` 8 · `-lg` 14;
  наименьший зазор `--v3-gap` 6 px.

## Настройки, которые меняют токены

Атрибуты на `<html>` ставит `look.ts` из настроек (экран настроек — «Вид: экраны»):

| Настройка | Атрибут | Что меняет |
|---|---|---|
| «Размер текста» | `data-v3-text="lg" / "xl"` | `--v3-text-scale` 1,15 / 1,3 |
| «Контраст» | `data-v3-contrast="high"` | второй текст ярче, линии твёрже, подложки плотнее |
| «Меньше движения» | `data-v3-motion="less"` (и `prefers-reduced-motion`) | `--v3-dur*` = 0 |

Длительности: `--v3-dur-fast` 150, `--v3-dur` 220, `--v3-dur-slow` 300 мс, `--v3-ease`. Анимации окон — только
`transform` и `opacity`.
