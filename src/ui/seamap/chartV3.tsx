// Window «Поле и мир 2»: the sea map in the new look «Каюта капитана» (`?look=v3`), drawn as the engraved chart of the
// Caribbean of the print kit (tools/print/map/chart.ts): a parchment sheet with a torn edge, stains and folds, a
// chequered neatline; coasts with capes and bays, dense water-lines fading out to sea, the shore stipple, a cast shadow
// and a hatched shaded rim, engraved ranges and hills (light from the upper left); the water in one sepia-and-sea
// family — ripples with glints, shoals lighter, reefs with rocks in foam, currents in stream arrows, fog in layered banks;
// a fort with cannons and a flag, wreckage afloat; the wind rose, the cartouche and the scale of the print chart in the
// strip under the map; plain italic lettering. Static layers only: SeaChart puts them under its own hexes and ships,
// which keep their behaviour. Own SVG; no blur, no filters (docs/ui/RULES.md п. 17).
import type { SeaMap } from '../../engine/seaMap';
import parchUrl from '../look/tex/parchment.webp';
import { HW, R, hexCentre, hexCorners, neighbour, zoneCentre } from './geometry';

type P = [number, number];

/** A seeded hash of a point: the same jitter for the same corner, so the chart is the same on every device. */
function hash(x: number, y: number, k = 0): number {
  let h = Math.imul(Math.round(x * 10) + 7919 * k, 374761393) ^ Math.imul(Math.round(y * 10) + 31 * k, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const pathOf = (pts: P[], close = true) => 'M' + pts.map(([x, y]) => `${r1(x)} ${r1(y)}`).join('L') + (close ? 'Z' : '');

/** Chaikin's corner cutting: a hexagonal outline becomes a coast. */
function smooth(loop: P[], times: number): P[] {
  let pts = loop;
  for (let t = 0; t < times; t++) {
    const out: P[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i];
      const [bx, by] = pts[(i + 1) % pts.length];
      out.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
    }
    pts = out;
  }
  return pts;
}

/** Periodic value noise on [0, n): the same at 0 and n, so a closed outline has no seam. */
function noise1(t: number, n: number, k: number): number {
  const i = Math.floor(t);
  const f = t - i;
  const u = f * f * (3 - 2 * f);
  const a = hash(((i % n) + n) % n, 0, k);
  const b = hash((((i + 1) % n) + n) % n, 0, k);
  return a + (b - a) * u;
}

/** The signed area of a loop (its sign says which side is out). */
function areaOf(loop: P[]): number {
  let a = 0;
  for (let i = 0; i < loop.length; i++) {
    const [ax, ay] = loop[i];
    const [bx, by] = loop[(i + 1) % loop.length];
    a += ax * by - bx * ay;
  }
  return a / 2;
}

/**
 * A loop pushed in and out along its normal: a long wave of `l1` units and amplitude `a1`, a short one of `l2` and `a2`
 * (seed `k`). Coasts get capes and bays; the water-lines a slight waver, as the engraver's hand.
 */
export function wobble(loop: P[], l1: number, a1: number, l2: number, a2: number, k: number): P[] {
  const n = loop.length;
  const s: number[] = [0];
  for (let i = 1; i <= n; i++) s.push(s[i - 1] + Math.hypot(loop[i % n][0] - loop[i - 1][0], loop[i % n][1] - loop[i - 1][1]));
  const per = s[n] || 1;
  const n1 = Math.max(3, Math.round(per / l1));
  const n2 = Math.max(5, Math.round(per / l2));
  const out = areaOf(loop) > 0 ? 1 : -1;
  return loop.map(([x, y], i) => {
    const [px, py] = loop[(i + n - 1) % n];
    const [qx, qy] = loop[(i + 1) % n];
    const len = Math.hypot(qx - px, qy - py) || 1;
    const nx = (out * (qy - py)) / len;
    const ny = (-out * (qx - px)) / len;
    const d = (noise1((s[i] / per) * n1, n1, k) - 0.5) * 2 * a1 + (noise1((s[i] / per) * n2, n2, k + 1) - 0.5) * 2 * a2;
    return [x + nx * d, y + ny * d] as P;
  });
}

/** Is a point inside any of the loops (even-odd)? */
function inLoops(loops: { loop: P[] }[], x: number, y: number): boolean {
  let c = false;
  for (const { loop: p } of loops) {
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
    }
  }
  return c;
}

/** The distance from a point to the nearest coast. */
function coastDist(loops: { loop: P[] }[], x: number, y: number): number {
  let best = Infinity;
  for (const { loop: p } of loops) {
    for (let i = 0; i < p.length; i++) {
      const [ax, ay] = p[i];
      const [bx, by] = p[(i + 1) % p.length];
      const dx = bx - ax;
      const dy = by - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
    }
  }
  return best;
}

/** A seeded generator (mulberry32): the same mountains on every device. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The land hexes of a map (zone maps: '.' cells; «Клетки»: island cells). */
function landHexes(map: SeaMap): P[] {
  if (map.grid === 'hex') return map.cells.filter((c) => c.type === 'island').map((c) => [c.x, c.y]);
  return (map.land ?? []) as P[];
}

/**
 * The coasts: closed outlines of the land blobs (the edges of land hexes that face water or the edge of the map),
 * chained into loops, jittered a little and smoothed. Each loop with its hexes (for the hills).
 */
export function coastLoops(map: SeaMap): { loop: P[]; hexes: P[] }[] {
  const land = new Set(landHexes(map).map(([x, y]) => `${x},${y}`));
  const key = ([x, y]: P) => `${Math.round(x * 10)},${Math.round(y * 10)}`;
  const next = new Map<string, { a: P; b: P; hex: string }>();
  for (const id of land) {
    const [x, y] = id.split(',').map(Number);
    const corners = hexCorners(x, y);
    for (let k = 0; k < 6; k++) {
      const [nx, ny] = neighbour(x, y, k);
      if (land.has(`${nx},${ny}`)) continue;
      const a = corners[k] as P;
      const b = corners[(k + 1) % 6] as P;
      next.set(key(a), { a, b, hex: id });
    }
  }
  const out: { loop: P[]; hexes: P[] }[] = [];
  const used = new Set<string>();
  for (const [start] of next) {
    if (used.has(start)) continue;
    const loop: P[] = [];
    const hexes = new Set<string>();
    let k = start;
    while (!used.has(k) && next.has(k)) {
      used.add(k);
      const seg = next.get(k)!;
      loop.push(seg.a);
      hexes.add(seg.hex);
      k = key(seg.b);
    }
    if (loop.length < 3) continue;
    const jittered = loop.map(([x, y]) => [x + (hash(x, y, 1) - 0.5) * 7, y + (hash(x, y, 2) - 0.5) * 7] as P);
    // Capes and bays: the smoothed outline pushed in and out along its normal by two octaves of seeded noise.
    const [sx, sy] = jittered[0];
    const small = hexes.size < 3;
    out.push({ loop: wobble(smooth(jittered, 3), small ? 11 : 16, small ? 5 : 6.2, small ? 5 : 6, 2.2, Math.floor(hash(sx, sy, 3) * 1000)), hexes: [...hexes].map((h) => h.split(',').map(Number) as P) });
  }
  return out;
}

/** The sheet: a torn edge around the chart (the box of the map with a margin). */
function tornEdge(w: number, h: number, m: number): string {
  const pts: P[] = [];
  const step = 9;
  const edge = (x0: number, y0: number, x1: number, y1: number, k: number) => {
    const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      const d = (hash(x, y, k) - 0.5) * 3.2 + (hash(x, y, k + 9) > 0.93 ? 2.6 : 0);
      pts.push([x + (y1 === y0 ? 0 : d * Math.sign(x0 - w / 2 || 1)), y + (x1 === x0 ? 0 : d * Math.sign(y0 - h / 2 || 1))]);
    }
  };
  edge(-m, -m, w + m, -m, 3);
  edge(w + m, -m, w + m, h + m, 4);
  edge(w + m, h + m, -m, h + m, 5);
  edge(-m, h + m, -m, -m, 6);
  return pathOf(pts);
}

/** Margin of the sheet around the map box (SVG units): neatline, chequered border, torn edge. */
export const V3_MARGIN = 17;
/** The strip under the map (new look): the wind rose, the title cartouche and the scale, off the playing area. */
export const V3_STRIP = 60;

/** Gradients and masks of the new look (one <defs> per chart). `id` keeps two charts on one page apart. */
/** The water-lines: offsets from the coast (SVG units), denser near it, as the print chart. */
const WATER_LINES = [2, 4.2, 6.7, 9.5, 12.6, 16, 19.8, 24];
const WATER_LW = 0.55;

