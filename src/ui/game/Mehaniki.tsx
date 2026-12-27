// Proba «Безбилетник» (src/engine/mehaniki.ts) on the table: the chip in the open sea and its window. The other proby of
// «Новые механики» live where the action is: the ticks of the Volley (Panels.tsx), the button of the card (Game.tsx).
import { useState } from 'react';
import { mehRefusal } from '../../engine/mehaniki';
import { createRng } from '../../engine/rng';
import { isCaptain, shipData, type Action, type GameState } from '../../engine/state';
import type { GameData, Side } from '../../engine/types';
import { HandCard } from './Hand';
import { Sheet } from './Overlays';
import { OakButton } from './Table';
import './legendy.css';

const nick = (data: GameData, code: string) => `«${shipData(data, code).nick}»`;
const captainOf = (s: GameState, side: Side) => Object.values(s.ships).find((x) => x.side === side && isCaptain(s, x.code));

/** The chip: the own captain may go or acts on an enemy ship, or an enemy captain is on an own ship. */
export function StowChip({ s, data, side, myTurn, onOpen }: { s: GameState; data: GameData; side: Side; myTurn: boolean; onOpen: () => void }) {
  const stow = s.mk?.stow;
  const foe = stow && s.ships[stow.on].side === side;
  const cap = captainOf(s, side);
  if (!foe && !cap) return null;
  const busy = !foe && cap && s.turn.captainPlayed.includes(cap.code);
  return (
    <div className="legendy-bar stow-bar">
      <button type="button" className={`leg-chip ${myTurn && !busy ? 'mine' : ''}`} data-testid="stow-chip" onClick={onOpen}>
        <span className="leg-who">Безбилетник</span>
        <b>{foe ? `Чужой капитан на ${nick(data, stow.on)}` : stow ? `Наш капитан на ${nick(data, stow.on)}` : 'Капитан у союзника'}</b>
      </button>
    </div>
  );
}

type Do = Extract<Action, { type: 'mehanika' }>;

export function StowSheet({ s, data, side, seats, mine, onAct, onClose }: { s: GameState; data: GameData; side: Side; seats: string[]; mine: boolean; onAct: (a: Action) => void; onClose: () => void }) {
  const [give, setGive] = useState<string | null>(null);
  const ctx = { s, data, rng: createRng(0), events: [] };
  const stow = s.mk?.stow;
  const foe = !!stow && s.ships[stow.on].side === side;
  const cap = captainOf(s, side);
  const aboard = !!stow && !foe;
  const enemies = Object.values(s.ships).filter((x) => x.side !== side && !x.sunk);
  const all: { a: Do; label: string; key: string }[] = foe
    ? [{ key: 'catch', label: 'Поймать · 1 карта', a: { type: 'mehanika', what: 'catch', seat: stow.on } }]
    : !cap
      ? []
      : aboard
        ? [
            { key: 'swap', label: 'Подменить карту', a: { type: 'mehanika', what: 'swap', seat: cap.code, card: give ?? undefined } },
            { key: 'wet', label: 'Подмочить Заряды', a: { type: 'mehanika', what: 'wet', seat: cap.code, card: give ?? undefined } },
            { key: 'home', label: 'Вернуться к союзнику', a: { type: 'mehanika', what: 'home', seat: cap.code } },
          ]
        : enemies.map((x) => ({ key: `board-${x.code}`, label: `На ${nick(data, x.code)}`, a: { type: 'mehanika', what: 'board', seat: cap.code, target: x.code } as Do }));
  const own = all.filter((x) => mine && seats.includes(x.a.seat)).map((x) => ({ ...x, why: mehRefusal(ctx, x.a) }));
  return (
    <Sheet
      title="Безбилетник"
      testid="stow-sheet"
      onClose={onClose}
      foot={
        own.length > 0 ? (
          <div className="leg-actions">
            {own.map((x) => (
              <OakButton key={x.key} b={{ key: x.key, label: x.label, primary: true, disabled: x.why, onClick: () => onAct(x.a), testid: `stow-${x.key}` }} className="primary" />
            ))}
          </div>
        ) : undefined
      }
    >
      <div className="leg-body">
        {foe ? (
          <p>Капитан корабля {nick(data, stow.captain)} прячется на корабле {nick(data, stow.on)}. Каждый свой ход он подменяет карту в вашей руке или мочит Заряды. Поймать его — одна карта из лимита Команды этого корабля.</p>
        ) : aboard ? (
          <p>Капитан на корабле {nick(data, stow.on)}. Раз в ход отдайте одну свою карту: <b>подменить</b> — увидеть руку врага и взять из неё любую; <b>подмочить</b> — этот корабль в свой следующий ход стреляет без Зарядов.</p>
        ) : (
          <p>Капитан утонувшего корабля может перебраться к врагу и сразу сделать там одно дело. Пока он там, за союзника он не играет ни карт, ни Реакций. Враг может его поймать.</p>
        )}
        {aboard && cap && mine && !s.turn.captainPlayed.includes(cap.code) && (
          <>
            <p><b>Какую карту отдать?</b></p>
            <div className="leg-give">
              {cap.hand.map((c) => (
                <HandCard key={c} data={data} code={c} plan={false} off={null} chosen={give === c} onClick={() => setGive(give === c ? null : c)} />
              ))}
            </div>
          </>
        )}
        {own.length > 0 && own.every((x) => x.why) && <p className="why">{own[0].why}</p>}
      </div>
    </Sheet>
  );
}
