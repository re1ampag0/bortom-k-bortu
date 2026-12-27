// Window «Поле и мир 2», wave 3: the marks of the new mechanics on the sea map (behind flags, off by default — drawn only
// for the mechanics a game has on). Each mark is the map's hint for one rule line (texts.ts, MECH_RULE): an anchor in a
// cove (shelter), a spiral (whirlpool), a chest with a cross (treasure), a storm cloud on its round and its way round the
// sea (storm), a lighthouse with its beams, the wind of the round, the tide over the shoals. Engraved ink on the chart,
// in both looks; static SVG, no filters.
import { stormZone, windOf, type SeaMap, type SeaMech, type SeaRules } from '../../engine/seaMap';

type P = [number, number];
const f = (n: number) => Math.round(n * 10) / 10;

/** Where a zone's mechanic mark stands: left of its icon (the wreck is to the right); inside the hex on «Клетки». */
function markAt(map: SeaMap, c: P): { x: number; y: number; s: number } {
  return map.grid === 'hex' ? { x: c[0] - 9.5, y: c[1] - 9, s: 0.5 } : { x: c[0] - 30, y: c[1] - 22, s: 1 };
}

export function MechMarks({ map, rules, round, centres, w }: { map: SeaMap; rules: SeaRules; round: number; centres: P[]; w: number }) {
  const on = new Set<SeaMech>(rules.mech ?? []);
  if (!on.size) return null;
  const marks: JSX.Element[] = [];
  const place = (z: number, el: (x: number, y: number) => JSX.Element, key: string) => {
    const { x, y, s } = markAt(map, centres[z]);
    marks.push(
      <g key={key} transform={`translate(${f(x)} ${f(y)}) scale(${s})`} className="smm">
        {el(0, 0)}
      </g>,
    );
  };
  const m = map.mech;
  if (on.has('shelter')) for (const z of m.shelter ?? []) place(z, () => <Shelter />, `sh${z}`);
  if (on.has('whirlpool')) for (const z of m.whirlpool ?? []) place(z, () => <Whirlpool />, `wh${z}`);
  if (on.has('treasure')) for (const z of m.treasure ?? []) place(z, () => <Treasure />, `tr${z}`);
  if (on.has('lighthouse')) for (const z of m.lighthouse ?? []) place(z, () => <Lighthouse />, `lh${z}`);
  // The storm: its way round the sea (a dotted line between the zones in turn), the cloud over this round's zone.
  const storm = stormZone(map, rules, round);
  const way = on.has('storm') ? (m.storm ?? []) : [];
  if (way.length > 1) {
    const pts = [...way, way[0]].map((z) => centres[z]);
    marks.unshift(<path key="sway" d={'M' + pts.map(([x, y]) => `${f(x)} ${f(y + (map.grid === 'hex' ? 0 : 8))}`).join('L')} className="smm-storm-way" />);
  }
  if (storm !== null) place(storm, () => <Storm />, 'storm');
  // The tide: waves over the shoals while it is high (even rounds).
  if (on.has('tide') && round % 2 === 0) {
    map.cells.forEach((c, z) => {
      if (c.type === 'shoal') place(z, () => <Tide />, `td${z}`);
    });
  }
  // The wind of the round: a puff with its arrow at the top edge of the chart, pointing the way it blows.
  const wind = windOf(rules, round);
  if (wind) {
    const x = w / 2;
    const y = map.grid === 'hex' ? 7 : 10;
    marks.push(
      <g key="wind" transform={`translate(${f(x)} ${y}) scale(${wind})`} className="smm smm-wind">
        <rect x={-30} y={-8} width={60} height={16} rx={8} className="smm-plate" />
        <path d="M-22 -3q8 -3 16 0t16 0M-24 3q9 -3 18 0t18 0" className="smm-gust" />
        <path d="M14 0l9 0M18 -4l5 4l-5 4" className="smm-arrow" />
      </g>,
    );
  }
  return (
    <g className="smm-layer" pointerEvents="none" data-art-overlap-ok="mech-marks">
      {marks}
    </g>
  );
}

