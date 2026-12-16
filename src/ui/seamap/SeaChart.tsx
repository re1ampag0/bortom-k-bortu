// Window «Поле и мир»: the drawing of a sea map with its ships (docs/rules-2/sea-map.md) — one component for the demo
// «?seaMap» and for the table of a real game (ui/game/SeaMapSheet.tsx). It only draws and reports taps: what may be done
// is decided by the caller from the real state (the engine), the picture follows the state it is given. Own SVG only.
import { memo, useId, useMemo, useSyncExternalStore } from 'react';
import type { CellType, SeaMap, SeaMech, SeaRules } from '../../engine/seaMap';
import type { GameState, ShipState } from '../../engine/state';
import type { Side } from '../../engine/types';
import { hexCorners, hexPoints, mapSize, neighbour, slot, zoneCentre, R } from './geometry';
import { MECH_NAME, MECH_RULE, ZONE_NAME } from './texts';
import { MechMarks, MechSwatch } from './MechMarks';
import { useLookV3 } from '../look/look';

/**
 * The engraved chart (chartV3.tsx) is drawn under ?look=v3: wave 3, the author's amendment — the new drawing lies behind
 * ?look=v3 for the author, the default look keeps the current one. `?seaChart=old` shows the flat drawing under
 * ?look=v3 too (for a side-by-side check).
 */
export function seaChartV3(search: string = typeof location === 'undefined' ? '' : location.search): boolean {
  return new URLSearchParams(search).get('seaChart') !== 'old';
}

function useChartV3(): boolean {
  return useLookV3() && seaChartV3();
}
import { V3Chest, V3Strip, V3ZoneIcon, V3_MARGIN, V3_STRIP, V3Defs, V3Label, V3Land, V3Rhumbs, V3Ship, V3Sheet, roseInStrip, V3Soundings, V3ZoneMarks, coastLoops, labelPlaces, labelWidth, rosePlace } from './chartV3';
import './chart.css';

const PHONE = '(max-width: 640px)';
const onPhone = (on: () => void) => {
  const q = matchMedia(PHONE);
  q.addEventListener('change', on);
  return () => q.removeEventListener('change', on);
};
/** True on a phone-wide window (the width at which chart-v3.css sets the zone names larger). */
function usePhone(): boolean {
  return useSyncExternalStore(onPhone, () => matchMedia(PHONE).matches, () => false);
}
import './chart-v3.css';

export interface SeaChartProps {
  map: SeaMap;
  ships: readonly ShipState[];
  cells?: GameState['seaCells'];
  /** The ship picked by the player (ring in --focus). */
  selected?: string | null;
  /** Zones to tap now (a move, the Sword): framed; the others fade. */
  can?: ReadonlySet<number>;
  /**
   * Zones among `can` from which the picked ship reaches an enemy (a warm tint): the novice's fix 3, «show where I can
   * fire from, not only where I can go» (wave 3: hints and highlights only).
   */
  aim?: ReadonlySet<number>;
  /** The zone tapped to read about it. */
  zone?: number | null;
  /** Ships framed as possible targets (dashed ring). */
  marked?: ReadonlySet<string>;
  /**
   * Own ships the player may tap now (their turn, nothing picked): a brass ring round each, the hint of what to tap first
   * (wave 3: the Auditor's novice spent ≈440 of ≈650 taps on things that do nothing).
   */
  tappable?: ReadonlySet<string>;
  /** Short labels next to ships (reach of the selected ship: «в упор», «−1», «нет»). */
  reach?: Readonly<Record<string, { text: string; ok: boolean }>>;
  /** Bigger tokens (a phone): 32 px and a 44 px hit area at the usual width of the map. */
  big?: boolean;
  label: string;
  onZone?: (zone: number) => void;
  onShip?: (code: string) => void;
  className?: string;
  /** The rules of the game and its round: the marks of the new mechanics that are on (wave 3, behind flags). */
  rules?: SeaRules;
  round?: number;
}

type Seg = [number, number, number, number];