export function V3Defs({ id, w, h, loops }: { id: string; w: number; h: number; loops: { loop: P[] }[] }) {
  const land = loops.map((l) => pathOf(l.loop)).join('');
  // Every water-line its own slight waver (as drawn by hand), not a mechanical offset of the coast.
  const rings = WATER_LINES.map((_, i) => loops.map((l) => pathOf(wobble(l.loop, 9, 0.7 + i * 0.12, 4, 0.25, 50 + i * 7))).join(''));
  const box = { x: -V3_MARGIN, y: -V3_MARGIN, width: w + 2 * V3_MARGIN, height: h + 2 * V3_MARGIN };
  return (
    <defs>
      <pattern id={`${id}-parch`} patternUnits="userSpaceOnUse" width="256" height="256">
        <image href={parchUrl} width="256" height="256" preserveAspectRatio="none" />
      </pattern>
      <radialGradient id={`${id}-vignette`} cx="0.42" cy="0.38" r="0.75">
        <stop offset="0.55" stopColor="#6e4a22" stopOpacity="0" />
        <stop offset="1" stopColor="#6e4a22" stopOpacity="0.42" />
      </radialGradient>
      {/* The lamp light from the upper left on the sheet. */}
      <radialGradient id={`${id}-light`} cx="0.16" cy="0.08" r="0.9">
        <stop offset="0" stopColor="#fffaf0" stopOpacity="0.42" />
        <stop offset="0.45" stopColor="#fffaf0" stopOpacity="0.1" />
        <stop offset="1" stopColor="#fffaf0" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={`${id}-stain`}>
        <stop offset="0.6" stopColor="#8a6a3a" stopOpacity="0" />
        <stop offset="0.86" stopColor="#8a6a3a" stopOpacity="0.16" />
        <stop offset="1" stopColor="#8a6a3a" stopOpacity="0" />
      </radialGradient>
      <linearGradient id={`${id}-land`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#f6ead0" />
        <stop offset="1" stopColor="#e3cfa2" />
      </linearGradient>
      <radialGradient id={`${id}-brass`} cx="0.32" cy="0.28" r="0.85">
        <stop offset="0" stopColor="#f6dc93" />
        <stop offset="0.35" stopColor="#d6aa4e" />
        <stop offset="0.75" stopColor="#8c6424" />
        <stop offset="1" stopColor="#4a3210" />
      </radialGradient>
      <radialGradient id={`${id}-pir`} cx="0.35" cy="0.3" r="0.8">
        <stop offset="0" stopColor="#c45a3c" />
        <stop offset="0.6" stopColor="#8a2e1c" />
        <stop offset="1" stopColor="#4f160c" />
      </radialGradient>
      <radialGradient id={`${id}-com`} cx="0.35" cy="0.3" r="0.8">
        <stop offset="0" stopColor="#5f86b2" />
        <stop offset="0.6" stopColor="#2d4f7a" />
        <stop offset="1" stopColor="#152840" />
      </radialGradient>
      <radialGradient id={`${id}-seal`} cx="0.35" cy="0.3" r="0.8">
        <stop offset="0" stopColor="#fbf1d8" />
        <stop offset="1" stopColor="#d9c08c" />
      </radialGradient>
      {/* The water-lines: one mask, outer rings first, each a band of a stroke minus a narrower one; an inner ring's black
          wipes the outer ones where two islands' rings meet, so they merge as on the print chart. Fainter out to sea. */}
      <mask id={`${id}-wl`} maskUnits="userSpaceOnUse" {...box}>
        <rect {...box} fill="#000" />
        {WATER_LINES.map((_, j) => {
          const i = WATER_LINES.length - 1 - j;
          const g = Math.round(255 * (1 - i / (WATER_LINES.length + 1)) ** 0.9);
          return (
            <g key={i}>
              <path d={rings[i]} fill="none" stroke={`rgb(${g},${g},${g})`} strokeWidth={2 * WATER_LINES[i]} strokeLinejoin="round" />
              <path d={rings[i]} fill="#000" stroke="#000" strokeWidth={2 * WATER_LINES[i] - 2 * WATER_LW} strokeLinejoin="round" />
            </g>
          );
        })}
      </mask>
      {/* The shaded side of the land: the land minus itself moved to the upper left (light from there). */}
      <mask id={`${id}-shade`} maskUnits="userSpaceOnUse" {...box}>
        <path d={land} fill="#fff" />
        <path d={land} fill="#000" transform="translate(-4.5 -4.2)" />
      </mask>
      <pattern id={`${id}-p-lhatch`} patternUnits="userSpaceOnUse" width="2.2" height="2.2" patternTransform="rotate(40)">
        <line x1="0" y1="0" x2="0" y2="2.2" className="v3p-lhatch" />
      </pattern>
      {/* The kinds of zone told apart by drawing, not only by tint (a phone): stipple, breakers, haze. */}
      <pattern id={`${id}-p-shoal`} patternUnits="userSpaceOnUse" width="6" height="6">
        <circle cx="1.5" cy="1.5" r="0.8" className="v3p-dot" />
        <circle cx="4.5" cy="4.4" r="0.6" className="v3p-dot" />
      </pattern>
      <pattern id={`${id}-p-reef`} patternUnits="userSpaceOnUse" width="11" height="10">
        <path d="M2.5 2.2l2.4 2.4M4.9 2.2l-2.4 2.4M7.8 7.2l2 2M9.8 7.2l-2 2" className="v3p-cross" />
        <path d="M0.5 8.2q1.3 -1 2.6 0t2.6 0" className="v3p-break" />
      </pattern>
      <pattern id={`${id}-p-fog`} patternUnits="userSpaceOnUse" width="16" height="5">
        <path d="M0 3q4 -2.6 8 0t8 0" className="v3p-haze" />
      </pattern>
      <clipPath id={`${id}-box`}>
        <rect x={0} y={0} width={w} height={h} />
      </clipPath>
      <clipPath id={`${id}-land-clip`}>
        <path d={land} />
      </clipPath>
      {/* The sea alone: zone outlines (the move, the choice) stop at the drawn coast, not at the hex under it. */}
      <mask id={`${id}-sea`} maskUnits="userSpaceOnUse" {...box}>
        <rect {...box} fill="#fff" />
        <path d={land} fill="#000" />
      </mask>
    </defs>
  );
}

/** The parchment sheet: torn edge, texture, stains, folds, vignette, the chequered neatline. */
export function V3Sheet({ id, w, h: hMap }: { id: string; w: number; h: number }) {
  // The sheet holds the map and the strip under it; the inner neatline frames the map, a second one the strip.
  const h = hMap + V3_STRIP;
  const edge = tornEdge(w, h, V3_MARGIN - 2);
  const n = Math.round(w / 24);
  const m = Math.round(h / 24);
  const checks: JSX.Element[] = [];
  const b = 7; // the chequered bar sits between −b and −b+3 outside the box
  for (let i = 0; i < n; i++) {
    if (i % 2) continue;
    const x0 = (w / n) * i;
    checks.push(<rect key={`t${i}`} x={x0} y={-b} width={w / n} height={3} />, <rect key={`b${i}`} x={w - x0 - w / n} y={h + b - 3} width={w / n} height={3} />);
  }
  for (let i = 0; i < m; i++) {
    if (i % 2) continue;
    const y0 = (h / m) * i;
    checks.push(<rect key={`l${i}`} x={-b} y={h - y0 - h / m} width={3} height={h / m} />, <rect key={`r${i}`} x={w + b - 3} y={y0} width={3} height={h / m} />);
  }
  return (
    <g className="v3c-sheet" pointerEvents="none" data-art-overlap-ok="sheet">
      {/* The shadow of the sheet on the table: drawn, offset right and down (light from the upper left). */}
      <path d={edge} transform="translate(3 4)" className="v3c-sheet-shadow" />
      <path d={edge} fill="#efe2c6" />
      <path d={edge} fill={`url(#${id}-parch)`} opacity="0.85" />
      <circle cx={w * 0.78} cy={h * 0.74} r={h * 0.2} fill={`url(#${id}-stain)`} />
      <circle cx={w * 0.12} cy={h * 0.18} r={h * 0.13} fill={`url(#${id}-stain)`} />
      <path d={`M${w / 2} ${-V3_MARGIN} V${h + V3_MARGIN}`} className="v3c-fold-dark" />
      <path d={`M${w / 2 + 1.2} ${-V3_MARGIN} V${h + V3_MARGIN}`} className="v3c-fold-light" />
      <path d={`M${-V3_MARGIN} ${h / 2} H${w + V3_MARGIN}`} className="v3c-fold-dark" />
      <path d={`M${-V3_MARGIN} ${h / 2 + 1.2} H${w + V3_MARGIN}`} className="v3c-fold-light" />
      <path d={edge} fill={`url(#${id}-vignette)`} />
      <path d={edge} fill={`url(#${id}-light)`} />
      <path d={edge} className="v3c-edge" />
      <rect x={-b} y={-b} width={w + 2 * b} height={h + 2 * b} className="v3c-neat" />
      <rect x={-b + 3} y={-b + 3} width={w + 2 * b - 6} height={h + 2 * b - 6} className="v3c-neat" />
      <g className="v3c-checks">{checks}</g>
      <rect x={-1.5} y={-1.5} width={w + 3} height={hMap + 3} className="v3c-neat-in" />
      <rect x={-1.5} y={hMap + 5} width={w + 3} height={V3_STRIP - 6.5} className="v3c-neat" />
    </g>
  );
}

/** Rhumb lines from the wind rose across the sea (under everything else on the water). */
export function V3Rhumbs({ id, w, h, at }: { id: string; w: number; h: number; at: P }) {
  const len = Math.hypot(w, h);
  return (
    <g className="v3c-rhumbs" clipPath={`url(#${id}-box)`} pointerEvents="none" data-art-overlap-ok="rhumbs">
      {Array.from({ length: 16 }, (_, i) => {
        const a = (i * Math.PI) / 8;
        return <line key={i} x1={at[0]} y1={at[1]} x2={at[0] + Math.cos(a) * len} y2={at[1] + Math.sin(a) * len} className={i % 4 === 0 ? 'v3c-rhumb-main' : i % 2 ? 'v3c-rhumb-third' : 'v3c-rhumb-half'} />;
      })}
    </g>
  );
}

/**
 * The strip under the map: the wind rose at the left (its rhumbs run over the sea), the title in a cartouche with
 * scrolls in the middle, a scale of leagues at the right — as the margin of the print chart.
 */
export function V3Strip({ w, h, name }: { w: number; h: number; name: string }) {
  const y = h + V3_STRIP / 2 + 2.5;
  const sl = Math.min(110, w * 0.2);
  const sx = w - sl - 14;
  // The cartouche fits between the rose (left) and the scale (right); the title shrinks to fit a narrow sheet.
  const left = V3_STRIP + 16;
  // A narrow sheet («Клетки») has no room for the scale: the cartouche takes it.
  const scale = w >= 420;
  const right = scale ? sx - 14 : w - 10;
  const cx = (left + right) / 2;
  const tw = Math.min(right - left, Math.max(120, name.length * 9.6 + 60));
  const fs = Math.min(17, (tw - 40) / (name.length * 0.6));
  // The plate is drawn at 1 and scaled to the strip; the title is set outside the scale, so it keeps its size.
  const K = 1.32;
  const bars = Array.from({ length: 5 }, (_, i) => (
    <rect key={i} x={r1(sx + (sl / 5) * i)} y={r1(y + 1)} width={r1(sl / 5)} height={3.2} className={i % 2 ? 'v3c-scale-lit' : 'v3c-scale-dark'} />
  ));
  return (
    <g className="v3c-strip" pointerEvents="none" data-art-overlap-ok="strip">
      <V3Rose at={roseInStrip(h)} r={V3_STRIP / 2 - 5} />
      {/* The cartouche: a double-framed plate with scrolled ends and corner leaves, a shadow to the lower right. */}
      <g transform={`translate(0 ${r1(y)}) scale(1 ${K}) translate(0 ${r1(-y)})`}>
      <path d={`M${r1(cx - tw / 2 + 2.4)} ${r1(y - 10.4)}h${r1(tw)}v23h${r1(-tw)}z`} className="v3c-cart-shadow" />
      <path
        d={`M${r1(cx - tw / 2)} ${r1(y - 13)}h${r1(tw)}q-5 6.5 0 13q-5 6.5 0 13h${r1(-tw)}q5 -6.5 0 -13q5 -6.5 0 -13z`}
        className="v3c-cart"
      />
      <path d={`M${r1(cx - tw / 2 + 5)} ${r1(y - 10.6)}h${r1(tw - 10)}v21.2h${r1(-(tw - 10))}z`} className="v3c-cart-rule" />
      <path d={`M${r1(cx - tw / 2 + 6.6)} ${r1(y - 9)}h${r1(tw - 13.2)}v18h${r1(-(tw - 13.2))}z`} className="v3c-cart-rule v3c-cart-rule-thin" />
      {[-1, 1].map((sx) =>
        [-1, 1].map((sy) => (
          <path
            key={`${sx}${sy}`}
            d={`M${r1(cx + sx * (tw / 2 - 5))} ${r1(y + sy * 10.6)}q${r1(sx * 2.6)} ${r1(sy * 0.4)} ${r1(sx * 3.4)} ${r1(sy * 2.6)}q${r1(-sx * 2)} ${r1(-sy * 0.2)} ${r1(-sx * 3.4)} ${r1(-sy * 2.6)}z`}
            className="v3c-cart-leaf"
          />
        )),
      )}
      <path
        d={`M${r1(cx - tw / 2 - 2)} ${r1(y)}c-6 -5 -12 3 -6 6c3 1.5 5 -2 3 -3M${r1(cx + tw / 2 + 2)} ${r1(y)}c6 -5 12 3 6 6c-3 1.5 -5 -2 -3 -3`}
        className="v3c-cart-scroll"
      />
      </g>
      <text x={r1(cx)} y={r1(y + fs * 0.32)} className="v3c-cart-title" style={{ fontSize: `${r1(fs)}px` }}>
        {name}
      </text>
      {/* The scale: five bars of a league, ink and paper in turn, ticks and figures above. */}
      {scale && <g className="v3c-scale">
        {bars}
        <rect x={sx} y={r1(y + 1)} width={sl} height={3.2} className="v3c-scale-frame" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <path key={i} d={`M${r1(sx + (sl / 5) * i)} ${r1(y + 1)}v-2.4`} className="v3c-scale-tick" />
        ))}
        <text x={r1(sx + sl / 2)} y={r1(y - 4)} className="v3c-scale-text">
          Морских лиг
        </text>
      </g>}
    </g>
  );
}

