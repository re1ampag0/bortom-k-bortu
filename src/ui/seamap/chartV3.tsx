// Window «Поле и мир 2»: the sea map in the new look «Каюта капитана» (`?look=v3`), drawn as the engraved chart of the
// Caribbean of the print kit (#100, tools/print/map/chart.ts): a parchment sheet with a torn edge, stains and folds, a
// chequered neatline, islands with smoothed coasts, water-lines fading out to sea and hatched hills (light from the upper
// left), a wind rose with rhumb lines, soundings, stippled shoals, reef crosses, feathered currents, lettering on
// parchment ribbons and brass ship tokens. Static layers only: SeaChart puts them under its own hexes and ships, which
// keep their behaviour. Own SVG; no blur, no filters on what moves (docs/ui/RULES.md п. 17).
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
    out.push({ loop: smooth(jittered, 3), hexes: [...hexes].map((h) => h.split(',').map(Number) as P) });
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

/** Gradients and masks of the new look (one <defs> per chart). `id` keeps two charts on one page apart. */
export function V3Defs({ id, w, h, loops }: { id: string; w: number; h: number; loops: { loop: P[] }[] }) {
  const land = loops.map((l) => pathOf(l.loop)).join('');
  const rings = [5, 10, 16, 23];
  return (
    <defs>
      <pattern id={`${id}-parch`} patternUnits="userSpaceOnUse" width="256" height="256">
        <image href={parchUrl} width="256" height="256" preserveAspectRatio="none" />
      </pattern>
      <radialGradient id={`${id}-vignette`} cx="0.42" cy="0.38" r="0.75">
        <stop offset="0.55" stopColor="#6e4a22" stopOpacity="0" />
        <stop offset="1" stopColor="#6e4a22" stopOpacity="0.42" />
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
      {/* The water-lines: thin rings around the land, each a band of a stroke minus a narrower stroke. */}
      {rings.map((d, i) => (
        <mask key={d} id={`${id}-ring${i}`} maskUnits="userSpaceOnUse" x={-V3_MARGIN} y={-V3_MARGIN} width={w + 2 * V3_MARGIN} height={h + 2 * V3_MARGIN}>
          <path d={land} fill="none" stroke="#fff" strokeWidth={2 * d + 1.1} strokeLinejoin="round" />
          <path d={land} fill="#000" stroke="#000" strokeWidth={2 * d - 1.1} strokeLinejoin="round" />
        </mask>
      ))}
      <clipPath id={`${id}-box`}>
        <rect x={0} y={0} width={w} height={h} />
      </clipPath>
      <clipPath id={`${id}-land-clip`}>
        <path d={land} />
      </clipPath>
    </defs>
  );
}

