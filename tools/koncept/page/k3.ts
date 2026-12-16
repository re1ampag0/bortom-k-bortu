// K3 «Корабли-карты»: every ship is a big upright card in the print manner — the kit scene in a window, the numbers in
// the frame (like heroes of digital card games), the ship's own actions on the foot of its card; the battle shakes the card.
import { A, CSS, pcSide, PCS, SHIPS, ROW_K, ROW_P, DECK_INFO, HINT, type Code, btn, bottomBar, cells, fan, flag, hold, icon, plaque, ship, topBar, TRACK_ICON, TRACK_NAME } from './common';

const FRAME: Record<string, [string, string]> = { pearl: ['#2c3550', '#141a2c'], revenge: ['#8a2a1c', '#4a120c'], endeavour: ['#23456e', '#102644'], dutch: ['#2f5a4c', '#132a22'] };
const gem = (t: keyof typeof TRACK_ICON, v: [number, number]) => `<span class="gem" title="${TRACK_NAME[t]}">${icon(TRACK_ICON[t], 22)}<b>${v[0]}</b><small>${TRACK_NAME[t]}</small></span>`;

function shipCard(c: Code, o: { hit?: boolean; active?: boolean }) {
  const s = SHIPS[c], P = s.side === 'П', [f1, f2] = FRAME[s.kind];
  const gems = (['sails', 'guns', 'crew', 'soul'] as const).filter((t) => t !== 'soul' || s.soul).map((t) => gem(t, s[t]!)).join('');
  const foot = P
    ? `<div class="foot acts">${s.acts.map((a) => btn(a.icon, a.label, a.price, `tight ${o.active && a.key === 'volley' ? 'hot' : ''}`)).join('')}</div>`
    : `<div class="foot toks"><span class="tk2">${icon('cards', 18)}<b>${s.hand}</b></span><span class="tk2">${icon('legend', 18)}</span>${s.fire ? `<span class="tk2">${icon('fire', 18, 'red')}</span>` : ''}<span class="ftx">в руке · Легенда</span></div>`;
  return `<div class="scard ${o.active ? 'act' : ''} ${o.hit ? 'hit' : ''}" style="--f1:${f1};--f2:${f2}">
    <div class="sc-band">${flag(s.side, 20)}<span class="sc-nm">${s.name}</span>${P ? `<span class="tk2 sm">${icon('cards', 16)}<b>${s.hand}</b></span>${s.fire ? `<span class="tk2 sm">${icon('fire', 16, 'red')}</span>` : ''}` : ''}</div>
    <div class="sc-pic"><img src="${ship(s.kind, o.hit ? 'hit' : 'port')}" alt=""><i></i></div>
    <div class="sc-stats">${gems}<span class="shield" title="Корпус">${icon('hull', 22)}<b>${s.hull[0]}</b><small>/${s.hull[1]}</small></span></div>
    <div class="sc-hull">${cells(s.hull[0], s.hull[1], 'hl', 1)}</div>
    ${foot}
  </div>`;
}

export function k3(pc: boolean) {
  const W = pc ? 1366 : 430, H = pc ? 768 : 932;
  const body = `
  <div class="felt"></div>
  ${topBar()}
  ${plaque(`<span>${HINT}</span>`, 'hint flat')}
  ${plaque(hold('К'), 'holdk flat')}
  <div class="row rk">${ROW_K.map((c) => shipCard(c, { hit: c === 'И' })).join('')}</div>
  <div class="vs"><span>напротив</span></div>
  <div class="cpt" data-art-overlap-ok>Капитан на борту</div>
  <div class="row rp">${ROW_P.map((c) => shipCard(c, { active: c === 'Ж' })).join('')}</div>
  <div class="hp">${plaque(hold('П'), 'holdp flat')}<button class="kb swap">${icon('swap', 24)}<span class="kb-l">Перестроение<small>бесплатно</small></span></button></div>
  ${pc ? pcSide() : `<div class="tray"><span class="tray-t">Рука «Жемчужины» · ${DECK_INFO}</span><div class="hand">${fan(388, 100, 2, 2)}</div></div>
  ${bottomBar('bar')}`}`;
  return `<style>${CSS}${STYLE}${pc ? PCS + PC : ''}</style><div class="scr k3 ${pc ? 'pcv' : ''}" style="--W:${W}px;--H:${H}px">${body}</div>`;
}