/** Where the rose stands in the strip (the rhumbs start there). */
export function roseInStrip(h: number): P {
  return [V3_STRIP / 2 + 6, h + V3_STRIP / 2 + 2.5];
}

/**
 * The wind rose of the print chart (tools/print/map/chart.ts, ported): 32 points — the cardinal ones long, split dark and
 * light, the half and quarter ones in the second and third ink — rings of degrees, a fleur-de-lis over the north and a
 * small cross at the east, as on the old charts.
 */
export function V3Rose({ at: c, r: R0 }: { at: P; r: number }) {
  const [cx, cy] = c;
  const R = R0 * 1.12;
  const pt = (a: number, d: number) => `${r1(cx + d * Math.sin(a))} ${r1(cy - d * Math.cos(a))}`;
  const ray = (a: number, len: number, wid: number, cls: string, key: string) => (
    <g key={key}>
      <path d={`M${pt(a, 0)}L${pt(a - Math.PI / 2, wid)}L${pt(a, len)}Z`} className={`${cls} v3c-dark`} />
      <path d={`M${pt(a, 0)}L${pt(a + Math.PI / 2, wid)}L${pt(a, len)}Z`} className={`${cls} v3c-lit`} />
    </g>
  );
  let ticks = '';
  for (let i = 0; i < 64; i++) {
    const a = (i * Math.PI) / 32;
    ticks += `M${pt(a, R * 0.8)}L${pt(a, R * (i % 2 ? 0.84 : 0.88))}`;
  }
  const rays: JSX.Element[] = [];
  for (let i = 0; i < 16; i++) rays.push(ray(Math.PI / 16 + (i * Math.PI) / 8, R * 0.5, R * 0.035, 'v3c-rose-q', `q${i}`));
  for (let i = 0; i < 8; i++) rays.push(ray(Math.PI / 8 + (i * Math.PI) / 4, R * 0.62, R * 0.055, 'v3c-rose-h', `h${i}`));
  for (let i = 0; i < 4; i++) rays.push(ray(Math.PI / 4 + (i * Math.PI) / 2, R * 0.7, R * 0.08, 'v3c-rose-i', `i${i}`));
  for (let i = 0; i < 4; i++) rays.push(ray((i * Math.PI) / 2, i ? R * 0.86 : R * 0.74, R * 0.11, 'v3c-rose-c', `c${i}`));
  const fs = (R * 0.22) / 10;
  return (
    <g className="v3c-rose" pointerEvents="none" data-art-overlap-ok="rose">
      <circle cx={cx} cy={cy} r={r1(R * 0.88)} className="v3c-rose-ring" />
      <circle cx={cx} cy={cy} r={r1(R * 0.8)} className="v3c-rose-ring-in" />
      <path d={ticks} className="v3c-rose-tick" />
      {rays}
      <circle cx={cx} cy={cy} r={r1(R * 0.07)} className="v3c-rose-hub" />
      <circle cx={cx} cy={cy} r={r1(R * 0.025)} className="v3c-rose-pin" />
      <path
        transform={`translate(${r1(cx)} ${r1(cy - R * 0.8)}) scale(${r1(fs * 100) / 100})`}
        d="M0 -12C3 -8 3.4 -4 1.4 0C4 -2 7 -3 8.6 -1C10 1 8 3.6 6 2.6C7 1.4 6.2 0 4.6 0.4C3 0.8 2 2.6 1.6 4H-1.6C-2 2.6 -3 0.8 -4.6 0.4C-6.2 0 -7 1.4 -6 2.6C-8 3.6 -10 1 -8.6 -1C-7 -3 -4 -2 -1.4 0C-3.4 -4 -3 -8 0 -12ZM-3.4 4.6H3.4V6H-3.4Z"
        className="v3c-rose-lily"
      />
      <path d={`M${r1(cx + R * 0.95)} ${r1(cy - R * 0.06)}v${r1(R * 0.12)}M${r1(cx + R * 0.95 - R * 0.04)} ${r1(cy - R * 0.02)}h${r1(R * 0.08)}`} className="v3c-rose-cross" />
    </g>
  );
}

/**
 * The land as on the print chart: the water-lines fading out to sea and the stipple of the shore on the water side,
 * a cast shadow on the water to the lower right, the land a lighter paper with a wash and a row of dots inside the
 * coast, the shaded (lower right) rim hatched, engraved ranges and hills with trees on the low ground, the coast a
 * heavy line with a finer one over it.
 */
export function V3Land({ id, loops }: { id: string; loops: { loop: P[]; hexes: P[] }[] }) {
  const land = loops.map((l) => pathOf(l.loop)).join('');
  // Stipple along the coast on the sea side (the sand and rocks of the shore), denser and bigger at the coast.
  const dots: string[] = [];
  const islets: JSX.Element[] = [];
  loops.forEach((l, li) => {
    const pts = l.loop;
    const out = areaOf(pts) > 0 ? 1 : -1;
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i];
      const [bx, by] = pts[(i + 1) % pts.length];
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const nx = (out * (by - ay)) / len;
      const ny = (-out * (bx - ax)) / len;
      const n = Math.max(1, Math.round(len / 1.5));
      for (let k = 0; k < n; k++) {
        const t = (k + hash(i, k, 31 + li)) / n;
        const d = 1.6 + hash(i, k, 32 + li) ** 2.2 * 7.5;
        if (hash(i, k, 33 + li) > 1.15 - d / 9) continue;
        dots.push(`M${r1(ax + (bx - ax) * t + nx * d)} ${r1(ay + (by - ay) * t + ny * d)}h.01`);
      }
      // Now and then a rock or an islet off the coast, with its own little ring.
      if (hash(i, li, 34) > 0.985) {
        const d = 7 + hash(i, li, 35) * 5;
        const cx = r1(ax + nx * d);
        const cy = r1(ay + ny * d);
        const rr = 0.9 + hash(i, li, 36) * 1.3;
        islets.push(
          <g key={`i${li}-${i}`}>
            <ellipse cx={cx} cy={cy} rx={r1(rr * 2.4)} ry={r1(rr * 1.8)} className="v3c-islet-ring" />
            <ellipse cx={cx} cy={cy} rx={r1(rr * 1.3)} ry={r1(rr)} className="v3c-islet" />
          </g>,
        );
      }
    }
  });
  // Mountains on the land hexes (a range where the island is long), hills on the low ground.
  type Peak = { x: number; y: number; b: number; h: number; m: boolean; k: number };
  const peaks: Peak[] = [];
  loops.forEach((l) => {
    l.hexes.forEach(([hx, hy]) => {
      const [x, y] = hexCentre(hx, hy);
      const big = l.hexes.length > 1;
      const k = hash(x, y, 7);
      const px = x + (hash(x, y, 8) - 0.5) * 8;
      const py = y + 4 + (hash(x, y, 9) - 0.5) * 5;
      const b = (big ? 19 : 16) + k * 7;
      peaks.push({ x: px, y: py, b, h: b * (0.42 + hash(x, y, 10) * 0.2), m: k > 0.22 || big, k });
      if (big && hash(x, y, 11) > 0.45) {
        const sx = px + (hash(x, y, 12) > 0.5 ? 1 : -1) * b * 0.55;
        const sb = b * 0.55;
        peaks.push({ x: sx, y: py + 2.5, b: sb, h: sb * 0.38, m: false, k: hash(x, y, 13) });
      }
    });
  });
  peaks.sort((a, b) => a.y - b.y);
  const life: JSX.Element[] = [];
  // No trees at this scale: at 1366 px they read as pins (wave 3 check); the print chart's islands here are bare too.
  [...peaks.map((q, i) => ({ y: q.y, el: q.m ? <Mountain key={`m${i}`} id={`${id}-m${i}`} {...q} /> : <Hillock key={`h${i}`} {...q} /> }))]
    .sort((a, b) => a.y - b.y)
    .forEach((x) => life.push(x.el));
  return (
    <g className="v3c-land" pointerEvents="none" data-art-overlap-ok="land">
      {/* The water side of the coast is cut at the frame of the sheet (art director, call 2). */}
      <g clipPath={`url(#${id}-box)`}>
        <path d={land} className="v3c-sea-wash v3c-sea-wash-0" />
        <path d={land} className="v3c-sea-wash v3c-sea-wash-1" />
        <rect x={-V3_MARGIN} y={-V3_MARGIN} width="100%" height="100%" mask={`url(#${id}-wl)`} className="v3c-wlines" />
        <path d={dots.join('')} className="v3c-coast-dots" />
        {islets}
        <path d={land} transform="translate(2.6 3.2)" className="v3c-land-shadow" />
      </g>
      <path d={land} fill={`url(#${id}-land)`} />
      <path d={land} fill={`url(#${id}-parch)`} opacity="0.45" />
      <g clipPath={`url(#${id}-land-clip)`}>
        <path d={land} className="v3c-shore" />
        <path d={land} className="v3c-shore-dots" />
        <rect x={-V3_MARGIN} y={-V3_MARGIN} width="100%" height="100%" mask={`url(#${id}-shade)`} className="v3c-land-shade" />
        <rect x={-V3_MARGIN} y={-V3_MARGIN} width="100%" height="100%" mask={`url(#${id}-shade)`} fill={`url(#${id}-p-lhatch)`} />
        {life}
      </g>
      <path d={land} transform="translate(0.7 0.9)" className="v3c-coast-heavy" />
      <path d={land} className="v3c-coast" />
    </g>
  );
}

