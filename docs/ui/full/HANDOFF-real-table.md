# Передача: «Шаги хода», «Не забыли?», «Что это?» и `?fps=1` на настоящем сайте

Окно «Удобство и красота», 15.12. Поручение Штурмана (круг 2): встроить API Фич в настоящий стол.

**Почему передача, а не коммит.** В этом окне правка `src/` запрещена настройками автора
(`.claude/settings.json`: `Edit(./src/**)`, `Write(./src/**)`). Обходить запрет нельзя, поэтому код
ниже готов к вставке тем окном, у кого правка `src/` разрешена (Интеграция). База — `origin/integration/2026-12@9b079e6`.
Решение автора: разрешить ли окну «Удобство и красота» править `src/` (тогда сделаю сам, ~1 час с проверкой кадрами).

## 1. «Шаги хода» + «Не забыли?» — новый компонент

Где: наверху открытого моря (`.middle`), абсолютным слоем — раскладка стола не меняется, `expectFits` не задет.
Когда: в свой ход, если включены «Подсказки», нет окна решения (`dock`), тревоги и победителя.
Что: чипы шагов из `turnSteps()` (готово — зелёный, впереди — обводка, ручной шаг впереди — красная точка;
«не нужно» скрыто). Касание чипа — строка с числами (`detail`). Без касания — первая строка-предупреждение из
`forgotten()`: «Не забыли? Залп не дан: «Месть»». Подтверждение в `endFlow` (уже есть) не трогать — e2e ждут его.
Данные — `view` (уже без скрытого), цвета — токены `game.css`/`styles.css`, кнопки 34 px видимых и 44 px зона (RULES §3),
без анимаций и теней (§13, §17).

`src/ui/game/Game.tsx` — две строки:

```tsx
import { TurnSteps } from './TurnSteps';            // после import { useTableBody } from './tableBody';

            <BannerView data={data} banner={banner} />
            {myTurn && hints && !dock && !alarmOn && !s.winner && <TurnSteps s={view} data={data} side={bottom} />}
```

`src/ui/game/TurnSteps.tsx`:

```tsx
// «Шаги хода» and «Не забыли?»: the turn as the rules list it, over the top of the open sea, on the player's own
// turn with the hints on. The engine answers every question (turnSteps.ts); this only draws it. Playtests: tables
// forgot to open the sea card and to take the Powder of the Hold, and ended the turn with a Volley not given.
import {memo, useState} from 'react';
import type {GameState} from '../../engine/state';
import type {GameData, Side} from '../../engine/types';
import {forgotten, turnSteps, type StepKey} from '../../engine/turnSteps';
import './turn-steps.css';

const MARK: Record<string, string> = {done: 'сделано', open: 'впереди', skip: 'не нужно'};

export const TurnSteps = memo(function TurnSteps({s, data, side}: {s: GameState; data: GameData; side: Side}) {
  const [open, setOpen] = useState<StepKey | null>(null);
  const steps = turnSteps(s, data, side).filter((x) => x.status !== 'skip' && x.key !== 'end');
  const warn = forgotten(s, data, side).find((x) => x.level === 'warn');
  const shown = steps.find((x) => x.key === open);
  if (steps.length === 0) return null;
  return (
    <div className="turn-steps" data-testid="turn-steps">
      <ol className="ts-row" aria-label="Шаги хода">
        {steps.map((x) => (
          <li key={x.key}>
            <button
              type="button"
              className={`ts-chip ts-${x.status}${x.auto ? ' ts-auto' : ''}${open === x.key ? ' ts-on' : ''}`}
              data-step={x.key}
              aria-pressed={open === x.key}
              aria-label={`${x.title}: ${MARK[x.status]}. ${x.detail}`}
              onClick={() => setOpen(open === x.key ? null : x.key)}
            >
              <i aria-hidden />{x.title}
            </button>
          </li>
        ))}
      </ol>
      {shown ? (
        <p className="ts-line" data-testid="turn-step-detail"><b>{shown.title}:</b> {shown.detail}</p>
      ) : warn ? (
        <p className="ts-line ts-warn" data-testid="turn-forgot"><b>Не забыли?</b> {warn.text}</p>
      ) : null}
    </div>
  );
});
```

`src/ui/game/turn-steps.css`:

