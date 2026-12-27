// Proba «Командные Легенды» (src/engine/legendy.ts) on the table: the two scales in the open sea, the window of the team
// Legend with its buttons, the two-way choices. Drawn only when the game has GameState.leg; all from the parts the table
// already has (Sheet, DecisionSheet, OakButton), no new pictures.
import { useMemo } from 'react';
import { legendyActions } from '../../engine/hints';
import { LEGENDY_TEXT, depthDamage, legAnswerRefusal } from '../../engine/legendy';
import { createRng } from '../../engine/rng';
import { otherSide, shipData, type Action, type GameState, type Pending } from '../../engine/state';
import type { GameData, Side } from '../../engine/types';
import { SIDE_LABEL } from './text';
import { DecisionSheet } from './DecisionSheet';
import { Sheet } from './Overlays';
import { OakButton } from './Table';
import './legendy.css';

const nick = (data: GameData, code: string) => `«${shipData(data, code).nick}»`;

const Pips = ({ n, of }: { n: number; of: number }) => (
  <span className="leg-pips" aria-hidden>
    {Array.from({ length: of }, (_, i) => <i key={i} className={i < n ? 'on' : ''} />)}
  </span>
);

/** Both scales, the enemy's first, as the planks stand. A press opens the Legend. */
export function LegendyBar({ s, bottom, myTurn, onOpen }: { s: GameState; bottom: Side; myTurn: boolean; onOpen: (side: Side) => void }) {
  const leg = s.leg!;
  return (
    <div className="legendy-bar" data-testid="legendy-bar">
      {[otherSide(bottom), bottom].map((side) => {
        const n = leg.scale[side];
        const need = leg.need[side];
        const ready = n >= need;
        const name = LEGENDY_TEXT[leg.pick[side]].name;
        return (
          <button
            key={side}
            type="button"
            className={`leg-chip ${ready ? 'ready' : ''} ${ready && myTurn && side === bottom ? 'mine' : ''}`}
            data-testid={`legendy-${side === 'ПИРАТЫ' ? 'pirates' : 'company'}`}
            aria-label={`Легенда ${SIDE_LABEL[side].gen}: «${name}», шкала ${n} из ${need}`}
            onClick={() => onOpen(side)}
          >
            <span className="leg-who">Легенда {SIDE_LABEL[side].gen}</span>
            <b>{name}</b>
            <Pips n={n} of={need} />
          </button>
        );
      })}
    </div>
  );
}

/** What lies on the table because of the Legends, in one sentence; the flag — only for its own team (viewFor hides it). */
function onTable(s: GameState, data: GameData): string | null {
  const leg = s.leg!;
  if (leg.flag) return leg.flag === '?' ? 'Под одним из кораблей Пиратов лежит флаг.' : `Флаг лежит под ${nick(data, leg.flag)}.`;
  if (leg.boat) return `Шлюпка плывёт к кораблю ${nick(data, leg.boat.to)}.`;
  if (leg.depth) return `${nick(data, leg.depth)} ждёт под водой: удар на ${depthDamage(s)} по Корпусу.`;
  if (leg.order) {
    const there = Object.values(s.ships).find((x) => x.side === 'ПИРАТЫ' && !x.sunk && x.pos === leg.order!.pos);
    return `Приказ отдан: место, где сейчас ${there ? nick(data, there.code) : 'никого нет'}.`;
  }
  return null;
}

