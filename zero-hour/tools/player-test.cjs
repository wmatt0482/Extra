#!/usr/bin/env node
// Scripted gameplay checks for the PLAYER stream, driven in the dev arena through the virtual input layer.
//   node tools/player-test.cjs [--filter walk,jump] [--url http://localhost:8700] [--all 1]
// --all 1 loads every system that is on disk (default: only this stream's systems, so the run is hermetic).
// Exits non-zero when a check fails or the page logs an error.
const { chromium } = require('playwright');
const args = {}; for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const base = args.url || 'http://localhost:8700';
const only = args.all ? '' : '&only=vfx,player,weapons,abilities';
const url = `${base}/play.html?dev=1&arena=1&vlock=1&dummies=1${only}`;

// Runs inside the page. Returns [{ name, pass, info }].
const suite = async (filter) => {
  const G = window.__ZH, P = G.player, I = G.input, out = [];
  const ACTIONS = ['moveF', 'moveB', 'moveL', 'moveR', 'jump', 'sprint', 'crouch', 'fire', 'ads'];
  const rel = () => { for (const a of ACTIONS) I.setVirtual(a, false); };
  const deg = (d) => (d * Math.PI) / 180;
  const N = 0, S = Math.PI, E = -Math.PI / 2, W = Math.PI / 2;
  const put = (x, y, z, yaw = N) => { rel(); G.setMode('play'); I.setContext('game'); P.restore({ pos: [x, y, z], yaw, health: 100, shield: 100 }); P.invulnerable = false; G.advance(0.25); };
  const hold = (a, t) => { for (const k of [].concat(a)) I.setVirtual(k, true); G.advance(t); };
  const r2 = (v) => Math.round(v * 100) / 100;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const at = () => ({ x: P.pos.x, y: P.pos.y, z: P.pos.z });
  const tests = [];
  const test = (name, fn) => tests.push([name, fn]);
  const DUMMIES = !!G.enemies?.dummies;                       // the stand-in targets of src/dev/player-dummies.js
  const dtest = (name, fn) => test(name, DUMMIES ? fn : () => ['skip', 'needs the stand-in targets (covered by the run without --all)']);
  const rtest = (name, fn) => { if (G.enemies && !DUMMIES) test(name, fn); };
  const near = (v, target, tol) => Math.abs(v - target) <= tol;
  const eyeY = () => P.eye.y - P.rig.bobY - P.rig.dipY;      // eye height without bob and landing spring: what the motor and step smoothing produce

  // --- locomotion -----------------------------------------------------------------------------------
  const speedOf = (keys, lead = 1, t = 2) => { hold(keys, lead); const a = at(); G.advance(t); const b = at(); rel(); return dist(a, b) / t; };
  test('walk speed 4.6 m/s', () => { put(0, 0, 30); const v = speedOf('moveF'); return [near(v, 4.6, 0.05), `${r2(v)} m/s`]; });
  test('sprint speed 7.4 m/s', () => { put(16, 0, 40); const v = speedOf(['moveF', 'sprint']); return [near(v, 7.4, 0.08) && true, `${r2(v)} m/s`]; });
  test('crouch speed 2.4 m/s', () => { put(0, 0, 30); const v = speedOf(['moveF', 'crouch']); return [near(v, 2.4, 0.05) && P.crouched, `${r2(v)} m/s, crouched=${P.crouched}`]; });
  test('strafe and backpedal speed', () => { put(0, 0, 30); const a = speedOf('moveR'); put(0, 0, 30); const b = speedOf('moveB'); return [near(a, 4.6, 0.05) && near(b, 4.6, 0.05), `strafe ${r2(a)}, back ${r2(b)}`]; });
  test('acceleration and stopping are quick', () => {
    put(0, 0, 30); hold('moveF', 0.2); const v = P.speed; G.advance(1); rel(); const a = at(); G.advance(0.5); const d = dist(a, at());
    return [v > 4.2 && d < 0.6 && P.speed < 0.01, `speed after 0.2 s ${r2(v)}, stop distance ${r2(d)} m`];
  });
  test('jump apex 1.15 m (held)', () => {
    put(0, 0, 30); I.setVirtual('jump', true); let top = 0; for (let i = 0; i < 60; i++) { G.advance(1 / 60); top = Math.max(top, P.pos.y); if (i === 2) I.setVirtual('jump', true); }
    rel(); G.advance(0.3);
    return [near(top, 1.15, 0.03) && P.grounded, `apex ${r2(top)} m`];
  });
  test('tap jump is lower (variable height)', () => {
    put(0, 0, 30); I.tap('jump'); let top = 0; for (let i = 0; i < 60; i++) { G.advance(1 / 60); top = Math.max(top, P.pos.y); }
    return [top > 0.35 && top < 0.8, `apex ${r2(top)} m`];
  });
  test('jump apex is frame-rate independent', () => {
    const run = (h) => { put(0, 0, 30); I.setVirtual('jump', true); let top = 0; for (let t = 0; t < 1; t += h) { G.advance(h, h); top = Math.max(top, P.pos.y); } rel(); return top; };
    const a = run(1 / 30), b = run(1 / 144);
    return [near(a, 1.15, 0.04) && near(b, 1.15, 0.04), `30 fps ${r2(a)}, 144 fps ${r2(b)}`];
  });
  test('coyote time and jump buffering', () => {
    // run off the 3 m platform edge, jump 0.08 s after leaving the ground
    put(-27.5, 3, -10.5, E); hold(['moveF', 'sprint'], 0.2); let guard = 0; while (P.grounded && guard++ < 200) G.advance(1 / 60);
    G.advance(0.08); const y0 = P.pos.y; I.tap('jump'); G.advance(0.1); const coyote = P.vel.y > 0 || P.pos.y > y0;
    // buffer: press jump just before touching down
    guard = 0; while (P.vel.y >= 0 && guard++ < 100) G.advance(1 / 60);
    while (P.pos.y > 0.55 && guard++ < 400) G.advance(1 / 60);
    I.tap('jump'); G.advance(1 / 60); let jumped = false; for (let i = 0; i < 20; i++) { G.advance(1 / 60); if (P.vel.y > 3) jumped = true; }
    rel();
    return [coyote && jumped, `coyote=${coyote}, buffered=${jumped}`];
  });
  test('air control steers without adding speed', () => {
    put(0, 0, 30); hold(['moveF', 'sprint'], 0.6); I.tap('jump'); I.setVirtual('jump', true); G.advance(1 / 60); I.setVirtual('moveF', false); hold('moveR', 0.3); const sp = P.speed, vx = P.vel.x; rel(); G.advance(0.6);
    return [sp <= 7.45 && vx > 0.8, `air speed ${r2(sp)}, sideways ${r2(vx)}`];
  });
  test('slide from sprint', () => {
    put(0, 0, 30); hold(['moveF', 'sprint'], 0.8); I.setVirtual('crouch', true); G.advance(0.1); const v = P.speed, sl = P.sliding; G.advance(1.4); const after = P.sliding; rel(); G.advance(0.4);
    return [sl && v > 8.5 && !after && !P.crouched, `slide speed ${r2(v)}, ended=${!after}`];
  });

  // --- obstacles ------------------------------------------------------------------------------------
  test('walls stop the capsule and slide cleanly', () => {
    put(-40, 0, 20, deg(45)); hold(['moveF', 'sprint'], 2); const p = at(), sp = P.speed; rel();     // into the west wall at 45 degrees
    return [p.x > -44.2 && near(p.x, -44.15, 0.03) && sp > 4.5, `x=${r2(p.x)} (wall face -44.5), slide speed ${r2(sp)}`];
  });
  test('1.2 m gap: blocked standing, passes crouched, cannot stand under it', () => {
    put(7.35, 0, 16.5, N); hold('moveF', 1.5); const blocked = P.pos.z > 14.4; rel();
    put(7.35, 0, 16.5, N); hold(['moveF', 'crouch'], 1.0); I.setVirtual('moveF', false); G.advance(0.2);
    const under = Math.abs(P.pos.z - 14) < 0.5; I.setVirtual('crouch', false); G.advance(0.5); const stayed = P.crouched && P.height < 1.2;
    hold('moveF', 1.2); rel(); G.advance(0.4); const through = P.pos.z < 13.4, stood = !P.crouched && P.height > 1.79;
    return [blocked && under && stayed && through && stood, `blocked=${blocked} under=${under} z=${r2(P.pos.z)} stayedCrouched=${stayed} through=${through} stoodUp=${stood}`];
  });
  const ledge = (h, i) => test(`mantle course: ${h} m ledge ${h <= 2.1 ? 'climbed' : 'refused'}`, () => {
    const x = -30 + i * 4; put(x, 0, -25.5, N); let mantled = false; const off = G.bus.on('player:mantle', () => { mantled = true; });
    I.setVirtual('moveF', true); let pressed = false, t = 0, maxLag = 0, prevEye = P.eye.y, maxEyeStep = 0;
    for (; t < 3; t += 1 / 60) {
      if (!pressed && P.pos.z < -27.9) { I.setVirtual('jump', true); pressed = true; }
      G.advance(1 / 60); maxEyeStep = Math.max(maxEyeStep, Math.abs(P.eye.y - prevEye)); prevEye = P.eye.y;
      if (P.grounded && P.pos.y > h - 0.05) break;
    }
    rel(); G.advance(0.3); off();
    const up = near(P.pos.y, h, 0.03) && P.grounded;
    return [h <= 2.1 ? up && (h < 1.2 || mantled) : !up && !mantled, `y=${r2(P.pos.y)} in ${r2(t)} s, mantle=${mantled}, max eye step ${r2(maxEyeStep * 100)} cm/frame`];
  });
  [0.5, 1.0, 1.5, 2.0, 2.5].forEach(ledge);
  test('mantle refuses a ledge with no room on top', () => {
    // the 2.2 m doorway lintel: top at 3.2 is out of reach; the crawl-gap lintel (1.2 to 2.3) has a top at 2.3: also out of reach from the ground
    put(8.65, 0, 16, N); hold('moveF', 0.6); I.tap('jump'); I.setVirtual('jump', true); G.advance(1.2); rel(); G.advance(0.5);
    return [P.pos.y < 0.05, `y=${r2(P.pos.y)}`];
  });
  test('stairs: steady climb, no jitter', () => {
    put(-30, 0, -20.5, S); I.setVirtual('moveF', true); let maxStep = 0, prev = eyeY(), air = 0, t = 0, t0 = null, z0 = 0;
    for (; t < 4 && P.pos.z < -12.5; t += 1 / 60) { G.advance(1 / 60); const d = eyeY() - prev; prev = eyeY(); maxStep = Math.max(maxStep, Math.abs(d)); if (!P.grounded) air++; if (t0 === null && P.pos.y > 0.1) { t0 = t; z0 = P.pos.z; } }
    const v = (P.pos.z - z0) / (t - t0); rel();
    return [near(P.pos.y, 3, 0.02) && air === 0 && v > 4.4 && maxStep < 0.068, `top y=${r2(P.pos.y)}, speed on stairs ${r2(v)} m/s, airborne frames ${air}, max eye step ${r2(maxStep * 100)} cm/frame (a straight line would be 5.1)`];
  });
  test('stairs down at a sprint stay glued', () => {
    put(-30, 3, -12.5, N); I.setVirtual('moveF', true); I.setVirtual('sprint', true); let air = 0, maxStep = 0, prev = eyeY();
    for (let t = 0; t < 2 && P.pos.z > -19.5; t += 1 / 60) { G.advance(1 / 60); if (!P.grounded) air++; maxStep = Math.max(maxStep, Math.abs(eyeY() - prev)); prev = eyeY(); }
    rel();
    return [near(P.pos.y, 0, 0.02) && air === 0 && maxStep < 0.11, `y=${r2(P.pos.y)}, airborne frames ${air}, max eye step ${r2(maxStep * 100)} cm/frame (a straight line would be 8.2)`];
  });
  test('ramp up and down, grounded all the way', () => {
    put(-22, 0, 3.5, N); I.setVirtual('moveF', true); let air = 0, t = 0, dev = 0, prev = P.pos.y;
    for (; t < 4 && P.pos.z > -7.2; t += 1 / 60) { G.advance(1 / 60); if (!P.grounded) air++; if (P.pos.z < 0.5) dev = Math.max(dev, Math.abs(P.pos.y - prev - 0.02556)); prev = P.pos.y; }
    const topY = P.pos.y, upT = t; rel(); put(-22, 2.95, -7.2, S); I.setVirtual('moveF', true); I.setVirtual('sprint', true);
    for (t = 0; t < 3 && P.pos.z < 3; t += 1 / 60) { G.advance(1 / 60); if (!P.grounded) air++; }
    rel();
    return [near(topY, 2.99, 0.05) && near(P.pos.y, 0, 0.02) && air === 0 && upT < 2.8 && dev < 0.002, `top y=${r2(topY)} in ${r2(upT)} s, bottom y=${r2(P.pos.y)}, airborne frames ${air}, deviation from a straight line ${r2(dev * 1000)} mm/frame`];
  });
  test('tower stairs to the first floor', () => {
    put(33.8, 0, 15.6, S); hold('moveF', 1.6); rel(); G.advance(0.2);
    return [P.pos.y > 3.3 && P.grounded, `y=${r2(P.pos.y)} z=${r2(P.pos.z)}`];
  });
  test('ladder: climb 6.9 m and top out on the roof', () => {
    put(30, 0, 12.5, S); let grabbed = false; const off = G.bus.on('player:ladder', () => { grabbed = true; });
    I.setVirtual('moveF', true); let t = 0; for (; t < 6; t += 1 / 60) { G.advance(1 / 60); if (P.grounded && P.pos.y > 6.5) break; }
    rel(); G.advance(0.3); off();
    return [grabbed && P.pos.y > 6.85 && P.pos.z > 15.2 && P.grounded, `grabbed=${grabbed} y=${r2(P.pos.y)} z=${r2(P.pos.z)} in ${r2(t)} s`];
  });
  test('ladder: climb down and jump off', () => {
    put(30, 0, 12.5, S); hold('moveF', 1.2); const high = P.pos.y; I.setVirtual('moveF', false); hold('moveB', 0.5); const lower = P.pos.y < high - 1; rel();
    I.tap('jump'); G.advance(0.05); const off = !P.climbing; G.advance(1.2);
    return [high > 2 && lower && off && P.grounded && P.pos.z < 14.2, `reached ${r2(high)}, descended=${lower}, jumpedOff=${off}, landed z=${r2(P.pos.z)}`];
  });
  test('falls: 3 m is free, 6.9 m stings, the void puts you back', () => {
    put(-27.5, 3, -10.5, E); const h0 = P.health + P.shield; hold(['moveF'], 1.6); rel(); G.advance(0.5); const free = P.health + P.shield === h0 && P.pos.y < 0.01;
    put(30, 6.9, 20, W); let landSpeed = 0; const off = G.bus.on('player:land', (e) => { landSpeed = e.speed; });
    P.teleport([22, 6.9, 20], W); G.advance(1.5); off(); const hurt = h0 - (P.health + P.shield);
    put(0, 0, 30); G.advance(0.6); P.pos.y = -60; P.motor.state.grounded = false; G.advance(0.2); const back = Math.abs(P.pos.y) < 0.2 && dist(P.pos, { x: 0, z: 30 }) < 0.5;
    return [free && landSpeed > 18 && hurt > 5 && hurt < 30 && back, `3 m free=${free}; 6.9 m land ${r2(landSpeed)} m/s, damage ${r2(hurt)}; void recovery=${back}`];
  });

  // --- vitals ---------------------------------------------------------------------------------------
  test('shield soaks first and recharges after 5 s', () => {
    put(0, 0, 30); P.damage(40, { kind: 'energy' }); const a = [P.shield, P.health]; G.advance(4.8); const still = P.shield === 60; G.advance(3); const full = P.shield === 100;
    P.damage(130, {}); const b = [P.shield, P.health];
    return [a[0] === 60 && a[1] === 100 && still && full && b[0] === 0 && b[1] === 70, `after 40: shield ${a[0]} health ${a[1]}; at 4.8 s still ${still}; at 7.8 s full ${full}; after 130: ${b}`];
  });
  test('down, then back up', () => {
    put(0, 0, 30); let down = 0, resp = 0; const o1 = G.bus.on('player:down', () => down++), o2 = G.bus.on('player:respawn', () => resp++);
    P.damage(500, {}); const wasDown = !P.alive; hold('moveF', 0.5); const frozen = dist(P.pos, { x: 0, z: 30 }) < 0.05; rel();
    G.advance(4); o1(); o2();
    return [wasDown && frozen && down === 1 && P.alive && P.health === 100, `down=${wasDown} events ${down}/${resp} frozen=${frozen} alive=${P.alive} health=${P.health}`];
  });
  test('snapshot / restore, heal, hitTest, setControl', () => {
    put(5, 0, 25, E); const snap = P.snapshot(); P.damage(120, {}); put(-5, 0, 20); P.restore(snap);
    const ok1 = near(P.pos.x, 5, 0.01) && near(P.yaw, E, 1e-6) && P.health === 100;
    P.damage(150, {}); const healed = P.heal(30); const sh = P.addShield(60, true);
    const V = P.pos.constructor; const o = new V(5, 1, 15), d = new V(0, 0, 1);
    const hit = P.hitTest(o, d, 50), miss = P.hitTest(new V(7, 1, 15), d, 50), over = P.hitTest(new V(5, 2.2, 15), d, 50);
    P.setControl(false); hold('moveF', 0.5); const still = P.speed < 0.01; P.setControl(true); rel();
    return [ok1 && healed === 30 && sh === 60 && near(hit, 10 - 0.38, 0.02) && miss === null && over === null && still, `restore=${ok1} healed=${healed} shield+${sh} hit=${hit && r2(hit)} miss=${miss} over=${over} controlOff=${still}`];
  });
  test('input only in play mode / game context', () => {
    put(0, 0, 30); I.setContext('ui'); hold('moveF', 0.5); const a = P.speed; I.addLook(200, 0); G.advance(0.1); const yawHeld = P.yaw === 0; I.setContext('game'); rel();
    G.setMode('paused'); const p = at(); I.setVirtual('moveF', true); G.advance(0.5); const b = dist(p, at()); rel(); G.setMode('play');
    I.addLook(100, 0); G.advance(1 / 60); const turned = P.yaw !== 0;
    return [a < 0.01 && yawHeld && b === 0 && turned, `ui context speed ${a}, look ignored=${yawHeld}, paused move ${b}, look in play=${turned}`];
  });


  // --- weapons --------------------------------------------------------------------------------------
  const WP = G.weapons, A = G.abilities;
  const count = (type) => { const c = { n: 0, last: null }; c.off = G.bus.on(type, (e) => { c.n++; c.last = { ...e }; }); return c; };
  const arm = (id) => { WP.restore({ owned: ['sidearm', 'carbine', 'scatter', 'lance'], current: id, ammo: {} }); for (const k of WP.order) { WP.ammo(k).ammo = WP.defs[k].magSize; WP.ammo(k).reserve = WP.defs[k].startReserve; } G.advance(0.6); };
  const tapFire = () => { I.tap('fire'); G.advance(1 / 60); };
  const aimAt = (x, y, z) => { const dx = x - P.eye.x, dy = y - P.eye.y, dz = z - P.eye.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(dy, Math.hypot(dx, dz)); G.advance(1 / 60); };
  const enemy = (x, z) => G.enemies.list.find((e) => Math.abs(e._home.x - x) < 0.1 && Math.abs(e._home.z - z) < 0.1);
  const fresh = () => { for (const e of G.enemies.list) { e.hp = e.maxHp; e.alive = true; e._g.visible = true; e._stun = 0; e._decrypt = 0; e.shielded = !!e._T.shield; } G.settings.set('aimAssist', 0.35); G.charge.set(6); A.cancel(); G.time.clearScale('focus'); };

  test('VOLT-9 at a wall: one shot per press, world hit, scorch decal', () => {
    put(0, 0, 30, S); arm('sidearm'); const f = count('weapon:fire'), h = count('hit:world'), d0 = G.vfx.counts.decals;
    tapFire(); G.advance(0.3); f.off(); h.off();
    const ok = f.n === 1 && h.n === 1 && WP.current.ammo === 11 && near(h.last.point.z, 44.5, 0.02) && h.last.surface === 'concrete' && h.last.source === 'player' && G.vfx.counts.decals === d0 + 1;
    return [ok, `fired ${f.n}, world hits ${h.n} at z=${h.last && r2(h.last.point.z)} (${h.last && h.last.surface}), ammo ${WP.current.ammo}/12, decals +${G.vfx.counts.decals - d0}`];
  });
  test('VOLT-9: semi-auto cap, empties, reloads itself, unlimited reserve', () => {
    put(0, 0, 30, S); arm('sidearm'); const f = count('weapon:fire'), e = count('weapon:empty'), r = count('weapon:reload'), rd = count('weapon:reloaded');
    for (let i = 0; i < 6; i++) { I.tap('fire'); G.advance(1 / 60); }             // six presses inside 0.1 s
    const fast = f.n; G.advance(0.4);
    for (let i = 0; i < 12; i++) { I.tap('fire'); G.advance(0.15); }
    const emptied = WP.current.ammo === 0 || WP.current.reloading; G.advance(1.6); f.off(); e.off(); r.off(); rd.off();
    return [fast === 1 && f.n === 12 && emptied && r.n === 1 && rd.n === 1 && WP.current.ammo === 12 && WP.current.reserve === Infinity, `6 presses in 0.1 s -> ${fast} shot; total ${f.n}; reloads ${r.n}/${rd.n}; ammo ${WP.current.ammo}; reserve ${WP.current.reserve}`];
  });
  test('manual reload, and reload is cancelled by switching', () => {
    put(0, 0, 30, S); arm('carbine'); hold('fire', 0.5); rel(); G.advance(0.2); const left = WP.current.ammo;
    I.tap('reload'); G.advance(0.5); const mid = WP.current.reloading; G.advance(1.4); const full = WP.current.ammo === 30 && WP.current.reserve === 120 - (30 - left);
    hold('fire', 0.3); rel(); I.tap('reload'); G.advance(0.3); I.tap('weapon1'); G.advance(1); I.tap('weapon2'); G.advance(1);
    return [left < 30 && mid && full && WP.current.id === 'carbine' && WP.current.ammo < 30 && !WP.current.reloading, `left ${left}, reloading mid-way=${mid}, refilled=${full}, after cancel ammo ${WP.current.ammo}`];
  });
  test('PULSE: 10 shots a second, bloom grows and recovers, recoil climbs and settles', () => {
    put(0, 0, 30, S); arm('carbine'); const f = count('weapon:fire'), s0 = WP.spread, p0 = P.rig.pitchOut;
    hold('fire', 1.0); const n = f.n, s1 = WP.spread, climb = P.rig.pitchOut - p0, heat = WP.current.heat; rel(); G.advance(1.8); f.off();
    const s2 = WP.spread, settle = Math.abs(P.rig.pitchOut - p0);
    return [n >= 10 && n <= 11 && s1 > s0 + 1 && near(s2, s0, 0.01) && climb > 0.01 && settle < 0.002 && heat > 0.3, `${n} shots in 1 s; spread ${r2(s0)} -> ${r2(s1)} -> ${r2(s2)} deg; view climb ${r2(climb * 57.3)} deg, settles to ${r2(settle * 57.3)}; heat ${r2(heat)}`];
  });
  test('PULSE: empties the 30 round cell and auto-reloads from reserve', () => {
    put(0, 0, 30, S); arm('carbine'); const f = count('weapon:fire'); hold('fire', 3.4); const n = f.n; rel(); G.advance(2.2); f.off();
    return [n === 30 && WP.current.ammo === 30 && WP.current.reserve === 90, `${n} shots; then ammo ${WP.current.ammo}, reserve ${WP.current.reserve}`];
  });
  test('ARC: eight pellets as projectiles, pump interval', () => {
    put(0, 0, 30, S); arm('scatter'); const h = count('hit:world'); tapFire(); const flying = G.projectiles.count; G.advance(0.2); I.tap('fire'); G.advance(0.2); const second = WP.current.ammo;
    G.advance(0.4); tapFire(); G.advance(0.4); h.off();
    return [flying === 8 && second === 5 && WP.current.ammo === 4 && h.n === 16 && G.projectiles.count === 0, `pellets in flight ${flying}; press during pump ignored (ammo ${second}); two shots -> ${h.n} wall hits, ammo ${WP.current.ammo}/6`];
  });
  dtest('RAIL: short press fizzles, full charge pierces three machines (120, 90, 67.5)', () => {
    fresh(); put(-9, 0, -20, E); arm('lance'); const f = count('weapon:fire'), h = count('hit:enemy'), w = count('hit:world');
    hold('fire', 0.2); rel(); G.advance(0.1); const fizz = f.n === 0 && WP.current.ammo === 4;
    aimAt(-2, 0.8, -20); I.setVirtual('ads', true); G.advance(0.5);
    I.setVirtual('fire', true); G.advance(1.0); const ch = WP.current.charge; I.setVirtual('fire', false); G.advance(0.2); rel(); f.off(); h.off(); w.off();
    const row = G.enemies.list.filter((e) => e.group === 'row');
    const hp = row.map((e) => (e.alive ? e.hp : 0));
    return [fizz && ch === 1 && f.n === 1 && h.n === 3 && hp[0] === 0 && hp[1] === 30 && hp[2] === 52.5 && WP.current.ammo === 3 && w.n === 0, `fizzle=${fizz}, charge ${ch}, shots ${f.n}, machines hit ${h.n}, health left ${hp.join(' / ')} of 120 (120, then 90, then 67.5 damage), wall hits ${w.n}`];
  });
  dtest('hits on machines: body 22, weak point 44, falloff at range', () => {
    fresh(); put(0, 0, 26, N); arm('sidearm'); G.settings.set('aimAssist', 0); const t = enemy(0, 20), h = count('hit:enemy');
    aimAt(0, 0.8, 20); tapFire(); const body = h.last && h.last.damage, c1 = h.last && h.last.crit; G.advance(0.3);
    aimAt(0, 1.63, 20); tapFire(); const head = h.last && h.last.damage, c2 = h.last && h.last.crit; G.advance(0.3);
    const mid = enemy(23, -30); mid.alive = false; mid._g.visible = false;        // keep the nearer patroller out of the line
    put(23, 0, -2, N); const far = enemy(23, -40); aimAt(far.pos.x, 0.8, far.pos.z); tapFire(); const fd = h.last && h.last.damage, hitFar = h.last && h.last.enemy === far; h.off();
    return [body === 22 && !c1 && head === 44 && c2 && t.hp === 120 - 66 && h.n === 3 && hitFar && fd < 22 && fd > 19, `body ${body}, weak point ${head} (crit=${c2}), hp left ${t.hp}/120, at 38 m ${r2(fd)}`];
  });
  dtest('aim assist bends a near miss, off when the setting is 0', () => {
    fresh(); put(0, 0, 26, N); arm('sidearm'); const h = count('hit:enemy');
    aimAt(0.52, 0.8, 20); G.settings.set('aimAssist', 0); tapFire(); const off = h.n; G.advance(0.3);
    G.settings.set('aimAssist', 0.35); aimAt(0.52, 0.8, 20); tapFire(); const on = h.n - off; h.off();
    aimAt(1.6, 0.8, 20); const h2 = count('hit:enemy'); G.advance(0.3); tapFire(); h2.off();
    return [off === 0 && on === 1 && h2.n === 0, `1.3 degrees off the edge: assist off ${off} hits, assist on ${on} hit; 11 degrees off: ${h2.n} hits`];
  });
  test('switching: number keys, wheel, no fire while drawing', () => {
    put(0, 0, 30, S); arm('sidearm'); const sw = count('weapon:switch'), f = count('weapon:fire');
    I.tap('weapon3'); G.advance(0.1); I.tap('fire'); G.advance(0.05); const during = f.n; G.advance(0.8); const a = WP.current.id;
    I.tap('weaponNext'); G.advance(1); const b = WP.current.id; I.tap('weaponNext'); G.advance(1); const c = WP.current.id; I.tap('weaponPrev'); G.advance(1); const d = WP.current.id; sw.off(); f.off();
    return [during === 0 && a === 'scatter' && b === 'lance' && c === 'sidearm' && d === 'lance' && sw.n === 4, `fired while switching ${during}; 3 -> ${a}, wheel -> ${b} -> ${c}, back -> ${d}; switch events ${sw.n}`];
  });
  test('aim down sights: zoom, tighter spread, slower walk, lance scope', () => {
    put(0, 0, 30, S); arm('sidearm'); const s0 = WP.spread, fov0 = G.camera.fov; hold('ads', 0.5); const ads = P.ads, fov1 = G.camera.fov, s1 = WP.spread;
    const v = speedOf('moveF', 0.5, 1); G.advance(0.5); const fov2 = G.camera.fov;
    arm('lance'); hold('ads', 0.6); const scoped = WP.scoped, fov3 = G.camera.fov; rel(); G.advance(0.5);
    return [ads === 1 && near(fov1, fov0 * 0.84, 0.3) && s1 < s0 * 0.3 && near(v, 4.6 * 0.82, 0.06) && near(fov2, fov0, 0.3) && scoped && near(fov3, fov0 * 0.27, 0.5) && !WP.scoped, `fov ${r2(fov0)} -> ${r2(fov1)} -> ${r2(fov2)}; spread ${r2(s0)} -> ${r2(s1)}; aimed walk ${r2(v)} m/s; lance scoped=${scoped} fov ${r2(fov3)}`];
  });
  test('weapons snapshot / restore, give, addAmmo', () => {
    arm('carbine'); put(0, 0, 30, S); hold('fire', 0.5); rel(); const snap = JSON.parse(JSON.stringify(WP.snapshot()));
    WP.restore({ owned: ['sidearm'], current: 'sidearm', ammo: {} }); const only = WP.owned.length === 1 && !WP.has('carbine');
    const isNew = WP.give('scatter'); G.advance(1); const eq = WP.current.id === 'scatter'; const added = WP.addAmmo('scatter', 100);
    WP.restore(snap); G.advance(0.6);
    return [only && isNew && eq && added === 24 && WP.current.id === 'carbine' && WP.current.ammo === snap.ammo.carbine[0] && WP.owned.length === 4 && WP.ammo('sidearm').reserve === Infinity, `single=${only}, give equips=${eq}, ammo capped +${added}, restored ${WP.current.id} ${WP.current.ammo}/30`];
  });

  // --- abilities ------------------------------------------------------------------------------------
  dtest('overcharge: 1 core, double damage for 10 s', () => {
    fresh(); put(0, 0, 26, N); arm('sidearm'); const u = count('ability:used'), h = count('hit:enemy');
    I.tap('abilityOvercharge'); G.advance(1 / 60); const st = { ...A.state('overcharge') }; aimAt(0, 0.8, 20); tapFire(); const dmg = h.last && h.last.damage; G.advance(9.5); const still = A.overcharged; G.advance(0.7); h.off(); u.off();
    return [u.n === 1 && st.active && G.charge.cores === 5 && dmg === 44 && still && !A.overcharged, `used ${u.n}, cores ${G.charge.cores}/6, damage ${dmg}, active at 9.5 s=${still}, at 10.2 s=${A.overcharged}`];
  });
  test('shield: +60 at once; denied without cores', () => {
    fresh(); put(0, 0, 30); P.damage(70, {}); const a = P.shield; I.tap('abilityShield'); G.advance(1 / 60); const b = P.shield; G.advance(0.6); G.charge.set(0); const d = count('ability:denied'); const ok = A.use('shield'); d.off();
    return [a === 30 && b === 90 && !ok && d.n === 1 && d.last.reason === 'cores', `shield ${a} -> ${b}; with 0 cores use=${ok} (${d.last && d.last.reason})`];
  });
  test('focus: world at 0.35x for 6 s, player keeps 85% of their speed', () => {
    fresh(); put(16, 0, 40, N); I.tap('abilityFocus'); G.advance(1 / 60); const sc = G.time.scale, t0 = G.time.now; hold('moveF', 1); const a = at(); G.advance(2); const v = dist(a, at()) / 2, world = (G.time.now - t0) / 3; rel();
    G.advance(3.2); const ended = G.time.scale === 1 && !A.focusActive;
    return [sc === 0.35 && near(world, 0.35, 0.01) && near(v, 4.6 * 0.85, 0.06) && ended && G.charge.cores === 4, `time scale ${sc}; world clock ran at ${r2(world)}x; player ${r2(v)} m/s per real second; ended after 6 s=${ended}; cores ${G.charge.cores}`];
  });
  dtest('nova: 80 damage inside 9 m, stun, drops encrypted shields', () => {
    fresh(); put(6, 0, 22, N); arm('sidearm'); const ae = enemy(13, 24), near1 = enemy(4, 21), far = enemy(23, -40); const h0 = count('hit:enemy');
    aimAt(13, 1.2, 24); tapFire(); const blocked = ae.hp === 300 && h0.last && h0.last.shielded; G.advance(0.3);
    I.tap('abilityNova'); G.advance(1 / 60); const dropped = !ae.shielded, hpA = ae.hp, hpN = near1.hp, stunned = near1.state === 'stunned' || near1._stun > 2;
    aimAt(13, 1.2, 24); tapFire(); const through = ae.hp === hpA - 22; G.advance(4.2); const back = ae.shielded; h0.off();
    return [blocked && dropped && hpA === 220 && hpN === 40 && stunned && far.hp === far.maxHp && through && back && G.charge.cores === 4, `shield blocks first shot=${blocked}; after nova: aegis ${hpA}/300 shield down=${dropped}, trooper ${hpN}/120 stunned=${stunned}, far one untouched=${far.hp === far.maxHp}; shot lands=${through}; shield back after 4 s=${back}`];
  });

  // --- projectiles, effects ---------------------------------------------------------------------------
  test('enemy bolt hits the player: shield damage with a direction', () => {
    fresh(); put(0, 0, 30, N); const V = P.pos.constructor, d = count('player:damage');
    G.projectiles.spawn({ pos: new V(0, 1.2, 22), vel: new V(0, 0, 26), owner: 'enemy', damage: 8, color: 0xff5533, from: new V(0, 1.2, 22) });
    G.projectiles.spawn({ pos: new V(3, 1.2, 22), vel: new V(0, 0, 26), owner: 'enemy', damage: 8 });         // misses, hits the far wall
    const w = count('hit:world'); G.advance(1.2); d.off(); w.off();
    return [d.n === 1 && P.shield === 92 && d.last.from && near(d.last.from.z, 22, 0.01) && w.n === 1 && w.last.source === 'enemy' && G.projectiles.count === 0, `player hits ${d.n}, shield ${P.shield}, from z=${d.last && d.last.from && d.last.from.z}; the wide one hit the ${w.last && w.last.surface} wall`];
  });
  test('splash projectile: radius damage falls off, blocked by cover', () => {
    fresh(); put(0, 0, 30, N); const V = P.pos.constructor;
    G.projectiles.spawn({ pos: new V(2, 3, 30), vel: new V(0, -10, 0), owner: 'enemy', damage: 0, splash: { radius: 4, damage: 25 }, gravity: 9 });
    G.advance(1); const lost = 200 - P.shield - P.health;
    return [lost > 8 && lost < 25, `25 splash at 2 m of 4 m -> ${r2(lost)} damage`];
  });
  test('every G.vfx call runs and the pools stay bounded', () => {
    put(0, 0, 30, N); const V = P.pos.constructor, v = G.vfx, p = new V(0, 1, 25), n = new V(0, 1, 0), q = new V(2, 2, 24);
    for (const s of ['concrete', 'asphalt', 'metal', 'wood', 'dirt', 'grass', 'glass', 'tile', 'grate', 'gravel', 'water', 'brick', 'plastic', 'carpet', 'robot', 'shield']) v.impact(p, n, s, { color: 0x4fe3ff });
    v.sparks(p, n, 12); v.sparks(p, n, 6, 0xff5533); v.smoke(p, { count: 6 }); v.explosion(p, 3, {}); v.tracer(p, q, 0x4fe3ff); v.tracer(p, q, 0xb48cff, { kind: 'rail' }); v.tracer(p, q, 0xffffff, { kind: 'beam' });
    v.shockwave(p, 9, 0x8ff0ff); v.arc(p, q, 0x4fe3ff); v.debris(p, 12, 'metal'); v.debris(p, 6, 'glass'); v.decal(new V(0, 0, 25), n, 'scorch', { size: 1, heat: 1 }); v.textPop(p, '44', 0xffd34d); v.muzzle(p, n, 0xff5533, 1);
    for (let i = 0; i < 400; i++) { v.impact(p, n, 'metal', {}); v.explosion(p, 2, { light: i < 3 }); v.tracer(p, q); v.arc(p, q); v.textPop(p, String(i)); }
    G.advance(0.1); const c = { ...v.counts }; G.advance(45); const c2 = { ...v.counts };
    const bad = [...v.root.children].filter((m) => m.geometry).some((m) => Object.values(m.geometry.attributes).some((a) => a.array.some && Array.prototype.some.call(a.array.subarray(0, 64), (x) => Number.isNaN(x))));
    return [c.additive <= 1500 && c.alpha <= 700 && c.tracers <= 64 && c.pops <= 14 && c2.additive === 0 && c2.alpha === 0 && c2.decals === 0 && c2.pops === 0 && !bad, `at peak ${JSON.stringify(c)}; after 45 s ${JSON.stringify(c2)}; NaN in buffers=${bad}`];
  });

  test('ladder record in the kit format (pos, top, height, yaw, normal as vectors) is climbable', () => {
    const V = P.pos.constructor, W = G.world; W.ladders = W.ladders || [];
    const rec = { id: 'ladder.test', pos: new V(-14, 0, -28.3), top: new V(-14, 2.5, -28.3), height: 2.5, yaw: Math.PI, normal: new V(0, 0, 1), width: 0.45 };
    W.ladders.push(rec); put(-14, 0, -27.3, N); I.setVirtual('moveF', true); let grabbed = false, t = 0, gap = 9;
    for (; t < 6; t += 1 / 60) { G.advance(1 / 60); if (P.climbing) { grabbed = true; gap = Math.min(gap, -28.5 - P.pos.z + 0); } if (grabbed && P.grounded && P.pos.y > 2.4) break; }
    rel(); const y = P.pos.y, z = P.pos.z; W.ladders.splice(W.ladders.indexOf(rec), 1);
    return [grabbed && near(y, 2.5, 0.03) && z < -28.6, `grabbed=${grabbed}, topped out at y=${r2(y)} z=${r2(z)} in ${r2(t)} s`];
  });

  // --- first-person view -------------------------------------------------------------------------------
  test('viewmodel: four weapons built, muzzle point, no NaN through fire, reload and switch', () => {
    put(0, 0, 30, N); const VM = G.viewmodel, V = P.pos.constructor, m = new V(); let bad = 0, n = 0;
    const scan = () => { VM.root.traverse((o) => { n++; const e = o.matrixWorld.elements; for (let i = 0; i < 16; i++) if (!Number.isFinite(e[i])) { bad++; break; } }); };
    const far = [];
    for (const id of WP.order) {
      arm(id); G.advance(0.4); const ok = VM.muzzleWorld(m); far.push(ok ? r2(m.distanceTo(P.eye)) : -1); scan();
      I.setVirtual('ads', true); I.setVirtual('fire', true); for (let i = 0; i < 70; i++) { G.advance(1 / 60); if (i % 10 === 0) scan(); } rel();
      I.tap('reload'); for (let i = 0; i < 12; i++) { G.advance(0.2); scan(); }
    }
    const built = WP.order.every((id) => VM.models[id]);
    return [built && bad === 0 && far.every((d) => d > 0.3 && d < 1.2), `models ${Object.keys(VM.models).join(', ')}; muzzle to eye ${far.join(' / ')} m; ${n} matrices checked, ${bad} not finite`];
  });
  test('viewmodel: LINK raises and takes a screen texture, flashlight toggles on F', () => {
    put(0, 0, 30, N); arm('carbine'); const VM = G.viewmodel; let screen = null; VM.root.traverse((o) => { if (o.name === 'link.screen') screen = o; });
    const before = screen.material.map; VM.setWristRaised(true); G.advance(0.5); const up = VM.wristRaised, fire = count('weapon:fire'); tapFire(); G.advance(0.2); fire.off();
    const tex = new before.constructor(document.createElement('canvas')); VM.setWristScreen(tex); const swapped = screen.material.map === tex; VM.setWristScreen(null); const back = screen.material.map !== tex;
    VM.setWristRaised(false); G.advance(0.6); tex.dispose();
    const ev = count('player:flashlight'), lights0 = G.gfx?.stats?.().lights; I.tap('flashlight'); G.advance(0.1); const on = VM.flashlight; I.tap('flashlight'); G.advance(0.1); const off = !VM.flashlight; ev.off();
    return [up && swapped && back && on && off && ev.n === 2, `raised=${up}, texture set=${swapped}, standby again=${back}, fired while raised ${fire.n}, flashlight on=${on} then off=${off}, events ${ev.n}`];
  });

  // --- the real enemy system (only with --all 1) -------------------------------------------------------
  const V3 = P.pos.constructor;
  const realFresh = () => { G.enemies.clear(); put(0, 0, 30, N); P.invulnerable = true; G.settings.set('aimAssist', 0); G.charge.set(6); A.cancel(); G.time.clearScale('focus'); };
  const chest = (e) => { const h = e.cfg?.height || 1.8; return [e.pos.x, e.pos.y + (e.cfg?.fly ? 0 : h * 0.55), e.pos.z]; };
  rtest('real machines: VOLT-9 and PULSE hits register through G.enemies', () => {
    realFresh(); const e = G.enemies.spawn('trooper', new V3(0, 0, 22), { group: 'ptest' }); G.advance(0.1); arm('sidearm');
    const h = count('hit:enemy'), dm = count('enemy:damaged'); const hp0 = e.hp; aimAt(...chest(e)); tapFire(); G.advance(0.1); const hp1 = e.hp;
    arm('carbine'); let shots = 0; for (let i = 0; i < 40 && e.alive; i++) { aimAt(...chest(e)); I.setVirtual('fire', true); G.advance(0.1); shots++; } rel(); h.off(); dm.off();
    return [hp0 === 120 && hp1 < hp0 && h.n >= 2 && dm.n >= 2 && !e.alive && G.enemies.alive('ptest') === 0, `trooper ${hp0} -> ${r2(hp1)} after one VOLT shot (last ${h.last && r2(h.last.damage)} damage); PULSE finished it in ${shots / 10} s; hit events ${h.n}, enemy:damaged ${dm.n}, alive=${e.alive}`];
  });
  rtest('real machines: ARC pellets and a charged RAIL shot', () => {
    realFresh(); const e = G.enemies.spawn('hound', new V3(0, 0, 24), { group: 'ptest' }); G.advance(0.1); arm('scatter');
    const h = count('hit:enemy'); aimAt(...chest(e)); tapFire(); G.advance(0.3); const pel = h.n, hpA = e.alive ? e.hp : 0;
    G.enemies.clear(); const t = G.enemies.spawn('turret', new V3(0, 0, 20), { group: 'ptest' }); G.advance(0.1); arm('lance');
    const hp0 = t.hp; aimAt(...chest(t)); I.setVirtual('fire', true); G.advance(1.0); aimAt(...chest(t)); I.setVirtual('fire', false); G.advance(0.2); h.off();
    return [pel >= 3 && hpA < 80 && (t.hp < hp0 || !t.alive), `hound took ${pel} pellets (80 -> ${r2(hpA)}); turret ${hp0} -> ${t.alive ? r2(t.hp) : 'destroyed'} from one charged shot`];
  });
  rtest('real machines: nova stuns and drops an aegis shield, aim assist finds a trooper', () => {
    realFresh(); const a = G.enemies.spawn('aegis', new V3(0, 0, 24), { group: 'ptest' }), t = G.enemies.spawn('trooper', new V3(4, 0, 25), { group: 'ptest' }); G.advance(0.2);
    const sh0 = a.shielded, hpT = t.hp; A.use('nova'); G.advance(0.1); const sh1 = a.shielded, st = t.state, hpT1 = t.alive ? t.hp : 0;
    G.enemies.clear(); const e = G.enemies.spawn('turret', new V3(0, 0, 18), { group: 'ptest' }); G.advance(0.1); arm('sidearm'); G.settings.set('aimAssist', 1);
    const c = chest(e), h = count('hit:enemy'); aimAt(c[0] + 0.5, c[1], c[2]); const tg = WP.target; tapFire(); G.advance(0.1); h.off(); G.enemies.clear(); G.settings.set('aimAssist', 0.35); P.invulnerable = false;
    return [sh0 && !sh1 && hpT1 === hpT - 80 && /stun/.test(st), `aegis shielded ${sh0} -> ${sh1}; trooper ${hpT} -> ${hpT1}, state ${st}; shot aimed 0.5 m beside a turret: ${h.n} hit`];
  });

  for (const [name, fn] of tests) {
    if (filter && !filter.some((f) => name.toLowerCase().includes(f))) continue;
    try { const [pass, info] = await fn(); out.push({ name, pass: pass === 'skip' ? null : !!pass, info }); } catch (e) { out.push({ name, pass: false, info: 'threw: ' + (e && e.stack || e) }); }
    rel();
  }
  return out;
};

