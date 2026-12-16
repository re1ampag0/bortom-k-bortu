// K2 «Схема боя»: the printed battle scheme on the Caribbean chart — 4 ship tokens in brass nests, the course lines
// «напротив» and «по диагонали −1»; the plates of the ships above and below; the battle plays on the tokens.
import { A, CSS, SHIPS, ROW_K, ROW_P, DECK_INFO, HINT, SEA, type Code, btn, bottomBar, card, cells, fan, flag, hold, icon, num, plaque, ship, topBar } from './common';

/** A compact print plate: no portrait (the ship is on the scheme), numbers in one row, the Hull as cells. */
export function plateLite(c: Code, o: { w: number; h: number; active?: boolean }) {
  const s = SHIPS[c], P = s.side === 'П';
  const stats = (['sails', 'guns', 'crew', 'soul'] as const).filter((t) => t !== 'soul' || s.soul).map((t) => num(t, s[t]!, 19)).join('');
  return `<div class="plate lite ${P ? 'p' : 'k'} ${s.soul ? 'd4' : ''} ${o.active ? 'act' : ''}" style="width:${o.w}px;height:${o.h}px">
    <div class="bd-chart" style="background-image:url(${A}/plate-${s.kind}.jpg)"></div>
    <div class="bd-hd">${flag(s.side, 20)}<span class="bd-nm">${s.name}</span>
      <span class="bd-tk">${s.fire ? `<span class="tok fire">${icon('fire', 18, 'red')}</span>` : ''}<span class="tok">${icon('legend', 18)}</span><span class="tok hand">${icon('cards', 18)}<b>${s.hand}</b></span></span></div>
    <div class="lt-stats">${stats}</div>
    <div class="bd-hull">${num('hull', s.hull, 22)}${cells(s.hull[0], s.hull[1], 'hl', 1)}</div>
  </div>`;
}
const nest = (c: Code, o: { hit?: boolean; active?: boolean } = {}) => { const s = SHIPS[c];
  return `<div class="nest ${o.active ? 'act' : ''}"><span class="well"></span>${flag(s.side, 26).replace('class="kflag"', 'class="kflag nf" data-art-overlap-ok')}
    <span class="token"><img src="${ship(s.kind, o.hit ? 'hit' : 'port')}" alt=""><i></i></span><span class="nn" data-art-overlap-ok>${s.name}</span></div>`; };
const tab = (c: Code) => `<span class="tab">${SHIPS[c].name}</span>`;

const SCHEME = `<svg class="lines" viewBox="0 0 284 264" width="284" height="264"><defs>
<marker id="d2" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L8 4L0 8L2 4Z" fill="#2a1c0c"/></marker></defs>
<g fill="none" stroke="#2a1c0c" stroke-linecap="round"><path d="M70 102V162" stroke-width="1.8" marker-start="url(#d2)" marker-end="url(#d2)"/><path d="M214 102V162" stroke-width="1.8" marker-start="url(#d2)" marker-end="url(#d2)"/>
<path d="M120 102L164 164" stroke-width="1.2" stroke-dasharray="4 3" opacity=".5" marker-start="url(#d2)" marker-end="url(#d2)"/><path d="M164 102L120 164" stroke-width="1.2" stroke-dasharray="4 3" opacity=".5" marker-start="url(#d2)" marker-end="url(#d2)"/></g></svg>`;