/**
 * An engraved mountain of the print chart (tools/print/map/chart.ts, ported): two or three sharp peaks of different
 * height on one ragged profile; each peak's ridge runs down to the foot, left of it the lit face (bare paper, a few short
 * strokes), right of it the shaded face washed and hatched down the slope (light from the upper left).
 */
function Mountain({ id, x, y, b, h, k }: { id: string; x: number; y: number; b: number; h: number; k: number }) {
  const rnd = rng(Math.floor(k * 1e6) + Math.round(x * 7 + y * 13));
  const n = b > 19 ? 3 : b > 14 ? 2 : 1;
  const peaks: { t: number; h: number }[] = [];
  for (let i = 0; i < n; i++) peaks.push({ t: n === 1 ? (rnd() - 0.5) * 0.3 : -0.5 + (i + 0.5) / n + (rnd() - 0.5) * 0.18, h: i === 0 && n > 1 ? 0.55 + rnd() * 0.25 : 0.62 + rnd() * 0.38 });
  peaks.reduce((a, q) => (q.h > a.h ? q : a)).h = 1;
  let key: [number, number][] = [[-1, 0]];
  peaks.forEach((q, i) => {
    if (i) {
      const a = peaks[i - 1];
      key.push([(a.t + q.t) / 2 + (rnd() - 0.5) * 0.08, Math.min(a.h, q.h) * (0.6 + rnd() * 0.18)]);
    } else key.push([q.t - (q.t + 1) * 0.55, q.h * (0.36 + rnd() * 0.18)]);
    const sp = 0.07 + rnd() * 0.05;
    key.push([q.t - sp, q.h * (0.86 + rnd() * 0.06)], [q.t, q.h], [q.t + sp * 0.8, q.h * (0.84 + rnd() * 0.06)]);
  });
  const last = peaks[peaks.length - 1];
  key.push([last.t + (1 - last.t) * 0.5, last.h * (0.32 + rnd() * 0.18)], [1, 0]);
  const nk: [number, number][] = [key[0]];
  for (let i = 1; i < key.length; i++) {
    const [a, c] = [key[i - 1], key[i]];
    nk.push([(a[0] + c[0]) / 2 + (rnd() - 0.5) * 0.04, (a[1] + c[1]) / 2 + (rnd() - 0.5) * 0.05 * Math.abs(c[1] - a[1] + 0.3)], c);
  }
  key = nk;
  const pts = key.map(([t, v]) => [x + (t * b) / 2, y - Math.max(0, v) * h] as P);
  const prof = (xx: number) => {
    for (let i = 1; i < pts.length; i++) {
      if (xx <= pts[i][0]) {
        const [a, c] = [pts[i - 1], pts[i]];
        return a[1] + ((c[1] - a[1]) * (xx - a[0])) / Math.max(1e-6, c[0] - a[0]);
      }
    }
    return y;
  };
  const faces: JSX.Element[] = [];
  let ridges = '';
  let lit = '';
  peaks.forEach((q, i) => {
    const px = x + (q.t * b) / 2;
    const py = y - q.h * h;
    const foot = px + b * (0.06 + rnd() * 0.06);
    const bend = px + (foot - px) * 0.35 + b * 0.03;
    const end = i < peaks.length - 1 ? x + (((q.t + peaks[i + 1].t) / 2) * b) / 2 : x + b / 2;
    let face = `M${r1(px)} ${r1(py)}Q${r1(bend)} ${r1(py + (y - py) * 0.5)} ${r1(foot)} ${r1(y)}L${r1(end)} ${r1(y)}`;
    for (const q2 of pts.slice().reverse()) if (q2[0] < end && q2[0] > px) face += `L${r1(q2[0])} ${r1(q2[1])}`;
    face += 'Z';
    let d = '';
    const step = Math.max(0.9, b * 0.06);
    for (let xx = px + step * 0.5; xx < end; xx += step) {
      const t0 = prof(xx);
      d += `M${r1(xx)} ${r1(t0)}L${r1(xx + b * 0.025)} ${r1(t0 + (y - t0) * (0.75 + rnd() * 0.25))}`;
    }
    faces.push(
      <g key={i}>
        <clipPath id={`${id}-${i}`}>
          <path d={face} />
        </clipPath>
        <path d={face} className="v3c-mnt-face" />
        <path d={d} clipPath={`url(#${id}-${i})`} className="v3c-mnt-hatch" />
      </g>,
    );
    ridges += `M${r1(px)} ${r1(py)}Q${r1(bend)} ${r1(py + (y - py) * 0.5)} ${r1(foot)} ${r1(y - (y - py) * 0.12)}`;
    for (let j = 1; j <= 2; j++) {
      const xx = px - b * 0.06 * j - b * 0.03;
      const t0 = prof(xx);
      if (y - t0 > h * 0.25) lit += `M${r1(xx)} ${r1(t0 + 0.4)}l${r1(-b * 0.015)} ${r1((y - t0) * 0.28)}`;
    }
  });
  return (
    <g className="v3c-mnt">
      <path d={'M' + pts.map(([a, c]) => `${r1(a)} ${r1(c)}`).join('L') + 'Z'} className="v3c-mnt-body" />
      {faces}
      <path d={ridges} className="v3c-mnt-ridge" />
      <path d={lit} className="v3c-mnt-lit" />
      <path d={`M${r1(x - b * 0.55)} ${r1(y + 0.3)}h${r1(b * 1.1)}`} className="v3c-hill-foot" />
    </g>
  );
}

/** A hill of the print chart: a rounded hump, its peak a little off-centre, hachures down the shaded right flank. */
function Hillock({ x, y, b, h, k }: { x: number; y: number; b: number; h: number; k: number }) {
  const pk = (k - 0.5) * 0.3;
  const prof = (t: number) => {
    const u = t < pk ? (t - pk) / (1 + pk) : (t - pk) / (1 - pk);
    return y - h * Math.pow(Math.max(0, 1 - u * u), 0.85);
  };
  const pts: string[] = [];
  for (let i = 0; i <= 20; i++) pts.push(`${r1(x + ((-1 + i / 10) * b) / 2)} ${r1(prof(-1 + i / 10))}`);
  const sh: string[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = pk + (i / 10) * (1 - pk);
    sh.push(`${r1(x + (t * b) / 2)} ${r1(prof(t))}`);
  }
  let d = '';
  const n = Math.max(5, Math.round(b * 0.55));
  for (let i = 0; i < n; i++) {
    const t = pk + 0.04 + (i / n) * (0.96 - pk);
    const top = prof(t);
    const len = (y - top) * (0.55 + 0.4 * (1 - i / n));
    const xx = x + (t * b) / 2;
    d += `M${r1(xx)} ${r1(top + 0.3)}Q${r1(xx + b * 0.02)} ${r1(top + len * 0.5)} ${r1(xx + b * 0.05)} ${r1(top + len)}`;
  }
  return (
    <g className="v3c-hillock">
      <path d={`M${pts.join('L')}Z`} className="v3c-mnt-body" />
      <path d={`M${r1(x + (pk * b) / 2)} ${r1(y)}L${sh.join('L')}Z`} className="v3c-mnt-face" />
      <path d={d} className="v3c-mnt-hatch" />
      <path d={`M${r1(x - b * 0.55)} ${r1(y + 0.3)}h${r1(b * 1.1)}`} className="v3c-hill-foot" />
    </g>
  );
}

/**
 * Soundings: depth figures in italic over the open water, as on the print chart — shallow (1–4) on shoals and reefs,
 * deep (8–47) elsewhere. Kept clear of each zone's centre (its icon and ships), its label and the wind rose; not in
 * currents, fog and forts, whose own marks fill them. Zone maps only: a hex cell is all centre.
 */
