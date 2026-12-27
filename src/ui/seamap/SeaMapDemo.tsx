// Window «Поле и мир»: the demo of the sea map, «?seaMap» (docs/rules-2/sea-map.md). A game against the site's bots on
// one of three maps: the player leads one team on the map (moves, the Sword, the fort, the Volleys), the helper plays
// the cards and the answers of the player's team, the bots play the other team. The engine is the same as in the bot
// runs (Redesign.field = { kind: 'sea' }); the main game is untouched. Own SVG/CSS only.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { botAnswer, botTurn, newBotMemory, type BotFeedback } from '../../engine/ai/bot';
import { applyAction, createGame } from '../../engine/engine';
import { SEA_MECHS, canEnter, fireReach, mapOf, stormZone, type SeaMech } from '../../engine/seaMap';
import { fortFor, isHexMap, seaMoves, seaReach } from '../../engine/seaPlay';
import { movePreview, shipMoveLines } from '../../engine/movePreview';
import { RuleError, seaCardByCode, type Action, type GameState, type ShipState } from '../../engine/state';
import type { GameData, Side } from '../../engine/types';
import { seaRedesign } from '../../../scripts/pole-mir-configs';
import { GOOD_HEX_RANDOM, GOOD_RANDOM, registerSeaMap, seaMapFile } from '../../engine/seaMaps';
import { loaded } from '../data';
import { MapEditor } from './MapEditor';
import { SeaChart, SeaLegend } from './SeaChart';
import { LOOT_RULE, MECH_NAME, MECH_RULE, SEA_ON_MAP, SHORT, ZONE_NAME, ZONE_RULE, cellWords, mechNow, whyVolley } from './texts';
import './seamap.css';

const OFF = new Set(['trick:regroup']);
const MAP_IDS = ['open-sea', 'archipelago', 'fort-strait'];
/** «Клетки» (window «Поле и мир 2»): the hex grids, one hex — one zone. */
const HEX_IDS = ['hex-windward'];
/** The rules of a real game: zones (zK) or «Клетки» (hK). */
const variantOf = (map: string) => (isHexMap(map) ? 'hK' : 'zK');
/**
 * `?seaMap&mech=wind,storm` (or `mech=all`) — the new mechanics of wave 3 for a try: behind a flag, off by default.
 * Their places are in the map files (`mech`); the marks and the rule lines show on the map, in the legend and the card.
 */
const MECH: SeaMech[] = (() => {
  const q = typeof location === 'undefined' ? '' : (new URLSearchParams(location.search).get('mech') ?? '');
  return q === 'all' ? [...SEA_MECHS] : (q.split(',').filter((m) => (SEA_MECHS as string[]).includes(m)) as SeaMech[]);
})();
const redesignOf = (m: string) => {
  const r = seaRedesign(variantOf(m), m);
  const map = mapOf(seaMapFile(m));
  const on = MECH.filter((x) => mechFits(map, x));
  if (on.length) r.field!.sea!.mech = on;
  return r;
};

/** A mechanic with places needs them on the map (and the tide — shoals); the others work anywhere. */
function mechFits(map: ReturnType<typeof mapOf>, m: SeaMech): boolean {
  if (m === 'tide') return map.cells.some((c) => c.type === 'shoal');
  if (m === 'wind' || m === 'convoy') return true;
  return !!map.mech[m]?.length;
}
const VISIBLE = new Set(['bfMove', 'sword', 'volley', 'seaFort']);
const REACH = ['в упор', '−1', 'нет'];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Pick = { k: 'none' } | { k: 'ship'; code: string } | { k: 'sword'; target?: string } | { k: 'zone'; zone: number };

function seaKeyOf(s: GameState, data: GameData): string | null {
  return s.sea?.current ? seaCardByCode(data, s.sea.current).key : null;
}

/** A line of the log from the difference of two states. */
const COMPASS = ['к востоку', 'к северо-востоку', 'к северу', 'к северо-западу', 'к западу', 'к юго-западу', 'к югу', 'к юго-востоку'];

