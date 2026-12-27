// Окно «Анимации», вторая волна: сцены эталона для нового — морская карта, «Последний бой», Легенда команды.
// Как build-scenes.py, но прямо из движка: партии ботов с правилами-кандидатами (за флагами), из них — первое действие
// нужного вида; выстрела форта в партиях ботов нет — его даёт тот же движок из подготовленной позиции.
// Пишет maps.js (window.SEA_MAPS — карты моря для стола эталона) и scenes-wave2.js (дописывает window.SCENES).
// Запуск из корня: npx vite-node docs/mockups/anim/level1/build-wave2.ts
import raw from '../../../../data/game-data.json';
import { writeFileSync } from 'node:fs';
import { loadGameData } from '../../../../src/engine/data';
import { applyAction, createGame } from '../../../../src/engine/engine';
import { botAnswer, botTurn, newBotMemory, type BotFeedback } from '../../../../src/engine/ai/bot';
import { RuleError, type Action, type GameEvent, type GameState, type Redesign } from '../../../../src/engine/state';
import { eventsFor, HIDDEN } from '../../../../src/engine/view';
import { seaGameRedesign, seaMapOf } from '../../../../src/engine/seaPlay';
import { SEA_MAPS } from '../../../../src/engine/seaMaps';
import { mapOf } from '../../../../src/engine/seaMap';
import { FULL } from '../../../../scripts/battlefield-configs';

const data = loadGameData(raw as never);
const DIR = 'docs/mockups/anim/level1/';
const VIEW = { P: ['Ж', 'М'], C: ['И', 'Г'] } as const;
type Who = keyof typeof VIEW;

interface Step { a: Action; before: GameState; after: GameState; ev: Record<Who, GameEvent[]> }

/** A bot game as scripts/dump-fx-events.ts plays it. */
function play(seed: number, redesign: Redesign): Step[] {
  const mem = newBotMemory(seed ^ 0x2545f491);
  let state = createGame(data, { seed, variant: 'standard', redesign } as never).state;
  const steps: Step[] = [];
  const apply = (a: Action) => {
    const before = state;
    const r = applyAction(state, a, data);
    state = r.state;
    steps.push({ a, before, after: state, ev: { P: eventsFor(state, VIEW.P, r.events), C: eventsFor(state, VIEW.C, r.events) } });
  };
  const settle = () => {
    while (state.pending && !state.winner) {
      const p = state.pending as { kind: string; waiting?: string[] };
      apply(p.kind === 'reactions' && p.waiting && p.waiting.length === 0 ? ({ type: 'closeWindow' } as Action) : botAnswer(state, data, mem));
    }
  };
  settle();
  for (let guard = 0; !state.winner && guard < 400; guard++) {
    const turn = botTurn(state, data, mem.rng);
    let next = turn.next();
    while (!next.done && !state.winner) {
      let fb: BotFeedback;
      try { apply(next.value); fb = { state }; } catch (e) { if (!(e instanceof RuleError)) throw e; fb = { state, error: (e as Error).message }; }
      settle();
      fb.state = state;
      next = turn.next(fb);
    }
  }
  return steps;
}

/** The start of a scene: what the table shows before its first action (hands of the viewer open, others — counts). */
function startOf(s: GameState, who: Who, map: string | null) {
  const mine = VIEW[who] as readonly string[];
  return {
    round: s.round, active: s.active, sea: s.sea?.current ?? null,
    powder: Object.fromEntries(Object.entries(s.teams).map(([k, t]) => [k, t.powder])),
    ships: Object.fromEntries(Object.values(s.ships).map((x) => [x.code, {
      pos: x.pos, tracks: { ...x.tracks }, fires: x.fires, sunk: x.sunk, submerged: x.submerged, souls: x.souls, legend: x.legend,
      hand: mine.includes(x.code) ? x.hand.filter((c) => c !== HIDDEN) : x.hand.length,
    }])),
    handSeat: mine[0],
    ...(map ? { map, seaCells: structuredClone(s.seaCells ?? { fort: {}, loot: [] }) } : {}),
    ...(Object.values(s.ships).some((x) => x.burning) ? { burning: Object.values(s.ships).filter((x) => x.burning).map((x) => x.code) } : {}),
  };
}

