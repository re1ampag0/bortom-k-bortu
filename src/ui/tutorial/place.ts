// Where the coach's bubble stands (Coach.tsx): pure geometry in screen points, checked by tests/tutorial.test.ts on the
// boxes of real screens. Beside the thing the hint is about when that place is free, else the nearest free place: the
// open sea between the fleets, most often. It never covers the thing itself, and the ships only when nothing else is left.

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Spot {
  left: number;
  top: number;
  /** The arrow at the bubble's edge: only when the bubble stands right beside the thing. */
  arrow: 'up' | 'down' | null;
  arrowX: number;
}

export interface Scene {
  /** The size of the screen. */
  screen: { w: number; h: number };
  bubble: { w: number; h: number };
  /** The thing the hint is about; null — the bubble stands in the upper part of the screen. */
  target: Box | null;
  /** The sheet the thing is on: the bubble stands outside it, not over the cards it shows. */
  around?: Box | null;
  /** The buttons it must never cover: the ✕ of a sheet and the buttons at its foot. */
  buttons?: Box[];
  /** The ships on the screen, own and enemy: their Hull, Guns and Volley are what the player looks at. */
  ships?: Box[];
}

export const GAP = 12;
export const MARGIN = 8;
const EDGE = 5;

/** What a covered point costs: the thing itself and buttons most, then its sheet, then a ship. */
const COST = { target: 8, button: 8, around: 3, ship: 2 };

const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** A ship without its frame: a bubble that only touches the frame hides nothing. */
const inner = (b: Box): Box => ({ x: b.x + EDGE, y: b.y + EDGE, w: Math.max(0, b.w - 2 * EDGE), h: Math.max(0, b.h - 2 * EDGE) });

export const union = (bs: Box[]): Box | null => {
  if (bs.length === 0) return null;
  const x0 = Math.min(...bs.map((b) => b.x));
  const y0 = Math.min(...bs.map((b) => b.y));
  const x1 = Math.max(...bs.map((b) => b.x + b.w));
  const y1 = Math.max(...bs.map((b) => b.y + b.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
};

export function place({ screen, bubble, target, around = null, buttons = [], ships = [] }: Scene): Spot {
  const w = Math.min(bubble.w, screen.w - 2 * MARGIN);
  const h = bubble.h;
  const clampLeft = (x: number) => Math.max(MARGIN, Math.min(x, screen.w - w - MARGIN));
  const clampTop = (y: number) => Math.max(MARGIN, Math.min(y, screen.h - h - MARGIN));
  const cost = (left: number, top: number) => {
    const me = { x: left, y: top, w, h };
    return (
      (target ? overlap(me, target) * COST.target : 0) +
      (around ? overlap(me, around) * COST.around : 0) +
      buttons.reduce((n, b) => n + overlap(me, b), 0) * COST.button +
      ships.reduce((n, b) => n + overlap(me, inner(b)), 0) * COST.ship
    );
  };
  // The places along the edges of the ships: above and below them, and beside them on a wide screen.
  const tops = ships.flatMap((b) => [b.y - GAP - h, b.y + b.h + GAP]);
  const lefts = ships.flatMap((b) => [b.x - GAP - w, b.x + b.w + GAP]);

  if (!target) {
    const left = (screen.w - w) / 2;
    const all = [screen.h * 0.3 - h / 2, ...tops, MARGIN, screen.h * 0.55 - h / 2].map(clampTop);
    return { left, top: best(all.map((top) => ({ left, top, arrow: null })), cost, all[0], left).top, arrow: null, arrowX: 0 };
  }

  const anchor = around ? union([target, around])! : target;
  const cx = target.x + target.w / 2;
  const own = clampLeft(cx - w / 2);
  const above = anchor.y - GAP - h;
  const below = anchor.y + anchor.h + GAP;
  // Big things (the hand, the chart's zones) prefer the side with more room.
  const preferAbove = anchor.y + anchor.h / 2 > screen.h / 2;
  const spots: Omit<Spot, 'arrowX'>[] = [];
  for (const up of preferAbove ? [true, false] : [false, true]) {
    if (up ? above >= MARGIN : below + h <= screen.h - MARGIN) spots.push({ left: own, top: up ? above : below, arrow: up ? 'down' : 'up' });
  }
  // Farther places: the ring around the thing shows what the hint is about, the arrow would point at something else.
  for (const left of [own, ...lefts.map(clampLeft)])
    for (const top of [anchor.y + MARGIN, ...tops, MARGIN, screen.h - h - MARGIN].map(clampTop)) spots.push({ left, top, arrow: null });
  const at = best(spots, cost, spots[0].top, own);
  return { ...at, arrowX: Math.min(Math.max(18, cx - at.left), w - 18) };
}

/** The place that covers least; of equal ones the nearest to the first place, a place with an arrow before the others. */
function best<T extends { left: number; top: number; arrow: Spot['arrow'] }>(spots: T[], cost: (left: number, top: number) => number, top: number, left: number): T {
  const far = (x: T) => (x.arrow ? 0 : 1 + Math.abs(x.top - top) + Math.abs(x.left - left));
  return spots.reduce((a, b) => {
    const d = cost(b.left, b.top) - cost(a.left, a.top);
    return d < -1 || (d <= 1 && far(b) < far(a)) ? b : a;
  });
}