export function k2(pc: boolean) {
  const W = pc ? 1366 : 430, H = pc ? 768 : 932, pw = 199;
  const body = `
  <div class="chart"></div>
  ${topBar()}
  ${plaque(`<span>${HINT}</span>`, 'hint flat')}
  <div class="row rk">${ROW_K.map((c) => plateLite(c, { w: pw, h: 104 })).join('')}</div>
  <div class="scheme">
    <div class="nests nk">${nest('И', { hit: true })}${nest('Г')}</div>
    ${SCHEME}
    <span class="diag"><s>по диагонали −1</s></span>
    <div class="fog"></div><span class="ink">Туман — только напротив</span>
    <div class="nests np">${nest('Ж', { active: true })}${nest('М')}</div>
    <div class="scol">
      ${plaque(hold('К'), 'flat hv')}
      <div class="seaslot"><span class="lbl">Карта моря</span>${card(SEA, 80, 'table', 'sea')}</div>
      ${plaque(hold('П'), 'flat hv')}
    </div>
  </div>
  <div class="row rp">${ROW_P.map((c) => plateLite(c, { w: pw, h: 104, active: c === 'Ж' })).join('')}</div>
  <div class="rail"><div class="rail-s" style="width:${pw}px">${btn('guns', 'Залп', '1', 'hot tight')}</div><div class="rail-s" style="width:${pw}px">${btn('guns', 'Залп', '1', 'tight')}${btn('tritonSword', 'Меч', '1', 'tight')}</div></div>
  <div class="hp"><button class="kb swap">${icon('swap', 24)}<span class="kb-l">Перестроение<small>бесплатно</small></span></button><span class="cap">Рука «Жемчужины»<br>${DECK_INFO}</span></div>
  <div class="hand">${fan(390, 100, 2, 3)}</div>
  ${bottomBar('bar')}`;
  return `<style>${CSS}${STYLE}</style><div class="scr k2 ${pc ? 'pcv' : ''}" style="--W:${W}px;--H:${H}px">${body}</div>`;
}

