#!/usr/bin/env node
// Extra help for younger players: the guide trail and helpers (src/game/assist.js, trail.js), the LINK hint key and
// pictures (src/puzzle/wrist.js), and play without a mouse (arrow-key turning, fire by itself).
//   node tools/assist-test.cjs [--part a|b|c] [--shots <dir>]     a: trail, b: helpers and keys, c: LINK. They can run side by side.
const { launch, checker } = require('./campaign-lib.cjs');
const args = {}; for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const PART = args.part || 'abc', Q = args.shots ? 'medium' : 'low';

(async () => {
  const t = checker(), b = await launch({ width: 1280, height: 720 }), ev = (fn, a) => b.page.evaluate(fn, a);
  b.page.setDefaultTimeout(300000);
  const shot = async (n) => { if (args.shots) await b.shot(`${args.shots}/${n}.png`); };
  let r;

  if (PART.includes('a')) {
    t.section('a. guide trail');
    await b.open(`dev=1&vlock=1&assist=1&mission=m1&q=${Q}`);
    r = await ev(() => { const G = __ZH; G.advance(2); const s = G.assist.trail, P = G.player, m = G.missions.markers.find((x) => x.visible && x.kind === 'objective');
      const d = (p) => Math.hypot(p.x - P.pos.x, p.z - P.pos.z);
      return { on: G.assist.on, state: s.state, n: s.spots.length, length: s.length, near: s.spots.length ? d(s.spots[0].pos) : null, crow: m && Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z), stats: { ...s.stats } }; });
    console.log('   ' + JSON.stringify(r));
    t('a trail lies on the ground at the start of Mission 1', r.on && r.n >= 4 && r.near < 5 && /on|part/.test(r.state), r);
    t('it is about as long as the walk', r.length >= r.crow * 0.7 && r.length < r.crow * 4 + 10, r);
    await ev(() => { const G = __ZH, s = G.assist.trail.spots, e = s[Math.min(4, s.length - 1)].pos; T_look(e); function T_look(p) { __T.lookAt(p.x, p.y + 0.6, p.z, 40); } G.advance(0.4); }); await shot('trail-start');
    // follow the arrows only, the way a child would, and see whether they lead to the marker
    r = await ev(() => {
      const G = __ZH, T = __T, P = G.player, tr = G.assist.trail, goal = G.missions.markers.find((x) => x.visible && x.kind === 'objective').pos.clone(), log = []; let i = 0;
      const left = () => Math.hypot(goal.x - P.pos.x, goal.z - P.pos.z), step0 = G.missions.active.stepId, from = left();
      for (; i < 60 && left() > 6 && G.missions.active.stepId === step0; i++) { const s = tr.spots.find((q) => Math.hypot(q.pos.x - P.pos.x, q.pos.z - P.pos.z) > 2.4) || tr.spots.at(-1); if (!s) { log.push(tr.state); G.advance(0.8); continue; } T.walkTo(s.pos.x, s.pos.z, { within: 0.8, timeout: 4 }); if (G.wrist.isOpen) G.wrist.close(); }
      return { from, left: left(), hops: i, step0, step: G.missions.active.stepId, state: tr.state, log: log.slice(0, 5), stats: { searches: tr.stats.searches, avg: tr.stats.ms / tr.stats.searches, worst: tr.stats.worst } };
    });
    console.log('   ' + JSON.stringify(r));
    t('walking from arrow to arrow reaches the first objective', r.left <= 8 || r.step !== r.step0, r);
    t('the route is searched for rarely, and each search is short', r.stats.searches <= 6 && r.stats.worst < 120, r.stats);
    r = await ev(() => { const G = __ZH; const mesh = G.scene.getObjectByName('guide.trail'), seen = mesh.visible && mesh.count; G.assist.trail.clear(); const hid = mesh.visible; G.advance(1); return { seen, hid, tris: mesh.geometry.index.count / 3 }; });
    t('cleared when the campaign clears it', !r.hid && r.tris === 4, r);
  }

  if (PART.includes('b')) {
    t.section('b. helpers');
    await b.open(`dev=1&vlock=1&assist=1&sectors=streets&power=all&no=enemies&q=${Q}`);
    r = await ev(async () => {
      const { assistFor } = await import('/src/game/assist.js'), G = __ZH, P = G.player, out = {};
      out.auto = [2, 3, 4, 5, 8].map((g) => assistFor({ assist: 'auto', mathGrade: g })); out.forced = [assistFor({ assist: false, mathGrade: 2 }), assistFor({ assist: true, mathGrade: 8 })];
      G.advance(0.6); out.aim = [G.assist.aim(0.4), G.assist.aim(0.95)]; out.scale = [G.assist.damage]; P.heal?.(999);
      const hurt = (n) => { const h = P.health + (P.shield || 0) + (P.armor || 0); P.damage(n, {}); return h - (P.health + (P.shield || 0) + (P.armor || 0)); };
      out.full = hurt(10); for (let i = 0; i < 5; i++) { G.bus.emit('player:down', {}); out.scale.push(G.assist.damage); } out.soft = hurt(10); out.line = G.assist.respawnLine();
      G.advance(8); G.bus.emit('checkpoint', { id: 'x' }); out.after = G.assist.damage;
      return out;
    });
    console.log('   ' + JSON.stringify(r));
    t('auto covers grades 2 to 4, and the switch overrides it', String(r.auto) === 'true,true,true,false,false' && String(r.forced) === 'false,true', r);
    t('aim help has a floor and never lowers the player\'s setting', r.aim[0] === 0.8 && r.aim[1] === 0.95, r.aim);
    t('damage drops after each time down, to a floor, and returns at the next checkpoint', r.scale[0] === 1 && r.scale[1] === 0.75 && r.scale[5] === 0.4 && r.after === 1 && r.soft < r.full * 0.5, r);
    t('Juno says so', /weak|jam|power/i.test(r.line || ''), r.line);
    r = await ev(() => { const G = __ZH, P = G.player, inv = G.inventory; const had = inv.count('medkit'); if (!had) inv.add('medkit', 1); G.advance(1); const n0 = inv.count('medkit'); P.invulnerable = false; for (let i = 0; i < 60 && P.health > 33; i++) P.damage(4, {}); const low = P.health; G.advance(0.3); G.advance(2); return { n0, n1: inv.count('medkit'), low, health: P.health }; });
    t('a medkit is used by itself when health is low', r.n0 >= 1 && r.n1 === r.n0 - 1 && r.health > r.low + 15, r);

    t.section('b. arrow keys look, W A S D walk');
    r = await ev(() => {
      const G = __ZH, P = G.player, key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true })), turn = (code, s) => { const y = P.yaw, p = P.pitch, x = P.pos.clone(); key('keydown', code); G.advance(s); key('keyup', code); G.advance(0.1); let d = P.yaw - y; d = Math.atan2(Math.sin(d), Math.cos(d)); return { yaw: d, pitch: P.pitch - p, moved: x.distanceTo(P.pos) }; };
      G.settings.set('arrowLook', false); P.pitch = 0; const off = turn('ArrowUp', 0.6); G.settings.set('arrowLook', true); P.pitch = 0; G.advance(0.8);
      const out = { off, right: turn('ArrowRight', 0.6), left: turn('ArrowLeft', 0.6), tap: turn('ArrowRight', 0.067), up: turn('ArrowUp', 0.5), w: turn('KeyW', 0.5) }; G.settings.set('arrowLook', false); return out;
    });
    console.log('   ' + JSON.stringify(r));
    t('off: the up arrow walks and does not look', r.off.moved > 0.8 && Math.abs(r.off.pitch) < 1e-6, r.off);
    t('on: left and right turn about a radian in 0.6 s without walking', r.right.yaw < -0.6 && r.left.yaw > 0.6 && r.right.yaw > -1.7 && r.right.moved < 0.05, r);
    t('on: a tap is a small, precise turn', r.tap.yaw < 0 && r.tap.yaw > -0.12, r.tap);
    t('on: up looks up, W still walks', r.up.pitch > 0.1 && r.w.moved > 0.6, r);

    await b.open(`dev=1&vlock=1&assist=0&sectors=streets&power=all&q=low`);
    r = await ev(() => {
      const G = __ZH, T = __T, P = G.player, out = {}; G.enemies.clear?.(); G.ambient?.grace(1e6); G.advance(1.2); P.invulnerable = true;
      const f = P.forward, put = (d) => G.enemies.spawn('trooper', P.pos.clone().addScaledVector(f.clone().setY(0).normalize(), d), { group: 'test' });
      const shots = (s) => { let n = 0; const off = G.bus.on('weapon:fire', () => n++); G.advance(s); off?.(); return n; };
      const e = put(12); G.advance(0.4); const aim = (en) => T.lookAt(en.pos.x, en.pos.y + en.cfg.height * 0.55, en.pos.z, 40);
      G.settings.set('autoFire', false); aim(e); out.off = shots(1); G.settings.set('autoFire', true); aim(e); const h0 = e.hp; out.on = shots(1); out.hurt = h0 - e.hp;
      P.yaw += 1.6; G.advance(0.3); out.away = shots(1); G.enemies.damage(e, 1e5, {}); G.advance(0.5); aim(e); out.dead = shots(0.8); G.settings.set('autoFire', false); return out;
    });
    console.log('   ' + JSON.stringify(r));
    t('fires by itself only with the setting on and a machine in the crosshair', r.off === 0 && r.on >= 2 && r.hurt > 0 && r.away === 0 && r.dead === 0, r);
  }

  if (PART.includes('c')) {
    t.section('c. LINK: hints before a miss, pictures, reading aloud');
    await b.open(`dev=1&vlock=1&sectors=streets&power=all&no=enemies&q=${Q}`);
    r = await ev(() => {
      const G = __ZH, key = (k, code) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, code, bubbles: true, cancelable: true })), W = G.wrist, out = {}; let n = 0; G.bus.on('wrist:hint', () => n++);
      G.advance(1); G.input.tap('wrist'); G.advance(0.2); out.open = W.isOpen; const c = W.current; out.prompt = c?.problem.prompt; out.before = c?.hint || null; W.current.shownAt -= 9500; G.advance(0.1); out.offer = W.current?.hint || null;
      key('h', 'KeyH'); G.advance(0.1); out.h1 = W.current?.hint; key('h', 'KeyH'); G.advance(0.1); out.h2 = W.current?.hint; out.events = n; out.typed = W.current?.input || ''; out.hints = c?.problem.hints; out.visual = c?.problem.visual?.type || null;
      const cores = G.charge.cores; for (const ch of String(c.problem.answer)) key(ch, /\d/.test(ch) ? 'Digit' + ch : ch === '/' ? 'Slash' : ch === '-' ? 'Minus' : 'Period'); key('Enter', 'Enter'); G.advance(0.4); out.gain = G.charge.cores - cores; return out;
    });
    console.log('   ' + JSON.stringify(r));
    t('nothing is given away at first, then help is offered', r.open && !r.before && /Press H/.test(r.offer || ''), r);
    t('H shows the first hint, then the next, and types nothing', r.h1 === r.hints[0] && r.h2 !== r.h1 && r.events === 2 && r.typed === '', r);
    t('a right answer after a hint still earns a core', r.gain >= 1, r);
    r = await ev(async () => { const S = await import('/src/core/speech.js'); return ['3/4 + 1/8 = ?', '7 × ? = 49', 'From 8:20 AM to 8:45 AM. Minutes?', '4, 6, 8, 10, ?'].map(S.spoken); });
    t('problems turn into plain words for reading aloud', /three fourths/i.test(r[0]) || /3 fourths/i.test(r[0]), r);
    console.log('   ' + JSON.stringify(r)); await shot('link');
  }

  t('no errors in the console', b.errors.length === 0, b.errors.slice(0, 5));
  await b.close(); process.exit(t.summary() ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
