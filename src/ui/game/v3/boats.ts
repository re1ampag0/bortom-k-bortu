// The ships on the water of the new table: the detailed ships of A5 (art/bigShips.ts, bigships.json) and the accepted v3
// ships of the drawing library — the same drawings,
// every path and gradient kept — with what the table needs around them (признак 1 of «ВИД И РИСУНОК»): the reflection in
// the water, the shadow on it, the foam at the bow and the wake, one light from the top left over the whole ship (a light
// on the bellies of the sails, a shade at the far edge) and, for the far row, the haze of the distance.
// Each drawing is one <img> (a blob URL made once per kind): the browser rasterises it once, and the table only moves it —
// nothing inside a large SVG is animated (docs/mockups/anim/RULES.md 2).
import { bigShip, type BigShipKind } from '../art/bigShips';
import { SHIPS_V3_ACCEPTED, shipV3Svg, type ShipV3 } from '../../art/library/ships-v3';

/**
 * The drawing of a ship: the v3 ships of the drawing library where the art director accepted them («Месть», «Голландец»:
 * ratlines, lit sails, carved stern — signal svod--ships-v3), the A5 ship elsewhere. Both are 120×78 with the waterline at
 * 71; the library file is nested at the corner of the frame bigShip draws around (66, 71).
 */
function shipArt(kind: BigShipKind): string {
  if ((SHIPS_V3_ACCEPTED as readonly string[]).includes(kind)) {
    return shipV3Svg(kind as ShipV3).replace(/<svg\b[^>]*>/, '<svg x="6" y="0" width="120" height="78" viewBox="0 0 120 78" overflow="visible">');
  }
  return bigShip(kind, 66, 71, 1);
}

export const BOAT_KIND: Record<string, BigShipKind> = { Ж: 'pearl', М: 'revenge', И: 'endeavour', Г: 'dutch' };

/** The box of a boat picture: the ship (120×78 with the waterline at 71) and the water under it down to 96. */
export const BOAT_VB = { w: 132, h: 96, water: 71 } as const;

export type BoatRow = 'near' | 'far';
export type BoatSea = 'a' | 'b';

/** The colour of the water each sea mixes into the reflection and the haze. */
const SEA_TONE: Record<BoatSea, { haze: string; ripple: string; foam: string }> = {
  a: { haze: '#3d7f8e', ripple: '#1d4f5c', foam: '#f4f1e6' },
  b: { haze: '#2b4256', ripple: '#13202c', foam: '#e9e2cc' },
};

/** The SVG text of a boat: the ship at (66, 71) of a 132×96 box. */
export function boatSvg(kind: BigShipKind, row: BoatRow, sea: BoatSea): string {
  const t = SEA_TONE[sea];
  const id = `${kind}-${row}-${sea}`;
  // the far row sails the other way (bow to the right): the drawing is mirrored, the light stays top left
  const far = row === 'far';
  const flip = (svg: string) => (far ? `<g transform="translate(${BOAT_VB.w} 0) scale(-1 1)">${svg}</g>` : svg);
  const ship = flip(shipArt(kind));
  // the wake trails behind the stern (right), the bow (left) cuts a fan of foam
  const wake =
    `<path d="M104 71.6 C112 72.4 120 73.6 131 74.8" stroke="${t.foam}" stroke-width=".9" fill="none" opacity=".55" stroke-linecap="round"/>` +
    `<path d="M100 73 C110 74.6 118 76.2 128 78.4" stroke="${t.foam}" stroke-width=".6" fill="none" opacity=".35" stroke-linecap="round"/>` +
    `<path d="M14 71.2 C10 72 7 72.8 3 74.4 M16 72.6 C12 74 9 75.4 6 77.6" stroke="${t.foam}" stroke-width=".8" fill="none" opacity=".7" stroke-linecap="round"/>` +
    `<path d="M9 70.4 Q12.4 68.6 16.6 70.2 Q13 70.8 9 70.4 Z" fill="${t.foam}" opacity=".85"/>`;
  // ripples that break the reflection: thin dark and light dashes along the water
  let ripples = '';
  for (let k = 0; k < 9; k++) {
    const y = 73.4 + k * 2.3;
    const x0 = 18 + ((k * 37) % 23);
    ripples += `<path d="M${x0} ${y} h${22 + (k % 3) * 8} M${x0 + 40 + (k % 4) * 6} ${y + 0.6} h${16 + (k % 2) * 10}" stroke="${t.ripple}" stroke-width=".7" opacity="${(0.55 - k * 0.03).toFixed(2)}"/>`;
    ripples += `<path d="M${x0 + 10} ${y + 1.1} h${8 + (k % 3) * 4}" stroke="#fff" stroke-width=".45" opacity="${(0.32 - k * 0.025).toFixed(2)}"/>`;
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${BOAT_VB.w} ${BOAT_VB.h}" width="${BOAT_VB.w * 4}" height="${BOAT_VB.h * 4}">` +
    `<defs>` +
    `<g id="s-${id}">${ship}</g>` +
    `<filter id="w-${id}" x="0" y="0" width="1" height="1"><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0"/></filter>` +
    `<mask id="m-${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${BOAT_VB.w}" height="${BOAT_VB.h}"><use href="#s-${id}" filter="url(#w-${id})"/></mask>` +
    `<linearGradient id="l-${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6dc" stop-opacity=".26"/><stop offset=".38" stop-color="#fff6dc" stop-opacity="0"/><stop offset=".7" stop-color="#000" stop-opacity=".08"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>` +
    `<linearGradient id="r-${id}" x1="0" y1="71" x2="0" y2="94" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".55" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<mask id="rm-${id}" maskUnits="userSpaceOnUse" x="0" y="71" width="${BOAT_VB.w}" height="25"><rect x="0" y="71" width="${BOAT_VB.w}" height="25" fill="url(#r-${id})"/></mask>` +
    `<radialGradient id="sh-${id}" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#03141a" stop-opacity=".5"/><stop offset="1" stop-color="#03141a" stop-opacity="0"/></radialGradient>` +
    `</defs>` +
    // the shadow of the hull on the water: the light is top left, so it falls to the bottom right
    `<ellipse cx="72" cy="74.6" rx="54" ry="4.6" fill="url(#sh-${id})"/>` +
    // the reflection: the ship mirrored at the waterline, fading with the depth, toned by the water
    `<g mask="url(#rm-${id})" opacity="${far ? '.6' : '.78'}"><use href="#s-${id}" transform="translate(0 ${2 * BOAT_VB.water}) scale(1 -1)"/></g>` +
    `<rect x="0" y="71" width="${BOAT_VB.w}" height="25" fill="${t.haze}" opacity=".18" mask="url(#rm-${id})"/>` +
    ripples +
    flip(wake) +
    `<use href="#s-${id}"/>` +
    // one light over the whole ship: the sails and the hull lit from the top left, shaded to the bottom right
    `<rect x="0" y="0" width="${BOAT_VB.w}" height="${BOAT_VB.h}" fill="url(#l-${id})" mask="url(#m-${id})"/>` +
    // the far row: the haze of the distance (lighter and softer), drawn into the picture — no CSS filter
    (far ? `<rect x="0" y="0" width="${BOAT_VB.w}" height="${BOAT_VB.h}" fill="${t.haze}" opacity=".16" mask="url(#m-${id})"/>` : '') +
    `</svg>`
  );
}

