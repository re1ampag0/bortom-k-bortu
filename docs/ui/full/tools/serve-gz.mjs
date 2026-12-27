// A static server with gzip, like GitHub Pages, for speed checks: node docs/ui/full/tools/serve-gz.mjs [port=8766] (repo root)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
const ROOT = process.cwd(), PORT = +(process.argv[2] || 8766);
const T = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png' };
http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  const ext = path.extname(f), type = T[ext] || 'application/octet-stream', body = fs.readFileSync(f);
  if (/text|javascript|json|svg/.test(type) && /gzip/.test(q.headers['accept-encoding'] || '')) { r.writeHead(200, { 'content-type': type, 'content-encoding': 'gzip' }); return r.end(zlib.gzipSync(body)); }
  r.writeHead(200, { 'content-type': type }); r.end(body);
}).listen(PORT, '127.0.0.1', () => console.log('serving', ROOT, 'on', PORT));
