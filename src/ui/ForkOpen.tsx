// A friend's link «А если бы?» («#razvilka=…», src/net/forkLink.ts): what happened then, and who you play for. A link made by
// «Играть отсюда» of a room names the team («&za=…») and opens the table at once. Its own chunk.
import { useEffect, useState } from 'react';
import type { MatchRecord } from '../engine/match';
import type { GameState } from '../engine/state';
import type { GameData } from '../engine/types';
import { forkBoard, forkLines, type ForkSeat } from '../engine/whatIf';
import { readFork, seatFork } from '../net/forkLink';
import { LocalGame } from '../net/local';
import { dataFor } from './data';
import { SeatChoice } from './game/sayt/Fork';

const ZA: Record<string, ForkSeat> = { piraty: 'ПИРАТЫ', kompaniya: 'КОМПАНИЯ', dvoe: 'both' };

export default function ForkOpen({ data, hash, onPlay, onBack }: { data: GameData; hash: string; onPlay: (record: MatchRecord) => void; onBack: () => void }) {
  const [found, setFound] = useState<{ record: Awaited<ReturnType<typeof readFork>>; state: GameState } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    readFork(data, hash).then(
      (record) => {
        if (!live) return;
        const seat = ZA[/&za=(\w+)/.exec(hash)?.[1] ?? ''];
        if (seat) onPlay(seatFork(record, seat));
        else setFound({ record, state: LocalGame.fromRecord(dataFor(record.setup, data), record).state });
      },
      (e: unknown) => live && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, hash]);
  if (!found && !error) return null;
  return (
    <main className="page fork-page" data-testid="fork-open">
      <h1>А если бы?</h1>
      {error ? (
        <p data-testid="fork-error">{error}</p>
      ) : (
        <>
          <p>Вам бросили вызов: доиграйте чужую партию с этого места и попробуйте повернуть её иначе.</p>
          <ul className="fork-lines">
            {[...forkLines(found!.record.setup.fork), forkBoard(data, found!.state)].map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <SeatChoice onSeat={(seat) => onPlay(seatFork(found!.record, seat))} />
        </>
      )}
      <button type="button" className="btn" onClick={onBack}>
        В главное меню
      </button>
    </main>
  );
}
