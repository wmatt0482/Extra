#!/usr/bin/env node
// Combat AI test run: loads the arena headless, runs the scripted scenarios in src/dev/ai-scenarios.js with
// G.advance (no real-time waiting) and prints every assertion. Exit code 1 when a check fails or the AI code
// logs an error.
//   node tools/ai-test.cjs [--base http://localhost:8700] [--only name,name] [--seed n] [--full 1] [--shots dir] [--json file]
//     --seed n   vary the random stream (default 0); the suite must pass for any seed
//     --sweep N  run the suite for N seeds (1..N, or starting at --from S) and print failures only
//     --full 1   load every system (default: only=nav,enemies so other streams cannot interfere)
//     --shots    directory for screenshots (nav overlay, a fight in progress)
const { chromium } = require('playwright');
const fs = require('fs');
const args = {}; for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const base = args.base || 'http://localhost:8700';
const url = `${base}/play.html?dev=1&arena=1&vlock=1&aifake=1&aitest=1&navdebug=0${args.full ? '' : '&only=nav,enemies'}`;
const AI = /\/src\/ai\/(?!models\/|boss)|\/src\/dev\/ai-|\[nav\]|\[enemies\]|ai-scenarios|ai-fakeplayer/;   // models and the boss are other streams' files

(async () => {
  await require('./mem.cjs')();
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [], others = [], info = [];
  page.on('console', (m) => {
    const t = m.text(), loc = m.location()?.url || '';
    if (m.type() === 'error') (AI.test(t) || AI.test(loc) ? errors : others).push(`[error] ${t} ${loc}`);
    else if (m.type() === 'warning' && (AI.test(t) || AI.test(loc))) info.push(`[warn] ${t}`);
    else if (/\[nav\]|\[enemies\]/.test(t)) info.push(t);
  });
  page.on('pageerror', (e) => (AI.test(e.stack || '') || AI.test(e.message) ? errors : others).push('[pageerror] ' + e.message + ' ' + (e.stack || '').split('\n')[1]));
  await page.goto(url, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__ZH && window.__ZH.ready, null, { timeout: 180000 });
  const meta = await page.evaluate(() => { const G = window.__ZH; return { nav: G.nav.info, tests: G.aiTest?.list, missing: G.missing, models: G.enemies ? ['drone', 'hound', 'trooper', 'turret', 'aegis'].map((t) => { const e = G.enemies.spawn(t, [0, 0, 0]); const s = `${t}:${e.robot.standIn ? 'stand-in' : 'model'}`; G.enemies.clear(); return s; }) : null }; });
  console.log(`nav: ${JSON.stringify(meta.nav)}`);
  console.log(`robots: ${meta.models.join(' ')}`);
  for (const l of info) console.log('  ' + l);
  if (!meta.tests) { console.log('FAIL scenarios did not load'); await browser.close(); process.exit(1); }
  const names = args.only ? args.only.split(',') : meta.tests;
  if (args.seed) await page.evaluate((n) => { window.__ZH.aiTest.seed = n; }, +args.seed);
  let failed = 0, passed = 0, known = 0; const results = [];
  if (args.sweep) {                                    // many seeds, failures only
    const from = +args.from || 1;
    for (let seed = from; seed < from + +args.sweep; seed++) {
      await page.evaluate((n) => { window.__ZH.aiTest.seed = n; }, seed);
      const bad = [];
      for (const name of names) { const r = await page.evaluate((n) => window.__ZH.aiTest.run(n), name); for (const c of r.checks) { if (c.ok) passed++; else if (c.known) known++; else { failed++; bad.push(`${name}: ${c.label} [${c.detail}]`); } } }
      console.log(`seed ${seed}: ${bad.length ? 'FAIL\n  ' + bad.join('\n  ') : 'pass'}`);
    }
    console.log(`\nsweep of ${args.sweep} seeds: ${passed} checks passed, ${failed} failed`);
    console.log(`AI console errors: ${errors.length}${errors.length ? '\n  ' + errors.join('\n  ') : ''}`);
    await browser.close();
    process.exit(failed || errors.length ? 1 : 0);
  }
  for (const name of names) {
    const t0 = Date.now();
    const r = await page.evaluate((n) => window.__ZH.aiTest.run(n), name);
    results.push(r);
    console.log(`\n${r.pass ? 'PASS' : 'FAIL'}  ${name}   (${r.seconds} s simulated, ${((Date.now() - t0) / 1000).toFixed(1)} s real)`);
    for (const c of r.checks) {
      const tag = c.ok ? '  ok   ' : c.known ? '  KNOWN' : '  FAIL ';
      if (c.ok) passed++; else if (c.known) known++; else failed++;
      console.log(`${tag} ${c.label}${c.detail ? '  [' + c.detail + ']' : ''}`);
    }
    for (const n of r.notes) console.log('  note  ' + n);
  }
  if (args.shots) {
    fs.mkdirSync(args.shots, { recursive: true });
    const shot = async (file, cam, js) => {
      await page.evaluate(([c, code]) => { const G = window.__ZH; const [x, y, z, yaw, pitch] = c; G.cam?.(x, y, z, yaw, pitch); if (code) (0, eval)(`(G => { ${code} })`)(G); }, [cam, js]);
      await page.evaluate(() => new Promise((res) => { let i = 0; const f = () => (++i >= 4 ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }));
      await page.screenshot({ path: `${args.shots}/${file}` });
    };
    await shot('ai-nav-overlay.png', [0, 78, 0, 0, -89.9], 'G.aiDev.showNav(true);');
    await shot('ai-nav-annex.png', [-22, 12, 44, 40, -35], '');
    await shot('ai-fight.png', [9, 5.5, 17, 20, -14], `G.aiDev.showNav(false); G.aiDev.labels?.(true); const E = G.enemies, f = G.aiDev.fake; f.reset(); f.invulnerable = true; f.teleport(-0.5, 0, 9);
      for (const p of [[-6, 0, -16], [5, 0, -15], [0, 0, -22]]) E.spawn('trooper', p, { group: 'shot', alert: true });
      E.spawn('hound', [-10, 0, -4], { group: 'shot', alert: true }); E.spawn('drone', [6, 0, -4], { group: 'shot', alert: true }); E.spawn('aegis', [10, 0, -20], { group: 'shot', alert: true });
      G.advance(9);`);
  }
  console.log(`\n${passed} checks passed, ${failed} failed, ${known} known issue(s) outside the AI's files`);
  console.log(`AI console errors: ${errors.length}${errors.length ? '\n  ' + errors.join('\n  ') : ''}`);
  if (others.length) console.log(`console errors from other code (${others.length}):\n  ` + [...new Set(others)].slice(0, 12).join('\n  '));
  if (args.json) fs.writeFileSync(args.json, JSON.stringify({ meta, results, errors, others }, null, 1));
  await browser.close();
  process.exit(failed || errors.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
