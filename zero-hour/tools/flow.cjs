#!/usr/bin/env node
// First-run flow check with real DOM input: landing page -> play.html -> title -> New Game -> in the district.
// Uses real keyboard and mouse events (only the pointer lock is virtual, because headless Chromium has none).
//   node tools/flow.cjs --base http://localhost:8700 --out /tmp/dir
const { chromium } = require('playwright');
const args = {}; for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const base = (args.base || 'http://localhost:8700').replace(/\/$/, ''), out = args.out || '.';
const results = []; const ok = (name, pass, note) => { results.push({ name, pass }); console.log((pass ? 'PASS  ' : 'FAIL  ') + name.padEnd(16) + (note || '')); };
(async () => {
  await require('./mem.cjs')();
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  const frames = (n) => page.evaluate((k) => new Promise((res) => { let i = 0; const f = () => (++i >= k ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  // 1. landing page
  const r = await page.goto(base + '/', { waitUntil: 'load', timeout: 120000 });
  const play = await page.$('a[href*="play.html"]');
  ok('landing', r.status() === 200 && !!play, `status ${r.status()}, title "${await page.title()}", play link ${!!play}`);
  await page.screenshot({ path: out + '/1_landing.png' });
  // 2. the game boots to the title
  const t0 = Date.now();
  await page.goto(base + '/play.html?vlock=1&q=' + (args.q || 'medium'), { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__ZH && window.__ZH.ready, null, { timeout: 900000 });
  const boot = await page.evaluate(() => ({ mode: __ZH.state.mode, cur: __ZH.ui.current, missing: __ZH.missing }));
  ok('boot', boot.mode === 'title' && boot.cur === 'title', `${((Date.now() - t0) / 1000).toFixed(0)} s, mode ${boot.mode}, screen ${boot.cur}, missing [${boot.missing}]`);
  await frames(4); await page.screenshot({ path: out + '/2_title.png' });
  // 3. any key opens the menu
  await page.keyboard.press('Enter'); await frames(6); await page.waitForTimeout(600);
  const items = await page.$$eval('.zh-title button, .zh-title [role="menuitem"], .zh-nav button, .zh-nav-item', (els) => els.map((e) => e.textContent.trim().slice(0, 40)));
  ok('title_menu', items.length > 0, items.join(' | '));
  await page.screenshot({ path: out + '/3_menu.png' });
  // 4. New Game
  const ng = await page.getByText(/^New Game/i).first();
  await ng.click({ timeout: 120000 }); await frames(6); await page.waitForTimeout(500);
  ok('newgame_screen', (await page.evaluate(() => __ZH.ui.current)) === 'newgame', 'screen ' + (await page.evaluate(() => __ZH.ui.current)));
  await page.fill('input.zh-input', 'Tester'); await page.screenshot({ path: out + '/4_newgame.png' });
  await page.locator('[data-submit]').click(); await page.waitForFunction(() => __ZH.state.mode === 'play', null, { timeout: 120000 }).catch(() => {});
  await frames(6);
  const st = await page.evaluate(() => { const G = __ZH; return { mode: G.state.mode, profile: G.save.active()?.name, pos: G.player.pos.toArray().map((v) => +v.toFixed(1)), ctx: G.input.context, objective: G.missions.objective?.text || G.missions.objective || null, mission: G.missions.current?.id || null, weapon: G.weapons.current?.id || null, missions: G.missions.list().map((m) => m.id + ':' + m.state) }; });
  ok('session', st.mode === 'play' && st.profile === 'Tester', JSON.stringify(st));
  // 5. real keys move the player; the mouse turns the view; a click fires
  await page.mouse.click(640, 360); await frames(3);
  const p0 = await page.evaluate(() => ({ x: __ZH.player.pos.x, z: __ZH.player.pos.z, yaw: __ZH.player.yaw, lock: __ZH.input.locked, ctx: __ZH.input.context }));
  await page.keyboard.down('KeyW'); await page.evaluate(() => __ZH.advance(1.5)); await page.keyboard.up('KeyW');
  await page.mouse.move(700, 360); await page.mouse.move(760, 360); await frames(3);
  const p1 = await page.evaluate(() => ({ x: __ZH.player.pos.x, z: __ZH.player.pos.z, yaw: __ZH.player.yaw }));
  ok('real_input', Math.hypot(p1.x - p0.x, p1.z - p0.z) > 2, `moved ${Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(1)} m with W held, locked ${p0.lock}, context ${p0.ctx}`);
  await page.evaluate(() => __ZH.advance(2)); await frames(4); await page.screenshot({ path: out + '/5_play.png' });
  // 6. pause with Escape, resume
  await page.keyboard.press('Escape'); await frames(6); await page.waitForTimeout(400);
  const paused = await page.evaluate(() => ({ mode: __ZH.state.mode, cur: __ZH.ui.current }));
  await page.screenshot({ path: out + '/6_pause.png' });
  await page.keyboard.press('Escape'); await frames(6); await page.waitForTimeout(400);
  const resumed = await page.evaluate(() => ({ mode: __ZH.state.mode, cur: __ZH.ui.current }));
  ok('pause_resume', paused.mode === 'paused' && resumed.mode === 'play', `paused: ${paused.mode}/${paused.cur}, then ${resumed.mode}/${resumed.cur}`);
  // 7. reload: Continue is offered and restores the session
  await page.evaluate(() => __ZH.save.flush?.());
  await page.goto(base + '/play.html?vlock=1&q=' + (args.q || 'medium'), { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__ZH && window.__ZH.ready, null, { timeout: 900000 });
  await page.keyboard.press('Enter'); await frames(6); await page.waitForTimeout(600);
  const cont = await page.getByText(/^Continue/i).first().isVisible().catch(() => false);
  if (cont) { await page.getByText(/^Continue/i).first().click(); await page.waitForFunction(() => __ZH.state.mode === 'play', null, { timeout: 120000 }).catch(() => {}); }
  const after = await page.evaluate(() => ({ mode: __ZH.state.mode, profile: __ZH.save.active()?.name }));
  ok('continue', cont && after.mode === 'play' && after.profile === 'Tester', `continue offered ${cont}, mode ${after.mode}, profile ${after.profile}`);
  await frames(4); await page.screenshot({ path: out + '/7_continue.png' });
  console.log(`\n${results.filter((x) => !x.pass).length ? 'FAILED: ' + results.filter((x) => !x.pass).map((x) => x.name).join(', ') : 'all flow checks passed'}; ${errors.length} page/console errors`);
  for (const e of errors.slice(0, 12)) console.log('  ' + e.slice(0, 300));
  await browser.close(); process.exit(results.some((x) => !x.pass) ? 1 : 0);
})().catch((e) => { console.error('flow crashed:', e.message); process.exit(2); });
