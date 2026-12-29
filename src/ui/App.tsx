// Screens: start → preparation → secret placement → the table → the end of the game; the card catalog from the start.
import { lazy, Suspense, useEffect, useState } from 'react';
import type { MatchRecord, MatchSetup } from '../engine/match';
import type { Side } from '../engine/types';
import { LocalGame } from '../net/local';
import { showSeedOf } from '../engine/showMatch';
// The CSS of the lazy screens stays in the main CSS, at the place their modules had before they became lazy: the order of
// the rules (who wins a tie) is the same as before, and the table does not repaint when its chunk arrives. The list is the
// order Rollup gives the CSS of App's tree without React.lazy; a new CSS file under the table, the lobby, the placement or
// the catalog goes here too, else it lands in a lazy chunk after index.css.
import './look/tokens.css';
import './look/screens-v3.css';
import './look/helper-v3.css';
import './menus/menus.css';
import './menus/menus-fix2.css';
import './menus/menus-fix3.css';
import './menus/layout.css';
import './game/signals.css';
import './game/v3/table-v3.css';
import './game/ship-window/ship-window.css';
import './game/scene-window/fonts.css';
import './game/scene-window/scene.css';
import './game/weather-window/weather-window.css';
import './settings/settings-v3.css';
import './game/play-sheet.css';
import './game/decision-sheet.css';
import './game/fx/fx.css';
import './game/turn-steps.css';
import './game/perf/perf.css';
import './seamap/chart.css';
import './seamap/chart-v3.css';
import './start/prep-more.css';
import './game/fx/menuSea/liveSea.css';
import './start/start-v3.css';
import './game/sayt/sayt.css';
import './game/sayt/log-line.css';
import './game/sayt/legend-strip.css';
import { dataFor, loaded } from './data';
import { normalizeCode } from '../net/protocol';
import { seedFrom, urlProby, urlSeaMap, urlSeedText } from './seed';
import { Prep, type StartRequest } from './start/Prep';
import { Start, type Mode } from './start/Start';
import { loadSettings, storeSave } from './storage';
import { lessonFromUrl, lessonSetup } from './tutorial/lesson';

/**
 * «?fxScene=<id>»: a scene of the animation reference on the table (FxScene.tsx), for checks. Only in the dev and e2e
 * builds: in the build for GitHub Pages the condition is false and the module is not in it.
 */
const FxScene = import.meta.env.DEV || import.meta.env.MODE === 'e2e' ? lazy(() => import('./game/fx/FxScene')) : null;
const fxSceneId = FxScene ? new URLSearchParams(location.search).get('fxScene') : null;

/** «Админка»: its own chunk, loaded only when opened (the link at the bottom of the start screen or «?admin»). */
const Admin = lazy(() => import('./admin/Admin'));
const adminInUrl = () => new URLSearchParams(location.search).has('admin');
/** Window «Поле и мир»: the sea map demo, its own chunk, opened by «?seaMap» (docs/rules-2/sea-map.md). */
const SeaMapDemo = lazy(() => import('./seamap/SeaMapDemo'));
const seaMapInUrl = () => new URLSearchParams(location.search).has('seaMap');
/** Window «Фичи онлайн 2»: «Помощник за столом» — the phone leads a cardboard game; «?helper», its own chunk, offline. */
const TableHelper = lazy(() => import('./helper/TableHelper'));
const helperInUrl = () => new URLSearchParams(location.search).has('helper');
/** Window «Фичи онлайн 2»: «Обучение первой партией» — «?tutorial=1» (the first game), «?tutorial=sea» (the sea map). */
const Coach = lazy(() => import('./tutorial/Coach'));
const lesson = lessonFromUrl();
/** Window «Фичи онлайн 2»: «Матч ботов» for a show with the captions of the key moments — «?show», «?show=224». */
const ShowMatch = lazy(() => import('./helper/ShowMatch'));
/** «Витрина для экзамена»: a laid-out table of the show, its own chunk, offline. «?pokaz» — the host's sheet, «?vitrina» — the second version. */
const ExamShow = lazy(() => import('./helper/ExamShow'));
const examInUrl = () => {
  const p = new URLSearchParams(location.search);
  return p.has('pokaz') ? 'pokaz' : p.has('vitrina') ? 'exam' : null;
};
/**
 * The table, the placement, the network screen and the card collection: their own chunks, so the first screen (the menu)
 * loads only what it shows. A screen comes from the cache on the next visit.
 */
