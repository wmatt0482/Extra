// Render tools/assets/preview.html in headless Chrome and save the sheet as a PNG / JPEG.
// Needs playwright (any install: set ZH_PLAYWRIGHT to its package directory if it is not resolvable) and Chrome.
// Usage: node tools/assets/render-preview.mjs <out.jpg> "kind=models&only=barrel_01,hydrant_01"
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ROOT } from './lib.mjs';

const [out, query = 'kind=models'] = process.argv.slice(2);
if (!out) { console.error('usage: render-preview.mjs <out.jpg|png> [query]'); process.exit(2); }
const req = createRequire(process.env.ZH_PLAYWRIGHT ? path.join(process.env.ZH_PLAYWRIGHT, 'package.json') : import.meta.url);
const { chromium } = req('playwright');

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.hdr': 'application/octet-stream', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http.createServer((q, s) => {
  const file = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { s.writeHead(404); s.end(); return; }
  s.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(s);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const browser = await chromium.launch({ channel: process.env.ZH_CHROME_CHANNEL || 'chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[page ${m.type()}] ${m.text().slice(0, 300)}`); });
  page.on('pageerror', (e) => console.log('[page error]', e.message));
  await page.goto(`http://127.0.0.1:${port}/tools/assets/preview.html?${query}`);
  await page.waitForFunction('window.__done === true', null, { timeout: 600000 });
  const errors = await page.evaluate('window.__errors');
  if (errors.length) console.log('errors:\n  ' + errors.join('\n  '));
  const data = await page.evaluate((jpeg) => document.getElementById('sheet').toDataURL(jpeg ? 'image/jpeg' : 'image/png', 0.9), /\.jpe?g$/.test(out));
  fs.writeFileSync(out, Buffer.from(data.split(',')[1], 'base64'));
  console.log(`wrote ${out}${errors.length ? ` (${errors.length} errors)` : ''}`);
  process.exitCode = errors.length ? 1 : 0;
} finally { await browser.close(); server.close(); }