const STYLE = `
.k2 .chart{position:absolute;inset:0;background:url(${A}/chart-phone.jpg) center/cover}
.k2 .chart::after{content:'';position:absolute;inset:0;background:radial-gradient(ellipse 90% 60% at 25% 20%,rgba(255,250,230,.25),rgba(255,250,230,0) 60%),linear-gradient(180deg,rgba(40,24,8,.0) 0,rgba(40,24,8,0) 70%,rgba(30,18,6,.55) 80%,rgba(24,14,4,.85) 100%);box-shadow:inset 0 0 60px rgba(60,36,10,.55)}

.k2 .row{left:12px;right:12px;display:flex;gap:8px}.k2 .rk{top:100px}.k2 .rp{top:484px}
.plate.lite .lt-stats{position:absolute;left:8px;right:8px;top:40px;height:24px;display:flex;justify-content:space-between;align-items:center;padding:0 6px;border-radius:3px;background:rgba(248,238,212,.86);box-shadow:0 0 0 .5px rgba(139,102,52,.5)}
.plate.lite.d4 .lt-stats{padding:0 3px}.plate.lite.d4 .kn{gap:1px}.plate.lite.d4 .kn .ki{width:17px;height:17px}.plate.lite.d4 .kn b{font-size:16px}.plate.lite.d4 .kn small{font-size:11px}
.plate.lite .bd-hull{height:28px;bottom:7px}
.k2 .scheme{left:12px;top:212px;width:406px;height:264px}
.k2 .scheme>*{position:absolute}
.k2 .nests{left:0;width:284px;display:flex;justify-content:space-between;padding:0 22px}
.k2 .nk{top:0}.k2 .np{top:168px}
.nest{position:relative;width:96px;height:96px;border-radius:6px;
  background:linear-gradient(145deg,#fff0b8 0%,#e2b75c 18%,#a87428 55%,#6e4a17 100%);box-shadow:inset 0 0 0 1px #5a3a10,inset 1px 1px 0 2px rgba(255,240,190,.6),2px 4px 0 rgba(40,22,6,.3),3px 7px 12px rgba(20,10,2,.5)}
.nest .well{position:absolute;inset:7px;border-radius:3px;background:url(${A}/paper.png) 0 0/200px,#f3e7c8;box-shadow:inset 2px 3px 5px rgba(80,50,15,.55),inset 0 0 0 1px #6e4a17}
.nest .nf{position:absolute;left:9px;top:9px;width:16px;height:16px;opacity:.9}
.nest .token{position:absolute;left:16px;top:10px;width:64px;height:64px;border-radius:50%;overflow:hidden;
  box-shadow:0 0 0 2px #c9973f,0 0 0 3px #f4d78a,0 0 0 4.5px #4a300c,3px 5px 6px rgba(20,10,2,.55)}
.nest .token img{position:absolute;left:50%;top:0;width:240%;transform:translate(-50%,-55%)}
.nest .nn{position:absolute;left:8px;right:8px;bottom:8px;text-align:center;font:700 12px/1 'Alegreya SC',serif;letter-spacing:.03em;color:var(--ink)}
.nest .token i{position:absolute;inset:0;border-radius:50%;background:radial-gradient(ellipse 60% 40% at 32% 16%,rgba(255,255,255,.35),rgba(255,255,255,0) 70%);box-shadow:inset 0 0 8px rgba(0,0,0,.55)}
.nest.act{box-shadow:inset 0 0 0 1px #5a3a10,inset 1px 1px 0 2px rgba(255,240,190,.6),0 0 0 2px #fff0b0,0 0 18px 6px rgba(255,200,90,.6),3px 7px 12px rgba(20,10,2,.5)}
.k2 .lines{left:0;top:0}
.k2 .diag{left:84px;top:116px;width:116px;white-space:nowrap;height:18px;padding-top:2px;text-align:center;font:italic 400 12px/1 'Old Standard TT',serif;color:#2a1c0c;
  background:url(${A}/paper.png) 0 0/200px,#f4e9cc;box-shadow:inset 0 0 0 .5px #8b6634,1px 2px 3px rgba(40,22,6,.35);transform:rotate(-2deg);opacity:.8}
.k2 .fog{left:-12px;width:310px;top:84px;height:100px;pointer-events:none;
  background:radial-gradient(ellipse 40% 45% at 22% 50%,rgba(110,132,140,.42),rgba(110,132,140,0) 70%),radial-gradient(ellipse 40% 40% at 70% 40%,rgba(110,132,140,.38),rgba(110,132,140,0) 70%),radial-gradient(ellipse 60% 30% at 50% 70%,rgba(235,240,240,.6),rgba(235,240,240,0) 70%);filter:blur(2px)}
.k2 .ink{left:78px;top:142px;width:128px;text-align:center;font:italic 700 12px/1 'Old Standard TT',serif;color:#8a1f12;transform:rotate(-3deg);text-shadow:0 0 3px #f4e9cc,0 0 6px #f4e9cc}
.k2 .diag s{text-decoration-color:#8a1f12;text-decoration-thickness:1.5px}
.k2 .tabs{left:0;width:284px;display:flex;justify-content:space-between;padding:0 22px}
.k2 .tk{top:0}.k2 .tp{top:248px}
.k2 .tab{width:96px;height:20px;text-align:center;font:700 13px/20px 'Alegreya SC',serif;letter-spacing:.04em;border-radius:3px;
  background:url(${A}/paper.png) 0 0/200px,#f1e2bb;box-shadow:inset 0 0 0 1px #8b6634,1.5px 2.5px 3px rgba(40,22,6,.4)}
.k2 .scol{left:292px;top:0;width:114px;height:264px;display:flex;flex-direction:column;justify-content:space-between;align-items:stretch}
.k2 .hv .hold{flex-wrap:wrap;height:auto;padding:6px 7px;row-gap:5px;column-gap:4px}.k2 .hv .hold-t{font-size:10.5px;flex:1}.k2 .hv .kegs{margin-left:0;gap:1px}.k2 .hv .kegs i{width:8px;height:12px}
.k2 .hv .hold>.ki{width:16px;height:16px}.k2 .hv b{font-size:14px}
.k2 .seaslot{align-self:center;display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px 6px 8px;border-radius:5px;
  background:linear-gradient(145deg,#fff0b8 0%,#e2b75c 18%,#a87428 55%,#6e4a17 100%);box-shadow:inset 0 0 0 1px #5a3a10,2px 4px 8px rgba(20,10,2,.45)}
.k2 .seaslot .lbl{color:#2a1708;text-shadow:0 1px 0 rgba(255,240,200,.7);font-size:11px}
.k2 .rail{left:12px;right:12px;top:598px;display:flex;gap:8px}
.k2 .rail-s{display:flex;gap:8px;justify-content:center}.k2 .rail-s .kb{flex:1;height:42px}
.k2 .hp{left:12px;right:12px;top:650px;display:flex;gap:12px;align-items:center;justify-content:space-between}
.k2 .swap{height:34px;width:160px;padding:0 8px 0 6px}
.k2 .hp .cap{text-align:right;color:var(--ink);font-size:12.5px;padding:3px 8px;border-radius:3px;background:rgba(244,233,204,.85);box-shadow:1px 2px 3px rgba(40,22,6,.3)}
.k2 .hand{left:20px;top:694px;width:390px;height:170px}
.k2 .bar{left:12px;right:12px;bottom:10px;height:56px}
`;
