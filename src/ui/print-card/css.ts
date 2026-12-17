// CSS of the printed card face (tools/print/cards.ts CARD_CSS and icons.ts MEDAL_CSS), in printed millimetres:
// m(x) is x mm of a 63 mm card, whatever size the card has on the screen. Injected once on import.
import '@fontsource/alegreya-sans/cyrillic-800.css';
import '@fontsource/alegreya-sans/latin-800.css';
import '@fontsource/alegreya-sc/cyrillic-400.css';
import '@fontsource/alegreya-sc/latin-400.css';
import { BRASS_LIGHT, LEGEND, ON_GLASS } from '../../shared/print/colors';
import { CARD, FACE } from '../../shared/print/layout';

const n = (v: number) => String(Math.round(v * 10000) / 10000);
/** x printed millimetres. */
export const m = (x: number) => `calc(${n(x)}*var(--mm))`;
/** x typographic points (1 pt = 25.4 / 72 mm). */
const pt = (x: number) => m(x * 25.4 / 72);
/** A font size from the element's own --pt (the fitting pass sets it). */
const ptVar = (dflt: number) => `calc(var(--pt,${dflt})*${n(25.4 / 72)}*var(--mm))`;
/** Mock-up px of the icons (44 px body) → the icon's own unit --k. */
const k = (css: string) => css.replace(/(-?\d*\.?\d+)px/g, (_, v) => `calc(${v}*var(--k))`);

const G = FACE.glass, LG = FACE.legend, P = FACE.price, I = FACE.index;

const MEDAL = k(`.pc .m2{position:absolute;left:0;top:0;display:block;width:44px;height:44px;border-radius:50%;
  background:radial-gradient(circle at 50% 50%,rgba(0,0,0,0) 17.4px,rgba(255,240,190,.9) 17.9px,rgba(0,0,0,0) 18.8px),
    radial-gradient(circle at 50% 3px,#fff3c8 1.3px,#7a5616 1.9px,rgba(0,0,0,0) 2.2px),radial-gradient(circle at 50% 41px,#fff3c8 1.3px,#7a5616 1.9px,rgba(0,0,0,0) 2.2px),
    radial-gradient(circle at 3px 50%,#fff3c8 1.3px,#7a5616 1.9px,rgba(0,0,0,0) 2.2px),radial-gradient(circle at 41px 50%,#fff3c8 1.3px,#7a5616 1.9px,rgba(0,0,0,0) 2.2px),
    linear-gradient(155deg,var(--tl) 0%,var(--t) 42%,var(--td) 100%);
  box-shadow:0 0 0 1.6px #e2b75c,0 0 0 3px #3a220e,0 3px 6px rgba(0,0,0,.6),inset 0 1px 1px rgba(255,255,255,.55),inset 0 -1px 2px rgba(0,0,0,.35)}
.pc .m2::before{content:'';position:absolute;inset:4.5px;border-radius:50%;
  background:repeating-radial-gradient(circle at 50% 50%,rgba(120,85,30,0) 0 2.2px,rgba(120,85,30,.045) 2.2px 2.8px),radial-gradient(circle at 40% 32%,#fffaf0,#f1e3c0 58%,#cdb383);
  box-shadow:inset 0 2px 3px rgba(70,45,10,.45),inset 0 -1px 1px rgba(255,255,255,.8),0 0 0 .8px rgba(58,34,14,.7)}
.pc .m2 img{position:absolute;left:5.5px;top:5.5px;width:33px;height:33px;z-index:1;filter:drop-shadow(0 1px 1px rgba(0,0,0,.45))}
.pc .m2::after{content:'';position:absolute;inset:4.5px;border-radius:50%;z-index:2;pointer-events:none;
  background:radial-gradient(ellipse 70% 45% at 36% 18%,rgba(255,255,255,.55),rgba(255,255,255,0) 70%)}
.pc .p2{position:absolute;left:0;top:0;display:block;width:44px;height:44px;border-radius:50%;
  background:repeating-conic-gradient(rgba(255,255,255,.16) 0 5deg,rgba(0,0,0,.25) 5deg 10deg),radial-gradient(circle at 35% 28%,#7a8186,#33383b 48%,#0d0f10);
  box-shadow:0 0 0 1.6px #e2b75c,0 0 0 3px #3a220e,0 3px 6px rgba(0,0,0,.6),inset 0 1px 1px rgba(255,255,255,.35)}
.pc .p2::before{content:'';position:absolute;inset:3.5px;border-radius:50%;
  background:radial-gradient(circle,rgba(255,255,255,.05) .6px,rgba(0,0,0,0) .9px) 0 0/3px 3px,radial-gradient(circle at 36% 28%,#5d6468,#23272a 52%,#0b0c0d);
  box-shadow:inset 0 2px 3px rgba(0,0,0,.65),inset 0 -1px 1px rgba(255,255,255,.18),0 0 0 .8px rgba(0,0,0,.6)}
.pc .p2::after{content:'';position:absolute;inset:7px;border-radius:50%;box-shadow:0 0 0 .8px rgba(226,183,92,.55);
  background:radial-gradient(ellipse 70% 40% at 38% 16%,rgba(255,255,255,.28),rgba(255,255,255,0) 70%)}
.pc .p2 b{position:absolute;left:0;right:0;top:22px;height:0;z-index:1;display:flex;align-items:center;justify-content:center;
  font:800 25px/1 'Alegreya Sans',sans-serif;font-variant-numeric:lining-nums;color:#fff1c8;
  text-shadow:0 1px 0 #000,0 -1px 0 rgba(255,255,255,.18),0 0 4px rgba(0,0,0,.8)}
.pc .s-tok2{position:absolute;left:0;top:0;display:block;width:44px;height:54px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.75))}
.pc .s-tok2 img{display:block;width:44px;height:54px}
.pc .s-tok2 b{position:absolute;left:0;right:0;top:36.4px;height:0;display:flex;align-items:center;justify-content:center;font:800 25px/1 'Alegreya Sans',sans-serif;font-variant-numeric:lining-nums;color:#fffbe8;text-shadow:0 0 3px #063a36,0 1px 2px #063a36,0 0 1px #063a36}`);

