// The course pack (window Е, «PnP и правила» for the course table, 27.12): the files of the full set in one folder
// out/print/pnp/Bortom-k-bortu-PnP/ and one archive out/print/Bortom-k-bortu-PnP.zip — nothing is rendered again.
//   00-PROCHITAJ-PERVYM.txt — text/PnP-README.txt with the sheet counts filled in from the PDFs;
//   the printed files 00–08, the trial sheet, PECHAT.txt; zapas/ — 05a and all 05b (the calibration table names them).
// Not in it: vse.pdf (screen only), the samples, the test set.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { PDFDocument } from 'pdf-lib';
import { HERE, OUT, SAMPLES } from './kit';

export const PNP_NAME = 'Bortom-k-bortu-PnP';
const PNP_DIR = path.join(OUT, 'pnp');

/** The printed files: sheets of A4 = pages, or pages / 2 for the two-sided ones (00: pages 3–4 are one sheet). */
const FILES: { file: string; from?: string; paper: 'thick' | 'plain' | 'mixed'; two?: boolean }[] = [
  { file: '00-kak-pechatat.pdf', paper: 'mixed' },
  { file: '01-pravila.pdf', paper: 'plain' },
  { file: 'probnyj-list.pdf', from: SAMPLES, paper: 'thick', two: true },
  { file: '02-pamyatki.pdf', paper: 'thick' },
  { file: '03-planshety.pdf', paper: 'thick', two: true },
  { file: '04-tryumy-zhetony.pdf', paper: 'thick' },
  { file: '04b-skhema-boya.pdf', paper: 'thick' },
  { file: '05-karty.pdf', paper: 'thick', two: true },
  { file: '06-legendy.pdf', paper: 'thick', two: true },
  { file: '07-more.pdf', paper: 'thick', two: true },
  { file: '08-otchet.pdf', paper: 'plain' },
  { file: '09-proba.pdf', paper: 'thick' }
];
/** A4 in m² (210 × 297 mm) and the paper the course asked to estimate, g/m² */
const A4 = 0.21 * 0.297, GSM = 200;

const pages = async (file: string) => (await PDFDocument.load(fs.readFileSync(file), { updateMetadata: false })).getPageCount();

/** Writes the folder and the zip from the PDFs in out/print; returns the sheet counts. */
export async function buildPnp(): Promise<{ all: number; thick: number; plain: number; zip: string | null }> {
  const dir = path.join(PNP_DIR, PNP_NAME);
  fs.rmSync(PNP_DIR, { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, 'zapas'), { recursive: true });
  let thick = 0, plain = 0, rules = 0;
  for (const f of FILES) {
    const src = path.join(f.from ?? OUT, f.file);
    if (!fs.existsSync(src)) throw new Error(`pnp: ${f.file} is not built (the full build writes it)`);
    const n = await pages(src);
    if (f.file.startsWith('01-')) rules = n;
    if (f.paper === 'mixed') { thick += 1; plain += n - 2; } // 00: the calibration sheet (pages 3–4) on the card paper
    else if (f.paper === 'thick') thick += f.two ? n / 2 : f.file.startsWith('02-') ? (n - 1) / 2 + 1 : n;
    else plain += n;
    fs.copyFileSync(src, path.join(dir, f.file));
  }
  for (const f of fs.readdirSync(OUT).filter(f => /^05a-lica\.pdf$|^05b-rubashki(-.+)?\.pdf$/.test(f)).sort()) fs.copyFileSync(path.join(OUT, f), path.join(dir, 'zapas', f));
  fs.copyFileSync(path.join(OUT, 'PECHAT.txt'), path.join(dir, 'PECHAT.txt'));
  const vals: Record<string, number> = { all: thick + plain, thick, plain, rules, grams: Math.round(thick * A4 * GSM / 10) * 10 };
  const text = fs.readFileSync(path.join(HERE, 'text/PnP-README.txt'), 'utf8').replace(/\{(\w+)\}/g, (m, k: string) => k in vals ? String(vals[k]) : m);
  if (/\{\w+\}/.test(text)) throw new Error('PnP-README.txt: a placeholder without a value');
  fs.writeFileSync(path.join(dir, '00-PROCHITAJ-PERVYM.txt'), text.replace(/\n/g, '\r\n')); // CRLF: Windows Notepad
  // the archive: stored, not compressed (PDF and JPEG inside do not shrink); no zip on the machine — the folder only
  const zip = path.join(OUT, PNP_NAME + '.zip');
  fs.rmSync(zip, { force: true });
  try { execFileSync('zip', ['-r', '-0', '-q', zip, PNP_NAME], { cwd: PNP_DIR }); } catch { return { all: thick + plain, thick, plain, zip: null }; }
  return { all: thick + plain, thick, plain, zip };
}