export function V3Soundings({ map, labels, rose }: { map: SeaMap; labels: (P | null)[]; rose: { at: P; r: number } }) {
  if (map.grid === 'hex') return null;
  const out: JSX.Element[] = [];
  const clear: P[] = [];
  map.cells.forEach((c, z) => {
    if (c.type === 'island' || !(map.hexes?.[z]?.length)) return;
    const [x, y] = zoneCentre(map, z);
    clear.push([x, y], [x - 20, y], [x + 20, y], [x, y - 22], [x, y + 14]);
  });
  const boxes = labels.flatMap((l, z) => {
    if (!l || !map.cells[z].label) return [];
    const lw = labelWidth(map.cells[z].label!) + 8;
    return [[l[0] - lw / 2 - 4, l[1] - 13, l[0] + lw / 2 + 4, l[1] + 8]];
  });
  (map.hexes ?? []).forEach((hs, z) => {
    const kind = map.cells[z].type;
    if (kind === 'current' || kind === 'fog' || kind === 'fort' || kind === 'island') return;
    hs.forEach(([x, y]) => {
      const [cx, cy] = hexCentre(x, y);
      const ripple = hash(x, y, 11) > 0.5;
      if (ripple || kind === 'sea') {
        // Engraved ripples on the open water: on every cell of the plain sea (its sounding, if any, sits apart), on half
        // of the others.
        if (kind === 'reef') return;
        if (!ripple) {
          const sx = r1(cx + (hash(x, y, 13) - 0.5) * 12);
          const sy = r1(cy + (hash(x, y, 14) - 0.5) * 10);
          const deepS = 8 + Math.floor(hash(x, y, 12) * 40);
          if (!clear.some(([a, b]) => Math.hypot(a - sx, b - sy) < 17) && !boxes.some((b) => sx > b[0] && sx < b[2] && sy > b[1] && sy < b[3]) && Math.hypot(rose.at[0] - sx, rose.at[1] - sy) >= rose.r + 8)
            out.push(
              <text key={`d${x},${y}`} x={sx} y={r1(sy + 2)} className="v3c-sounding">
                {deepS}
              </text>,
            );
        }
        const rx = r1(cx + (ripple ? (hash(x, y, 17) - 0.5) * 12 : hash(x, y, 13) > 0.5 ? -9 : 9));
        const ry = r1(cy + (ripple ? (hash(x, y, 18) - 0.5) * 10 : hash(x, y, 14) > 0.5 ? -8 : 8));
        if (clear.some(([a, b]) => Math.hypot(a - rx, b - ry) < 19)) return;
        if (boxes.some((b) => rx > b[0] - 6 && rx < b[2] + 6 && ry > b[1] && ry < b[3])) return;
        out.push(
          <g key={`w${x},${y}`}>
            <path d={`M${r1(rx - 8)} ${ry}q2 -1.8 4 0t4 0t4 0t4 0M${r1(rx - 5)} ${r1(ry + 3)}q1.8 -1.6 3.6 0t3.6 0t3.6 0M${r1(rx - 1)} ${r1(ry - 3)}q1.5 -1.3 3 0t3 0`} className="v3c-ripple" />
            {/* The glint: a short stroke of light on the crest (the lamp at the upper left). */}
            <path d={`M${r1(rx - 7)} ${r1(ry - 1.6)}q1.2 -1.1 2.6 -0.7M${r1(rx + 1)} ${r1(ry - 1.6)}q1 -0.9 2.2 -0.6M${r1(rx - 3)} ${r1(ry + 1.5)}h2.4M${r1(rx + 0.6)} ${r1(ry - 4.4)}h1.8`} className="v3c-glint" />
          </g>,
        );
        return;
      }
      const px = r1(cx + (hash(x, y, 13) - 0.5) * 12);
      const py = r1(cy + (hash(x, y, 14) - 0.5) * 10);
      if (clear.some(([a, b]) => Math.hypot(a - px, b - py) < 17)) return;
      if (boxes.some((b) => px > b[0] && px < b[2] && py > b[1] && py < b[3])) return;
      if (Math.hypot(rose.at[0] - px, rose.at[1] - py) < rose.r + 8) return;
      const deep = kind === 'shoal' || kind === 'reef' ? 1 + Math.floor(hash(x, y, 12) * 4) : 8 + Math.floor(hash(x, y, 12) * 40);
      out.push(
        <text key={`${x},${y}`} x={px} y={r1(py + 2)} className="v3c-sounding">
          {deep}
        </text>,
      );
    });
  });
  return (
    <g pointerEvents="none" data-art-overlap-ok="soundings">
      {out}
    </g>
  );
}

/** The marks of a zone's kind over its whole area: stippled shoals, reef crosses, fog lines, feathered currents. */
export function V3ZoneMarks({ map, labels = [], lk = 1 }: { id?: string; map: SeaMap; labels?: (P | null)[]; lk?: number }) {
  const out: JSX.Element[] = [];
  // Fog banks are wide and soft, drawn per zone over a feathered haze.
  const fog = new Map<number, JSX.Element[]>();
  // The marks keep off the lettering: a mark of half-size (hw, hh) at (x, y) is left out where it would touch a label.
  const boxes = labels.flatMap((l, z) => (l && map.cells[z].label ? [[l[0] - labelWidth(map.cells[z].label!, lk) / 2, l[1] - 9 * lk, l[0] + labelWidth(map.cells[z].label!, lk) / 2, l[1] + 3 * lk]] : []));
  const labelHit = (x: number, y: number, hw: number, hh: number) => boxes.some((b) => x + hw > b[0] && x - hw < b[2] && y + hh > b[1] && y - hh < b[3]);
  (map.hexes ?? []).forEach((hs, z) => {
    const c = map.cells[z];
    if (!hs.length) return;
    const centre = zoneCentre(map, z);
    hs.forEach(([x, y]) => {
      const [px, py] = hexCentre(x, y);
      // Leave the icon and the label of the zone (around its centre) clear.
      const nearCentre = map.grid !== 'hex' && Math.hypot(px - centre[0], py - centre[1]) < 1.4 * R;
      const k = `${z}-${x},${y}`;
      if (c.type === 'shoal') {
        for (let i = 0; i < (map.grid === 'hex' ? 9 : 7); i++) {
          const dx = (hash(x, y, 20 + i) - 0.5) * HW * 0.9;
          const dy = (hash(x, y, 40 + i) - 0.5) * R * 1.4;
          if (map.grid === 'hex' && dy < -2) continue;
          if (nearCentre && Math.abs(dy + (py - centre[1])) < 30 && Math.abs(dx + px - centre[0]) < 18) continue;
          out.push(<circle key={`${k}s${i}`} cx={r1(px + dx)} cy={r1(py + dy)} r={0.75} className="v3c-stipple" />);
        }
      } else if (c.type === 'reef' && !nearCentre && hash(x, y, 60) < 0.85) {
        // Rocks awash in a ring of foam: a pale halo with a dotted rim, two or three dark rocks lit on the left, breakers.
        const dx = (hash(x, y, 61) - 0.5) * HW * 0.5;
        const dy = (hash(x, y, 62) - 0.5) * R * 0.7 + (map.grid === 'hex' ? 8 : 0);
        const cx = px + dx;
        const cy = py + dy;
        const n = 2 + Math.floor(hash(x, y, 64) * 2);
        const rocks: string[] = [];
        const lit: string[] = [];
        for (let i = 0; i < n; i++) {
          const rx = cx + (i - (n - 1) / 2) * 4.2 + (hash(x, y, 65 + i) - 0.5) * 2;
          const ry = cy + (hash(x, y, 70 + i) - 0.5) * 2.4;
          const rw = 1.6 + hash(x, y, 75 + i) * 1.4;
          const rh = 1.8 + hash(x, y, 80 + i) * 1.8;
          rocks.push(`M${r1(rx - rw)} ${r1(ry + 0.6)}L${r1(rx - rw * 0.3)} ${r1(ry - rh)}L${r1(rx + rw * 0.4)} ${r1(ry - rh * 0.6)}L${r1(rx + rw)} ${r1(ry + 0.6)}Z`);
          lit.push(`M${r1(rx - rw * 0.75)} ${r1(ry + 0.2)}L${r1(rx - rw * 0.3)} ${r1(ry - rh + 0.5)}`);
        }
        // The foam: a ring of bubbles round the rocks, bigger to the windward (left) side.
        const foam: [number, number, number][] = [];
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2 + hash(x, y, 85 + i) * 0.5;
          const rx = n * 2.4 + 2.4;
          foam.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * 2.8 - 0.6, 0.9 + hash(x, y, 95 + i) * 1.1 + (Math.cos(a) < 0 ? 0.4 : 0)]);
        }
        if (labelHit(cx, cy, 14, 8)) return;
        out.push(
          <g key={`${k}r`}>
            {foam.map(([fx, fy, fr], i) => (
              <circle key={i} cx={r1(fx)} cy={r1(fy)} r={r1(fr)} className="v3c-foam" />
            ))}
            <path d={foam.map(([fx, fy, fr]) => `M${r1(fx - fr)} ${r1(fy)}a${r1(fr)} ${r1(fr)} 0 1 0 ${r1(2 * fr)} 0a${r1(fr)} ${r1(fr)} 0 1 0 ${r1(-2 * fr)} 0`).join('')} className="v3c-foam-rim" />
            <path d={rocks.join('')} className="v3c-rock" />
            <path d={lit.join('')} className="v3c-rock-lit" />
            <path d={`M${r1(cx - n * 2.6 - 3)} ${r1(cy + 6)}q1.5 -1.3 3 0t3 0t3 0M${r1(cx + 1)} ${r1(cy - 6.5)}q1.3 -1.1 2.6 0t2.6 0`} className="v3c-breaker" />
          </g>,
        );
      } else if (c.type === 'fog' && !nearCentre) {
        // Fog in layers, as the print chart's cloud banks: a soft pale wash, then two scalloped banks — the back one
        // greyer and higher, the front one paper-white — each with a hatched shadow under its flat foot.
        [-7, 5].forEach((oy, i) => {
          const len = HW * (1.05 - i * 0.12);
          const sx = px - len / 2 + (i ? 3 : -3) + (hash(x, y, 90 + i) - 0.5) * 5;
          const yy = py + oy + (hash(x, y, 92 + i) - 0.5) * 3;
          if (labelHit(px, yy - 3, HW * 0.65, 6)) return;
          // Nor over the zone's icon (drawn 22 above its centre).
          if (map.grid !== 'hex' && Math.abs(sx + len / 2 - centre[0]) < len / 2 + 14 && Math.abs(yy - 3 - (centre[1] - 22)) < 14) return;
          let top = `M${r1(sx)} ${r1(yy)}`;
          let at = 0;
          let j = 0;
          while (at < len - 2) {
            // Puffs swell towards the middle of the bank, as a cumulus.
            const mid = Math.sin(Math.PI * Math.min(1, (at + 3) / len));
            const step = Math.min(3.6 + hash(x, y, 95 + i * 7 + j) * 3.4, len - at);
            const rr = step * (0.55 + mid * 0.6);
            top += `a${r1(step / 2)} ${r1(rr)} 0 0 1 ${r1(step)} 0`;
            at += step;
            j++;
          }
          const d = `${top}q1.6 1.4 0 2.6H${r1(sx)}q-1.6 -1.2 0 -2.6z`;
          if (!fog.has(z)) fog.set(z, []);
          fog.get(z)!.push(
            <g key={`${k}f${i}`} className={i === 0 ? 'v3c-fog-back' : 'v3c-fog-front'}>
              <path d={`M${r1(sx - 4)} ${r1(yy + 1)}h${r1(len + 8)}`} className="v3c-fog-bank-0" />
              <path d={d} className="v3c-fog-cloud" />
              <path d={`M${r1(sx + 2)} ${r1(yy + 4.4)}h${r1(len - 4)}M${r1(sx + 5)} ${r1(yy + 6)}h${r1(len - 11)}`} className="v3c-fog-line" />
            </g>,
          );
        });
      } else if (c.type === 'current' && c.to !== null && !nearCentre && hash(x, y, 70) < 0.55 && !labelHit(px, py, 14, 10)) {
        // Stream arrows: two long gently bowed lines along the flow, a barbed head on the longer one.
        const [tx, ty] = zoneCentre(map, c.to);
        const len = Math.hypot(tx - centre[0], ty - centre[1]) || 1;
        const ux = (tx - centre[0]) / len;
        const uy = (ty - centre[1]) / len;
        const off = (hash(x, y, 71) - 0.5) * 8;
        const at = (t: number, sd: number): P => [px + ux * t - uy * (sd + off), py + uy * t + ux * (sd + off)];
        const line = (t0: number, t1: number, sd: number, bow: number) => {
          const [ax, ay] = at(t0, sd);
          const [mx, my] = at((t0 + t1) / 2, sd + bow);
          const [bx, by] = at(t1, sd);
          return `M${r1(ax)} ${r1(ay)}Q${r1(mx)} ${r1(my)} ${r1(bx)} ${r1(by)}`;
        };
        const [hx, hy] = at(15, 0);
        const [lx, ly] = at(10.5, -3.2);
        const [rx, ry] = at(10.5, 3.2);
        const [nx, ny] = at(12.2, 0);
        out.push(
          <g key={`${k}c`}>
            <path d={line(-16, 14, 0, 2.2) + line(-10, 8, 3.6, 1.6)} className="v3c-stream" />
            <path d={line(-14, -4, -3.4, 1)} className="v3c-stream v3c-stream-thin" />
            <path d={`M${r1(hx)} ${r1(hy)}L${r1(lx)} ${r1(ly)}L${r1(nx)} ${r1(ny)}L${r1(rx)} ${r1(ry)}Z`} className="v3c-stream-head" />
          </g>,
        );
      }
    });
  });
  return (
    <g pointerEvents="none" data-art-overlap-ok="zone-marks">
      {[...fog].map(([z, els]) => (
        <g key={`fog${z}`}>
          {/* The bank has no hard edge: haze drifts over its border in widening, fainter strokes. */}
          <path d={(map.hexes?.[z] ?? []).map(([x, y]) => pathOf(hexCorners(x, y, R - 2) as P[])).join('')} className="v3c-fog-feather-0" />
          <path d={(map.hexes?.[z] ?? []).map(([x, y]) => pathOf(hexCorners(x, y, R - 2) as P[])).join('')} className="v3c-fog-feather-1" />
          <path d={(map.hexes?.[z] ?? []).map(([x, y]) => pathOf(hexCorners(x, y, R - 2) as P[])).join('')} className="v3c-fog-feather-2" />
          {els}
        </g>
      ))}
      {out}
    </g>
  );
}

