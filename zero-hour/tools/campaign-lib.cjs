// Shared harness for the campaign stream's headless tests (tools/campaign-*.cjs).
// Boots play.html in headless Chromium, stops the real-time frame loop so only G.advance() moves time,
// and injects window.__T: closed-loop helpers that drive the player through the virtual input layer
// (G.input.setVirtual / tap / addLook), so the same script works with the real player or the dev stand-in.
const { chromium } = require('playwright');

const BASE = process.env.ZH_BASE || 'http://localhost:8700/play.html';
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];

/* eslint-disable no-undef */
function helpers() {
  const G = window.__ZH;
  const wrap = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
  const H = 1 / 60;
  let kYaw = null, kPitch = null;
  const T = {
    events: [],
    /** Record bus events by name into T.events as [name, payload-lite]. */
    record(names) {
      for (const n of names) G.bus.on(n, (p) => {
        const lite = {};
        for (const k of Object.keys(p || {})) { const v = p[k]; if (v == null || typeof v !== 'object') lite[k] = v; else if (v.isVector3) lite[k] = [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)]; else if (k === 'reward' || k === 'optional') lite[k] = JSON.parse(JSON.stringify(v)); }
        T.events.push([n, lite]);
      });
    },
    count(name, pred) { return T.events.filter((e) => e[0] === name && (!pred || pred(e[1]))).length; },
    last(name) { for (let i = T.events.length - 1; i >= 0; i--) if (T.events[i][0] === name) return T.events[i][1]; return null; },
    clearEvents() { T.events.length = 0; },
    adv(s) { G.advance(s); },
    /** Measure how far one look pixel turns the view (works whatever the sensitivity is). */
    calibrate() {
      const p = G.player; let y0 = p.yaw; G.input.addLook(40, 0); G.advance(2 * H); kYaw = wrap(p.yaw - y0) / 40 || -0.0022;
      let p0 = p.pitch; G.input.addLook(0, 40); G.advance(2 * H); kPitch = (p.pitch - p0) / 40 || -0.0022;
      G.input.addLook(-40, -40); G.advance(2 * H);
      return { kYaw, kPitch };
    },
    /** Turn (yaw and pitch) until the view points at a world position. Returns the remaining error in radians. */
    lookAt(x, y, z, tries = 90) {
      if (kYaw == null) T.calibrate();
      const p = G.player; let err = 9;
      for (let i = 0; i < tries; i++) {
        const e = p.eye || G.camera.position, dx = x - e.x, dy = y - e.y, dz = z - e.z;
        const ey = wrap(Math.atan2(-dx, -dz) - p.yaw), ep = Math.atan2(dy, Math.hypot(dx, dz)) - p.pitch;
        err = Math.hypot(ey, ep); if (err < 0.004) break;
        G.input.addLook(Math.max(-600, Math.min(600, (ey / kYaw) * 0.9)), Math.max(-600, Math.min(600, (ep / kPitch) * 0.9)));
        G.advance(H);
      }
      return err;
    },
    /** Walk to (x, z) by steering with look input and holding moveF. opts: { radius, timeout, sprint, until() }. */
    walkTo(x, z, o = {}) {
      if (kYaw == null) T.calibrate();
      const p = G.player, r = o.radius ?? 0.6, timeout = o.timeout ?? 30;
      let t = 0, lastD = Infinity, stuck = 0, hit = false;
      // level the view first so pitch does not matter
      for (let i = 0; i < 30 && Math.abs(p.pitch) > 0.02; i++) { G.input.addLook(0, (-p.pitch / kPitch) * 0.9); G.advance(H); }
      while (t < timeout) {
        const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz);
        if (d < r) { hit = true; break; }
        if (o.until && o.until()) { hit = true; break; }
        if (p.alive === false) break;
        const err = wrap(Math.atan2(-dx, -dz) - p.yaw);
        G.input.addLook(Math.max(-500, Math.min(500, (err / kYaw) * 0.9)), 0);
        G.input.setVirtual('moveF', Math.abs(err) < 0.7);
        G.input.setVirtual('sprint', !!o.sprint && d > 3);
        G.advance(2 * H); t += 2 * H;
        stuck = lastD - d < 0.004 ? stuck + 1 : 0; lastD = d;
        if (stuck > 25) { G.input.tap('jump'); stuck = 0; }
      }
      G.input.setVirtual('moveF', false); G.input.setVirtual('sprint', false);
      G.advance(0.25);
      return hit;
    },
    /** Walk through a list of [x, z] waypoints. */
    path(points, o = {}) { let ok = true; for (const [x, z] of points) ok = T.walkTo(x, z, o) && ok; return ok; },
    /** Aim at an enemy and tap fire until it is offline; falls back to direct damage. Returns 'shot' | 'forced' | 'gone'. */
    shoot(e, maxShots = 30) {
      if (!e || e.alive === false) return 'gone';
      for (let i = 0; i < maxShots && e.alive !== false; i++) {
        // aim at the middle of the body: stand-ins expose their mesh, real machines their type config (flyers: pos is the body)
        const c = e.mesh?.position || e.pos, up = e.mesh ? 0 : e.cfg ? (e.cfg.fly ? 0 : e.cfg.height * 0.5) : 0.8;
        T.lookAt(c.x, c.y + up, c.z, 40);
        if (G.weapons?.current && G.weapons.current.ammo <= 0) { G.input.tap('reload'); G.advance(2.2); }
        G.input.setVirtual('fire', true); G.advance(2 * H); G.input.setVirtual('fire', false); G.advance(0.22);
      }
      if (e.alive === false) return 'shot';
      G.enemies.damage(e, 99999, {});
      return 'forced';
    },
    /** Take every enemy of the mission's live groups offline. */
    clearEnemies() { const out = []; for (const e of Array.from(G.enemies.list)) if (e.alive !== false && !String(e.group).startsWith('ambient.')) out.push(T.shoot(e)); G.advance(0.6); return out; },
    state() {
      const a = G.missions.active, o = G.missions.objective, p = G.player;
      return { mode: G.state.mode, mission: a && a.id, step: a && a.stepId, index: a && a.step, replay: a && a.replay, downs: a && a.downs, text: o && o.text,
        counter: o && o.counter && { ...o.counter }, optional: o ? o.optional.map((x) => `${x.id}:${x.done ? 'done' : x.failed ? 'failed' : 'open'}`) : [],
        markers: G.missions.markers.filter((m) => m.visible).map((m) => `${m.kind}@${m.pos.x.toFixed(1)},${m.pos.y.toFixed(1)},${m.pos.z.toFixed(1)}`),
        pos: p ? [+p.pos.x.toFixed(2), +p.pos.y.toFixed(2), +p.pos.z.toFixed(2)] : null, alive: p ? p.alive : null, health: p ? Math.round(p.health) : null,
        credits: G.economy.credits, medkits: G.inventory.count('medkit'), cores: G.charge.cores, enemies: G.enemies ? G.enemies.alive() : null,
        flags: G.flags.all(), pickups: G.pickups.list.map((x) => `${x.kind}:${x.tag}`), rebooting: G.checkpoints.rebooting, last: G.checkpoints.last, radio: G.radio.current && G.radio.current.text,
        standins: { player: !!p?.standin, weapons: !!G.weapons?.standin, enemies: !!G.enemies?.standin } };
    },
  };
  window.__T = T;
  return true;
}
/** ZH_ASSIST=1: play with extra help on and print, for every mission step, how much of the time the guide trail had a route. */
function trailLog() {
  const G = window.__ZH, adv = G.advance, st = G.assist.trail.stats; let step = '', n = {}, worst = 0, len = 0, ends = new Map();
  const flush = () => { if (step && Object.keys(n).length) console.log(`[trail] ${step.padEnd(22)} ${Object.entries(n).map(([k, v]) => `${k} ${v}`).join(', ')}; longest ${Math.round(len)} m, worst search ${worst.toFixed(0)} ms`); for (const [k, e] of ends) if (e.d > 3) console.log(`[trail]    part way to ${k}: the player never came closer than ${e.d.toFixed(1)} m (goal ${e.goal})`); n = {}; worst = 0; len = 0; ends = new Map(); };
  G.advance = (s) => {
    const r = adv.call(G, s), a = G.missions.active, id = a ? `${a.id}:${a.stepId}` : ''; if (id !== step) { flush(); step = id; }
    if (a && G.state.mode === 'play') { const k = G.assist.trail.state; n[k] = (n[k] || 0) + 1; len = Math.max(len, G.assist.trail.length); worst = Math.max(worst, st.worst); st.worst = 0;
      const p = G.player.pos, end = G.assist.trail.end;
      if (k === 'part way' && end) { const id = `${end.x.toFixed(0)},${end.y.toFixed(1)},${end.z.toFixed(0)}`; if (!ends.has(id)) { const g = G.missions.markers.filter((m) => m.visible && m.kind === 'objective').sort((a, b) => a.distance - b.distance)[0]; ends.set(id, { p: end.clone(), d: 1e9, goal: g && g.pos.toArray().map((v) => v.toFixed(0)).join(',') + ' from ' + p.toArray().map((v) => v.toFixed(0)).join(',') }); } }
      for (const e of ends.values()) e.d = Math.min(e.d, e.p.distanceTo(p)); }
    return r;
  };
  G.bus.on('mission:complete', flush);
}
/* eslint-enable no-undef */