/** What does not change while a game goes on: hexes, land, borders, coasts, the outline of each zone. */
function staticLayer(map: SeaMap) {
  const at = new Map<string, number>();
  (map.hexes ?? []).forEach((hexes, z) => hexes.forEach(([x, y]) => at.set(`${x},${y}`, z)));
  const borders: Seg[] = [];
  const coasts: Seg[] = [];
  const outline: Seg[][] = map.cells.map(() => []);
  (map.hexes ?? []).forEach((hexes, z) =>
    hexes.forEach(([x, y]) => {
      const corners = hexCorners(x, y);
      for (let k = 0; k < 6; k++) {
        const [nx, ny] = neighbour(x, y, k);
        const other = at.get(`${nx},${ny}`);
        if (other === z) continue;
        const [p, q] = [corners[k], corners[(k + 1) % 6]];
        const seg: Seg = [p[0], p[1], q[0], q[1]];
        outline[z].push(seg);
        // Each border between two zones once (from the lower zone index).
        if (other === undefined) coasts.push(seg);
        else if (other > z) borders.push(seg);
      }
    }),
  );
  const centres = map.cells.map((_, z) => zoneCentre(map, z));
  return { borders, coasts, outline, centres, ...mapSize(map) };
}

const SHIP_ORDER = ['Ж', 'М', 'И', 'Г'];

