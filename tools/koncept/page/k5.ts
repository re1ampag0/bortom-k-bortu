// K5 «Настолка сверху»: our boxed game on a table in a 3/4 view — the printed battle scheme with ship standees in
// its nests, the four printed boards lying round it with brass markers on their tracks; the hand and the actions «in
// the hands» below. The battle plays on the standees on the scheme.
import { A, G, CSS, SHIPS, ROW_K, ROW_P, DECK_INFO, HINT, type Code, btn, bottomBar, fan, hold, icon, plaque, topBar } from './common';
import PLATES from '../src/ui/print-board/plates.json';

const B = import.meta.env.BASE_URL;
const boardUrl = (k: string) => `${B}src/ui/art/boards-print/${k}-front@2x.webp`;
type R4 = [number, number, number, number];
/** A printed board with brass markers on the cells of its values (the geometry of print, mm of 297 × 210). */
function board(c: Code, w: number) {
  const s = SHIPS[c], P = (PLATES as Record<string, Record<string, R4>>)[s.kind], k = w / 297;
  const mk = (key: string, cls = '') => { const r = P[key]; if (!r) return ''; const d = r[2] * k * .86;
    return `<i class="mk ${cls}" style="left:${(r[0] + r[2] / 2) * k - d / 2}px;top:${(r[1] + r[3] / 2) * k - d / 2}px;width:${d}px;height:${d}px"><b style="font-size:${d * .55}px">${c}</b></i>`; };
  let m = mk(`row-sails-c${s.sails[0]}`) + mk(`row-crew-c${s.crew[0]}`) + mk(`row-guns-c${s.guns[0]}`) + mk(`row-hull-c${s.hull[0]}`);
  if (s.soul) m += mk(`row-souls-c${s.soul[0]}`, 'soul');
  if (s.fire) m += `<i class="fire" style="${(() => { const r = P['fires-0']; return `left:${r[0] * k}px;top:${r[1] * k}px;width:${r[2] * k}px;height:${r[3] * k}px`; })()}"></i>`;
  return `<div class="pb ${s.side === 'П' ? 'p' : 'k'}" style="width:${w}px;height:${w * 210 / 297}px"><img src="${boardUrl(s.kind)}" alt="">${m}</div>`;
}
// nest centres after the warp (x, y in the table box, standee height) — written by warp.py
const NESTS: Record<Code, [number, number, number]> = { И: [98, 162, 62], Г: [322, 162, 62], Ж: [90, 249, 68], М: [330, 249, 68] };
const standee = (c: Code, x: number, y: number, h: number, hit = false) => `<div class="stand ${hit ? 'hit' : ''}" style="left:${x}px;top:${y}px;--h:${h}px"><span class="base"></span><img class="sh" src="${G}/sol-${SHIPS[c].kind}.png" alt="">${hit ? `<img class="smk" src="${G}/hit-${SHIPS[c].kind}.png" alt="">` : ''}</div>`;

