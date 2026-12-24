#!/usr/bin/env node
// Scripted playthrough of the three Breakwater Works side jobs in the real game: "High Tide", "Fair Shares" and
// "Lights Home". Real player controller, real enemy AI, real puzzles, driven by G.advance and the virtual input layer
// (tools/substation-bot.cjs and tools/waterfront-bot.cjs). Every job is started where a player starts it: at the call
// box, the loft and the office radio. The player is not shielded from harm; it is also taken down once on purpose in
// High Tide's second fight to prove the checkpoint. Afterwards: the crane climb, boarding the Petrel, a replay.
//   node tools/waterfront-play.cjs [--shots <dir>] [--jobs hightide,shares,lights,extras,poweron] [--combat story|standard|veteran] [--log 1]
// A job left out of --jobs is fast-forwarded, so the ones after it are still unlocked. Exit code 0 when every check
// passes and the console is clean.
const { launch, checker } = require('./campaign-lib.cjs');
const bot = require('./substation-bot.cjs'), extend = require('./waterfront-bot.cjs');
const argv = process.argv.slice(2), args = {};
for (let i = 0; i < argv.length; i += 2) args[argv[i].replace(/^--/, '')] = argv[i + 1];
const jobs = (args.jobs || 'hightide,shares,lights,extras,poweron').split(',');
const URL = `dev=1&vlock=1&puzzledev=1&sectors=streets,waterfront&spawn=waterfront.gate.street${args.combat ? '&combat=' + args.combat : ''}`;
const EVENTS = ['mission:start', 'mission:step', 'mission:complete', 'mission:unlocked', 'objective', 'checkpoint', 'pickup', 'player:down', 'player:respawn', 'player:ladder',
  'power:changed', 'cinematic:start', 'cinematic:end', 'credits:changed', 'enemy:destroyed', 'terminal:solved', 'interact:used', 'interact:denied', 'cache:opened'];

