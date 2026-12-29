// The contract between the engine and a screen (docs/tasks/novyy-boy.md): the new screen is made apart from the engine,
// so a change of what the engine gives out must be seen before it breaks the screen. The first test compares the types
// with tests/fixtures/engine-contract.txt, the second one — real games of the bots with the same types.
import { expect, it } from 'vitest';
import type { GameEvent } from '../src/engine/state';
import { PROBY } from '../src/engine/proby';
import { SEA_MAPS } from '../src/engine/seaMaps';
import { seaGameRedesign } from '../src/engine/seaPlay';
import { playGame } from '../src/engine/sim/sim';
import { contract, made, variants, words, type Part, type Shape } from './engine-contract';
import { data } from './helpers';

const PARTS: Part[] = [
  { title: 'События: что произошло', take: [{ file: 'state.ts', names: ['GameEvent'] }] },
  { title: 'Действия: что можно сделать', take: [{ file: 'state.ts', names: ['Action'] }] },
  { title: 'Чего движок ждёт и что видно на столе', take: [{ file: 'state.ts', names: ['Pending', 'GameState', 'L3Pirates', 'L3Company'] }] },
  {
    title: 'Партия',
    take: [
      { file: 'engine.ts', all: true },
      { file: 'view.ts', all: true },
      { file: 'match.ts', all: true },
      { file: 'log.ts', names: ['describe', 'turnSummary', 'cardsWord', 'powderWord', 'sideGenitive'] },
    ],
  },
  {
    title: 'Подсказки',
    take: ['hints.ts', 'turnSteps.ts', 'comfort.ts', 'movePreview.ts', 'regroupPreview.ts', 'explain.ts', 'legendNow.ts'].map((file) => ({ file, all: true as const })),
  },
];
/** Data of the cards and the switches of the proby: named, not opened. The proby come and go, a screen does not read them. */
const CLOSED = ['GameData', 'Redesign'];

/** Seen 30 times and more in the 40 games below: whatever the bots learn, a match cannot do without them. */
const USUAL = [
  'roundStarted', 'seaRevealed', 'turnStarted', 'turnEnded', 'powderGained', 'powderSpent', 'powderLost', 'drew', 'discarded', 'sold', 'planned',
  'volley', 'hit', 'damage', 'volleyCancelled', 'windowOpened', 'reaction', 'noReaction', 'cardPlayed', 'cardResolved', 'legendPlayed', 'restored',
  'fireAdded', 'fireDamage', 'fireOut', 'seaEffect', 'swapped', 'soulsGained', 'soulsUsed', 'heart', 'dived', 'surfaced', 'flagSet', 'sunk', 'gameOver',
];

/** What the types leave as any text, though a screen knows it by the word. */
const inWords = () =>
  [
    '# Слова, по которым экран узнаёт событие',
    `seaEffect.key из карт моря = ${[...new Set(data.sea.flatMap((c) => c.key ?? []))].sort().join(', ')}`,
    `seaEffect.key ещё = ${words('seaEffect', 'key').join(', ')}`,
    `teamFx.what = ${words('teamFx', 'what').join(', ')}`,
    `legend3fx.what = ${words('legend3fx', 'what').join(', ')}`,
    '',
  ].join('\n');

it('the engine gives out what the screens are made for', async () => {
  await expect(
    contract(PARTS, CLOSED) + '\n' + inWords(),
    'Изменилось то, что движок отдаёт экрану. Строка пропала или стала другой — новый экран (public/novyy-boy/) может сломаться: предупредите того, кто его делает. ' +
      'Строка только добавилась — старое цело. Если так и задумано: npx vitest run tests/engine-contract.test.ts -u, и tests/fixtures/engine-contract.txt — в тот же коммит',
  ).toMatchFileSnapshot('fixtures/engine-contract.txt');
});

it('real games give only the events and take only the actions of the contract, with their fields', () => {
  const events = variants('state.ts', 'GameEvent');
  const actions = variants('state.ts', 'Action');
  const wrong = new Set<string>();
  const seen = new Set<string>();
  const check = (what: string, known: Map<string, Shape>, x: { type: string }) => {
    const shape = known.get(x.type);
    if (!shape) return void wrong.add(`${what} ${x.type}: нет в договоре`);
    const fields = Object.entries(x).flatMap(([k, v]) => (v === undefined ? [] : [k]));
    for (const f of fields) if (!shape.required.includes(f) && !shape.optional.includes(f)) wrong.add(`${what} ${x.type}: лишнее поле ${f}`);
    for (const f of shape.required) if (!fields.includes(f)) wrong.add(`${what} ${x.type}: нет поля ${f}`);
  };
  const onEvents = (_: unknown, action: { type: string } | null, list: GameEvent[]) => {
    if (action) check('действие', actions, action);
    for (const e of list) {
      seen.add(e.type);
      check('событие', events, e);
    }
  };
  for (let seed = 1; seed <= 40; seed++) playGame(data, seed, 'standard', undefined, { onEvents });
  for (const p of PROBY) for (let seed = 1; seed <= 5; seed++) playGame(data, seed, 'standard', undefined, { onEvents, proby: [p.id] });
  for (const map of Object.keys(SEA_MAPS)) for (let seed = 1; seed <= 2; seed++) playGame(data, seed, 'standard', undefined, { onEvents, redesign: seaGameRedesign(map), proby: ['pole'] });
  expect([...wrong]).toEqual([]);
  expect([...USUAL, 'seaMoved', 'seaTurned'].filter((type) => !seen.has(type)), 'движок больше не присылает').toEqual([]);
  // the rare ones: somewhere in the engine each is still made; «botWhy» is added after it, by the game that drives the bot
  const everMade = made();
  expect([...events.keys()].filter((type) => !everMade.has(type)), 'движок больше не присылает').toEqual(['botWhy']);
}, 60_000);