export function k5(pc: boolean) {
  const W = pc ? 1366 : 430, H = pc ? 768 : 932;
  // the plane: 430 px wide before the tilt
  const bw = 207, bh = bw * 210 / 297, sw = 430, sh = sw * 380 / 823, sy = bh + 14;
  const nx = [0.159, 0.814].map((f) => f * sw), ny = [0.25, 0.776].map((f) => sy + f * sh);
  const plane = `<div class="plane">
    <div class="cloth"></div>
    <div class="brd" style="left:0;top:0">${board('И', bw)}</div><div class="brd" style="left:${430 - bw}px;top:0">${board('Г', bw)}</div>
    <div class="sheet" style="top:${sy}px;height:${sh}px"><img src="${A}/scheme-battle.jpg" alt=""></div>
    <div class="brd" style="left:0;top:${sy + sh + 14}px">${board('Ж', bw)}</div><div class="brd" style="left:${430 - bw}px;top:${sy + sh + 14}px">${board('М', bw)}</div>
    <div class="seac" style="left:${430 / 2 - 26}px;top:${sy + sh * .5 - 30}px"><img src="${B}src/ui/art/cards-portrait/sea-fog.webp" alt=""></div>
  </div>`;
  if (new URLSearchParams(location.search).has('flat')) return `<style>${CSS}${STYLE}.k5 .plane{transform:none;left:0;top:0}.k5 .cloth{inset:0;border-radius:0}</style><div class="scr k5" style="--W:430px;--H:${Math.round(sy + sh + 14 + bh)}px">${plane}</div>`;
  // the table in a 3/4 view: the flat plane warped once (report/koncept/gen/warp.py), the standees stand on its nests
  const NP: Record<Code, [number, number, number]> = (window as any).__nests ?? NESTS;
  const stands = (['И', 'Г', 'Ж', 'М'] as Code[]).map((c) => standee(c, NP[c][0], NP[c][1], NP[c][2], c === 'И')).join('');
  const body = `
  <div class="room"></div>
  ${topBar()}
  ${plaque(`<span>${HINT}</span>`, 'hint flat')}
  <div class="table3d"><img class="tbl" src="${A}/k5-table.png" alt="">${stands}</div>
  <div class="hands">
    <div class="rail">${btn('guns', 'Залп', '1', 'hot tight')}${btn('guns', 'Залп', '1', 'tight')}${btn('tritonSword', 'Меч', '1', 'tight')}</div>
    <div class="rail-n"><span>Жемчужина</span><span>Месть</span><span>Месть</span></div>
    <div class="hp">${plaque(hold('К'), 'flat hv')}${plaque(hold('П'), 'flat hv')}<button class="kb swap">${icon('swap', 22)}<span class="kb-l">Перестроение<small>бесплатно</small></span></button></div>
  </div>
  <div class="hand">${fan(390, 100, 2, 3)}</div>
  <span class="deck cap">${DECK_INFO}</span>
  ${bottomBar('bar')}`;
  return `<style>${CSS}${STYLE}</style><div class="scr k5 ${pc ? 'pcv' : ''}" style="--W:${W}px;--H:${H}px">${body}</div>`;
}

