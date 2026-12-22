/* Local preview server: same routing as the live site (/<code> -> index.html). node scripts/serve.mjs [port] */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib.mjs';
const SITE = path.join(ROOT, 'site');
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.js': 'text/javascript' };
export function start(port = 8787) {
  return new Promise((res) => {
    const srv = http.createServer((req, rsp) => {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      let f = path.join(SITE, path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
      if (!f.startsWith(SITE)) { rsp.writeHead(403); return rsp.end(); }
      if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = /^\/[a-z0-9]{6,20}\/?$/.test(p) || p === '/' ? path.join(SITE, 'index.html') : null;
      if (!f) { rsp.writeHead(404); return rsp.end('Not found'); }
      const type = TYPES[path.extname(f)] || 'application/octet-stream', size = fs.statSync(f).size;
      const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
      if (m) {   // Safari won't play video without byte ranges
        const a = m[1] ? +m[1] : size - +m[2], b = m[1] && m[2] ? +m[2] : size - 1;
        rsp.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${a}-${b}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': b - a + 1, 'Cache-Control': 'no-store' });
        return fs.createReadStream(f, { start: a, end: b }).pipe(rsp);
      }
      rsp.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' });
      fs.createReadStream(f).pipe(rsp);
    }).listen(port, () => res(srv));
  });
}
if (import.meta.url === `file://${process.argv[1]}`) { const port = Number(process.argv[2]) || 8787; await start(port); console.log('http://localhost:' + port); }