export function LegendySheet({ s, data, side, mine, onAct, onClose }: { s: GameState; data: GameData; side: Side; mine: boolean; onAct: (a: Action) => void; onClose: () => void }) {
  const leg = s.leg!;
  const kind = leg.pick[side];
  const text = LEGENDY_TEXT[kind];
  const options = useMemo(() => (mine ? legendyActions(s, data, side) : null), [s, data, side, mine]);
  const table = onTable(s, data);
  const label = (a: Extract<Action, { type: 'legendy' }>) =>
    kind === 'depth' ? 'Уйти под воду и ждать' : kind === 'flag' ? `Флаг под ${nick(data, a.target!)}` : kind === 'order' ? `Место, где ${nick(data, a.target!)}` : `${nick(data, a.seat)} → ${nick(data, a.target!)}`;
  return (
    <Sheet
      title={text.name}
      testid="legendy-sheet"
      onClose={onClose}
      foot={
        options && options.actions.length > 0 ? (
          <div className="leg-actions">
            {options.actions.map((a) => (
              <OakButton key={`${a.seat}${a.target ?? ''}`} b={{ key: `${a.seat}${a.target ?? ''}`, label: label(a), primary: true, onClick: () => onAct(a), testid: `legendy-play-${a.seat}${a.target ?? ''}` }} className="primary" />
            ))}
          </div>
        ) : undefined
      }
    >
      <div className="leg-body">
        <p className="leg-scale">
          <Pips n={leg.scale[side]} of={leg.need[side]} /> Шкала {leg.scale[side]} из {leg.need[side]}
        </p>
        <p><b>{text.big}.</b> {text.who}.</p>
        <p>{text.text}</p>
        <p className="muted">Шкала растёт на 1 в начале своего хода и на 1 за каждые 3 Корпуса, которые потерял один ваш корабль. {kind === 'boat' ? 'Капитан может в тот же ход сыграть и карту.' : 'Легенда — это одна карта из лимита Команды.'}</p>
        {table && <p><b>{table}</b></p>}
        {options && options.actions.length === 0 && <p className="why" data-testid="legendy-why">{options.reason}</p>}
      </div>
    </Sheet>
  );
}

/** «Ловить / терпеть», «взять / отказаться»: two equal oak buttons, each with what it costs. */
export function LegendyChoicePanel({ s, data, seat, onAct }: { s: GameState; data: GameData; seat: string; onAct: (a: Action) => void }) {
  const p = s.pending as Extract<Pending, { kind: 'choice' }>;
  const boat = p.what === 'boat';
  const own = s.ships[seat];
  const by = s.ships[p.seat];
  const strike = Math.max(0, by.tracks.guns - (by.pos !== own.pos ? 1 : 0));
  const answers = boat
    ? [
        { v: 'catch', label: 'Ловить', sub: 'ход без Залпа' },
        { v: 'endure', label: 'Терпеть', sub: 'отдать 2 карты' },
      ]
    : [
        { v: 'take', label: 'Взять Порох', sub: 'ход без Залпа' },
        { v: 'refuse', label: 'Отказаться', sub: `удар: ${strike} по Корпусу` },
      ];
  return (
    <DecisionSheet
      title={boat ? 'Шлюпка мстителей' : 'Деловое предложение'}
      sub={boat ? `К кораблю ${nick(data, seat)} плывёт шлюпка. Ловить: он в этот ход не стреляет и не ныряет. Терпеть: капитан ${nick(data, p.seat)} заберёт 2 его карты.` : `${nick(data, p.seat)} предлагает кораблю ${nick(data, seat)} 2 Пороха. Взять: он пропустит Залпы своего следующего хода. Отказаться: ${nick(data, p.seat)} ударит сразу.`}
      hold={{ powder: s.teams[own.side].powder, cap: data.econ.cap }}
      testid="legendy-choice"
      actions={
        <div className="panel-actions leg-two">
          {answers.map((a) => (
            <OakButton key={a.v} b={{ key: a.v, label: a.label, primary: true, onClick: () => onAct({ type: 'choose', seat, cards: [a.v] }), testid: `legendy-${a.v}` }} sub={a.sub} className="primary" />
          ))}
        </div>
      }
    />
  );
}

/** The team's Legend as an answer to the declared Volley (the window «Тревога!»), or null. */
export function legendyAnswer(s: GameState, data: GameData, seats: string[]): { label: string; action: Action } | null {
  const p = s.pending;
  if (!s.leg || p?.kind !== 'reactions' || p.subject !== 'volley') return null;
  const ctx = { s, data, rng: createRng(0), events: [] };
  const seat = seats.find((x) => !legAnswerRefusal(ctx, x, p.window));
  if (!seat) return null;
  const label = s.ships[seat].side === 'ПИРАТЫ' ? 'Открыть ложный флаг' : `Всплыть и ударить: ${depthDamage(s)}`;
  return { label, action: { type: 'legendyAnswer', seat } };
}
