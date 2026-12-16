// K4 «Бортом к борту»: the two lines stand broadside to broadside across a strip of water (one kit scene, the fog of
// the round on the water between them); the numbers of each line in one even band; the actions in their own panel.
import { coin, A, G, CSS, SHIPS, ROW_K, ROW_P, DECK_INFO, HINT, type Code, btn, bottomBar, fan, flag, icon, num, plaque, topBar, HOLD, TRACK_ICON } from './common';

const seg = (c: Code, active = false) => { const s = SHIPS[c];
  const st = (['sails', 'guns', 'crew', 'soul'] as const).filter((t) => t !== 'soul' || s.soul).map((t) => `<span class="st">${icon(TRACK_ICON[t], 17)}<b>${s[t]![0]}</b></span>`).join('');
  return `<div class="seg ${active ? 'act' : ''}"><div class="sg-h"><span class="sg-nm">${s.name}</span>${s.fire ? icon('fire', 15, 'red') : ''}<span class="sg-hand">${icon('cards', 15)}${s.hand}</span></div>
    <div class="sg-n"><span class="st hull">${icon('hull', 19)}<b>${s.hull[0]}</b><small>/${s.hull[1]}</small></span>${st}</div></div>`; };
const kegs = (n: number) => { let k = ''; for (let i = 0; i < HOLD.max; i++) k += `<i class="${i < n ? 'on' : ''}"></i>`; return `<span class="kegs">${k}</span>`; };
const band = (side: 'П' | 'К') => { const row = side === 'К' ? ROW_K : ROW_P;
  const head = `<div class="bh">${flag(side, 18)}<span class="bh-t">${side === 'К' ? 'Компания' : 'Пираты'}</span><span class="bh-h">${icon('powder', 16)}Трюм ${kegs(HOLD[side])}<b>${HOLD[side]}</b><small>/8</small></span></div>`;
  const segs = `<div class="bs">${row.map((c) => seg(c, c === 'Ж')).join('<span class="sep"></span>')}</div>`;
  return `<div class="band ${side === 'К' ? 'bk' : 'bp'} kp">${side === 'К' ? head + segs : segs + head}</div>`; };

const sbtn = (ic: string, l: string, who: string, cls = '') => `<button class="kb two ${cls}">${icon(ic, 22)}<span class="kb-l">${l}<small>${who}</small></span>${coin(1)}</button>`;
export function k4(pc: boolean) {
  const W = pc ? 1366 : 430, H = pc ? 768 : 932;
  const body = `
  <div class="ground"></div>
  ${topBar()}
  ${plaque(`<span>${HINT}</span>`, 'hint flat')}
  ${band('К')}
  <div class="water"><img src="${G}/pano.png" alt=""><i class="vig"></i><span class="wx cap" data-art-overlap-ok>«Туман» — бьют только напротив</span></div>
  ${band('П')}
  <div class="panel kp">
    <div class="pn-row">${sbtn('guns', 'Залп', 'Жемчужина', 'hot')}${sbtn('guns', 'Залп', 'Месть')}${sbtn('tritonSword', 'Меч', 'Месть')}</div>
    <div class="pn-row"><button class="kb swap">${icon('swap', 22)}<span class="kb-l">Перестроение<small>бесплатно</small></span></button><span class="cap">Рука «Жемчужины»<br>${DECK_INFO}</span></div>
  </div>
  <div class="hand">${fan(390, 100, 2, 3)}</div>
  ${bottomBar('bar')}`;
  return `<style>${CSS}${STYLE}</style><div class="scr k4 ${pc ? 'pcv' : ''}" style="--W:${W}px;--H:${H}px">${body}</div>`;
}

const STYLE = `
.k4 .ground{position:absolute;inset:0;background:url(${A}/chart-phone.jpg) center/cover;filter:brightness(.38) sepia(.3)}
.k4 .band{left:12px;right:12px;height:78px;padding:6px 8px}
.k4 .bk{top:98px}.k4 .bp{top:492px}
.k4 .bh{display:flex;align-items:center;gap:6px;height:22px}
.k4 .bp .bh{margin-top:4px}.k4 .bk .bh{margin-bottom:4px}
.k4 .bh-t{font:700 14px/1 'Alegreya SC',serif;letter-spacing:.12em;text-transform:uppercase}
.k4 .bh-h{margin-left:auto;display:flex;align-items:center;gap:4px;font:700 12px/1 'Alegreya SC',serif}
.k4 .bh-h .kegs{gap:1px;margin:0 2px}.k4 .bh-h .kegs i{width:9px;height:12px}.k4 .bh-h b{font:800 14px/1 'Alegreya Sans',serif}.k4 .bh-h small{font-size:11px;color:var(--ink2)}
.k4 .bs{display:flex;align-items:stretch;gap:6px;height:42px}
.k4 .sep{width:1px;background:linear-gradient(transparent,#8b6634,transparent)}
.k4 .seg{flex:1;display:flex;flex-direction:column;justify-content:center;gap:3px;padding:0 4px;border-radius:3px}
.k4 .seg.act{background:rgba(255,214,120,.35);box-shadow:inset 0 0 0 1px #c9973f}
.k4 .sg-h{display:flex;align-items:center;gap:4px}.k4 .sg-nm{font:700 13.5px/1 'Alegreya SC',serif;letter-spacing:.03em;flex:1}
.k4 .sg-hand{display:flex;align-items:center;gap:1px;font:800 12px/1 'Alegreya Sans',serif}
.k4 .sg-n{display:flex;align-items:center;gap:7px}
.k4 .st{display:inline-flex;align-items:center;gap:1px}.k4 .st b{font:800 16px/1 'Alegreya Sans',serif}.k4 .st small{font:600 11px/1 'Alegreya Sans',serif;color:var(--ink2)}
.k4 .st.hull{padding:1px 4px 1px 2px;border-radius:9px;background:rgba(201,151,63,.28);box-shadow:inset 0 0 0 .5px #8b6634}
.k4 .water{left:0;right:0;top:184px;height:300px;overflow:hidden;box-shadow:0 -2px 0 #c9973f,0 2px 0 #c9973f,0 -3px 0 #3a220e,0 3px 0 #3a220e}
.k4 .water img{position:absolute;left:-6px;top:-12px;width:442px}
.k4 .vig{position:absolute;inset:0;box-shadow:inset 0 0 40px rgba(0,0,0,.45)}
.k4 .wx{position:absolute;right:8px;top:8px;white-space:nowrap;font-size:12.5px;color:#2a1c0c;background:rgba(244,233,204,.86);padding:3px 9px;border-radius:3px;box-shadow:1px 2px 4px rgba(0,0,0,.3)}
.k4 .panel{left:12px;right:12px;top:580px;height:100px;padding:8px;display:flex;flex-direction:column;gap:8px}
.k4 .pn-row{display:flex;align-items:center;gap:8px}
.k4 .pn-l{font:italic 400 11px/1.05 Alegreya,serif;color:var(--ink2);width:40px;text-align:right}
.k4 .pn-row .kb.two{flex:1;height:40px;padding:0 6px;gap:5px;justify-content:space-between}.kb.two .kb-l{display:flex;flex-direction:column;gap:2px;font-size:15px}.kb.two small{font:italic 400 11px/1 Alegreya,serif;color:var(--ink2);letter-spacing:0}
.k4 .pn-row .swap{height:34px;width:156px;padding:0 8px 0 6px}
.k4 .pn-row .cap{margin-left:auto;text-align:right;font-size:12px}
.k4 .hand{left:20px;top:690px;width:390px;height:150px}
.k4 .bar{left:12px;right:12px;bottom:10px;height:56px}
`;