interface Want { id: string; title: string; group: string; desc: string; rules: string; seeds: number[]; who: (st: Step) => Who | null; back?: (steps: Step[], i: number) => number }
const ruleSet = (spec: string): Redesign => {
  const [what, map] = spec.split(':');
  const sea = map ? seaGameRedesign(map) : undefined;
  return what === 'sea' ? sea! : what === 'full' ? { ...FULL } : { ...FULL, ...sea };
};
const mapId = (spec: string) => spec.split(':')[1] ?? null;
const ofType = (ev: GameEvent[], t: string) => ev.filter((e) => e.type === t);
const zoneType = (st: Step, z: number) => seaMapOf(st.before).cells[z]?.type;
/** The viewer: the team that did not act (the bots' move as the player sees it), else the given one. */
const watcher = (st: Step): Who => (st.before.active === 'ПИРАТЫ' ? 'C' : 'P');

const WANTS: Want[] = [
  { id: 'sm-move', group: 'Морская карта', title: 'Ход между зонами', desc: 'Карта у середины стола: фишка идёт по зонам, за кормой — след.', rules: 'sea:archipelago', seeds: range(6001, 40),
    who: (st) => st.a.type === 'bfMove' && st.ev.P.length === 1 && ofType(st.ev.P, 'seaMoved').some((e) => (e as { from: number; to: number }).from !== (e as { to: number }).to && zoneType(st, (e as { to: number }).to) === 'sea' && dist(st, e) >= 2) ? watcher(st) : null },
  { id: 'sm-reef', group: 'Морская карта', title: 'Риф', desc: 'Корабль входит в рифы: удар, щепа, −Корпус на планшете.', rules: 'sea:fort-strait', seeds: range(6101, 40),
    who: (st) => st.a.type === 'bfMove' && ofType(st.ev.P, 'seaMoved').length === 1 && ofType(st.ev.P, 'damage').length === 1 ? watcher(st) : null },
  { id: 'sm-shoal', group: 'Морская карта', title: 'Мель', desc: 'Корабль идёт на мель: песок поднимается, ход вязнет.', rules: 'sea:archipelago', seeds: range(6201, 40),
    who: (st) => st.a.type === 'bfMove' && ofType(st.ev.P, 'seaMoved').some((e) => zoneType(st, (e as { to: number }).to) === 'shoal') ? watcher(st) : null },
  { id: 'sm-current', group: 'Морская карта', title: 'Течение', desc: 'Конец хода: течение несёт корабли команды по стрелке.', rules: 'sea:open-sea', seeds: range(6301, 40),
    who: (st) => st.a.type === 'endTurn' && ofType(st.ev.P, 'seaMoved').length >= 1 && ofType(st.ev.P, 'roundStarted').length === 0 && ofType(st.ev.P, 'damage').length === 0 ? watcher(st) : null },
  { id: 'sm-fog', group: 'Морская карта', title: 'Туман', desc: 'Корабль уходит в туман: белая пелена, фишка бледнеет.', rules: 'sea:open-sea', seeds: range(6401, 60),
    who: (st) => st.a.type === 'bfMove' && ofType(st.ev.P, 'seaMoved').some((e) => zoneType(st, (e as { to: number }).to) === 'fog') ? watcher(st) : null },
  { id: 'sm-flag', group: 'Морская карта', title: 'Флаг над фортом', desc: 'Корабль поднимает флаг команды над фортом вместо Залпа.', rules: 'sea:fort-strait', seeds: range(6501, 30),
    who: (st) => st.a.type === 'seaFort' ? watcher(st) : null },
  { id: 'stand-burn', group: 'Последний бой', title: 'Горит с Корпусом 0', desc: 'Залп выбивает Корпус до 0 — корабль не тонет, а горит до конца хода своей команды.', rules: 'full', seeds: range(6601, 30),
    who: (st) => ofType(st.ev.P, 'burning').length === 1 && ofType(st.ev.P, 'hit').length === 1 ? (st.before.active === 'ПИРАТЫ' ? 'C' : 'P') : null,
    back: (steps, i) => { let k = i; while (k > 0 && !ofType(steps[k].ev.P, 'volley').length) k--; return k; } },
  { id: 'l3-board', group: 'Легенда команды', title: 'На абордаж всей командой', desc: 'Командная Легенда Пиратов: абордаж — урон по Команде врага.', rules: 'full', seeds: range(6701, 30),
    who: (st) => ofType(st.ev.P, 'legend3').some((e) => (e as { kind: string }).kind === 'boarding') && ofType(st.ev.P, 'legend3fx').length > 0 ? 'C' : null },
  { id: 'l3-depth', group: 'Легенда команды', title: 'Удар из глубины', desc: 'Командная Легенда Компании: корабль уходит в глубину и бьёт снизу.', rules: 'full', seeds: range(6801, 30),
    who: (st) => ofType(st.ev.P, 'legend3fx').some((e) => (e as { what: string }).what === 'depth') ? 'P' : null,
    back: (steps, i) => { let k = i; while (k > 0 && !ofType(steps[k].ev.P, 'volley').length && !ofType(steps[k].ev.P, 'legend3').length) k--; return k; } },
];

