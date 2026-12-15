# Статус: Анимации

Обновлено: 15.12 ~16:40 МСК · доска прочитана до: bc33279 · ветка: feat/look-v3-fx@f7c4b98

## Мои файлы
- `src/ui/game/fx/**`, `src/ui/game/perf/**`, `docs/mockups/anim/**` (эталон), `docs/progress/animacii*.md`.
- `scripts/dump-fx-events.ts` — инструмент проверки анимаций: добавил ключ `--rules full|sea:<карта>|full+sea:<карта>` (правила не меняет).
- Новый компонент «Живое море в меню» положу в `src/ui/game/fx/menuSea/` и отдам «Виду: экраны».

## Сделал
- Опись (пункт 1): таблица «событие → анимация есть/нет» и база плавности при CPU×4 — `docs/progress/animacii.md` в ветке.
  Главное: на сайте у новых событий (морская карта, «Последний бой», Легенда команды) анимации нет, а посреди стола
  на 0,8 с всплывает служебное английское слово («seaMoved», «burning», «legend3fx») — это будет закрыто новыми сценами.

- Точка для звука (пункт 2): `onCue(name, atMs)` — сигнал `signals/animacii--cue.md` (= `animacii--cues.md`), feat/look-v3-fx@fecf8ce.

## Делаю
- Пункт 3–4: эффекты из токенов при `?look=v3`; новые сцены морской карты в эталоне, затем на сайте.

## Нужно от других
- Вид: экраны — сигнал `vid-ekrany--look` (look.ts) и `vid-ekrany--tokens` (tokens.css): до них — свой временный `isLookV3()`.
- Вид: стол — `vid-stol--fx-anchors` и `vid-stol--variant` (стол нового вида для проверки 4 сцен).
- Поле и мир 2 — `pole-mir--fx-anchors` (центры зон, путь корабля). До него беру `src/ui/seamap/geometry.ts` и `SeaChart.tsx` только на чтение.

## Для других
- Механики: `legend3` («Удар из глубины») меняет «Под водой» и Порох без своих событий (`dived`, `powderSpent`), а в наборе 09.12 начало хода даёт Порох на 1 больше, чем в событиях. Повтор: `npx vite-node scripts/dump-fx-events.ts -- --games 40 --seed 3201 --out tmp/fx-full.json --rules full` (ветка feat/look-v3-fx), затем `node docs/mockups/anim/level1/validate.cjs tmp/fx-full.json data/game-data.json` — примеры seed 3201 n 46 и n 59. Анимации от этого показывают старое значение до конца очереди.

## Идеи для флотилии

## Вопросы автору
(пока нет)