(async () => {
  const t = checker(), b = await launch({ width: 1280, height: 720 }), started = Date.now();
  b.page.setDefaultTimeout(850000);
  const cdp = await b.context.newCDPSession(b.page); await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  const ev = (fn, arg) => b.page.evaluate(fn, arg);
  // The sky fades on rendered frames and this run renders none, so the fade is finished before each picture.
  const shot = async (name) => { if (!args.shots) return; await ev(() => window.__ZH.gfx.setTimeOfDay(window.__ZH.gfx.timeOfDay, { fade: 0 })); await b.shot(`${args.shots}/${name}.png`); };
  const times = {};

  /** Fight through a step, resuming at the checkpoint as often as needed. */
  const fight = async (step, opts = {}) => {
    const r = { downs: 0, fights: [] };
    for (let i = 0; i < 16; i++) {
      const o = await ev(({ step, opts }) => window.__S.stretch(step, opts), { step, opts });
      if (o.over) { r.next = o.step; break; }
      r.fights.push(`${o.why} ${o.t}s hp${o.health}/${o.shield}${o.left ? ' left ' + o.where : ''}`);
      if (o.why === 'down' && ++r.downs > 5) { r.stuck = true; break; }
      await ev(() => window.__T.adv(1.2));
    }
    console.log(`   ${step}: ${r.fights.join(' | ')} -> ${r.next}`);
    return r;
  };
  /** Start a job at its prompt in free roam: walk up, look, hold the key. */
  const begin = (id, stand, look) => ev(({ id, stand, look }) => {
    const S = window.__S, T = window.__T, G = window.__ZH, out = { state: G.missions.state(id), marker: G.missions.markers.some((m) => m.visible && m.kind === 'mission' && m.id === id) };
    out.walked = S.go(stand, { radius: 0.5, timeout: 90, fight: true, sprint: true });
    const h = G.interact.get('mission.' + id); out.prompt = h && S.use('mission.' + id, look || h.pos, { wait: 0.4 });
    T.adv(0.3); out.active = G.missions.active?.id || null; out.step = S.step(); out.at = S.at(); out.credits = G.economy.credits; out.t = G.time.now;
    return out;
  }, { id, stand, look });
  const finish = (id) => ev((id) => {
    const T = window.__T, G = window.__ZH;
    for (let i = 0; i < 80 && G.missions.active; i++) T.adv(0.25);
    const c = T.last('mission:complete');
    return { complete: c && c.id === id ? T.done : null, state: G.missions.state(id), active: G.missions.active?.id || null, credits: G.economy.credits, flag: G.flags.get('mission.' + id), t: G.time.now };
  }, id);
  const skipJob = (id) => ev((id) => { const G = window.__ZH, T = window.__T; G.missions.start(id, null, { teleport: false }); for (let i = 0; i < 40 && G.missions.active; i++) { G.missions.skip(); T.adv(1.6); } G.enemies.clear(); return G.missions.state(id); }, id);

  // =========================================================================================================
  t.section(`1. boot (play.html?${URL})`);
  await b.open(URL);
  const cal = await ev(bot); await ev(extend);
  await ev((names) => { const T = window.__T, G = window.__ZH; T.record(names); G.bus.on('mission:complete', (p) => { T.done = JSON.parse(JSON.stringify(p)); }); }, EVENTS);
  let r = await ev(() => {
    const G = window.__ZH, T = window.__T; T.adv(0.6);
    const v = G.missions.validate(), pick = (id) => ({ errors: v[id]?.errors, warnings: v[id]?.warnings, missing: v[id]?.missing });
    const out = { v: ['hightide', 'shares', 'lights'].map(pick), before: ['hightide', 'shares', 'lights'].map((id) => G.missions.state(id)), prompt: !!G.interact.get('mission.hightide'), mode: G.state.mode, session: !!G.session?.active };
    // Mission 1 plays in Old Town, which is not loaded here. A one-step stand-in under its id lets it be finished, so the real unlock rule runs.
    const real = G.missions.def('m1');
    G.missions.register({ id: 'm1', title: 'First Night', order: 1, sector: 'streets', time: 'dusk', start: 'waterfront.gate.street', reward: {}, steps: [{ id: 'only', text: 'Stand at the gate', done: 'manual' }] });
    out.realM1 = !!real;
    G.missions.start('m1'); T.adv(0.3); G.missions.skip(); for (let i = 0; i < 20 && G.missions.active; i++) T.adv(0.25);
    T.adv(1);
    out.after = ['hightide', 'shares', 'lights'].map((id) => G.missions.state(id)); out.unlocked = T.events.filter((e) => e[0] === 'mission:unlocked').map((e) => e[1].id);
    out.promptAfter = !!G.interact.get('mission.hightide'); out.credits = G.economy.credits;
    return out;
  });
  console.log(`   look calibration ${JSON.stringify(cal)}`);
  t('validation: no errors, no warnings, no missing places', r.v.every((x) => x.errors && !x.errors.length && !x.warnings.length && !x.missing.length), r.v);
  t.eq('the jobs are locked before Mission 1', r.before, ['locked', 'locked', 'locked']);
  t.eq('Mission 1 opens High Tide and Fair Shares; Lights Home waits for High Tide', r.after, ['available', 'available', 'locked']);
  t('the call box answers in free roam', r.promptAfter && !r.prompt, r);

  // =========================================================================================================
  if (jobs.includes('hightide')) {
    t.section('2. High Tide');
    r = await ev(() => { const S = window.__S, G = window.__ZH, T = window.__T, h = G.interact.get('terminal:side.pumps'); return { locked: ['side.pumps', 'side.scale', 'side.dish'].map((id) => G.interact.get('terminal:' + id).locked()), power: !!G.flags.get('power.waterfront') }; });
    t.eq('the three consoles name the way in while their job is not running', r.locked, ['Call the harbour watch at the gate first', 'Knock on the net loft first', 'WARDEN lockout']);
    r = await begin('hightide', [64.45, 0.15, 47.5]);
    console.log('   begin', JSON.stringify(r)); times.hightide = r.t; const c0 = r.credits;
    t('the job has a marker and starts from the call box where the player stands', r.marker && r.prompt === 'Call the harbour watch' && r.active === 'hightide' && r.step === 'gate' && Math.hypot(r.at[0] - 64.45, r.at[2] - 47.5) < 1, r);
    await shot('01-gate');
    r = await ev(() => { const S = window.__S, T = window.__T; const ok = S.go('waterfront.yard', { timeout: 60, until: () => S.step() === 'nest' }); T.adv(0.8); return { ok, step: S.step(), at: S.at(), foes: window.__ZH.enemies.alive(), cp: T.last('checkpoint'), radio: window.__ZH.radio.current?.text }; });
    t('walked in by the gate; four Wasps on the crane', r.ok && r.step === 'nest' && r.foes === 4, r);
    await shot('02-nest');
    r = await fight('nest'); t('the nest is cleared', r.next === 'pumps' && !r.stuck, r);
    r = await ev(() => { const G = window.__ZH, S = window.__S; const m = G.missions.markers.filter((x) => x.visible).map((x) => [+x.pos.x.toFixed(1), +x.pos.z.toFixed(1), x.label]); return { m }; });
    t('the marker is on the pump console', r.m.some((m) => Math.hypot(m[0] - 35, m[1] - 54.9) < 1.5), r);
    r = await ev(() => window.__S.go('waterfront.pump.door', { timeout: 60, sprint: true })); t('walked to the pump house door', r, await ev(() => window.__S.at()));
    await shot('03-pumpdoor');
    r = await ev(async () => { const S = window.__S, T = window.__T, x = await S.terminal('side.pumps', 'waterfront.pump.desk'); T.adv(1.4); return { ...x, step: S.step() }; });
    t('pump control solved: a ratio puzzle', r.solved && r.type === 'flow-ratio' && r.flag && r.step === 'flight', r);
    r = await ev(() => { const S = window.__S, T = window.__T, G = window.__ZH, out = {}; T.adv(1); out.foes = G.enemies.alive(); G.player.damage(99999, { kind: 'test' }); T.adv(0.2); out.down = !G.player.alive; for (let i = 0; i < 60 && (!G.player.alive || G.checkpoints.rebooting); i++) T.adv(0.1); T.adv(0.4); out.step = S.step(); out.solved = !!G.flags.get('terminal.side.pumps'); out.foes2 = G.enemies.alive(); out.health = Math.round(G.player.health); return out; });
    t('taken down: back at the checkpoint with the pumps still running and the flight back', r.foes === 3 && r.down && r.step === 'flight' && r.solved && r.foes2 === 3 && r.health > 90, r);
    await ev(() => { const S = window.__S; S.go([36, 0.15, 64.8], { timeout: 12, until: () => S.nearestSeen(40) }); });
    r = await fight('flight'); t('the second flight is down', r.next === 'feeder' && !r.stuck, r);
    r = await ev(() => { const S = window.__S, G = window.__ZH, T = window.__T; const walked = S.go('waterfront.pump.breaker', { timeout: 60 }); const w = G.scene.getObjectByName('waterfront.lowyard.water'); return { walked, at: S.at(), power: !!G.flags.get('power.waterfront'), water: w && [w.visible, +w.position.y.toFixed(2)] }; });
    t('walked to the yard feeder; the power is still off, the low yard is draining', r.walked && !r.power && r.water && r.water[1] < -0.1, r);
    await shot('04-feeder');
    r = await ev(() => { const S = window.__S, T = window.__T, G = window.__ZH, h = G.interact.get('hightide.feeder'); const u = S.use('hightide.feeder', G.missions.markers.find((m) => m.visible && m.kind === 'objective')?.pos || h.pos, { wait: 1.2 }); T.adv(1.2); return { u, step: S.step(), power: !!G.flags.get('power.waterfront'), cine: T.count('cinematic:start') }; });
    t('the feeder is thrown and the camera takes over', r.u === 'Throw the yard feeder' && r.step === 'lit' && r.cine === 1, r);
    await ev(() => window.__T.adv(1.6)); await shot('05-lit-crane'); await ev(() => window.__T.adv(6.2)); await shot('06-lit-pier');
    r = await ev(() => { const S = window.__S, T = window.__T, G = window.__ZH; for (let i = 0; i < 60 && S.step() === 'lit'; i++) T.adv(0.25); T.adv(0.5); const out = { step: S.step(), power: !!G.flags.get('power.waterfront'), changed: T.events.filter((e) => e[0] === 'power:changed').map((e) => e[1]) }; out.go = S.go([61.6, 0.15, 99.9], { timeout: 60, sprint: true, until: () => S.step() !== 'quay' }); out.at = S.at(); return out; });
    t('power.waterfront is set', r.power && r.step === 'quay', r);
    await ev(() => window.__S.gaze([62.6, 1.4, 101.9])); await shot('07-nell');
    r = await finish('hightide');
    t('High Tide is complete', r.complete?.first && r.state === 'done' && r.flag === 'done' && !r.active, r);
    t('250 credits paid', r.complete?.reward?.credits === 250 && r.credits - c0 >= 250, [r.complete?.reward, c0, r.credits]);
    times.hightide = Math.round(r.t - times.hightide);
  } else { t.section('2. High Tide (fast-forward)'); t.eq('done', await skipJob('hightide'), 'done'); }

  // =========================================================================================================
  if (jobs.includes('shares')) {
    t.section('3. Fair Shares');
    r = await begin('shares', [96.6, 0.15, 86.6]);
    console.log('   begin', JSON.stringify(r)); times.shares = r.t; const c0 = r.credits;
    t('starts from a knock on the loft', r.prompt === 'Knock on the net loft' && r.active === 'shares' && r.step === 'haul', r);
    await shot('10-loft');
    r = await ev(() => { const S = window.__S, G = window.__ZH; return { crates: G.pickups.list.filter((x) => x.item === 'stores').map((x) => x.pos.toArray().map((v) => +v.toFixed(1))), foes: G.enemies.alive(), markers: G.missions.markers.filter((m) => m.visible).length }; });
    t('three crates and two Hounds are out on the quay, all marked', r.crates.length === 3 && r.foes === 2 && r.markers >= 3, r);
    r = await ev(() => { const S = window.__S, out = []; for (const id of ['crate_2', 'crate_3', 'crate_1']) out.push(S.collect(id)); return { out, n: window.__ZH.inventory.count('stores'), step: S.step(), left: S.foes().length }; });
    t('picked up all three crates', r.n === 3 && r.out.every((x) => x.walked), r);
    if (r.step === 'haul') { const f = await fight('haul'); t('the Hounds are down', f.next === 'weigh' && !f.stuck, f); } else t('the Hounds are down', r.step === 'weigh', r);
    await shot('11-crates');
    r = await ev(() => { const S = window.__S, T = window.__T, G = window.__ZH; const walked = S.go([88.2, 0.15, 84.3], { timeout: 70, sprint: true }); const pos = G.missions.markers.find((m) => m.visible && m.kind === 'objective')?.pos; const u = S.use('shares.weigh', pos, { wait: 1 }); T.adv(1.5); return { walked, u, step: S.step(), n: G.inventory.count('stores'), shown: G.scene.getObjectByName('waterfront.scale.crates')?.visible }; });
    t('the crates are on the scale', r.walked && r.u === 'Set the crates down' && r.step === 'split' && r.n === 0 && r.shown, r);
    await ev(() => window.__S.gaze([88.4, 1.3, 81.8])); await shot('12-scale');
    r = await ev(async () => { const S = window.__S, T = window.__T, x = await S.terminal('side.scale', 'waterfront.store.scale'); T.adv(1.4); return { ...x, step: S.step() }; });
    t('the stores are shared: a division puzzle', r.solved && r.type === 'distribute' && r.flag && r.step === 'hatch', r);
    r = await ev(() => { const S = window.__S, T = window.__T, G = window.__ZH; const walked = S.go([96.6, 0.15, 86.6], { timeout: 40 }); const pos = G.missions.markers.find((m) => m.visible && m.kind === 'objective')?.pos; const u = S.use('shares.hatch', pos, { wait: 0.9 }); return { walked, u, med: G.inventory.count('medkit') }; });
    t('handed up to the loft', r.walked && r.u === 'Hand up the shares', r);
    r = await finish('shares');
    t('Fair Shares is complete; 120 credits and a medkit', r.complete?.first && r.state === 'done' && r.complete.reward?.credits === 120 && r.complete.reward?.medkits === 1 && r.credits - c0 >= 120, [r.complete, c0, r.credits]);
    times.shares = Math.round(r.t - times.shares);
  } else { t.section('3. Fair Shares (fast-forward)'); t.eq('done', await skipJob('shares'), 'done'); }

  // =========================================================================================================
  if (jobs.includes('lights')) {
    t.section('4. Lights Home');
    r = await begin('lights', 'waterfront.office.desk');
    console.log('   begin', JSON.stringify(r)); times.lights = r.t; const c0 = r.credits;
    t('High Tide unlocked it; it starts from the office radio', r.state === 'available' && r.prompt === 'Answer the radio' && r.active === 'lights' && r.step === 'pier', r);
    await shot('20-office');
    r = await ev(() => { const S = window.__S, T = window.__T; const ok = S.go('waterfront.pier.mid', { timeout: 90, sprint: true, until: () => S.step() === 'roost' }); T.adv(0.8); return { ok, step: S.step(), at: S.at(), foes: window.__ZH.enemies.alive() }; });
    t('walked out along the pier; three machines on the head', r.ok && r.step === 'roost' && r.foes === 3, r);
    await shot('21-pier');
    r = await fight('roost', { hold: [86, 0.35, 119], leash: 2 }); t('the pier head is clear', r.next === 'dish' && !r.stuck, r);
    r = await ev(async () => { const S = window.__S, T = window.__T, x = await S.terminal('side.dish', 'waterfront.pier.dish'); T.adv(1.4); return { ...x, step: S.step() }; });
    t('the dish is aimed: an angle puzzle', r.solved && r.type === 'dish-angle' && r.flag && r.step === 'call', r);
    r = await ev(() => { const S = window.__S, T = window.__T, G = window.__ZH; const walked = S.go('waterfront.pier.vhf', { timeout: 20, radius: 0.5 }); const pos = G.missions.markers.find((m) => m.visible && m.kind === 'objective')?.pos; const u = S.use('lights.call', pos, { wait: 1.2 }); T.adv(0.8); return { walked, u, step: S.step(), called: !!G.flags.get('story.lights.called') }; });
    t('the fleet is called on the handset', r.walked && r.u === 'Call the fleet' && r.step === 'home' && r.called, r);
    await ev(() => { window.__S.gaze([86, 2, 170]); window.__T.adv(5); }); await shot('22-fleet-far');
    r = await ev(() => { window.__T.adv(10); const G = window.__ZH; return [0, 1].map((i) => { const g = G.scene.getObjectByName('waterfront.fleet.' + i); return [g.visible, +g.position.z.toFixed(1)]; }); });
    t('six boats are coming in', r.every((x) => x[0]) && r[0][1] < 30, r);
    await shot('23-fleet-near');
    r = await finish('lights');
    t('Lights Home is complete; 150 credits and a charge core', r.complete?.first && r.state === 'done' && r.complete.reward?.credits === 150 && r.complete.reward?.cores === 1 && r.credits - c0 >= 150, [r.complete, c0, r.credits]);
    times.lights = Math.round(r.t - times.lights);
  } else { t.section('4. Lights Home (fast-forward)'); t.eq('done', await skipJob('lights'), 'done'); }

  // =========================================================================================================
  if (jobs.includes('extras')) {
    t.section('5. the Petrel, the crane, the logs, a replay');
    r = await ev(() => { const S = window.__S, out = {}; out.plank = S.go('waterfront.boat.plank', { timeout: 90, radius: 0.5, sprint: true }); out.aboard = S.trail([[82.4, -0.2, 117.2], [80.9, -0.25, 119.4]], { timeout: 10 }); out.deck = S.at(); out.box = S.use('cache:waterfront.boat', window.__ZH.interact.get('cache:waterfront.boat').pos, { wait: 1.6 }); out.cache = !!window.__ZH.flags.get('cache.waterfront.boat'); return out; });
    t('boarded the Petrel by the gangplank and opened the deck locker', r.plank && r.aboard && r.deck[1] < 0 && r.cache, r);
    r = await ev(() => { const S = window.__S, out = {}; out.wheel = S.trail([[80.9, -0.25, 120.0], [81.65, -0.25, 122.1]], { timeout: 10 }); out.at = S.at(); return out; });
    t('stood at the wheel', r.wheel, r); await ev(() => window.__S.gaze([81.6, 1.2, 140])); await shot('30-wheelhouse');
    r = await ev(() => { const S = window.__S, out = {}; out.off = S.trail([[80.7, -0.25, 119.6], [81.6, -0.25, 117.2], [83.6, 0.3, 117.2], [86, 0.35, 117.2]], { timeout: 10 }); out.at = S.at(); return out; });
    t('and walked back onto the pier without a jump', r.off, r);
    r = await ev(() => { const S = window.__S, out = {}; out.foot = S.go('waterfront.crane.base', { timeout: 90, radius: 0.5, sprint: true }); out.up = S.ladder('waterfront.crane.ladder'); return out; });
    t('climbed the crane ladder', r.foot && r.up.ok, r); await shot('31-landing');
    r = await ev(() => { const S = window.__S, out = {}, D = 12.95; out.walk = S.trail([[56, D, 74.5], [60, D, 74.6], [60, D, 96], [60, D, 119.4]], { timeout: 30 }); out.at = S.at(); return out; });
    t('walked the boom to the lookout, 17 m out over the water', r.walk && r.at[2] > 118.5 && r.at[1] > 12.5, r);
    await ev(() => window.__S.gaze([88, 1, 136])); await shot('32-lookout');
    r = await ev(() => { const S = window.__S, G = window.__ZH, T = window.__T; const u = S.use('cache:waterfront.crane', G.interact.get('cache:waterfront.crane').pos, { wait: 0.4 }); for (let i = 0; i < 60 && G.wrist.current?.phase !== 'ask'; i++) T.adv(1 / 60); const w = G.wrist.current?.type; let n = 0; while (!G.flags.get('cache.waterfront.crane') && n++ < 4) { S.answerWrist(); T.adv(0.6); } T.adv(2); return { u, w, open: !!G.flags.get('cache.waterfront.crane'), weapons: G.weapons.owned?.map?.((x) => x.id || x) || null, log: S.log.slice(-4) }; });
    t('the lookout cache opens with a LINK problem and holds the ARC', r.open && JSON.stringify(r.weapons).includes('scatter'), r);
    r = await ev(() => { const S = window.__S, G = window.__ZH, out = {}; for (const [id, stand] of [['waterfront.log.office', 'waterfront.office.desk'], ['waterfront.log.pumps', [35.3, 0.15, 58.2]]]) { G.player.teleport(G.world.anchor(typeof stand === 'string' ? stand : 'waterfront.pump.desk').pos.clone()); G.advance(0.4); if (typeof stand !== 'string') S.go(stand, { timeout: 10, radius: 0.5 }); S.use('log:' + id, G.interact.get('log:' + id).pos); G.advance(0.5); out[id] = !!G.flags.get('log.' + id); out.mode = G.state.mode; for (let i = 0; i < 40 && G.state.mode !== 'play'; i++) { if (i % 10 === 9) S.key('Escape'); G.advance(0.2); } } return out; });
    t('both logs can be read', r['waterfront.log.office'] && r['waterfront.log.pumps'], r);
    r = await ev(() => { const G = window.__ZH, S = window.__S, want = ['gate', 'office', 'office.desk', 'fuel', 'fuel.berth', 'store', 'store.scale', 'store.hatch', 'crane.base', 'pump.door', 'pump.desk', 'pump.breaker', 'pump.floor', 'lowyard.floor', 'lowyard.ramp', 'slip', 'slip.foot', 'pier', 'pier.mid', 'pier.head', 'pier.vhf', 'pier.dish', 'salvage.slip', 'salvage.pots', 'salvage.pier', 'nell', 'quay']; const from = G.world.anchor('waterfront.yard').pos, bad = []; for (const n of want) { const a = G.world.anchor('waterfront.' + n); const p = a && G.nav.findPath(from, a.pos, { snap: 2 }); if (!p || !p.length) bad.push(n); } return { bad, n: want.length }; });
    t(`the navigation grid reaches all ${r.n} places on foot`, r.bad.length === 0, r.bad);
    // out of the water by both ladders and the slip: nobody is stranded
    r = await ev(() => { const S = window.__S, G = window.__ZH, V = G.player.pos.constructor, out = {}; for (const [n, x, z, side] of [['e', 89.4, 120, 'e'], ['s', 89.8, 141.4, 's']]) { G.player.teleport(new V(x, -2.6, z)); G.advance(0.8); out[n] = { in: S.at(), up: S.ladder('waterfront.pier.ladder.' + n, { side, from: true }) }; } return out; });
    console.log('   water', JSON.stringify(r));
    t('both pier ladders climb out of the water', r.e.up.ok && r.s.up.ok, r);
    // replay High Tide: rewound, 20 per cent
    r = await ev(() => { const G = window.__ZH, T = window.__T, S = window.__S; const c = G.economy.credits, world = () => ['terminal.side.pumps', 'power.waterfront', 'terminal.side.dish', 'story.lights.called', 'cache.waterfront.crane'].map((k) => !!G.flags.get(k)); const before = world(); G.missions.start('hightide'); T.adv(0.5); const out = { replay: G.missions.active?.replay, pumps: !!G.flags.get('terminal.side.pumps'), power: !!G.flags.get('power.waterfront') }; for (let i = 0; i < 30 && G.missions.active; i++) { G.missions.skip(); T.adv(1.7); } T.adv(0.5); out.reward = T.done?.reward; out.before = before; out.after = world(); out.gain = G.economy.credits - c; return out; });
    t('a replay rewinds the yard, pays 20 per cent and puts the finished world back', r.replay && !r.pumps && !r.power && r.reward?.credits === 50 && JSON.stringify(r.after) === JSON.stringify(r.before) && r.after[1] && r.after[4], r);
  }

  // The page is opened again below, so the totals of the run are read first.
  const stats = await ev(() => ({ ...window.__S.stats, credits: window.__ZH.economy.credits, clock: +window.__ZH.time.now.toFixed(0), log: window.__S.log.slice(-90) }));
  console.log(`\n   ${stats.shots} shots, ${stats.hits} hits, ${stats.destroyed} destroyed, ${stats.medkits} medkits, ${stats.downs} unscripted downs`);
  console.log(`   job times in game seconds ${JSON.stringify(times)}, credits ${stats.credits}, wall time ${Math.round((Date.now() - started) / 1000)} s`);
  if (args.log) console.log(stats.log.join('\n'));
  if (jobs.includes('poweron')) {
    t.section('6. High Tide when Mission 4 has already sent the power down');
    await b.page.addInitScript(() => localStorage.clear());          // a first play, not a replay
    await b.open(URL); await ev(bot); await ev(extend);
    r = await ev(() => {
      const G = window.__ZH, T = window.__T, on = () => !!G.flags.get('power.waterfront'), out = {};
      const go = (at) => { G.missions.start('hightide', at || null, { teleport: false, force: true }); T.adv(0.5); return on(); };
      T.adv(0.5); G.world.setPower('waterfront', true); T.adv(0.5);
      out.state = G.missions.state('hightide'); out.before = on(); out.started = go(); out.replay = !!G.missions.active?.replay;
      G.missions.restartCheckpoint(); T.adv(0.5); out.reloaded = on();
      G.missions.abort(); T.adv(0.5); out.left = on(); out.idle = !G.missions.active;
      // a start at a named step is for development only, and the campaign keeps no copy of the world to go back to
      out.jumped = go('pumps'); G.missions.abort(); G.world.setPower('waterfront', true); T.adv(0.5);
      go(); for (let i = 0; i < 40 && G.missions.active; i++) { G.missions.skip(); T.adv(1.6); }
      out.finished = on(); out.done = G.missions.state('hightide'); return out;
    });
    t('the flood trips the yard feeder at the start, and after a reload of the first checkpoint', r.before && !r.replay && !r.started && !r.reloaded && !r.jumped, r);
    t('leaving the job gives the lights back', r.left && r.idle, r);
    t('finishing it leaves the power on', r.finished && r.done === 'done', r);
  }
  t('console is clean', b.errors.length === 0, b.errors.slice(0, 6));
  await b.close();
  process.exit(t.summary() ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