/** An anchor in a cove: a crescent of shore round the anchor. */
function Shelter() {
  return (
    <g>
      <circle r={9.5} className="smm-plate" />
      <path d="M-7 4a8 8 0 0 0 14 0" className="smm-shore" />
      <circle cy={-5.4} r={1.4} className="smm-line" />
      <path d="M0 -4v9M-3.6 -2.4h7.2M-5 2.2q0.6 3.6 5 3.4q4.4 0.2 5 -3.4" className="smm-line" />
    </g>
  );
}

/** A spiral drawn inwards, the water turning. */
function Whirlpool() {
  let d = '';
  for (let i = 0; i <= 40; i++) {
    const a = i * 0.42;
    const r = 8.5 - i * 0.19;
    d += `${i ? 'L' : 'M'}${f(Math.cos(a) * r)} ${f(Math.sin(a) * r * 0.8)}`;
  }
  return (
    <g>
      <circle r={9.5} className="smm-plate" />
      <path d={d} className="smm-line" />
    </g>
  );
}

/** «X marks the spot»: a cross with serifs over a small chest. */
function Treasure() {
  return (
    <g>
      <circle r={9.5} className="smm-plate" />
      <path d="M-5 -1h10v6h-10zM-5 -1q5 -4.4 10 0" className="smm-chest" />
      <path d="M-6.6 -7.4l13.2 9M6.6 -7.4l-13.2 9" className="smm-x" />
    </g>
  );
}

/** A lighthouse: a tapered tower with bands, the lantern, two beams. */
function Lighthouse() {
  return (
    <g>
      <circle r={9.5} className="smm-plate" />
      <path d="M-2.6 7l1 -10h3.2l1 10z" className="smm-tower" />
      <path d="M-2.1 2h4.2M-1.7 -1.6h3.4" className="smm-line" />
      <path d="M-1.8 -3v-2.6h3.6v2.6z" className="smm-lamp" />
      <path d="M-2.2 -4.4l-6 -2.2M2.2 -4.4l6 -2.2M-2.2 -4.2l-6 1.2M2.2 -4.2l6 1.2" className="smm-beam" />
    </g>
  );
}

/** A storm cloud with a bolt and slanting rain. */
function Storm() {
  return (
    <g>
      <circle r={10.5} className="smm-plate smm-plate-dark" />
      <path d="M-7.5 0a3.4 3.4 0 0 1 2 -6.2a4.4 4.4 0 0 1 8.2 -0.6a3.2 3.2 0 0 1 4.4 4.4q0 2.4 -2.4 2.4z" className="smm-cloud" />
      <path d="M0.6 -0.6l-2.6 4.4h2.4l-1.8 4.2l4.6 -5.6h-2.4l1.6 -3z" className="smm-bolt" />
      <path d="M-5.6 2.4l-1.4 3.4M-2.8 2.4l-1.4 3.4M4.4 2.4l-1.4 3.4" className="smm-rain" />
    </g>
  );
}

/** High tide over a shoal: two rows of waves. */
function Tide() {
  return (
    <g>
      <circle r={9.5} className="smm-plate" />
      <path d="M-7 -2q1.75 -2 3.5 0t3.5 0t3.5 0t3.5 0M-7 3q1.75 -2 3.5 0t3.5 0t3.5 0t3.5 0" className="smm-wave" />
    </g>
  );
}

/** A small legend swatch of a mechanic's mark (SeaLegend). */
export function MechSwatch({ m }: { m: SeaMech }) {
  const el = { shelter: <Shelter />, whirlpool: <Whirlpool />, treasure: <Treasure />, lighthouse: <Lighthouse />, storm: <Storm />, tide: <Tide /> }[m as string];
  return (
    <svg viewBox="-12 -12 24 24" className="sm-legend-icon smm" aria-hidden="true">
      {el ?? (m === 'wind' ? <path d="M-9 -2q4 -2.5 8 0t8 0M-9 3q4 -2.5 8 0t8 0M5 -5l4 2.5l-4 2.5" className="smm-gust" /> : <path d="M-8 2h16M-4 -3h8" className="smm-line" />)}
      {m === 'convoy' && <path d="M-7 -5l3 3l-3 3M1 -5l3 3l-3 3" className="smm-line" />}
    </svg>
  );
}
