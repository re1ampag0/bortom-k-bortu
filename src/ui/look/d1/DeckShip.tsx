// d1 «Ночная палуба» (wave 4, idea A «корабли вместо табличек»): the ship of a plank, big, on the night water. The ship
// itself shows its state — the sails set (all / fewer / none), holes in the hull for the lost Hull, burnt-out ports for
// the lost Guns, men on deck for the Crew, fire — and the plank around it is only a thin brass strip of numbers (d1.css).
// The drawing is the art kit of the print (tools/look-d1/render.mjs → art/*.webp), one <img> per state: nothing inside
// it moves, the table only swaps or moves it (docs/mockups/anim/RULES.md 2).
//
// Anchors of the effects — CONTRACTS §8.3 (draft of «Анимации»): the root carries data-fx-boat=<code>; inside, empty
// boxes with data-fx-part = hull | ports (+ data-fx-side left|right) | sails | deck | waterline (and stern — the lantern)
// mark where a shot lands, where the guns fire from, where the sails are, where men stand, where the ship meets the water;
// data-fx-caption=<code> — where a short caption of a Volley stands by the ship.
import { memo, useMemo } from 'react';
import { FLAME } from '../../game/art/fire';
import { useLook } from '../look';
import geo from '../../art/d1/ships.json';

const ART = import.meta.glob('../../art/d1/ship-*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const KIND: Record<string, string> = { Ж: 'pearl', М: 'revenge', И: 'endeavour', Г: 'dutch' };
type Frame = { x0: number; x1: number; top: number; bottom: number };
const FRAMES = geo.frames as Record<'near' | 'far', Frame>;
const FH = FRAMES.near.bottom - FRAMES.near.top;
const fw = (F: Frame) => F.x1 - F.x0;
/** A point of the ship (kit units, the waterline at y 0) → percent of the picture box of its row. */
const pxOf = (F: Frame) => (x: number) => `${(((x - F.x0) / fw(F)) * 100).toFixed(2)}%`;
const py = (y: number) => `${(((y - FRAMES.near.top) / FH) * 100).toFixed(2)}%`;

/** A fixed scatter: a mark must not jump between renders (not the game's RNG — nothing here changes the game). */
const rnd = (i: number, k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };

export type DeckShipProps = {
  code: string;
  near: boolean;
  sunk: boolean;
  submerged: boolean;
  fires: number;
  hull: [number, number];
  sails: [number, number];
  guns: [number, number];
  crew: [number, number];
};

function sailSet(v: number, max: number): 'full' | 'reefed' | 'furled' {
  return v >= max ? 'full' : v <= 0 ? 'furled' : 'reefed';
}

/** The overlay of the damage in the picture's own units (viewBox = the frame of the kit render). */
function damageSvg(kind: string, row: string, p: DeckShipProps): string {
  const g = (geo.geo as Record<string, { hb: number; Bh: number; masts: { x: number; top: number }[] }>)[`${kind}-${row}`];
  if (!g) return '';
  const dir = row === 'far' ? -1 : 1; // the bow: left for the near row, right for the far one
  let s = '';
  // the Hull: a hole for every lost ~1/6 of it, along the side between the waterline and the rail
  const lostHull = p.hull[1] - p.hull[0];
  const holes = Math.min(7, Math.round((lostHull / Math.max(1, p.hull[1])) * 7));
  for (let i = 0; i < holes; i++) {
    const x = (-0.72 + 1.44 * ((i * 0.618 + 0.13) % 1)) * g.hb * dir;
    const y = -g.Bh * (0.28 + 0.5 * rnd(i, 3));
    const r = 1.5 + rnd(i, 5) * 1.1;
    const pts: string[] = [];
    for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2; const rr = r * (0.7 + rnd(i, k) * 0.5); pts.push(`${(x + Math.cos(a) * rr * 1.3).toFixed(2)},${(y + Math.sin(a) * rr * 0.85).toFixed(2)}`); }
    s += `<ellipse cx="${x.toFixed(2)}" cy="${(y + 0.3).toFixed(2)}" rx="${(r * 2.6).toFixed(2)}" ry="${(r * 1.5).toFixed(2)}" fill="url(#d1char)"/>`;
    s += `<path d="M${(x - r * 1.3).toFixed(2)} ${y.toFixed(2)} l${(-1.4 - rnd(i, 7)).toFixed(2)} -.4 M${(x + r * 1.2).toFixed(2)} ${(y + 0.4).toFixed(2)} l${(1.6 + rnd(i, 8)).toFixed(2)} .5" stroke="#b89a68" stroke-width=".5" stroke-linecap="round"/>`;
    s += `<polygon points="${pts.join(' ')}" fill="#06050a"/>`;
    s += `<path d="M${(x - r * 0.6).toFixed(2)} ${(y - r * 0.7).toFixed(2)} q${(r * 0.8).toFixed(2)} -${(r * 0.3).toFixed(2)} ${(r * 1.4).toFixed(2)} ${(r * 0.2).toFixed(2)}" stroke="#8fa6cc" stroke-width=".35" fill="none" opacity=".8"/>`;
  }
  // the Guns: a scorched, empty port for every lost gun (on the row of the ports, from the bow aft)
  const lostGuns = Math.max(0, p.guns[1] - p.guns[0]);
  for (let i = 0; i < lostGuns; i++) {
    const x = (-0.45 + 0.42 * i) * g.hb * dir, y = -g.Bh * 0.52;
    s += `<ellipse cx="${x.toFixed(2)}" cy="${(y - 1.6).toFixed(2)}" rx="3.4" ry="2.6" fill="url(#d1char)"/><rect x="${(x - 1.5).toFixed(2)}" y="${(y - 1.3).toFixed(2)}" width="3" height="2.6" fill="#0a0806"/>`;
  }
  // the Crew: men on the deck, lit by the lanterns from the stern
  const men = Math.max(0, Math.min(6, p.crew[0]));
  for (let i = 0; i < men; i++) {
    const x = (-0.38 + 0.26 * i + rnd(i, 9) * 0.06) * g.hb * dir, y = -g.Bh - 0.6;
    s += `<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)})"><path d="M-1.1 0 L-.8 -3.4 Q0 -4.1 .8 -3.4 L1.1 0 Z" fill="#141826"/><circle cx="0" cy="-4.5" r=".95" fill="#1a1e2c"/><path d="M${(0.45 * -dir).toFixed(2)} -4.9 a.95 .95 0 0 1 .5 .9" stroke="#e8b46a" stroke-width=".35" fill="none" opacity=".8"/></g>`;
  }
  if (!s) return '';
  const F = FRAMES[row as 'near' | 'far'];
  return `<svg viewBox="${F.x0} ${F.top} ${fw(F)} ${FH}" preserveAspectRatio="none"><defs><radialGradient id="d1char"><stop offset="0" stop-color="#120a06" stop-opacity=".9"/><stop offset=".6" stop-color="#2a1a10" stop-opacity=".45"/><stop offset="1" stop-color="#2a1a10" stop-opacity="0"/></radialGradient></defs>${s}</svg>`;
}