const URLS = new Map<string, string>();

/** A blob URL of the boat picture (made once). */
export function boatUrl(code: string, row: BoatRow, sea: BoatSea): string | null {
  const kind = BOAT_KIND[code];
  if (!kind) return null;
  const key = `${kind}|${row}|${sea}`;
  let url = URLS.get(key);
  if (!url) {
    const svg = boatSvg(kind, row, sea);
    url = typeof Blob !== 'undefined' && typeof URL !== 'undefined' && URL.createObjectURL ? URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })) : `data:image/svg+xml,${encodeURIComponent(svg)}`;
    URLS.set(key, url);
  }
  return url;
}

/** The wreck of a sunk ship: broken spars, a barrel, a scrap of sail and rings on the water (own SVG). */
export function wreckSvg(sea: BoatSea): string {
  const t = SEA_TONE[sea];
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 132 96" width="528" height="384">` +
    `<defs><radialGradient id="wr" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#03141a" stop-opacity=".35"/><stop offset="1" stop-color="#03141a" stop-opacity="0"/></radialGradient></defs>` +
    `<ellipse cx="68" cy="74" rx="46" ry="7" fill="url(#wr)"/>` +
    `<g fill="none" stroke="${t.foam}" stroke-linecap="round"><ellipse cx="62" cy="73" rx="30" ry="4.2" stroke-width=".7" opacity=".5"/><ellipse cx="62" cy="73" rx="44" ry="6.4" stroke-width=".5" opacity=".3"/></g>` +
    // a broken mast with a yard and a torn sail
    `<path d="M40 74 L74 58" stroke="#2a1d12" stroke-width="2.6" stroke-linecap="round"/><path d="M40 74 L74 58" stroke="#6b4a2c" stroke-width="1.1" stroke-linecap="round"/>` +
    `<path d="M62 52 L70 70" stroke="#2a1d12" stroke-width="1.6" stroke-linecap="round"/>` +
    `<path d="M63 55 Q72 57 80 54 L76 66 Q70 68 66 66 Z" fill="#d9ccb0" stroke="#3a2a1a" stroke-width=".5"/><path d="M66 60 Q71 61 76 59" stroke="#a8977a" stroke-width=".4" fill="none"/>` +
    // planks and a barrel
    `<path d="M84 72 l16 -2.4 l.6 2.2 l-16 2.4 Z" fill="#5a3c22" stroke="#24170c" stroke-width=".5"/><path d="M24 70 l13 1.4 l-.4 2 l-13 -1.4 Z" fill="#6b4a2c" stroke="#24170c" stroke-width=".5"/>` +
    `<g transform="translate(94 66) rotate(-12)"><rect x="-4" y="-5" width="8" height="10" rx="2.4" fill="#7a5230" stroke="#24170c" stroke-width=".5"/><path d="M-4 -2 h8 M-4 2 h8" stroke="#2c2a28" stroke-width="1"/></g>` +
    `<path d="M30 75.4 h18 M76 76.4 h22 M50 78 h14" stroke="${t.ripple}" stroke-width=".7" opacity=".5"/>` +
    `</svg>`
  );
}

let WRECK: Partial<Record<BoatSea, string>> = {};
export function wreckUrl(sea: BoatSea): string {
  let url = WRECK[sea];
  if (!url) {
    const svg = wreckSvg(sea);
    url = typeof Blob !== 'undefined' && URL.createObjectURL ? URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })) : `data:image/svg+xml,${encodeURIComponent(svg)}`;
    WRECK = { ...WRECK, [sea]: url };
  }
  return url;
}
