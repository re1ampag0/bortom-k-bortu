// d2: what stays on the water of a nest after the sinking — broken planks, a stump of the mast with a torn sail, a keg,
// rings of foam; drawn as the chart is drawn (ink lines, a wash of colour), lit from the upper left.
const plank = (x: number, y: number, w: number, r: number) =>
  `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="${-w / 2}" y="-2.2" width="${w}" height="4.4" rx="1" fill="url(#d2wk-wood)" stroke="#1f2f45" stroke-width=".6"/>` +
  `<path d="M${-w / 2 + 2} -.6 H${w / 2 - 3}" stroke="#3a2412" stroke-width=".4" opacity=".6"/><circle cx="${w / 2 - 2.5}" cy="0" r=".55" fill="#1f2f45"/></g>`;
export const WRECK_SVG =
  `<svg viewBox="0 0 120 60" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><defs>` +
  `<linearGradient id="d2wk-wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b88a52"/><stop offset=".45" stop-color="#8a5f32"/><stop offset="1" stop-color="#4a2e14"/></linearGradient>` +
  `<linearGradient id="d2wk-sail" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3ead2"/><stop offset="1" stop-color="#b9ab8a"/></linearGradient></defs>` +
  `<g fill="none" stroke="#f6fbff" stroke-linecap="round" opacity=".85"><ellipse cx="60" cy="46" rx="34" ry="7" stroke-width=".9" stroke-dasharray="6 4"/><ellipse cx="60" cy="46" rx="22" ry="4.4" stroke-width=".7" stroke-dasharray="3 3"/></g>` +
  `<ellipse cx="62" cy="47" rx="30" ry="4" fill="#0f2238" opacity=".35"/>` +
  plank(38, 44, 22, -9) + plank(82, 46, 18, 12) + plank(58, 49, 26, 3) +
  `<g transform="translate(64 44) rotate(-24)"><rect x="-1.8" y="-26" width="3.6" height="27" rx="1" fill="url(#d2wk-wood)" stroke="#1f2f45" stroke-width=".6"/>` +
  `<path d="M1.8 -22 L15 -17 Q11 -11 13 -6 L1.8 -9 Z" fill="url(#d2wk-sail)" stroke="#1f2f45" stroke-width=".55"/><path d="M5 -19 L7 -10 M9 -17 L10 -9" stroke="#6b5d45" stroke-width=".4"/></g>` +
  `<g transform="translate(92 41)"><ellipse cx="0" cy="0" rx="4.6" ry="5.4" fill="url(#d2wk-wood)" stroke="#1f2f45" stroke-width=".6"/><path d="M-4.4 -2 H4.4 M-4.4 2 H4.4" stroke="#1f2f45" stroke-width=".7"/><ellipse cx="-1.4" cy="-2.6" rx="1.2" ry=".8" fill="#e8c890" opacity=".7"/></g>` +
  `<g fill="#f6fbff" opacity=".9"><circle cx="30" cy="47" r=".9"/><circle cx="72" cy="50" r="1.1"/><circle cx="96" cy="48" r=".7"/><circle cx="48" cy="51" r=".8"/></g></svg>`;
