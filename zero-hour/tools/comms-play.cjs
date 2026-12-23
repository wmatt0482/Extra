#!/usr/bin/env node
// Mission 2 "Signal Lost", played from the sidewalk to Dr. Venn by a scripted player (tools/comms-bot.cjs).
//   node tools/comms-play.cjs [--shots <dir>] [--only main|truck]
// The player walks, looks, climbs, fires and solves through the virtual input layer and real key events; terminal and
// wrist answers come from the problem objects. Nothing is forced: no damage calls, no flags written, no teleports.
// Main run: gate keypad, sentry breaker, going down in the yard and coming back at the checkpoint, the tower, battery
// lamps, UPS, security locker, Aegis, roof, dish and Wasps, uplink, reward and the Mission 3 unlock, then a replay.
// Truck run: over the west fence, the sentry shot from cover, the staff door. Exit code 0 when all of it passes.
const { launch, checker } = require('./campaign-lib.cjs');
const bot = require('./comms-bot.cjs');
const args = {}; { const a = process.argv.slice(2); for (let i = 0; i < a.length; i += 2) args[a[i].replace(/^--/, '')] = a[i + 1]; }
const URL = 'dev=1&vlock=1&sectors=streets,comms&puzzledev=1&mission=m2';
const EVENTS = ['mission:start', 'mission:step', 'mission:complete', 'mission:unlocked', 'checkpoint', 'radio', 'player:down', 'player:respawn', 'enemy:destroyed', 'enemy:shield', 'terminal:solved', 'cinematic:start', 'credits:changed'];

