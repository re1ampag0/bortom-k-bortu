// New card pictures: a PNG in tools/print/art-new/ takes the place of the drawn scene of the card with that name.
// Only the picture changes — the frame, the glass, the text and the price are built as before (art.ts, cards.ts).
// The file is named after the card: its slug («yadra.png») or its Russian name («Ядра.png»), ART_SIZE pixels.
// One name is one drawing: the four «Ядра» of the four decks take the same file.
// A file that matches no card, or of another size or format, stops the build: an old picture must never go to print
// in silence in the place of a new one.
import fs from 'node:fs';
import path from 'node:path';
import { HERE, data } from './kit';
import { deckSheets, legendSheets, seaSheets, slug } from './layout';

export const ART_NEW_DIR = path.join(HERE, 'art-new');
export const ART_SIZE = { w: 1200, h: 1680 };

/** Every card name of the set, in print order: one drawing each. */
export function drawingNames(): string[] {
  const names = new Set<string>();
  for (const sh of [...deckSheets(data), ...legendSheets(data), ...seaSheets(data)])
    for (const it of sh.items) if (it.kind === 'card' || it.kind === 'legend' || it.kind === 'sea') names.add(it.card.name);
  return [...names];
}

/** The pixel size of a PNG from its header; null — not a PNG. */
function pngSize(file: string): { w: number; h: number } | null {
  const b = Buffer.alloc(24), fd = fs.openSync(file, 'r');
  try { fs.readSync(fd, b, 0, 24, 0); } finally { fs.closeSync(fd); }
  if (b.toString('latin1', 1, 4) !== 'PNG' || b.toString('latin1', 12, 16) !== 'IHDR') return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

/** Card name → the new picture's file. Throws on a file that cannot be used (all of them in one message). */
export function findNewArt(dir = ART_NEW_DIR, names = drawingNames()): Map<string, string> {
  const found = new Map<string, string>(), errors: string[] = [];
  if (!fs.existsSync(dir)) return found;
  const bySlug = new Map(names.map(n => [slug(n), n]));
  for (const f of fs.readdirSync(dir).sort()) {
    if (f.startsWith('.') || /\.(md|txt)$/i.test(f)) continue;
    if (!/\.png$/i.test(f)) { errors.push(`${f}: нужен PNG`); continue; }
    // macOS keeps «й» and «ё» as two code points; NFC puts them together before the name is compared
    const name = bySlug.get(slug(f.slice(0, -4).normalize('NFC'))), full = path.join(dir, f);
    if (!name) { errors.push(`${f}: нет карты с таким именем (список имён — tools/print/art-new/README.md)`); continue; }
    if (found.has(name)) { errors.push(`${f}: для карты «${name}» уже есть файл ${path.basename(found.get(name)!)}`); continue; }
    const s = pngSize(full);
    if (!s) { errors.push(`${f}: файл не читается как PNG`); continue; }
    if (s.w !== ART_SIZE.w || s.h !== ART_SIZE.h) { errors.push(`${f}: размер ${s.w}×${s.h}, нужен ${ART_SIZE.w}×${ART_SIZE.h}`); continue; }
    found.set(name, full);
  }
  if (errors.length) throw new Error(`Новые рисунки (tools/print/art-new):\n  ${errors.join('\n  ')}`);
  return found;
}

/** The picture as a full-card scene (the 200 × 280 box of the drawn scenes, the same 5 : 7). */
export const newArtSvg = (file: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 280"><image x="0" y="0" width="200" height="280" preserveAspectRatio="none" href="data:image/png;base64,${fs.readFileSync(file).toString('base64')}"/></svg>`;

/** «Новых рисунков N из M» and which ones; also into report/print/art-new.json. */
export function newArtReport(root: string): string {
  const names = drawingNames(), found = findNewArt(ART_NEW_DIR, names);
  const fresh = names.filter(n => found.has(n)), old = names.filter(n => !found.has(n));
  fs.mkdirSync(path.join(root, 'report/print'), { recursive: true });
  fs.writeFileSync(path.join(root, 'report/print/art-new.json'), JSON.stringify({ total: names.length, fresh, old }, null, 1) + '\n');
  return `новых рисунков: ${fresh.length} из ${names.length}${fresh.length ? ' — ' + fresh.join(', ') : ''}`;
}
