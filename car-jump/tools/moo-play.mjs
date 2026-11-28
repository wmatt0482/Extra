// Spell Jump v4.3: the Moo Era played for real, end to end, in the APP with the REAL engine and the real Moo data files.
//
//   node tools/moo-play.mjs                       (starts its own static server on 8793 for this folder)
//   BASE_URL=http://localhost:8793 node tools/moo-play.mjs
//   SHOTS_DIR=/some/dir node tools/moo-play.mjs   (screenshots, deviceScaleFactor 2; default $TMPDIR/spell-jump-moo-play)
//   ONLY=landscape | portrait     SIM=3 (the engine's sim speed, ?sim=N: a test knob)
//
// One child (Mia) at 844x390 and 390x844, riding the Rocket Cow (upgraded to level 6, like a player who has played a few days):
// for each of the four Moo tracks in turn: pick it on the Moo tab, spell the launch word, hold GAS + NITRO to the finish line, check the
// results, that the finish was crossed (best >= the finish distance) and the next track opened (their own chain), and that cow sounds
// (Audio.moo) were asked for: start, jump, land, finish. Always: no console errors, no device voice, nothing on screen counts time.
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startStaticServer, watchdog } from './serve.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8793;
const BASE = process.env.BASE_URL || `http://localhost:${PORT}`;
const SHOTS = process.env.SHOTS_DIR || path.join(os.tmpdir(), 'spell-jump-moo-play');
mkdirSync(SHOTS, { recursive: true });
const SIM = Number(process.env.SIM) || 3;
const ONLY = process.env.ONLY || '';

async function loadPlaywright() {
  process.env.PLAYWRIGHT_BROWSERS_PATH ||= '/opt/pw-browsers';
  try { return await import('playwright'); } catch (_) {
    const g = execSync('npm root -g').toString().trim();
    return import(pathToFileURL(path.join(g, 'playwright', 'index.mjs')).href);
  }
}

const LAYOUTS = [
  { name: 'landscape', width: 844, height: 390, insets: { t: 0, r: 47, b: 21, l: 47 } },
  { name: 'portrait', width: 390, height: 844, insets: { t: 47, r: 0, b: 34, l: 0 } },
];
const TRACKS = [['moo-1', 400], ['moo-2', 650], ['moo-3', 800], ['moo-4', 1500]];

const failures = [];
let nChecks = 0;
const check = (cond, msg) => { nChecks++; if (!cond) { failures.push(msg); console.log('  ✗ ' + msg); } else console.log('  ✓ ' + msg); };
const J = (page, fn, arg) => page.evaluate(fn, arg);
const vis = (sel) => `${sel}:not([hidden])`;
async function shot(page, layout, name, wait = 200) {
  await page.waitForTimeout(wait);
  await page.screenshot({ path: path.join(SHOTS, `${layout.name}-${name}.png`) });
}
const tapKeys = async (page, text) => { for (const ch of text) await page.tap(`#sp-keyboard [data-key="${ch === ' ' ? 'space' : ch}"]`); };
const mode = (page) => J(page, () => window.__spellJump.spellPanel.mode);
const waitMode = (page, m, timeout = 9000) => page.waitForFunction((x) => window.__spellJump.spellPanel.mode === x, m, { timeout });
const readSave = (page) => J(page, () => JSON.parse(localStorage.getItem(`spellJump.${window.__spellJump.app.currentPlayerId}.save`)));

