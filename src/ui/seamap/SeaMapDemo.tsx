// Window «Поле и мир»: the demo of the sea map, «?seaMap» (docs/rules-2/sea-map.md). A game against the site's bots on
// one of three maps: the player leads one team on the map (moves, the Sword, the fort, the Volleys), the helper plays
// the cards and the answers of the player's team, the bots play the other team. The engine is the same as in the bot
// runs (Redesign.field = { kind: 'sea' }); the main game is untouched. Own SVG/CSS only.
import { useEffect, useMemo, useRef, useState } from 'react';
import { botAnswer, botTurn, newBotMemory, type BotFeedback } from '../../engine/ai/bot';
import { applyAction, createGame } from '../../engine/engine';
import { canEnter, mapOf } from '../../engine/seaMap';
import { fortFor, seaMoves } from '../../engine/seaPlay';
import { movePreview, shipMoveLines } from '../../engine/movePreview';
import { RuleError, seaCardByCode, type Action, type GameState, type ShipState } from '../../engine/state';
import type { GameData, Side } from '../../engine/types';
import { MAPS, seaRedesign } from '../../../scripts/pole-mir-configs';
import { loaded } from '../data';
import { hexCorners, hexPoints, mapSize, neighbour, slot, zoneCentre, R } from './geometry';
import { createRng } from '../../engine/rng';
import { randomSeaMap } from '../../engine/seaRandom';
import { GOOD_RANDOM, MapEditor } from './MapEditor';
import { LOOT_RULE, SEA_ON_MAP, SHORT, ZONE_NAME, ZONE_RULE, whyVolley } from './texts';
import './seamap.css';

const VARIANT = 'zK';
const OFF = new Set(['trick:regroup']);
const SHIP_COLOR: Record<string, string> = { Ж: '#26221F', М: '#8A2E1C', И: '#9C7A2C', Г: '#2C6658' };
const MAP_IDS = ['open-sea', 'archipelago', 'fort-strait'];
const VISIBLE = new Set(['bfMove', 'sword', 'volley', 'seaFort']);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Pick = { k: 'none' } | { k: 'ship'; code: string } | { k: 'sword'; target?: string } | { k: 'zone'; zone: number };

function seaKeyOf(s: GameState, data: GameData): string | null {
  return s.sea?.current ? seaCardByCode(data, s.sea.current).key : null;
}

