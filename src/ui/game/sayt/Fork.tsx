// «А если бы?» (proba «sayt», src/engine/whatIf.ts): «Играть отсюда» of the replay, the end of a fork on the victory sheet
// and the page of a friend's link. The table of a fork is the usual one.
import { useEffect, useState } from 'react';
import type { MatchRecord, MatchSetup } from '../../../engine/match';
import type { Action, GameState } from '../../../engine/state';
import type { GameData } from '../../../engine/types';
import { forkBoard, forkLines, forkRecord, forkVerdict, type Fork, type ForkSeat } from '../../../engine/whatIf';
import { forkHash, seatFork } from '../../../net/forkLink';
import { copyText } from '../../copyText';
import { Sheet } from '../../Sheet';
import './sayt.css';

export const SEATS: [ForkSeat, string, string][] = [
  ['ПИРАТЫ', 'За Пиратов', 'против ботов'],
  ['КОМПАНИЯ', 'За Компанию', 'против ботов'],
  ['both', 'Вдвоём', 'на одном экране'],
];

/** Three big choices: a team against the bots or both teams on this device. */
export function SeatChoice({ onSeat, href }: { onSeat?: (seat: ForkSeat) => void; href?: (seat: ForkSeat) => string }) {
  return (
    <div className="fork-seats">
      {SEATS.map(([seat, name, note]) =>
        onSeat ? (
          <button key={seat} type="button" className="btn" data-testid={`fork-seat-${seat === 'both' ? 'both' : seat === 'ПИРАТЫ' ? 'pirates' : 'company'}`} onClick={() => onSeat(seat)}>
            <b>{name}</b>
            <small>{note}</small>
          </button>
        ) : (
          <a key={seat} className="btn" href={href!(seat)} target="_blank" rel="noreferrer" data-testid={`fork-seat-${seat === 'both' ? 'both' : seat === 'ПИРАТЫ' ? 'pirates' : 'company'}`}>
            <b>{name}</b>
            <small>{note}, в новой вкладке</small>
          </a>
        ),
      )}
    </div>
  );
}

const pageUrl = (hash: string) => `${location.origin}${location.pathname}${hash}`;

/** The link of a fork, packed in the background; undefined — being packed, null — there can be none. */
function useForkUrl(data: GameData, record: MatchRecord | null): string | null | undefined {
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    setUrl(undefined);
    if (record) void forkHash(data, record).then((h) => live && setUrl(h && pageUrl(h)), () => live && setUrl(null));
    return () => {
      live = false;
    };
  }, [data, record]);
  return url;
}

function CopyLink({ url, label }: { url: string | null | undefined; label: string }) {
  const [done, setDone] = useState<boolean | null>(null);
  if (url === null) return <small className="fork-note">Ссылка для этой партии не получится: играть можно только здесь.</small>;
  return (
    <button type="button" className="btn small" disabled={!url} data-testid="fork-copy" data-url={url} onClick={() => void copyText(url!).then(setDone)}>
      {done ? 'Ссылка скопирована' : done === false ? 'Не вышло скопировать' : label}
    </button>
  );
}

/** «Играть отсюда» of one step of the replay. Without `onFork` (a room, a show) the fork opens in a new tab. */
export function ForkSheet({ data, source, n, state, onFork, onClose }: { data: GameData; source: { setup: MatchSetup; actions: Action[] }; n: number; state: GameState; onFork?: (record: MatchRecord) => void; onClose: () => void }) {
  const [record] = useState(() => forkRecord(data, source, n, 'both'));
  const url = useForkUrl(data, record);
  if (!record) return null;
  return (
    <Sheet title="А если бы?" onClose={onClose} testid="fork-sheet" className="fork-sheet">
      <p>Партия пойдёт с этого места заново: те же карты и море, а решаете теперь вы.</p>
      <ForkLines lines={[...forkLines(record.setup.fork!), forkBoard(data, state)]} />
      {onFork ? <SeatChoice onSeat={(seat) => onFork(seatFork(record, seat))} /> : url ? <SeatChoice href={(seat) => `${url}&za=${seat === 'both' ? 'dvoe' : seat === 'ПИРАТЫ' ? 'piraty' : 'kompaniya'}`} /> : url === null ? <p>Развилку этой партии не открыть в новой вкладке.</p> : null}
      <CopyLink url={url} label="Скопировать ссылку: пусть попробует друг" />
    </Sheet>
  );
}

function ForkLines({ lines }: { lines: string[] }) {
  return (
    <ul className="fork-lines" data-testid="fork-lines">
      {lines.map((x) => (
        <li key={x}>{x}</li>
      ))}
    </ul>
  );
}

/** The end of a fork on the victory sheet: «Тогда» and «Теперь», once more, the challenge. */
export function ForkResult({ data, fork, record, state, onFork }: { data: GameData; fork: Fork; record: { setup: MatchSetup; actions: Action[] }; state: GameState; onFork?: (record: MatchRecord) => void }) {
  const [start] = useState<MatchRecord>(() => ({ format: 'bortom-k-bortu/match', version: 1, dataVersion: data.version, setup: record.setup, actions: record.actions.slice(0, fork.n) }));
  const url = useForkUrl(data, start);
  return (
    <section className="fork-result" data-testid="fork-result">
      <b>{forkVerdict(fork, state.winner!)}</b>
      <ForkLines lines={forkLines(fork, { winner: state.winner!, round: state.round })} />
      <div className="fork-row">
        {onFork && (
          <button type="button" className="btn small" data-testid="fork-again" onClick={() => onFork(start)}>
            Ещё раз отсюда
          </button>
        )}
        <CopyLink url={url} label="Бросить вызов другу" />
      </div>
    </section>
  );
}
