// «Новый бой», public/novyy-boy/: puts the rules of this repository into it. The page plays by src/engine and
// data/game-data.json and shows RULES-PLAYER.md, bundled into public/novyy-boy/dvig.<hash>.js. The rest of the page
// (more.<hash>.js, boy.<hash>.js, dannye, shadery, stil) stays as it is; after an edit by hand the script gives the file its new hash,
// so browsers do not keep the old one.
//   npm run novyy           — after a change of src/engine, data/game-data.json, RULES-PLAYER.md or of the page itself
//   npm run novyy -- --check — only tells whether the page is up to date (tests/novyy-boy.test.ts does the same)
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sha = (x) => createHash('sha256').update(x).digest('hex');

const ENTRY = `
export {applyAction,createGame} from './src/engine/engine.ts';
export * as H from './src/engine/hints.ts';
export {describe,rewind} from './src/engine/log.ts';
export {revealsInfo,makeRecord,replay} from './src/engine/match.ts';
export {choiceFor,targetKind} from './src/engine/cards.ts';
export {volleyTerms,volleyDamage} from './src/engine/volley.ts';
export {regroupRefusal,regroupPrice} from './src/engine/turn.ts';
export {legalReactions} from './src/engine/reactions.ts';
export {createRng} from './src/engine/rng.ts';
export {botTurn,botAnswer,newBotMemory} from './src/engine/ai/bot.ts';
export {burnReminder,lastPowderWarning,reactionFate} from './src/engine/comfort.ts';
export {cardByCode,seaCardByCode,shipData,seatShip,seatsOf,aliveShips,teamShips,allyOf,otherSide,seaKey,planFx,RuleError,namedShip} from './src/engine/state.ts';
export {deckCards,legendCards,seaCards,loadGameData} from './src/engine/data.ts';
export {logText} from './src/ui/game/logText.ts';
import raw from './data/game-data.json';
import {loadGameData as load} from './src/engine/data.ts';
export const RAW=raw;
let d=null;export const data=()=>d||(d=load(raw));
`;

