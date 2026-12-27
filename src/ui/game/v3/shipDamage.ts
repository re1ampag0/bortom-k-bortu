// ЗАПАС of «Вид: стол»: in the new look the big engraved ship of the ship window shows its damage on the drawing —
// holes in the planks for lost Hull, torn sails for lost Sails, scorched gun ports for lost Guns, engraved smoke when the
// hull is badly hit, fire on deck while the ship burns. Our own SVG over the ship drawing of the scene (viewBox 120×78 of
// the A5 bigShip art: bow to the left, waterline ≈ 71, masts at x 36/60/84). Pure: the same numbers give the same marks.

export type ShipDamage = {
  hull: number; hullMax: number;
  sails: number; sailsMax: number;
  guns: number; gunsMax: number;
  burning: boolean;
};

const F = (n: number) => (Math.round(n * 100) / 100).toString();
/** A fixed scatter (not the game's RNG: nothing here changes the game, and a mark must not jump between renders). */
const rnd = (i: number, k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };

/** A shot through the planks: a ragged black hole, the planks split along their length (pale ends), a scorch round it. */
function hullHole(x: number, y: number, s: number, i: number): string {
  const pts: string[] = []; const n = 9;
  for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; const r = s * (0.7 + rnd(i, k) * 0.45); pts.push(`${F(x + Math.cos(a) * r * 1.35)},${F(y + Math.sin(a) * r * 0.85)}`); }
  const sp = (dir: number, dy: number, len: number) => { const x0 = x + dir * s * 1.05, y0 = y + dy; return `M${F(x0)} ${F(y0 - 0.32)} L${F(x0 + dir * len)} ${F(y0 + 0.05)} L${F(x0)} ${F(y0 + 0.36)}Z`; };
  const splinters = [sp(-1, -0.5, 1.6 + rnd(i, 11)), sp(-1, 0.6, 1.0 + rnd(i, 12)), sp(1, -0.4, 1.3 + rnd(i, 13)), sp(1, 0.7, 1.9 + rnd(i, 14))].join(' ');
  return '<g>' +
    `<ellipse cx="${F(x + 0.3)}" cy="${F(y + 0.2)}" rx="${F(s * 2.6)}" ry="${F(s * 1.5)}" fill="url(#swDmgChar)"/>` +
    `<path d="${splinters}" fill="#cdb07a" stroke="#3a2612" stroke-width=".12"/>` +
    `<polygon points="${pts.join(' ')}" fill="#060302" stroke="#1a0f06" stroke-width=".2" stroke-linejoin="round"/>` +
    // the far inner edge catches the light from the top left
    `<path d="M${F(x + s * 0.2)} ${F(y + s * 0.62)} Q${F(x + s * 1.1)} ${F(y + s * 0.45)} ${F(x + s * 1.15)} ${F(y - s * 0.1)}" stroke="#a7834c" stroke-width=".28" fill="none" stroke-linecap="round" opacity=".85"/>` +
    '</g>';
}

/** A tear in a sail: a hole with a frayed edge and a flap hanging from its lower lip. */
function sailTear(x: number, y: number, s: number, i: number): string {
  const pts: string[] = []; const n = 11;
  for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; const r = s * (k % 2 ? 0.55 + rnd(i, k) * 0.2 : 0.9 + rnd(i, k) * 0.3); pts.push(`${F(x + Math.cos(a) * r)},${F(y + Math.sin(a) * r * 1.25)}`); }
  const fray: string[] = [];
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + rnd(i, k + 20); const r = s * 0.95; fray.push(`M${F(x + Math.cos(a) * r)} ${F(y + Math.sin(a) * r * 1.25)} l${F(Math.cos(a) * 0.7)} ${F(Math.sin(a) * 0.9 + 0.3)}`); }
  const fx = x + s * 0.1, fy = y + s * 1.05;
  return '<g>' +
    `<polygon points="${pts.join(' ')}" fill="#070604" opacity=".92"/>` +
    `<path d="${fray.join(' ')}" stroke="#8f877a" stroke-width=".22" stroke-linecap="round" opacity=".9"/>` +
    `<path d="M${F(fx - s * 0.7)} ${F(fy - 0.2)} L${F(fx + s * 0.5)} ${F(fy - 0.1)} L${F(fx + s * 0.15)} ${F(fy + s * 1.6)} Z" fill="#3b3631" stroke="#0b0908" stroke-width=".22" stroke-linejoin="round"/>` +
    `<path d="M${F(fx - s * 0.4)} ${F(fy + 0.1)} L${F(fx + s * 0.05)} ${F(fy + s * 1.2)}" stroke="#6c655c" stroke-width=".18"/>` +
    '</g>';
}

