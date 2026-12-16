// The printed card face in the game (wave 4, «карты как печатные»): one markup for the hand, the big view, the card played
// on the table and the clips of the fx layer (a plain HTML string, so fx can use it without React).
// Source: tools/print/cards.ts (CARD_CSS, faceHtml, fitFaces) and icons.ts (MEDAL_CSS) of claude/fervent-fermat-pzvh53;
// colours and geometry come from src/shared/print (moved from tools/print unchanged), not copied numbers.
// Units: the card is 63 mm wide; inside it `--mm` is one printed millimetre (container query: 100cqw / 63).
import type { CardInstance, GameData, SeaCardInstance } from '../../engine/types';
import { DECK_BAND, DECK_KEY, DECK_NAME, LEGEND, SEA, TYPE, ON_GLASS, darken, lighten, type CardType, type DeckCode } from '../../shared/print/colors';
import { CARD, FACE, slug } from '../../shared/print/layout';
import { uiWords } from '../uiWords';
import FITS from './fits.json';
import flaskUrl from './icons/soul-flask.svg?url';
import chargeUrl from './icons/ic_t_charge.svg?url';
import orderUrl from './icons/ic_t_order.svg?url';
import reactionUrl from './icons/ic_t_reaction.svg?url';
import repairUrl from './icons/ic_t_repair.svg?url';

/** hand — the fan of the hand (index: small price on the medal, short text, bigger letters); full — the big view, fitted
 *  like print; table — a small card lying by a ship (name and big result only). */
export type FaceMode = 'hand' | 'full' | 'table';

export interface FaceSpec {
  key: string; name: string; art: string; frame: string; band: string; rim: string; tint: string; bandText: string; copies: number;
  medal: 'charge' | 'order' | 'repair' | 'reaction' | 'sea'; ribbon: { bold: string; rest: string; t: string; td: string };
  big: string; text: string; flavor: string; price: { powder: number; soul: number }; legend: boolean; sea: boolean;
  /** The key of print's fitting decision (fits.json): «Ж|Ядра», «sea|Штиль». */
  fitKey: string;
}

const TYPE_ICON: Record<string, string> = { charge: chargeUrl, order: orderUrl, reaction: reactionUrl, repair: repairUrl };
// tools/print/text/cards.json
const RIBBON_LEGEND_JACK = 'когда тонет', SEA_BAND = 'КОЛОДА МОРЯ';

/** The face of a deck card or a Legend: what print's faceSpec gives in mode { glass: 'type', index }. */
export function cardSpec(data: GameData, c: CardInstance): FaceSpec {
  const deck = c.deck as DeckCode, t = TYPE[c.type as CardType] ?? TYPE['ПРИКАЗ'], legend = c.legend;
  const copies = legend ? 1 : data.decks[c.deck]?.find((e) => e.name === c.name)?.copies ?? 1;
  return {
    key: c.code, name: c.name, art: legend ? 'legend-' + DECK_KEY[deck] : slug(c.name),
    frame: legend ? LEGEND.frame.mid : DECK_BAND[deck], band: DECK_BAND[deck],
    rim: legend ? LEGEND.glass.rim : t.t, tint: legend ? LEGEND.glass.lo : t.tint,
    bandText: (DECK_NAME[deck] ?? '').toUpperCase(), copies,
    medal: t.key as FaceSpec['medal'],
    ribbon: { bold: c.type, rest: legend && c.type === 'РЕАКЦИЯ' ? RIBBON_LEGEND_JACK : t.when, t: t.t, td: t.td },
    big: c.big, text: c.text, flavor: c.flavor, price: { powder: c.cost > 0 ? c.cost : 0, soul: c.soul > 0 ? c.soul : 0 }, legend, sea: false, fitKey: deck + '|' + c.name,
  };
}

/** The face of a sea card (07-more). */
export function seaSpec(c: SeaCardInstance): FaceSpec {
  return {
    key: c.code, name: c.name, art: 'sea-' + c.key, frame: SEA.band, band: SEA.band, rim: SEA.rim, tint: SEA.tint,
    bandText: SEA_BAND, copies: 1, medal: 'sea', ribbon: { bold: c.when.toUpperCase(), rest: '', t: SEA.t, td: SEA.td },
    big: c.big, text: c.text, flavor: c.flavor, price: { powder: 0, soul: 0 }, legend: false, sea: true, fitKey: 'sea|' + c.name,
  };
}