export const DeckShip = memo(function DeckShip(p: DeckShipProps) {
  const look = useLook();
  const kind = KIND[p.code];
  const row = p.near ? 'near' : 'far';
  const set = sailSet(p.sails[0], p.sails[1]);
  const url = kind ? ART[`../../art/d1/ship-${kind}-${row}-${set}.webp`] : undefined;
  const marks = useMemo(() => (look === 'd1' && kind ? damageSvg(kind, row, p) : ''), [look, kind, row, p.hull[0], p.hull[1], p.guns[0], p.guns[1], p.crew[0]]); // eslint-disable-line react-hooks/exhaustive-deps
  const burning = p.fires > 0 && !p.sunk;
  const flames = useMemo(() => (look === 'd1' && burning ? Array.from({ length: Math.min(3, p.fires) }, () => FLAME(18, true)).join('') : ''), [look, burning, p.fires]);
  if (look !== 'd1' || !url || !kind) return null;
  const g = (geo.geo as Record<string, { hb: number; Bh: number; masts: { x: number; top: number }[] }>)[`${kind}-${row}`];
  const dir = p.near ? 1 : -1;
  const F = FRAMES[row], px = pxOf(F);
  const main = g.masts[1] ?? g.masts[0];
  const part = (name: string, x: number, y: number, w: number, h: number) => (
    <i className="d1-part" data-fx-part={name} style={{ left: px(x - w / 2), top: py(y - h / 2), width: `${((w / fw(F)) * 100).toFixed(2)}%`, height: `${((h / FH) * 100).toFixed(2)}%` }} />
  );
  return (
    <span
      className={`d1-ship ${row}${p.sunk ? ' sunk' : ''}${p.submerged ? ' under' : ''}${burning ? ' burning' : ''} sails-${set}`}
      data-fx-boat={p.code}
      data-art-overlap-ok
      aria-hidden
    >
      <span className="d1-ship-body">
        <img src={url} alt="" draggable={false} decoding="async" />
        {marks && <span className="d1-ship-marks" dangerouslySetInnerHTML={{ __html: marks }} />}
        {flames && <span className="d1-ship-fire" dangerouslySetInnerHTML={{ __html: flames }} />}
      </span>
      {p.near && !p.sunk && <i className="d1-lamp-pool" style={{ left: px(g.hb * 0.95), top: py(2) }} />}
      {part('hull', 0, -g.Bh * 0.5, g.hb * 1.6, g.Bh * 0.9)}
      {/* the ports of the side, its halves by the screen (CONTRACTS §8.3: data-fx-side — the Volley takes the one towards the target) */}
      <i className="d1-part" data-fx-part="ports" data-fx-side="left" style={{ left: px(-g.hb * 0.8), top: py(-g.Bh * 0.52 - 1.5), width: `${((g.hb * 0.8 / fw(F)) * 100).toFixed(2)}%`, height: `${((3 / FH) * 100).toFixed(2)}%` }} />
      <i className="d1-part" data-fx-part="ports" data-fx-side="right" style={{ left: px(0), top: py(-g.Bh * 0.52 - 1.5), width: `${((g.hb * 0.8 / fw(F)) * 100).toFixed(2)}%`, height: `${((3 / FH) * 100).toFixed(2)}%` }} />
      {/* the place of a short caption of the Volley by the ship (CONTRACTS §8.3: data-fx-caption) — over the masts */}
      <i className="d1-part d1-caption" data-fx-caption={p.code} style={{ left: px(main.x - 40), top: py(Math.min(...g.masts.map((m) => m.top)) - 6), width: `${((80 / fw(F)) * 100).toFixed(2)}%`, height: '0' }} />
      {part('sails', main.x, main.top * 0.55, 46, main.top * -0.55)}
      {part('deck', 0, -g.Bh - 2, g.hb * 1.4, 4)}
      {part('waterline', 0, 0, g.hb * 2, 3)}
      {part('stern', g.hb * 0.95 * dir, -g.Bh * 1.2, 8, 8)}
    </span>
  );
});