async function newChild(browser, layout) {
  const ctx = await browser.newContext({ viewport: { width: layout.width, height: layout.height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, permissions: [] });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, body: '', contentType: 'text/css' }));
  await ctx.route('**/api/family/**', (r) => r.abort());
  await ctx.route('**/api/tts/**', (r) => r.abort());
  const errors = [];
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.|api\/family|ERR_FAILED|\/lab\/src\/|Failed to load resource/.test(m.text() + (m.location().url || ''))) errors.push(m.text()); });
  await page.addInitScript(({ insets }) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.clear();
      const now = Date.now();
      localStorage.setItem('spellJump.family', JSON.stringify({ v: 1, players: [{ id: 'pmia', name: 'Mia', color: '#3b7dd9', createdAt: now, updatedAt: now }], pinHash: null, pinUpdatedAt: 0,
        options: { pmia: { wordsPerRace: 1, levelsPerRace: 1, cloudVoice: 'en-US-Neural2-F' } }, optionsUpdatedAt: { pmia: now }, removedPlayers: [], migrated: true, lastPlayer: 'pmia' }));
      localStorage.setItem('spellJump.sync', JSON.stringify({ v: 1, code: 'ABCD-2345', deviceId: 'devS', keys: {} }));
      const lv = { engine: 6, nitro: 6, suspension: 6, bonus: 6 };
      const save = { v: 2, cash: 0, seen: { coach: true, teaser: true, skyClip: 15, moo: true }, owned: ['beater', 'rocketcow'], selectedCar: 'rocketcow', levels: { rocketcow: lv },
        sky: { unlocked: false, at: 0, ceremonySeen: false, era: 'moo' } };
      localStorage.setItem('spellJump.pmia.save', JSON.stringify(save));
      sessionStorage.setItem('seeded', '1');
    }
    window.__noClassLists = true;
    window.__spoken = []; window.__moo = [];
    window.__ttsBackend = {
      speaking: false, pending: false, getVoices: () => [{ name: 'Fake US', lang: 'en-US', localService: true, default: true }],
      speak(u) { window.__spoken.push(String(u.text).trim()); setTimeout(() => { try { u.onstart && u.onstart(); } catch (_) {} }, 5); setTimeout(() => { try { u.onend && u.onend(); } catch (_) {} }, 40); },
      cancel() {}, addEventListener() {},
    };
    const hex = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h.toString(16).padStart(8, '0').repeat(4); };
    window.__cloudVoiceBackend = {
      async status() { return { key: true }; },
      async prepare({ voice, texts }) { const clips = {}; for (const t of texts) clips[t] = '/api/tts/clip/' + hex(voice + '\n' + t); return { status: 200, body: { clips, generated: texts.length, cached: 0, charsToday: 100 } }; },
      async load(url, text) { return { url, text, duration: 0.03 }; },
      play() { return new Promise((r) => setTimeout(() => r(true), 25)); },
      stop() {},
    };
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = `:root{--sat:${insets.t}px!important;--sar:${insets.r}px!important;--sab:${insets.b}px!important;--sal:${insets.l}px!important}`;
      document.head.append(st);
    });
  }, { insets: layout.insets });
  const go = async () => {
    await page.goto(`${BASE}/index.html?nosw=1&sim=${SIM}`, { waitUntil: 'networkidle' });
    await page.waitForSelector(vis('#screen-players'));
    await page.click('[data-player="pmia"]');
    await page.waitForSelector(vis('#screen-title'));
    await J(page, () => { const a = window.__spellJump.app; const real = a.audio.moo; window.__realMoo = real; a.audio.moo = (k, o) => { window.__moo.push(k); try { return real && real.call(a.audio, k, o); } catch (e) { window.__mooErr = String(e); } }; });
  };
  return { ctx, page, errors, go };
}

