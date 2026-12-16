// Wave 4, the author's amendment №1 «бой происходит на кораблях»: where a table has ships on the water (v3 «Лоция», the
// directions d1 and d3), the effects of a battle happen on the ships themselves — the guns fire from the ports of the
// shooter's side that looks at the target, the balls fly from ship to ship and hit the ship: the hull (splinters, holes),
// the sails (torn cloth), the deck (the crew); the number of the damage rises over the ship; a sinking ship goes down
// itself. Without ships on the water (the current look) every effect stays as it was.
//
// THE CONTRACT OF THE POINTS (CONTRACTS, wave 4): a ship on the water is an element [data-fx-boat="<code>"] — the box of
// its picture — with [data-fx-bow="left|right"], and inside it the places of the picture, [data-fx-part=…] (the names
// of CONTRACTS §8.3):
//   hull       — a box: the hull from the deck down to the waterline;
//   ports      — a line (height 0): the row of the gun ports of the side we see; a ship drawn with both sides may give
//                two, each with [data-fx-side] ("left|right", or "top|bottom" on the Chart of d2 — the value is a name
//                only: the guns fire from the row nearer the target, found by its place);
//   deck       — a line: the deck, where the crew stands and a fire burns;
//   sails      — a box: the sails between the masts;
//   waterline  — a line: where the hull meets the water (foam, bubbles, the sinking);
//   bow, stern — points (optional).
// Optional [data-fx-bob] inside the boat: the part that goes under the water at a sinking or a dive (the picture with its
// holes and fire); without it d3's .d3-bob or the first img.
// A plank's portrait of the ship may carry [data-fx-portrait="<code>"] (d2): the effects do not need it.
// A ship that gives no places (v3 «Лоция», drawn before the contract) gets them from the shares of its picture box (the
// A5/v3 ship 132 × 96, the waterline at 71). Every direction gives the same places on its ships, so this one module makes
// the battle on all of them.
import type { Track } from '../../../engine/types';
import { boardW, bx, plank, type Box, type FxCtx, type Pt } from './primitives';

export type BoatPart = 'hull' | 'ports' | 'deck' | 'sails' | 'waterline' | 'bow' | 'stern';

/** The shares of the box of a v3 boat (boats.ts: 132 × 96, the ship 120 × 78 at x 6, the waterline at 71), bow to the left. */
const V3_SHARES: Record<BoatPart, [number, number, number, number]> = {
  hull: [0.14, 0.6, 0.86, 0.74],
  ports: [0.2, 0.67, 0.8, 0.67],
  deck: [0.18, 0.6, 0.82, 0.6],
  sails: [0.22, 0.08, 0.78, 0.52],
  waterline: [0.12, 0.74, 0.88, 0.74],
  bow: [0.1, 0.68, 0.1, 0.68],
  stern: [0.9, 0.6, 0.9, 0.6],
};

const shown = (el: Element | null): el is HTMLElement => !!el && (el as HTMLElement).offsetWidth > 0 && el.getClientRects().length > 0;

/** The ship of `code` on the water (not a wreck), or null when the table has none. */
export function boatEl(ctx: FxCtx, code: string): HTMLElement | null {
  const el = ctx.board.querySelector<HTMLElement>(`[data-fx-boat="${code}"]:not(.wreck)`);
  return shown(el) ? el : null;
}

/** The battle is shown on the ships: both ships are on the water. */
export function onBoats(ctx: FxCtx, ...codes: string[]): boolean {
  return codes.length > 0 && codes.every((c) => !!boatEl(ctx, c));
}

/** The box of a place of a ship (lines have h = 0). */
export function boatPart(ctx: FxCtx, code: string, part: BoatPart): Box | null {
  const el = boatEl(ctx, code);
  if (!el) return null;
  const pt = el.querySelector(`[data-fx-part="${part}"]`);
  if (pt) {
    const b = bx(ctx, pt);
    return b;
  }
  const b = bx(ctx, el);
  const far = el.dataset.fxBow === 'right' || el.classList.contains('far');
  let [x0, y0, x1, y1] = V3_SHARES[part];
  if (far) [x0, x1] = [1 - x1, 1 - x0];
  const x = b.x + b.w * x0, y = b.y + b.h * y0, w = b.w * (x1 - x0), h = b.h * (y1 - y0);
  return { x, y, w, h, r: x + w, b: y + h, cx: x + w / 2, cy: y + h / 2 };
}

