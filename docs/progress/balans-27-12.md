# Поток «Баланс», 27.12.2026

Задание — `docs/tasks/balans-kart.md`. Числа и выводы — `docs/rules-2/balans-27-12.md`, вопросы — `docs/rules-2/voprosy-avtoru.md`.

- **Блок «Пробы»** (PR #143): `src/engine/proby.ts`, строка в списке — проба; `?proby` показывает блок перед боем и в
  комнате. Партия, комната и повтор помнят свои пробы.
- **База**: `claude/sweet-shannon-5v7vxa` и `claude/friendly-lamport-p6hjbd` (новичок и сильный бот из #139) слиты в ветку. Порох и
  погружение идут событиями во всех вариантах: `tests/view.test.ts`, «the enemy can follow the Powder…».
- **Люди**: `docs/rules-2/listok-na-stol.html` (один лист А5) и `scripts/live-games.ts` (папка файлов «Скачать партию» →
  те же семь строк рядом с ботами). Проверено на двух партиях ботов; партий людей пока нет.
- **Стороны**: 17 вариантов — `scripts/balans-configs.ts`, прогон — `scripts/balans.ts`.
- **Карты**: `scripts/card-stats.ts`, правки по одной — `src/engine/balansCards.ts`.