/** The parchment sheet: torn edge, texture, stains, folds, vignette, the chequered neatline. */
export function V3Sheet({ id, w, h }: { id: string; w: number; h: number }) {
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
      <path d={edge} className="v3c-edge" />
      <rect x={-b} y={-b} width={w + 2 * b} height={h + 2 * b} className="v3c-neat" />
      <rect x={-b + 3} y={-b + 3} width={w + 2 * b - 6} height={h + 2 * b - 6} className="v3c-neat" />
      <g className="v3c-checks">{checks}</g>
      <rect x={-1.5} y={-1.5} width={w + 3} height={h + 3} className="v3c-neat-in" />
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

/** The wind rose: 32 points (the cardinal ones in ink and light, the half ones with a red edge), a ring of degrees, a lily north. */
export function V3Rose({ at, r }: { at: P; r: number }) {
  const [cx, cy] = at;
  const ray = (a: number, len: number, wid: number) => {
    const t: P = [cx + Math.cos(a) * len, cy + Math.sin(a) * len];
    const l: P = [cx + Math.cos(a - Math.PI / 2) * wid, cy + Math.sin(a - Math.PI / 2) * wid];
    const rr: P = [cx + Math.cos(a + Math.PI / 2) * wid, cy + Math.sin(a + Math.PI / 2) * wid];
    return { lit: pathOf([[cx, cy], l, t]), dark: pathOf([[cx, cy], rr, t]) };
  };
  const rays: JSX.Element[] = [];
  [
    { n: 32, len: r * 0.52, wid: r * 0.05, cls: 'v3c-rose-q' },
    { n: 16, len: r * 0.66, wid: r * 0.07, cls: 'v3c-rose-h' },
    { n: 8, len: r * 0.78, wid: r * 0.1, cls: 'v3c-rose-i' },
    { n: 4, len: r * 0.98, wid: r * 0.13, cls: 'v3c-rose-c' },
  ].forEach(({ n, len, wid, cls }) => {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      const { lit, dark } = ray(a, len, wid);
      rays.push(<path key={`${cls}${i}l`} d={lit} className={`${cls} v3c-lit`} />, <path key={`${cls}${i}d`} d={dark} className={`${cls} v3c-dark`} />);
    }
  });
  return (
    <g className="v3c-rose" pointerEvents="none" data-art-overlap-ok="rose">
      <circle cx={cx} cy={cy} r={r * 0.82} className="v3c-rose-ring" />
      <circle cx={cx} cy={cy} r={r * 0.74} className="v3c-rose-ring-in" />
      {Array.from({ length: 64 }, (_, i) => {
        const a = (i * Math.PI) / 32;
        const k = i % 8 === 0 ? 0.7 : 0.77;
        return <line key={i} x1={cx + Math.cos(a) * r * k} y1={cy + Math.sin(a) * r * k} x2={cx + Math.cos(a) * r * 0.82} y2={cy + Math.sin(a) * r * 0.82} className="v3c-rose-tick" />;
      })}
      {rays}
      <circle cx={cx} cy={cy} r={r * 0.06} className="v3c-rose-hub" />
      {/* The lily over north. */}
      <path
        d={`M${cx} ${cy - r * 1.22} q${r * 0.08} ${r * 0.1} 0 ${r * 0.22} q${-r * 0.08} ${-r * 0.12} 0 ${-r * 0.22} M${cx - r * 0.12} ${cy - r * 1.04} q${r * 0.06} ${-r * 0.1} ${r * 0.12} ${r * 0.04} q${r * 0.06} ${-r * 0.14} ${r * 0.12} ${-r * 0.04}`}
        className="v3c-rose-lily"
      />
    </g>
  );
}

/** The land: water-lines fading out to sea, the land wash, the coast in ink, hills hatched on the shaded (lower right) side. */
export function V3Land({ id, loops }: { id: string; loops: { loop: P[]; hexes: P[] }[] }) {
  const land = loops.map((l) => pathOf(l.loop)).join('');
  const hills: JSX.Element[] = [];
  loops.forEach((l, li) => {
    const centres = l.hexes.map(([x, y]) => hexCentre(x, y));
    // One hill per land hex, a little off the centre; a lone hex gets a small one.
    centres.forEach(([x, y], i) => {
      const s = (l.hexes.length === 1 ? 0.75 : 1) * (0.85 + hash(x, y, 7) * 0.35);
      const dx = (hash(x, y, 8) - 0.5) * 6;
      const dy = (hash(x, y, 9) - 0.5) * 4;
      hills.push(<Hill key={`${li}-${i}`} x={x + dx} y={y + dy + 3} s={s} />);
    });
  });
  return (
    <g className="v3c-land" pointerEvents="none" data-art-overlap-ok="land">
      {[0, 1, 2, 3].map((i) => (
        <path key={i} d={land} className={`v3c-wline v3c-wline-${i}`} mask={`url(#${id}-ring${i})`} />
      ))}
      <path d={land} fill={`url(#${id}-land)`} />
      <path d={land} fill={`url(#${id}-parch)`} opacity="0.45" />
      {/* The shore wash: a soft darker band inside the coast on the shaded side. */}
      <path d={land} className="v3c-shore" clipPath={`url(#${id}-land-clip)`} transform="translate(-1.6 -1.6)" />
      <g clipPath={`url(#${id}-land-clip)`}>{hills}</g>
      <path d={land} className="v3c-coast" />
    </g>
  );
}