/**
 * A label as on the print chart: plain period italic straight on the sea, a halo of parchment under the letters keeps
 * it legible over the water-lines (art director, call 2: no ribbons).
 */
export function V3Label({ x, y, text }: { x: number; y: number; text: string }) {
  return (
    <g className="v3c-label" data-art-box="label">
      <text x={x} y={y} className="v3c-label-halo">
        {text}
      </text>
      <text x={x} y={y} className="v3c-label-text">
        {text}
      </text>
    </g>
  );
}

/** The width of a zone label in SVG units (italic 9 px). */
export function labelWidth(text: string, k = 1): number {
  return text.length * 4.7 * k + 6;
}

/**
 * Where the wind rose goes: the point of the chart farthest from every zone centre, its icon, its label and the ships
 * standing there (they stand around the centre), so the rose never covers them; its radius fits that clearance.
 */
export function rosePlace(map: SeaMap, w: number, h: number): { at: P; r: number } {
  const keep: P[] = [];
  map.cells.forEach((c, z) => {
    if (c.type === 'island' || !(map.hexes?.[z]?.length)) return;
    const [x, y] = zoneCentre(map, z);
    // A hex cell: its ships at the centre, its icon above, the wreck below.
    // A hex cell: its icon above the centre, the wreck below; a plain sea cell has neither, so the rose may lie there
    // (the ships are drawn over it).
    if (map.grid === 'hex') return c.type === 'sea' && !c.loot ? undefined : keep.push([x, y], [x, y - 8], [x - 8, y - 8], [x + 8, y - 8], [x, y + 9]);
    keep.push([x, y], [x - 20, y], [x + 20, y], [x, y - 22], [x, y + 33], [x - 30, y + 33], [x + 30, y + 33]);
  });
  // The land with its water-lines (about 1.2 hex out to sea) stays clear too.
  for (const [x, y] of landHexes(map)) {
    const [cx, cy] = hexCentre(x, y);
    keep.push([cx, cy], [cx, cy - 20], [cx, cy + 20], [cx - 20, cy], [cx + 20, cy]);
  }
  const rMax = Math.min(w, h) * 0.14;
  let best = { at: [w - rMax, rMax] as P, clear: -1 };
  for (let x = 22; x <= w - 22; x += 6) {
    for (let y = 22; y <= h - 22; y += 6) {
      const edge = Math.min(x, y, w - x, h - y) + 6;
      const clear = Math.min(edge, ...keep.map(([a, b]) => Math.hypot(a - x, b - y) - 14));
      if (clear > best.clear) best = { at: [x, y], clear };
    }
  }
  return { at: best.at, r: Math.max(map.grid === 'hex' ? 10 : 16, Math.min(rMax, best.clear * 0.95)) };
}

/**
 * Places for the zone labels (new look): under the zone centre if it is clear, else above, to a side or lower; clear
 * of the zone icons (above each centre), the land with its coast and the labels placed before. Returns the centre of
 * each label (null — the zone has no label).
 */
/**
 * Where each zone's name goes; k > 1 sets the lettering larger (a phone), so its boxes grow and the tries reach further;
 * sk is the ships' scale (SeaChart `big`), their block around the zone centre grows with it.
 */
export function labelPlaces(map: SeaMap, k = 1, sk = 1): (P | null)[] {
  type Box = [number, number, number, number];
  const hit = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const blocks: Box[] = [];
  const names: Box[] = [];
  const hard: Box[] = [];
  const centres = map.cells.map((c, z) => (c.type === 'island' || !(map.hexes?.[z]?.length) ? null : zoneCentre(map, z)));
  // Each zone keeps clear its icon (above the centre) and its ships (around the centre, with the hull seal).
  centres.forEach((c, z) => {
    if (!c) return;
    // The icon (the fort with its flag is taller) and the wreck to the right of it.
    blocks.push(map.cells[z].type === 'fort' ? [c[0] - 26, c[1] - 56, c[0] + 26, c[1] - 10] : [c[0] - 16, c[1] - 34, c[0] + 16, c[1] - 10]);
    hard.push([c[0] - 28 * sk, c[1] - 14 * sk, c[0] + 28 * sk, c[1] + 23 * sk]);
    if (map.cells[z].loot) blocks.push([c[0] + 12, c[1] - 32, c[0] + 40, c[1] - 14]);
    // A current's arrow (V3ZoneIcon) lies along the flow, 16 each way from the icon: its whole length stays clear.
    const to = map.cells[z].to;
    if (map.cells[z].type === 'current' && to != null && centres[to]) {
      const [tx, ty] = centres[to]!;
      const d = Math.hypot(tx - c[0], ty - c[1]) || 1;
      for (let t = -17; t <= 17; t += 5.6) {
        const ax = c[0] + ((tx - c[0]) / d) * t;
        const ay = c[1] - 22 + ((ty - c[1]) / d) * t;
        blocks.push([ax - 5, ay - 5, ax + 5, ay + 5]);
      }
    }
  });
  for (const [x, y] of landHexes(map)) {
    const [cx, cy] = hexCentre(x, y);
    blocks.push([cx - 23, cy - 22, cx + 23, cy + 22]);
  }
  const { w, h } = { w: (map.w + 0.5) * HW, h: 2 * R + (map.h - 1) * 1.5 * R };
  // The drawn coasts reach out of their hexes (capes): a label whose box touches the land or its first water-lines counts
  // as three hits.
  const loops = coastLoops(map);
  const onLand = (b: Box) => {
    for (let i = 0; i <= 6; i++) {
      for (const yy of [b[1], (b[1] + b[3]) / 2, b[3]]) {
        const xx = b[0] + ((b[2] - b[0]) * i) / 6;
        if (inLoops(loops, xx, yy) || coastDist(loops, xx, yy) < 5) return true;
      }
    }
    return false;
  };
  return map.cells.map((c, z) => {
    const at = centres[z];
    if (!at || !c.label) return null;
    const lw = labelWidth(c.label, k) + 6;
    const down = 23 * sk + 10 * k + 2;
    const tries: P[] = [[0, down], [0, down + 11], [0, -40], [-24, down], [24, down], [-36, down + 7], [36, down + 7], [0, down + 21], [-30, down + 19], [30, down + 19], [0, -52 - 6 * (k - 1)], [-44, 24], [44, 24], [-60, 0], [60, 0], [-50, -40], [50, -40], [0, 64], [-56, 46], [56, 46], [-lw / 2 - 30 * sk, 4], [lw / 2 + 30 * sk, 4], [-lw / 2 - 30 * sk, 18], [lw / 2 + 30 * sk, 18]];
    let best: { p: P; n: number; firm: number; soft: number } | null = null;
    for (const [dx, dy] of tries) {
      const x = Math.min(w - lw / 2 - 2, Math.max(lw / 2 + 2, at[0] + dx));
      const y = Math.min(h - 6, Math.max(8 * k, at[1] + dy));
      const box: Box = [x - lw / 2, y - 9 * k, x + lw / 2, y + 4 * k];
      // Two names on one another are worse than a name on a mark: a hit on a placed name counts five.
      const pad: Box = [box[0] - 3, box[1] - 2, box[2] + 3, box[3] + 2];
      const firm = hard.filter((b) => hit(b, box)).length + names.filter((b) => hit(b, pad)).length + (onLand(box) ? 1 : 0);
      const soft = blocks.filter((b) => hit(b, box)).length;
      const n = soft + 5 * firm;
      if (!best || n < best.n) best = { p: [x, y], n, firm, soft };
      if (n === 0) break;
    }
    // Large lettering (a phone) is left out where it would lie on a ship, the land or another name, or on more than one
    // mark: the card names the zone on a tap.
    if (k > 1 && (best!.firm > 0 || best!.soft > 1)) return null;
    const [x, y] = best!.p;
    names.push([x - lw / 2, y - 9 * k, x + lw / 2, y + 4 * k]);
    return best!.p;
  });
}