/**
 * Open a page on the game. Returns { browser, context, page, errors, peer, open(url), shot(path), close() }.
 * `errors` holds console errors and page errors from this stream; 404s for other streams' files that have
 * not landed yet go to `peer` instead.
 */
async function launch({ width = 960, height = 540 } = {}) {
  await require('./mem.cjs')();
  const browser = await chromium.launch({ args: ARGS });
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [], peer = [];
  const mine = (u) => /\/src\/game\/|campaign|\/missions\//.test(u || '');
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const url = m.location()?.url || '';
    if (/Failed to load resource/.test(m.text()) && !mine(url)) { peer.push(url.replace(/^.*localhost:\d+\//, '')); return; }
    errors.push(`[console] ${m.text()} ${url}`);
  });
  if (process.env.ZH_ASSIST) page.on('console', (m) => { if (/^\[trail\]/.test(m.text())) console.log('   ' + m.text()); });
  if (process.env.ZH_CHECKS) page.on('console', (m) => { if (/^\[(check \d+|pace)\]/.test(m.text())) console.log('   ' + m.text()); });
  page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));
  page.on('requestfailed', (r) => { if (mine(r.url())) errors.push('[requestfailed] ' + r.url()); });
  page.on('response', (r) => { if (r.status() >= 400 && mine(r.url())) errors.push(`[http ${r.status()}] ${r.url()}`); });
  async function open(query) {
    await page.goto(`${BASE}?${query}${process.env.ZH_CHECKS ? '&checks=1' : ''}${process.env.ZH_ASSIST ? '&assist=1' : ''}`, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => window.__ZH && window.__ZH.ready, null, { timeout: 180000 });
    await page.evaluate(() => { window.__ZH.loop.stop(); });           // from here on only G.advance() moves time
    await page.evaluate(helpers);
    if (process.env.ZH_CHECKS) await page.evaluate(answerChecks);
    if (process.env.ZH_ASSIST) await page.evaluate(trailLog);
  }
  async function shot(path) { await page.evaluate(() => { const G = window.__ZH; G.gfx?.render?.(0.016); G.gfx?.render?.(0.016); }); await page.screenshot({ path }); }
  return { browser, context, page, errors, peer, open, shot, close: () => browser.close() };
}

