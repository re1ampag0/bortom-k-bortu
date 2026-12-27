// «Фичи онлайн 2», item 5: «Матч ботов» for a show — ?show (seed 29), ?show=224, ?show=271. The table is the usual
// one (Game), the bots play at the slow speed unless the address names another; over the table a ribbon with the key
// moments (src/engine/showMatch.ts) as they happen, then the victory sheet with the moments and the team lines.
// The ribbon takes no press: the table stays usable (the log, the cards).
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { momentsPlayed, showSetup } from '../../engine/showMatch';
import { teamReport, type Moment } from '../../engine/teamPlay';
import type { GameData } from '../../engine/types';
import { LocalGame } from '../../net/local';
import { Game } from '../game/Game';
import './show.css';

/** How long a caption stays (ms); a newer one replaces it at once. */
const HOLD = 5200;
/** The report replays the record: not more often than this while the game goes on. */
const EVERY = 400;

export default function ShowMatch({ data, seed, onExit }: { data: GameData; seed: number; onExit: () => void }) {
  // the slow speed of the bots unless the address names one (Game reads «?speed=»; the player's setting is kept)
  useState(() => {
    const url = new URL(location.href);
    if (!url.searchParams.has('speed')) {
      url.searchParams.set('speed', 'slow');
      history.replaceState(null, '', url);
    }
    return 0;
  });
  const [game, setGame] = useState(() => new LocalGame(data, showSetup(seed)));
  const [round, setRound] = useState(0);
  const version = useSyncExternalStore(
    useCallback((cb: () => void) => game.subscribe(cb), [game]),
    () => game.version,
  );
  const [shown, setShown] = useState<Moment[]>([]);
  const [now, setNow] = useState<Moment | null>(null);
  // the head of the show alone for the first seconds, then with each caption
  const [intro, setIntro] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setIntro(false), HOLD);
    return () => clearTimeout(t);
  }, []);
  const last = useRef(0);
  const seen = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const over = !!game.state.winner;
  useEffect(() => {
    const run = () => {
      last.current = Date.now();
      const report = teamReport(data, game.setup, game.actions);
      const done = momentsPlayed(report, game.actions.length);
      if (done.length === seen.current) return;
      seen.current = done.length;
      setShown(done);
      setNow(done[done.length - 1] ?? null);
    };
    const wait = over ? 0 : Math.max(0, EVERY - (Date.now() - last.current));
    const t = setTimeout(run, wait);
    return () => clearTimeout(t);
  }, [version, over, data, game]);
  useEffect(() => {
    if (!now) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setNow(null), HOLD);
    return () => void (timer.current && clearTimeout(timer.current));
  }, [now]);
  return (
    <div className="show-match" data-testid="show-match" data-seed={seed}>
      <Game
        key={round}
        game={game}
        onExit={onExit}
        onRestart={() => {
          seen.current = 0;
          setShown([]);
          setNow(null);
          setGame(new LocalGame(data, showSetup(seed)));
          setRound(round + 1);
        }}
      />
      <div className={`show-ribbon${over ? ' over' : ''}`} aria-live="polite" data-testid="show-captions" data-count={shown.length}>
        {(intro || now) && (
          <span className="show-caption" key={now ? `${now.action}-${now.kind}` : 'intro'} data-testid={now ? 'show-caption' : 'show-intro'} data-kind={now?.kind}>
            <small className="show-head">Показ · матч ботов · партия {seed}</small>
            <span data-testid="show-text">{now ? now.text : 'Четыре бота, открытые руки. Ключевые моменты — здесь'}</span>
          </span>
        )}
      </div>
    </div>
  );
}