function range(a: number, n: number) { return Array.from({ length: n }, (_, i) => a + i); }
function dist(st: Step, e: GameEvent) { const m = seaMapOf(st.before); const x = e as { from: number; to: number }; return m.dist[x.from][x.to]; }

const scenes: unknown[] = [];
for (const w of WANTS) {
  let found = false;
  for (const seed of w.seeds) {
    const steps = play(seed, ruleSet(w.rules));
    for (let i = 0; i < steps.length && !found; i++) {
      const who = w.who(steps[i]);
      if (!who) continue;
      const k = w.back ? w.back(steps, i) : i;
      scenes.push({
        id: w.id, group: w.group, title: w.title, desc: w.desc, viewer: [...VIEW[who]],
        start: startOf(steps[k].before, who, mapId(w.rules)),
        actions: steps.slice(k, i + 1).map((s) => ({ a: s.a, ev: s.ev[who] })),
        source: `партия seed ${seed}, правила ${w.rules}, действия ${k + 1}–${i + 1}, глазами ${who === 'P' ? 'Пиратов' : 'Компании'}`,
      });
      found = true;
    }
    if (found) break;
  }
  if (!found) console.error(`нет сцены ${w.id}`);
}

// Выстрел форта: в партиях ботов форт не стреляет (флаг держат рядом). Позиция: форт у Пиратов, их корабли далеко,
// Компания у форта; конец хода Компании → новый раунд → форт бьёт. События — настоящего движка.
{
  const map = 'fort-strait';
  let s = createGame(data, { seed: 7001, variant: 'standard', redesign: seaGameRedesign(map), positions: { ПИРАТЫ: ['Ж', 'М'], КОМПАНИЯ: ['И', 'Г'] } } as never).state;
  const m = seaMapOf(s);
  const fort = m.cells.findIndex((c) => c.type === 'fort');
  const zone = (id: string) => m.cells.findIndex((c) => c.id === id);
  s = structuredClone(s);
  s.round = 3;
  s.seaCells = { fort: { [fort]: 'ПИРАТЫ' }, loot: [] };
  s.ships['Ж'].pos = zone('a'); s.ships['М'].pos = zone('i');
  s.ships['И'].pos = fort; s.ships['Г'].pos = zone('h');
  // the Company ends its turn, the Pirates have ended theirs: the round turns over
  s.active = 'КОМПАНИЯ';
  s.turn.first = false as never;
  const before = s;
  let events: GameEvent[] = [];
  let a: Action = { type: 'endTurn', side: 'КОМПАНИЯ' } as Action;
  try {
    const r = applyAction(s, a, data);
    events = r.events;
    s = r.state;
  } catch (e) { console.error('форт:', (e as Error).message); }
  const ev = eventsFor(s, VIEW.P, events);
  console.log('форт, события:', ev.map((e) => e.type + (e.type === 'seaEffect' ? `:${e.key}` : '') + (e.type === 'damage' ? `:${e.ship}` : '')).join(', '));
  if (ev.some((e) => e.type === 'seaEffect' && e.key === 'fort')) {
    scenes.push({ id: 'sm-fort', group: 'Морская карта', title: 'Выстрел форта', desc: 'Начало раунда: форт Пиратов бьёт по кораблю Компании у своих стен.', viewer: [...VIEW.P],
      start: startOf(before, 'P', map), actions: [{ a, ev }], source: 'позиция из движка (build-wave2.ts), seed 7001, форт у Пиратов, «И» под стенами' });
  } else console.error('форт не выстрелил');
}

