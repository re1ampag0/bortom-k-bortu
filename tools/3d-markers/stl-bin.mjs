// Rewrites ASCII STL files as binary STL (≈5× smaller; every slicer reads both). Usage: node stl-bin.mjs file.stl …
import fs from 'node:fs';
for (const f of process.argv.slice(2)) {
  const s = fs.readFileSync(f, 'latin1');
  if (!s.startsWith('solid')) continue;              // already binary
  const v = [...s.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map(m => [+m[1], +m[2], +m[3]]);
  const n = v.length / 3, b = Buffer.alloc(84 + n * 50);
  b.write('binary STL from OpenSCAD', 0, 'latin1'); b.writeUInt32LE(n, 80);
  for (let i = 0; i < n; i++) {
    const [a, c, d] = [v[3 * i], v[3 * i + 1], v[3 * i + 2]], o = 84 + i * 50;
    const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const nn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...nn) || 1;
    [...nn.map(x => x / l), ...a, ...c, ...d].forEach((x, k) => b.writeFloatLE(x, o + 4 * k));
  }
  fs.writeFileSync(f, b);
}