export const SeaChart = memo(function SeaChart(p: SeaChartProps) {
  const { map, ships, cells, selected = null, can, zone = null, marked, reach, big = false } = p;
  const st = useMemo(() => staticLayer(map), [map]);
  const { w, h } = st;
  // The engraved chart of the print kit (chartV3.tsx), under ?look=v3 (see seaChartV3).
  const v3 = useChartV3();
  const uid = 'smv3' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const loops = useMemo(() => (v3 ? coastLoops(map) : []), [map, v3]);
  // The new look puts the rose in the strip under the map, off the playing area; the old look has none.
  const rose = useMemo(() => (v3 ? { at: roseInStrip(h), r: V3_STRIP / 2 - 5 } : rosePlace(map, w, h)), [map, w, h, v3]);
  // On a phone the names are set larger (chart-v3.css), so they are placed for that size.
  const lk = usePhone() ? 1.3 : 1;
  const labelAt = useMemo(() => (v3 ? labelPlaces(map, lk, p.big ? 1.4 : 1) : []), [map, v3, lk, p.big]);
  const Icon = v3 ? V3ZoneIcon : ZoneIcon;
  const ChestIcon = v3 ? V3Chest : Chest;
  const M = V3_MARGIN;
  const picking = !!can && can.size > 0;
  // «Клетки» (a hex grid): a cell is one hex, so the icons sit inside it and the tokens shrink when ships share it.
  const grid = map.grid === 'hex';
  const scale = big ? 1.4 : 1;
  const byZone = new Map<number, ShipState[]>();
  for (const x of [...ships].sort((a, b) => SHIP_ORDER.indexOf(a.code) - SHIP_ORDER.indexOf(b.code))) {
    if (!x.sunk) byZone.set(x.pos, [...(byZone.get(x.pos) ?? []), x]);
  }
  const placeOf = (x: ShipState) => {
    const list = byZone.get(x.pos) ?? [];
    return slot(st.centres[x.pos], list.indexOf(x), list.length, grid ? 8.5 : big ? 20 : 14);
  };
  /** The token scale of a ship: on a hex grid one ship fills its cell, two or more share it. */
  const scaleOf = (x: ShipState) => {
    if (!grid) return scale;
    const n = byZone.get(x.pos)?.length ?? 1;
    return n <= 1 ? 0.95 : n === 2 ? 0.62 : 0.5;
  };
  // A zone's name gives way to what lies on it now: a ship (moved there, or two side by side) or a reach tag. The card
  // names the zone on a tap (art director, wave 3, call 2: «подписи под кораблями и плашками»).
  const hiddenLabel = new Set<number>();
  if (v3) {
    const lw = (t: string) => labelWidth(t, lk) + 4;
    const live = ships.filter((x) => !x.sunk);
    labelAt.forEach((at, z) => {
      const t = map.cells[z].label;
      if (!at || !t) return;
      const box = [at[0] - lw(t) / 2, at[1] - 10 * lk, at[0] + lw(t) / 2, at[1] + 4 * lk];
      if (
        live.some((x) => {
          const [px, py] = placeOf(x);
          const k = scaleOf(x);
          // The ship body (±21), the hull seal on the side its stern faces (pirates sail west: seal east).
          const pir = x.side === 'ПИРАТЫ';
          const b = [px - (pir ? 21 : 27) * k, py - 14 * k, px + (pir ? 27 : 21) * k, py + (reach?.[x.code] ? 38 : 22) * k];
          return box[0] < b[2] && b[0] < box[2] && box[1] < b[3] && b[1] < box[3];
        })
      )
        hiddenLabel.add(z);
    });
  }
  return (
    <svg
      className={`sm-chart${picking ? ' sm-picking' : ''}${v3 ? ' sm-v3' : ''}${grid ? ' sm-grid-hex' : ''} ${p.className ?? ''}`}
      viewBox={v3 ? `${-M} ${-M} ${w + 2 * M} ${h + V3_STRIP + 2 * M}` : `-6 -6 ${w + 12} ${h + 12}`}
      role="img"
      aria-label={p.label}
    >
      {v3 && <V3Defs id={uid} w={w} h={h} loops={loops} />}
      {v3 && <V3Sheet id={uid} w={w} h={h} />}
      <defs>
        <pattern id="sm-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" className="sm-hatch" />
        </pattern>
      </defs>
      {!v3 && <rect x={-6} y={-6} width={w + 12} height={h + 12} className="sm-frame" rx="6" />}
      {v3 &&
        (map.hexes ?? []).map((hexes, z) =>
          hexes.length ? (
            // One path per zone: the hexes overlap a little, and one fill keeps the wash even (no grid shows through).
            <path
              key={`zv${z}`}
              d={hexes.map(([x, y]) => 'M' + hexPoints(x, y, R + 0.6).replace(/ /g, 'L') + 'Z').join('')}
              className={`sm-hex sm-${map.cells[z].type}${can?.has(z) ? ' sm-can' : ''}${can?.has(z) && p.aim?.has(z) ? ' sm-aim' : ''}${zone === z ? ' sm-sel' : ''}`}
              data-zone={z}
              onClick={p.onZone ? () => p.onZone!(z) : undefined}
            />
          ) : null,
        )}
      {v3 &&
        (map.hexes ?? []).map((hexes, z) => {
          const t = map.cells[z].type;
          if (!hexes.length || (t !== 'shoal' && t !== 'reef' && t !== 'fog')) return null;
          return <path key={`zp${z}`} d={hexes.map(([x, y]) => 'M' + hexPoints(x, y, R + 0.6).replace(/ /g, 'L') + 'Z').join('')} fill={`url(#${uid}-p-${t})`} pointerEvents="none" className={`v3c-pattern${can?.has(z) ? ' sm-can' : ''}`} />;
        })}
      {!v3 && (map.hexes ?? []).flatMap((hexes, z) =>
        hexes.map(([x, y]) => (
          <polygon
            key={`h${x},${y}`}
            points={hexPoints(x, y, R + 0.6)}
            className={`sm-hex sm-${map.cells[z].type}${can?.has(z) ? ' sm-can' : ''}${can?.has(z) && p.aim?.has(z) ? ' sm-aim' : ''}${zone === z ? ' sm-sel' : ''}`}
            data-zone={z}
            onClick={p.onZone ? () => p.onZone!(z) : undefined}
          />
        )),
      )}
      {v3 && <V3Rhumbs id={uid} w={w} h={h} at={rose.at} />}
      {v3 && <V3Soundings map={map} labels={labelAt} rose={rose} />}
      {v3 && <V3ZoneMarks id={uid} map={map} labels={labelAt} lk={lk} />}
      {v3 && <V3Land id={uid} loops={loops} />}
      {!v3 && (map.land ?? []).map(([x, y]) => (
        <g key={`l${x},${y}`} pointerEvents="none">
          <polygon points={hexPoints(x, y, R + 0.6)} className="sm-land" />
          <polygon points={hexPoints(x, y, R + 0.6)} fill="url(#sm-hatch)" />
        </g>
      ))}
      {st.borders.map(([a, b, c, d], i) => (
        <line key={`b${i}`} x1={a} y1={b} x2={c} y2={d} className="sm-border" />
      ))}
      {v3 && <V3Strip w={w} h={h} name={map.name} />}
      {!v3 && st.coasts.map(([a, b, c, d], i) => (
        <line key={`c${i}`} x1={a} y1={b} x2={c} y2={d} className="sm-coast" />
      ))}
      <g mask={v3 ? `url(#${uid}-sea)` : undefined}>
        {v3 && zone !== null && (st.outline[zone] ?? []).map(([a, b, c, d], i) => <line key={`s${i}`} x1={a} y1={b} x2={c} y2={d} className="v3c-sel-edge" />)}
        {can &&
          [...can].flatMap((z) =>
            (st.outline[z] ?? []).map(([a, b, c, d], i) => <line key={`o${z}-${i}`} x1={a} y1={b} x2={c} y2={d} className="sm-can-edge" />),
          )}
      </g>
      {map.cells.map((c, z) => {
        if (c.type === 'island') return null;
        const [cx, cy] = st.centres[z];
        if (grid) {
          // Inside the hex: the icon in the upper half (smaller), the wreck token in the lower half.
          return (
            <g key={`z${z}`} pointerEvents="none">
              <g transform={`translate(${cx} ${cy - 8}) scale(0.62) translate(${-cx} ${-cy})`}>
                <Icon type={c.type} x={cx} y={cy} to={c.to === null ? null : st.centres[c.to]} from={[cx, cy]} owner={cells?.fort[z]} />
              </g>
              {cells?.loot.includes(z) && (
                <g transform={`translate(${cx} ${cy + 9}) scale(0.7) translate(${-cx} ${-cy})`}>
                  <ChestIcon x={cx} y={cy} />
                </g>
              )}
            </g>
          );
        }
        return (
          <g key={`z${z}`} pointerEvents="none">
            <Icon type={c.type} x={cx} y={cy - 22} to={c.to === null ? null : st.centres[c.to]} from={[cx, cy]} owner={cells?.fort[z]} />
            {cells?.loot.includes(z) && <ChestIcon x={cx + (v3 ? 26 : 16)} y={cy - 22} />}
            {c.label && v3 && labelAt[z] && !hiddenLabel.has(z) && <V3Label x={labelAt[z]![0]} y={labelAt[z]![1]} text={c.label} />}
            {c.label && !v3 && (
              <text x={cx} y={cy + 32} className="sm-label">
                {c.label}
              </text>
            )}
          </g>
        );
      })}
      {p.rules?.mech?.length ? <MechMarks map={map} rules={p.rules} round={p.round ?? 1} centres={st.centres} w={w} /> : null}
      {ships
        .filter((x) => !x.sunk && p.tappable?.has(x.code) && selected !== x.code)
        .map((x) => {
          const [tx, ty] = placeOf(x);
          // The engraved ship sits a little below its place (its waterline 16 under it): the ring follows it.
          return <circle key={`tap${x.code}`} cx={tx} cy={ty + (v3 ? 3 * scaleOf(x) : 0)} r={19.5 * scaleOf(x)} className="sm-tappable" pointerEvents="none" />;
        })}
      {ships
        .filter((x) => !x.sunk && marked?.has(x.code))
        .map((x) => {
          const [tx, ty] = placeOf(x);
          return <circle key={`t${x.code}`} cx={tx} cy={ty + (v3 ? 3 * scaleOf(x) : 0)} r={(v3 ? 19.5 : 17) * scaleOf(x)} className="sm-target" />;
        })}
      {ships
        .filter((x) => !x.sunk)
        .map((x) => {
          const [px, py] = placeOf(x);
          const pir = x.side === 'ПИРАТЫ';
          const r = reach?.[x.code];
          const k = scaleOf(x);
          return (
            <g
              key={x.code}
              className={`sm-ship${selected === x.code ? ' sm-ship-sel' : ''}${x.submerged ? ' sm-under' : ''}`}
              style={{ transform: `translate(${px}px, ${py}px)` }}
              data-ship={x.code}
              onClick={p.onShip ? () => p.onShip!(x.code) : undefined}
            >
              <g transform={k === 1 ? undefined : `scale(${k})`}>
                <circle cy={v3 ? 3 : 0} r={20} className="sm-hit" />
                {v3 ? (
                  <>
                    {/* An engraved ship (print chart): hull in the side's colour, letter on the main topsail; pirates sail west. */}
                    <circle cy={3} r={19} className="v3c-token-sel" />
                    <V3Ship id={uid} side={pir ? 'p' : 'c'} code={x.code} flip={pir} />
                    <g transform={`translate(${pir ? 19 : -19} 2)`}>
                      <circle cx={0.8} cy={1.1} r={7.2} className="v3c-token-shadow" />
                      <circle r={7.2} fill={`url(#${uid}-seal)`} className="v3c-seal" />
                      <text className="v3c-seal-num" y={3.3}>
                        {x.tracks.hull}
                      </text>
                    </g>
                  </>
                ) : (
                  <>
                    <circle r={16} className="sm-ring" />
                    <circle r={12.5} className={pir ? 'sm-disc-p' : 'sm-disc-c'} />
                    <text className={`sm-ship-letter ${pir ? 'p' : 'c'}`} y={4}>
                      {x.code}
                    </text>
                    <g transform="translate(13 -12)">
                      <circle r={7.5} className="sm-hull-badge" />
                      <text className="sm-ship-hull" y={3.2}>
                        {x.tracks.hull}
                      </text>
                    </g>
                  </>
                )}
                {r && (
                  // A hex cell is small: the badge lies on the token's lower half, not on the cell below.
                  <g className={`sm-reach${r.ok ? '' : ' sm-reach-no'}`} transform={grid ? 'translate(0 9) scale(0.8)' : v3 ? 'translate(0 31)' : 'translate(0 25)'}>
                    <rect x={-17} y={-8} width={34} height={13} rx={3} />
                    <text y={2.5}>{r.text}</text>
                  </g>
                )}
              </g>
            </g>
          );
        })}
    </svg>
  );
});

