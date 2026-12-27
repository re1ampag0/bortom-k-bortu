// Window «Поле и мир»: the drawing of a sea map with its ships (docs/rules-2/sea-map.md) — one component for the demo
// «?seaMap» and for the table of a real game (ui/game/SeaMapSheet.tsx). It only draws and reports taps: what may be done
// is decided by the caller from the real state (the engine), the picture follows the state it is given. Own SVG only.
import { memo, useId, useMemo, useSyncExternalStore } from 'react';
import { fireReach, galleonZone, type CellType, type SeaMap, type SeaMech, type SeaRules } from '../../engine/seaMap';
import type { GameState, ShipState } from '../../engine/state';
import type { Side } from '../../engine/types';
import { hexCentre, hexCorners, hexPoints, mapSize, neighbour, slot, zoneCentre, R } from './geometry';
import { MECH_NAME, MECH_RULE, ZONE_NAME, zoneGain } from './texts';
import { markAt, MechMarks, MechSwatch } from './MechMarks';
import { HEX_GAME_RULES, SEA_GAME_RULES } from '../../engine/seaPlay';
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
  /** «Видно до хода»: the damage at each enemy from each zone of `can` (seaPlan.ts); without it the plaque names the enemies only. */
  shots?: ReadonlyMap<number, readonly { code: string; damage: number }[]>;
  /** A move planned but not made: the ship is drawn at `to` already, a line shows the way from `from`, and on to `end` (a current). */
  way?: { from: number; to: number; end: number | null } | null;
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
type Box = [number, number, number, number];
/** Where a plaque may move from its place (SVG units), nearest first. */
const DY = Array.from({ length: 25 }, (_, i) => (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 4);

/**
 * Wave 4, «что даст зона»: a plaque on each zone the picked ship may go to (texts.ts, zoneGain) — under the ships of the
 * zone and their reach tags, inside the chart; a plaque that would touch one already placed moves up or down a step.
 */
function gainPlaques(
  map: SeaMap,
  centres: [number, number][],
  can: ReadonlySet<number>,
  gainOf: (z: number) => ReturnType<typeof zoneGain>,
  obstacles: Box[],
  o: { grid: boolean; big: boolean; h: number; w: number },
) {
  const placed: Box[] = [...obstacles];
  const hit = (b: Box) => placed.some((q) => b[0] < q[2] + 2 && q[0] < b[2] + 2 && b[1] < q[3] + 2 && q[1] < b[3] + 2);
  // A plaque belongs to its zone: its middle lies on one of the zone's fine hexes.
  const inZone = (z: number, x: number, y: number) =>
    !map.hexes?.[z]?.length || map.hexes[z].some(([hx, hy]) => {
      const [px, py] = hexCentre(hx, hy);
      return Math.hypot(px - x, py - y) < R * 0.95;
    });
  return [...can]
    .sort((a, b) => centres[a][1] - centres[b][1] || centres[a][0] - centres[b][0])
    .map((z) => {
      if (map.cells[z]?.type === 'island') return null;
      const gain = gainOf(z);
      if (!gain.length) return null;
      const [cx, cy] = centres[z];
      const list = o.grid ? gain.slice(0, 1) : gain;
      const all = list.map((g) => g.text).join(' · ');
      const k = o.grid ? 0.72 : 1;
      // The zone's name rides on the plaque (the novice could not name a zone on a phone, where names are hidden); where
      // two lines do not fit in the zone, one line (the name is in the card of the zone).
      const fit = (name: string, text: string) => {
        const wd = (Math.max(text.length * (o.big ? 7.8 : 5.5), name.length * (o.big ? 6.6 : 5)) + 12) * k;
        const hh = (name ? (o.big ? 33 : 26) : o.big ? 18 : 14) * k;
        const box = (x: number, y: number): Box => [x - wd / 2, y - hh / 2, x + wd / 2, y + hh / 2];
        const y0 = o.grid ? cy + 11 : cy + 4;
        for (const dy of DY) {
          for (const dx of [0, -0.5, 0.5, -1, 1]) {
            const x = cx + dx * R;
            const y = y0 + dy;
            const b = box(x, y);
            if (b[0] < 0 || b[2] > o.w || b[1] < 0 || b[3] > o.h || hit(b) || !inZone(z, x, y)) continue;
            return { x, y, wd: wd / k, hh: hh / k, b };
          }
        }
        return null;
      };
      const full = o.grid ? null : fit(map.cells[z].label ?? '', all);
      // Too tight for all of it (a phone, a ship in the zone): the first thing only.
      const whole = full ?? fit('', all);
      const text = whole ? all : list[0].text;
      const at = whole ?? fit('', text);
      if (!at) return null;
      const name = full ? (map.cells[z].label ?? '') : '';
      placed.push(at.b);
      const { x, y, wd, hh } = at;
      return (
        <g
          key={`gain${z}`}
          className={`sm-gain${list[0].warm ? ' sm-gain-warm' : ''}${list.some((g) => g.harm) ? ' sm-gain-harm' : ''}`}
          transform={`translate(${x} ${y}) scale(${k})`}
          data-gain={z}
          pointerEvents="none"
        >
          <rect x={-wd / 2} y={-hh / 2} width={wd} height={hh} rx={name ? 6 : hh / 2} />
          {name && (
            <text y={o.big ? -3.5 : -2.8} className="sm-gain-name">
              {name}
            </text>
          )}
          <text y={name ? (o.big ? 10.5 : 8.8) : o.big ? 4.2 : 3.4}>{text}</text>
        </g>
      );
    });
}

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
  // Zones whose name rides on a plaque of «что даст зона» (wave 4): the plain name gives way to it.
  // The rules of the game when the caller gives none (the table's sheet): those of a sea-map game (seaGameRedesign).
  const rulesNow: SeaRules = p.rules ?? { ...(map.grid === 'hex' ? HEX_GAME_RULES : SEA_GAME_RULES), map: map.id };
  // The enemies the picked ship would reach from a zone it may go to («Залп по И» on the plaque); `aim` says which zones.
  const me = selected ? ships.find((x) => x.code === selected) : undefined;
  const aimAt = (z: number): boolean | string[] => {
    if (!p.aim?.has(z)) return false;
    if (!me) return true;
    const r = rulesNow;
    const list = ships.filter((e) => e.side !== me.side && !e.sunk && !e.submerged && fireReach(map, r, z, e.pos) < 2).map((e) => e.code);
    return list.length ? list : true;
  };
  const gainOf = (z: number) => {
    const known = p.shots?.get(z);
    if (!p.shots) return zoneGain(map, rulesNow, z, cells?.loot, aimAt(z), p.round);
    const list = zoneGain(map, rulesNow, z, cells?.loot, false, p.round);
    const at = (known ?? []).map((x) => `${x.code} ${x.damage}`).join(map.grid === 'hex' ? ' ' : ', ');
    return at ? [{ text: map.grid === 'hex' ? at : `Урон: ${at}`, warm: true, harm: false }, ...list].slice(0, 2) : list;
  };
  // With a move planned the plaques of the other zones give way to its line.
  const gaining = picking && !p.way;
  const gainZones = new Set(gaining && map.grid !== 'hex' ? [...can].filter((z) => gainOf(z).length > 0) : []);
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
        // A ship in the zone stands on its centre with its hull seal above right: the mark and the chest go higher (wave 4:
        // the shoal dots and the chest lay under the seal of a ship at its start).
        const iy = Math.max(16, cy - 22 - (byZone.get(z)?.length ? (v3 ? 14 : 12) * scale : 0));
        return (
          <g key={`z${z}`} pointerEvents="none">
            <Icon type={c.type} x={cx} y={iy} to={c.to === null ? null : st.centres[c.to]} from={[cx, cy]} owner={cells?.fort[z]} />
            {cells?.loot.includes(z) && <ChestIcon x={cx + (v3 ? 26 : 16)} y={iy} />}
            {c.label && v3 && labelAt[z] && !hiddenLabel.has(z) && !gainZones.has(z) && <V3Label x={labelAt[z]![0]} y={labelAt[z]![1]} text={c.label} />}
            {c.label && !v3 && !gainZones.has(z) && (
              // Below a reach tag of a ship in the zone («нет» lay on «Северо-восток», wave 4).
              <text x={cx} y={cy + ((byZone.get(z) ?? []).some((x) => reach?.[x.code]) ? 46 : rulesNow.bow && byZone.get(z)?.length ? 42 : 32)} className="sm-label">
                {c.label}
              </text>
            )}
          </g>
        );
      })}
      {gaining &&
        gainPlaques(
          map,
          st.centres,
          can!,
          gainOf,
          // What a plaque must not cover: the ships with their hull seals and reach tags, the marks of the zones.
          [
            ...ships
              .filter((x) => !x.sunk)
              .map((x): Box => {
                const [px, py] = placeOf(x);
                const k = scaleOf(x);
                const long = rulesNow.bow ? ((cells?.axis?.[x.code] ?? 'v') === 'h' ? [32, 22] : [24, 32]) : [24, 20];
                return [px - long[0] * k, py - 22 * k, px + long[0] * k, py + Math.max(long[1], reach?.[x.code] ? (v3 ? 40 : 33) : 0) * k];
              }),
            ...map.cells.flatMap((c, z): Box[] => {
              if (c.type === 'island' || grid) return [];
              const [cx, cy] = st.centres[z];
              const out: Box[] = [];
              if (c.type !== 'sea') out.push([cx - 15, cy - 33, cx + 15, cy - 11]);
              if (cells?.loot.includes(z)) out.push([cx + (v3 ? 18 : 8), cy - 31, cx + (v3 ? 34 : 24), cy - 13]);
              // The mark of the proba in the zone: the galleon, the whirlpool.
              const r = galleonZone(map, rulesNow, p.round ?? 1) === z ? 12 : rulesNow.mech?.includes('maelpool') && map.mech.maelpool?.includes(z) ? 9.5 : 0;
              const m = markAt(map, z, st.centres[z]);
              if (r) out.push([m.x - r, m.y - r, m.x + r, m.y + r]);
              return out;
            }),
          ],
          { grid, big, h, w },
        )}
      {p.rules?.mech?.length ? <MechMarks map={map} rules={p.rules} round={p.round ?? 1} centres={st.centres} w={w} prize={cells?.prize} /> : null}
      {p.way && <Way from={st.centres[p.way.from]} to={st.centres[p.way.to]} end={p.way.end === null ? null : st.centres[p.way.end]} />}
      {p.rules?.mech?.includes('convoy') &&
        // «Конвой» (wave 4: a hint on the map): two ships of one team in one zone wear a double chevron between them —
        // this pair goes one zone farther in its move.
        [...byZone.entries()].flatMap(([z, list]) =>
          (['ПИРАТЫ', 'КОМПАНИЯ'] as Side[]).flatMap((side) => {
            const pair = list.filter((x) => x.side === side && !x.submerged);
            if (pair.length < 2) return [];
            const [a, b] = pair.map(placeOf);
            const [mx, my] = [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) + 24 * scale];
            return [
              <g key={`cv${z}${side}`} className="smm smm-convoy" transform={`translate(${mx} ${my}) scale(${scale})`} pointerEvents="none">
                <rect x={-10} y={-6} width={20} height={12} rx={6} className="smm-plate" />
                <path d="M-6 -3l3 3l-3 3M1 -3l3 3l-3 3" className="smm-line" />
                <title>Конвой: пара идёт на 1 зону дальше</title>
              </g>,
            ];
          }),
        )}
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
                {rulesNow.bow && <HullMark axis={cells?.axis?.[x.code] ?? 'v'} pir={pir} y={v3 ? 3 : 0} k={grid ? 0.74 : 1} />}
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
                  <g className={`sm-reach${r.ok ? '' : ' sm-reach-no'}`} transform={grid ? `translate(0 ${rulesNow.bow ? 16 : 9}) scale(0.8)` : v3 ? 'translate(0 31)' : 'translate(0 25)'}>
                    <rect x={-19} y={-8} width={38} height={13} rx={3} />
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

