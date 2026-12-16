// K1 «Возврат+»: the layout of today's site (plates of the ships), all in the print manner; the battle plays on the
// portrait of a ship inside its plate; behind the field — a sea scene in the weather of the round.
import { board, topBar, pcSide, PCS, GEAR, A, G, CSS, SHIPS, ROW_K, ROW_P, HINT, DECK_INFO, ROUND, SEA, type Code, btn, btnMain, bottomBar, card, cells, coin, fan, flag, hold, icon, num, plaque, ship } from './common';


export function k1(pc: boolean) {
  const W = pc ? 1366 : 430, H = pc ? 768 : 932;
  const bw = 199, bh = 172, gap = pc ? 23 : 8, Z = 1.3;
  const top = topBar();
  const phone = `
  <div class="scene"></div>
  ${top}
  ${plaque(`<span>${HINT}</span>`, 'hint flat')}
  ${plaque(hold('К'), 'holdk flat')}
  <div class="row rk">${ROW_K.map((c) => board(c, { w: bw, h: bh, hit: c === 'И' })).join('')}</div>
  <div class="lane" data-art-overlap-ok>${pc ? lane(Math.round((2 * bw + gap) * Z), bw / 2 * Z, (bw + gap + bw / 2) * Z) : lane(406, 99, 307)}<span class="lane-t cap">«Туман»: бьют только напротив</span></div>
  <div class="cpt" data-art-overlap-ok>Капитан «Жемчужины» на борту</div>
  <div class="row rp">${ROW_P.map((c) => board(c, { w: bw, h: bh, active: c === 'Ж' })).join('')}</div>
  <div class="rail"><div class="rail-s" style="width:${bw}px">${btn('guns', 'Залп', '1', 'hot tight')}</div><div class="rail-s" style="width:${bw}px">${btn('guns', 'Залп', '1', 'tight')}${btn('tritonSword', 'Меч', '1', 'tight')}</div></div>
  <div class="hp">${plaque(hold('П'), 'holdp flat')}<button class="kb swap">${icon('swap', 24)}<span class="kb-l">Перестроение<small>бесплатно</small></span></button></div>
  ${pc ? pcSide() : `<div class="handhd"><span class="lbl lt">Рука «Жемчужины»</span><span class="cap lt">${DECK_INFO}</span></div>
  <div class="hand">${fan(390, 114, 2, 3)}</div>
  ${bottomBar('bar')}`}`;
  return `<style>${CSS}${STYLE}${pc ? PCS + PC : ''}</style><div class="scr k1 ${pc ? 'pcv' : ''}" style="--W:${W}px;--H:${H}px">${phone}</div>`;
}

// course lines on the water: opposite (solid, both ends darted), the diagonals faint (the fog forbids them this round)
const lane = (w: number, a: number, b: number) => `<svg class="course" viewBox="0 0 ${w} 56" width="${w}" height="56"><defs><marker id="dt" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L8 4L0 8L2 4Z" fill="#f3e6c4" stroke="#2a1c0c" stroke-width=".8"/></marker></defs>
<g fill="none" stroke-linecap="round"><path d="M${a} 6V50M${b} 6V50" stroke="#2a1c0c" stroke-width="4" opacity=".55"/><path d="M${a} 6V50" stroke="#f3e6c4" stroke-width="2" marker-start="url(#dt)" marker-end="url(#dt)"/><path d="M${b} 6V50" stroke="#f3e6c4" stroke-width="2" marker-start="url(#dt)" marker-end="url(#dt)"/>
<path d="M${a + 21} 8L${b - 21} 48M${b - 21} 8L${a + 21} 48" stroke="#f3e6c4" stroke-width="1.4" stroke-dasharray="5 5" opacity=".45"/></g></svg>`;
const STYLE = `
.k1 .course{position:absolute;left:0;top:0}
.k1 .lane-t{position:relative}
.k1 .scene{position:absolute;inset:0;background:url(${G}/sea-fog.png) center 30%/cover;filter:saturate(.9)}
.k1 .scene::after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(14,28,36,.72) 0,rgba(14,28,36,.2) 14%,rgba(14,28,36,0) 40%,rgba(10,20,26,.25) 62%,rgba(8,14,18,.85) 76%,rgba(6,10,12,.95) 100%),radial-gradient(ellipse 70% 50% at 20% 0%,rgba(255,240,200,.25),rgba(255,240,200,0) 70%)}
.k1>*{position:absolute}
.k1 .holdk{left:12px;right:12px;top:98px;height:28px}.k1 .holdk .hold{height:28px}
.k1 .row{left:12px;right:12px;display:flex;gap:8px}
.k1 .rk{top:134px}.k1 .rp{top:362px}
.k1 .lane{left:12px;right:12px;top:306px;height:56px;display:flex;align-items:center;justify-content:center}
.k1 .lane-t{background:rgba(243,230,196,.82);padding:4px 10px;border-radius:3px;box-shadow:1px 2px 4px rgba(0,0,0,.3);font-size:13px}
.k1 .cpt{left:20px;top:342px;height:20px;padding:0 10px;display:flex;align-items:center;border-radius:10px 10px 0 0;font:700 12px/1 'Alegreya Sans',serif;color:#fbe7b8;
  background:linear-gradient(#3a5a2e,#22381a);box-shadow:inset 0 0 0 1px #e2b75c,1px 2px 3px rgba(0,0,0,.4)}
/* the plate of a ship (print board): chart under paper, header cartouche, tracks, the portrait in a brass frame */
.k1 .rail{left:12px;right:12px;top:546px;display:flex;gap:8px}
.k1 .rail-s{display:flex;gap:8px;justify-content:center}
.k1 .rail-s .kb{flex:1;height:42px}
.k1 .hp{left:12px;right:12px;top:600px;display:flex;gap:12px;align-items:center}
.k1 .holdp{flex:1;min-width:0;height:34px}.k1 .holdp .kegs i{width:9px;height:13px}.k1 .holdp .kegs{gap:1px}.k1 .holdp .hold{gap:4px;padding:0 8px}.k1 .holdp .hold{height:34px}
.k1 .swap{height:34px;flex:none;width:150px;padding:0 8px 0 6px}
.k1 .handhd{left:14px;right:14px;top:642px;height:16px;display:flex;justify-content:space-between;align-items:center}.k1 .handhd span{line-height:16px}
.k1 .hand{left:20px;top:666px;width:390px;height:200px}
.k1 .bar{left:12px;right:12px;bottom:10px;height:56px;padding:0;z-index:20}
`;
const PC = `
.k1.pcv .scene{background-position:center 40%}
.k1.pcv .holdk{left:151px;right:auto;width:547px}
.k1.pcv .row,.k1.pcv .rail,.k1.pcv .hp{left:151px;right:auto;width:421px;gap:23px;transform:scale(1.3);transform-origin:0 0}
.k1.pcv .rk{top:134px}.k1.pcv .rp{top:414px}
.k1.pcv .lane{left:151px;right:auto;width:547px;top:358px}
.k1.pcv .cpt{left:161px;top:394px}
.k1.pcv .rail{top:646px}
.k1.pcv .hp{top:710px}
`;
