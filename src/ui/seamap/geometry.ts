// Window «Поле и мир»: the geometry of a zone map drawn on fine hexes (pointy top, odd rows shifted right by half).
import type { SeaMap } from '../../engine/seaMap';

export const R = 20;
export const HW = Math.sqrt(3) * R;

/** The centre of the fine hex (x, y) in SVG units. */
export function hexCentre(x: number, y: number): [number, number] {
  return [(x + (y % 2 === 1 ? 0.5 : 0) + 0.5) * HW, R + y * 1.5 * R];
}

/** The six corners, clockwise from the upper right; edge k (corner k → k+1) faces the neighbour in direction k. */
export function hexCorners(x: number, y: number, r = R): [number, number][] {
  const [cx, cy] = hexCentre(x, y);
  return [0, 1, 2, 3, 4, 5].map((k) => {
    const a = ((60 * k - 30) * Math.PI) / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
}

export function hexPoints(x: number, y: number, r = R): string {
  return hexCorners(x, y, r)
    .map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`)
    .join(' ');
}

const ODD = [[1, 0], [1, 1], [0, 1], [-1, 0], [0, -1], [1, -1]];
const EVEN = [[1, 0], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1]];

export function neighbour(x: number, y: number, k: number): [number, number] {
  const [dx, dy] = (y % 2 === 1 ? ODD : EVEN)[k];
  return [x + dx, y + dy];
}

export function mapSize(map: SeaMap): { w: number; h: number } {
  return { w: (map.w + 0.5) * HW, h: 2 * R + (map.h - 1) * 1.5 * R };
}

/** The centre of a zone in SVG units (the mean of its hexes). */
export function zoneCentre(map: SeaMap, zone: number): [number, number] {
  const hexes = map.hexes?.[zone] ?? [];
  const pts = hexes.map(([x, y]) => hexCentre(x, y));
  return [pts.reduce((n, p) => n + p[0], 0) / pts.length, pts.reduce((n, p) => n + p[1], 0) / pts.length];
}

/** Places for up to four ships in one zone, around its centre. */
export function slot(centre: [number, number], i: number, n: number, d = 14): [number, number] {
  if (n <= 1) return centre;
  const e = (d * 12) / 14;
  const offs = n === 2 ? [[-d, 0], [d, 0]] : [[-d, -e], [d, -e], [-d, e], [d, e]];
  const [dx, dy] = offs[i % offs.length];
  return [centre[0] + dx, centre[1] + dy];
}
