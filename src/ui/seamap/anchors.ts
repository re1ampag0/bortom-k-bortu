// Window «Поле и мир 2»: the anchor points of the sea map for the effects («Анимации»): where a zone (or a hex of
// «Клетки») is, where a ship stands, the way a ship goes when it moves. Pure geometry in the SVG units of SeaChart, plus
// one helper that turns them into screen pixels of a drawn chart (`svg.sm-chart`). Signal: docs/coord/signals/pole-mir--anchors.md.
import type { SeaMap } from '../../engine/seaMap';
import type { ShipState } from '../../engine/state';
import { slot, zoneCentre } from './geometry';

export type Pt = [number, number];

const SHIP_ORDER = ['Ж', 'М', 'И', 'Г'];

/** The centre of every zone (index = `pos` of a ship), null for an island cell of a hex grid. */
export function zoneAnchors(map: SeaMap): (Pt | null)[] {
  return map.cells.map((c, z) => (c.type === 'island' || !(map.hexes?.[z]?.length) ? null : zoneCentre(map, z)));
}

/**
 * Where each ship afloat stands on the chart (SVG units), as SeaChart places it: ships sharing a zone sit around its
 * centre in the order Ж, М, И, Г. `big` — the phone layout of SeaChart.
 */
export function shipAnchors(map: SeaMap, ships: readonly ShipState[], big = false): Record<string, Pt> {
  const byZone = new Map<number, ShipState[]>();
  for (const x of [...ships].sort((a, b) => SHIP_ORDER.indexOf(a.code) - SHIP_ORDER.indexOf(b.code))) {
    if (!x.sunk) byZone.set(x.pos, [...(byZone.get(x.pos) ?? []), x]);
  }
  const grid = map.grid === 'hex';
  const out: Record<string, Pt> = {};
  for (const [z, list] of byZone) {
    const c = zoneCentre(map, z);
    list.forEach((x, i) => (out[x.code] = slot(c, i, list.length, grid ? 8.5 : big ? 20 : 14)));
  }
  return out;
}

/**
 * The way of a move from zone `from` to zone `to`: the centres of the zones on a shortest way by water (both ends
 * included). A move through a reef passes it, so the path shows where the ship got hurt. Empty when there is no way.
 */
export function movePath(map: SeaMap, from: number, to: number): Pt[] {
  if (from === to) return [zoneCentre(map, from)];
  const prev = new Map<number, number>([[from, -1]]);
  const queue = [from];
  while (queue.length && !prev.has(to)) {
    const a = queue.shift()!;
    for (const b of map.adj[a]) if (!prev.has(b)) (prev.set(b, a), queue.push(b));
  }
  if (!prev.has(to)) return [];
  const way: number[] = [];
  for (let z = to; z !== -1; z = prev.get(z)!) way.unshift(z);
  return way.map((z) => zoneCentre(map, z));
}

/** SVG units of a drawn chart → page pixels (CSS px from the top left of the viewport). */
export function toScreen(svg: SVGSVGElement, p: Pt): Pt {
  const m = svg.getScreenCTM();
  if (!m) return p;
  return [m.a * p[0] + m.c * p[1] + m.e, m.b * p[0] + m.d * p[1] + m.f];
}