async function mainFlow(browser, layout) {
  console.log(`\n--- Moo Era, the Rocket Cow on all four tracks (${layout.name}) ---`);
  const { ctx, page, errors, go } = await newChild(browser, layout);
  await go();
  for (let i = 0; i < TRACKS.length; i++) {
    const [id, finish] = TRACKS[i];
    console.log(`  ${id} (finish ${finish} m)`);
    await page.click('#btn-play'); await page.waitForSelector(vis('#screen-garage'));
    await page.click('#btn-race'); await page.waitForSelector(vis('#screen-tracks'));
    await page.waitForTimeout(200);
    if (i === 0) await shot(page, layout, '01-moo-tracks', 100);
    await J(page, () => { window.__moo.length = 0; });
    await page.click(`[data-track="${id}"]`);
    check(await page.waitForFunction(() => window.__spellJump.spellPanel.isOpen, null, { timeout: 8000 }).then(() => true, () => false), `${id}: the launch word panel opens`);
    if (await mode(page) === 'look') await waitMode(page, 'write', 9000);
    const w = await J(page, () => window.__spellJump.spellPanel.word);
    await tapKeys(page, w); await page.tap('#sp-keyboard [data-key="enter"]');
    await page.waitForFunction(() => !window.__spellJump.spellPanel.isOpen, null, { timeout: 9000 });
    await page.waitForTimeout(300);
    const car = await J(page, () => window.__spellJump.game.debugInfo().carId || null);
    void car;
    // drive like a kid who lets go of GAS in the air (no spinning) and holds GAS + NITRO on the ground
    let down = false, shotDone = false;
    const t0 = Date.now();
    while (Date.now() - t0 < 150000) {
      if (await page.locator(vis('#screen-results')).count()) break;
      const ph = await J(page, () => { try { return window.__spellJump.game.getState().phase; } catch (_) { return 'x'; } });
      const want = ph !== 'air';
      if (want && !down) { await page.keyboard.down('ArrowRight'); await page.keyboard.down('Shift'); down = true; }
      if (!want && down) { await page.keyboard.up('ArrowRight'); await page.keyboard.up('Shift'); down = false; }
      if (!shotDone && Date.now() - t0 > 2500 && (i === 0 || i === 3)) { shotDone = true; await shot(page, layout, `02-${id}-run`, 0); }
      await page.waitForTimeout(60);
    }
    const cam = await J(page, () => { const d = window.__spellJump.game.debugInfo(); return d ? { px: d.carHalf * 2 * d.cam.z, W: d.view.W, H: d.view.H } : null; }).catch(() => null);
    if (cam) check(cam.px >= Math.min(cam.W, cam.H) * 0.07, `${id}: the cow reads on screen (${cam.px.toFixed(0)} px of a ${cam.W}x${cam.H} view)`);
    await page.waitForSelector(vis('#screen-results'), { timeout: 20000 });
    if (down) { await page.keyboard.up('ArrowRight'); await page.keyboard.up('Shift'); }
    await page.waitForTimeout(500);
    if (i === 3) await shot(page, layout, '03-results', 150);
    const sv = await readSave(page);
    check((sv.best[id] || 0) >= finish, `${id}: the finish line was crossed (best ${sv.best[id]} m >= ${finish} m)`);
    if (i < TRACKS.length - 1) check(sv.unlocked.includes(TRACKS[i + 1][0]), `${id}: the next track (${TRACKS[i + 1][0]}) opened`);
    check(sv.cash > 0, `${id}: the run paid cash ($${sv.cash})`);
    const calls = await J(page, () => window.__moo);
    check(['start', 'jump', 'land', 'finish'].every((k) => calls.includes(k)), `${id}: cow sounds asked for: ${[...new Set(calls)].join(' ')}`);
    check(!(await J(page, () => window.__mooErr)), `${id}: Audio.moo threw nothing`);
    check(!(await J(page, () => /\b\d+:\d\d\b|countdown|hurry|time left/i.test(document.body.innerText))), `${id}: no timer or pressure text on screen`);
    await page.click('#res-garage'); await page.waitForSelector(vis('#screen-garage'));
    await page.click('[data-back="title"]').catch(() => {});
    await page.waitForSelector(vis('#screen-title'), { timeout: 3000 }).catch(() => {});
  }
  const spoken = (await J(page, () => window.__spoken)).filter((t) => t !== 'ready');   // 'ready' = the silent iOS gesture unlock
  check(spoken.length === 0, 'the device voice never spoke' + (spoken.length ? ': ' + JSON.stringify(spoken.slice(0, 5)) : ''));
  check(errors.length === 0, `no console errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await ctx.close();
}

watchdog('moo-play');
const srv = process.env.BASE_URL ? null : await startStaticServer({ cwd: root, port: PORT });
const { chromium } = await loadPlaywright();
const browser = await chromium.launch();
try {
  for (const l of LAYOUTS) if (!ONLY || ONLY === l.name) await mainFlow(browser, l);
} catch (e) {
  failures.push('exception: ' + e.message);
  console.error(e);
} finally {
  await browser.close().catch((e) => console.error('browser.close', e));
  if (srv) await srv.stop();
}
console.log(`\nScreenshots: ${SHOTS}`);
console.log(`${nChecks - failures.length} / ${nChecks} checks passed`);
if (failures.length) { console.log(`\nFAILED (${failures.length}):\n- ` + failures.join('\n- ')); process.exit(1); }
console.log('\nALL CHECKS PASSED');