/** One billow of engraved smoke: a scalloped outline (not a ball), shaded by hatching on the side away from the light. */
function billow(cx: number, cy: number, r: number, i: number): string {
  const n = 7; const pts: [number, number][] = [];
  for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + rnd(i, k + 40) * 0.4; const rr = r * (0.82 + rnd(i, k + 50) * 0.22); pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.86]); }
  let d = `M${F(pts[0][0])} ${F(pts[0][1])}`;
  for (let k = 0; k < n; k++) {
    const [x0, y0] = pts[k], [x1, y1] = pts[(k + 1) % n];
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, ox = mx - cx, oy = my - cy, l = Math.hypot(ox, oy) || 1, bump = r * 0.42;
    d += ` Q${F(mx + (ox / l) * bump)} ${F(my + (oy / l) * bump)} ${F(x1)} ${F(y1)}`;
  }
  d += 'Z';
  // two inner curls, as an engraver draws the folds of a cloud
  const curl = (a: number, rr: number) => { const x = cx + Math.cos(a) * r * rr, y = cy + Math.sin(a) * r * rr * 0.86; return `M${F(x - r * 0.32)} ${F(y + r * 0.05)} q${F(r * 0.16)} ${F(-r * 0.3)} ${F(r * 0.42)} ${F(-r * 0.12)}`; };
  return `<path d="${d}" fill="url(#swDmgSmoke)"/>` +
    `<path d="${d}" fill="url(#swDmgHatch)" mask="url(#swDmgShade)"/>` +
    `<path d="${d}" fill="none" stroke="#2a2520" stroke-width=".24" stroke-linejoin="round" opacity=".75"/>` +
    `<path d="${curl(0.6 + rnd(i, 60), 0.35)} ${curl(2.6 + rnd(i, 61), 0.4)}" fill="none" stroke="#3a342d" stroke-width=".2" stroke-linecap="round" opacity=".7"/>`;
}

/** A column of smoke drifting to the left (the bow) with the wind; the billows grow as they rise. */
function smoke(x: number, y: number, i: number, big: boolean): string {
  const n = big ? 5 : 4; let out = '';
  for (let k = n - 1; k >= 0; k--) {
    const t = k / (n - 1);
    out += billow(x - t * (big ? 16 : 11) - rnd(i, k) * 2, y - t * (big ? 26 : 19), 2.2 + t * (big ? 4.6 : 3.4) + rnd(i, k + 5), i * 10 + k);
  }
  return `<g opacity="${big ? 0.85 : 0.72}">${out}</g>`;
}

const DEFS = '<defs>' +
  '<radialGradient id="swDmgChar"><stop offset="0" stop-color="#120804" stop-opacity=".8"/><stop offset=".6" stop-color="#24140a" stop-opacity=".35"/><stop offset="1" stop-color="#24140a" stop-opacity="0"/></radialGradient>' +
  '<radialGradient id="swDmgSmoke" cx=".32" cy=".28" r=".8"><stop offset="0" stop-color="#ddd6c8" stop-opacity=".95"/><stop offset=".6" stop-color="#a39b8e" stop-opacity=".85"/><stop offset="1" stop-color="#6a6359" stop-opacity=".7"/></radialGradient>' +
  '<pattern id="swDmgHatch" width="1" height="1" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M0 .5 H1" stroke="#221e1a" stroke-width=".2"/></pattern>' +
  '<linearGradient id="swDmgShadeG" x1="0" y1="0" x2="1" y2="1"><stop offset=".35" stop-color="#000"/><stop offset=".8" stop-color="#fff"/></linearGradient>' +
  '<mask id="swDmgShade" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#swDmgShadeG)"/></mask>' +
  '<linearGradient id="swDmgFire" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ffe09a"/><stop offset=".45" stop-color="#ff8a2a"/><stop offset="1" stop-color="#b8320a" stop-opacity=".3"/></linearGradient>' +
  '</defs>';