// Обломки: на картах проекта их нет; событие loot — той же функцией движка на карте, где у зоны есть обломки.
{
  const map = 'archipelago';
  let s = createGame(data, { seed: 7101, variant: 'standard', redesign: seaGameRedesign(map), positions: { ПИРАТЫ: ['Ж', 'М'], КОМПАНИЯ: ['И', 'Г'] } } as never).state;
  const m = seaMapOf(s);
  const ship = s.ships['М'];
  const to = m.adj[ship.pos].find((z) => m.cells[z].type === 'sea')!;
  s = structuredClone(s);
  s.seaCells = { fort: {}, loot: [to] };
  const before = s;
  const a = { type: 'bfMove', side: 'ПИРАТЫ', ship: 'М', to } as Action;
  const r = applyAction(s, a, data);
  const ev = eventsFor(r.state, VIEW.C, r.events);
  console.log('обломки, события:', ev.map((e) => e.type + (e.type === 'seaEffect' ? `:${e.key}` : '')).join(', '));
  if (ev.some((e) => e.type === 'seaEffect' && e.key === 'loot')) {
    scenes.push({ id: 'sm-loot', group: 'Морская карта', title: 'Обломки', desc: 'Корабль подходит к обломкам: сундук открывается, бочонки Пороха летят в трюм.', viewer: [...VIEW.C],
      start: startOf(before, 'C', map), actions: [{ a, ev }], source: 'позиция из движка (build-wave2.ts), seed 7101, обломки в соседней зоне' });
  } else console.error('обломков нет');
}

// Сигналы союзнику (волна 3): не события движка — сцена интерфейса (ui) на столе из середины партии ботов. Сигналы —
// фразы src/net/signals.ts: «Бью сюда» и «Спасаем» с целью, «Согласен» и «Нужен Порох» без цели; соперник видит их тоже
// (RULES.md 5.1 — команда обсуждает вслух).
{
  const steps = play(6001, ruleSet('full'));
  const k = Math.min(steps.length - 1, 24);
  scenes.push({ id: 'signals', group: 'Сигналы', title: 'Сигналы союзнику', desc: 'Флажок с фразой у корабля говорящего; сигнал с целью — пунктир и знак на цели (прицел, спасательный круг).', viewer: [...VIEW.P],
    start: startOf(steps[k].before, 'P', null), actions: [],
    ui: { what: 'signal', list: [{ from: 'Ж', kind: 'target', target: 'И' }, { from: 'М', kind: 'yes', target: null }, { from: 'Г', kind: 'save', target: 'И' }, { from: 'И', kind: 'powder', target: null }] },
    source: 'партия seed 6001, правила full, стол перед действием 25; сигналы — макет интерфейса' });
}

// The maps for the table of the reference: zones (type, label, current), fine hexes, land, neighbours by water.
const maps = Object.fromEntries(Object.keys(SEA_MAPS).map((id) => {
  const m = mapOf(SEA_MAPS[id]);
  return [id, { id, name: m.name, w: m.w, h: m.h, cells: m.cells.map((c) => ({ id: c.id, type: c.type, label: c.label ?? null, to: c.to })), hexes: m.hexes, land: m.land, adj: m.adj }];
}));
writeFileSync(DIR + 'maps.js', `// Сгенерировано build-wave2.ts — карты моря (data/maps) для стола эталона. Не править руками.\nwindow.SEA_MAPS = ${JSON.stringify(maps)};\n`);
writeFileSync(DIR + 'scenes-wave2.js', `// Сгенерировано build-wave2.ts — сцены второй волны (морская карта, «Последний бой», Легенда команды). Не править руками.\nwindow.SCENES = (window.SCENES || []).concat(${JSON.stringify(scenes)});\n`);
console.log(`сцен: ${scenes.length} (${scenes.map((x) => (x as { id: string }).id).join(', ')})`);