function diff(data: GameData, a: GameState, b: GameState, zoneName: (z: number) => string): string[] {
  const out: string[] = [];
  for (const code of Object.keys(b.ships)) {
    const x = a.ships[code];
    const y = b.ships[code];
    if (y.pos !== x.pos && !y.sunk) out.push(`${SHORT[code]} → ${zoneName(y.pos)}`);
    if (y.tracks.hull < x.tracks.hull) out.push(`${SHORT[code]}: −${x.tracks.hull - y.tracks.hull} Корпуса (${y.tracks.hull})`);
    if (y.sunk && !x.sunk) out.push(`${SHORT[code]} тонет`);
  }
  for (const [cell, side] of Object.entries(b.seaCells?.fort ?? {})) if (a.seaCells?.fort[Number(cell)] !== side) out.push(`Флаг ${side === 'ПИРАТЫ' ? 'Пиратов' : 'Компании'} над фортом`);
  if ((b.seaCells?.loot.length ?? 0) < (a.seaCells?.loot.length ?? 0)) out.push('Обломки: 2 Пороха в Трюм');
  if (b.sea?.current && b.sea.current !== a.sea?.current) out.push(`Море: ${seaCardByCode(data, b.sea.current).name}`);
  if (b.round !== a.round) out.unshift(`— Раунд ${b.round} —`);
  return out;
}

