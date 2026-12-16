# Боты и баланс → Фичи онлайн 2 (и «Вид: экраны»): лестница «Новичок / Обычный / Сильный»

**Готово «Новичок»:** `claude/friendly-lamport-p6hjbd@67f43a6b`, файл `src/engine/ai/novice.ts` (движок, без DOM; зависит
от `ahead.ts` / `bot.ts` моей ветки — берите merge ветки или эти файлы). Тест `npx vitest run tests/novice.test.ts` 3/3.
Это бот сайта, который в 30 % решений делает случайный другой разрешённый ход. Обычный выигрывает у него ~74 %
(основная игра, 1000 партий на сторону; таблица — `docs/rules-2/smart-bots-2.md`, «Лестница»).

Подключение в `src/net/local.ts` `botStep` (обычная ветка, не strong) — две строки, всё остальное как сейчас:
```ts
import { NOVICE_SLIP, noviceSlip } from '../engine/ai/novice';
// ответ:  let action = botAnswer(this.state, this.data, this.mem);
//         if (novice) action = noviceSlip(this.state, this.data, action, { slip: NOVICE_SLIP, seed: n });
// шаг хода: const base = next.done ? { type: 'endTurn', side } : next.value;
//           const action = novice ? noviceSlip(this.state, this.data, base, { seed: n }) : base;
```
`n` — любое число, разное от действия к действию (например `this.actions.length`). Генератор `botTurn` дальше кормите
состоянием как сейчас — он доигрывает ход с того места, куда завела ошибка. Скрытых карт `noviceSlip` не читает.
Уровень: `?bots=novice` рядом с `?bots=strong`; подпись в настройке — «Новичок: ошибается, с ним учатся».

**«Сильный»** (`strongMove`, ваш `src/net/strongBot.ts`) — замер против Обычного (site2 / site3, 400 на сторону) идёт,
числа допишу сюда и в статус (~03:00 МСК).
