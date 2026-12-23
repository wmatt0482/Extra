#!/usr/bin/env node
// Stream KIT dev helper: load the game once and take several fly-camera screenshots (software GL is slow to boot).
//   node tools/kit-shots.cjs --q "&kitgallery=1&power=all" --dir /tmp/shots --shots "name:x,y,z,yawDeg,pitchDeg;name2:..." \
//        [--eval "js run once after load"] [--each "js run before each shot"] [--advance 1] [--w 1280 --h 720] [--only mats,interact,kit,world]
// Prints the --eval result, console errors (missing-sector 404s filtered) and G.gfx.stats() per shot.
const { chromium } = require('playwright');
const args = {}; for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
(async () => {
  const only = args.only === 'all' ? '' : '&only=' + (args.only || 'mats,interact,kit,world');
  const url = `http://localhost:${args.port || 8700}/play.html?dev=1&fly=1&vlock=1${only}${args.q || ''}`;
  await require('./mem.cjs')();
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: +(args.w || 1280), height: +(args.h || 720) }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' && !/Failed to load resource/.test(t)) errors.push('[error] ' + t); if (m.type() === 'warning' && /\[kit\]|\[world\]|\[mats\]|THREE/.test(t)) errors.push('[warn] ' + t); if (args.verbose && m.type() === 'info') errors.push('[info] ' + t); });
  page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));
  page.on('requestfailed', (r) => { if (!/favicon|sectors\/|puzzle\/shop|life\/life/.test(r.url())) errors.push('[requestfailed] ' + r.url()); });
  await page.goto(url, { waitUntil: 'load', timeout: 120000 });
  try { await page.waitForFunction(() => window.__ZH && window.__ZH.ready, null, { timeout: 200000 }); } catch { errors.push('[timeout] not ready'); }
  const run = (js) => page.evaluate(`(async () => { const G = window.__ZH; ${/\breturn\b/.test(js) ? js : 'return (' + js + ')'} })()`).catch((e) => { errors.push('[eval] ' + e.message); });
  let result; if (args.eval) result = await run(args.eval);
  const out = {};
  for (const s of (args.shots || '').split(';').filter(Boolean)) {
    const [name, cam] = s.split(':');
    await page.evaluate((c) => { const [x, y, z, yaw, pitch] = c.split(',').map(Number); window.__ZH.cam(x, y, z, yaw || 0, pitch || 0); }, cam);
    if (args.each) await run(args.each);
    if (args.advance) await page.evaluate((t) => window.__ZH.advance(+t), args.advance);
    await page.evaluate((n) => new Promise((res) => { let i = 0; const f = () => (++i >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), +(args.frames || 4));
    await page.screenshot({ path: `${args.dir}/${name}.png` });
    const st = await page.evaluate(() => { try { const s = window.__ZH.gfx.stats(); return { calls: s.calls, tris: s.tris, fps: s.fps, quality: s.quality }; } catch { return null; } });
    out[name] = st;
  }
  console.log(JSON.stringify({ result, shots: out, errors }, null, 1));
  await browser.close();
})();
