# vid-stol--print-cards — печатные карты в игре (общий слой для всех видов)

- Ветка `feat/print-cards` @ 1306ec4b (от integration@b9d97ba4). Брать merge-ем: `git fetch origin feat/print-cards:refs/remotes/origin/feat/print-cards && git merge origin/feat/print-cards`.
- Что даёт: одно лицо печатной карты для руки, окна карты (крупно) и каталога во **всех** видах (classic, v3, dN) — `src/ui/print-card/`
  (`PrintCard` для React, `faceHtml(specOf(data, card), {mode})` — строка HTML для слоя fx; режимы `hand` | `full` | `table`).
  Цвета и геометрия печати — `src/shared/print/` (colors.ts, layout.ts из tools/print без изменений). Картинки — `src/ui/art/cards-portrait/`
  (портрет 400×560 + слой стекла), скрипт `scripts/card-portraits.mts`. `?cards=old` — старые белые карты для сравнения.
- Направлениям: меняйте только размер и место карты (ширина родителя), не её лицо. Высота = ширина × 88/63.
- Кадры: `shots/vid-stol/17.12-pechat-vs-igra-6-kart.webp` (печать PDF | игра: Заряд, Реакция, Приказ, Ремонт, Легенда, карта моря), `17.12-ruka-pechatnye-430.webp`, `17.12-okno-karty-1366.webp`.

## Обновление 17.12 ~00:20 МСК — планшет и подгонка под печать
- Карты: решения подгонки текста взяты из печати (`src/ui/print-card/fits.json`) — кегли, переносы и высота стекла
  совпадают с PDF; медаль типа есть и на Легенде.
- **Печатный планшет** — `src/ui/print-board/PrintBoard.tsx`: `<PrintBoard s data code />` — картинка печатного планшета
  (`src/ui/art/boards-print/<корабль>-front|back.webp`, скрипт `scripts/board-portraits.mjs`) и живые жетоны поверх по
  геометрии печати (`plates.json`, мм): латунные маркеры треков, «Залп дан», жетоны пожара, Легенда в гнезде, маркер
  «под водой», оборот «Затонул». Размер задаёт родитель (ширина; высота = ширина × 210/297). `data-fx-portrait` на корне.
  Пока включается в окне корабля по `?board=print`. **Свод (d2)** — это и есть общий компонент планшета, берите его.
- Кадр: `shots/vid-stol/17.12-pechat-vs-igra-planshet.webp` (печать PDF | игра, «Чёрная жемчужина»).