/** An engraved hill: a soft peak, the lit side plain, the shaded side hatched, a foot line. */
function Hill({ x, y, s }: { x: number; y: number; s: number }) {
  const w = 9 * s;
  const h = 8 * s;
  const hatch = [0.25, 0.45, 0.65, 0.85].map((t) => {
    const px = x + w * t * 0.9;
    const top = y - h * (1 - t * 0.95);
    return `M${r1(px - 0.6)} ${r1(top + 0.8)}L${r1(px + 0.4)} ${r1(y - 0.3)}`;
  });
  return (
    <g className="v3c-hill">
      <path d={`M${r1(x - w)} ${r1(y)} Q${r1(x - w * 0.35)} ${r1(y - h * 0.9)} ${r1(x)} ${r1(y - h)} Q${r1(x + w * 0.4)} ${r1(y - h * 0.85)} ${r1(x + w)} ${r1(y)}`} className="v3c-hill-line" />
      <path d={hatch.join('')} className="v3c-hill-hatch" />
      <path d={`M${r1(x - w * 1.1)} ${r1(y + 0.6)}H${r1(x + w * 1.15)}`} className="v3c-hill-foot" />
    </g>
  );
}

/** Soundings: small depth numbers in the open water, away from the zone centres (icons, labels, tokens) and borders. */
export function V3Soundings({ map }: { map: SeaMap }) {
  const out: JSX.Element[] = [];
  const hexZone = new Map<string, number>();
  (map.hexes ?? []).forEach((hs, z) => hs.forEach(([x, y]) => hexZone.set(`${x},${y}`, z)));
  (map.hexes ?? []).forEach((hs, z) => {
    if (map.grid === 'hex' || !hs.length) return;
    const c = zoneCentre(map, z);
    hs.forEach(([x, y]) => {
      const [px, py] = hexCentre(x, y);
      if (Math.hypot(px - c[0], py - c[1]) < 2.2 * R) return;
      for (let k = 0; k < 6; k++) {
        const [nx, ny] = neighbour(x, y, k);
        if (hexZone.get(`${nx},${ny}`) !== z) return;
      }
      if (hash(x, y, 11) > 0.55) return;
      const deep = map.cells[z].type === 'shoal' || map.cells[z].type === 'reef' ? 1 + Math.floor(hash(x, y, 12) * 4) : 8 + Math.floor(hash(x, y, 12) * 40);
      out.push(
        <text key={`${x},${y}`} x={r1(px + (hash(x, y, 13) - 0.5) * 8)} y={r1(py + 2)} className="v3c-sounding">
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
export function V3ZoneMarks({ map }: { map: SeaMap }) {
  const out: JSX.Element[] = [];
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
      } else if (c.type === 'reef' && !nearCentre && hash(x, y, 60) < 0.8) {
        const dx = (hash(x, y, 61) - 0.5) * HW * 0.6;
        const dy = (hash(x, y, 62) - 0.5) * R * 0.9 + (map.grid === 'hex' ? 8 : 0);
        out.push(<path key={`${k}r`} d={`M${r1(px + dx - 2.2)} ${r1(py + dy)}h4.4M${r1(px + dx)} ${r1(py + dy - 2.2)}v4.4`} className="v3c-reef-cross" />);
        if (hash(x, y, 63) < 0.5) out.push(<circle key={`${k}rd`} cx={r1(px - dx * 0.6)} cy={r1(py + dy * 0.5 + 4)} r={0.8} className="v3c-stipple" />);
      } else if (c.type === 'fog' && !nearCentre) {
        out.push(<path key={`${k}f`} d={`M${r1(px - 11)} ${r1(py + 6)} q5.5 -3 11 0 t11 0`} className="v3c-fog-line" />);
      } else if (c.type === 'current' && c.to !== null && !nearCentre && hash(x, y, 70) < 0.7) {
        const [tx, ty] = zoneCentre(map, c.to);
        const len = Math.hypot(tx - centre[0], ty - centre[1]) || 1;
        const ux = (tx - centre[0]) / len;
        const uy = (ty - centre[1]) / len;
        const ax = px - ux * 7;
        const ay = py - uy * 7;
        const bx = px + ux * 7;
        const by = py + uy * 7;
        out.push(
          <path
            key={`${k}c`}
            d={`M${r1(ax)} ${r1(ay)}L${r1(bx)} ${r1(by)}M${r1(bx - ux * 3.5 - uy * 2.4)} ${r1(by - uy * 3.5 + ux * 2.4)}L${r1(bx)} ${r1(by)}L${r1(bx - ux * 3.5 + uy * 2.4)} ${r1(by - uy * 3.5 - ux * 2.4)}M${r1(ax - uy * 1.6)} ${r1(ay + ux * 1.6)}l${r1(ux * 2.2 + uy * 1.6)} ${r1(uy * 2.2 - ux * 1.6)}`}
            className="v3c-current-feather"
          />,
        );
      }
    });
  });
  return (
    <g pointerEvents="none" data-art-overlap-ok="zone-marks">
      {out}
    </g>
  );
}

/** A label on a parchment ribbon (the ends cut in a swallow-tail), text in the period italic. */
export function V3Label({ x, y, text }: { x: number; y: number; text: string }) {
  const w = Math.max(30, text.length * 4.6 + 12);
  const h = 11;
  const l = x - w / 2;
  const t = y - h / 2 - 3;
  return (
    <g className="v3c-label" data-art-box="label">
      <path d={`M${r1(l + 1.5)} ${r1(t + 2.2)}h${r1(w - 3)}v${h}h${r1(-(w - 3))}z`} className="v3c-ribbon-shadow" />
      <path d={`M${r1(l - 4)} ${r1(t)}l4 ${h / 2}l-4 ${h / 2}h${r1(w + 8)}l-4 ${-h / 2}l4 ${-h / 2}z`} className="v3c-ribbon" />
      <text x={x} y={y} className="v3c-label-text">
        {text}
      </text>
    </g>
  );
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
    if (map.grid === 'hex') return keep.push([x, y]);
    keep.push([x, y], [x - 20, y], [x + 20, y], [x, y - 22], [x, y + 33], [x - 30, y + 33], [x + 30, y + 33]);
  });
  // The land with its water-lines (about 1.2 hex out to sea) stays clear too.
  for (const [x, y] of landHexes(map)) {
    const [cx, cy] = hexCentre(x, y);
    keep.push([cx, cy - 20], [cx, cy + 20], [cx - 20, cy], [cx + 20, cy]);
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
  return { at: best.at, r: Math.max(16, Math.min(rMax, best.clear * 0.95)) };
}