/**
 * «Борт и нос» (the proba «pole»): how a ship lies on the chart — a hull seen from above under the token, along the chart or
 * across it, with the gun ports along its sides: where the ticks look, all its Guns fire.
 */
function HullMark({ axis, pir, y = 0, k = 1 }: { axis: 'h' | 'v'; pir: boolean; y?: number; k?: number }) {
  return (
    <g className={`sm-hull ${pir ? 'p' : 'c'}`} transform={`translate(0 ${y}) rotate(${axis === 'h' ? 0 : 90}) scale(${k} 1)`} data-axis={axis}>
      <path d="M-12 -12V-18M0 -13V-19M12 -11V-17M-12 12V18M0 13V19M12 11V17" className="sm-hull-guns" />
      <path d="M-23 -9Q-4 -16 12 -11.5Q24 -7 31 0Q24 7 12 11.5Q-4 16 -23 9Z" className="sm-hull-body" />
    </g>
  );
}

/** The way of a planned move: from where the ship stands now to the new zone, and on where the sea carries it. */
function Way({ from, to, end }: { from: [number, number]; to: [number, number]; end: [number, number] | null }) {
  const cut = (a: [number, number], b: [number, number], back: number): [number, number] => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [b[0] - ((b[0] - a[0]) / d) * back, b[1] - ((b[1] - a[1]) / d) * back];
  };
  const moved = from[0] !== to[0] || from[1] !== to[1];
  const tip = end ? cut(to, end, 4) : null;
  const a = tip ? Math.atan2(tip[1] - to[1], tip[0] - to[0]) : 0;
  const wing = (k: number) => `${tip![0] - Math.cos(a + k) * 8} ${tip![1] - Math.sin(a + k) * 8}`;
  return (
    <g className="sm-way" pointerEvents="none">
      {moved && <circle cx={from[0]} cy={from[1]} r={11} className="sm-way-from" />}
      {moved && <path d={`M${cut(to, from, 11).join(' ')}L${to.join(' ')}`} className="sm-way-line" />}
      {tip && <path d={`M${to.join(' ')}L${tip.join(' ')}M${wing(0.5)}L${tip.join(' ')}L${wing(-0.5)}`} className="sm-way-drift" />}
    </g>
  );
}

/** The legend: the special zones of this map, each with its icon (the plain sea has none). */
export function SeaLegend({ map, mech = [], bow = false }: { map: SeaMap; mech?: readonly SeaMech[]; bow?: boolean }) {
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
      <li className="sm-legend-gain">
        {/* Wave 4: the plaques of a picked ship's moves (gainPlaques). */}
        <svg viewBox="-14 -9 28 18" aria-hidden>
          <g className="sm-gain sm-gain-warm">
            <rect x={-13} y={-7} width={26} height={14} rx={7} />
          </g>
        </svg>
        Плашка на зоне — что даст ход туда; «Урон» — кого и на сколько достанет Залп оттуда
      </li>
      {bow && (
        <li>
          <svg viewBox="-32 -22 64 44" aria-hidden>
            <HullMark axis="h" pir />
          </svg>
          Борт бьёт всеми Пушками, нос и корма — одной. Залп в нос или корму врага: +1 урон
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
