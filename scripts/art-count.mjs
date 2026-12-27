#!/usr/bin/env node
// art-count: how detailed a drawing is — paths, gradients and weight of an SVG (or of SVG markup inside a .ts/.json file).
//
//   node scripts/art-count.mjs src/ui/menus/art/Boat_pearl-asset-ship_pearl.svg
//   node scripts/art-count.mjs <before> <after>          # «до / после»: the after file must not have fewer paths or gradients
//   node scripts/art-count.mjs origin/main:src/ui/game/art/bigShips.ts src/ui/game/art/bigShips.ts
//
// A file name with «ref:path» (a colon after a git ref) is read with `git show`.
// Exit code 1 when the «after» file has fewer paths or gradients than the «before» one.

import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';

function read(spec) {
  if (existsSync(spec)) return readFileSync(spec, 'utf8');
  if (spec.includes(':')) return execFileSync('git', ['show', spec], { encoding: 'utf8', maxBuffer: 64 << 20 });
  throw new Error(`no file: ${spec}`);
}

export function count(text) {
  const n = (re) => (text.match(re) || []).length;
  return {
    bytes: Buffer.byteLength(text),
    gzip: gzipSync(text).length,
    path: n(/<path\b/g),
    shapes: n(/<(?:rect|circle|ellipse|line|polyline|polygon)\b/g),
    gradients: n(/<(?:linear|radial)Gradient\b/g),
    stops: n(/<stop\b/g),
    filters: n(/<filter\b/g),
    symbols: n(/<symbol\b/g),
    uses: n(/<use\b/g),
    // path data commands: a rough measure of how many curve points the drawing has
    pathPoints: (text.match(/\bd=\\?"[^"\\]*/g) || []).reduce((s, d) => s + (d.match(/[MLHVCSQTAZmlhvcsqtaz]/g) || []).length, 0),
  };
}

const files = process.argv.slice(2);
if (!files.length || files.length > 2) {
  console.log('usage: node scripts/art-count.mjs <file> [<after-file>]');
  process.exit(2);
}
const raster = files.filter((f) => /\.(webp|png|jpe?g|gif|avif)$/i.test(f));
if (raster.length) { console.log(`растр не считается (нужен SVG-исходник): ${raster.join(', ')}`); process.exit(2); }
const rows = files.map((f) => ({ f, c: count(read(f)) }));
const keys = Object.keys(rows[0].c);
const kb = (b) => (b / 1024).toFixed(1) + ' КБ';
const fmt = (k, v) => (k === 'bytes' || k === 'gzip' ? kb(v) : String(v));
if (rows.length === 1) {
  console.log(rows[0].f);
  for (const k of keys) console.log(`  ${k.padEnd(10)} ${fmt(k, rows[0].c[k])}`);
} else {
  const [a, b] = rows;
  console.log(`до:    ${a.f}\nпосле: ${b.f}`);
  console.log(`  ${'что'.padEnd(10)} ${'до'.padStart(10)} ${'после'.padStart(10)}  разница`);
  for (const k of keys) {
    const d = b.c[k] - a.c[k];
    const ds = k === 'bytes' || k === 'gzip' ? (d >= 0 ? '+' : '') + kb(d) : (d >= 0 ? '+' : '') + d;
    console.log(`  ${k.padEnd(10)} ${fmt(k, a.c[k]).padStart(10)} ${fmt(k, b.c[k]).padStart(10)}  ${ds}`);
  }
  const worse = ['path', 'gradients'].filter((k) => b.c[k] < a.c[k]);
  if (worse.length) { console.log(`ИТОГ: детализация упала (${worse.join(', ')} меньше, чем до)`); process.exit(1); }
  console.log('ИТОГ: path и градиентов не меньше, чем до');
}