// ——— text (kit.ts rich(), cards.ts typo()) ———
const esc = (s: unknown) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Short lines (big result, flavour): a dash does not start a line, a number stays with its word. */
export const typo = (t: string, words = true) => esc(words ? uiWords(t) : t).replace(/ (—|–) /g, '\u00a0$1 ').replace(/(\d) (?=[А-ЯЁа-яё])/g, '$1\u00a0');
/** Rule text → HTML: keeps <b> and <br/>, «2 Души» becomes the digit, a small flask and the teal word (print decision 0.4). */
export function rich(text: string, dark = true): string {
  const col = dark ? ON_GLASS.soul : '#0f6e64';
  const safe = uiWords(text).replace(/<br\s*\/?>/g, '\n').replace(/<(\/?)b>/g, '\u0001$1b\u0002').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\u0001/g, '<').replace(/\u0002/g, '>').replace(/\n/g, '<br>');
  return safe.replace(/(\d) (?=[А-ЯЁа-яё])/g, '$1\u00a0').replace(/ (—|–) /g, '\u00a0$1 ').replace(/(^|[ («>])([ВвКкСсУуОоИиАа]|[Нн][аеи]|[Оо]т|[Ии]з|[Пп]о|[Дд]о|[Зз]а|[Вв]о|[Кк]о|[Сс]о|[Оо]б) (?=[\dА-ЯЁа-яё«<])/g, '$1$2\u00a0').replace(/Это не Залп/g, 'Это\u00a0не\u00a0Залп')
    .replace(/(?:(\d+)\s+)?(?<![А-Яа-яЁё])(Душ[а-яё]*)/g, (_, n, w) => n ? `<span class="pc-nw">${n}\u00a0<img class="s-i" src="${flaskUrl}" alt=""><span class="s-w" style="color:${col}">${w}</span></span>` : `<span class="s-w" style="color:${col}">${w}</span>`);
}
const splitPlan = (text: string): [string, string] => { const [rule, plan = ''] = text.split(/<b>План:<\/b>/); return [rule.replace(/(<br\s*\/?>\s*)+$/, ''), plan.trim()]; };
/** Print's starting size of the name, pt. */
export const nameStart = (n: string, legend = false) => legend ? (n.length <= 10 ? 15.5 : n.length <= 14 ? 14.5 : 13.5) : n.length <= 10 ? 14 : n.length <= 14 ? 13 : 12;

// ——— pictures: portraits exported from print (scripts/card-portraits.ts) ———
const PICS = import.meta.glob<string>('../art/cards-portrait/*.webp', { eager: true, query: '?url', import: 'default' });
/** The sharp portrait and its smoked-glass layer (blurred, darkened, tinted like print's baked glass). */
export function portraitOf(key: string): { art?: string; glass?: string } {
  return { art: PICS[`../art/cards-portrait/${key}.webp`], glass: PICS[`../art/cards-portrait/${key}-g.webp`] };
}

