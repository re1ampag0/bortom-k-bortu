// Builds PDFs of the deliverables through Chromium (Playwright page.pdf).
// Usage: node docs/deliverables/build-pdf.mjs otchet-testirovaniya [pokaz-yanvar ...]
// Each name is a Markdown file next to this script; the PDF lands next to it.
// The Markdown subset: # headings, paragraphs, - lists (with [ ] boxes), 1. lists, | tables |, ``` blocks, **bold**, `code`,
// [links](file.md) (printed as their text).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s) =>
  esc(s)
    .replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/ (%|пункт)/g, '&nbsp;$1')
    .replace(/\[(заполнить[^\]]*|после окна[^\]]*|уточнить[^\]]*)\]/g, '<span class="todo">[$1]</span>');

function toHtml(md) {
  const lines = md.split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith('```')) {
      const block = [];
      for (i++; i < lines.length && !lines[i].startsWith('```'); i++) block.push(lines[i]);
      out.push(`<pre>${esc(block.join('\n'))}</pre>`);
      i++;
    } else if (/^#{1,3} /.test(line)) {
      const n = line.match(/^#+/)[0].length;
      out.push(`<h${n}>${inline(line.slice(n + 1))}</h${n}>`);
      i++;
    } else if (line.startsWith('|')) {
      const rows = [];
      for (; i < lines.length && lines[i].startsWith('|'); i++) rows.push(lines[i]);
      const cells = (r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const body = rows.slice(2).map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`);
      out.push(`<table><thead><tr>${cells(rows[0]).map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body.join('')}</tbody></table>`);
    } else if (/^\s*- /.test(line)) {
      const items = [];
      for (; i < lines.length && /^\s*- /.test(lines[i]); i++) {
        const text = lines[i].replace(/^\s*- /, '');
        const nested = /^\s{2,}- /.test(lines[i]) ? ' class="sub"' : '';
        items.push(`<li${nested}>${inline(text.replace(/^\[ \] /, '☐ '))}</li>`);
      }
      out.push(`<ul>${items.join('')}</ul>`);
    } else if (/^\d+\. /.test(line)) {
      const items = [];
      for (; i < lines.length && /^\d+\. /.test(lines[i]); i++) items.push(`<li>${inline(lines[i].replace(/^\d+\. /, ''))}</li>`);
      out.push(`<ol>${items.join('')}</ol>`);
    } else if (line.trim() === '') {
      i++;
    } else {
      const para = [];
      for (; i < lines.length && lines[i].trim() !== '' && !/^(#|\||- |```|\d+\. )/.test(lines[i]); i++) para.push(lines[i]);
      out.push(`<p>${inline(para.join(' '))}</p>`);
    }
  }
  return out.join('\n');
}

const css = `
@page { size: A4; margin: 10mm 12mm; }
body { font-family: 'Noto Sans', 'DejaVu Sans', Arial, sans-serif; font-size: 9.1pt; line-height: 1.28; color: #1d1b18; margin: 0; }
h1 { font-size: 15pt; margin: 0 0 3pt; color: #6b2414; }
h2 { font-size: 11pt; margin: 8pt 0 3pt; color: #6b2414; border-bottom: 1px solid #d9c9a8; padding-bottom: 1pt; }
h3 { font-size: 10pt; margin: 6pt 0 2pt; }
p { margin: 2pt 0 3pt; }
ul, ol { margin: 2pt 0 3pt; padding-left: 14pt; }
li { margin: 0 0 1pt; }
li.sub { margin-left: 12pt; }
table { border-collapse: collapse; width: 100%; margin: 3pt 0 4pt; }
th, td { border: 1px solid #cdbd9c; padding: 1.2pt 4pt; vertical-align: top; text-align: left; }
th { background: #f1e7d2; }
.form td:empty { height: 17pt; min-width: 22mm; } /* blank cells of fill-in forms (protokol-*) */
code { font-family: 'DejaVu Sans Mono', monospace; font-size: 8.6pt; }
pre { background: #f6f0e3; padding: 4pt 6pt; font-size: 8.6pt; }
.todo { background: #fff0a8; }
`;

const names = process.argv.slice(2);
if (names.length === 0) {
  console.error('Usage: node docs/deliverables/build-pdf.mjs <name> [name ...]');
  process.exit(1);
}
// In the cloud container the project's Playwright has no browser of its own: use the pre-installed one.
const preinstalled = '/opt/pw-browsers/chromium';
const executablePath = process.env.CHROMIUM_PATH ?? (existsSync(preinstalled) ? preinstalled : undefined);
const browser = await chromium.launch({ executablePath });
const page = await browser.newPage();
for (const name of names) {
  const md = readFileSync(join(here, `${name}.md`), 'utf8');
  const title = (md.match(/^# (.+)$/m) ?? [null, name])[1];
  await page.setContent(`<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style></head><body${name.startsWith('protokol') ? ' class="form"' : ''}>${toHtml(md)}</body></html>`);
  const pdf = await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });
  writeFileSync(join(here, `${name}.pdf`), pdf);
  console.log(`${name}.pdf: ${pdf.length} bytes`);
}
await browser.close();
