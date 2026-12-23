#!/usr/bin/env node
// ROBOTS batch screenshots: one headless browser, many shots (tools/shot.cjs starts a browser per shot).
//   node tools/robots-shots.cjs --url "http://localhost:8700/dev/robots.html?ui=0" --out /tmp/shots --shots shots.json [--w 1280 --h 720] [--pre "js"]
// shots.json: [{ "name": "lineup", "eval": "__robots.state('idle')", "cam": "0,1.65,4,0,0", "orbit": "tx,ty,tz,dist,yaw,pitch", "advance": 1.5 }]
// Per shot: eval (async, G and R = window.__robots in scope), camera, advance (synchronous simulation), freeze, capture.
// Prints console errors, each eval result, and render stats.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const args = {}; for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
(async () => {
  const shots = JSON.parse(fs.readFileSync(args.shots, 'utf8'));
  fs.mkdirSync(args.out, { recursive: true });
  await require('./mem.cjs')();
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: +(args.w || 1280), height: +(args.h || 720) }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /robots|THREE/.test(m.text()))) errors.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));
  page.on('requestfailed', (r) => { if (!/favicon/.test(r.url())) errors.push('[requestfailed] ' + r.url()); });
  page.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(`[http ${r.status()}] ${r.url()}`); });
  await page.goto(args.url, { waitUntil: 'load', timeout: 120000 });
  try { await page.waitForFunction(() => window.__ZH && window.__ZH.ready, null, { timeout: 180000 }); } catch { errors.push('[timeout] __ZH.ready never became true'); }
  const run = (code) => page.evaluate(`(async () => { const G = window.__ZH, R = window.__robots; const out = await (async () => { ${/\breturn\b/.test(code) ? code : 'return (' + code + ')'} })(); if (out === R || out === G) return 'ok'; try { return JSON.parse(JSON.stringify(out ?? null)); } catch { return typeof out; } })()`);
  const results = {};
  if (args.pre) { try { results.pre = await run(args.pre); } catch (e) { errors.push('[pre] ' + e.message); } }
  for (const s of shots) {
    try {
      await page.evaluate(() => window.__ZH.setMode?.('play'));
      if (s.eval) results[s.name] = await run(s.eval);
      if (s.cam) await page.evaluate((c) => { const [x, y, z, yaw, pitch] = c.split(',').map(Number); window.__ZH.cam(x, y, z, yaw || 0, pitch || 0); }, s.cam);
      if (s.orbit) await page.evaluate((c) => { const a = c.split(',').map(Number); window.__ZH.orbit(...a); }, s.orbit);
      if (s.advance) await page.evaluate((t) => window.__ZH.advance(+t), s.advance);
      if (s.after) results[s.name + ':after'] = await run(s.after);
      await page.evaluate(() => window.__ZH.setMode?.('paused'));
      await page.evaluate(() => new Promise((res) => { let i = 0; const f = () => (++i >= 3 ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }));
      if (!s.noshot) await page.screenshot({ path: path.join(args.out, s.name + '.png') });
    } catch (e) { errors.push(`[shot ${s.name}] ${e.message}`); }
  }
  const stats = await page.evaluate(() => { try { return window.__ZH.gfx.stats(); } catch { return null; } });
  console.log(JSON.stringify({ results, stats, errors }, null, 1));
  await browser.close();
  process.exit(errors.some((e) => /pageerror|timeout|\[shot|\[pre\]/.test(e)) ? 1 : 0);
})();
