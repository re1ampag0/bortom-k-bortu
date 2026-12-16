// K6 «Штурманские приборы» (own idea): each ship is a brass instrument — the ship in a round porthole (the battle plays
// there), the Hull as the lit ticks of its bezel like a gauge, Sails / Guns / Crew as small sub-dials in the corners.
// Between the lines — the course rule: the holds, the weather of the round in a medallion and the phase of the round.
import { A, CSS, SHIPS, ROW_K, ROW_P, DECK_INFO, HINT, HOLD, type Code, btn, bottomBar, fan, flag, icon, plaque, ship, topBar, TRACK_ICON, TRACK_NAME } from './common';

const B = import.meta.env.BASE_URL;
const sub = (t: keyof typeof TRACK_ICON, v: [number, number], pos: string) =>
  `<span class="sub ${pos}" title="${TRACK_NAME[t]}">${icon(TRACK_ICON[t], 18)}<b>${v[0]}<small>/${v[1]}</small></b><em data-art-overlap-ok>${TRACK_NAME[t]}</em></span>`;
/** The bezel: ticks of the Hull on an arc of 250° (lit up to the value), engraved minor ticks. */
function bezel(v: number, max: number, R = 60) {
  const a0 = 145, a1 = 395, c = 90; let t = '';
  for (let i = 0; i < 60; i++) { const a = (i * 6) * Math.PI / 180; t += `<line x1="${c + Math.cos(a) * (R + 9)}" y1="${c + Math.sin(a) * (R + 9)}" x2="${c + Math.cos(a) * (R + 12)}" y2="${c + Math.sin(a) * (R + 12)}" stroke="#5a3a10" stroke-width=".6"/>`; }
  for (let i = 1; i <= max; i++) { const a = (a0 + (a1 - a0) * (i - .5) / max) * Math.PI / 180, on = i <= v, cur = i === v;
    t += `<path d="M${c + Math.cos(a - .085) * (R + 2)} ${c + Math.sin(a - .085) * (R + 2)} A${R + 2} ${R + 2} 0 0 1 ${c + Math.cos(a + .085) * (R + 2)} ${c + Math.sin(a + .085) * (R + 2)}" stroke="${cur ? '#fff2c0' : on ? '#e2b75c' : '#3a2a18'}" stroke-width="${cur ? 7 : 6}" fill="none" stroke-linecap="butt"/>`; }
  return `<svg class="bez" viewBox="0 0 180 180" width="180" height="180"><defs><radialGradient id="bz" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#fff0b8"/><stop offset=".35" stop-color="#d9a94e"/><stop offset=".75" stop-color="#8a5f22"/><stop offset="1" stop-color="#4a300c"/></radialGradient></defs>
    <circle cx="90" cy="90" r="${R + 14}" fill="url(#bz)" stroke="#3a220e" stroke-width="1.2"/><circle cx="90" cy="90" r="${R + 5.5}" fill="#2a1c0c" opacity=".55"/>${t}
    <circle cx="90" cy="90" r="${R - 1}" fill="none" stroke="#fff2c0" stroke-width="1" opacity=".6"/><path d="M${90 - (R + 12) * .7} ${90 - (R + 12) * .7}A${R + 12} ${R + 12} 0 0 1 ${90 + (R + 12) * .2} ${90 - (R + 12) * .98}" stroke="#fffbe8" stroke-width="1.4" fill="none" opacity=".7"/></svg>`;
}
function instrument(c: Code, o: { hit?: boolean; active?: boolean }) {
  const s = SHIPS[c];
  return `<div class="ins ${o.active ? 'act' : ''}">
    <div class="ins-name">${flag(s.side, 16)}<span>${s.name}</span></div>
    ${bezel(s.hull[0], s.hull[1])}
    <div class="port"><img src="${ship(s.kind, o.hit ? 'hit' : 'port')}" alt=""><i></i></div>
    <span class="hullv">${icon('hull', 16)}<b>${s.hull[0]}</b><small>/${s.hull[1]}</small></span>
    ${sub('sails', s.sails, 'tl')}${sub('guns', s.guns, 'tr')}${sub('crew', s.crew, 'br')}
    ${s.soul ? sub('soul', s.soul, 'bl') : `<span class="sub bl tk">${icon('cards', 18)}<b>${s.hand}</b><em data-art-overlap-ok>в руке</em></span>`}
    ${s.fire ? `<span class="firetk">${icon('fire', 18, 'red')}</span>` : ''}
  </div>`;
}
const mini = (side: 'П' | 'К') => { let k = ''; for (let i = 0; i < HOLD.max; i++) k += `<i class="${i < HOLD[side] ? 'on' : ''}"></i>`;
  return `<div class="mh">${icon('powder', 15)}<span>${side === 'К' ? 'Компания' : 'Пираты'}</span><span class="kegs">${k}</span><b>${HOLD[side]}</b></div>`; };