const STYLE = `
.k5 .room{position:absolute;inset:0;background:radial-gradient(ellipse 70% 45% at 30% 30%,#3a4b45 0%,#1d2724 55%,#0d1311 100%)}
.k5 .room::after{content:'';position:absolute;inset:0;background:url(${A}/paper.png) 0 0/180px;mix-blend-mode:multiply;opacity:.35}
.k5 .table3d{left:0;top:98px;width:430px;height:446px}.k5 .tbl{position:absolute;left:0;top:0;width:430px;height:446px}
.k5 .plane{position:absolute;left:8px;top:-6px;width:430px;height:${Math.round(207 * 210 / 297 * 2 + 430 * 380 / 823 + 28)}px;transform-origin:50% 0;transform:scale(.96) rotateX(34deg);transform-style:preserve-3d}
.k5 .cloth{position:absolute;inset:-30px -40px;border-radius:14px;background:radial-gradient(ellipse 60% 50% at 30% 20%,#2f5a4c,#173a2f 60%,#0e241d);box-shadow:inset 0 0 40px rgba(0,0,0,.6)}
.k5 .cloth::after{content:'';position:absolute;inset:0;border-radius:14px;background:url(${A}/paper.png) 0 0/120px;mix-blend-mode:overlay;opacity:.35}
.k5 .brd,.k5 .sheet,.k5 .seac{position:absolute}
.k5 .pb{position:relative;box-shadow:2px 3px 0 rgba(0,0,0,.35),6px 10px 14px rgba(0,0,0,.55)}
.k5 .pb img{display:block;width:100%;height:100%}
.k5 .brd:nth-of-type(2){transform:rotate(-1.5deg)}.k5 .brd:nth-of-type(3){transform:rotate(1.2deg)}
.k5 .mk{position:absolute;border-radius:50%;display:flex;align-items:center;justify-content:center;
  background:radial-gradient(circle at 35% 30%,#fff2c0,#e2b75c 38%,#a87428 72%,#5a3a10);box-shadow:0 0 0 .6px #3a220e,1px 1.5px 1.5px rgba(0,0,0,.55)}
.k5 .mk b{font:800 1em/1 'Alegreya SC',serif;color:#3a220e;line-height:1}
.k5 .mk.soul{background:radial-gradient(circle at 35% 30%,#e9fff6,#8fd8bc 40%,#2f7a60 75%,#123a2c)}
.k5 .fire{position:absolute;border-radius:2px;background:url(${A}/ic/fire-red.svg) center/80% no-repeat,radial-gradient(circle,#fff0e0,#f0c9a0);box-shadow:0 0 0 .6px #4a120c,1px 2px 2px rgba(0,0,0,.5)}
.k5 .sheet{left:0;width:430px;box-shadow:2px 3px 0 rgba(0,0,0,.3),6px 12px 16px rgba(0,0,0,.55)}
.k5 .sheet img{display:block;width:100%;height:100%}
.k5 .stand{position:absolute;width:0;height:0;transform-style:preserve-3d}
.k5 .stand>img.sh{position:absolute;left:calc(var(--h)*-.72);bottom:0;width:calc(var(--h)*1.44);filter:drop-shadow(0 0 .6px #f3e6c4) drop-shadow(0 0 .6px #f3e6c4) drop-shadow(2px 3px 2px rgba(0,0,0,.45))}
.k5 .stand .base{position:absolute;left:-17px;top:-5px;width:34px;height:9px;border-radius:50%;background:radial-gradient(ellipse at 40% 35%,#8a7a68,#3a302a 75%);box-shadow:2px 3px 4px rgba(0,0,0,.5)}
.k5 .stand .smk{display:none}
.k5 .stand.hit>img.sh{filter:drop-shadow(0 0 .6px #f3e6c4) drop-shadow(0 0 6px rgba(255,140,40,.9)) drop-shadow(2px 3px 2px rgba(0,0,0,.45))}
.k5 .seac{width:52px;height:72px;border-radius:4px;overflow:hidden;transform:rotate(8deg);box-shadow:0 0 0 2px #1d3a44,0 0 0 3px #c9973f,3px 5px 6px rgba(0,0,0,.55)}
.k5 .seac img{width:100%;height:100%;object-fit:cover}
.k5 .hands{left:12px;right:12px;top:566px;height:104px}
.k5 .hands>*{position:absolute;left:0;right:0}
.k5 .rail{top:0;display:flex;gap:8px}.k5 .rail .kb{flex:1;height:40px}
.k5 .rail-n{top:44px;display:flex;gap:8px}.k5 .rail-n span{flex:1;text-align:center;font:italic 400 11px/1 Alegreya,serif;color:#d9c79e}
.k5 .hp{top:62px;display:flex;gap:8px;align-items:stretch}
.k5 .hv{flex:1}.k5 .hv .hold{flex-wrap:wrap;height:auto;padding:5px 7px;row-gap:3px;column-gap:4px}.k5 .hv .hold-t{font-size:10.5px;flex:1}.k5 .hv .kegs{margin-left:0;gap:1px}.k5 .hv .kegs i{width:8px;height:11px}.k5 .hv .hold>.ki{width:15px;height:15px}.k5 .hv b{font-size:13px}
.k5 .swap{width:126px;height:auto;padding:0 6px;font-size:13px}.k5 .swap .kb-l{font-size:12.5px}
.k5 .hand{left:20px;top:680px;width:390px;height:160px}
.k5 .deck{right:14px;top:706px;display:none}
.k5 .bar{left:12px;right:12px;bottom:10px;height:56px}
`;
