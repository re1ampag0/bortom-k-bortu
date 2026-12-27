# e3 — Как самому посмотреть, что сделано (21.12)

Ссылки на доску ведут на ветку `coord/board` (последний коммит 87881b24, 17.12 19:00 UTC). База:
https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/

## Что выяснилось

1. **Превью для PR нет.** В `.github/workflows/pages.yml` (integration/2026-12) сайт выкладывается только из `main`
   (`deploy: ... github.ref == 'refs/heads/main'`). На PR CI выкладывает лишь артефакт `e2e-screenshots`: zip-архив кадров e2e.
   Для ветки, у которой нет PR, нет и его.
2. **Сайт** https://re1ampag0.github.io/bortom-k-bortu/ отвечает 200. Последняя выкладка была 30.10 19:15 UTC с `main@4e867fbf`
   (`gh api .../deployments`). Ничего декабрьского на нём нет. Например, страница звуков
   https://re1ampag0.github.io/bortom-k-bortu/sfx/listen.html отдаёт 404, а в integration она уже есть (`public/sfx/listen.html`).
3. **Артефакты кадров e2e есть**, их можно скачать в браузере, если войти в GitHub (без входа GitHub zip не отдаёт):
   - `feat/card-play` (PR #138): прогон https://github.com/re1ampag0/bortom-k-bortu/actions/runs/49974856622, артефакт `e2e-screenshots`
     (162 МБ, хранится до 17.03.2027). Внутри — папка `card-play/`: `tap-picked-*.png`, `drag-*.png`, `<режим>-<ширина>-end.png`
     (`e2e/card-play.spec.ts`, строки 40, 61, 152).
   - `integration/2026-12` (PR #120): прогон https://github.com/re1ampag0/bortom-k-bortu/actions/runs/49849295399, `e2e-screenshots` 157 МБ.
   - `feat/fx-ships` и `feat/fx-print-face`: **прогонов CI нет ни одного** (`gh api .../actions/runs?branch=feat/fx-ships` — пусто),
     PR тоже нет. Бой на кораблях можно посмотреть только по роликам на доске или запустив у себя.
   - Как скачать: открыть ссылку на прогон → прокрутить вниз до «Artifacts» → нажать `e2e-screenshots` → zip скачается →
     в Проводнике открыть его двойным щелчком.
4. **Ролики `.webm` на GitHub не проигрываются.** Страница файла показывает только «View raw», а сырой файл приходит как
   скачивание (`content-disposition: attachment`). Порядок такой: открыть ссылку → кнопка «Download raw file» (стрелка вниз
   справа) → перетащить скачанный файл в окно Chrome или Edge. Картинки `.webp` и `.gif` GitHub показывает прямо на странице.
5. **Сцены боя `?fxScene=…` работают только при запуске у себя** (`npm run dev`). В сборке для сайта их нет:
   `src/ui/App.tsx`, строки 43–47 в `feat/fx-print-face`: «Only in the dev and e2e builds».
6. Есть готовая «витрина» всего показанного 17.12 — отчёт Штурмана, в нём все кадры и ролики собраны таблицами:
   https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/REPORT-2026-12-17-день.md

## Таблица

| Что посмотреть | Самый простой способ | Ссылка / команда | Что должно быть видно |
|---|---|---|---|
| Сайт сейчас | открыть в браузере | https://re1ampag0.github.io/bortom-k-bortu/ | старый вид от 30.10: без печатных карт, без боя на кораблях, без v3/d1–d3 |
| Концепты стола K1–K6 | кадр на доске | [koncept/17.12-koncepty.webp](https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/koncept/17.12-koncepty.webp); ПК: [k3-pc](https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/koncept/17.12-k3-pc.webp), [k1-pc](https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/koncept/17.12-k1-pc.webp); описание — [концепты README](https://github.com/re1ampag0/bortom-k-bortu/blob/concept/table/docs/ui/koncept/README.md) | 6 статичных столов на одном ходу; в игре их нет — это только картинки |
| Бой на кораблях (v3 / D3) | ролики на доске (скачать и открыть в Chrome/Edge) | [v3 Залп](https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/animacii/17.12-boy-v3-zalp.webm), [v3 гибель](https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/animacii/17.12-boy-v3-gibel.webm); склейка кадров «сайт / v3 / D3» без скачивания: [boy-zalp-skleyka](https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/animacii/17.12-boy-zalp-skleyka.webp) | вспышки из портов, ядро от корабля к кораблю, «−N Корпус» над целью, крен и пена при гибели |
| Бой на кораблях вживую | у себя, ветка `feat/fx-print-face` (в ней и `feat/fx-ships`) | команды ниже; адреса: `http://localhost:5173/bortom-k-bortu/?look=v3&fxScene=plain`, затем `…&fxScene=sink`, `…=card`, `…=dive` | те же сцены; у летящей карты печатное лицо |
| Печатные карты «печать / игра» | кадры на доске | [6 карт](https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/vid-stol/17.12-pechat-vs-igra-6-kart.webp), [планшет](https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/vid-stol/17.12-pechat-vs-igra-planshet.webp), [рука](https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/vid-stol/17.12-ruka-pechatnye-430.webp) | слева печать, справа игра: тот же текст и переносы, рисунок в игре мягче |
| Розыгрыш карт (касание / перетаскивание) | GIF на доске, видно прямо на странице | [касание](https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/vid-stol/17.12-rozygrysh-kosnutsya-430.gif), [перетаскивание](https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/vid-stol/17.12-rozygrysh-peretaschit-430.gif); кадры CI: [прогон PR #138](https://github.com/re1ampag0/bortom-k-bortu/actions/runs/49974856622) → Artifacts | карта идёт за пальцем, цели светятся, окна подтверждения нет |
| Розыгрыш и печатный планшет вживую | у себя, ветка `feat/card-play` | `http://localhost:5173/bortom-k-bortu/?play=drag` (или `?play=tap`); планшет: `http://localhost:5173/bortom-k-bortu/?board=print`, затем нажать на корабль; для сравнения со старыми картами — `?cards=old` | печатные карты в руке; в окне корабля — печатный планшет с живыми жетонами |
| Три направления D1/D2/D3 | склейки на доске | [меню: сайт / v3 / D1 / D2 / D3](https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/shturman/17.12-pre-menu-phone.webp), [стол](https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/shturman/17.12-pre-stol-phone.webp); вживую — ветка `look/d3-sea` и др., адрес `http://localhost:5173/bortom-k-bortu/?look=d3` | ночь у D1, карта Карибов у D2, закат и горизонт у D3; все три отвергнуты или не приняты |
| Обучение | кадры на доске | [tutorial-volley](https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/fichi/17.12-tutorial-volley.webp), [sea-zones](https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/fichi/17.12-tutorial-sea-zones.webp); вживую — `feat/tutorial`, `http://localhost:5173/bortom-k-bortu/?tutorial=1` и `?tutorial=sea` | подсказки у нужного места; первая партия против ботов |
| Морская карта | кадры на доске | [archipelago-v6](https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/pole-mir/17.12-archipelago-v6.webp), [подсказки на ПК](https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/pole-mir/17.12-hints-after-pc.webp); вживую — ветка `claude/friendly-shannon-gypqdp` (это PR #136), `http://localhost:5173/bortom-k-bortu/?seaMap` | зоны и клетки, кольца «отсюда достаёшь» |
| Звук | кадр на доске, сам звук — только у себя | [listen-looks](https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/zvuk/17.12-listen-looks-1366.webp); вживую — `feat/sound-looks`, `http://localhost:5173/bortom-k-bortu/sfx/listen.html#looks` | страница с кнопками прослушивания по направлениям |
| Свод рисунка, корабли kit | документ и кадр на GitHub | [docs/art/RULES.md](https://github.com/re1ampag0/bortom-k-bortu/blob/art/library/docs/art/RULES.md), [kit-stand](https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/svod/16.12-kit-stand.webp) | 4 корабля при трёх вариантах света и силуэты |
| Ревью и баланс | страницы PR и документы | [PR #124 — вердикт Ревизора](https://github.com/re1ampag0/bortom-k-bortu/pull/124), [docs/review/2026-12.md](https://github.com/re1ampag0/bortom-k-bortu/blob/review/2026-12/docs/review/2026-12.md); баланс — [perekos-pravki.md](https://github.com/re1ampag0/bortom-k-bortu/blob/claude/sweet-shannon-5v7vxa/docs/rules-2/perekos-pravki.md) | «0 блокирующих», находки R-01…R-17; таблицы перекоса и «второй рычаг» |

### Запуск у себя (PowerShell, каждая строка — отдельная команда)

Один раз, если папки с игрой ещё нет:
```
git clone https://github.com/re1ampag0/bortom-k-bortu.git
cd bortom-k-bortu
```
Для каждой ветки (вместо `feat/card-play` подставить нужную):
```
git status
git fetch origin
git switch feat/card-play
npm ci
npm run dev
```
- Перед `git switch` проверьте `git status`: должно быть «nothing to commit». Если там есть изменения, ничего не делайте и спросите окно.
- Нужен Node.js 22 (CLAUDE.md, «Команды»).
- После `npm run dev` в окне появится строка `Local: http://localhost:5173/bortom-k-bortu/`. Откройте её, добавив флаг из таблицы.
  Если порт 5173 занят, Vite сам возьмёт следующий — тогда смотрите адрес в этой строке.
- Остановить: Ctrl+C в окне PowerShell. Чтобы сменить ветку, остановите сайт, затем `git switch …`, `npm ci`, `npm run dev`.

## Три вещи, которые стоит открыть до решения про концепт стола

1. **Лист 6 концептов**: https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/koncept/17.12-koncepty.webp,
   K3 на ПК: https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/koncept/17.12-k3-pc.webp,
   K1 на ПК: https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/koncept/17.12-k1-pc.webp.
2. **Печать и игра рядом** — показывает, как будут выглядеть карты и планшет в любом концепте:
   https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/vid-stol/17.12-pechat-vs-igra-6-kart.webp
   и https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/vid-stol/17.12-pechat-vs-igra-planshet.webp.
3. **Бой на кораблях** — без него не понять, как K3 «Корабли-карты» (корабли нарисованы на картах) уживётся с залпом из портов:
   склейка https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/animacii/17.12-boy-zalp-skleyka.webp
   и ролик https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/shots/animacii/17.12-boy-v3-zalp.webm (скачать и перетащить в браузер).
   Всё вместе — в отчёте Штурмана: https://github.com/re1ampag0/bortom-k-bortu/blob/coord/board/docs/coord/REPORT-2026-12-17-день.md

## Правки плана (раздел → что поменять → почему)

- «Что сделано к 21.12» → добавить колонку «Как посмотреть» со ссылкой на кадр доски. Автор проверяет по кадрам, а превью для PR нет:
  в `pages.yml` выкладка идёт только из `main`.
- «Что сделано», строка «Морская карта» → ветка PR #136 — `claude/friendly-shannon-gypqdp` (в ней уже есть `feat/sea-map-2`), а не `feat/sea-map-2`.
  Доказательство: `gh api .../pulls` — «136 claude/friendly-shannon-gypqdp -> integration/2026-12»; `merge-base --is-ancestor feat/sea-map-2 friendly-shannon` — да.
- «Анимации», задача «Влить fx-ships…» → дописать: «у веток нет ни PR, ни одного прогона CI». Доказательство: `actions/runs?branch=feat/fx-ships` и `…fx-print-face` возвращают пустой список.
- «Техника» (раздел не заполнен) → нужен пункт «как автор смотрит работу»: либо слить #120, и тогда сайт покажет декабрь
  (кроме `?fxScene`, их нет в сборке сайта), либо отдельная выкладка ветки-витрины. Это решение автора, сам план его не меняет.
- «Риски» → «автор не может посмотреть живую игру без запуска у себя: сайт отстаёт на 7 недель, ролики `.webm` на GitHub не играют».
