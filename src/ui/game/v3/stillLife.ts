// Still lifes for the empty fields of the oak sheets of the new table (?look=v3): the art director (round 3) asked to fill
// the empty discard and the Volley sheet without Charges with things of the world, lit from the top left like the rest of
// the table. Own SVG, engraved: hairline hatching, a soft shadow to the bottom right. ids are prefixed (sl-*) so two
// copies on a page share one set of gradients harmlessly.

const DEFS = `<defs>
  <radialGradient id="sl-ball" cx="0.34" cy="0.3" r="0.75"><stop offset="0" stop-color="#9aa0a6"/><stop offset="0.28" stop-color="#565b61"/><stop offset="0.7" stop-color="#25282c"/><stop offset="1" stop-color="#0c0d0f"/></radialGradient>
  <linearGradient id="sl-keg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#c58d4f"/><stop offset="0.35" stop-color="#9a6332"/><stop offset="0.75" stop-color="#6a3f1c"/><stop offset="1" stop-color="#3e2410"/></linearGradient>
  <linearGradient id="sl-hoop" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8b8f93"/><stop offset="0.4" stop-color="#4b4f53"/><stop offset="1" stop-color="#1c1e20"/></linearGradient>
  <linearGradient id="sl-back" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7a2a22"/><stop offset="0.6" stop-color="#561a15"/><stop offset="1" stop-color="#34100c"/></linearGradient>
  <radialGradient id="sl-shadow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#000" stop-opacity="0.55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
</defs>`;

const ball = (x: number, y: number, r: number) =>
  `<ellipse cx="${x + r * 0.35}" cy="${y + r * 0.85}" rx="${r * 1.15}" ry="${r * 0.38}" fill="url(#sl-shadow)"/>` +
  `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#sl-ball)" stroke="#0a0b0c" stroke-width="0.6"/>` +
  `<path d="M${x - r * 0.55} ${y - r * 0.2} a${r * 0.62} ${r * 0.62} 0 0 1 ${r * 0.5} ${-r * 0.42}" fill="none" stroke="#d9dde0" stroke-width="0.7" stroke-linecap="round" opacity="0.8"/>` +
  `<path d="M${x + r * 0.15} ${y + r * 0.75} a${r * 0.8} ${r * 0.8} 0 0 0 ${r * 0.6} ${-r * 0.5}" fill="none" stroke="#000" stroke-width="0.5" opacity="0.6"/>`;

/** A small powder keg standing, the lid up: staves, two iron hoops, the light on its left. */
const keg = (x: number, y: number) => `<g transform="translate(${x} ${y})">
  <ellipse cx="24" cy="58" rx="30" ry="6" fill="url(#sl-shadow)"/>
  <path d="M4 8 C0 22 0 40 4 54 C14 58 32 58 42 54 C46 40 46 22 42 8 C32 4 14 4 4 8 Z" fill="url(#sl-keg)" stroke="#2a170a" stroke-width="0.9"/>
  <path d="M11 6.4 C8 22 8 40 11 56.6 M18 5.6 C16.5 22 16.5 40 18 57.2 M25 5.4 C25 22 25 40 25 57.4 M32 5.6 C33.5 22 33.5 40 32 57.2 M38.6 6.6 C41 22 41 40 38.6 56" fill="none" stroke="#3b220e" stroke-width="0.55" opacity="0.75"/>
  <path d="M6 14 C6 20 6 26 6.4 30" stroke="#f0c690" stroke-width="0.8" fill="none" opacity="0.7"/>
  <path d="M2.4 17 C14 20.6 32 20.6 43.6 17 L43.9 21.4 C32 25 14 25 2.1 21.4 Z" fill="url(#sl-hoop)" stroke="#111" stroke-width="0.5"/>
  <path d="M2.1 40.6 C14 44.2 32 44.2 43.9 40.6 L43.6 45 C32 48.6 14 48.6 2.4 45 Z" fill="url(#sl-hoop)" stroke="#111" stroke-width="0.5"/>
  <path d="M3.4 18.2 C9 19.6 12 20 15 20.2 M3.2 41.8 C9 43.2 12 43.6 15 43.8" stroke="#c8ccd0" stroke-width="0.6" fill="none" opacity="0.8"/>
  <ellipse cx="23" cy="7" rx="19" ry="3.6" fill="#7a4a22" stroke="#2a170a" stroke-width="0.8"/>
  <ellipse cx="23" cy="7" rx="14" ry="2.4" fill="none" stroke="#3b220e" stroke-width="0.5"/>
  <path d="M10 6.2 L36 6.2 M12 7.8 L34 7.8" stroke="#4a2c12" stroke-width="0.4" opacity="0.7"/>
  <circle cx="23" cy="31" r="5.4" fill="#e9d9b4" stroke="#3b220e" stroke-width="0.6" opacity="0.92"/>
  <path d="M20.4 33.6 L23 27.6 L25.6 33.6 M21.4 31.6 H24.6" stroke="#5a1d12" stroke-width="0.8" fill="none"/>
</g>`;

/** A face-down card of the game: dark red back, a brass frame and an engraved compass star; turned by `rot` degrees. */
const card = (x: number, y: number, rot: number) => `<g transform="translate(${x} ${y}) rotate(${rot} 22 31)">
  <rect x="1.5" y="2.5" width="44" height="62" rx="3" fill="#000" opacity="0.3"/>
  <rect x="0" y="0" width="44" height="62" rx="3" fill="url(#sl-back)" stroke="#1e0806" stroke-width="0.7"/>
  <rect x="3" y="3" width="38" height="56" rx="2" fill="none" stroke="#c99a44" stroke-width="1"/>
  <rect x="5" y="5" width="34" height="52" rx="1.5" fill="none" stroke="#e2b75c" stroke-width="0.4" opacity="0.7"/>
  <path d="M22 16 L24.4 28.6 L37 31 L24.4 33.4 L22 46 L19.6 33.4 L7 31 L19.6 28.6 Z" fill="#c99a44" stroke="#5a3a10" stroke-width="0.4"/>
  <path d="M22 16 L22 46 M7 31 L37 31" stroke="#5a3a10" stroke-width="0.35"/>
  <path d="M22 16 L24.4 28.6 L22 31 Z M37 31 L24.4 33.4 L22 31 Z" fill="#f3d488" opacity="0.65"/>
  <circle cx="22" cy="31" r="9.5" fill="none" stroke="#c99a44" stroke-width="0.45" stroke-dasharray="1 1.4"/>
  <path d="M3 3 L14 3 M3 3 L3 14" stroke="#f6dca0" stroke-width="0.6" opacity="0.6"/>
</g>`;

const svgOf = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${DEFS}${body}</svg>`;

/** The empty discard: a stack of face-down cards waiting, three cannonballs beside it. */
export const STILL_DISCARD = svgOf(
  150,
  86,
  `<ellipse cx="52" cy="80" rx="44" ry="6" fill="url(#sl-shadow)"/>${card(28, 14, -9)}${card(32, 12, -3)}${card(36, 10, 4)}${ball(104, 74, 8)}${ball(122, 74, 8)}${ball(113, 61, 8)}`,
);

/** The Volley without Charges: the powder keg and a pyramid of cannonballs by the gun. */
export const STILL_POWDER = svgOf(
  130,
  72,
  `${keg(8, 8)}${ball(76, 62, 8)}${ball(94, 62, 8)}${ball(112, 62, 8)}${ball(85, 49, 8)}${ball(103, 49, 8)}${ball(94, 36, 8)}`,
);