/**
 * ZH_CHECKS=1: play with the LINK position checks on (src/game/pacer.js), as a real game has them. Each one is answered
 * with real key events the moment it opens, and counted on the console.
 */
function answerChecks() {
  const G = window.__ZH; if (!G.pacer) return;
  if (G.missions.active?.id !== 'm1') G.save.slice('campaign.dev').pace = { m: 0, ready: true, told: true };
  const key = (k) => { for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { key: k, code: k === 'Enter' ? 'Enter' : 'Test', bubbles: true, cancelable: true })); };
  let n = 0;
  const pace = () => { const p = G.pacer.progress; return `${G.player.stats.distance.toFixed(0)} m walked, ` + (p ? `${p.m.toFixed(0)} of ${p.every} m to the next` + (p.due ? `, waiting: ${G.pacer.waiting}` : '') : 'checks not started'); };
  for (const ev of ['mission:step', 'mission:complete']) G.bus.on(ev, (e) => console.log(`[pace] ${ev.slice(8)} ${e?.id || ''} ${G.missions.active?.stepId || ''}: ${pace()}`));
  G.bus.on('wrist:open', (e) => {
    if (e.context !== 'travel') return;
    const a = G.missions.active; console.log(`[check ${++n}] ${a ? a.id + '/' + a.stepId : 'roam'} at ${G.time.now.toFixed(0)} s, ${G.player.stats.distance.toFixed(0)} m walked`);
    for (const ch of String(G.wrist.current.problem.answer)) key(ch); key('Enter');
  });
}

/** Tiny assertion collector. */
function checker() {
  const results = [];
  const t = (name, ok, detail) => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? '  ok  ' : ' FAIL '} ${name}${ok || detail === undefined ? '' : '  -> ' + JSON.stringify(detail)}`); return !!ok; };
  t.eq = (name, got, want) => t(name, JSON.stringify(got) === JSON.stringify(want), { got, want });
  t.near = (name, got, want, tol = 1.5) => t(name, got && Math.hypot(got[0] - want[0], got[2] - want[2]) <= tol, { got, want, tol });
  t.section = (s) => console.log(`\n== ${s}`);
  t.results = results;
  t.summary = () => { const bad = results.filter((r) => !r.ok); console.log(`\n${results.length - bad.length} / ${results.length} checks passed`); return bad.length; };
  return t;
}

module.exports = { launch, checker, BASE };