/** The legend: the special zones of this map, each with its icon (the plain sea has none). */
export function SeaLegend({ map, mech = [] }: { map: SeaMap; mech?: readonly SeaMech[] }) {
  const v3 = useChartV3();
  const Icon = v3 ? V3ZoneIcon : ZoneIcon;
  const ChestIcon = v3 ? V3Chest : Chest;
  const types = [...new Set(map.cells.map((c) => c.type))].filter((t) => t !== 'sea' && t !== 'island') as CellType[];
  const loot = map.cells.some((c) => c.loot);
  if (types.length === 0 && !loot && !mech.length) return null;
  return (
    <ul className="sm-legend" aria-label="Обозначения">
      {types.map((t) => (
        <li key={t}>
          <svg viewBox={v3 && t === 'fort' ? '-26 -25 52 36' : '-14 -9 28 18'} aria-hidden>
            <Icon type={t} x={0} y={0} to={[12, 0]} from={[0, 0]} />
          </svg>
          {ZONE_NAME[t]}
        </li>
      ))}
      {loot && (
        <li>
          <svg viewBox="-14 -9 28 18" aria-hidden>
            <ChestIcon x={0} y={0} />
          </svg>
          Обломки (2 Пороха)
        </li>
      )}
      {mech.map((m) => (
        <li key={m} className="sm-legend-mech" title={MECH_RULE[m]}>
          <MechSwatch m={m} />
          {MECH_NAME[m]}
        </li>
      ))}
    </ul>
  );
}

