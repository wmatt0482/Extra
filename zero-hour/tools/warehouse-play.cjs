#!/usr/bin/env node
// Scripted playthrough of Mission 3 "The Supply Run" in the real district with the real enemy AI.
//   node tools/warehouse-play.cjs [--route side|gate|roof] [--handoff fallback|safehouse] [--combat story|standard|veteran]
//        [--sectors streets,oldtown,warehouse (the real safehouse, with Old Town's power on as after Mission 1)] [--from <step>] [--to <step>] [--shots <dir>] [--routes 1 (only test the three ways in)]
// The player is driven by tools/warehouse-bot.cjs through the virtual input layer: it walks, climbs, aims, fires,
// decrypts on the LINK and solves the terminals with the answers from the problem objects. Nothing is forced: the
// only direct call is one G.player.damage() that takes the player down on purpose, to test the checkpoint.
// --handoff safehouse adds an Old Town `safehouse` anchor when that sector is not loaded, to test the other ending.
// Exit code 0 when every check passes and the console is clean.
const { launch, checker } = require('./campaign-lib.cjs');
const bot = require('./warehouse-bot.cjs');
const args = {}; for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const ROUTE = args.route || 'side', HANDOFF = args.handoff || 'fallback', SECTORS = args.sectors || 'streets,warehouse';
let earned = 0;          // optional objectives finished by the end of the way in
const STEPS = ['approach', 'crew', 'supplies', 'yard', 'tob', 'cage', 'couplers', 'ambush', 'return'];
const from = args.from ? STEPS.indexOf(args.from) : 0, to = args.to ? STEPS.indexOf(args.to) : STEPS.length - 1;
const SAFEHOUSE = [-52, 0.15, 33.2];                       // the stand-in for Old Town's anchor: the north sidewalk of Harbor Street
const EVENTS = ['mission:start', 'mission:step', 'mission:complete', 'mission:wave', 'mission:unlocked', 'checkpoint', 'pickup', 'player:down', 'player:respawn', 'terminal:solved',
  'enemy:destroyed', 'credits:changed', 'door:opened', 'door:closed', 'door:locked', 'radio', 'objective'];

