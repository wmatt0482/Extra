#!/usr/bin/env node
// Stream PUZZLES. Plays terminals end to end in one headless browser and screenshots them.
//   node tools/puzzle-run.cjs --out /tmp/shots [--types keypad,battery] [--levels 1,5,9] [--seed 7]
//        [--base "http://localhost:8700/dev/puzzle.html"] [--query "math=0"] [--trusted 1] [--miss 1] [--w 1280 --h 720]
// For every type and level it opens ?puzzle=<type>&level=<n>, saves <type>-L<n>-a.png (fresh), solves every step
// through the terminal's real input handlers and saves <type>-L<n>-z.png (system online).
//   default   G.puzzles.debug.solveAll(): pointer and key events dispatched on the real elements
//   --trusted 1   Playwright's own mouse and keyboard (trusted events), driven by G.puzzles.debug.actions()
//   --steps 1     also save every step: -s<k>.png fresh and -s<k>f.png filled in, before confirming
//   --naive 1     with --trusted: type into readouts without clearing them first, the way a player would
//   --miss 1      first submit a wrong answer twice on step 1 and save <type>-L<n>-m.png (hint and worked example)
// Exits 1 when any terminal fails to solve or the page logs a console error.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const args = {}; for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const ALL = ['keypad', 'load-balance', 'battery', 'flow-ratio', 'fraction-route', 'sequence', 'dish-angle', 'cable-measure', 'percent-load', 'calibrate', 'distribute', 'decimal-fix'];
const types = (args.types || ALL.join(',')).split(',').filter(Boolean);
const levels = (args.levels || '1,5,9').split(',').map(Number);
const base = args.base || 'http://localhost:8700/dev/puzzle.html';
const out = args.out || '/tmp/puzzle-run';
fs.mkdirSync(out, { recursive: true });

(async () => {
  await require('./mem.cjs')();
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: +(args.w || 1280), height: +(args.h || 720) }, deviceScaleFactor: 1 });
  const rows = []; let failed = 0;

  for (const type of types) for (const level of levels) {
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('requestfailed', (r) => { if (!/favicon/.test(r.url())) errors.push('requestfailed: ' + r.url()); });
    const sep = base.includes('?') ? '&' : '?';
    const url = `${base}${sep}puzzle=${type}&level=${level}${args.seed ? '&seed=' + args.seed : ''}${args.query ? '&' + args.query : ''}`;
    const row = { type, level, solved: false, steps: 0, note: '' };
    try {
      await page.goto(url, { waitUntil: 'load', timeout: 120000 });
      await page.waitForFunction(() => window.__ZH && window.__ZH.ready && window.__ZH.puzzles && window.__ZH.puzzles.current && window.__ZH.puzzles.debug, null, { timeout: +(args.timeout || 120000) });
      await page.waitForTimeout(350);
      await page.screenshot({ path: path.join(out, `${type}-L${level}-a.png`) });
      if (args.miss) {
        const m = await page.evaluate(async () => { const d = window.__ZH.puzzles.debug; const a = await d.miss(); const b = await d.miss(); window.__ZH.puzzles.current.hint(); return [a, b]; });
        await page.waitForTimeout(500);
        await page.screenshot({ path: path.join(out, `${type}-L${level}-m.png`) });
        row.note += `miss: ${m.map((x) => (x ? x.kind : '?')).join(',')} `;
      }
      let res;
      if (args.trusted) {
        res = await page.evaluate(() => ({ steps: window.__ZH.puzzles.current.model.steps.length }));
        const statuses = [];
        for (let guard = 0; guard < 12; guard++) {
          const acts = await page.evaluate(() => window.__ZH.puzzles.debug.actions());
          if (!acts.length) break;
          const center = async (sel) => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
          for (const a of acts) {
            if (a.do === 'type') { await page.locator(a.sel).first().click(); if (!args.naive) await page.keyboard.press('Delete'); await page.keyboard.type(a.text, { delay: 15 }); if (a.enter) await page.keyboard.press('Enter'); }
            else if (a.do === 'click') await page.locator(a.sel).first().click();
            else if (a.do === 'key') { if (a.sel) await page.locator(a.sel).first().click(); for (let i = 0; i < a.times; i++) await page.keyboard.press(a.key); }
            else if (a.do === 'drag' || a.do === 'dragpt') {
              const p = await center(a.sel), q = a.do === 'drag' ? await center(a.to) : { x: a.x, y: a.y };
              await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move((p.x + q.x) / 2, (p.y + q.y) / 2, { steps: 4 }); await page.mouse.move(q.x, q.y, { steps: 4 }); await page.mouse.up();
            }
          }
          await page.keyboard.press('Tab');                         // leave the field, then confirm with the keyboard
          await page.locator('.zp-go').first().click();
          statuses.push(await page.evaluate(() => { const t = window.__ZH.puzzles.current; return `${t.status.dataset.kind} ${t.status.textContent}`; }));
          if (!statuses[statuses.length - 1].startsWith('ok')) break;
          await page.waitForFunction(() => !window.__ZH.puzzles.current.busy, null, { timeout: 5000 });
        }
        Object.assign(res, await page.evaluate(() => { const t = window.__ZH.puzzles.current; return { solved: t.solved, result: t.result, flag: window.__ZH.flags.get('terminal.' + t.id) }; }), { statuses });
      } else if (args.steps) {
        // step by step: <type>-L<n>-s<k>f.png is step k filled in (before confirming), -s<k>.png is step k fresh
        const n = await page.evaluate(() => window.__ZH.puzzles.current.model.steps.length);
        for (let k = 1; k <= n; k++) {
          await page.evaluate(() => window.__ZH.puzzles.debug.run({ confirm: false }));
          await page.waitForTimeout(250);
          await page.screenshot({ path: path.join(out, `${type}-L${level}-s${k}f.png`) });
          await page.evaluate(() => { const t = window.__ZH.puzzles.current; t.goBtn.click(); });
          await page.waitForFunction(() => !window.__ZH.puzzles.current.busy, null, { timeout: 5000 });
          if (k < n) { await page.waitForTimeout(350); await page.screenshot({ path: path.join(out, `${type}-L${level}-s${k + 1}.png`) }); }
        }
        res = await page.evaluate(() => { const t = window.__ZH.puzzles.current; return { steps: t.model.steps.length, solved: t.solved, result: t.result, flag: window.__ZH.flags.get('terminal.' + t.id) }; });
      } else {
        res = await page.evaluate(() => window.__ZH.puzzles.debug.solveAll());
      }
      row.solved = !!res.solved && res.flag === true; row.steps = res.steps; row.result = res.result;
      if (!row.solved) row.note += (res.statuses || []).join(' | ');
      await page.waitForTimeout(1900);
      await page.screenshot({ path: path.join(out, `${type}-L${level}-z.png`) });
    } catch (e) { row.note += 'threw: ' + e.message.split('\n')[0]; }
    if (errors.length) row.note += ` console: ${[...new Set(errors)].join(' ; ')}`;
    if (!row.solved || errors.length) failed++;
    rows.push(row);
    console.log(`${row.solved && !errors.length ? 'ok  ' : 'FAIL'} ${type.padEnd(15)} L${String(level).padEnd(2)} steps ${row.steps} result ${row.result ?? '-'}  ${row.note}`);
    await page.close();
  }
  await browser.close();
  console.log(`\n${rows.length - failed}/${rows.length} passed. Screenshots in ${out}`);
  process.exit(failed ? 1 : 0);
})();
