// «Бортом к борту» — full UI prototype: own vector art (no images, no emoji). Colours come from CSS tokens through
// classes (.a-hull, .a-sail …), so the same drawing serves «Лоция и латунь» (engraving) and «Порох и закат» (silhouette).
(function () {
  const r = (n) => +n.toFixed(1);

  // A three-masted ship, side view, bow to the right, in a 220 × 170 box. kind: pir | com | ghost.
  function ship(kind = 'pir', o = {}) {
    const masts = o.masts || [62, 112, 158];
    const tall = o.tall || [92, 112, 88];
    let sails = '', rig = '', ports = '';
    masts.forEach((x, i) => {
      const top = 118 - tall[i];
      rig += `<path class="a-mast" d="M${x} 118V${top}"/><path class="a-yard" d="M${x - 22} ${top + 14}H${x + 22}M${x - 26} ${top + 46}H${x + 26}M${x - 30} ${top + 78}H${x + 30}"/>`;
      // three square sails per mast, bellied forward (bow right)
      [[top + 14, top + 44, 22, 26], [top + 46, top + 76, 26, 30], [top + 78, 106, 30, 30]].forEach(([y1, y2, w1, w2], k) => {
        if (k === 2 && i === 2 && kind === 'com') return;
        const b = 6 + k * 2;
        sails += `<path class="a-sail${kind === 'pir' && o.torn && k === 1 ? ' a-torn' : ''}" d="M${x - w1} ${y1}H${x + w1}Q${x + w1 + b} ${(y1 + y2) / 2} ${x + w2} ${y2}H${x - w2}Q${x - w2 + b} ${(y1 + y2) / 2} ${x - w1} ${y1}Z"/>`;
      });
      rig += `<path class="a-flag a-flag--${kind}" d="M${x} ${top}V${top - 12}L${x + 16} ${top - 8}L${x + 11} ${top - 5}L${x + 16} ${top - 2}L${x} ${top - 2}Z"/>`;
    });
    for (let i = 0; i < 8; i++) ports += `<rect class="a-port" x="${46 + i * 15}" y="124" width="6" height="5" rx="1"/>`;
    const hull = 'M14 98L22 98L24 112L36 114L188 114L204 100L210 102Q202 128 178 140L52 142Q30 140 20 124Z';
    const castle = 'M14 98L14 84L44 84L48 114L24 112Z';
    const jib = `<path class="a-yard" d="M196 106L222 86"/><path class="a-sail" d="M158 34L219 88L168 104Q172 70 158 34Z"/>`;
    const lines = `<path class="a-line" d="M22 120L190 120M26 132L182 132"/>`;
    const lamp = kind !== 'ghost' ? `<circle class="a-lamp" cx="18" cy="80" r="2.6"/>` : '';
    return `<svg class="a-ship a-ship--${kind} ${o.cls || ''}" viewBox="-4 0 232 160" aria-hidden="true">
      <g class="a-ship-in">${rig}${jib}${sails}<path class="a-hull" d="${hull}"/><path class="a-hull a-castle" d="${castle}"/>${lines}${ports}${lamp}</g>
      <path class="a-wake" d="M10 142Q60 150 110 146T214 140"/></svg>`;
  }

  // Waves as a seamless strip (repeat every 200 px) — moved only with transform (RULES §19).
  function waveStrip(cls, amp = 5, len = 200, y = 12, n = 8) {
    let d = `M0 ${y}`;
    for (let i = 0; i < n; i++) d += `q${len / 4} ${-amp} ${len / 2} 0t${len / 2} 0`;
    return `<svg class="a-waves ${cls}" viewBox="0 0 ${len * n} 24" preserveAspectRatio="none" aria-hidden="true"><path d="${d}V24H0Z"/></svg>`;
  }

  // A compass rose (chart look) — 32 rhumbs, engraved
  function rose(cls = '') {
    let rh = '';
    for (let i = 0; i < 32; i++) { const a = i * Math.PI / 16, L = i % 8 === 0 ? 96 : i % 4 === 0 ? 80 : i % 2 === 0 ? 66 : 56; rh += `M${r(100 + 22 * Math.cos(a))} ${r(100 + 22 * Math.sin(a))}L${r(100 + L * Math.cos(a))} ${r(100 + L * Math.sin(a))}`; }
    let pts = '';
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 - Math.PI / 2, L = i % 2 ? 54 : 92, w = i % 2 ? 7 : 11;
      const tip = [100 + L * Math.cos(a), 100 + L * Math.sin(a)], l = [100 + w * Math.cos(a - Math.PI / 2), 100 + w * Math.sin(a - Math.PI / 2)], rr = [100 + w * Math.cos(a + Math.PI / 2), 100 + w * Math.sin(a + Math.PI / 2)];
      pts += `<path class="a-rose-d" d="M100 100L${r(l[0])} ${r(l[1])}L${r(tip[0])} ${r(tip[1])}Z"/><path class="a-rose-l" d="M100 100L${r(rr[0])} ${r(rr[1])}L${r(tip[0])} ${r(tip[1])}Z"/>`;
    }
    return `<svg class="a-rose ${cls}" viewBox="0 0 200 200" aria-hidden="true"><circle class="a-rose-c" cx="100" cy="100" r="97"/><circle class="a-rose-c" cx="100" cy="100" r="90"/>
      <path class="a-rose-rh" d="${rh}"/>${pts}<circle class="a-rose-hub" cx="100" cy="100" r="5"/><text class="a-rose-n" x="100" y="11" text-anchor="middle">N</text></svg>`;
  }

  // Engraved coastline + rhumb lines for the chart background (one static SVG, never animated)
  function chartLines() {
    let rh = '';
    const C = [[300, 260], [1100, 520]];
    C.forEach(([cx, cy]) => { for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; rh += `M${cx} ${cy}L${r(cx + 1400 * Math.cos(a))} ${r(cy + 1400 * Math.sin(a))}`; } });
    return `<svg class="a-chart" viewBox="0 0 1400 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <path class="a-rhumb" d="${rh}"/>
      <path class="a-coast" d="M0 640C60 620 90 650 150 630C210 610 230 560 300 570C360 580 380 640 450 650C520 660 560 700 600 760C630 810 700 830 760 900H0Z"/>
      <path class="a-coast-h" d="M0 660C60 640 90 670 150 650C210 630 230 580 300 590C360 600 380 660 450 670C520 680 560 720 600 780C630 830 700 850 740 900"/>
      <path class="a-coast" d="M980 0C1000 60 1060 90 1120 80C1180 70 1220 120 1300 110C1340 104 1380 80 1400 90V0Z"/>
      <path class="a-coast-h" d="M980 0C1000 80 1060 110 1120 100C1180 90 1220 140 1300 130C1340 124 1380 100 1400 110"/>
      <path class="a-isle" d="M820 300C850 280 890 290 900 310C912 334 880 350 850 344C820 338 800 318 820 300Z"/>
      <g class="a-sound">${[[200, 380, '12'], [520, 300, '18'], [700, 520, '9'], [1000, 330, '21'], [1200, 700, '14'], [420, 480, '7'], [900, 640, '16']].map(([x, y, t]) => `<text x="${x}" y="${y}">${t}</text>`).join('')}</g>
    </svg>`;
  }

  // Dusk sky: sun, cloud banks, islands (static) — the moving parts are separate layers
  function duskSky() {
    return `<svg class="a-sky" viewBox="0 0 1200 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs>
      <linearGradient id="dkSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f1a2e"/><stop offset=".35" stop-color="#2a3150"/><stop offset=".62" stop-color="#6b4f6a"/><stop offset=".85" stop-color="#c07462"/><stop offset="1" stop-color="#f3a967"/></linearGradient>
      <radialGradient id="dkSun" cx=".68" cy="1" r=".42"><stop offset="0" stop-color="#fff4d6"/><stop offset=".08" stop-color="#ffd690"/><stop offset=".3" stop-color="#ff9a5a" stop-opacity=".55"/><stop offset="1" stop-color="#ff9a5a" stop-opacity="0"/></radialGradient>
      <linearGradient id="dkCl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3554"/><stop offset=".75" stop-color="#94606a"/><stop offset="1" stop-color="#e39a68"/></linearGradient></defs>
      <rect width="1200" height="400" fill="url(#dkSky)"/><rect width="1200" height="400" fill="url(#dkSun)"/>
      <circle cx="816" cy="392" r="26" fill="#fff1cf"/>
      <path d="M0 250C90 226 160 240 230 222C290 206 360 214 420 232C480 216 560 210 640 228C700 216 760 220 820 234C890 218 980 214 1060 232C1120 222 1170 226 1200 218V300H0Z" fill="url(#dkCl)" opacity=".7"/>
      <path d="M0 330C70 312 130 322 200 308C260 296 320 306 370 318C440 302 520 298 580 314C660 300 740 304 800 320C880 308 960 302 1030 316C1100 308 1160 312 1200 302V360H0Z" fill="url(#dkCl)" opacity=".85"/>
      <path d="M100 312C170 302 250 304 310 314M540 306C620 296 710 300 760 310M900 312C960 304 1040 306 1100 312" stroke="#ffc58a" stroke-width="2.4" fill="none" opacity=".6" stroke-linecap="round"/>
      <path d="M0 400V378C40 374 70 362 110 366C150 356 175 366 210 374C240 376 260 382 300 384L320 400Z" fill="#2c2944"/>
      <path d="M930 400C960 392 990 372 1030 368C1050 356 1065 354 1080 362C1110 358 1140 372 1170 380L1200 384V400Z" fill="#29263f"/>
      <path d="M1040 368V346M1040 346C1034 342 1028 343 1024 346M1040 346C1046 342 1053 343 1057 346M1040 346C1038 340 1034 338 1030 339M1040 346C1043 340 1047 338 1051 339" stroke="#29263f" stroke-width="2.4" fill="none"/>
    </svg>`;
  }

  // Small UI pictograms (24 grid, stroke = currentColor). The 14 game icons come from look2/kit/icons.js.
  const P = {
    back: 'M15 5L8 12L15 19',
    close: 'M6 6L18 18M18 6L6 18',
    more: 'M5 12h.01M12 12h.01M19 12h.01',
    play: 'M8 5L19 12L8 19Z',
    bot: 'M6 9h12v9H6zM12 9V5M9 13h.01M15 13h.01M9 16h6M4 12v3M20 12v3',
    user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c1-4 4-6 8-6s7 2 8 6',
    users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.8-3.6 3.3-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.6c2 .7 3.2 2.5 3.6 5.4',
    phone: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2',
    net: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9S14.5 18.4 12 21M12 3C9.5 5.6 8.3 8.6 8.3 12s1.2 6.4 3.7 9',
    book: 'M4 5c3-1.3 5.7-1.3 8 .8 2.3-2.1 5-2.1 8-.8v14c-3-1.3-5.7-1.3-8 .8-2.3-2.1-5-2.1-8-.8zM12 5.8v14',
    cards: 'M8 3h9a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM4 7v12a2 2 0 0 0 2 2h9',
    cap: 'M2 9l10-5 10 5-10 5zM6 11v5c3 2.4 9 2.4 12 0v-5M22 9v6',
    sound: 'M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12',
    eye: 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    flag: 'M5 21V4M5 4h11l-2.5 4L16 12H5',
    copy: 'M9 9h10v11H9zM5 15V4h10',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
    search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20',
    exit: 'M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10',
    grid: 'M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9zM12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9',
    shield: 'M12 3l8 3v6c0 4.5-3.4 7.8-8 9-4.6-1.2-8-4.5-8-9V6z',
    spark: 'M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8',
    star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
    hand: 'M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10.5V4a1.5 1.5 0 0 1 3 0v7M14 10.5V5.5a1.5 1.5 0 0 1 3 0V14c0 4-2.5 7-6.5 7-2.6 0-4.2-1.3-5.6-3.4L3 14.6a1.6 1.6 0 0 1 2.6-1.8L8 15',
    swords: 'M4 4l10 10M4 4h4M4 4v4M20 4L10 14M20 4h-4M20 4v4M7 17l-2 2M17 17l2 2M9 15l-3 3 1 1 3-3M15 15l3 3-1 1-3-3'
  };
  const pic = (name, cls = '') => `<svg class="pic ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[name] || ''}"/></svg>`;

  // «Плакат»: a sunburst over a striped sun, an island with a palm, the sea as rows of scalloped crests (flat inks only)
  function posterSky() {
    let rays = ''; for (let i = 0; i < 18; i++) { const a0 = (i * 20 - 95) * Math.PI / 180, a1 = (i * 20 - 85) * Math.PI / 180; rays += `M0 0L${r(Math.cos(a0) * 1400)} ${r(Math.sin(a0) * 1400)}L${r(Math.cos(a1) * 1400)} ${r(Math.sin(a1) * 1400)}Z`; }
    return `<svg class="a-psky" viewBox="-300 -300 600 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <rect x="-300" y="-300" width="600" height="300" fill="#f3e2b8"/><path d="${rays}" fill="#eec98a"/>
      <clipPath id="psun"><circle cx="40" r="62"/></clipPath><circle cx="40" r="62" fill="#e0603a"/><g fill="#f3e2b8" clip-path="url(#psun)"><rect x="-30" y="-36" width="140" height="6"/><rect x="-30" y="-22" width="140" height="5"/><rect x="-30" y="-10" width="140" height="4"/></g>
      <path d="M-300 0V-24C-250 -30 -226 -50 -190 -52C-168 -66 -146 -64 -132 -46C-108 -42 -96 -20 -70 0Z" fill="#1b2a41"/>
      <path d="M-216 -48V-100M-216 -100C-228 -106 -244 -104 -254 -96M-216 -100C-208 -112 -192 -114 -180 -106M-216 -100C-222 -114 -214 -122 -204 -124M-216 -100C-206 -104 -196 -100 -190 -92" stroke="#1b2a41" stroke-width="5" fill="none" stroke-linecap="round"/>
      <path d="M170 0C184 -16 210 -24 236 -22C256 -32 300 -26 300 -26V0Z" fill="#2f6f73"/></svg>`;
  }
  function posterSea() {
    const rows = [[0, 10, '#3f8a8c', 0, 9], [30, 12, '#2f6f73', 15, 8], [68, 14, '#255a66', 6, 7], [114, 16, '#2a6a70', 20, 6], [170, 18, '#3a8486', 8, 6], [236, 20, '#2f7477', 26, 5], [316, 22, '#225a62', 10, 5]];
    let g = '', c = '';
    for (const [y, h, col, ph, n] of rows) { const w = 400 / n; let d = `M-20 ${y + h}`, k = ''; for (let i = -1; i <= n; i++) { const x = i * w + ph; d += `L${r(x)} ${y + h}Q${r(x + w / 2)} ${r(y - h * .6)} ${r(x + w)} ${y + h}`; k += `M${r(x + w * .3)} ${r(y + h * .1)}Q${r(x + w / 2)} ${r(y - h * .45)} ${r(x + w * .72)} ${r(y + h * .25)}`; } g += `<path d="${d}V1000H-20Z" fill="${col}"/>`; c += k; }
    return `<svg class="a-psea" viewBox="0 0 400 600" preserveAspectRatio="none" aria-hidden="true">${g}<path d="${c}" fill="none" stroke="#f3e2b8" stroke-opacity=".55" stroke-width="2.2" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
  }
  window.ART = { ship, waveStrip, rose, chartLines, duskSky, posterSky, posterSea, pic, P };
})();