const Game = lazy(() => import('./game/Game').then((m) => ({ default: m.Game })));
const Placement = lazy(() => import('./game/Placement').then((m) => ({ default: m.Placement })));
const NetScreen = lazy(() => import('./net/Lobby').then((m) => ({ default: m.NetScreen })));
/** «А если бы?» of a friend's link (proba «sayt»): «#razvilka=…». */
const ForkOpen = lazy(() => import('./ForkOpen'));
const forkInUrl = () => location.hash.startsWith('#razvilka=');
const dropHash = () => {
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
};
/** A table for each game: a fork has the seed of the game it was taken from. */
const tableKeys = new WeakMap<LocalGame, number>();
let tables = 0;
function tableKey(game: LocalGame): number {
  let k = tableKeys.get(game);
  if (k === undefined) tableKeys.set(game, (k = ++tables));
  return k;
}
const Catalog = lazy(() => import('./Catalog').then((m) => ({ default: m.Catalog })));
/** After the menu has loaded, fetch the table and the lobby in the background: the first «Начать» opens without a wait. */
if (typeof window !== 'undefined') {
  const warm = () => {
    void import('./game/Game');
    void import('./net/Lobby');
  };
  if (document.readyState === 'complete') setTimeout(warm, 800);
  else window.addEventListener('load', () => setTimeout(warm, 800), { once: true });
}
/** The room code from «?room=ABCDE» (the same as roomFromUrl in net/Lobby.tsx, here so the menu does not load the lobby). */
const roomFromUrl = () => normalizeCode(new URLSearchParams(location.search).get('room') ?? '');

/** The table of a lesson at once (no setup, no placement: the ships stand as lessonSetup says). */
function lessonScreen(l: NonNullable<typeof lesson>, base: Parameters<typeof dataFor>[1]): Screen {
  const setup = lessonSetup(l);
  return { k: 'game', game: new LocalGame(dataFor(setup, base), setup) };
}

type Screen =
  | { k: 'setup' }
  | { k: 'prep'; mode: Mode }
  | { k: 'cards' }
  | { k: 'net' }
  | { k: 'admin' }
  | { k: 'seaMap' }
  | { k: 'fork' }
  | { k: 'placement'; setup: MatchSetup; note: string }
  | { k: 'game'; game: LocalGame };

