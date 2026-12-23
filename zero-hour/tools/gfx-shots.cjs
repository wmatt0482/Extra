#!/usr/bin/env node
// GFX batch screenshots: one browser, one page load, many cameras / times of day / quality levels.
//   node tools/gfx-shots.cjs --out <dir> [--url "<url>"] [--shots "name:x,y,z,yaw,pitch;..."] [--tod dusk,night,dawn]
//        [--q high,low] [--eval "js run before each shot"] [--frames 3] [--w 1280 --h 720] [--prefix name]
//        [--steps steps.json]   scripted sequence: [{ name, cam, tod, q, eval, advance, frames, shot }]
// Prints console errors and G.gfx.stats() per shot. Exit code 1 on page errors.
const { chromium } = require('playwright');
const path = require('path');
const args = {}; for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const url = args.url || 'http://localhost:8700/play.html?dev=1&arena=1&fly=1&vlock=1&gallery=1&only=mats';
const SETS = {
  street: 'streetE:262,1.7,1.5,-90,0;streetW:338,1.7,-1.5,90,2;streetMid:290,1.7,-1.5,-58,-3',
  board: 'board:300,2.6,25.5,180,-12;boardClose:286,2.0,27.2,180,-6',
  water: 'water:345,2.2,-4,-78,-6',
  arena: 'arena:0,1.7,30,0,0;arenaTower:14,2.2,34,-70,4',
};
const shots = (SETS[args.shots] || args.shots || Object.values(SETS).join(';')).split(';').filter(Boolean).map((s) => { const [name, c] = s.split(':'); return { name, cam: c.split(',').map(Number) }; });
const tods = (args.tod || 'dusk').split(','), qs = (args.q || '').split(',').filter(Boolean);
(async () => {
  await require('./mem.cjs')();
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: +(args.w || 1280), height: +(args.h || 720) }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /\[gfx\]|\[mats\]|THREE|WebGL/.test(m.text())) || args.verbose) errors.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));
  page.on('requestfailed', (r) => { if (!/favicon/.test(r.url())) errors.push('[requestfailed] ' + r.url()); });
  const t0 = Date.now();
  await page.goto(url + (qs.length ? '&q=' + qs[0] : ''), { waitUntil: 'load', timeout: 180000 });
  try { await page.waitForFunction(() => window.__ZH && window.__ZH.ready, null, { timeout: 240000 }); } catch { errors.push('[timeout] __ZH.ready never became true'); }
  const frames = (n) => page.evaluate((k) => new Promise((res) => { let i = 0; const f = () => (++i >= k ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  console.log('loaded in', Date.now() - t0, 'ms');
  const out = [];
  const snap = async (name) => {
    const file = path.join(args.out || '.', `${args.prefix ? args.prefix + '_' : ''}${name}.png`);
    await page.screenshot({ path: file });
    const stats = await page.evaluate(() => { try { return window.__ZH.gfx.stats(); } catch { return null; } });
    out.push({ file, calls: stats?.calls, tris: stats?.tris, lights: stats?.lights, q: stats?.quality, pr: stats?.pixelRatio, ms: stats?.ms, programs: stats?.programs });
  };
  const run = async (js) => { try { return await page.evaluate(`(async () => { const G = window.__ZH; ${js} })()`); } catch (e) { errors.push('[eval] ' + e.message); } };
  if (args.steps) {
    // --steps file.json: [{ name, cam:[x,y,z,yaw,pitch], tod, q, eval, advance, frames, shot:false }] run in order on one page
    for (const st of JSON.parse(require('fs').readFileSync(args.steps, 'utf8'))) {
      if (st.q) await page.evaluate((v) => window.__ZH.gfx.setQuality(v), st.q);
      if (st.tod) await page.evaluate((t) => window.__ZH.gfx.setTimeOfDay(t, { fade: 0 }), st.tod);
      if (st.cam) await page.evaluate((c) => window.__ZH.cam(c[0], c[1], c[2], c[3] || 0, c[4] || 0), st.cam);
      if (st.eval) { const r = await run(st.eval); if (r !== undefined) console.log(`[${st.name}]`, JSON.stringify(r)); }
      if (st.advance) await page.evaluate((t) => window.__ZH.advance(t), st.advance);
      await frames(st.frames ?? 3);
      if (st.shot !== false) await snap(st.name);
    }
  } else for (const q of (qs.length ? qs : [null])) {
    if (q) await page.evaluate((v) => window.__ZH.gfx.setQuality(v), q);
    for (const tod of tods) {
      await page.evaluate((t) => window.__ZH.gfx.setTimeOfDay(t, { fade: 0 }), tod);
      for (const s of shots) {
        await page.evaluate((c) => window.__ZH.cam && window.__ZH.cam(c[0], c[1], c[2], c[3] || 0, c[4] || 0), s.cam);
        if (args.eval) await run(args.eval);
        await frames(+(args.frames || 3));
        await snap(`${s.name}_${tod}${q ? '_' + q : ''}`);
      }
    }
  }
  console.log(JSON.stringify({ shots: out, errors }, null, 1));
  await browser.close();
  process.exit(errors.some((e) => /pageerror|timeout|\[eval\]/.test(e)) ? 1 : 0);
})();