/** The rules for the player (RULES-PLAYER.md) as the sections of the window «Правила»: [{t: title, h: html, i: icon}]. */
function rules(md) {
  const ICONS = ['hourglass', 'flags', 'compass', 'hull', 'sea', 'wheel', 'powder', 'cards', 'volley', 'reaction', 'ui-swap', 'repair-2', 'fire', 'gerb-pearl', 'legend', 'wx-wind', 'sinking', 'medal', 'mugs', 'spyglass'];
  const text = (t) => t.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '$1').replace(/\s—\s/g, ': ');
  const row = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((x) => text(x.trim()));
  return md.split(/^## /m).slice(1).map((part, i) => {
    const [head, ...lines] = part.split('\n');
    let h = '';
    let k = 0;
    while (k < lines.length) {
      const l = lines[k].trim();
      if (!l || /^---/.test(l)) k++;
      else if (l[0] === '|') {
        const rows = [];
        while (k < lines.length && lines[k].trim()[0] === '|') rows.push(row(lines[k++]));
        h += `<table><tr>${rows[0].map((x) => `<th>${x}</th>`).join('')}</tr>${rows.slice(2).map((r) => `<tr>${r.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</table>`;
      } else if (l[0] === '>') {
        const q = [];
        while (k < lines.length && lines[k][0] === '>') q.push(lines[k++].replace(/^>\s*/, ''));
        h += `<blockquote>${text(q.join(' '))}</blockquote>`;
      } else if (/^#/.test(l)) {
        h += `<h4>${text(l.replace(/^#+\s*/, ''))}</h4>`;
        k++;
      } else if (/^([-*]|\d+\.)\s/.test(l)) {
        const tag = /^\d/.test(l) ? 'ol' : 'ul';
        h += `<${tag}>`;
        while (k < lines.length && /^([-*]|\d+\.)\s/.test(lines[k].trim())) h += `<li>${text(lines[k++].trim().replace(/^([-*]|\d+\.)\s/, ''))}</li>`;
        h += `</${tag}>`;
      } else {
        const p = [l];
        k++;
        while (k < lines.length && lines[k].trim() && !/^(#|>|\||[-*]\s|\d+\.\s)/.test(lines[k].trim())) p.push(lines[k++].trim());
        h += `<p>${text(p.join(' '))}</p>`;
      }
    }
    return { t: head.trim().replace(/^\d+\.\s*/, ''), h, i: ICONS[i] || 'book' };
  });
}

/** What the page must hold for this repository: the name and the text of dvig.<hash>.js and versiya.json. */
export async function bundleEngine(root = ROOT) {
  const json = readFileSync(join(root, 'data/game-data.json'), 'utf8').replace(/\r\n/g, '\n');
  const md = readFileSync(join(root, 'RULES-PLAYER.md'), 'utf8').replace(/\r\n/g, '\n');
  const out = await build({
    stdin: { contents: ENTRY, resolveDir: root, loader: 'ts' },
    bundle: true,
    format: 'iife',
    globalName: 'DVIG',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    charset: 'utf8',
    write: false,
    logLevel: 'warning',
    tsconfigRaw: '{}',
  });
  const text = `// The rules of the game, built by «npm run novyy» from src/engine, data/game-data.json and RULES-PLAYER.md. Do not edit.\n${out.outputFiles[0].text.trimEnd()}\nvar PRAVILA=${JSON.stringify(rules(md))};\n`;
  const hash = sha(text).slice(0, 10);
  return { file: `dvig.${hash}.js`, text, version: { dannye: sha(json), pravila: sha(md), dvizhok: hash } };
}

/** The own files of the page, each with the name its text asks for: [name now, right name]. */
const ownFiles = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const m = /^(more|boy|dannye|shadery|stil)\.[0-9a-f]+\.(js|css)$/.exec(f);
    return m ? [[f, `${m[1]}.${sha(readFileSync(join(dir, f), 'utf8').replace(/\r\n/g, '\n')).slice(0, 10)}.${m[2]}`]] : [];
  });

/** What is wrong with public/novyy-boy/ of this repository; empty — it is up to date. */
export async function check(root = ROOT) {
  const dir = join(root, 'public/novyy-boy');
  if (!existsSync(join(dir, 'index.html'))) return ['нет public/novyy-boy/index.html'];
  const want = await bundleEngine(root);
  const bad = [];
  const version = JSON.parse(readFileSync(join(dir, 'versiya.json'), 'utf8'));
  if (version.dannye !== want.version.dannye) bad.push('data/game-data.json новее, чем в public/novyy-boy');
  if (version.pravila !== want.version.pravila) bad.push('RULES-PLAYER.md новее, чем в public/novyy-boy');
  if (version.dvizhok !== want.version.dvizhok) bad.push('src/engine новее, чем в public/novyy-boy');
  if (!existsSync(join(dir, want.file)) || readFileSync(join(dir, want.file), 'utf8').replace(/\r\n/g, '\n') !== want.text) bad.push(`нет ${want.file} или он правлен руками`);
  if (!readFileSync(join(dir, 'index.html'), 'utf8').includes(want.file)) bad.push(`index.html не ссылается на ${want.file}`);
  for (const [now, right] of ownFiles(dir)) if (now !== right) bad.push(`${now} правлен, имя осталось прежним`);
  return bad;
}

/** Writes dvig.<hash>.js into public/novyy-boy/ and points index.html and versiya.json at it. */
export async function write(root = ROOT) {
  const dir = join(root, 'public/novyy-boy');
  const want = await bundleEngine(root);
  for (const f of readdirSync(dir)) if (/^dvig\.[0-9a-f]+\.js$/.test(f) && f !== want.file) rmSync(join(dir, f));
  writeFileSync(join(dir, want.file), want.text);
  const page = join(dir, 'index.html');
  let html = readFileSync(page, 'utf8').replace(/dvig\.[0-9a-f]+\.js/g, want.file);
  for (const [now, right] of ownFiles(dir)) {
    if (now === right) continue;
    renameSync(join(dir, now), join(dir, right));
    html = html.split(now).join(right);
  }
  writeFileSync(page, html);
  writeFileSync(join(dir, 'versiya.json'), `${JSON.stringify(want.version, null, 2)}\n`);
  return want.file;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--check')) {
    const bad = await check();
    if (bad.length) {
      console.error(`Новый бой отстал от правил:\n${bad.map((b) => `  ${b}`).join('\n')}\nПочинить: npm run novyy`);
      process.exit(1);
    }
    console.log('novyy: правила и данные те же, что в репозитории');
  } else console.log(`novyy: ${await write()}`);
}
