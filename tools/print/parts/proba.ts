// 09 — the trial sheet for the print shop (docs/tasks/pechat.md, step 3): one A4, one side, printed before the whole
// set to check the scale and the colour. Four cards exactly as on the deck sheets (one of each deck: a card with a new
// picture first, else the deck's darkest one), two 50 mm rulers, the track markers of sheet 04 and colour patches.
import fs from 'node:fs';
import path from 'node:path';
import { HERE, data, esc, mm, type Ctx, type Part } from '../kit';
import { A4, CARD, DECKS, deckSheets, type Item } from '../layout';
import { DECK_BAND, DECK_NAME, TYPE, type DeckCode } from '../colors';
import { CARD_CSS, itemFace } from '../cards';
import { findNewArt } from '../art-new';
import { defaultMode, kitFor } from './cards';
import { TOKENS_CSS, markerBlock } from './tokens';

const TXT = JSON.parse(fs.readFileSync(path.join(HERE, 'text/proba.json'), 'utf8')) as {
  file: string; title: string; lead: string; ruler: string; cards: string; markers: string; colors: string; steps: string; check: string[];
};
type CardItem = Extract<Item, { kind: 'card' }>;
const GAP = { x: 10, y: 5 }, X0 = (A4.w - 2 * CARD.w - GAP.x) / 2, Y0 = 25, BOTTOM = Y0 + 2 * CARD.h + GAP.y;
const RULER = 50, INK = '#2a1c0c';

/** One card of each deck: the first with a new picture, else the darkest picture (the hardest one to print). */
export function probaCards(dark: (key: string) => number, fresh: Set<string>): CardItem[] {
  const all = deckSheets(data).flatMap(sh => sh.items).filter((it): it is CardItem => it.kind === 'card');
  return DECKS.map(deck => {
    const mine = all.filter(it => it.deck === deck), key = (it: CardItem) => `${it.deck}|${it.card.name}`;
    return mine.find(it => fresh.has(it.card.name)) ?? mine.reduce((a, b) => dark(key(b)) > dark(key(a)) ? b : a);
  });
}

const words = (x: number, y: number, w: number, s: string, size = 8, extra = '') =>
  `<div style="position:absolute;left:${mm(x)};top:${mm(y)};width:${mm(w)};font:500 ${size}pt/1.25 'Alegreya Sans',sans-serif;color:${INK};${extra}">${s}</div>`;
const bold = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b style="font-weight:800">$1</b>');

/** A 50 mm ruler with millimetre ticks: from (x, y) to the right, or down (vertical). */
function ruler(x: number, y: number, vertical = false): string {
  let d = `M0 0H${RULER}`;
  for (let i = 0; i <= RULER; i++) d += `M${i} 0V${i % 10 === 0 ? 3.4 : i % 5 === 0 ? 2.4 : 1.5}`;
  const turn = vertical ? `translate(${x} ${y}) rotate(90) scale(1 -1)` : `translate(${x} ${y})`;
  return `<g transform="${turn}"><path d="${d}" stroke="${INK}" stroke-width=".18" fill="none"/></g>`;
}

/** Cut marks outside the four corners of a card. */
const corners = (x: number, y: number) => [[x, y, -1, -1], [x + CARD.w, y, 1, -1], [x, y + CARD.h, -1, 1], [x + CARD.w, y + CARD.h, 1, 1]]
  .map(([px, py, sx, sy]) => `<path d="M${px + sx * .8} ${py}h${sx * 3}M${px} ${py + sy * .8}v${sy * 2}" stroke="#777" stroke-width=".2" fill="none"/>`).join('');

export async function build(ctx: Ctx): Promise<Part[]> {
  const kit = await kitFor(ctx, defaultMode(ctx));
  const fresh = new Set(ctx.opts.noArt ? [] : findNewArt().keys());
  const cards = probaCards(k => kit.art.get(k)!.dark, fresh);
  const at = (i: number) => ({ x: X0 + (i % 2) * (CARD.w + GAP.x), y: Y0 + Math.floor(i / 2) * (CARD.h + GAP.y) });

  let svg = '', html = '';
  cards.forEach((it, i) => { const p = at(i); html += itemFace(ctx, kit, it, `left:${mm(p.x)};top:${mm(p.y)};`); svg += corners(p.x, p.y); });
  html += words(15, 8, 180, esc(TXT.title), 16, "font:800 16pt/1.1 'Alegreya SC',serif;text-align:center")
    + words(20, 15.5, 170, bold(TXT.lead), 8.5, 'text-align:center');
  // the rulers: across under the cards, down in the left margin
  const ry = BOTTOM + 5;
  svg += ruler(X0, ry) + ruler(14, Y0, true);
  html += words(X0, ry + 3.8, RULER, esc(TXT.ruler), 8, 'text-align:center')
    + words(5, Y0 + RULER + 1.5, 18, esc(TXT.ruler), 8, 'text-align:center')
    + words(X0 + RULER + 6, ry - 0.5, 2 * CARD.w + GAP.x - RULER - 6, esc(TXT.cards), 8);
  // the track markers of sheet 04 (their grid is 9 wide, 2 high)
  const my = ry + 14;
  html += words(10, my - 7, 190, esc(TXT.markers), 8, 'text-align:center') + await markerBlock(ctx, (A4.w - 9 * 11) / 2, my);
  // colour patches: the four ships, the four card types, the grey steps
  const py = my + 33, w = 12, gap = 1.2;
  const patches: [string, string][] = [
    ...DECKS.map((d: DeckCode): [string, string] => [DECK_BAND[d], d]),
    ...Object.values(TYPE).filter(t => t.key !== 'sea').map((t): [string, string] => [t.t, '']),
    ...['#ffffff', '#bfbfbf', '#808080', '#404040', '#000000'].map((c): [string, string] => [c, ''])
  ];
  const span = patches.length * w + (patches.length - 1) * gap + 8, px = (A4.w - span) / 2;
  patches.forEach(([c], i) => { svg += `<rect x="${px + i * (w + gap) + (i >= 4 ? 4 : 0) + (i >= 8 ? 4 : 0)}" y="${py}" width="${w}" height="8" fill="${c}" stroke="#777" stroke-width=".2"/>`; });
  html += words(10, py - 4.5, 190, esc(TXT.colors), 8, 'text-align:center')
    + words(px, py + 9, 4 * w + 3 * gap, DECKS.map(d => esc(d)).join(' · ') + ' — ' + esc(DECKS.map(d => DECK_NAME[d].split(' ')[0]).join(', ')), 6.5, 'text-align:center')
    + words(px + 8 * (w + gap) + 8, py + 9, 5 * w + 4 * gap, esc(TXT.steps), 6.5, 'text-align:center');
  html += words(20, py + 13.5, 170, TXT.check.map((l, i) => `${i + 1}. ${esc(l)}`).join('<br>'), 8.5);

  return [{ file: '09-proba', title: TXT.file, css: CARD_CSS + TOKENS_CSS, pages: [{ html: html + `<svg style="position:absolute;left:0;top:0;width:${mm(A4.w)};height:${mm(A4.h)}" viewBox="0 0 ${A4.w} ${A4.h}">${svg}</svg>` }] }];
}