/**
 * The zone icons of the new look, engraved as the marks of the print chart: thick and thin lines, hatching on the
 * shaded side (light from the upper left), fills of parchment and ink. Same size and place as the old icons.
 */
export function V3ZoneIcon({ type, x, y, to, from, owner }: { type: string; x: number; y: number; to: [number, number] | null; from: [number, number]; owner?: 'ПИРАТЫ' | 'КОМПАНИЯ' }) {
  const f = (n: number) => r1(n);
  switch (type) {
    case 'reef': {
      // Three rocks awash: lit faces plain, shaded faces hatched, breakers at the foot.
      const rocks: [number, number, number][] = [[-7, 4.6, 8], [0.5, 5.6, 12], [7.5, 4.4, 7]];
      return (
        <g className="v3i v3i-reef">
          {rocks.map(([dx, w, h], i) => {
            const bx = x + dx;
            const by = y + 4;
            const px = bx - w * 0.15;
            const py = by - h;
            const sx = bx + w * 0.45;
            const sy = by - h * 0.5;
            const hatch = [0.25, 0.5, 0.75].map((t) => `M${f(px + (sx - px) * t + 0.4)} ${f(py + (sy - py) * t + 0.9)}L${f(px + (bx + w - px) * t * 0.85 + 0.6)} ${f(by - 0.4)}`);
            return (
              <g key={i}>
                <path d={`M${f(bx - w)} ${f(by)}L${f(px)} ${f(py)}L${f(sx)} ${f(sy)}L${f(bx + w)} ${f(by)}Z`} className="v3i-rock" />
                <path d={hatch.join('')} className="v3i-hatch" />
              </g>
            );
          })}
          <path d={`M${f(x - 13)} ${f(y + 6.5)}q2.2 -1.8 4.4 0t4.4 0t4.4 0t4.4 0t4.4 0t4.4 0`} className="v3i-hair" />
          <path d={`M${f(x - 9)} ${f(y + 9)}q2 -1.4 4 0t4 0t4 0t4 0`} className="v3i-hair v3i-faint" />
        </g>
      );
    }
    case 'shoal': {
      const dots: JSX.Element[] = [];
      for (let i = 0; i < 22; i++) {
        const a = hash(i, 3, 21) * Math.PI * 2;
        const d = Math.sqrt(hash(i, 4, 22));
        dots.push(<circle key={i} cx={f(x + Math.cos(a) * d * 11)} cy={f(y + Math.sin(a) * d * 5.5)} r={f(0.45 + (1 - d) * 0.75)} />);
      }
      return (
        <g className="v3i v3i-shoal">
          <ellipse cx={x} cy={y} rx={13.5} ry={7.5} className="v3i-limit" />
          <g className="v3i-dots">{dots}</g>
        </g>
      );
    }
    case 'fog':
      return (
        <g className="v3i v3i-fog">
          <path d={`M${f(x - 13)} ${f(y - 4.5)}q6.5 -4.5 13 0t13 0`} className="v3i-fog-1" />
          <path d={`M${f(x - 10)} ${f(y + 0.5)}q5 -3.6 10 0t10 0`} className="v3i-fog-2" />
          <path d={`M${f(x - 12)} ${f(y + 5.5)}q6 -4 12 0t12 0`} className="v3i-fog-3" />
        </g>
      );
    case 'current': {
      if (!to) return null;
      const dx = to[0] - from[0];
      const dy = to[1] - from[1];
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      // Along the arrow: t from the tail (−13) to the head (+13); across: a gentle wave.
      const at = (t: number, s: number): P => [x + ux * t - uy * s, y + uy * t + ux * s];
      const [ax, ay] = at(-13, 0);
      const [c1x, c1y] = at(-8, -3.2);
      const [mx, my] = at(-2.5, 0);
      const [ex, ey] = at(8.5, 0);
      const body = `M${f(ax)} ${f(ay)}Q${f(c1x)} ${f(c1y)} ${f(mx)} ${f(my)}T${f(ex)} ${f(ey)}`;
      const tip = at(14, 0);
      const l = at(6.5, -4.6);
      const r = at(6.5, 4.6);
      const n = at(8.5, 0);
      const feathers = [-13, -10].map((t) => {
        const [a, b] = at(t, 0);
        const [c, d] = at(t - 3, -3.6);
        const [e, g] = at(t - 3, 3.6);
        return `M${f(c)} ${f(d)}L${f(a)} ${f(b)}L${f(e)} ${f(g)}`;
      });
      return (
        <g className="v3i v3i-current">
          <path d={body} className="v3i-shaft" />
          <path d={feathers.join('')} className="v3i-feather" />
          <path d={`M${f(tip[0])} ${f(tip[1])}L${f(l[0])} ${f(l[1])}L${f(n[0])} ${f(n[1])}Z`} className="v3i-head-lit" />
          <path d={`M${f(tip[0])} ${f(tip[1])}L${f(r[0])} ${f(r[1])}L${f(n[0])} ${f(n[1])}Z`} className="v3i-head-dark" />
        </g>
      );
    }
    case 'wind':
      // «Пассат»: a puff of cloud blowing even gusts; no arrowhead — the cell has no direction.
      return (
        <g className="v3i v3i-wind">
          <path d={`M${f(x - 12)} ${f(y + 2)}a3.2 3.2 0 0 1 2.4 -5.6a4 4 0 0 1 7 -0.6a3 3 0 0 1 2.6 5.4z`} className="v3i-cloud" />
          <path d={`M${f(x - 8)} ${f(y - 1)}q2 -2.2 4 -0.4`} className="v3i-hatch" />
          <path d={`M${f(x - 1)} ${f(y - 2.5)}q5 -2.5 9 0M${f(x)} ${f(y + 0.8)}q6 -2.5 12 0M${f(x - 2)} ${f(y + 4)}q4 -2 8 0`} className="v3i-gust" />
        </g>
      );
    case 'bay':
      // An engraved anchor: ring, wooden stock, shank and arms with flukes; shading on the right.
      return (
        <g className="v3i v3i-bay">
          <circle cx={x} cy={f(y - 9)} r={2} className="v3i-ring" />
          <rect x={f(x - 5.5)} y={f(y - 6.4)} width={11} height={2.2} rx={0.6} className="v3i-stock" />
          <path d={`M${f(x - 0.9)} ${f(y - 7)}h1.8v13.4h-1.8z`} className="v3i-shank" />
          <path d={`M${f(x - 8)} ${f(y + 1.5)}q0.8 6 8 5.8q7.2 0.2 8 -5.8`} className="v3i-arms" />
          <path d={`M${f(x - 8)} ${f(y + 1.5)}l-1.6 2.4l3.6 -0.4zM${f(x + 8)} ${f(y + 1.5)}l1.6 2.4l-3.6 -0.4z`} className="v3i-head-dark" />
        </g>
      );
    case 'fort': {
      // A bastion on a rock: the sloped wall with its courses, a corner bastion, three cannons out of the embrasures, a
      // round tower with merlons, the gate; the right faces hatched (light from the upper left); the flag on its staff —
      // the owner's colour, plain cloth while nobody holds the fort.
      const courses = [3, 6].map((dy) => `M${f(x - 12 + (dy / 10) * 1.6)} ${f(y + dy)}H${f(x + 12 - (dy / 10) * 1.6)}`);
      // Two guns run out over the flanks (barrel, a band at the muzzle, the carriage wheel), three muzzles in the
      // embrasures facing the viewer.
      const side = (k: 1 | -1) =>
        `M${f(x + k * 10.5)} ${f(y - 3.4)}L${f(x + k * 19)} ${f(y - 2.6)}L${f(x + k * 19)} ${f(y - 0.6)}L${f(x + k * 10.5)} ${f(y + 0.4)}Z`;
      const cannons = [side(-1), side(1)];
      const flag = owner === 'ПИРАТЫ' ? 'v3i-flag-p' : owner === 'КОМПАНИЯ' ? 'v3i-flag-c' : 'v3i-flag-none';
      return (
        // 1.3 times the other icons, standing on its rock: the guns read at 1:1 (art director, wave 3, call 2).
        <g className="v3i v3i-fort" transform={`translate(${f(x)} ${f(y + 11.5)}) scale(1.3) translate(${f(-x)} ${f(-y - 11.5)})`}>
          <path d={`M${f(x - 15)} ${f(y + 11.5)}q3 -2 6 -1.4t6 0.2t6 -0.4t6 0.6t6 1z`} className="v3i-rockbase" />
          <path d={`M${f(x - 13)} ${f(y + 10)}L${f(x - 11)} ${f(y - 0.5)}H${f(x + 11)}L${f(x + 13)} ${f(y + 10)}Z`} className="v3i-wall" />
          <path d={courses.join('')} className="v3i-hair" />
          <path d={`M${f(x + 7.5)} ${f(y + 0.8)}l1.4 8.6M${f(x + 9.5)} ${f(y + 0.8)}l1.4 8.6M${f(x + 11.2)} ${f(y + 1.6)}l1 7.4`} className="v3i-hatch" />
          {/* The parapet with embrasures, the cannons in them. */}
          <path d={`M${f(x - 11)} ${f(y - 0.5)}v-2.4h2.4v1.4h3v-1.4h4.4v1.4h3v-1.4h4.4v1.4h3v-1.4h2.4v2.4z`} className="v3i-wall" />
          <path d={cannons.join('')} className="v3i-cannon" />
          <path d={`M${f(x - 17.6)} ${f(y - 3)}v2.6M${f(x + 17.6)} ${f(y - 3)}v2.6`} className="v3i-cannon-band" />
          <circle cx={f(x - 12.6)} cy={f(y + 0.9)} r={1.5} className="v3i-wheel" />
          <circle cx={f(x + 12.6)} cy={f(y + 0.9)} r={1.5} className="v3i-wheel" />
          {[-7.5, 0, 7.5].map((dx) => (
            <g key={dx}>
              <circle cx={f(x + dx)} cy={f(y - 1.7)} r={1.55} className="v3i-cannon" />
              <circle cx={f(x + dx)} cy={f(y - 1.7)} r={0.85} className="v3i-muzzle" />
            </g>
          ))}
          <path d={`M${f(x - 4.5)} ${f(y - 2.9)}v-7.5h1.8v-2h2v2h1.4v-2h2v2h1.8v7.5z`} className="v3i-wall" />
          <path d={`M${f(x + 2.6)} ${f(y - 9.6)}v6.4M${f(x + 3.8)} ${f(y - 9.6)}v6.4`} className="v3i-hatch" />
          <path d={`M${f(x - 1.6)} ${f(y - 6.6)}h1.6v2.2h-1.6z`} className="v3i-gate" />
          <path d={`M${f(x - 2.2)} ${f(y + 10)}v-4a2.2 2.2 0 0 1 4.4 0v4z`} className="v3i-gate" />
          <path d={`M${f(x)} ${f(y - 12.4)}v-9.5`} className="v3i-staff" />
          <path d={`M${f(x)} ${f(y - 21.8)}q3.6 -1.4 7.6 0.4q-1.6 1.6 0.4 3.6q-4 -1.6 -8 0z`} className={`v3i-flag ${flag}`} />
        </g>
      );
    }
    default:
      return null;
  }
}

