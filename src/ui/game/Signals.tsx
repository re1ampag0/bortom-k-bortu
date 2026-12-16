// «Сигналы за столом» on the table of a network game — the minimal view (the logic is src/net/signals.ts and the
// server): a button «Сигнал» with the phrases, a phrase with a target asks for a ship; the signals of the others come as
// a short line for a few seconds. The design of the new table builds its own view on NetGame.signal / NetGame.signals.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { aliveShips, otherSide, shipData } from '../../engine/state';
import type { GameData } from '../../engine/types';
import { SIGNALS, SIGNAL_KINDS, signalText, type Signal, type SignalKind } from '../../net/signals';
import type { NetGame } from '../../net/ws';
import './signals.css';

/** A signal stays on the screen this long. */
const SHOW_MS = 6000;
/** «Отправлено» on the button after a signal is sent (R-13: the menu closed without a word). */
const SENT_MS = 2000;

/**
 * R-13 of the Reviewer (window «Фичи онлайн 2»): on a phone the button lay on the first card of the hand and on the
 * buttons of the bottom sheets, and above the hand a short phone has no free room (the Hold, «Перестроение», the
 * Volleys). It stands in the line over the hand now, between «Рука «…»» and «Колода · Сброс» (a label and a button
 * with room between them on 375–430 px): the place is measured, as the hand changes with the phone; signals.css hides it
 * under a sheet. A laptop keeps it by the cannon (signals.css).
 */
function usePhoneSpot(): { bottom: number; right: number } | null {
  const [spot, setSpot] = useState<{ bottom: number; right: number } | null>(null);
  useEffect(() => {
    const measure = () => {
      const head = document.querySelector('.game .hand-head')?.getBoundingClientRect();
      const deck = document.querySelector('.game .hand-head .deck-info')?.getBoundingClientRect();
      const next =
        head && deck && head.height > 0 && deck.width > 0
          ? { bottom: Math.round(window.innerHeight - (head.top + head.height / 2) - 14), right: Math.round(window.innerWidth - deck.left + 4) }
          : null;
      setSpot((old) => (old?.bottom === next?.bottom && old?.right === next?.right ? old : next));
    };
    measure();
    const t = setInterval(measure, 400);
    window.addEventListener('resize', measure);
    return () => {
      clearInterval(t);
      window.removeEventListener('resize', measure);
    };
  }, []);
  return spot;
}

export function SignalBar({ net, data, mySeats }: { net: NetGame; data: GameData; mySeats: string[] }) {
  const [open, setOpen] = useState(false);
  const [aim, setAim] = useState<SignalKind | null>(null);
  const [shown, setShown] = useState<{ signal: Signal; until: number }[]>([]);
  const seen = useRef<number | null>(null);
  const [sent, setSent] = useState(false);
  const spot = usePhoneSpot();
  useEffect(() => {
    if (!sent) return;
    const t = setTimeout(() => setSent(false), SENT_MS);
    return () => clearTimeout(t);
  }, [sent]);
  const s = net.state;
  const seat = mySeats.find((x) => !s.ships[x]?.sunk) ?? mySeats[0];

  // New signals since the table opened (old ones are not replayed after a reload).
  useEffect(() => {
    const last = net.signals.at(-1)?.n ?? 0;
    if (seen.current === null) {
      seen.current = last;
      return;
    }
    const fresh = net.signals.filter((x) => x.n > seen.current!);
    if (fresh.length === 0) return;
    seen.current = last;
    const until = Date.now() + SHOW_MS;
    setShown((old) => [...old.filter((x) => x.until > Date.now()), ...fresh.map((signal) => ({ signal, until }))].slice(-3));
  }, [net.signals]);

  useEffect(() => {
    if (shown.length === 0) return;
    const t = setTimeout(() => setShown((old) => old.filter((x) => x.until > Date.now())), SHOW_MS);
    return () => clearTimeout(t);
  }, [shown]);

  if (!seat || s.winner) return null;
  const side = s.ships[seat].side;
  const send = (kind: SignalKind, target: string | null = null) => {
    net.signal(seat, kind, target);
    setOpen(false);
    setAim(null);
    setSent(true);
  };
  const pick = (kind: SignalKind) => (SIGNALS[kind].target ? setAim(kind) : send(kind));
  const targets = aim ? aliveShips(s, SIGNALS[aim].target === 'enemy' ? otherSide(side) : side) : [];

  return (
    <div
      className="signal-bar"
      data-testid="signal-bar"
      data-spot={spot ? 'hand' : undefined}
      style={spot ? ({ '--signal-bottom': `${spot.bottom}px`, '--signal-right': `${spot.right}px` } as CSSProperties) : undefined}
    >
      {shown.length > 0 && (
        <ul className="signal-feed" data-testid="signal-feed" aria-live="polite">
          {shown.map(({ signal }) => (
            <li key={signal.n} className={s.ships[signal.from].side === side ? 'own' : 'enemy'}>
              {signalText(data, signal)}
            </li>
          ))}
        </ul>
      )}
      {open && (
        <div className="signal-menu" role="menu">
          {aim
            ? targets.map((x) => (
                <button key={x.code} type="button" role="menuitem" data-testid={`signal-target-${x.code}`} onClick={() => send(aim, x.code)}>
                  {SIGNALS[aim].text} → «{shipData(data, x.code).nick}»
                </button>
              ))
            : SIGNAL_KINDS.map((kind) => (
                <button key={kind} type="button" role="menuitem" data-testid={`signal-${kind}`} onClick={() => pick(kind)}>
                  {SIGNALS[kind].text}
                  {SIGNALS[kind].target ? '…' : ''}
                </button>
              ))}
        </div>
      )}
      <button
        type="button"
        className="signal-open"
        data-testid="signal-open"
        aria-expanded={open}
        title="Сказать союзнику — видят все за столом, как за настоящим столом"
        onClick={() => (open ? (setOpen(false), setAim(null)) : setOpen(true))}
      >
        {open ? 'Закрыть' : sent ? 'Отправлено' : 'Сигнал'}
      </button>
    </div>
  );
}