const STYLE = `
.k3 .felt{position:absolute;inset:0;background:radial-gradient(ellipse 80% 50% at 25% 15%,rgba(90,120,130,.35),rgba(0,0,0,0) 70%),url(${A}/chart-phone.jpg) center/cover;filter:sepia(.2) brightness(.42) saturate(.8)}
.k3 .felt::after{content:'';position:absolute;inset:0;background:radial-gradient(ellipse 90% 70% at 40% 40%,rgba(0,0,0,0),rgba(0,0,0,.55))}
.k3 .holdk{left:12px;right:12px;top:98px;height:28px}.k3 .holdk .hold{height:28px}
.k3 .row{left:12px;right:12px;display:flex;gap:8px}.k3 .rk{top:134px}.k3 .rp{top:410px}
.k3 .vs{left:0;right:0;top:396px;height:12px;display:none}
.k3 .cpt{left:20px;top:392px;height:18px;padding:0 10px;display:flex;align-items:center;border-radius:9px 9px 0 0;font:700 11px/1 'Alegreya Sans',serif;color:#fbe7b8;
  background:linear-gradient(#3a5a2e,#22381a);box-shadow:inset 0 0 0 1px #e2b75c}
/* the ship card: print frame in the deck colour, brass rim, the scene in a window, gems and the hull shield in the frame */
.scard{position:relative;width:199px;height:250px;border-radius:9px;padding:5px;
  background:linear-gradient(160deg,var(--f1),var(--f2));box-shadow:inset 0 0 0 1px rgba(255,240,200,.25),0 0 0 1.5px #c9973f,0 0 0 2.5px #f4d78a,0 0 0 3.5px #3a220e,3px 6px 0 rgba(0,0,0,.3),5px 10px 16px rgba(0,0,0,.6)}
.scard.act{box-shadow:inset 0 0 0 1px rgba(255,240,200,.25),0 0 0 1.5px #e8b84c,0 0 0 2.5px #fff0b0,0 0 0 3.5px #3a220e,0 0 20px 6px rgba(255,200,90,.55),5px 10px 16px rgba(0,0,0,.6)}
.scard.hit{transform:rotate(-1.6deg) translate(-2px,1px)}
.sc-band{height:28px;display:flex;align-items:center;gap:5px;padding:0 6px;border-radius:5px 5px 2px 2px;
  background:linear-gradient(180deg,rgba(255,255,255,.12),rgba(0,0,0,.2));box-shadow:inset 0 -1px 0 rgba(226,183,92,.7)}
.sc-nm{font:700 17px/1 'Alegreya SC',serif;letter-spacing:.03em;color:#f6e7c2;text-shadow:0 1px 0 #000,0 0 6px rgba(0,0,0,.5);flex:1;white-space:nowrap}
.tk2{display:inline-flex;align-items:center;gap:1px;height:22px;padding:0 4px;border-radius:11px;background:radial-gradient(circle at 35% 30%,#fffbe8,#efe0bb 60%,#cdb383);box-shadow:0 0 0 1px #c9973f,0 0 0 2px #3a220e}
.tk2 b{font:800 13px/1 'Alegreya Sans',serif}.tk2.sm{height:20px}
.sc-pic{position:relative;margin-top:5px;height:94px;border-radius:3px;overflow:hidden;box-shadow:0 0 0 1.5px #c9973f,0 0 0 2.5px #f4d78a,0 0 0 3.5px #3a220e}
.sc-pic img{position:absolute;left:50%;top:0;width:112%;transform:translate(-50%,-44%)}
.sc-pic i{position:absolute;inset:0;box-shadow:inset 0 0 14px rgba(0,0,0,.55);background:linear-gradient(170deg,rgba(255,255,255,.12),rgba(255,255,255,0) 35%)}
.sc-stats{margin-top:7px;height:44px;display:flex;align-items:stretch;gap:3px}
.gem{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0;border-radius:4px;position:relative;
  background:url(${A}/paper.png) 0 0/200px,#efe0bb;box-shadow:inset 0 0 0 1px #8b6634,inset 0 0 6px rgba(110,70,20,.3)}
.gem .ki{width:18px;height:18px;margin-top:1px}.gem b{font:800 17px/1 'Alegreya Sans',serif;margin-top:0}.gem small{font:600 8.5px/1 'Alegreya Sans',serif;color:var(--ink2);letter-spacing:.02em;margin-top:1px}
.shield{flex:none;width:54px;display:flex;align-items:center;justify-content:center;gap:1px;flex-wrap:wrap;border-radius:4px 4px 18px 18px;
  background:radial-gradient(circle at 35% 25%,#fff2c0,#e2b75c 35%,#a87428 75%,#6e4a17);box-shadow:inset 0 0 0 1px #4a300c,inset 0 0 0 3px rgba(255,236,180,.5)}
.shield .ki{width:17px;height:17px}.shield b{font:800 19px/1 'Alegreya Sans',serif;color:#2a1708}.shield small{font:700 11px/1 'Alegreya Sans',serif;color:#3a220e}
.sc-hull{margin-top:5px;height:14px;display:flex;align-items:center;justify-content:center;padding:0 4px;border-radius:3px;background:rgba(0,0,0,.25)}
.sc-hull .cells i{background:#d9c9a2}
.foot{position:absolute;left:5px;right:5px;bottom:6px;height:34px;display:flex;gap:6px;align-items:center}
.foot.acts .kb{flex:1;height:32px;font-size:14px}.foot.acts .kb .ki{width:19px;height:19px}.foot.acts .kb .coin{width:21px;height:21px}
.foot.toks{padding:0 4px;gap:5px}.foot .ftx{font:italic 400 11px/1 Alegreya,serif;color:#e8d8b0}
.k3 .hp{left:12px;right:12px;top:676px;display:flex;gap:10px;align-items:center}
.k3 .holdp{flex:1;min-width:0;height:34px}.k3 .holdp .hold{height:34px;gap:4px;padding:0 8px}.k3 .holdp .kegs{gap:1px}.k3 .holdp .kegs i{width:9px;height:13px}
.k3 .swap{height:34px;flex:none;width:150px;padding:0 8px 0 6px}
.k3 .tray{left:6px;right:6px;top:720px;height:138px;border-radius:8px 8px 0 0;overflow:hidden;
  background:linear-gradient(180deg,rgba(20,12,4,.65),rgba(20,12,4,.2));box-shadow:inset 0 1px 0 rgba(226,183,92,.6)}
.k3 .tray-t{position:absolute;left:10px;top:4px;font:italic 400 11.5px/1 Alegreya,serif;color:#d9c79e}
.k3 .hand{position:absolute;left:9px;top:6px;width:400px;height:150px}
.k3 .bar{left:12px;right:12px;bottom:10px;height:56px}
`;

const PC = `
.k3.pcv .felt{background-image:radial-gradient(ellipse 80% 50% at 25% 15%,rgba(90,120,130,.35),rgba(0,0,0,0) 70%),url(${A}/chart-pc.jpg)}
.k3.pcv .holdk{left:194px;right:auto;width:462px}
.k3.pcv .row{left:194px;right:auto;width:420px;gap:22px;transform:scale(1.1);transform-origin:0 0}
.k3.pcv .rk{top:134px}.k3.pcv .rp{top:429px}
.k3.pcv .cpt{left:202px;top:411px}
.k3.pcv .hp{left:194px;right:auto;width:462px;top:714px}
`;