export function App() {
  // A link to a room («…?room=ABCDE») opens the network screen at once.
  const [screen, setScreen] = useState<Screen>(() => (forkInUrl() ? { k: 'fork' } : roomFromUrl() ? { k: 'net' } : adminInUrl() ? { k: 'admin' } : seaMapInUrl() ? { k: 'seaMap' } : lesson && loaded.error === null ? lessonScreen(lesson, loaded.data) : { k: 'setup' }));
  // The game of the lesson: the coach stands over it only (a new game from its end is an ordinary one).
  const [lessonGame] = useState(() => (screen.k === 'game' ? screen.game : null));
  // a friend's link put into a tab that is open already
  useEffect(() => {
    const open = () => forkInUrl() && location.reload();
    window.addEventListener('hashchange', open);
    return () => window.removeEventListener('hashchange', open);
  }, []);
  if (loaded.error !== null) {
    return (
      <main className="page">
        <h1>Бортом к борту</h1>
        <pre className="error">{loaded.error}</pre>
      </main>
    );
  }
  const data = loaded.data;
  if (helperInUrl()) {
    return (
      <Suspense fallback={null}>
        <TableHelper data={data} onBack={() => location.assign(location.pathname)} />
      </Suspense>
    );
  }
  const exam = examInUrl();
  if (exam) {
    return (
      <Suspense fallback={null}>
        <ExamShow data={data} layout={exam} onExit={() => location.assign(location.pathname)} />
      </Suspense>
    );
  }
  const showSeed = showSeedOf(location.search);
  if (showSeed !== null) {
    return (
      <Suspense fallback={null}>
        <ShowMatch data={data} seed={showSeed} onExit={() => location.assign(location.pathname)} />
      </Suspense>
    );
  }
  if (FxScene && fxSceneId) {
    return (
      <Suspense fallback={null}>
        <FxScene id={fxSceneId} data={data} />
      </Suspense>
    );
  }

  const startGame = (setup: MatchSetup) => {
    const game = new LocalGame(dataFor(setup, data), setup);
    storeSave(game.record());
    setScreen({ k: 'game', game });
  };
  const start = (req: StartRequest) => {
    const humans = (['ПИРАТЫ', 'КОМПАНИЯ'] as Side[]).filter((side) => req.setup.players[side] === 'human');
    if (humans.length === 0) startGame(req.setup);
    else setScreen({ k: 'placement', setup: req.setup, note: req.note });
  };
  // A broken preset in the file throws here: «Загрузить партию» shows the problem.
  const resume = (record: MatchRecord) => setScreen({ k: 'game', game: LocalGame.fromRecord(dataFor(record.setup, data), record) });

  return <Suspense fallback={null}>{screenView()}</Suspense>;

  function screenView() {
  switch (screen.k) {
    case 'setup':
      return (
        <Start
          data={data}
          onMode={(mode) => setScreen({ k: 'prep', mode })}
          onMatch={() => {
            const seaMap = urlSeaMap();
            const proby = urlProby() ?? [];
            const game = { seed: seedFrom(urlSeedText()), variant: 'standard' as const, ...(seaMap ? { seaMap } : {}), ...(proby.length > 0 ? { proby } : {}) };
            startGame({ game, players: { ПИРАТЫ: 'bot', КОМПАНИЯ: 'bot' }, openHands: true, hints: loadSettings().hints ?? false });
          }}
          onResume={resume}
          onCards={() => setScreen({ k: 'cards' })}
          onNet={() => setScreen({ k: 'net' })}
          onAdmin={() => setScreen({ k: 'admin' })}
        />
      );
    case 'prep':
      return <Prep data={data} mode={screen.mode} onStart={start} onResume={resume} onBack={() => setScreen({ k: 'setup' })} />;
    case 'net':
      return (
        <NetScreen
          data={data}
          onBack={() => {
            if (roomFromUrl()) history.replaceState(null, '', location.pathname);
            setScreen({ k: 'setup' });
          }}
        />
      );
    case 'admin':
      return (
        <Suspense fallback={null}>
          <Admin
            onBack={() => {
              if (adminInUrl()) history.replaceState(null, '', location.pathname);
              setScreen({ k: 'setup' });
            }}
          />
        </Suspense>
      );
    case 'seaMap':
      return (
        <Suspense fallback={null}>
          <SeaMapDemo
            onBack={() => {
              if (seaMapInUrl()) history.replaceState(null, '', location.pathname);
              setScreen({ k: 'setup' });
            }}
          />
        </Suspense>
      );
    case 'fork':
      return (
        <ForkOpen
          data={data}
          hash={location.hash}
          // the link stays in the address: a reload opens the fork again (it is not saved, not to touch the person's own game)
          onPlay={resume}
          onBack={() => {
            dropHash();
            setScreen({ k: 'setup' });
          }}
        />
      );
    case 'cards':
      return <Catalog data={data} onBack={() => setScreen({ k: 'setup' })} />;
    case 'placement':
      return (
        <Placement
          data={data}
          setup={screen.setup}
          note={screen.note}
          onDone={startGame}
          onBack={() => setScreen({ k: 'setup' })}
        />
      );
    case 'game':
      return (
        <>
          <Game
            key={tableKey(screen.game)}
            onFork={resume}
            game={screen.game}
            onExit={() => {
              if (lesson) history.replaceState(null, '', location.pathname);
              dropHash();
              setScreen({ k: 'setup' });
            }}
            onRestart={(setup) => {
              dropHash();
              start({ setup, note: '' });
            }}
          />
          {lesson && screen.game === lessonGame && <Coach game={screen.game} lesson={lesson} />}
        </>
      );
  }
  }
}
