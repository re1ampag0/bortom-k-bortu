// d3 «Живое море»: the ship of a plank, big on the sea — the plank itself is no card any more (idea A «корабли вместо
// табличек»): its state is seen on the ship. Torn sails when the Sails are not whole (a second drawing of the kit: reefed and
// torn), holes in the hull for the lost Hull and a list when it is low, fire on deck, the hull under the water while
// «Под водой», the wreck when sunk. The numbers stay at the waterline (the tracks of the plank, restyled by d3.css).
//
// The points of the effects (CONTRACTS, wave 4, «точки кораблей»): the box of the ship [data-fx-boat=<code>] with
// [data-fx-bow=left|right] and inside it [data-fx-part=hull|ports|deck|sails|waterline|bow|stern] — boxes (hull, sails) and
// lines (ports, deck, waterline) in the places of this drawing (tools/look-d3 writes them to art/ships.json). The layer of
// the effects reads them (fx/boatPoints.ts): the guns fire from the ports, the balls hit the hull, the sails, the deck.
import { memo, useMemo, type CSSProperties } from 'react';
import { FLAME } from '../game/art/fire';
import { wreckUrl } from '../game/v3/boats';
import { shipGeo, shipSprite, SHIP_BOX, type ShipGeo } from './d3';

const pct = (v: number) => `${(v * 100).toFixed(2)}%`;
/** A fixed scatter (not the game's RNG — nothing here changes the game; a mark must not jump between renders). */
const rnd = (i: number, k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };

/** The holes of the lost Hull: ragged dark holes with split planks round them, along the hull band (in the 300×270 box). */
function holesSvg(g: ShipGeo, n: number, seed: number): string {
  const W = SHIP_BOX.w, H = SHIP_BOX.h;
  const [x0, y0, x1, y1] = [g.hull[0] * W, g.hull[1] * H, g.hull[2] * W, g.hull[3] * H];
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = x0 + (x1 - x0) * (0.18 + 0.64 * ((i * 0.37 + rnd(seed, i) * 0.3) % 1));
    const y = y0 + (y1 - y0) * (0.25 + 0.45 * rnd(seed, i + 9)) - 6;
    const r = 2.6 + rnd(seed, i + 3) * 1.6;
    let pts = '';
    for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2; const q = r * (0.7 + rnd(i + seed, k) * 0.45); pts += `${(x + Math.cos(a) * q * 1.3).toFixed(1)},${(y + Math.sin(a) * q * 0.85).toFixed(1)} `; }
    s += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(r * 2.6).toFixed(1)}" ry="${(r * 1.5).toFixed(1)}" fill="url(#d3char)"/>`
      + `<path d="M${(x - r * 1.4).toFixed(1)} ${(y - 0.6).toFixed(1)} l-${(2 + r).toFixed(1)} .5 l${(2 + r).toFixed(1)} .9Z M${(x + r * 1.3).toFixed(1)} ${(y + 0.5).toFixed(1)} l${(2.4 + r).toFixed(1)} .3 l-${(2.4 + r).toFixed(1)} .8Z" fill="#cfae76"/>`
      + `<polygon points="${pts}" fill="#0b0604"/>`
      + `<path d="M${(x - r * 0.9).toFixed(1)} ${(y - r * 0.5).toFixed(1)} q${(r * 0.8).toFixed(1)} -${(r * 0.5).toFixed(1)} ${(r * 1.7).toFixed(1)} 0" stroke="#ffcf8a" stroke-width=".5" fill="none" opacity=".7"/>`;
  }
  return n ? `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><defs><radialGradient id="d3char"><stop offset="0" stop-color="#1a0d06" stop-opacity=".75"/><stop offset="1" stop-color="#1a0d06" stop-opacity="0"/></radialGradient></defs>${s}</svg>` : '';
}

export interface D3ShipProps {
  code: string;
  far: boolean;
  sunk: boolean;
  submerged: boolean;
  fires: number;
  hull: number; hullMax: number;
  sails: number; sailsMax: number;
}

export const D3Ship = memo(function D3Ship({ code, far, sunk, submerged, fires, hull, hullMax, sails, sailsMax }: D3ShipProps) {
  const g = shipGeo(code, far);
  const torn = sails < sailsMax;
  const url = sunk ? wreckUrl('a') : shipSprite(code, far, torn);
  const lost = Math.max(0, hullMax - hull);
  const holes = useMemo(() => (g && !sunk ? holesSvg(g, Math.min(6, Math.ceil((lost * 6) / Math.max(1, hullMax))), code.charCodeAt(0)) : ''), [g, sunk, lost, hullMax, code]);
  const flames = useMemo(() => (fires > 0 && !sunk && g ? g.masts.slice(0, Math.min(3, fires)).map((x) => ({ x, svg: FLAME(far ? 18 : 24, false) })) : []), [fires, sunk, g, far]);
  if (!url || !g) return null;
  // the list: a badly holed hull lies over to its stern (the far row heels the other way, it sails the other way)
  const list = !sunk && hull > 0 && hull <= Math.max(1, Math.round(hullMax / 3)) ? 'low' : undefined;
  return (
    <span
      className={`d3-ship ${far ? 'far' : 'near'}${sunk ? ' wreck' : ''}${submerged ? ' under' : ''}`}
      data-fx-boat={code}
      data-fx-bow={far ? 'right' : 'left'}
      data-list={list}
      style={{ '--wl': pct(g.waterline) } as CSSProperties}
      data-art-overlap-ok
      aria-hidden
    >
      <span className="d3-bob" data-fx-bob>
        <img className="d3-ship-pic" src={url} alt="" draggable={false} decoding="async" />
        {holes && <span className="d3-holes" dangerouslySetInnerHTML={{ __html: holes }} />}
        {flames.map((f, i) => (
          <span key={i} className="d3-fire" style={{ left: pct(f.x), top: pct(g.deck) }} dangerouslySetInnerHTML={{ __html: f.svg }} />
        ))}
      </span>
      {!sunk && (
        <span className="d3-pts">
          <i data-fx-part="hull" style={{ left: pct(g.hull[0]), top: pct(g.hull[1] - 0.03), width: pct(g.hull[2] - g.hull[0]), height: pct(g.hull[3] - g.hull[1] + 0.03) }} />
          <i data-fx-part="ports" style={{ left: pct(g.hull[0] + 0.04), top: pct(g.ports - 0.01), width: pct(g.hull[2] - g.hull[0] - 0.08), height: 0 }} />
          <i data-fx-part="deck" style={{ left: pct(g.hull[0] + 0.03), top: pct(g.deck - 0.015), width: pct(g.hull[2] - g.hull[0] - 0.06), height: 0 }} />
          <i data-fx-part="waterline" style={{ left: pct(g.hull[0]), top: pct(g.waterline), width: pct(g.hull[2] - g.hull[0]), height: 0 }} />
          <i data-fx-part="sails" style={{ left: pct(g.sails[0]), top: pct(g.sails[1]), width: pct(g.sails[2] - g.sails[0]), height: pct(g.sails[3] - g.sails[1]) }} />
          <i data-fx-part="bow" style={{ left: pct(g.bow), top: pct(g.ports) }} />
          <i data-fx-part="stern" style={{ left: pct(g.stern), top: pct(g.deck) }} />
        </span>
      )}
    </span>
  );
});
