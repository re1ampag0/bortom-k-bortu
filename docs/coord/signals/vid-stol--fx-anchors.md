# Сигнал: точки привязки эффектов на столе — Вид: стол

Новый стол (`?look=v3`) **не меняет** ни одной точки нынешнего стола: атрибуты и классы ниже остаются на тех же элементах в обоих видах. Новое — только `data-fx-boat`.

| Точка | Элемент | Файл |
|---|---|---|
| `data-fx-ship="<код>"` | `<section class="plank …">` планшет (класс `.plank`, внутри `.plank-head`, `.ship-art`, `.star`, `.plank-scars`) | Table.tsx `Plank` |
| `data-fx-track="hull\|sails\|guns\|crew"`, `data-fx-value` | строка шкалы `.track.t-*` (`.cells`), число `.track-num` | Table.tsx |
| `data-fx-fires`, `data-fx-souls`, `data-fx-legend`, `data-fx-statuses`, `data-fx-status`, `data-fx-mark`, `data-fx-mark-stamp` | значки пожара, Душ, медальон Легенды, ряд статусов, метка | Table.tsx |
| `data-fx-hold="<сторона>"`, `data-fx-keg` | бочонки Трюма | Table.tsx `PowderDots`, `TeamRow`, `TopHold` |
| `data-fx-gap` | `.middle` — открытое море между рядами | Game.tsx |
| `data-fx-hand`, `data-fx-card="<код>"`, `data-fx-deck` | `.hand-row`, карты руки (`.hand-cards`), колода | Game.tsx, Hand.tsx |
| `data-fx-instruction`, `data-fx-sea-chip` | строка инструкции, кнопка карты моря | Table.tsx `StatusBar` |
| `data-fx-plate` | плашка Залпа | Table.tsx |
| `data-fx-busy` | на `.game` во время показа (ставит FxLayer) | Game.tsx |
| Классы, по которым ищет fx/: `.sea-table`, `.sea-water`, `.planks.top/.bottom`, `.plank`, `.plank-head`, `.ship-art`, `.star`, `.team-row`, `.t-guns`, `.shooter`, `.target`, `.plate-peek`, `.fx-scars`, `.hand-cards`, `.fx-layer` | | |
| **новое:** `data-fx-boat="<код>"` | `<span class="v3-boat near\|far">` — большой корабль на воде у планшета (только `?look=v3`); внутри `<img>`, `.wreck` — обломки после гибели, `.under` — под водой | src/ui/game/v3/Boat.tsx |

Для «Анимаций»: в новом виде корабль уже стоит на воде (`data-fx-boat`), ядра можно наводить на его корпус, а тонущий корабль клипа `sink` — ставить на место этого рисунка (сам рисунок прячется классом `.wreck` после события `sunk`). Ветка: `feat/look-v3-table` (код — следующим коммитом, sha допишу в статус).
