// «Сигналы за столом» on the table of a network game — the minimal view (the logic is src/net/signals.ts and the
// server): a button «Сигнал» with the phrases, a phrase with a target asks for a ship; the signals of the others come as
// a short line for a few seconds. The design of the new table builds its own view on NetGame.signal / NetGame.signals.
import { useEffect, useRef, useState } from 'react';
import { aliveShips, otherSide, shipData } from '../../engine/state';
import type { GameData } from '../../engine/types';
import { SIGNALS, SIGNAL_KINDS, signalText, type Signal, type SignalKind } from '../../net/signals';
import type { NetGame } from '../../net/ws';
import './signals.css';

/** A signal stays on the screen this long. */
const SHOW_MS = 6000;

export function SignalBar({ net, data, mySeats }: { net: NetGame; data: GameData; mySeats: string[] }) {
  const [open, setOpen] = useState(false);
  const [aim, setAim] = useState<SignalKind | null>(null);
  const [shown, setShown] = useState<{ signal: Signal; until: number }[]>([]);
  const seen = useRef<number | null>(null);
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
  };
  const pick = (kind: SignalKind) => (SIGNALS[kind].target ? setAim(kind) : send(kind));
  const targets = aim ? aliveShips(s, SIGNALS[aim].target === 'enemy' ? otherSide(side) : side) : [];

  return (
    <div className="signal-bar" data-testid="signal-bar">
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
        {open ? 'Закрыть' : 'Сигнал'}
      </button>
    </div>
  );
}
