#!/usr/bin/env node
// Headless screenshot + scripted check for ZERO HOUR. Software GL here is slow (a few fps), so drive time
// with --advance (synchronous simulation, no rendering) instead of waiting in real time.
//   node tools/shot.cjs --url "http://localhost:8700/play.html?dev=1&arena=1&vlock=1" --out /tmp/x.png \
//        [--w 1280 --h 720] [--cam "x,y,z,yawDeg,pitchDeg"] [--advance 2] [--eval "js returning a value"] [--wait 1500] [--frames 3]
// Prints console errors, the --eval result as JSON, and G.gfx.stats().
const { chromium } = require('playwright');
const args = {}; for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
(async () => {
  await require('./mem.cjs')();
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: +(args.w || 1280), height: +(args.h || 720) }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' || (args.verbose && m.type() !== 'debug')) errors.push(`[${m.type()}] ${m.text()}`); if (m.type() === 'warning' && /\[boot\]/.test(m.text())) errors.push(`[warn] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));
  page.on('requestfailed', (r) => { if (!/favicon/.test(r.url())) errors.push('[requestfailed] ' + r.url()); });
  await page.goto(args.url, { waitUntil: 'load', timeout: 120000 });
  try { await page.waitForFunction(() => window.__ZH && window.__ZH.ready, null, { timeout: +(args.timeout || 180000) }); }
  catch { errors.push('[timeout] __ZH.ready never became true'); }
  if (args.cam) await page.evaluate((c) => { const [x, y, z, yaw, pitch] = c.split(',').map(Number); if (window.__ZH.cam) window.__ZH.cam(x, y, z, yaw || 0, pitch || 0); }, args.cam);
  if (args.advance) await page.evaluate((s) => window.__ZH.advance(+s), args.advance);
  let result;
  if (args.eval) { try { result = await page.evaluate(`(async () => { const G = window.__ZH; ${/\breturn\b/.test(args.eval) ? args.eval : 'return (' + args.eval + ')'} })()`); } catch (e) { errors.push('[eval] ' + e.message); } }
  // let a few real frames render so the screenshot shows the current state
  const frames = +(args.frames || 3);
  await page.evaluate((n) => new Promise((res) => { let i = 0; const f = () => (++i >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), frames);
  if (args.wait) await page.waitForTimeout(+args.wait);
  if (args.out) await page.screenshot({ path: args.out });
  const stats = await page.evaluate(() => { try { return window.__ZH.gfx.stats(); } catch { return null; } });
  console.log(JSON.stringify({ result, stats, missing: await page.evaluate(() => window.__ZH?.missing), errors }, null, 1));
  await browser.close();
  process.exit(errors.some((e) => /pageerror|timeout|\[eval\]/.test(e)) ? 1 : 0);
})();