/** The icon of a zone type: own SVG, in the manner of the print kit's engraved marks; none on the plain sea. */
export function ZoneIcon({ type, x, y, to, from, owner }: { type: string; x: number; y: number; to: [number, number] | null; from: [number, number]; owner?: Side }) {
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
    case 'wind':
      // «Пассат»: three gusts without an arrow (the cell has no direction: the ship goes one cell farther any way).
      return (
        <g className="sm-ico">
          <path d={`M${x - 12},${y - 4} q5,-4 10,0 t10,0 M${x - 9},${y + 1} q5,-4 10,0 t8,0 M${x - 12},${y + 6} q5,-4 10,0`} />
        </g>
      );
    case 'bay':
      // «Бухта»: an anchor (a sheltered anchorage).
      return (
        <g className="sm-ico">
          <circle cx={x} cy={y - 7} r={2} />
          <line x1={x} y1={y - 5} x2={x} y2={y + 7} />
          <line x1={x - 4} y1={y - 2} x2={x + 4} y2={y - 2} />
          <path d={`M${x - 8},${y + 2} q1,6 8,5 q7,1 8,-5`} />
        </g>
      );
    case 'fort':
      return (
        <g className="sm-ico-fort">
          <path d={`M${x - 8},${y + 8} v-12 h3 v3 h3 v-3 h4 v3 h3 v-3 h3 v12 z`} />
          {owner && <path d={`M${x},${y - 4} v-10 l8,3 l-8,3`} className={owner === 'ПИРАТЫ' ? 'sm-flag-p' : 'sm-flag-c'} />}
        </g>
      );
    default:
      return null;
  }
}

export function Chest({ x, y }: { x: number; y: number }) {
  return (
    <g className="sm-ico-chest">
      <rect x={x - 6} y={y - 3} width={12} height={8} rx={1} />
      <path d={`M${x - 6},${y - 3} q6,-6 12,0`} />
      <line x1={x} y1={y - 1} x2={x} y2={y + 2} />
    </g>
  );
}