```css
/* «Шаги хода»: an absolute strip over the top of the open sea; it never changes the layout of the table.
   Colours only from the table tokens (game.css, styles.css). Buttons: 34 px visible, 44 px to press (docs/ui/RULES.md §3). */
.turn-steps {
  position: absolute;
  top: 4px;
  left: 0;
  right: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  pointer-events: none;
  z-index: 2;
}
.turn-steps .ts-row {
  display: flex;
  gap: 4px;
  margin: 0;
  padding: 0 6px;
  list-style: none;
  max-width: 100%;
  overflow-x: auto;
  scrollbar-width: none;
  pointer-events: auto;
}
.turn-steps .ts-row::-webkit-scrollbar {
  display: none;
}
.turn-steps li {
  flex: none;
}
.ts-chip {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 34px;
  min-height: 0;
  margin: 5px 0;
  padding: 0 10px;
  border: 1px solid var(--brass-dark);
  border-radius: 17px;
  background: var(--paper-hi);
  color: var(--ink);
  font: 600 13px var(--font-text);
  white-space: nowrap;
  cursor: pointer;
  box-shadow: none;
}
.ts-chip::after {
  content: '';
  position: absolute;
  inset: -5px 0;
}
.ts-chip i {
  width: 10px;
  height: 10px;
  flex: none;
  border-radius: 50%;
  border: 2px solid var(--brass-dark);
  box-sizing: border-box;
}
.ts-chip.ts-done {
  background: var(--green-soft);
  border-color: var(--green);
  color: var(--ink-soft);
}
.ts-chip.ts-done i {
  border-color: var(--green);
  background: var(--green);
}
.ts-chip.ts-open:not(.ts-auto) i {
  border-color: var(--red);
}
.ts-chip.ts-on {
  outline: 2px solid var(--brass);
  outline-offset: 1px;
}
.ts-chip:focus-visible {
  outline: 2px solid var(--reaction);
  outline-offset: 1px;
}
.ts-line {
  max-width: calc(100% - 16px);
  margin: 0;
  padding: 5px 10px;
  border-radius: 8px;
  background: var(--paper-hi);
  border: 1px solid var(--brass-dark);
  color: var(--ink);
  font: 13px/1.3 var(--font-text);
  pointer-events: auto;
}
.ts-line.ts-warn {
  background: var(--red-soft);
  border-color: var(--red);
}
.ts-line b {
  font-weight: 700;
}
```

## 2. «Что это?» — жетоны и звёзды в окне корабля

Где: `src/ui/game/ship-window/ShipWindow.tsx`, сразу после строки `sw-statuses` (в `.sw-main`).
Что: раскрывающийся список `shipNotes()` — каждое поле, жетон и звезда словами, «до когда» и пункт правил.
Свёрнут по умолчанию, чтобы окно корабля на ПК (920×640) не выросло.

```tsx
import {shipNotes} from '../../../engine/explain';

      {(()=>{const notes=shipNotes(shown,data,code);return notes.length>0&&<details className="sw-notes" data-testid="ship-notes">
       <summary>Что это? Поля, жетоны и звёзды</summary>
       <dl>{notes.map(n=><div key={n.key}><dt>{n.title}</dt><dd>{n.text}{n.until&&<> <i>{n.until}</i></>} <small>правила {n.rule}</small></dd></div>)}</dl>
      </details>;})()}
```

```css
.sw-notes {font:13px/1.35 'Alegreya Sans',sans-serif;color:var(--ink-soft,#4a4238);}
.sw-notes summary {min-height:34px;display:flex;align-items:center;cursor:pointer;font-weight:700;color:var(--brass-dark,#8a6a24);}
.sw-notes dl {margin:4px 0 0;display:grid;gap:4px;}
.sw-notes dt {font-weight:700;color:var(--ink,#2a241d);}
.sw-notes dd {margin:0;}
.sw-notes small {color:var(--muted,#6f655a);}
@media(min-width:701px){.sw-notes[open] dl {max-height:120px;overflow:auto;}}
```

Тест на утечки: `shipNotes` читает только свой корабль из `shown` (уже `viewFor`), новых полей событий нет —
`tests/view.test.ts` расширять не нужно.

## 3. `?fps=1` на сайте

На сайте уже есть панель `?perf=1` (кадры/с, худший кадр, выключатели слоёв). Короткий адрес для автора —
одна строка в `src/ui/game/perf/state.ts`, `initPerf()`:

```ts
  enabled = query === '1' || new URLSearchParams(location.search).get('fps') === '1';
```

В прототипе (`docs/ui/full/`) `?fps=1` уже работает: маленькая плашка сверху «61 кадр/с · худший 17 мс ·
долгих (>50 мс): 0», не принимает касаний, переходит из меню на стол и обратно.

## Как проверить после вставки

`npm run typecheck`; партия `?seed=1&speed=instant` → свой ход → лента шагов наверху моря; «Подсказки» выкл —
ленты нет; не дав Залп — строка «Не забыли?»; окно корабля → «Что это?»; e2e `expectFits` (раскладка не изменилась).

## 4. Переключатель «Морская карта» (настройки) → опция сайта

Имя опции прислало «Поле и мир» (статус 15.12 08:05 МСК): `RoomSettings.seaMap: string | null` (комната, по умолчанию `null`,
отправка `client.send({ t: 'settings', settings: { seaMap: 'archipelago' } })`) и `GameOptions.seaMap?: string` (локальная партия).
В прототипе (`docs/ui/full/shared/app.js`, `S.seaMap` + `S.seaMapId`) значения уже те же: выключено → `null`;
«Море» → `'open-sea'`, «Форт» → `'fort-strait'`, «Острова» → `'archipelago'`. «Случайное море» (`'random-<n>'`) в прототипе
не показано — его можно добавить четвёртой кнопкой, когда переключатель появится на сайте.