/** A line of the log from the difference of two states. */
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
  const [mapId, setMapId] = useState(MAP_IDS[0]);
  const [editing, setEditing] = useState(false);
  const [hasMyMap, setHasMyMap] = useState(false);
  const [side, setSide] = useState<Side>('ПИРАТЫ');
  const [seed, setSeed] = useState(() => 1 + Math.floor(Math.random() * 100000));
  const [s, setS] = useState<GameState>(() => createGame(data, { seed, redesign: seaRedesign(VARIANT, mapId) }).state);
  const [pick, setPick] = useState<Pick>({ k: 'none' });
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const mem = useRef(newBotMemory(seed ^ 0x2545f491, OFF));
  const stateRef = useRef(s);
  stateRef.current = s;
  const run = useRef(0);

  const mapFile = MAPS[mapId];
  const map = useMemo(() => mapOf(mapFile), [mapFile]);
  const rules = s.redesign!.field!.sea!;
  const zoneName = (z: number) => map.cells[z].label ?? ZONE_NAME[map.cells[z].type];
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
    setS(createGame(data, { seed: nextSeed, redesign: seaRedesign(VARIANT, m) }).state);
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
  const { w, h } = mapSize(map);
  const byZone = new Map<number, ShipState[]>();
  for (const x of ships) if (!x.sunk) byZone.set(x.pos, [...(byZone.get(x.pos) ?? []), x]);
  const swordZones =
    pick.k === 'sword' && pick.target
      ? new Set(map.adj[s.ships[pick.target].pos].filter((z) => canEnter(map, rules, z, s.ships[pick.target!].tracks.sails)))
      : new Set<number>();
  const fortShip = mine ? ships.find((x) => x.side === side && !x.sunk && !x.submerged && (s.turn.volleys[x.code] ?? 0) === 0 && fortFor(s, x) !== null) : undefined;

  const info = (() => {
    if (pick.k === 'zone') {
      const c = map.cells[pick.zone];
      return { title: zoneName(pick.zone), lines: [`${ZONE_NAME[c.type]}: ${ZONE_RULE[c.type]}`, ...(s.seaCells?.loot.includes(pick.zone) ? [LOOT_RULE] : [])] };
    }
    if (selected) {
      const lines = [`Корпус ${selected.tracks.hull} · Паруса ${selected.tracks.sails} · Пушки ${selected.tracks.guns}`, `Стоит: ${zoneName(selected.pos)} (${ZONE_NAME[map.cells[selected.pos].type].toLowerCase()}).`];
      if (selected.side === side && mine) {
        if (movable && moves.size) {
          lines.push('Светлые зоны — куда можно пойти (до первого Залпа команды).');
          // Window «Фичи онлайн», «Что даст Манёвр» (src/engine/movePreview.ts): the best moves against staying.
          lines.push(...shipMoveLines(movePreview(s, data, side), selected.code, 3, zoneName));
        }
        else if ((s.turn.seaMoved ?? []).includes(selected.code)) lines.push('Этот корабль уже ходил в этот ход.');
        const hits = targets.map((e) => ({ e, why: whyVolley(s, data, map, rules, selected, e, sea) }));
        for (const { e, why } of hits) lines.push(`${why.can ? 'Залп' : 'Нет Залпа'} по ${SHORT[e.code]}: ${why.text.join(' ')}`);
      }
      return { title: SHORT[selected.code], lines };
    }
    return null;
  })();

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
              {id === 'my-map' ? 'Моя карта' : MAPS[id].name}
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
              const file = randomSeaMap(createRng(n), n);
              MAPS[file.id] = file;
              setEditing(false);
              restart(file.id, side);
            }}
          >
            {mapId.startsWith('random-') ? MAPS[mapId].name : 'Случайное море'}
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
            MAPS[file.id] = file;
            setHasMyMap(true);
            setEditing(false);
            restart(file.id, side);
          }}
        />
      )}
      <div className="seamap-body" hidden={editing}>
        <svg className="seamap-svg" viewBox={`-6 -6 ${w + 12} ${h + 12}`} role="img" aria-label={`Морская карта «${map.name}»`}>
          <defs>
            <pattern id="sm-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="6" className="sm-hatch" />
            </pattern>
          </defs>
          <rect x={-6} y={-6} width={w + 12} height={h + 12} className="sm-frame" rx="6" />
          {(map.hexes ?? []).flatMap((hexes, z) =>
            hexes.map(([x, y]) => (
              <polygon
                key={`h${x},${y}`}
                points={hexPoints(x, y, R + 0.6)}
                className={`sm-hex sm-${map.cells[z].type}${moves.has(z) && movable ? ' sm-can' : ''}${swordZones.has(z) ? ' sm-can' : ''}${pick.k === 'zone' && pick.zone === z ? ' sm-sel' : ''}`}
                onClick={() => clickZone(z)}
              />
            )),
          )}
          {(map.land ?? []).map(([x, y]) => (
            <g key={`l${x},${y}`}>
              <polygon points={hexPoints(x, y, R + 0.6)} className="sm-land" />
              <polygon points={hexPoints(x, y, R + 0.6)} fill="url(#sm-hatch)" />
            </g>
          ))}
          {/* Zone borders and coasts. */}
          {(map.hexes ?? []).flatMap((hexes, z) =>
            hexes.flatMap(([x, y]) => {
              const corners = hexCorners(x, y);
              return [0, 1, 2, 3, 4, 5].flatMap((k) => {
                const [nx, ny] = neighbour(x, y, k);
                const other = (map.hexes ?? []).findIndex((hs) => hs.some(([a, b]) => a === nx && b === ny));
                if (other === z) return [];
                const coast = other < 0;
                const [p, q] = [corners[k], corners[(k + 1) % 6]];
                return [<line key={`e${x},${y},${k}`} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} className={coast ? 'sm-coast' : 'sm-border'} />];
              });
            }),
          )}
          {map.cells.map((c, z) => {
            const [cx, cy] = zoneCentre(map, z);
            const fort = s.seaCells?.fort[z];
            return (
              <g key={`z${z}`} className="sm-zone-mark" pointerEvents="none">
                <ZoneIcon type={c.type} x={cx} y={cy - 22} to={c.to === null ? null : zoneCentre(map, c.to)} from={[cx, cy]} owner={fort} />
                {s.seaCells?.loot.includes(z) && <Chest x={cx + 16} y={cy - 22} />}
                {c.label && (
                  <text x={cx} y={cy + 32} className="sm-label">
                    {c.label}
                  </text>
                )}
              </g>
            );
          })}
          {/* Targets in reach of the selected ship. */}
          {selected &&
            selected.side === side &&
            targets.map((e) => {
              const why = whyVolley(s, data, map, rules, selected, e, sea);
              if (!why.can) return null;
              const list = byZone.get(e.pos) ?? [];
              const [tx, ty] = slot(zoneCentre(map, e.pos), list.indexOf(e), list.length);
              return <circle key={`t${e.code}`} cx={tx} cy={ty} r={17} className="sm-target" pointerEvents="none" />;
            })}
          {ships
            .filter((x) => !x.sunk)
            .map((x) => {
              const list = byZone.get(x.pos) ?? [];
              const [px, py] = slot(zoneCentre(map, x.pos), list.indexOf(x), list.length);
              const sel = selected?.code === x.code || (pick.k === 'sword' && pick.target === x.code);
              return (
                <g key={x.code} className={`sm-ship${sel ? ' sm-ship-sel' : ''}${x.submerged ? ' sm-under' : ''}`} style={{ transform: `translate(${px}px, ${py}px)` }} onClick={() => clickShip(x)}>
                  <circle r={20} className="sm-hit" />
                  <circle r={14} className={x.side === 'ПИРАТЫ' ? 'sm-ring-p' : 'sm-ring-c'} />
                  <circle r={11.5} fill={SHIP_COLOR[x.code]} />
                  <text className="sm-ship-letter" y={4.5}>
                    {x.code}
                  </text>
                  <g transform="translate(13 -12)">
                    <circle r={7.5} className="sm-hull-badge" />
                    <text className="sm-ship-hull" y={3.2}>
                      {x.tracks.hull}
                    </text>
                  </g>
                </g>
              );
            })}
        </svg>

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
            {s.sea?.current && (
              <p className="sm-sea">
                <b>Море: {seaCardByCode(data, s.sea.current).name}.</b> {SEA_ON_MAP[sea ?? ''] ?? 'На карте ничего не меняет.'}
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
                    Нажмите свой корабль: светлые зоны — куда идти, обведённые враги — кого достаёте. Нажмите зону — что она делает.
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
                  {pick.k === 'sword' && <p className="sm-help">{pick.target ? 'Теперь — светлая зона, куда сдвинуть.' : 'Меч: выберите вражеский корабль.'}</p>}
                </>
              ) : (
                <p className="sm-help">Ходит {s.active === 'ПИРАТЫ' ? 'команда Пиратов' : 'команда Компании'}…</p>
              )}
              {note && <p className="sm-note">{note}</p>}
            </section>
          )}

          {info && (
            <section className="sm-card sm-why">
              <b>{info.title}</b>
              {info.lines.map((l, i) => (
                <p key={i}>{l}</p>
              ))}
            </section>
          )}

          <section className="sm-card sm-ships">
            {ships.map((x) => (
              <button key={x.code} type="button" className={`sm-ship-row${x.sunk ? ' sm-sunk' : ''}`} onClick={() => !x.sunk && clickShip(x)}>
                <i style={{ background: SHIP_COLOR[x.code] }} />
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

/** The icon of a zone type: own SVG, in the manner of the print kit's engraved marks. */
function ZoneIcon({ type, x, y, to, from, owner }: { type: string; x: number; y: number; to: [number, number] | null; from: [number, number]; owner?: Side }) {
  switch (type) {
    case 'reef':
      return <path className="sm-ico" d={`M${x - 12},${y + 5} l4,-9 l4,9 l4,-9 l4,9 l4,-9 l4,9`} />;
    case 'shoal':
      return (
        <g className="sm-ico-dots">
          {[-9, -3, 3, 9].map((dx, i) => (
            <circle key={i} cx={x + dx} cy={y + (i % 2 ? -3 : 3)} r={1.8} />
          ))}
        </g>
      );
    case 'fog':
      return <path className="sm-ico" d={`M${x - 12},${y - 4} q6,-5 12,0 t12,0 M${x - 12},${y + 3} q6,-5 12,0 t12,0`} />;
    case 'current': {
      if (!to) return null;
      const dx = to[0] - from[0];
      const dy = to[1] - from[1];
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const ax = x - ux * 12;
      const ay = y - uy * 12;
      const bx = x + ux * 12;
      const by = y + uy * 12;
      return (
        <g className="sm-ico">
          <line x1={ax} y1={ay} x2={bx} y2={by} />
          <path d={`M${bx},${by} L${bx - ux * 7 - uy * 5},${by - uy * 7 + ux * 5} M${bx},${by} L${bx - ux * 7 + uy * 5},${by - uy * 7 - ux * 5}`} />
        </g>
      );
    }
    case 'fort':
      return (
        <g className="sm-ico-fort">
          <path d={`M${x - 8},${y + 8} v-12 h3 v3 h3 v-3 h4 v3 h3 v-3 h3 v12 z`} />
          {owner && <path d={`M${x},${y - 4} v-10 l8,3 l-8,3`} className={owner === 'ПИРАТЫ' ? 'sm-flag-p' : 'sm-flag-c'} />}
        </g>
      );
    default:
      return <path className="sm-ico sm-ico-faint" d={`M${x - 10},${y} q5,-4 10,0 t10,0`} />;
  }
}

function Chest({ x, y }: { x: number; y: number }) {
  return (
    <g className="sm-ico-chest">
      <rect x={x - 6} y={y - 3} width={12} height={8} rx={1} />
      <path d={`M${x - 6},${y - 3} q6,-6 12,0`} />
      <line x1={x} y1={y - 1} x2={x} y2={y + 2} />
    </g>
  );
}