(async () => {
  const t = checker(), b = await launch({ width: 1280, height: 720 });
  const ev = (fn, arg) => b.page.evaluate(fn, arg);
  const shot = async (name) => { if (args.shots) await b.shot(`${args.shots}/${name}.png`); };
  const url = (extra = '') => `dev=1&vlock=1&puzzledev=1&sectors=${SECTORS}${extra}`;
  const dump = async (label) => { const l = await ev(() => window.__W.log.splice(0)); for (const x of l) console.log('     ' + x); if (label) console.log(`   [${label}] ` + JSON.stringify(await ev(() => ({ step: window.__W.step(), at: window.__W.at(), hp: Math.round(window.__ZH.player.health), sh: Math.round(window.__ZH.player.shield), medkits: window.__ZH.inventory.count('medkit'), stats: window.__W.stats })))); };
  const open = async (extra) => {
    await b.open(url(extra)); await ev(bot);
    await ev(([names, combat, safe]) => {
      const G = window.__ZH; window.__T.record(names);
      if (combat) { G.prefs.combat = combat; G.bus.emit('prefs:changed', { prefs: G.prefs }); }
      if (safe && !G.world.anchors.safehouse) { const a = G.world.anchor('m3.start'); G.world.anchors.safehouse = { pos: new a.pos.constructor(...safe), yaw: 0 }; }
      if (G.world.anchors.safehouse && !safe) { G.world.setPower('oldtown', true, { flicker: false }); G.world.door('m1.court_gate')?.unlock(); G.world.door('m1.court_gate')?.open(); }   // the district as Mission 1 leaves it
      G.advance(0.3);
    }, [EVENTS, args.combat || null, HANDOFF === 'safehouse' ? SAFEHOUSE : null]);
  };
  /** Solve the open terminal through its real controls, then press Enter to leave it. */
  const terminal = async (id, pos) => {
    const used = await ev(([i, p]) => { const T = window.__W; return T.use('terminal:' + i, T.terminalPos(i) || p, { wait: 0.05 }); }, [id, pos || null]);
    const mode = await ev(() => window.__ZH.state.mode);
    await shot(`terminal-${id}`);
    const r = await ev(() => window.__ZH.puzzles.debug.solveAll());
    await ev(() => { window.__ZH.puzzles.debug.pressKey('Enter'); window.__ZH.advance(0.4); });
    const after = await ev(() => ({ mode: window.__ZH.state.mode, open: window.__ZH.puzzles.isOpen }));
    console.log(`     terminal ${id}: ${JSON.stringify({ used, level: r.level, steps: r.steps, statuses: r.statuses })}`);
    return { ...r, used, mode, after };
  };

  // ---- the three ways in ----------------------------------------------------------------------------------
  const routes = {
    async side() {
      const a = await ev(() => window.__W.go('m3.side', { radius: 0.7, timeout: 60, sprint: true }));
      const r = await terminal('m3.side');
      const d = await ev(() => { const W = window.__W; const d = W.door('warehouse.side'); W.go([-12.2, 0.15, 72], { timeout: 8, direct: true, until: () => W.step() !== 'approach' }); return d; });
      return { walked: a, solved: r.solved, door: d };
    },
    async gate() {
      return ev(() => {
        const W = window.__W, G = window.__ZH, out = {};
        out.walked = W.go([-58.6, 0.15, 48.6], { radius: 0.5, timeout: 30 });
        out.gate = W.door('warehouse.gate');
        out.fight = W.fight('m3.gate', { timeout: 150, hold: [-54.6, 0.15, 47.6], leash: 3.5, patience: 10 });
        if (!W.alive()) return out;
        out.bay = W.go([-47.6, 0.15, 66], { radius: 0.8, timeout: 40 });
        out.door = W.door('warehouse.a.bay2');
        W.go([-43, 0.15, 66], { timeout: 10, direct: true, until: () => W.step() !== 'approach' });
        return out;
      });
    },
    async roof() {
      return ev(() => {
        const W = window.__W, G = window.__ZH, L = 0.15, out = {}, SZ = 85.36;
        out.walked = W.go([-6, L, 47], { radius: 1, timeout: 40, sprint: true }) && W.go([-6, L, 98], { radius: 1, timeout: 40, sprint: true }) && W.go('m3.roof', { radius: 0.8, timeout: 40, sprint: true });
        out.steps = [];
        out.steps.push(W.go([-37.2, L, SZ + 0.3], { radius: 0.35, timeout: 8, direct: true }));
        out.steps.push(W.climb(-35.75, SZ + 0.3, L + 1.0)); out.steps.push(W.climb(-33.5, SZ, L + 2.59));
        out.steps.push(W.go([-30.9, 2.74, SZ - 0.2], { radius: 0.3, timeout: 6, direct: true })); out.steps.push(W.climb(-29.65, SZ - 0.2, L + 3.59)); out.steps.push(W.climb(-27.6, SZ, L + 5.18));
        out.steps.push(W.go([-24.8, 5.33, SZ + 0.1], { radius: 0.3, timeout: 6, direct: true })); out.steps.push(W.climb(-23.55, SZ + 0.1, L + 6.18)); out.steps.push(W.climb(-21.6, SZ, L + 7.77));
        out.top = W.at();
        out.steps.push(W.go([-19.6, 7.9, SZ - 0.2], { radius: 0.4, timeout: 6, direct: true })); out.steps.push(W.climb(-19.6, 82.6, 8.4));
        out.roof = W.at();
        out.steps.push(W.go([-13, 8.4, 70.4], { radius: 0.5, timeout: 20, direct: true }));
        out.steps.push(W.climb(-13, 68.75, 8.6)); out.edge = W.at();
        W.go([-13, 3.55, 67], { radius: 0.6, timeout: 6, direct: true, until: () => W.step() !== 'approach' }); G.advance(1.5);
        out.inside = W.at(); out.health = Math.round(G.player.health);
        return out;
      });
    },
  };
  const testRoute = async (name) => {
    t.section(`way in: ${name}`);
    await open('&mission=m3');
    const s = await ev(() => window.__T.state());
    t('Mission 3 starts at the Harbor sidewalk', s.mission === 'm3' && s.step === 'approach' && Math.hypot(s.pos[0] + 50, s.pos[2] - 46.5) < 1, [s.mission, s.step, s.pos]);
    const r = await routes[name]();
    await dump(); console.log('     ' + JSON.stringify(r));
    const e = await ev(() => { window.__ZH.advance(1.2); return window.__T.state(); });
    t(`${name}: inside Warehouse A, step "crew"`, e.step === 'crew', [e.step, e.pos, e.alive]);
    t(`${name}: checkpoint saved inside`, e.last?.id === 'm3:crew', e.last);
    console.log(`     optional: ${e.optional.join(' ')}`);
    earned = e.optional.filter((x) => x.endsWith(':done')).length;
    return { r, e };
  };

  if (args.routes) {
    for (const n of (args.routes === '1' ? 'side,roof,gate' : args.routes).split(',')) await testRoute(n);
    t('console is clean', b.errors.length === 0, b.errors);
    await b.close(); process.exit(t.summary() ? 1 : 0);
  }

  // ---- the mission, step by step -----------------------------------------------------------------------------
  const play = {
    async approach() { await testRoute(ROUTE); await shot('01-inside'); },
    async crew() {
      const r = await ev(() => { const W = window.__W; const walked = W.go([-20.2, 3.55, 63.2], { radius: 1.2, timeout: 60 }); const d = W.go([-16.2, 3.55, 69.2], { radius: 0.6, timeout: 15 }); const door = W.door('warehouse.a.crew'); const inside = W.go('m3.crew', { radius: 0.8, timeout: 12, direct: true, until: () => W.step() !== 'crew' }); window.__ZH.advance(1.2); return { walked, d, door, inside, st: window.__T.state() }; });
      await dump('crew'); await shot('02-crew');
      t('walked up to the crew room and opened its door', r.walked && r.door && r.inside, [r.walked, r.d, r.door, r.inside]);
      t('step "supplies" with a checkpoint', r.st.step === 'supplies' && r.st.last.id === 'm3:supplies', [r.st.step, r.st.last]);
    },
    async supplies() {
      await ev(() => window.__W.go('m3.supplies', { radius: 0.6, timeout: 12 }));
      const r = await terminal('m3.supplies');
      t('the emergency stores terminal is a distribute puzzle and is solved with its own answers', r.solved && r.type === 'distribute', r);
      const s = await ev(() => { window.__ZH.advance(1.2); return window.__T.state(); });
      t('step "yard" with a checkpoint and a guaranteed medkit', s.step === 'yard' && s.last.id === 'm3:yard' && s.medkits >= 1, [s.step, s.last, s.medkits]);
    },
    async yard(second) {
      // out through bay 2, raise the shutter, fight from the doorway
      const r = await ev((second) => {
        const W = window.__W, G = window.__ZH, out = {};
        let cleared = false; const off = G.bus.on('mission:wave', (e) => { if (e.done) cleared = true; });
        out.toBay = W.go([-43.6, 0.15, 66], { radius: 0.8, timeout: 60, fight: !!second, until: () => !second && !!W.nearestSeen(25) });
        if (second) out.door = W.door('warehouse.a.bay2');
        if (!second) {
          // go down once, on purpose, in the middle of the first group
          for (let i = 0; i < 200 && !W.foes('m3.yard1').length; i++) G.advance(0.1);
          W.fight('m3.yard1', { timeout: 3 });
          out.before = window.__T.state(); G.player.damage(99999, { kind: 'test' }); out.down = G.player.alive === false; G.advance(3.2);
          out.after = window.__T.state(); off(); G.advance(3.5); out.again = { foes: W.foes().map((e) => e.group), counter: G.missions.objective.counter && { ...G.missions.objective.counter } };
          return out;
        }
        out.waves = W.fight(['m3.yard1', 'm3.yard2'], { timeout: 260, hold: [-44, 0.15, 66], leash: 3, patience: 14, done: () => cleared || W.step() !== 'yard' });
        off();
        if (W.alive() && W.step() === 'yard') out.gate = W.fight('m3.gate', { timeout: 200, patience: 0, close: 18 });
        G.advance(1.2); out.st = window.__T.state();
        return out;
      }, !!second);
      await dump(second ? 'yard' : 'yard, taken down on purpose');
      if (!second) {
        t('went down in the yard fight', r.down && r.before.step === 'yard', [r.down, r.before.step]);
        t('rebooted at the yard checkpoint in the crew room, alive and whole', r.after.alive && r.after.step === 'yard' && r.after.downs === r.before.downs + 1 && r.after.health === 100 && r.after.pos[1] > 3, [r.after.alive, r.after.step, r.after.downs, r.after.health, r.after.pos]);
        t('the terminal stays solved, the first group comes back', r.after.flags['terminal.m3.supplies'] === true && r.again.foes.includes('m3.yard1') && r.again.counter?.n === 1, r.again);
        return play.yard(true);
      }
      return retry('yard', r.st, () => play.yard(true), async () => {
        t('yard and gate cleared by weapon fire', r.st.step === 'tob', [r.st.step, r.waves, r.gate]);
        t('civ.* flags: all four dock workers are out', ['hale', 'priya', 'otto', 'beck'].every((n) => r.st.flags['civ.warehouse.' + n] === true));
        t('Warehouse B answers to the foreman\'s code now', r.st.flags['story.warehouse.bkey'] === true);
        await shot('03-yard');
      });
    },
    async tob() {
      const r = await ev(() => { const W = window.__W, G = window.__ZH; const a = W.go('m3.b.door', { radius: 0.7, timeout: 70, sprint: true, fight: true }); const d = W.door('warehouse.b.door'); const i = W.go([-81.5, 0.15, 70], { radius: 0.7, timeout: 10, direct: true, until: () => W.step() !== 'tob' }); G.advance(1.2); return { a, d, i, st: window.__T.state() }; });
      await dump('tob');
      t('crossed the yard and entered Warehouse B by the staff door', r.a && r.d && r.st.step === 'cage', [r.a, r.d, r.i, r.st.step, r.st.pos]);
      t('checkpoint before the load limiter', r.st.last.id === 'm3:cage', r.st.last);
    },
    async cage() {
      await ev(() => window.__W.go('m3.cage', { radius: 0.7, timeout: 30 }));
      const locked = await ev(() => window.__ZH.world.door('warehouse.b.cage').isOpen);
      const r = await terminal('m3.cage');
      t('the cage is shut until its limiter (percent-load) is solved', !locked && r.solved && r.type === 'percent-load', [locked, r.solved, r.type]);
      const s = await ev(() => { window.__ZH.advance(3); const st = window.__T.state(); st.gate = window.__ZH.world.door('warehouse.b.cage').isOpen; return st; });
      t('the cage gate rolls open, step "couplers"', s.step === 'couplers' && s.gate, [s.step, s.gate]);
      await shot('04-cage');
    },
    async couplers() {
      const r = await ev(() => {
        const W = window.__W, G = window.__ZH, out = { got: [] }, n = () => G.inventory.count('coupler');
        for (const [name, stand] of [['m3.coupler.1', [-106.6, 0.15, 57.5]], ['m3.coupler.2', [-101, 0.15, 65.9]], ['m3.coupler.3', [-98.4, 3.5, 79.8]]]) {
          const before = n(); W.go(stand, { radius: 0.5, timeout: 60, until: () => n() > before });
          if (n() === before) W.go(G.world.anchor(name).pos, { radius: 0.4, timeout: 5, direct: true, until: () => n() > before });
          out.got.push([name, n(), W.at()]);
        }
        G.advance(0.3); out.flags = [1, 2, 3].map((i) => !!G.flags.get('pickup.m3.coupler_' + i)); G.advance(1.0); out.st = window.__T.state(); return out;
      });
      await dump('couplers'); await shot('05-ambush');
      t('three couplers collected by walking to them', r.got.every((g, i) => g[1] === i + 1) && r.flags.every(Boolean), r.got);
      t('taking the last one starts the ambush, after a checkpoint', r.st.step === 'ambush' && r.st.last.id === 'm3:ambush', [r.st.step, r.st.last]);
    },
    async ambush() {
      const r = await ev(() => {
        const W = window.__W, G = window.__ZH, out = {};
        G.advance(2.6); out.sealed = !G.world.door('warehouse.b.shutter').isOpen && !G.world.door('warehouse.b.door').isOpen && G.world.door('warehouse.b.door').blocked(); out.bay = G.world.door('warehouse.b.bay').isOpen;
        out.types = W.foes('m3.ambush').map((e) => e.type).sort();
        out.fight = W.fight('m3.ambush', { timeout: 240, patience: 3, close: 16 });
        G.advance(3); out.st = window.__T.state(); out.unsealed = G.world.door('warehouse.b.shutter').isOpen;
        return out;
      });
      await dump('ambush');
      console.log('     ' + JSON.stringify({ sealed: r.sealed, bay: r.bay, types: r.types, fight: r.fight }));
      return retry('ambush', r.st, () => play.ambush(), async () => {
        t('the yard doors sealed and the service dock opened on an Aegis and two troopers', r.sealed === 'Locked' && r.bay && r.types.join() === 'aegis,trooper,trooper', [r.sealed, r.bay, r.types]);
        t('ambush cleared: shield decrypted on the LINK, machines shut down by weapon fire', r.st.step === 'return' && (await ev(() => window.__W.stats.decrypts)) >= 1, [r.st.step, r.fight]);
        t('Warehouse B unsealed again', r.unsealed);
      });
    },
    async return() {
      const want = await ev(() => { const G = window.__ZH, a = G.world.anchors.safehouse || G.world.anchors['m3.handoff']; return { name: G.world.anchors.safehouse ? 'safehouse' : 'm3.handoff', pos: a.pos.toArray(), marker: window.__T.state().markers, credits: G.economy.credits }; });
      t(`the marker is on ${want.name}`, want.marker.some((m) => m.startsWith('objective@' + want.pos[0].toFixed(1))), want);
      const r = await ev((pos) => { const W = window.__W, G = window.__ZH; const ok = W.go(pos, { radius: 1.5, timeout: 150, sprint: true, fight: true, until: () => !G.missions.active }); G.advance(1.5); return { ok, st: window.__T.state(), couplers: G.inventory.count('coupler') }; }, want.pos);
      await dump('return');
      const c = await ev(() => ({ c: window.__T.last('mission:complete'), list: window.__ZH.missions.list().map((m) => `${m.id}:${m.state}`), m4: { ready: window.__ZH.missions.def('m4')?.ready, state: window.__ZH.missions.state('m4'), requires: window.__ZH.missions.def('m4')?.requires || null }, unlocked: window.__T.events.filter((e) => e[0] === 'mission:unlocked').map((e) => e[1].id), radio: window.__ZH.radio.queue?.length }));
      t(`mission complete at ${want.name}`, r.ok && c.c && c.c.id === 'm3' && c.c.first === true, [r.ok, c.c, r.st.pos]);
      t('reward: 600 credits paid', c.c?.reward?.credits === 600 && r.st.credits >= want.credits + 600, [c.c?.reward, want.credits, r.st.credits]);
      t('the couplers were handed over', r.couplers === 0, r.couplers);
      t('flag mission.m3 is done', r.st.flags['mission.m3'] === 'done');
      if (c.m4.ready) t('Mission 4 is unlocked', c.m4.state === 'available', c);
      else {
        // m4.js has no steps yet, so the framework lists it as locked whatever happens: check its rule instead
        const ok = await ev(() => { const G = window.__ZH, d = G.missions.def('m4'); d.ready = true; const s = G.missions.state('m4'); d.ready = false; return s; });
        t('Mission 4 would be available (m4.js has no steps yet; its unlock rule passes)', ok === 'available', ok);
      }
      t('optional objectives earned on the way in still count after going down', (c.c?.optional.done ?? -1) >= earned, [earned, c.c?.optional]);
      if (c.c) console.log(`     mission time ${c.c.time} s, downs ${c.c.downs}, optional ${c.c.optional.done}/${c.c.optional.total}, unlocked ${c.unlocked}`);
      await shot('06-complete');
    },
  };
  /** A fair fight can be lost: the checkpoint brings the player back, and the script tries again (three times at most). */
  const tries = {};
  const retry = async (id, st, again, passed) => {
    if (st.alive !== false && st.step !== id) return passed();
    tries[id] = (tries[id] || 0) + 1;
    console.log(`   lost the ${id} fight (try ${tries[id]}): ${JSON.stringify([st.step, st.alive, st.health, st.downs])}`);
    if (tries[id] >= 4) { t(`${id} can be won within four tries`, false, st); return null; }
    await ev(() => window.__ZH.advance(4));
    return again();
  };

  if (from > 0) { t.section(`jump to ${STEPS[from]}`); await open(`&mission=m3&cp=${STEPS[from]}`); }
  for (let i = from; i <= to; i++) {
    t.section(STEPS[i]);
    const at = await ev(() => window.__W?.step());
    if (i > from && at !== STEPS[i]) { t(`step ${STEPS[i]} reached`, false, at); break; }
    await play[STEPS[i]]();
  }
  t.section('console');
  t('console is clean', b.errors.length === 0, b.errors);
  if (b.peer.length) console.log('   (files other streams have not landed: ' + [...new Set(b.peer)].join(', ') + ')');
  const st = await ev(() => window.__W.stats); console.log('   bot: ' + JSON.stringify(st));
  await b.close();
  process.exit(t.summary() ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