/**
 * The wreck on the water (a loot token): a broken mast with a rag of sail, planks and a barrel afloat round a chest
 * with iron bands and a brass lock, a ripple under them; right faces in shade.
 */
export function V3Chest({ x, y }: { x: number; y: number }) {
  return (
    <g className="v3i v3i-chest">
      <path d={`M${x - 11} ${y + 5.6}q2 -1.4 4 0t4 0t4 0t4 0t4 0t4 0`} className="v3i-hair" />
      <path d={`M${x - 9.5} ${y + 3.5}l13 -11.5`} className="v3i-mast" />
      <path d={`M${x - 3.5} ${y - 2}l5.4 -4.6q1.6 3 -0.6 5.4l-1.4 -1.2l-1 1.6z`} className="v3i-rag" />
      <path d={`M${x + 4.6} ${y + 3.6}l7 -1.6l0.4 1.4l-7 1.6z`} className="v3i-plank" />
      <path d={`M${x - 12} ${y + 1.2}l5.6 1.2l-0.3 1.3l-5.6 -1.2z`} className="v3i-plank" />
      <ellipse cx={x + 9.2} cy={y - 2.2} rx={2.4} ry={3} className="v3i-barrel" />
      <path d={`M${x + 7} ${y - 3.4}h4.4M${x + 7} ${y - 1}h4.4`} className="v3i-band" />
      <path d={`M${x - 6} ${y - 2}h10l2 -1.4v7.8l-2 1.6h-10z`} className="v3i-chest-front" />
      <path d={`M${x + 4} ${y - 2}l2 -1.4v7.8l-2 1.6z`} className="v3i-chest-side" />
      <path d={`M${x - 6} ${y - 2}q5 -5.6 10 0l2 -1.4q-5 -5.2 -10 -0.2z`} className="v3i-chest-lid" />
      <path d={`M${x - 3} ${y - 4.4}v10.4M${x + 1.5} ${y - 4.4}v10.4`} className="v3i-band" />
      <rect x={x - 1.6} y={y - 0.8} width={2.6} height={2.8} rx={0.4} className="v3i-lock" />
    </g>
  );
}

/**
 * A ship as on the print chart (tools/print/map/chart.ts, shipGlyph): three masts, two courses of sails a mast, a hull in the
 * side's colour, a bow wave and a reflection under it. The ship's letter sits on the main topsail, the side's flag flies
 * from the main truck. The zone centre is amidships, the waterline 16 below it; about 36 wide and 30 high at k = 1.
 */
export function V3Ship({ id, side, code, flip }: { id: string; side: 'p' | 'c'; code: string; flip: boolean }) {
  const S = 2.35;
  const sails: [number, number, number][] = [
    [-2.6, 8.6, 1.9],
    [0.8, 10, 2.2],
    [3.6, 7.4, 1.6],
  ];
  return (
    <g className="v3s">
      {/* Reflection and wake lie in screen space, not flipped. */}
      <ellipse cx={0} cy={17.5} rx={17} ry={3.4} className="v3s-wash" />
      {/* The waterline 16 below the zone centre: the masts stay clear of the zone's icon above it. */}
      <g transform={`translate(0 16) scale(${flip ? -S : S} ${S})`}>
        <path d="M-5 0.5C-3 2.6 3 2.6 5.2 0.7L5.6 0.2H-5.6Z" className="v3s-refl" />
        <path d="M-9 0.8Q-7 0.2 -5.6 0.7M5.8 0.4Q7.2 -0.4 8.8 0.6Q10 1.2 11.2 0.7" className="v3s-foam" />
        <path d="M-7.6 1.6Q-5.6 1 -3.4 1.6T0.8 1.6T5 1.6T8.4 1.3" className="v3s-ripple" />
        <path d="M-5.6 -1.4H5.6M-2.6 -1.4V-8.6M0.8 -1.4V-10M3.6 -1.4V-7.4M5.6 -1.4L8.4 -3.6" className="v3s-rig" />
        {sails.map(([mx, H, w]) => (
          <g key={mx}>
            <path
              d={`M${mx - w} ${-H + 0.6}Q${mx} ${-H - 0.2} ${mx + w} ${-H + 0.6}Q${mx + w + 0.5} ${-H / 2 - 1} ${mx + w} ${-H * 0.45}Q${mx} ${-H * 0.45 - 0.6} ${mx - w} ${-H * 0.45}Q${mx - w + 0.4} ${-H / 2 - 1} ${mx - w} ${-H + 0.6}Z`}
              className="v3s-sail"
            />
            <path
              d={`M${mx - w} ${-H * 0.45 - 0.5}Q${mx} ${-H * 0.45 - 1.1} ${mx + w} ${-H * 0.45 - 0.5}Q${mx + w + 0.4} ${-H * 0.25} ${mx + w} -2Q${mx} -2.6 ${mx - w} -2Q${mx - w + 0.4} ${-H * 0.25} ${mx - w} ${-H * 0.45 - 0.5}Z`}
              className="v3s-sail"
            />
            <path d={`M${mx + w * 0.45} ${-H + 0.5}V-2.3M${mx + w * 0.8} ${-H + 0.7}V-2.2`} className="v3s-sail-hatch" />
          </g>
        ))}
        {/* The jib on the forestay, the backstays to the taffrail with their ratlines. */}
        <path d="M5.9 -1.9L8.1 -3.4L3.9 -6.9Z" className="v3s-sail" />
        <path d="M8.4 -3.6L3.6 -7.4M-6 -2.7L-2.6 -8.6M-5.3 -2.7L-2.6 -7.6" className="v3s-rig" />
        <path d="M-5.85 -3.3L-5.2 -3.1M-5.55 -4.1L-4.75 -3.9M-5.2 -4.9L-4.3 -4.7M-4.85 -5.7L-3.9 -5.5M-4.5 -6.5L-3.5 -6.3" className="v3s-ratline" />
        {/* The hull: a raised poop at the stern, the wale, a row of gun ports, carving and a lantern on the stern. */}
        <path d="M-5 0C-3 1.6 3 1.6 5.2 -0.4L5.6 -1.4H-3.4V-2.7H-6.1L-5.6 -1.4Z" fill={`url(#${id}-${side === 'p' ? 'pir' : 'com'})`} className="v3s-hull" />
        <path d="M-4.4 -0.35H4.8M-5.8 -2.1H-3.4" className="v3s-wale" />
        <path d={[-3.4, -2.1, -0.8, 0.5, 1.8, 3.1].map((px) => `M${px} -1.15h0.62v0.5h-0.62z`).join('')} className="v3s-port" />
        <path d="M-5.95 -2.5q0.55 0.45 0.05 1.05M-5.6 -2.55h2" className="v3s-carve" />
        <path d="M-6 -2.7L-6.35 -3.4" className="v3s-rig" />
        <circle cx={-6.42} cy={-3.62} r={0.34} className="v3s-lantern" />
        <path d="M0.8 -10L3.2 -10.5L0.8 -11Z" className={side === 'p' ? 'v3s-flag-p' : 'v3s-flag-c'} />
        <path d="M-2.6 -8.6l1.9 -0.25l-1.9 -0.25zM3.6 -7.4l1.7 -0.22l-1.7 -0.22z" className={side === 'p' ? 'v3s-flag-p' : 'v3s-flag-c'} />
      </g>
      {/* The letter on the main course: upright whichever way the ship sails. */}
      <text className="v3s-letter" x={(flip ? -0.8 : 0.8) * S} y={16 - 5.35 * S}>
        {code}
      </text>
    </g>
  );
}
