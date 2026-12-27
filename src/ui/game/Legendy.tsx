// Proba «Командные Легенды» (src/engine/legendy.ts) on the table: the two scales in the open sea, the window of the team
// Legend with its buttons, the two-way choices. Drawn only when the game has GameState.leg; all from the parts the table
// already has (Sheet, DecisionSheet, OakButton), no new pictures.
import { useMemo } from 'react';
import { legendyActions } from '../../engine/hints';
import { LEGENDY_POWERS, LEGENDY_TEXT, depthDamage, legAnswerRefusal, legN } from '../../engine/legendy';
import { createRng } from '../../engine/rng';
import { otherSide, shipData, type Action, type GameState, type Pending } from '../../engine/state';
import type { GameData, Side } from '../../engine/types';
import { SIDE_LABEL } from './text';
import { DecisionSheet } from './DecisionSheet';
import { Sheet } from '../Sheet';
import { OakButton } from './Table';
import './legendy.css';

const nick = (data: GameData, code: string) => `«${shipData(data, code).nick}»`;

/** The scale; the divisions at which a power may be played are bigger. */
const Pips = ({ n, of, marks = [] }: { n: number; of: number; marks?: number[] }) => (
  <span className="leg-pips" aria-hidden>
    {Array.from({ length: of }, (_, i) => <i key={i} className={`${i < n ? 'on' : ''} ${marks.includes(i + 1) ? 'at' : ''}`} />)}
  </span>
);
const prices = (s: GameState, side: Side) => LEGENDY_POWERS[s.leg!.pick[side]].map((x) => legN(s, x.id));

/** Both scales, the enemy's first, as the planks stand. A press opens the Legend. */
export function LegendyBar({ s, bottom, myTurn, onOpen }: { s: GameState; bottom: Side; myTurn: boolean; onOpen: (side: Side) => void }) {
  const leg = s.leg!;
  return (
    <div className="legendy-bar" data-testid="legendy-bar">
      {[otherSide(bottom), bottom].map((side) => {
        const n = leg.scale[side];
        const need = leg.need[side];
        const marks = prices(s, side);
        const ready = n >= Math.min(...marks);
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
            <Pips n={n} of={need} marks={marks} />
          </button>
        );
      })}
    </div>
  );
}

/** What lies on the table because of the Legends, in one sentence; the flag — only for its own team (viewFor hides it). */
function onTable(s: GameState, data: GameData): string | null {
  const leg = s.leg!;
  if (leg.flag) return leg.flag === '?' ? 'Под одним из кораблей Пиратов лежит флаг.' : `Флаг лежит под кораблём ${nick(data, leg.flag)}.`;
  if (leg.boat) return `${leg.boat.fire ? 'Горящая шлюпка' : 'Шлюпка'} плывёт к кораблю ${nick(data, leg.boat.to)}.`;
  if (leg.hooks) return `${nick(data, leg.hooks.from)} держит ${nick(data, leg.hooks.to)}: он стреляет только по нему.`;
  if (leg.white) return `${nick(data, leg.white)} под белым флагом: по нему не стреляют.`;
  if (leg.depth) return `${nick(data, leg.depth)} ждёт под водой: удар на ${depthDamage(s)} по Корпусу или на ${legN(s, 'depthGuns')} по Пушкам.`;
  if (leg.order?.power === 'sweep') return 'Приказ отдан: удар по обоим кораблям Пиратов в начале хода Компании.';
  if (leg.order) {
    const there = Object.values(s.ships).find((x) => x.side === 'ПИРАТЫ' && !x.sunk && x.pos === leg.order!.pos);
    return `Приказ отдан${leg.order.power ? ' (по Пушкам)' : ''}: место, где сейчас ${there ? nick(data, there.code) : 'никого нет'}.`;
  }
  return null;
}