export default function SeaMapDemo({ onBack }: { onBack: () => void }) {
  const data = loaded.data!;
  // `?seaMap&map=<id>` opens the demo on that map (checks and shots of every map by address).
  const [mapId, setMapId] = useState(() => {
    const id = new URLSearchParams(location.search).get('map');
    return id && (MAP_IDS.includes(id) || HEX_IDS.includes(id)) ? id : MAP_IDS[0];
  });
  const [editing, setEditing] = useState(false);
  const [hasMyMap, setHasMyMap] = useState(false);
  const [side, setSide] = useState<Side>('ПИРАТЫ');
  const [seed, setSeed] = useState(() => 1 + Math.floor(Math.random() * 100000));
  const [s, setS] = useState<GameState>(() => createGame(data, { seed, redesign: redesignOf(mapId) }).state);
  const [pick, setPick] = useState<Pick>({ k: 'none' });
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const mem = useRef(newBotMemory(seed ^ 0x2545f491, OFF));
  const stateRef = useRef(s);
  stateRef.current = s;
  const run = useRef(0);

  const big = useMemo(() => matchMedia('(max-width: 700px)').matches, []);
  const mapFile = seaMapFile(mapId);
  const map = useMemo(() => mapOf(mapFile), [mapFile]);
  const rules = s.redesign!.field!.sea!;
  const zoneName = (z: number) => map.cells[z].label ?? ZONE_NAME[map.cells[z].type];
  // A cell with no name (the hex maps) is told by where it lies from the ship: «Открытое море, 2 клетки к северо-востоку»
  // (three bare «Открытое море» in a row said nothing).
  const whereFrom = (from: number, z: number) => {
    const c = map.cells[z];
    if (c.label || map.grid !== 'hex' || z === from) return zoneName(z);
    const a = map.cells[from];
    const dx = c.x + (c.y % 2) / 2 - (a.x + (a.y % 2) / 2);
    const dy = (c.y - a.y) * 0.866;
    const k = Math.round(((Math.atan2(-dy, dx) * 180) / Math.PI + 360) % 360 / 45) % 8;
    const d = map.dist[from][z];
    return `${ZONE_NAME[c.type]}, ${d} ${d === 1 ? 'клетка' : 'клетки'} ${COMPASS[k]}`;
  };
  const sea = seaKeyOf(s, data);
  const enemy: Side = side === 'ПИРАТЫ' ? 'КОМПАНИЯ' : 'ПИРАТЫ';
  const mine = !busy && !s.winner && s.active === side && !s.pending;

  const restart = (m = mapId, sd = side) => {
    const nextSeed = 1 + Math.floor(Math.random() * 100000);
    run.current++;
    mem.current = newBotMemory(nextSeed ^ 0x2545f491, OFF);
    setMapId(m);
    setSide(sd);
    setSeed(nextSeed);
    setS(createGame(data, { seed: nextSeed, redesign: redesignOf(m) }).state);
    setPick({ k: 'none' });
    setLog([]);
    setNote(null);
    setBusy(false);
  };

  /** Applies an action, answers every pending decision by the helper/bot, logs the changes. */
  const step = (st: GameState, a: Action): GameState => {
    let next = applyAction(st, a, data).state;
    while (next.pending && !next.winner) next = applyAction(next, botAnswer(next, data, mem.current), data).state;
    const lines = diff(data, st, next, zoneName);
    if (lines.length) setLog((l) => [...lines.reverse(), ...l].slice(0, 40));
    return next;
  };

  /** Plays a whole turn by the bot; for the player's team (`helper`) moves, the Sword and the forts stay the player's. */
  const playBot = async (helper: boolean) => {
    const id = run.current;
    setBusy(true);
    setPick({ k: 'none' });
    let st = stateRef.current;
    while (st.pending && !st.winner) st = step(st, botAnswer(st, data, mem.current));
    const turn = botTurn(st, data, mem.current.rng, OFF);
    let next = turn.next();
    while (!next.done && !st.winner) {
      if (run.current !== id) return;
      const a = next.value;
      let fb: BotFeedback;
      if (helper && (a.type === 'bfMove' || a.type === 'sword' || a.type === 'seaFort')) fb = { state: st, error: 'ходы — за игроком' };
      else {
        try {
          st = step(st, a);
          fb = { state: st };
          if (VISIBLE.has(a.type)) {
            setS(st);
            await wait(520);
            if (run.current !== id) return;
          }
        } catch (e) {
          if (!(e instanceof RuleError)) throw e;
          fb = { state: st, error: e.message };
        }
      }
      fb.state = st;
      next = turn.next(fb);
    }
    setS(st);
    setBusy(false);
  };

  // The bots' turns.
  useEffect(() => {
    if (busy || s.winner) return;
    if (s.active !== side || s.pending) {
      const t = setTimeout(() => void playBot(false), 450);
      return () => clearTimeout(t);
    }
  }, [s, busy, side]);

  const tryAct = (a: Action) => {
    try {
      setS(step(stateRef.current, a));
      setNote(null);
      return true;
    } catch (e) {
      if (e instanceof RuleError) setNote(e.message);
      else throw e;
      return false;
    }
  };

  // ---- what the player may do now
  const ships = Object.values(s.ships);
  const selected = pick.k === 'ship' ? s.ships[pick.code] : null;
  const ctx = { s, data, events: [] } as never;
  const moves = selected && mine && selected.side === side && !selected.sunk ? seaMoves(ctx, selected.code) : new Map();
  const movable = selected && mine ? !(s.turn.seaMoved ?? []).includes(selected.code) && !Object.values(s.turn.volleys).some((n) => n > 0) && sea !== 'calm' : false;
  const targets = selected && mine && !selected.sunk && (s.turn.volleys[selected.code] ?? 0) === 0 ? ships.filter((e) => e.side === enemy && !e.sunk) : [];
  const sword = ships.find((x) => x.code === 'М' && x.side === side && !x.sunk);
  const swordOk = mine && sword && !s.turn.swordUsed && s.teams[side].powder >= data.rules.swordCost;

  const clickZone = (z: number) => {
    if (pick.k === 'sword' && pick.target) {
      if (tryAct({ type: 'sword', ship: 'М', target: pick.target, to: z })) setPick({ k: 'none' });
      return;
    }
    if (selected && mine && movable && moves.has(z)) {
      if (tryAct({ type: 'bfMove', side, ship: selected.code, to: z })) setPick({ k: 'ship', code: selected.code });
      return;
    }
    // A tap on a zone with an own ship (not a move) selects that ship: big targets for the finger.
    const own = ships.find((x) => x.pos === z && x.side === side && !x.sunk && x.code !== selected?.code);
    if (own && mine) setPick({ k: 'ship', code: own.code });
    else setPick({ k: 'zone', zone: z });
  };

  const clickShip = (x: ShipState) => {
    if (pick.k === 'sword' && x.side === enemy) {
      setPick({ k: 'sword', target: x.code });
      return;
    }
    if (selected && selected.side === side && x.side === enemy && mine) {
      const why = whyVolley(s, data, map, rules, selected, x, sea);
      if (why.can && tryAct({ type: 'volley', ship: selected.code, target: x.code })) setPick({ k: 'ship', code: selected.code });
      else if (!why.can) setNote(why.text.join(' '));
      return;
    }
    setPick({ k: 'ship', code: x.code });
  };

  // ---- drawing
  const swordZones =
    pick.k === 'sword' && pick.target
      ? new Set(map.adj[s.ships[pick.target].pos].filter((z) => canEnter(map, rules, z, s.ships[pick.target!].tracks.sails)))
      : new Set<number>();
  const fortShip = mine ? ships.find((x) => x.side === side && !x.sunk && !x.submerged && (s.turn.volleys[x.code] ?? 0) === 0 && fortFor(s, x) !== null) : undefined;

  const lit = pick.k === 'sword' && pick.target ? swordZones : movable && moves.size ? new Set<number>(moves.keys()) : undefined;
  // Of the zones to go, those from which the picked ship reaches an enemy (the novice's fix 3: where to fire from).
  const foes = ships.filter((e) => e.side === enemy && !e.sunk && !e.submerged);
  const aim = lit && pick.k === 'ship' ? new Set([...lit].filter((z) => foes.some((e) => fireReach(map, rules, z, e.pos) < 2))) : undefined;
  const marked =
    pick.k === 'sword'
      ? new Set(pick.target ? [pick.target] : ships.filter((e) => e.side === enemy && !e.sunk && !e.submerged).map((e) => e.code))
      : new Set(selected && selected.side === side ? targets.filter((e) => whyVolley(s, data, map, rules, selected, e, sea).can).map((e) => e.code) : []);
  const reach =
    selected && !selected.sunk
      ? Object.fromEntries(ships.filter((e) => e.side !== selected.side && !e.sunk).map((e) => [e.code, { text: REACH[seaReach(s, selected, e)], ok: seaReach(s, selected, e) < 2 }]))
      : undefined;

  const info = (() => {
    if (pick.k === 'zone') {
      const c = map.cells[pick.zone];
      return { title: zoneName(pick.zone), lines: [`${ZONE_NAME[c.type]}: ${cellWords(ZONE_RULE[c.type], map.grid === 'hex')}`, ...(s.seaCells?.loot.includes(pick.zone) ? [LOOT_RULE] : [])] };
    }
    if (selected) {
      const lines = [`Корпус ${selected.tracks.hull} · Паруса ${selected.tracks.sails} · Пушки ${selected.tracks.guns}`, `Стоит: ${zoneName(selected.pos)} (${ZONE_NAME[map.cells[selected.pos].type].toLowerCase()}).`];
      if (selected.side === side && mine) {
        if (movable && moves.size) {
          lines.push(cellWords('Светлые зоны — куда можно пойти (до первого Залпа команды); красноватые — оттуда достанете врага.', map.grid === 'hex'));
          // Window «Фичи онлайн», «Что даст Манёвр» (src/engine/movePreview.ts): the best moves against staying.
          lines.push(...shipMoveLines(movePreview(s, data, side), selected.code, 3, (z) => whereFrom(selected.pos, z)));
        }
        else if ((s.turn.seaMoved ?? []).includes(selected.code)) lines.push('Этот корабль уже ходил в этот ход.');
        const hits = targets.map((e) => ({ e, why: whyVolley(s, data, map, rules, selected, e, sea) }));
        for (const { e, why } of hits) lines.push(`${why.can ? 'Залп' : 'Нет Залпа'} по ${SHORT[e.code]}: ${why.text.join(' ')}`);
      }
      return { title: SHORT[selected.code], lines };
    }
    return null;
  })();
  // New look, a phone: the card of the tapped zone or ship stands right under the map (CSS order), its start on the
  // screen; the page does not scroll by itself on a tap — the art director (call 2) saw the chart run away.
  const whyRef = useRef<HTMLElement>(null);
  // A phone: the card is a sheet at the foot of the screen (seamap.css). It starts under the chart where at least 110 px
  // are left there, so it does not cover the map (art director, wave 3, call 3: «карточка закрывает низ карты»).
  useLayoutEffect(() => {
    const el = whyRef.current;
    if (!el) return;
    const place = () => {
      const chart = document.querySelector('.seamap-map .sm-chart');
      if (!chart || !matchMedia('(max-width: 640px)').matches) return void (el.style.top = '');
      const top = Math.min(chart.getBoundingClientRect().bottom + 6, innerHeight - 110);
      el.style.top = `${Math.round(top)}px`;
    };
    place();
    addEventListener('resize', place);
    addEventListener('scroll', place, { passive: true });
    return () => {
      removeEventListener('resize', place);
      removeEventListener('scroll', place);
    };
  }, [info]);

  return (
    <main className="seamap">
      <header className="seamap-head">
        <button type="button" className="seamap-btn" onClick={onBack}>
          Назад
        </button>
        <h1>Морская карта · демо</h1>
        <div className="seamap-tabs" role="tablist">
          {[...MAP_IDS, ...(hasMyMap ? ['my-map'] : [])].map((id) => (
            <button key={id} type="button" role="tab" aria-selected={!editing && id === mapId} className="seamap-tab" onClick={() => (setEditing(false), restart(id, side))}>
              {id === 'my-map' ? 'Моя карта' : seaMapFile(id).name}
            </button>
          ))}
          {HEX_IDS.map((id) => (
            <button key={id} type="button" role="tab" aria-selected={!editing && id === mapId} className="seamap-tab" title={seaMapFile(id).name} onClick={() => (setEditing(false), restart(id, side))}>
              Клетки
            </button>
          ))}
          <button
            type="button"
            role="tab"
            aria-selected={!editing && mapId.startsWith('random-')}
            className="seamap-tab"
            title="Случайная карта из проверенных ботами"
            onClick={() => {
              const n = GOOD_RANDOM[Math.floor(Math.random() * GOOD_RANDOM.length)];
              const file = seaMapFile(`random-${n}`);
              setEditing(false);
              restart(file.id, side);
            }}
          >
            {mapId.startsWith('random-') ? seaMapFile(mapId).name : 'Случайное море'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!editing && mapId.startsWith('hexrandom-')}
            className="seamap-tab"
            title="Случайная карта на клетках из проверенных ботами"
            onClick={() => {
              const n = GOOD_HEX_RANDOM[Math.floor(Math.random() * GOOD_HEX_RANDOM.length)];
              setEditing(false);
              restart(`hexrandom-${n}`, side);
            }}
          >
            {mapId.startsWith('hexrandom-') ? seaMapFile(mapId).name : 'Случайные клетки'}
          </button>
          <button type="button" role="tab" aria-selected={editing} className="seamap-tab" onClick={() => setEditing(true)}>
            Редактор карт
          </button>
        </div>
        <div className="seamap-tabs">
          {(['ПИРАТЫ', 'КОМПАНИЯ'] as Side[]).map((sd) => (
            <button key={sd} type="button" aria-pressed={sd === side} className="seamap-tab" onClick={() => restart(mapId, sd)}>
              {sd === 'ПИРАТЫ' ? 'Играю за Пиратов' : 'Играю за Компанию'}
            </button>
          ))}
        </div>
      </header>

      {editing && (
        <MapEditor
          onClose={() => setEditing(false)}
          onPlay={(file) => {
            registerSeaMap(file);
            setHasMyMap(true);
            setEditing(false);
            restart(file.id, side);
          }}
        />
      )}
      <div className="seamap-body" hidden={editing}>
        <div className="seamap-map">
          <SeaChart
            map={map}
            ships={ships}
            cells={s.seaCells}
            selected={pick.k === 'ship' ? pick.code : pick.k === 'sword' ? (pick.target ?? null) : null}
            can={lit}
            aim={aim}
            zone={pick.k === 'zone' ? pick.zone : null}
            marked={marked}
            tappable={mine && pick.k === 'none' ? new Set(ships.filter((x) => x.side === side && !x.sunk && !x.submerged).map((x) => x.code)) : undefined}
            reach={reach}
            big={big}
            label={`Морская карта «${map.name}»`}
            rules={rules}
            round={s.round}
            onZone={clickZone}
            onShip={(code) => clickShip(s.ships[code])}
          />
          <SeaLegend map={map} mech={rules.mech ?? []} />
        </div>

        <aside className="seamap-side">
          <section className="sm-card">
            <div className="sm-row">
              <b>Раунд {s.round}</b>
              <span>
                Ход: {s.active === 'ПИРАТЫ' ? 'Пираты' : 'Компания'}
                {s.active === side ? ' (вы)' : ''}
              </span>
            </div>
            <div className="sm-row">
              <span>Порох: Пираты {s.teams.ПИРАТЫ.powder} · Компания {s.teams.КОМПАНИЯ.powder}</span>
            </div>
            {(rules.mech ?? []).length > 0 && (
              <div className="sm-mech" aria-label="Новые механики (проба)">
                {(rules.mech ?? []).map((m) => {
                  const st = stormZone(map, rules, s.round);
                  const now = mechNow(m, s.round, st === null ? null : zoneName(st));
                  return (
                    <p key={m}>
                      <b>{MECH_NAME[m]}.</b> {now && <span className="sm-mech-now">{now} </span>}
                      {MECH_RULE[m]}
                    </p>
                  );
                })}
              </div>
            )}
            {s.sea?.current && (
              <p className="sm-sea">
                <b>Море: {seaCardByCode(data, s.sea.current).name}.</b> {cellWords(SEA_ON_MAP[sea ?? ''] ?? 'На карте ничего не меняет.', map.grid === 'hex')}
              </p>
            )}
          </section>

          {s.winner ? (
            <section className="sm-card sm-end">
              <b>{s.winner === 'НИЧЬЯ' ? 'Ничья' : s.winner === side ? 'Победа!' : 'Поражение'}</b>
              <button type="button" className="seamap-btn" onClick={() => restart()}>
                Ещё партию
              </button>
            </section>
          ) : (
            <section className="sm-card">
              {mine ? (
                <>
                  <p className="sm-help">
                    {cellWords('Нажмите свой корабль: светлые зоны — куда идти, обведённые враги — кого достаёте. Нажмите зону — что она делает.', map.grid === 'hex')}
                  </p>
                  <div className="sm-actions">
                    {swordOk && (
                      <button type="button" className="seamap-btn" aria-pressed={pick.k === 'sword'} onClick={() => setPick(pick.k === 'sword' ? { k: 'none' } : { k: 'sword' })}>
                        Меч Тритона (1 Порох)
                      </button>
                    )}
                    {fortShip && (
                      <button type="button" className="seamap-btn" onClick={() => tryAct({ type: 'seaFort', side, ship: fortShip.code })}>
                        Флаг над фортом: {SHORT[fortShip.code]}
                      </button>
                    )}
                    <button type="button" className="seamap-btn sm-main" onClick={() => void playBot(true)}>
                      В бой: помощник доиграет ход
                    </button>
                  </div>
                  {pick.k === 'sword' && <p className="sm-help">{pick.target ? cellWords('Теперь — светлая зона, куда сдвинуть.', map.grid === 'hex') : 'Меч: выберите вражеский корабль.'}</p>}
                </>
              ) : (
                <p className="sm-help">Ходит {s.active === 'ПИРАТЫ' ? 'команда Пиратов' : 'команда Компании'}…</p>
              )}
              {note && <p className="sm-note">{note}</p>}
            </section>
          )}

          {info && (
            <section className="sm-card sm-why" ref={whyRef}>
              <b>{info.title}</b>
              {info.lines.map((l, i) => (
                <p key={i}>{l}</p>
              ))}
            </section>
          )}

          <section className="sm-card sm-ships">
            {ships.map((x) => (
              <button key={x.code} type="button" className={`sm-ship-row${x.sunk ? ' sm-sunk' : ''}`} onClick={() => !x.sunk && clickShip(x)}>
                <i className={x.side === 'ПИРАТЫ' ? 'sm-dot-p' : 'sm-dot-c'} />
                {SHORT[x.code]} — Корпус {x.tracks.hull}, Паруса {x.tracks.sails}, Пушки {x.tracks.guns}
                {x.sunk ? ' · утонул' : x.submerged ? ' · под водой' : ''}
              </button>
            ))}
          </section>

          <section className="sm-card sm-log" aria-live="polite">
            {log.slice(0, 12).map((l, i) => (
              <p key={i}>{l}</p>
            ))}
          </section>
        </aside>
      </div>
    </main>
  );
}