(async () => {
  const t = checker(), b = await launch({ width: 1280, height: 720 });
  const ev = (fn, arg) => b.page.evaluate(fn, arg);
  const shot = async (n) => { if (args.shots) await b.shot(`${args.shots}/${n}.png`); };
  const open = async () => { await b.open(URL); await ev(bot); await ev((n) => window.__T.record(n), EVENTS); await ev(() => window.__T.adv(0.5)); };
  /** Use a terminal and play its own answers through real key and pointer events. */
  const terminal = async (id, pos) => {
    const used = await ev(([i, p]) => { const u = window.__W.use('terminal:' + i, p); window.__T.adv(0.2); return u; }, [id, pos]);
    const r = await ev(() => window.__ZH.puzzles.debug.solveAll());
    const mode = await ev(() => { const G = window.__ZH; G.puzzles.debug.pressKey('Enter'); window.__T.adv(0.3); return G.state.mode; });
    console.log(`     terminal ${id}: ${r.type}, level ${r.level}, ${(r.statuses || []).join(' / ')}`);
    return { ...r, used, mode };
  };
  const state = () => ev(() => window.__T.state());
  const dump = async () => { for (const l of await ev(() => window.__W.log.splice(0))) console.log('     . ' + l); };

  // ---- the mission, step by step ----------------------------------------------------------------------------------
  async function main() {
    t.section('1. the gate: keypad');
    await open();
    let s = await state();
    const v = await ev(() => window.__ZH.missions.validate().m2);
    t.eq('Mission 2 starts at "gate"', [s.mission, s.step], ['m2', 'gate']);
    t.near('on the Marrow sidewalk', s.pos, [-57.6, 0, -46.5]);
    t.eq('the mission validates clean', v, { errors: [], warnings: [], missing: [] });
    let r = await ev(() => { const W = window.__W; const a = W.go([-54.5, 0.15, -50.4], { radius: 0.35, timeout: 25 }); return { a, log: W.read('comms.gatelog', [-55.5, 1.0, -50.9]) }; });
    t('read the gate log in the guard booth', r.log.read, r);
    await ev(() => window.__W.go([-56.75, 0.15, -51.4], { radius: 0.4, timeout: 20 }));
    r = await terminal('m2.gate', [-56.75, 1.35, -52.55]);
    t('the gate keypad is solved', r.solved && r.type === 'keypad' && r.mode === 'play', r);
    r = await ev(() => { const W = window.__W; window.__T.adv(3); const open = window.__ZH.world.door('comms.gate').isOpen; const go = W.go([-60, 0.15, -56], { radius: 0.6, timeout: 15, until: () => W.step() !== 'gate' }); window.__T.adv(1.2); return { open, go, step: W.step(), mode: window.__ZH.state.mode }; });
    t('the gate slides open and walking in starts "sentry" with a camera move', r.open && r.go && r.step === 'sentry' && r.mode === 'cutscene', r);

    t.section('2. the sentry: behind the parked trucks to its breaker');
    r = await ev(() => {
      const W = window.__W, G = window.__ZH, o = { cine: W.watch() }; const full = G.player.health + G.player.shield;
      o.st = window.__T.state(); o.turret = G.enemies.list.filter((e) => e.group === 'm2.turret').map((e) => [e.type, e.state]);
      o.walk = W.trail([[-72, 0.15, -57], [-88, 0.15, -60], [-93, 0.15, -66], [-94.4, 0.15, -72.6]], { timeout: 20, sprint: true });
      o.hurt = full - G.player.health - G.player.shield;
      o.use = W.use('m2.breaker', [-95.7, 1.55, -73.25], { wait: 0.5 }); window.__T.adv(0.6);
      o.after = G.enemies.list.filter((e) => e.group === 'm2.turret').map((e) => e.state); o.st2 = window.__T.state(); return o;
    });
    t('one sentry, a checkpoint and a medkit', r.turret.length === 1 && r.st.last.id === 'm2:sentry' && r.st.medkits >= 1, [r.turret, r.st.last, r.st.medkits]);
    t('the covered way round costs nothing', r.walk && r.hurt === 0, [r.walk, r.hurt]);
    t('cutting the breaker puts the sentry to sleep', r.use === 'Cut the sentry breaker' && r.after[0] === 'stunned', [r.use, r.after]);
    t('optional "breaker" is paid', r.st2.optional.includes('breaker:done') && r.st2.credits === 40, [r.st2.optional, r.st2.credits]);
    await shot('02-breaker');

    t.section('3. the yard: down once, back at the checkpoint, then clear it');
    r = await ev(() => { const W = window.__W, G = window.__ZH, T = window.__T, o = {}; for (let i = 0; i < 60 && W.step() !== 'yard'; i++) T.adv(0.1); T.adv(0.5);
      o.cp = T.state(); o.foes = W.foes('m2.yard').map((e) => e.type); W.go([-72, 0.15, -78], { radius: 1, timeout: 25, until: () => W.nearestSeen(30) }); o.soak = W.soak(150); o.down = T.count('player:down'); T.adv(3); o.after = T.state();
      o.turret = G.enemies.list.filter((e) => e.group === 'm2.turret').map((e) => e.state); o.again = W.foes('m2.yard').length; o.respawn = T.count('player:respawn'); return o; });
    t('two Custodians, with a checkpoint first', r.cp.last.id === 'm2:yard' && r.foes.join() === 'trooper,trooper', [r.cp.last, r.foes]);
    t('standing in the open puts the player down, by the machines alone', r.soak !== null && r.down === 1, [r.soak, r.down]);
    t('back at the "yard" checkpoint, alive with full health', r.respawn === 1 && r.after.alive && r.after.step === 'yard' && r.after.health === 100 && Math.hypot(r.after.pos[0] - r.cp.pos[0], r.after.pos[2] - r.cp.pos[2]) < 1, [r.after.step, r.after.health, r.after.pos, r.cp.pos]);
    t('the Custodians are back, the sentry is still asleep, the credits are kept', r.again === 2 && r.turret[0] === 'stunned' && r.after.credits === 40, [r.again, r.turret, r.after.credits]);
    r = await ev(() => { const W = window.__W; const f = W.fight('m2.yard', { timeout: 150 }); window.__T.adv(1.2); return { f, st: window.__T.state() }; });
    await dump();
    t('the yard is cleared with the sidearm', r.f.why === 'clear' && r.st.step === 'inside', [r.f, r.st.step]);
    await shot('03-yard');

    t.section('4. optional: the relay tower');
    r = await ev(() => { const W = window.__W, G = window.__ZH, o = {}; o.a = W.go([-97, 0.15, -110.6], { radius: 0.5, timeout: 60, sprint: true }); o.up = W.ladder(-97, -113, 12.2); o.y = G.player.pos.y;
      o.box = W.go([-98.7, 12.15, -114.3], { radius: 0.5, timeout: 10, direct: true }); W.use('cache:comms.tower', [-98.9, 12.75, -115.5], { wait: 0.8 }); window.__T.adv(1); o.got = !!G.flags.get('cache.comms.tower'); return o; });
    await dump();
    t('climbed the ladder to the 12 m platform and opened the kit box', r.up && r.y > 11.8 && r.got, r);
    await shot('04-tower');
    r = await ev(() => { const W = window.__W, p = window.__ZH.player; const down = W.descend(-97, -113, 0.15); return { down, y: p.pos.y, hp: p.health, at: W.at() }; });
    t('and back down in one piece', r.down && r.hp === 100, r);

    t.section('5. into the dark: the staff door, the UPS');
    r = await ev(() => { const W = window.__W; const a = W.go([-83.2, 0.15, -86], { radius: 0.5, timeout: 60 }); const d = W.door('comms.staff'); W.go([-79, 0.15, -88.4], { radius: 0.6, timeout: 12 }); window.__T.adv(1.2); return { a, d, st: window.__T.state() }; });
    t('inside through the staff door, step "ups" with a checkpoint', r.st.step === 'ups' && r.st.last.id === 'm2:ups', [r.a, r.d, r.st.step, r.st.last]);
    r = await ev(() => { const W = window.__W; W.go([-78.9, 0.15, -87.6], { radius: 0.4, timeout: 10 }); return W.read('comms.breaklog', [-78.9, 1.0, -86.3]); });
    t('read the night shift handover', r.read, r);
    const hallDoor = await ev(() => { const d = window.__ZH.world.door('comms.hall'); return { powered: d.powered, open: d.isOpen }; });
    t('the server hall door has no power yet', !hallDoor.powered && !hallDoor.open, hallDoor);
    await ev(() => { const W = window.__W; W.go([-76, 0.15, -91.6], { radius: 0.4, timeout: 20 }); W.door('comms.ups'); W.go([-76, 0.15, -100.7], { radius: 0.4, timeout: 15 }); });
    await shot('05-ups');
    r = await terminal('m2.ups', [-76, 1.35, -101.8]);
    t('the battery bank is balanced', r.solved && r.type === 'battery', r);
    r = await ev(() => { window.__T.adv(1.3); const G = window.__ZH, o = { mode: G.state.mode, power: G.flags.get('power.comms'), step: window.__W.step() }; o.cine = window.__W.watch(); return o; });
    t('the station lights come back, seen from the yard', r.power === true && r.mode === 'cutscene' && r.step === 'hall', r);

    t.section('6. optional: the security locker');
    const cines = await ev(() => window.__T.count('cinematic:start'));      // the way to the locker passes the hall doors, so step 7 may begin here
    r = await ev(() => { const W = window.__W, G = window.__ZH, o = {}; W.go([-70, 0.15, -91.3], { radius: 0.4, timeout: 25 }); o.door = W.door('comms.sec'); W.go([-71.3, 0.15, -83.9], { radius: 0.4, timeout: 15 }); o.box = W.lockbox('comms.locker', [-71.3, 1.1, -82.7]); o.grab = W.grab('weapon'); o.has = G.weapons.has('carbine'); o.opt = window.__T.state().optional; return o; });
    await dump();
    t('two problems open the locker and the PULSE carbine is inside', r.box.open && r.box.solved === 2 && r.has, r);
    await shot('06-locker');

    t.section('7. the Aegis');
    r = await ev(() => { const W = window.__W, G = window.__ZH, o = {}; o.a = W.go([-54, 0.15, -91.5], { radius: 0.5, timeout: 40, until: () => W.step() === 'aegis' || W.step() === null }); window.__T.adv(1.2); o.mode = G.state.mode; W.watch(); o.st = window.__T.state(); o.shield = G.enemies.list.filter((e) => e.type === 'aegis').map((e) => e.shielded); o.door = W.door('comms.hall'); W.go([-54, 0.15, -94.4], { radius: 0.5, timeout: 10, direct: true }); return o; });
    t('step "aegis": checkpoint, camera move, one shielded Aegis', r.st.step === 'aegis' && r.st.last.id === 'm2:aegis' && await ev((n) => window.__T.count('cinematic:start') === n + 1, cines) && r.shield.join() === 'true', r);
    await shot('07-aegis');
    r = await ev(() => { const W = window.__W; const n0 = W.stats.decrypts; const f = W.fight('m2.hall', { timeout: 200, hold: [-57, 0.15, -95.6], leash: 9 }); window.__T.adv(1.2); return { f, dec: W.stats.decrypts - n0, st: window.__T.state(), said: window.__T.count('radio', (e) => /to decrypt/.test(e.text)) }; });
    await dump();
    t('its shield is decrypted on the LINK and it goes offline', r.f.why === 'clear' && r.dec >= 1 && r.st.step === 'roof', [r.f, r.dec, r.st.step]);
    t('LINK explained how', r.said >= 1, r.said);

    t.section('8. the roof: dish and Wasps');
    r = await ev(() => { const W = window.__W, o = {}; W.go([-68.7, 0.15, -106.55], { radius: 0.5, timeout: 40 }); o.d1 = W.door('comms.stairs'); o.up = W.go([-71.2, 6.55, -106.55], { radius: 0.5, timeout: 50 }); o.d2 = W.door('comms.roof'); W.go([-67, 6.55, -106.5], { radius: 0.7, timeout: 12 }); window.__T.adv(1.2); o.st = window.__T.state(); W.go([-56.4, 6.55, -100.2], { radius: 0.5, timeout: 25 }); return o; });
    t('two flights up, step "dish" with a checkpoint', r.up && r.st.step === 'dish' && r.st.last.id === 'm2:dish', [r.d1, r.up, r.d2, r.st.step, r.st.last]);
    r = await terminal('m2.dish', [-55.2, 7.9, -100.2]);
    t('the dish angle is worked out', r.solved && r.type === 'dish-angle', r);
    r = await ev(() => { const W = window.__W; const cine = W.watch(); window.__T.adv(6); const f = W.fight(['m2.wasps1', 'm2.wasps2'], { timeout: 200, hold: [-58, 6.55, -97], leash: 7, patience: 60, done: () => W.step() !== 'dish' }); window.__T.adv(1.2); return { cine, f, down: window.__T.count('enemy:destroyed', (e) => e.type === 'drone'), st: window.__T.state() }; });
    await dump();
    t('four Wasps cleared, step "uplink"', r.f.why === 'clear' && r.st.step === 'uplink', [r.f, r.st.step]);
    await shot('08-roof');

    t.section('9. Dr. Venn');
    const heard = await ev(() => window.__T.events.findIndex((e) => e[0] === 'radio' && /VENN/.test(e[1].who)) > window.__T.events.findIndex((e) => e[0] === 'terminal:solved' && e[1].id === 'm2.dish'));
    t('nobody hears Dr. Venn before the dish is aligned', heard);
    r = await ev(() => { const W = window.__W, G = window.__ZH, o = {}; o.a = W.go([-56.2, 3.35, -84.5], { radius: 0.35, timeout: 70 }); o.log = W.read('comms.controllog', [-56.2, 4.35, -83.3]); W.go('m2.uplink.stand', { radius: 0.4, timeout: 20 }); o.opt = window.__T.state().optional; o.use = W.use('m2.uplink', G.world.anchor('m2.uplink').pos, { wait: 0.6 }); window.__T.adv(1.4); o.step = W.step(); window.__T.lookAt(-66.6, 4.9, -89.8); return o; });
    await dump();
    t('third log read, all three found', r.log.read && r.opt.includes('logs:done'), [r.log, r.opt]);
    t('the uplink opens', r.use === 'Open the uplink' && r.step === 'venn', [r.use, r.step]);
    await shot('09-venn');
    r = await ev(() => { const G = window.__ZH, T = window.__T; let n = 0; for (; n < 240 && G.missions.active; n++) T.adv(0.5); T.adv(1); return { secs: n / 2, done: T.last('mission:complete'), unlocked: T.last('mission:unlocked'), credits: G.economy.credits, list: G.missions.list().map((m) => `${m.id}:${m.state}`), venn: T.count('radio', (e) => /VENN/.test(e.who)), pay: T.events.filter((e) => e[0] === 'credits:changed' && e[1].reason === 'mission').map((e) => e[1].delta), word: T.events.filter((e) => e[0] === 'radio' && /\b(kill\w*|die[sd]?|dead|death)\b/i.test(e[1].text)).length }; });
    t(`she explains WARDEN, midnight and the couplers (${r.venn} lines, ${r.secs} s)`, r.venn >= 6);
    t('mission complete, every optional objective done, one down counted', !!r.done && r.done.id === 'm2' && r.done.downs === 1 && r.done.optional.done === 4 && r.done.optional.total === 4, r.done);
    t('the reward is paid: 500 credits', r.pay.includes(500), [r.pay, r.credits]);
    t('Mission 3 is unlocked', r.unlocked?.id === 'm3' && r.list.includes('m3:available') && r.list.includes('m2:done'), [r.unlocked, r.list]);
    t.eq('no forbidden words on the radio', r.word, 0);
    r = await ev(() => { const W = window.__W; const a = W.go([-39.2, 0.15, -91.5], { radius: 0.6, timeout: 90 }); W.door('comms.east'); const o = W.go([-12, 0.15, -90], { radius: 1, timeout: 60 }); window.__T.adv(3); return { a, o, open: window.__ZH.world.door('comms.side').isOpen, out: W.go([-6.5, 0.15, -90], { radius: 1, timeout: 20 }) }; });
    await dump();
    t('the Kessler side gate opens from inside and leads out', r.open && r.out, r);
    console.log('     ' + JSON.stringify(await ev(() => window.__W.stats)));

    t.section('10. play it again');
    r = await ev(() => { const G = window.__ZH, T = window.__T; const ok = G.missions.start('m2'); T.adv(1); const d = G.world.door('comms.gate'); return { ok, st: T.state(), open: d.isOpen, locked: d.locked, power: !!G.flags.get('power.comms') }; });
    t('a replay starts at the gate, shut, locked and dark', r.ok && r.st.step === 'gate' && r.st.replay && !r.open && r.locked && !r.power, [r.ok, r.st.step, r.st.replay, r.open, r.locked, r.power]);
    await ev(() => window.__W.go([-56.75, 0.15, -51.4], { radius: 0.4, timeout: 20 }));
    r = await terminal('m2.gate', [-56.75, 1.35, -52.55]);
    r = await ev(() => { window.__T.adv(3); return window.__ZH.world.door('comms.gate').isOpen; });
    t('and the gate opens for the code a second time', r === true, r);
  }

  // ---- the other way in ---------------------------------------------------------------------------------------------
  async function truck() {
    t.section('the other way in: over the truck on Tanner Row, the sentry shot from cover');
    await open();
    let r = await ev(() => {
      const W = window.__W, G = window.__ZH, o = { steps: [] };
      o.walk = W.go([-114, 0.15, -91], { radius: 0.8, timeout: 90, sprint: true });
      o.steps.push(W.climb(-113.5, -88.75, 1.0)); o.steps.push(W.climb(-113.3, -86.6, 2.6)); o.top = W.at();
      o.over = W.go([-110.2, 0.15, -84.6], { radius: 0.9, timeout: 10, direct: true, until: () => W.step() !== 'gate' }); window.__T.adv(1.5); o.at = W.at(); o.hp = G.player.health; o.cine = W.watch(); o.st = window.__T.state(); return o;
    });
    await dump();
    t('crate, truck roof, over the fence: "sentry" starts without the code', r.st.step === 'sentry' && !r.st.flags['terminal.m2.gate'] && r.hp > 80, r);
    r = await ev(() => { const W = window.__W; W.go([-66, 0.15, -69], { radius: 0.8, timeout: 60, until: () => W.nearestSeen(26) }); const f = W.fight('m2.turret', { timeout: 60, close: 26 }); for (let i = 0; i < 50 && W.step() !== 'yard'; i++) window.__T.adv(0.1); window.__T.adv(1); return { f, step: W.step(), line: window.__T.count('radio', (e) => /Sentry offline/.test(e.text)), st: window.__T.state() }; });
    await dump();
    t('the sentry can simply be shot', r.f.why === 'clear' && r.step === 'yard' && r.line === 1, [r.f, r.step, r.line]);
  }

  if (args.only !== 'truck') await main();
  if (args.only !== 'main') await truck();
  t('console is clean', b.errors.length === 0, b.errors.slice(0, 6));
  await b.close();
  process.exit(t.summary() ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