export const PRINT_CARD_CSS = `
.pc-host{display:block;width:100%}
.pc-host.pc-at-print{position:relative;aspect-ratio:${CARD.w}/${CARD.h}}
.pc-host.pc-at-print>.pc{position:absolute;left:0;top:0;width:${n((CARD.w * 96) / 25.4)}px;transform:scale(var(--pk,1));transform-origin:0 0}
.pc{position:relative;display:block;width:100%;aspect-ratio:${CARD.w}/${CARD.h};container-type:inline-size;
  font-family:Alegreya,serif;font-variant-numeric:lining-nums;text-rendering:geometricPrecision;text-align:center;line-height:1.2;color:#fff;-webkit-user-select:none;user-select:none}
.pc .pc-in{--mm:calc(100cqw/${CARD.w});position:absolute;inset:0;overflow:hidden;border-radius:${m(1.4)};background:#1c120a;isolation:isolate}
.pc .art{position:absolute;left:0;top:0;width:100%;height:100%;display:block;object-fit:cover;pointer-events:none}
.pc .art.plain{background:radial-gradient(120% 70% at 50% 18%,#4a5866,#1d252e 62%,#10151a)}
.pc .fr{position:absolute;inset:0;border:${m(2)} solid var(--frame);border-radius:inherit;pointer-events:none}
.pc .bd{position:absolute;left:0;right:0;bottom:0;height:${m(FACE.band.h)}}
.pc .bd .bf,.pc .bd svg{position:absolute;left:0;top:0;width:100%;height:100%}
.pc .bd span{position:absolute;left:0;right:0;bottom:${m(FACE.band.textCenter)};transform:translateY(50%);text-align:center;font:800 ${pt(6.5)}/1 'Alegreya Sans',sans-serif;letter-spacing:.14em;color:#f6e7c1;white-space:nowrap}
.pc .bd i{position:absolute;right:${m(4.4)};bottom:${m(FACE.band.textCenter)};transform:translateY(50%);font:800 ${pt(9.5)}/1 'Alegreya Sans',sans-serif;font-style:normal;letter-spacing:.04em;color:#f6e7c1}
.pc .gl{position:absolute;left:${m(G.inset)};right:${m(G.inset)};bottom:${m(G.bottom)};max-height:${m(CARD.h - G.minTop - G.bottom)};border-radius:${m(G.radius)};box-sizing:border-box;
  border:${m(.25)} solid var(--rim);padding:${m(1.9)} ${m(2.1)} ${m(1.7)};display:flex;flex-direction:column;align-items:center;gap:${m(.95)};overflow:hidden;
  text-align:center;color:${ON_GLASS.text};
  background:var(--glass,none) left ${m(-G.inset)} bottom ${m(-G.bottom)}/${m(CARD.w)} ${m(CARD.h)} no-repeat border-box,color-mix(in srgb,var(--tint) 86%,#000)}
.pc .nm{flex:none;font:700 ${ptVar(14)}/1 'Alegreya SC',serif;color:${ON_GLASS.name};white-space:nowrap;max-width:100%;overflow:hidden;padding-bottom:${m(.2)}}
.pc .nm.wrap{white-space:normal;text-wrap:balance;line-height:1.02;overflow:visible}
.pc .vr{width:${m(19)};height:${m(.3)};flex:none;background:${BRASS_LIGHT};clip-path:polygon(0 50%,50% 0,100% 50%,50% 100%)}
.pc .rb{flex:none;padding:${m(.55)} ${m(3.1)} ${m(.85)};clip-path:polygon(${m(1.7)} 0,calc(100% - ${m(1.7)}) 0,100% 50%,calc(100% - ${m(1.7)}) 100%,${m(1.7)} 100%,0 50%);font:500 ${pt(7)}/1 'Alegreya Sans',sans-serif;letter-spacing:.05em;white-space:nowrap;color:#fff}
.pc .rb b{font-weight:800;letter-spacing:.14em}
.pc .bg{flex:none;font:800 ${pt(11)}/1.08 'Alegreya Sans',sans-serif;color:${ON_GLASS.big}}
.pc .tx{font:500 ${ptVar(9)}/1.24 Alegreya,serif;text-wrap:pretty}
.pc .tx b,.pc .pl b{font-weight:800}
.pc .pl{display:flex;align-items:baseline;justify-content:center;gap:${m(1.2)};font:500 ${ptVar(9)}/1.22 Alegreya,serif}
.pc .pl>div{text-align:left}
.pc .pl span{flex:none;padding:${m(.35)} ${m(1.2)} ${m(.6)};border-radius:${m(.6)};background:#1d1d1f;border:${m(.2)} solid rgba(242,214,138,.7);color:#f2d68a;font:800 ${pt(6)}/1 'Alegreya Sans',sans-serif;letter-spacing:.14em}
.pc .fv{font:italic 500 ${pt(7)}/1.18 Alegreya,serif;color:${ON_GLASS.text};border-top:${m(.2)} solid rgba(226,183,92,.55);padding-top:${m(.55)};width:100%;text-wrap:balance}
.pc .s-i{display:inline-block;height:1.05em;width:auto;vertical-align:-0.2em;margin:0 .12em 0 0}.pc .s-w{font-weight:700}.pc .pc-nw{white-space:nowrap}
.pc .pc-ic{position:absolute;--d:9.24;--k:calc(var(--d)/44*var(--mm));width:calc(44*var(--k));height:calc(44*var(--k));pointer-events:none}
.pc .pc-medal{left:${m(FACE.medal.x)};top:${m(FACE.medal.y)}}
.pc .pc-price{left:${m(CARD.w - P.right - P.d)};top:${m(P.y)}}
.pc .pc-price2{top:${m(P.y + P.d + P.gap)}}
/* measured on the PDF (121 dpi): the small price reads 5.9 mm across, its centre 0.2 mm up-left of FACE.index (the print's coin
   picture fills its box more than the CSS coin does) */
.pc .pc-ixp{--d:5.9;left:${m(I.priceCx - .2 - 5.9 / 2)};top:${m(I.priceCy - .2 - 5.9 / 2)}}
.pc .pc-ixp.pc-fl{top:${m(I.priceCy - .2 - 5.9 / 2 - .4)}}
.pc .pc-ixp-lg{--d:8;left:auto;right:${m(4.4)};top:${m(4.4)}}
${MEDAL}
/* the Legend: engraved gold frame (SVG), golden glass, dark ink, the ship's band in black and gold */
.pc.lgd .lgf{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none}
.pc.lgd .gl{left:${m(LG.glass.inset)};right:${m(LG.glass.inset)};bottom:${m(LG.glass.bottom)};max-height:${m(CARD.h - G.minTop - LG.glass.bottom)};padding:${m(1.8)} ${m(1.5)} ${m(1.5)};border:${m(.35)} solid ${LEGEND.glass.rim};color:${LEGEND.ink.text};
  background:var(--glass,none) left ${m(-LG.glass.inset)} bottom ${m(-LG.glass.bottom)}/${m(CARD.w)} ${m(CARD.h)} no-repeat border-box,linear-gradient(${LEGEND.glass.hi},${LEGEND.glass.lo})}
.pc.lgd .nm{color:${LEGEND.ink.name};text-shadow:0 ${m(.14)} 0 ${LEGEND.ink.light}}
.pc.lgd .vr{width:${m(22)};background:${LEGEND.frame.line}}
.pc.lgd .bg{color:${LEGEND.ink.big}}
.pc.lgd .fv{color:${LEGEND.ink.text};border-top-color:rgba(92,58,6,.6)}
.pc.lgd .s-w{color:${LEGEND.ink.soul}!important}
.pc.lgd .bd{height:${m(LG.band.top)};background:none}
.pc.lgd .bd span{bottom:${m((LG.frame + LG.band.top - .6) / 2)};color:${LEGEND.back.gold}}
/* the hand (print's index mode, review-player 1.1): small price on the medal's rim, the picture's corner free. A card of the
   fan is 110-140 px wide, so it shows the name, the type ribbon and the big result in larger letters; the rule text is
   read in the big view (a long press, the card's window) */
.pc.pc-hand .gl{gap:${m(1)};padding:${m(2)} ${m(1.4)} ${m(2.2)}}
.pc.pc-hand .nm{font-size:${m(6.7)};white-space:normal;line-height:1.02;text-wrap:balance;overflow:visible}
.pc.pc-hand .vr{width:${m(18)}}
.pc.pc-hand .rb{font-size:${m(4.5)};padding:${m(.6)} ${m(3.4)} ${m(.9)}}
.pc.pc-hand .rb b{letter-spacing:.1em}
.pc.pc-hand .bg{font-size:${m(5.7)};line-height:1.08}
.pc.pc-hand .bd span{font-size:${m(4.1)};letter-spacing:.08em}
.pc.pc-hand.lgd .bd span{font-size:${m(3.8)}}
.pc.pc-hand .pc-medal{--d:11.5;left:${m(3.6)};top:${m(3.6)}}
.pc.pc-hand .pc-ixp{--d:6.6;left:${m(10.6)};top:${m(10.6)}}
.pc.pc-hand .pc-ixp.pc-fl{top:${m(10.2)}}
/* a card lying on the table: the name and the big result */
.pc.pc-table .gl{gap:${m(.8)};padding:${m(1.6)} ${m(1.6)}}
.pc.pc-table .nm{font-size:${m(6.6)};white-space:normal;line-height:1.02;text-wrap:balance;overflow:visible}
.pc.pc-table .rb{font-size:${m(3.8)}}
.pc.pc-table .bg{font-size:${m(5.6)}}
.pc.pc-table .bd span{font-size:${m(3.6)}}
`;

let done = false;
/** Puts the face CSS into the document once (the module is imported by every card renderer). */
export function ensurePrintCardCss(): void {
  if (done || typeof document === 'undefined') return;
  done = true;
  const el = document.createElement('style');
  el.dataset.printCard = '';
  el.textContent = PRINT_CARD_CSS;
  document.head.appendChild(el);
}
ensurePrintCardCss();