/** `view` — the state as this side sees it: where the flag lies must not be read from `s`. */
export function LegendySheet({ s, view, data, side, mine, onAct, onClose }: { s: GameState; view: GameState; data: GameData; side: Side; mine: boolean; onAct: (a: Action) => void; onClose: () => void }) {
  const leg = s.leg!;
  const kind = leg.pick[side];
  const text = LEGENDY_TEXT[kind];
  const forces = LEGENDY_POWERS[kind];
  const options = useMemo(() => forces.map((f) => (mine ? legendyActions(s, data, side, f.id) : null)), [s, data, side, mine, forces]);
  const table = onTable(view, data);
  /** The oak button is narrow: what it does in capitals, whose ship and how — below. */
  const words = (a: Extract<Action, { type: 'legendy' }>): [string, string] => {
    const own = nick(data, a.seat);
    switch (a.power) {
      case 'depth':
        return ['В засаду', `${own} ныряет и ждёт`];
      case 'vanish':
        return ['Под воду', `${own} прячется`];
      case 'raise':
        return [own, 'поднять из своего сброса'];
      case 'lights':
        return ['Огни', 'враги меняются местами'];
      case 'sweep':
        return ['Приказ', 'по обоим кораблям'];
      case 'white':
        return [own, 'поднять белый флаг'];
      case 'flag':
        return [nick(data, a.target!), 'положить флаг сюда'];
      case 'order':
      case 'disarm':
        return [nick(data, a.target!), 'отметить это место'];
      default:
        return [nick(data, a.target!), `${kind === 'boat' ? 'капитан:' : 'играет'} ${own}`];
    }
  };
  return (
    <Sheet wide title={text.name} testid="legendy-sheet" onClose={onClose}>
      <div className="leg-body">
        <p className="leg-scale">
          <Pips n={leg.scale[side]} of={leg.need[side]} marks={prices(s, side)} /> Шкала {leg.scale[side]} из {leg.need[side]}
        </p>
        {table && <p><b>{table}</b></p>}
        <div className="leg-forces">
        {forces.map((f, i) => {
          const price = legN(s, f.id);
          const o = options[i];
          return (
            <section key={f.id} className={`leg-force ${leg.scale[side] >= price ? 'on' : ''}`} data-testid={`legendy-force-${f.id}`}>
              <h3><span>{f.name}</span> <small>цена {price}</small></h3>
              <p><b>{f.big}.</b> {f.who}.</p>
              <p>{f.text}</p>
              {o && o.actions.length > 0 && (
                <div className="leg-actions">
                  {o.actions.map((a) => {
                    const [label, sub] = words(a);
                    const key = `${a.power}-${a.seat}${a.target ?? ''}`;
                    return <OakButton key={key} b={{ key, label, primary: true, onClick: () => onAct(a), testid: `legendy-play-${key}` }} sub={sub} className="primary" />;
                  })}
                </div>
              )}
              {o && o.actions.length === 0 && <p className="why" data-testid={`legendy-why-${f.id}`}>{o.reason}</p>}
            </section>
          );
        })}
        </div>
        <p className="muted">Шкала растёт на 1 в начале своего хода и на 1 за каждые 3 Корпуса, которые потерял один ваш корабль. Сыграли силу — со шкалы снимается её цена, остальное остаётся. {kind === 'boat' ? 'Капитан может в тот же ход сыграть и карту.' : 'Любая сила — это одна карта из лимита Команды.'} Легенды кораблей играются как обычно.</p>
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
  const fire = !!s.leg?.boat?.fire;
  const power = s.leg?.deal?.power;
  const me = nick(data, seat);
  const him = nick(data, p.seat);
  const view: { title: string; sub: string; answers: { v: string; label: string; sub: string }[] } = boat
    ? {
        title: fire ? 'Брандер' : 'Шлюпка мстителей',
        sub: `К кораблю ${me} плывёт ${fire ? 'горящая ' : ''}шлюпка. Ловить: он в этот ход не стреляет и не ныряет. Терпеть: ${fire ? `он теряет ${legN(s, 'fireHull')} Корпуса` : `капитан ${him} заберёт 2 его карты`}.`,
        answers: [
          { v: 'catch', label: 'Ловить', sub: 'ход без Залпа' },
          { v: 'endure', label: 'Терпеть', sub: fire ? `удар: ${legN(s, 'fireHull')} по Корпусу` : 'отдать 2 карты' },
        ],
      }
    : power === 'toll'
      ? {
          title: 'Досмотр',
          sub: `${him} требует с корабля ${me} ${legN(s, 'tollPowder')} Пороха. Не заплатите: он посмотрит руку и заберёт 1 карту.`,
          answers: [
            { v: 'pay', label: 'Заплатить', sub: `отдать ${legN(s, 'tollPowder')} Пороха` },
            { v: 'inspect', label: 'Показать руку', sub: 'отдать 1 карту' },
          ],
        }
      : power === 'threat'
        ? {
            title: 'Ультиматум',
            sub: `${him} требует сдаться. ${me}: сбросить все карты с руки (${own.hand.length}) или потерять ${legN(s, 'threatHull')} Корпуса?`,
            answers: [
              { v: 'hand', label: 'За борт', sub: `вся рука, карт: ${own.hand.length}` },
              { v: 'refuse', label: 'Терпеть', sub: `удар: ${legN(s, 'threatHull')} по Корпусу` },
            ],
          }
        : {
            title: 'Деловое предложение',
            sub: `${him} предлагает кораблю ${me} 2 Пороха. Взять: он пропустит Залпы своего следующего хода. Отказаться: ${him} ударит сразу.`,
            answers: [
              { v: 'take', label: 'Взять Порох', sub: 'ход без Залпа' },
              { v: 'refuse', label: 'Отказаться', sub: `удар: ${strike} по Корпусу` },
            ],
          };
  const answers = view.answers.filter((a) => p.options.includes(a.v));
  return (
    <DecisionSheet
      title={view.title}
      sub={view.sub}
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

/** The team's Legend as an answer to the declared Volley (the window «Тревога!»): one button, two for the Dutchman. */
export function legendyAnswer(s: GameState, data: GameData, seats: string[]): { label: string; action: Action }[] {
  const p = s.pending;
  if (!s.leg || p?.kind !== 'reactions' || p.subject !== 'volley') return [];
  const ctx = { s, data, rng: createRng(0), events: [] };
  const seat = seats.find((x) => !legAnswerRefusal(ctx, x, p.window));
  if (!seat) return [];
  if (s.ships[seat].side === 'ПИРАТЫ') return [{ label: 'Открыть ложный флаг', action: { type: 'legendyAnswer', seat } }];
  return [
    { label: `Всплыть: ${depthDamage(s)} по Корпусу`, action: { type: 'legendyAnswer', seat } },
    { label: `Всплыть: ${legN(s, 'depthGuns')} по Пушкам`, action: { type: 'legendyAnswer', seat, aim: 'guns' } },
  ];
}