// ——— the medal, the coin and the flask (icons.ts MEDAL_CSS: 44 mock-up px, one px = 0.21 mm) ———
const ROSE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><g stroke="#3a220e" stroke-linejoin="round"><circle cx="32" cy="32" r="23" fill="none" stroke-width="1.6"/><circle cx="32" cy="32" r="19.5" fill="none" stroke-width=".7" stroke-dasharray="1.2 2.2"/><path d="M32 12l4.4 15.6L32 32zM52 32l-15.6 4.4L32 32zM32 52l-4.4-15.6L32 32zM12 32l15.6-4.4L32 32z" fill="#2f8a96" stroke-width="1.1"/><path d="M32 12l-4.4 15.6L32 32zM52 32l-15.6-4.4L32 32zM32 52l4.4-15.6L32 32zM12 32l15.6 4.4L32 32z" fill="#f4e6c2" stroke-width="1.1"/><path d="M44.7 19.3l-7 8.3-1.3-1.3zM44.7 44.7l-8.3-7 1.3-1.3zM19.3 44.7l7-8.3 1.3 1.3zM19.3 19.3l8.3 7-1.3 1.3z" fill="#b8893a" stroke-width=".8"/><circle cx="32" cy="32" r="2.6" fill="#e2b75c" stroke-width="1"/><path d="M32 4.5l2.2 5h-4.4z" fill="#8e2420" stroke-width=".8"/></g></svg>`;
const ROSE_URI = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(ROSE);

const medalHtml = (s: FaceSpec) => {
  const v = s.medal === 'sea' ? SEA : Object.values(TYPE).find((t) => t.key === s.medal)!;
  const src = s.medal === 'sea' ? ROSE_URI : TYPE_ICON[s.medal];
  return `<span class="pc-ic pc-medal"><span class="m2" style="--t:${v.t};--td:${v.td};--tl:${v.tl}"><img src="${src}" alt=""></span></span>`;
};
const coinHtml = (n: number, cls: string) => `<span class="pc-ic ${cls}"><span class="p2"><b>${n}</b></span></span>`;
const flaskHtml = (n: number, cls: string) => `<span class="pc-ic pc-fl ${cls}"><span class="s-tok2"><img src="${flaskUrl}" alt=""><b>${n}</b></span></span>`;

/** The ship's band at the bottom: the picture fades into the band colour over its top 26 % (12 flat strips, as print). */
const BAND_FADE = (() => {
  const n = 12, ramp = FACE.band.h * 0.26, h = FACE.band.h;
  let r = '';
  for (let k = 1; k <= n; k++) { const y = Math.round((k - 1) / n * ramp * 1000) / 1000; r += `<rect x="0" y="${y}" width="${CARD.w}" height="${Math.round((h - y) * 1000) / 1000}" style="fill:var(--band)"${k < n ? ` fill-opacity="${Math.round(1000 / (n - k + 1)) / 1000}"` : ''}/>`; }
  return `<svg class="bf" viewBox="0 0 ${CARD.w} ${h}" preserveAspectRatio="none" aria-hidden="true">${r}</svg>`;
})();
const LG = FACE.legend, LF = LEGEND.frame;
const LEGEND_FRAME_SVG = (() => {
  const W = CARD.w, H = CARD.h, F = LG.frame, o = F * .45, r = .9, i = F;
  const rail = `M${o + r} ${o}H${W - o - r}A${r} ${r} 0 0 0 ${W - o} ${o + r}V${H - o - r}A${r} ${r} 0 0 0 ${W - o - r} ${H - o}H${o + r}A${r} ${r} 0 0 0 ${o} ${H - o - r}V${o + r}A${r} ${r} 0 0 0 ${o + r} ${o}Z`;
  const inner = `M${i} ${i + 1}Q${i} ${i} ${i + 1} ${i}H${W - i - 1}Q${W - i} ${i} ${W - i} ${i + 1}V${H - i - 1}Q${W - i} ${H - i} ${W - i - 1} ${H - i}H${i + 1}Q${i} ${H - i} ${i} ${H - i - 1}Z`;
  return `<svg class="lgf" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M0 0H${W}V${H}H0Z ${inner}" fill-rule="evenodd" fill="${LF.mid}"/>`
    + `<path d="${rail}" fill="none" stroke="${LF.deep}" stroke-width=".2"/>`
    + [[o, o], [W - o, o], [o, H - o], [W - o, H - o]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".3" fill="${LF.deep}"/>`).join('')
    + `<path d="${inner}" fill="none" stroke="${LF.line}" stroke-width=".25"/></svg>`;
})();
const legendBand = (col: string) => {
  const W = CARD.w, h = LG.band.top, f = '#17110b', id = 'pclb' + col.slice(1);
  return `<svg viewBox="0 0 ${W} ${h}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${lighten(f, .1)}"/><stop offset=".5" stop-color="${f}"/><stop offset="1" stop-color="${darken(f, .25)}"/></linearGradient></defs>`
    + `<rect width="${W}" height="${h}" fill="url(#${id})"/><rect width="${W}" height=".6" fill="${LF.mid}"/><rect y=".08" width="${W}" height=".2" fill="${LF.light}"/><rect y=".6" width="${W}" height=".22" fill="${LF.line}"/></svg>`;
};

interface PrintFit { name: number; wrap: boolean; tp: number; big: boolean; flavor: boolean; fvBreak: boolean; h: number }

export interface FaceOpts {
  mode: FaceMode;
  /** The hand: «План» instead of the type on the ribbon; a note instead of the big result (Game's noteOf). */
  plan?: boolean; note?: string;
  /** Extra classes on the root (e.g. the hand's hcard-* names stay on the parts for the tests and «только главное»). */
  cls?: string;
}

/** The whole face as HTML. The root is `.pc` (a size container): give it a width, its height follows 63 : 88. */
export function faceHtml(s: FaceSpec, o: FaceOpts): string {
  const { art, glass } = portraitOf(s.art);
  const L = s.legend, full = o.mode === 'full', hand = o.mode === 'hand';
  const [rule, plan] = splitPlan(s.text);
  const fit = full ? (FITS as Record<string, PrintFit>)[s.fitKey] : undefined;
  const big = o.note ?? s.big;
  const ribbon = `<div class="rb" style="background:linear-gradient(${darken(s.ribbon.t, .18)},${s.ribbon.td})"><b>${esc(o.plan ? 'ПЛАН' : s.ribbon.bold)}</b>${!hand && s.ribbon.rest ? ' · ' + esc(s.ribbon.rest) : ''}</div>`;
  let price = '';
  if (!hand) {
    if (s.price.powder) price += coinHtml(s.price.powder, 'pc-price');
    if (s.price.soul) price += flaskHtml(s.price.soul, `pc-price${s.price.powder ? ' pc-price2' : ''}`);
    if (!L && s.price.powder) price += coinHtml(s.price.powder, 'pc-ixp');
    else if (!L && s.price.soul) price += flaskHtml(s.price.soul, 'pc-ixp');
  } else if (!L) {
    if (s.price.powder) price = coinHtml(s.price.powder, 'pc-ixp');
    else if (s.price.soul) price = flaskHtml(s.price.soul, 'pc-ixp');
  } else {
    // a Legend in the hand keeps its price at the top right (it has no medal index)
    if (s.price.soul) price = flaskHtml(s.price.soul, 'pc-ixp pc-ixp-lg'); else if (s.price.powder) price = coinHtml(s.price.powder, 'pc-ixp pc-ixp-lg');
  }
  const band = L
    ? `<div class="bd">${legendBand(s.band)}<span>${esc(s.bandText)}</span></div>`
    : `<div class="bd">${BAND_FADE}<span>${esc(s.bandText)}</span>${full && s.copies > 1 ? `<i>×${s.copies}</i>` : ''}</div>`;
  const nameCls = 'nm';
  const tp = fit ? ` style="--pt:${fit.tp}"` : '';
  const text = o.mode !== 'full' ? '' : `<div class="tx"${tp}>${rich(rule, !L)}</div>${plan && full ? `<div class="pl"${tp}><span>ПЛАН</span><div>${rich(plan, !L)}</div></div>` : ''}`;
  // print's own fitting decision for this face (tools/print/cards.ts fitFaces, read from the print HTML): the same sizes,
  // the same plate height; fitFace() checks it and fits anew only if the game's text no longer fits
  const flavor = full && s.flavor && (!fit || fit.flavor) ? `<div class="fv">${fit?.fvBreak ? typo(s.flavor, false).replace(/([.!?…]) /, '$1<br>') : typo(s.flavor, false)}</div>` : '';
  const style = `--frame:${s.frame};--band:${s.band};--rim:${s.rim};--tint:${s.tint}${glass ? `;--glass:url(&quot;${glass}&quot;)` : ''}`;
  return `<div class="pc pc-${o.mode}${L ? ' lgd' : ''}${s.sea ? ' pc-sea' : ''}${art ? '' : ' no-art'}${o.cls ? ' ' + o.cls : ''}" data-pc="${esc(s.key)}"${fit ? ' data-fit="print"' : ''} style="${style}"><div class="pc-in">`
    + (art ? `<img class="art" src="${art}" alt="" decoding="async" draggable="false">` : `<span class="art plain"></span>`)
    + band
    + `<div class="gl"${fit ? ` style="height:calc(${fit.h}*var(--mm))"` : ''}><div class="${nameCls}${fit?.wrap ? ' wrap' : ''}" style="--pt:${fit?.name ?? nameStart(s.name, L)}">${esc(s.name)}</div><div class="vr"></div>${ribbon}${big && (!fit || fit.big) ? `<div class="bg">${typo(big)}</div>` : ''}${text}${flavor}</div>`
    + (L ? LEGEND_FRAME_SVG : `<div class="fr"></div>`)
    + medalHtml(s) + price
    + `</div></div>`;
}

/**
 * The fitting pass of print (cards.ts fitFaces, the body of its page.evaluate): the name shrinks to one line (to 11 pt, then
 * wraps); the flavour goes first, then the text shrinks to 7.5 pt, the big result goes last — until the glass is no higher
 * than 40 mm from the card's top. Runs on a laid-out `.pc.pc-full` in the browser.
 */
export function fitFace(root: HTMLElement): void {
  const cd = root.matches('.pc') ? root : root.querySelector<HTMLElement>('.pc');
  if (!cd || !cd.classList.contains('pc-full')) return;
  const MM = cd.getBoundingClientRect().width / CARD.w;
  if (!(MM > 0)) return;
  if (cd.dataset.fit === 'print') {
    const g = cd.querySelector<HTMLElement>('.gl')!;
    if (g.scrollHeight <= g.clientHeight + 1 && [...g.querySelectorAll<HTMLElement>('.nm:not(.wrap)')].every((n) => n.scrollWidth <= n.clientWidth + .5)) return;
    // the game's text differs from print's: fit it the print way
    g.style.height = ''; cd.dataset.fit = '';
  }
  const maxH = CARD.h - FACE.glass.minTop - (cd.classList.contains('lgd') ? FACE.legend.glass.bottom : FACE.glass.bottom);
  const gl = cd.querySelector<HTMLElement>('.gl')!, nm = gl.querySelector<HTMLElement>('.nm')!, tx = gl.querySelector<HTMLElement>('.tx'), pl = gl.querySelector<HTMLElement>('.pl');
  const bg = gl.querySelector<HTMLElement>('.bg'), fv = gl.querySelector<HTMLElement>('.fv');
  gl.style.maxHeight = 'none';
  let name = parseFloat(nm.style.getPropertyValue('--pt')) || 14;
  nm.classList.remove('wrap');
  for (;;) { nm.style.setProperty('--pt', String(name)); if (nm.scrollWidth <= nm.clientWidth + .5) break; if (name <= 11) { nm.classList.add('wrap'); break; } name = Math.max(11, name - (name > 12 ? 1 : .5)); }
  const steps: [number, boolean, boolean][] = [[9, true, true], [8.5, true, true], [8, true, true], [9, true, false], [8.5, true, false], [8, true, false], [7.5, true, false], [7.5, false, false]];
  let st = steps[0];
  for (st of steps) {
    tx?.style.setProperty('--pt', String(st[0])); pl?.style.setProperty('--pt', String(st[0]));
    if (bg) bg.style.display = st[1] ? '' : 'none'; if (fv) fv.style.display = st[2] ? '' : 'none';
    if (gl.getBoundingClientRect().height <= maxH * MM + .5) break;
  }
  if (fv && st[2] && /[.!?…] /.test(fv.textContent || '')) {
    const h0 = fv.getBoundingClientRect().height, old = fv.innerHTML;
    fv.innerHTML = old.replace(/([.!?…]) /, '$1<br>');
    if (fv.getBoundingClientRect().height > h0 + .5) fv.innerHTML = old;
  }
  cd.dataset.fit = gl.getBoundingClientRect().height > maxH * MM + 1 ? 'over' : 'ok';
  gl.style.maxHeight = '';
}

/** A card instance or a sea card by its code: the face spec. */
export function specOf(data: GameData, card: CardInstance | SeaCardInstance): FaceSpec {
  return 'type' in card ? cardSpec(data, card) : seaSpec(card);
}