/** A point of a place: `k` along it (0 — its left end), `j` down it (0 — its top). */
export function boatPt(ctx: FxCtx, code: string, part: BoatPart, k = 0.5, j = 0.5): Pt | null {
  const b = boatPart(ctx, code, part);
  return b ? { x: b.x + b.w * k, y: b.y + b.h * j } : null;
}

/** The place of a ship a track lives in: the Hull — the hull, the Sails — the sails, the Guns — the ports, the Crew — the deck. */
export const PART_OF: Record<Track, BoatPart> = { hull: 'hull', sails: 'sails', guns: 'ports', crew: 'deck' };

/** A fixed scatter for the i-th ball (the same shot looks the same when the show is replayed). */
const spread = (i: number, k: number) => { const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };

/** Where the i-th ball of a Volley hits a ship for a track: spread over the place, never twice in the same spot. */
export function hitPoint(ctx: FxCtx, code: string, t: Track, i: number): Pt | null {
  const part = PART_OF[t], b = boatPart(ctx, code, part);
  if (!b) return null;
  const k = 0.18 + 0.64 * ((i * 0.37 + spread(i, 1) * 0.3) % 1);
  const j = part === 'hull' ? 0.25 + 0.5 * spread(i, 2) : part === 'sails' ? 0.2 + 0.6 * spread(i, 3) : 0;
  return { x: b.x + b.w * k, y: b.y + b.h * j };
}

/**
 * The muzzle of the g-th of n guns: along the row of ports, from the end nearer the target (the first gun fires at the bow
 * or the stern that looks at it), every gun at its own port.
 */
export function portPoint(ctx: FxCtx, code: string, g: number, n: number, toward: Pt): Pt | null {
  const el = boatEl(ctx, code), sides = el ? [...el.querySelectorAll('[data-fx-part="ports"][data-fx-side]')] : [];
  const near = sides.length > 1 ? sides.map((s) => bx(ctx, s)).sort((p, q) => Math.hypot(p.cx - toward.x, p.cy - toward.y) - Math.hypot(q.cx - toward.x, q.cy - toward.y))[0] : null;
  const b = near ?? boatPart(ctx, code, 'ports');
  if (!b) return null;
  const step = n > 1 ? 1 / (n - 1) : 0;
  const k0 = 0.12 + 0.76 * Math.min(1, g * step);
  const k = toward.x >= b.cx ? 1 - k0 : k0;
  return { x: b.x + b.w * k, y: b.y };
}

/** Over the ship: the place for the number of the damage (above the sails, inside the board). */
export function boatTop(ctx: FxCtx, code: string): Pt | null {
  const s = boatPart(ctx, code, 'sails'), h = boatPart(ctx, code, 'hull');
  if (!s || !h) return null;
  return { x: h.cx, y: Math.max(8, s.y + s.h * 0.25) };
}

/** The spot for a label of a ship on the water: over its sails (a `.tag` is centred on its left/top). null — no ship shown. */
export function overBoat(ctx: FxCtx, code: string, lift = 10): Pt | null {
  const s = boatPart(ctx, code, 'sails'), h = boatPart(ctx, code, 'hull');
  if (!s || !h) return null;
  const up = { x: h.cx, y: Math.max(14, s.y - lift) };
  // over the sails lies the ship's own plank (v3, the top row): the label would hide the numbers it tells of — it goes
  // beside the sails instead, on the side of the middle of the table (blind review, round 2)
  const own = plank(ctx, code), marks = own ? [...own.querySelectorAll('.plank-head, [data-fx-track]')].map((e) => bx(ctx, e)).filter((b) => b.w > 0) : [];
  const hits = (p: Pt) => marks.some((b) => p.x + 44 > b.x && p.x - 44 < b.r && p.y + 12 > b.y && p.y - 12 < b.b);
  if (!hits(up)) return up;
  const higher = { x: up.x, y: up.y - 28 };
  if (higher.y > 14 && !hits(higher)) return higher;
  const W = boardW(ctx), toMid = s.cx < W / 2 ? 1 : -1;
  const side = (k: number) => ({ x: Math.min(W - 50, Math.max(50, k > 0 ? s.r + 40 : s.x - 40)), y: s.y + s.h * 0.3 });
  return [side(toMid), side(-toMid)].find((p) => !hits(p)) ?? side(toMid);
}
