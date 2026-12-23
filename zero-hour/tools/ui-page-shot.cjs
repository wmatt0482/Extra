#!/usr/bin/env node
// UI stream: screenshot a plain page (the landing page) at a given size, optionally as a touch device.
//   node tools/ui-page-shot.cjs --url http://localhost:8700/index.html --out /tmp/x.png [--w 1280 --h 720] [--mobile 1] [--full 1] [--scroll 900]
const { chromium } = require('playwright');
const args = {}; for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: +(args.w || 1280), height: +(args.h || 720) }, hasTouch: !!args.mobile, isMobile: !!args.mobile, deviceScaleFactor: args.mobile ? 2 : 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('requestfailed', (r) => errors.push('requestfailed ' + r.url()));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  await page.goto(args.url, { waitUntil: 'networkidle' });
  if (args.scroll) await page.evaluate((y) => window.scrollTo(0, +y), args.scroll);
  await page.waitForTimeout(300);
  await page.screenshot({ path: args.out, fullPage: !!args.full });
  const info = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth, touchNote: getComputedStyle(document.querySelector('.touch') || document.body).display, scripts: document.scripts.length }));
  console.log(JSON.stringify({ info, errors }));
  await browser.close();
})();