/**
 * Places for the zone labels (new look): under the zone centre if it is clear, else above, to a side or lower; clear
 * of the zone icons (above each centre), the land with its coast and the labels placed before. Returns the centre of
 * each label (null — the zone has no label).
 */
export function labelPlaces(map: SeaMap): (P | null)[] {
  type Box = [number, number, number, number];
  const hit = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const blocks: Box[] = [];
  const centres = map.cells.map((c, z) => (c.type === 'island' || !(map.hexes?.[z]?.length) ? null : zoneCentre(map, z)));
  centres.forEach((c) => c && blocks.push([c[0] - 15, c[1] - 32, c[0] + 15, c[1] - 12]));
  for (const [x, y] of landHexes(map)) {
    const [cx, cy] = hexCentre(x, y);
    blocks.push([cx - 17, cy - 17, cx + 17, cy + 17]);
  }
  const { w, h } = { w: (map.w + 0.5) * HW, h: 2 * R + (map.h - 1) * 1.5 * R };
  return map.cells.map((c, z) => {
    const at = centres[z];
    if (!at || !c.label) return null;
    const lw = Math.max(30, c.label.length * 4.6 + 12) + 8;
    const tries: P[] = [[0, 33], [0, 44], [0, -40], [-24, 33], [24, 33], [-36, 40], [36, 40], [0, 54]];
    let best: { p: P; n: number } | null = null;
    for (const [dx, dy] of tries) {
      const x = Math.min(w - lw / 2 - 2, Math.max(lw / 2 + 2, at[0] + dx));
      const y = Math.min(h - 6, Math.max(8, at[1] + dy));
      const box: Box = [x - lw / 2, y - 9, x + lw / 2, y + 4];
      const n = blocks.filter((b) => hit(b, box)).length;
      if (!best || n < best.n) best = { p: [x, y], n };
      if (n === 0) break;
    }
    const [x, y] = best!.p;
    blocks.push([x - lw / 2, y - 9, x + lw / 2, y + 4]);
    return best!.p;
  });
}
