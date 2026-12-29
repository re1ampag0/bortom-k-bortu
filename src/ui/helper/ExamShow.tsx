// «Витрина для экзамена» (?vitrina): the table of the show on 21.01 laid out beforehand (src/engine/showcase.ts), both teams at
// this screen, open hands, larger text for a projector, «Сначала» always at hand. The page keeps its files on the device, so
// the show goes on without the internet; the line beside the button says when that is so. «?pokaz» is the same screen with
// the table of the host's printed sheet (docs/deliverables/pokaz-yanvar.md).
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { showcaseSetup, type LayoutId } from '../../engine/showcase';
import type { GameData } from '../../engine/types';
import { LocalGame } from '../../net/local';
import { keepOffline, type Offline } from '../../net/offline';
import { Game } from '../game/Game';
import './exam-show.css';

/** «Точно сначала?» waits this long (ms). */
const ASK = 4000;

export default function ExamShow({ data, layout, onExit }: { data: GameData; layout: LayoutId; onExit: () => void }) {
  const [round, setRound] = useState(0);
  const [game, setGame] = useState(() => new LocalGame(data, showcaseSetup(layout)));
  const [ask, setAsk] = useState(false);
  const [offline, setOffline] = useState<Offline>(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    let on = true;
    void keepOffline((x) => on && setOffline(x));
    return () => {
      on = false;
    };
  }, []);
  useEffect(() => {
    document.body.classList.add('exam-show');
    return () => document.body.classList.remove('exam-show');
  }, []);
  const played = useSyncExternalStore((f) => game.subscribe(f), () => game.actions.length > 0);
  const restart = () => {
    clearTimeout(timer.current);
    setAsk(false);
    setGame(new LocalGame(data, showcaseSetup(layout)));
    setRound((n) => n + 1);
  };
  const press = () => {
    // nothing has been played yet: nothing to lose, no question
    if (ask || !played) return restart();
    setAsk(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAsk(false), ASK);
  };
  const bar = (
    <div className="exam-bar" data-testid="exam-bar" data-offline={offline} data-played={played || undefined}>
      <button className="btn exam-again" data-testid="exam-again" onClick={press}>
        {ask ? 'Точно сначала?' : 'Сначала'}
      </button>
      <span className="exam-net">
        {offline === 'ready' ? 'Интернет не нужен' : offline === 'none' ? 'Без интернета не откроется' : `Готовлю показ без интернета: ${offline} %`}
      </span>
    </div>
  );
  return <Game key={round} game={game} onExit={onExit} onRestart={restart} seaNote={bar} />;
}