export function k6(pc: boolean) {
  const W = pc ? 1366 : 430, H = pc ? 768 : 932;
  const body = `
  <div class="night"></div>
  ${topBar()}
  ${plaque(`<span>${HINT}</span>`, 'hint flat')}
  <div class="row rk">${ROW_K.map((c) => instrument(c, { hit: c === 'И' })).join('')}</div>
  <div class="rule kp">
    <div class="holds">${mini('К')}${mini('П')}</div>
    <div class="wx"><img src="${B}src/ui/art/cards-portrait/sea-fog.webp" alt=""><i></i></div><div class="wx-t"><span class="lbl">Море</span><b>«Туман»</b><em>только напротив</em></div>
    <div class="phase"><span class="ph-i">${icon('phaseSea', 18)}${icon('phasePirates', 26, 'sepia', 'on')}${icon('phaseCompany', 18)}</span><em>ходят Пираты</em></div>
  </div>
  <div class="row rp">${ROW_P.map((c) => instrument(c, { active: c === 'Ж' })).join('')}</div>
  <div class="rail"><div class="rs">${btn('guns', 'Залп', '1', 'hot tight')}</div><div class="rs">${btn('guns', 'Залп', '1', 'tight')}${btn('tritonSword', 'Меч', '1', 'tight')}</div></div>
  <div class="hp"><button class="kb swap">${icon('swap', 22)}<span class="kb-l">Перестроение<small>бесплатно</small></span></button><span class="cap">Рука «Жемчужины»<br>${DECK_INFO}</span></div>
  <div class="hand">${fan(390, 100, 2, 3)}</div>
  ${bottomBar('bar')}`;
  return `<style>${CSS}${STYLE}</style><div class="scr k6 ${pc ? 'pcv' : ''}" style="--W:${W}px;--H:${H}px">${body}</div>`;
}

