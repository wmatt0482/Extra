#!/usr/bin/env node
// Stream LIFE: scripted checks of the living city, in the real game with every system running. Time only moves
// through G.advance. Loads streets and Old Town only (about 4 GB with software GL; one browser at a time).
//   node tools/life-check.cjs [--part night|street|events|crew|perf|all|pier]   (pier also loads the warehouse, run it alone) [--shots <dir>]
// Exit code 0 when every check passes and the console is clean.
const { launch, checker } = require('./campaign-lib.cjs');
const argv = process.argv.slice(2), args = {}; for (let i = 0; i < argv.length; i += 2) args[argv[i].replace(/^--/, '')] = argv[i + 1];
const PART = args.part || 'all', Q = 'dev=1&vlock=1&devhud=0&nointro=1&quality=low&sectors=';

/* eslint-disable no-undef */
function page() {
  const G = window.__ZH, X = {
    radio: [], toasts: [],
    /** Put the player down, looking at a point. */
    put(x, z, tx, tz, y = 0.3) { const p = G.player, yaw = Math.atan2(-(tx - x), -(tz - z)); if (p.teleport) p.teleport([x, y, z], yaw, 0); else { p.pos.set(x, y, z); p.yaw = yaw; } G.advance(0.1); },
    until(fn, max, dt = 0.1) { let t = 0; while (t < max) { if (fn()) return +t.toFixed(1); G.advance(dt); t += dt; } return -1; },
    safe() { G.player.invulnerable = true; }, noPatrols() { for (const e of G.enemies.list) if (String(e.group).startsWith('ambient')) { G.enemies.clear(e.group); break; } },
  };
  G.bus.on('radio', (e) => X.radio.push({ who: e.who, text: e.text, tag: e.tag })); G.bus.on('ui:toast', (e) => X.toasts.push(e.text)); window.__X = X; X.safe(); return true;
}
/* eslint-enable no-undef */