/** The marks as one SVG string in the drawing's own coordinates; '' when the ship is whole and not burning. */
export function shipDamageSvg(d: ShipDamage): string {
  const out: string[] = [];
  const lostHull = Math.max(0, d.hullMax - d.hull);
  const lostSails = Math.max(0, d.sailsMax - d.sails);
  const lostGuns = Math.max(0, d.gunsMax - d.guns);
  const nSmoke = d.burning ? 2 : lostHull >= Math.ceil((d.hullMax * 2) / 3) ? 2 : lostHull >= Math.ceil(d.hullMax / 3) ? 1 : 0;
  const masts = [36, 60, 84];
  for (let i = 0; i < Math.min(3, Math.round((lostSails / Math.max(1, d.sailsMax)) * 3)); i++) {
    const mx = masts[i];
    out.push(sailTear(mx - 4.8, 43.5 + rnd(i, 4) * 2.5, 1.7, 20 + i), sailTear(mx + 4.4, 30 + rnd(i, 5) * 3, 1.15, 30 + i));
  }
  for (let i = 0; i < Math.min(7, lostHull); i++) {
    const x = 28 + ((i * 41) % 66) + rnd(i, 1) * 3, y = 60.8 + (i % 2) * 3.2 + rnd(i, 2) * 0.9;
    out.push(hullHole(x, y, 1.05 + rnd(i, 3) * 0.4, i));
  }
  for (let i = 0; i < Math.min(4, lostGuns); i++) {
    const x = 42 + i * 15 + rnd(i, 6) * 3;
    out.push(`<ellipse cx="${F(x)}" cy="58" rx="3.6" ry="1.4" fill="url(#swDmgChar)"/><path d="M${F(x - 1.6)} 58.1 h3.2" stroke="#050302" stroke-width="1" stroke-linecap="round"/><path d="M${F(x - 1.2)} 57.4 l.5 -.9 M${F(x + 0.9)} 57.4 l.4 -1.1" stroke="#cdb07a" stroke-width=".22" stroke-linecap="round"/>`);
  }
  if (d.burning) for (let i = 0; i < 3; i++) { const x = 46 + i * 14; out.push(`<path d="M${x - 2.6} 57.2 q.2 -3.4 1.4 -5.2 q.3 1.6 1 2 q.4 -2.6 1.8 -4.4 q1 3 1 7.6 z" fill="url(#swDmgFire)" stroke="#7a2a08" stroke-width=".22"/>`); }
  // smoke last: it rises in front of the sails
  for (let i = 0; i < nSmoke; i++) out.push(smoke(56 + i * 18 + rnd(i, 7) * 3, 52, i, i === 0 && (d.burning || nSmoke === 2)));
  if (!out.length) return '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 78" width="100%" height="100%" style="position:absolute;inset:0;overflow:visible;pointer-events:none" aria-hidden="true">${DEFS}${out.join('')}</svg>`;
}

/** Where the big ship stands in the 914×210 scene at rest (the live layer bobs around it). */
export const SHIP_AT: Record<string, { left: number; top: number }> = { Ж: { left: 410, top: 9 }, И: { left: 410, top: 9 }, М: { left: 400, top: 9 }, Г: { left: 380, top: 8 } };

/** The live scene's layer of the ship drawing (270×175): the marks go inside it, so they bob with the ship. */
export const findShipLayer = (root: ParentNode): HTMLElement | null =>
  [...root.querySelectorAll<HTMLElement>('[data-sw-layer]')].find((l) => l.style.width === '270px' && l.style.height === '175px' && l.querySelector(':scope > img')) ?? null;