const STYLE = `
.k6 .night{position:absolute;inset:0;background:url(${A}/chart-phone.jpg) center/cover;filter:invert(.92) sepia(.5) hue-rotate(170deg) brightness(.55) saturate(.9)}
.k6 .night::after{content:'';position:absolute;inset:0;background:radial-gradient(ellipse 80% 50% at 25% 10%,rgba(255,230,170,.18),rgba(0,0,0,0) 60%),radial-gradient(ellipse 100% 80% at 50% 50%,rgba(0,0,0,0),rgba(0,0,0,.5))}
.k6 .row{left:12px;right:12px;display:flex;gap:8px}.k6 .rk{top:100px}.k6 .rp{top:384px}
.ins{position:relative;width:199px;height:206px}
.ins .bez{position:absolute;left:10px;top:20px;filter:drop-shadow(3px 5px 5px rgba(0,0,0,.6))}
.ins .port{position:absolute;left:42px;top:52px;width:116px;height:116px;border-radius:50%;overflow:hidden;box-shadow:inset 0 0 0 1px #2a1c0c}
.ins .port img{position:absolute;left:50%;top:0;width:150%;transform:translate(-50%,-38%)}
.ins .port i{position:absolute;inset:0;border-radius:50%;background:radial-gradient(ellipse 60% 40% at 30% 18%,rgba(255,255,255,.3),rgba(255,255,255,0) 70%);box-shadow:inset 0 0 18px rgba(0,0,0,.65),inset 0 0 0 3px rgba(0,0,0,.35)}
.ins.act .bez{filter:drop-shadow(0 0 10px rgba(255,200,90,.85)) drop-shadow(3px 5px 5px rgba(0,0,0,.6))}
.ins-name{position:absolute;left:30px;right:30px;top:0;height:22px;display:flex;align-items:center;justify-content:center;gap:5px;border-radius:3px;z-index:2;
  background:url(${A}/paper.png) 0 0/200px,#f1e2bb;box-shadow:inset 0 0 0 1px #8b6634,1px 2px 3px rgba(0,0,0,.45)}
.ins-name span{font:700 14px/1 'Alegreya SC',serif;letter-spacing:.04em}
.hullv{position:absolute;left:66px;top:172px;width:68px;height:22px;display:flex;align-items:center;justify-content:center;gap:2px;border-radius:11px;
  background:radial-gradient(circle at 35% 25%,#fff2c0,#e2b75c 40%,#a87428 80%);box-shadow:inset 0 0 0 1px #4a300c,1px 2px 3px rgba(0,0,0,.5)}
.hullv b{font:800 16px/1 'Alegreya Sans',serif;color:#2a1708}.hullv small{font:700 11px/1 'Alegreya Sans',serif;color:#3a220e}
.sub{position:absolute;width:42px;height:42px;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;
  background:url(${A}/paper.png) 0 0/120px,radial-gradient(circle at 40% 30%,#fffbe8,#efe0bb 60%,#cdb383);box-shadow:0 0 0 2px #c9973f,0 0 0 3px #f4d78a,0 0 0 4px #3a220e,2px 4px 5px rgba(0,0,0,.55)}
.sub .ki{width:16px;height:16px;margin-top:2px}.sub b{font:800 15px/1 'Alegreya Sans',serif}.sub b small{font-size:10px;color:var(--ink2)}
.sub em{position:absolute;z-index:1;bottom:-14px;font:italic 400 10px/1 Alegreya,serif;color:#e8d8b0;white-space:nowrap;text-shadow:0 1px 2px #000}
.sub.tl{left:3px;top:22px}.sub.tr{right:3px;top:22px}.sub.br{right:3px;top:160px}.sub.bl{left:3px;top:160px}.sub.br em,.sub.bl em{bottom:auto;top:-14px}.sub.tr em,.sub.br em{right:-2px}.sub.tl em,.sub.bl em{left:-2px}
.firetk{position:absolute;right:50px;top:24px;width:24px;height:24px;border-radius:50%;display:none}
.k6 .rule{left:12px;right:12px;top:314px;height:62px;display:flex;align-items:center;gap:8px;padding:0 10px}
.k6 .holds{display:flex;flex-direction:column;gap:3px;width:150px}.k6 .holds::before{content:'Трюмы Пороха';font:700 9.5px/1 'Alegreya SC',serif;letter-spacing:.08em;color:var(--ink2)}
.k6 .mh{display:flex;align-items:center;gap:3px;font:700 10px/1 'Alegreya SC',serif;white-space:nowrap}.k6 .mh .kegs{gap:1px;margin-left:auto}.k6 .mh .kegs i{width:7px;height:10px}.k6 .mh b{font:800 13px/1 'Alegreya Sans',serif;width:24px;text-align:right}.k6 .mh b::after{content:'/8';font-size:10px;font-weight:600;color:var(--ink2)}
.k6 .wx{position:relative;flex:none;width:52px;height:52px;border-radius:50%;overflow:hidden;box-shadow:0 0 0 2px #c9973f,0 0 0 3px #f4d78a,0 0 0 4px #3a220e,2px 3px 4px rgba(0,0,0,.45)}
.k6 .wx img{position:absolute;left:50%;top:50%;width:150%;transform:translate(-50%,-52%)}.k6 .wx i{position:absolute;inset:0;border-radius:50%;box-shadow:inset 0 0 8px rgba(0,0,0,.5)}
.k6 .wx-t{display:flex;flex-direction:column;gap:2px;width:84px}.k6 .wx-t .lbl{font-size:10px}.k6 .wx-t b{font:700 15px/1 'Alegreya SC',serif}.k6 .wx-t em{font:italic 400 11px/1 Alegreya,serif;color:var(--ink2)}
.k6 .phase{margin-left:auto;display:flex;flex-direction:column;align-items:center;gap:2px}.k6 .ph-i{display:flex;align-items:center;gap:1px}.k6 .phase em{font:italic 400 10.5px/1 Alegreya,serif;color:var(--ink2);white-space:nowrap}.k6 .phase .ki{opacity:.45}.k6 .phase .ki.on{opacity:1;filter:drop-shadow(0 0 4px rgba(200,140,40,.8))}
.k6 .rail{left:12px;right:12px;top:600px;display:flex;gap:8px}.k6 .rs{width:199px;display:flex;gap:8px}.k6 .rs .kb{flex:1;height:42px}
.k6 .hp{left:12px;right:12px;top:652px;display:flex;align-items:center;justify-content:space-between}
.k6 .swap{height:34px;width:160px;padding:0 8px 0 6px}
.k6 .hp .cap{text-align:right;color:#d9c79e;font-size:12px}
.k6 .hand{left:20px;top:694px;width:390px;height:170px}
.k6 .bar{left:12px;right:12px;bottom:10px;height:56px}
`;