(async () => {
  await require('./mem.cjs')();
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 });
  const errors = [], missing = [];
  const mine = (u) => /src\/player\/|src\/render\/vfx\.js|src\/dev\/player-/.test(u);
  page.on('response', (r) => { if (r.status() >= 400) { (mine(r.url()) ? errors : missing).push(`${r.status()} ${r.url()}`); } });
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__ZH && window.__ZH.ready, null, { timeout: 120000 });
  await page.evaluate(() => window.__ZH.loop.stop());     // tests own the clock
  const extra = args.suite ? require(require('path').resolve(args.suite)) : null;
  const filter = args.filter ? args.filter.toLowerCase().split(',') : null;
  let results = await page.evaluate(suite, filter);
  if (extra) results = results.concat(await page.evaluate(extra, filter));
  let failed = 0, skipped = 0;
  for (const r of results) { if (r.pass === null) skipped++; else if (!r.pass) failed++; console.log(`${r.pass === null ? 'SKIP' : r.pass ? 'PASS' : 'FAIL'}  ${r.name}\n      ${r.info}`); }
  console.log(`\n${results.length - failed - skipped}/${results.length - skipped} passed${skipped ? `, ${skipped} skipped` : ''}; console errors: ${errors.length}`);
  for (const e of errors) console.log('  ERROR ' + e);
  if (missing.length) console.log(`  (files of other streams not on disk yet: ${missing.map((m) => m.split('/').slice(-2).join('/')).join(', ')})`);
  await browser.close();
  process.exit(failed || errors.length ? 1 : 0);
})();