(async () => {
  const t = checker(), b = await launch({ width: 1280, height: 720 }), ev = (fn, a) => b.page.evaluate(fn, a), shot = async (n) => { if (args.shots) await b.shot(`${args.shots}/${n}.png`); };
  const go = async (q, power = []) => { await b.open(Q + q); await ev(page); await ev((z) => { const G = window.__ZH; G.advance(0.5); for (const k of z) G.flags.set('power.' + k, true); G.advance(1); }, power); const up = await ev(() => ['signals', 'people', 'traffic', 'residents', 'talk', 'events'].filter((k) => !window.__ZH.life[k] && !(k === 'people' && window.__ZH.life.residents))); t('every part of LIFE started', up.length === 0, up); }, want = (p) => PART === 'all' || PART === p;

  if (want('night')) {
    t.section('blackout: doorways, windows, fear, overheard talk'); await go('streets,oldtown');
    const s = await ev(() => { const L = window.__ZH.life, R = L.residents; return { took: R.tookOver, doors: R.list.filter((r) => r.kind === 'door').length, posts: R.list.filter((r) => r.state === 'post').map((r) => r.kind), windows: R.windows.count, tess: R.civilians.people.find((p) => p.id === 'oldtown.tess')?.mode, mode: window.__ZH.state.mode, moving: L.traffic.running, talk: L.talk.count }; });
    t('the game is in play mode', s.mode === 'play', s.mode); t('LIFE draws the civilians', s.took && s.tess === 'place', s); t('people stand in doorways, nobody else is out', s.posts.length >= 4 && s.posts.every((k) => k === 'door'), s.posts); t('no traffic without street power', s.moving === false); t('at least 40 exchanges', s.talk >= 40, s.talk);
    const a = await ev(() => { const G = window.__ZH, X = window.__X, R = G.life.residents, r = R.list.find((q) => q.kind === 'door' && q.zone === 'oldtown'), n = r.door; X.noPatrols(); X.put(r.post.x + n.nx * 5.5, r.post.z + n.nz * 5.5, r.post.x, r.post.z); const talk = X.until(() => X.radio.some((l) => l.tag === 'overheard'), 40), more = X.until(() => X.radio.filter((l) => l.tag === 'overheard').length > 1, 12); return { i: r.i, talk, more, lines: X.radio.filter((l) => l.tag === 'overheard'), state: r.state, cost: G.life.cost() }; });
    t('an overheard exchange appears within earshot', a.talk >= 0 && a.more >= 0, a.lines); await shot('night-door');
    const f = await ev((i) => { const G = window.__ZH, X = window.__X, r = G.life.residents.list[i], seen = [r.state]; const e = G.enemies.spawn('drone', [r.post.x + r.door.nx * 9, 0.2, r.post.z + r.door.nz * 9], { group: 'test' }); const inT = X.until(() => { if (seen[seen.length - 1] !== r.state) seen.push(r.state); return r.state === 'in'; }, 15), target = e.target === G.player || e.target?.isPlayer || e.target === null; G.enemies.clear('test'); const out = X.until(() => { if (seen[seen.length - 1] !== r.state) seen.push(r.state); return r.state === 'post'; }, 60); return { inT, out, seen, target }; }, a.i);
    t('a drone sends the resident indoors', f.inT >= 0 && f.inT < 8, f); t('and the resident comes back out when it is gone', f.out > 0, f.seen); t('machines only ever target the player', f.target);
    const w = await ev(() => { const G = window.__ZH, X = window.__X, W = G.life.residents.windows; X.until(() => false, 25, 0.25); const lit = W.list.filter((q) => q.light > 0.8).length, q = W.list.find((o) => o.light > 0.8); G.bus.emit('noise', { pos: { x: q.w.pos[0], y: 1, z: q.w.pos[2] }, radius: 36, kind: 'shot' }); X.until(() => false, 3); return { lit, after: q.light, total: W.list.length }; });
    t('candles in the windows go out when there is shooting', w.lit > 20 && w.after < 0.1, w);
  }

  if (want('street')) {
    t.section('streets powered: signals, traffic, residents'); await go('streets,oldtown', ['oldtown', 'streets']);
    const s = await ev(() => { const G = window.__ZH, S = G.life.signals, seen = new Set(); let bad = 0; for (let i = 0; i < 800; i++) { G.advance(0.05); for (const j of S.junctions) { const a = S.state(j, 'a'), c = S.state(j, 'b'); seen.add(a + '/' + c); if (a !== 'red' && c !== 'red' && a !== 'off' && a !== 'boot' && c !== 'boot') bad++; } } return { seen: [...seen], bad }; });
    t('signals cycle and never show go to both streets', s.bad === 0 && s.seen.some((x) => x.startsWith('green')) && s.seen.some((x) => x.endsWith('green')), s);
    const r = await ev(() => {
      const G = window.__ZH, X = window.__X, T = G.life.traffic, V = G.player.pos.clone(), R = T.route, out = { info: T.info, hits: 0, off: 0, red: 0, touch: 0, laps: [], maxYaw: 0 }; X.put(-60, 36, -60, 40);
      const start = T.cars.map((c) => c.dist), prev = T.cars.map(() => null);
      for (let i = 0; i < 1900; i++) {
        G.advance(0.1);
        T.cars.forEach((c, k) => { const v = c.v, D = v.dims; for (const lz of [-D.L / 2 + 0.3, 0, D.L / 2 - 0.3]) for (const lx of [-D.W / 2 + 0.15, D.W / 2 - 0.15]) { V.set(v.x + lx * v._cos + lz * v._sin, 1.1, v.z - lx * v._sin + lz * v._cos); if (!c.near && G.physics.overlapSphere(V, 0.12)) out.hits++; }
          const p = R.at(c.s, {}); if (Math.hypot(p.x - v.x, p.z - v.z) > 1.2) out.off++; if (prev[k] !== null && Math.hypot(v.x - prev[k].x, v.z - prev[k].z) > 1.6) out.maxYaw++; prev[k] = { x: v.x, z: v.z }; });
        const [a, b2] = T.cars; if (Math.hypot(a.v.x - b2.v.x, a.v.z - b2.v.z) < 5) out.touch++;
      }
      out.laps = T.cars.map((c, k) => +((c.dist - start[k]) / R.length).toFixed(2)); return out;
    });
    t('truck and shuttle complete a loop without touching anything', r.laps.every((l) => l >= 1) && r.hits === 0 && r.off === 0 && r.maxYaw === 0, r); t('they never run into each other', r.touch === 0, r.touch);
    const st = await ev(() => { const G = window.__ZH, X = window.__X, T = G.life.traffic, R = T.route, c = T.cars[0], s0 = R.nearest(50, 41.75), q = R.at(s0 + 24, {}); T.put(0, s0); T.put(1, s0 - 120); X.put(q.x, q.z, q.x - 10, q.z); G.advance(0.2); const x0 = G.player.pos.x, stop = X.until(() => c.speed < 0.05 && c.why === 'player', 14), gap = Math.hypot(c.v.x - G.player.pos.x, c.v.z - G.player.pos.z) - c.v.dims.L / 2, moved = Math.abs(G.player.pos.x - x0); X.until(() => false, 6); const held = c.speed; X.put(q.x, q.z + 7.5, q.x, q.z); const again = X.until(() => c.speed > 1.5, 12); return { stop, gap: +gap.toFixed(2), moved: +moved.toFixed(2), held, again }; });
    t('the truck stops for the player and drives on afterwards', st.stop > 0 && st.gap > 1 && st.moved < 0.2 && st.held < 0.05 && st.again >= 0, st); await shot('truck');
    const m = await ev(() => { const G = window.__ZH, X = window.__X, T = G.life.traffic, R = T.route, c = T.cars[0], s0 = R.nearest(50, 41.75), q = R.at(s0 + 26, {}); X.put(20, 48, 50, 42); T.put(0, s0); const e = G.enemies.spawn('trooper', [q.x, 0, q.z], { group: 'test', patrol: [[q.x, 0, q.z], [q.x + 0.4, 0, q.z]] }); const stop = X.until(() => c.speed < 0.05 && c.why === 'machine', 14), gap = Math.hypot(c.v.x - e.pos.x, c.v.z - e.pos.z) - c.v.dims.L / 2; G.enemies.clear('test'); return { stop, gap: +gap.toFixed(2) }; });
    t('and for a machine', m.stop > 0 && m.gap > 1, m);
    const p = await ev(() => { const G = window.__ZH, X = window.__X, R = G.life.residents; X.noPatrols(); X.put(-60, 33.5, -40, 33); let trips = 0, seen = new Set(), max = 0; const inSolid = [], near = []; const V = G.player.pos.clone(); for (let i = 0; i < 1400; i++) { G.advance(0.05); let live = 0; for (const r of R.list) { if (!r.live) continue; if (r.state !== 'in') live++; seen.add(r.kind + ':' + r.state); if (r.state === 'trip' && r.k > 3 && r.k < r.path.length - 2) { trips++; V.set(r.x, r.y + 0.9, r.z); if (i % 10 === 0 && G.physics.overlapSphere(V, 0.08)) { near.length = 0; G.physics.dynamicsNear?.(V, 0.6, near); inSolid.push([r.i, r.k, r.path.length, +r.x.toFixed(2), +r.y.toFixed(2), +r.z.toFixed(2), near.map((b) => b.id || b.name || String(b)).slice(0, 3)]); } } } max = Math.max(max, live); } return { trips, seen: [...seen].sort(), max, inSolid, cost: G.life.cost() }; });
    t('residents walk, talk and work once the zone has power', p.trips > 200 && ['pair:post', 'door:post', 'walk:trip'].every((k) => p.seen.includes(k)), p); t('nobody walks through anything solid', p.inSolid.length === 0, p.inSolid.slice(0, 8)); t('life stays within 60 draw calls and 200k triangles', p.cost.calls <= 60 && p.cost.tris <= 200000, p.cost); await shot('street');
    const pa = await ev(() => { const G = window.__ZH, X = window.__X; X.radio.length = 0; X.until(() => !G.radio.busy, 20); G.life.talk.announce(); G.advance(1); return X.radio; }); t('WARDEN speaks on the street speakers', pa.some((l) => l.who === 'WARDEN'), pa);
    const sv = await ev(() => { const G = window.__ZH; G.flags.set('power.streets', false); G.advance(0.3); const off = G.life.traffic.running; const data = G.flags.all(); data['power.streets'] = true; G.flags.load(data); G.advance(0.3); return { off, on: G.life.traffic.running, visible: G.life.traffic.cars.every((c) => c.placed) }; }); t('traffic follows the flag, also when it comes from a save', sv.off === false && sv.on && sv.visible, sv);
  }

  if (want('events')) {
    t.section('street events'); await go('streets,oldtown', ['streets']);
    const E = async (id, fn) => { const r = await ev(fn); t(`event "${id}" completes`, r && r.done === true, r); await shot('event-' + id); };
    const k = await ev(() => window.__ZH.life.events.kiosks.map((o) => [o.name, +o.pos.x.toFixed(1), +o.pos.z.toFixed(1)])); t('kiosks found a place', k.length >= 1, k);
    const near = `const G = window.__ZH, X = window.__X, V = G.life.events; X.noPatrols(); G.advance(0.5); const c0 = G.economy.credits;`;
    const run = (id, body) => E(id, `(() => { ${near} ${body} })()`);
    await run('shutter', `const k = V.kiosks[0]; X.put(k.pos.x + k.nx * 20, k.pos.z + k.nz * 4 + 16 * Math.abs(k.nx ? 1 : 0), k.pos.x, k.pos.z); let e = null; for (const q of V.kiosks) { X.put(q.pos.x + q.nx * 6 - q.nz * 16, q.pos.z + q.nz * 6 + q.nx * 16, q.pos.x, q.pos.z); e = V.start('shutter'); if (e) break; } if (!e) return { start: false }; const q = e.kiosk; X.until(() => X.radio.some((l) => l.who === 'SHOPKEEPER'), 6); X.put(q.pos.x + q.nx * 2.4, q.pos.z + q.nz * 2.4, q.pos.x, q.pos.z); window.__T.lookAt(q.pos.x + q.nx * 0.65, q.pos.y + 1.1, q.pos.z + q.nz * 0.65); G.advance(0.3); const prompt = G.interact.target?.prompt; const used = G.interact.use(); G.advance(0.3); const wrist = !!G.wrist.active || !!G.wrist.isOpen || G.state.mode; G.wrist.close?.(); e.solve(); const free = X.until(() => e.who.out && V.current && X.toasts.some((s) => /Shopkeeper/.test(s)), 12); const end = X.until(() => !V.current, 110); return { prompt, used, wrist, free, end, paid: G.economy.credits - c0, done: free >= 0 && end >= 0 && G.economy.credits > c0 && !!V.stats.done.shutter };`);
    await run('courier', `X.put(-60, 34, -40, 33); let e = null; for (let i = 0; i < 8 && !e; i++) e = V.start('courier'); if (!e) return { start: false }; const r = e.robot; X.put(r.x + 2, r.z, r.x, r.z); window.__T.lookAt(r.x, r.y + 0.5, r.z); G.advance(0.2); const prompt = G.interact.target?.prompt; if (!G.interact.use()) e.handle.data = e.handle; if (G.interact.get('life.courier')) { G.interact.get('life.courier').onUse(); G.interact.get('life.courier')?.remove(); } let far = 0; const arrive = X.until(() => { X.put(r.x + 2.5, r.z + 1, r.x, r.z, r.y + 0.2); const V3 = G.player.pos.clone().set(r.x, r.y + 0.45, r.z); if (G.physics.overlapSphere(V3, 0.1)) far++; return X.toasts.some((s) => /Parcel/.test(s)); }, 150); X.put(r.x + 36, r.z > 0 ? 36 : -36, r.x, r.z); const end = X.until(() => !V.current, 60); return { prompt, arrive, inSolid: far, end, paid: G.economy.credits - c0, done: arrive >= 0 && end >= 0 && !!V.stats.done.courier };`);
    await run('drone', `X.put(-60, 36, -40, 33); let e = null; for (let i = 0; i < 8 && !e; i++) e = V.start('drone'); if (!e) return { start: false }; X.until(() => false, 6); const gap = Math.hypot(e.enemy.pos.x - e.who.x, e.enemy.pos.z - e.who.z); G.enemies.damage(e.enemy, 99999, {}); const thanks = X.until(() => X.toasts.some((s) => /Wasp/.test(s)), 10), end = X.until(() => !V.current, 90); return { gap: +gap.toFixed(1), thanks, end, paid: G.economy.credits - c0, done: gap < 14 && thanks >= 0 && end >= 0 && !!V.stats.done.drone };`);
    await run('drop', `X.put(-60, 36, -40, 33); let e = null; for (let i = 0; i < 12 && !e; i++) { X.put(-60 + i * 9, 36, 0, 40); e = V.start('drop'); } if (!e) return { start: false }; const pat = G.enemies.alive('life.event'); X.until(() => e.mesh.group.position.y < 0.5, 20); X.put(e.at.x + 1.6, e.at.z, e.at.x, e.at.z); window.__T.lookAt(e.at.x, e.at.y + 0.6, e.at.z); G.advance(0.2); const prompt = G.interact.target?.prompt; const it = G.interact.get('life.drop'); it?.onUse(); it?.remove(); const paid = X.until(() => X.toasts.some((s) => /Relief/.test(s)), 6), drops = G.pickups.list.filter((p) => p.tag === 'drop').length; X.put(e.at.x > 0 ? e.at.x - 40 : e.at.x + 40, 36, e.at.x, e.at.z); const end = X.until(() => !V.current, 90); return { pat, prompt, paid, drops, end, left: G.enemies.alive('life.event'), credits: G.economy.credits - c0, done: pat > 0 && paid >= 0 && drops >= 2 && end >= 0 && G.enemies.alive('life.event') === 0 };`);
    const g = await ev(() => { const G = window.__ZH, X = window.__X, V = G.life.events; let e = null; for (let i = 0; i < 8 && !e; i++) { X.put(-60 + i * 8, 36, 0, 33); e = V.start('courier'); } G.bus.emit('mission:start', { id: 'test' }); return { started: !!e, cleared: !V.current, item: !!G.interact.get('life.courier') }; }); t('a mission start clears the street at once', g.started && g.cleared && !g.item, g);
  }

  if (want('crew')) {
    t.section('named people: Tess, and the Pier 9 crew at the safehouse'); await go('streets,oldtown', ['oldtown']);
    const r = await ev(() => {
      const G = window.__ZH, X = window.__X, C = G.life.residents.civilians, by = (id) => C.people.find((q) => q.id === id), ids = ['warehouse.hale', 'warehouse.priya', 'warehouse.otto', 'warehouse.beck'], T = by('oldtown.tess'), out = { tess: T?.mode, known: ids.filter(by).length };
      X.put(T.x + 2.2, T.z, T.x, T.z, T.y + 0.2); G.advance(0.5); out.tessSeen = !!T.p?.visible; let old = 0; G.scene.traverseVisible((o) => { if (/tess/i.test(o.name) && !/life/i.test(o.name)) { let p = o; while (p && p.name !== 'life') p = p.parent; if (!p) old++; } }); out.standins = old;
      if (!out.known) return out; for (const id of ids) G.flags.set('civ.' + id, true); X.put(-49, -6.5, -52, -10); G.advance(1); out.modes = ids.map((id) => by(id).mode); out.seen = ids.map((id) => !!by(id).p?.visible); out.at = ids.map((id) => { const q = by(id); return [+q.x.toFixed(1), +q.y.toFixed(2), +q.z.toFixed(1)]; });
      const data = G.flags.all(); for (const id of ids) G.flags.set('civ.' + id, false); G.advance(0.2); out.back = ids.map((id) => by(id).mode); G.flags.load(data); G.advance(0.2); out.loaded = ids.map((id) => by(id).mode); return out;
    });
    console.log('   ', JSON.stringify(r)); t('Tess is drawn once, by LIFE', r.tess === 'place' && r.tessSeen && r.standins === 0, r);
    if (r.known) { t('the four workers are at the safehouse once their flags are set', r.modes.every((m) => m === 'safe') && r.seen.every(Boolean), r); t('and follow the flags back and forth, also from a save', r.back.every((m) => m !== 'safe') && r.loaded.every((m) => m === 'safe'), r); await shot('safehouse'); } else console.log('    (the workers exist only when the warehouse is loaded: run --part pier)');
  }

  if (args.part === 'pier') {          // on its own: loads the warehouse as well
    t.section('Pier 9: the crew runs for it'); await go('streets,oldtown,warehouse');
    const r = await ev(() => {
      const G = window.__ZH, X = window.__X, C = G.life.residents.civilians, crew = C.people.filter((q) => q.id.startsWith('warehouse.')), out = { n: crew.length, waiting: crew.map((q) => q.mode), hits: [] }; if (!crew.length) return out;
      G.flags.set('mission.m1', 'done'); G.flags.set('door.m1.court_gate.open', true); G.advance(1.5);      // Mission 1 opens the court gate long before this
      const h = crew[0]; X.put(h.x + 2, h.z + 1, h.x, h.z, h.y + 0.2); G.advance(0.5); out.seen = crew.filter((q) => q.p?.visible).length; C.startRun(); const V = G.player.pos.clone(); let t = 0, ran = 0;
      while (t < 90 && C.running) { G.advance(0.1); t += 0.1; for (const q of crew) if (q.mode === 'run' && !(q.delay > 0)) { ran++; V.set(q.x, q.y + 0.9, q.z); if (G.physics.overlapSphere(V, 0.05)) out.hits.push([q.id, +q.x.toFixed(1), +q.z.toFixed(1)]); } } out.time = +t.toFixed(1); out.ran = ran; out.walked = crew.map((q) => !!q.walked); out.path = C.run?.path?.length; return out;
    });
    console.log('   ', JSON.stringify(r).slice(0, 900)); t('all four wait in the crew room', r.n === 4 && r.seen === 4 && r.waiting.every((m) => m === 'place'), r); t('they run out through Bay Two all the way home', r.ran > 100 && r.walked?.every(Boolean) && r.time < 50, r); t('without passing through anything', r.hits.length === 0, r.hits.slice(0, 8));
    const s = await ev(() => { const G = window.__ZH, X = window.__X, C = G.life.residents.civilians, crew = C.people.filter((q) => q.id.startsWith('warehouse.')), out = { gateShut: null }; const flags = () => crew.map((q) => q.mode);
      for (const q of crew) G.flags.set(q.flag, true); X.put(-49.5, -7, -52, -11); G.advance(1); out.safe = flags(); out.seen = crew.filter((q) => q.p?.visible).length; const data = JSON.parse(JSON.stringify(G.flags.all())); for (const q of crew) G.flags.set(q.flag, false); G.advance(0.3); out.back = flags(); G.flags.load(data); G.advance(0.3); out.loaded = flags(); G.advance(1); window.__T.lookAt(-51, 1.2, -11.5); G.advance(0.1); return out; });
    t('they are at the safehouse once their flags are set', s.safe.every((m) => m === 'safe') && s.seen === 4, s); t('and follow the flags, also from a save', s.back.every((m) => m === 'place') && s.loaded.every((m) => m === 'safe'), s); await shot('safehouse');
  }

  if (want('perf')) {
    t.section('cost per tick and on screen'); await go('streets,oldtown', ['oldtown', 'streets', 'comms', 'garage']);
    const r = await ev(async () => {
      const G = window.__ZH, X = window.__X, L = (await import('/src/life/life.js')).default, plain = L.update, V = G.life.events; let tag = 'warm', n = 0, sum = 0; const slow = [], by = {}, all = []; X.noPatrols();
      L.update = function (dt, g) { const t0 = performance.now(); plain.call(L, dt, g); const ms = performance.now() - t0; n++; sum += ms; all.push(ms); const b = (by[tag] ||= { n: 0, sum: 0, max: 0 }); b.n++; b.sum += ms; b.max = Math.max(b.max, ms); if (ms > 6) slow.push([tag, +ms.toFixed(1)]); };
      let worst = { calls: 0, tris: 0 }; const walk = (name, x0, z0, x1, z1, s) => { tag = name; const N = Math.round(s * 60); for (let i = 0; i < N; i++) { const k = i / N; if (i % 6 === 0) { const p = G.player; p.pos.set(x0 + (x1 - x0) * k, 0.3, z0 + (z1 - z0) * k); } G.advance(1 / 60); if (i % 60 === 0) { const c = G.life.cost(); worst = { calls: Math.max(worst.calls, c.calls), tris: Math.max(worst.tris, c.tris) }; } } };
      walk('harbor', -108, 36, -12, 36, 45); walk('court', -84, 0, -12, 0, 35); walk('marrow', -12, -36, -108, -36, 45); walk('foundry', 114, -60, 114, 60, 40);
      for (const id of ['shutter', 'courier', 'drone', 'drop']) { tag = 'event ' + id; X.put(-60, 36, -40, 33); for (let i = 0; i < 6 && !V.current; i++) { const t0 = performance.now(); V.start(id); const ms = performance.now() - t0; const b = (by['start ' + id] ||= { n: 0, sum: 0, max: 0 }); b.n++; b.sum += ms; b.max = Math.max(b.max, ms); if (!V.current) X.put(-60 + i * 9, 36, 0, 33); } for (let i = 0; i < 900; i++) { G.advance(1 / 60); if (i % 60 === 0) { const c = G.life.cost(); worst = { calls: Math.max(worst.calls, c.calls), tris: Math.max(worst.tris, c.tris) }; } } V.finish('dropped'); }
      L.update = plain; all.sort((a, b2) => a - b2); for (const k of Object.keys(by)) by[k] = { avg: +(by[k].sum / by[k].n).toFixed(2), max: +by[k].max.toFixed(1) };
      return { avg: +(sum / n).toFixed(3), p99: +all[Math.floor(all.length * 0.99)].toFixed(2), max: +all[all.length - 1].toFixed(1), slow: slow.slice(0, 20), nSlow: slow.length, by, worst };
    });
    console.log('   ', JSON.stringify(r)); t('under 1 ms per tick on average', r.avg < 1, r.avg); t('no tick over 10 ms', r.max < 10, r.slow); t('starting an event stays under 10 ms', Object.entries(r.by).every(([k, v]) => !k.startsWith('start') || v.max < 10), r.by); t('at most 60 draw calls and 200k triangles', r.worst.calls <= 60 && r.worst.tris <= 200000, r.worst);
  }

  t('console is clean', b.errors.length === 0, b.errors.slice(0, 6)); await b.close(); const bad = t.done ? t.done() : t.summary?.() ?? 0; process.exit(typeof bad === 'number' ? (bad ? 1 : 0) : 0);
})().catch((e) => { console.error(e); process.exit(2); });
