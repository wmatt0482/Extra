#!/usr/bin/env node
// Scripted playthrough of Mission 4 "Gridlock" in the real game: real player controller, real enemy AI, real
// puzzles, driven by G.advance and the virtual input layer (tools/substation-bot.cjs). The player is not shielded
// from harm: it fights, spends charge cores, uses medkits, and is taken down once on purpose in the second wave to
// prove the checkpoint. If it goes down by itself as well, it simply resumes, as a person would.
//   node tools/substation-play.cjs [--shots <dir>] [--sectors streets,substation] [--combat story|standard|veteran] [--order 1,2,3]
// Exit code 0 when every check passes and the console is clean.
const { launch, checker } = require('./campaign-lib.cjs');
const bot = require('./substation-bot.cjs');
const argv = process.argv.slice(2), args = {};
for (let i = 0; i < argv.length; i += 2) args[argv[i].replace(/^--/, '')] = argv[i + 1];
const order = (args.order || '1,2,3').split(',').map(Number);
const URL = `dev=1&vlock=1&puzzledev=1&sectors=${args.sectors || 'streets,substation'}&mission=m4${args.combat ? '&combat=' + args.combat : ''}`;
const EVENTS = ['mission:start', 'mission:step', 'mission:complete', 'mission:unlocked', 'mission:wave', 'objective', 'checkpoint', 'pickup', 'player:down', 'player:respawn',
  'power:changed', 'cinematic:start', 'cinematic:end', 'credits:changed', 'ability:used', 'enemy:destroyed', 'enemy:hacked', 'terminal:solved', 'interact:denied'];

(async () => {
  const t = checker(), b = await launch({ width: 1280, height: 720 }), started = Date.now();
  b.page.setDefaultTimeout(600000);
  const cdp = await b.context.newCDPSession(b.page); await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  const ev = (fn, arg) => b.page.evaluate(fn, arg);
  const shot = async (name) => { if (args.shots) await b.shot(`${args.shots}/${name}.png`); };
  const state = () => ev(() => window.__T.state());
  const waves = {};

  /** Fight through a wave step, resuming at the checkpoint as often as needed. */
  const wave = async (step, opts = {}) => {
    const r = { downs: 0, fights: [] };
    for (let i = 0; i < 40; i++) {
      const o = await ev(({ step, opts }) => {
        const S = window.__S, T = window.__T, G = window.__ZH;
        if (S.step() !== step) return { over: true, step: S.step() };
        const f = S.fight(null, { timeout: 25, done: () => S.step() !== step, ...opts });
        if (f.why === 'down') { S.stats.downs++; for (let k = 0; k < 40 && !S.alive(); k++) T.adv(0.1); T.adv(0.3); f.back = S.step(); f.health = G.player.health; }
        return f;
      }, { step, opts });
      if (o.over) { r.next = o.step; break; }
      r.fights.push(`${o.why} ${o.t}s hp${o.health}/${o.shield}${o.left ? ' left ' + o.left : ''}`);
      if (o.why === 'down') r.downs++;
      if (r.downs > 6) { r.stuck = true; break; }
      await ev(() => window.__T.adv(1.2));
    }
    r.state = await ev(() => { const G = window.__ZH; return { step: window.__S.step(), health: Math.round(G.player.health), medkits: G.inventory.count('medkit'), cores: G.charge.cores }; });
    waves[step] = r;
    console.log(`   ${step}: ${r.fights.length} stretches, ${r.downs} downs -> ${JSON.stringify(r.state)}`);
    return r;
  };
  const bay = (n) => ev(async (n) => { const S = window.__S, T = window.__T; const r = await S.terminal('m4.bay' + n, 'm4.bay' + n); T.adv(1.2); return { ...r, step: S.step(), power: !!window.__ZH.flags.get('power.substation.bay' + n) }; }, n);
  const collect = (name) => ev((name) => {
    const S = window.__S, T = window.__T, G = window.__ZH, a = G.world.anchor(name).pos, n0 = T.count('pickup');
    for (let i = 0; i < 8; i++) { const p = G.pickups.list.find((x) => x.tag === 'mission' && x.pos.distanceTo(a) < 3); if (!p || !S.go([p.pos.x, a.y, p.pos.z], { radius: 0.5, timeout: 20 })) break; G.advance(0.4); }
    return { got: T.events.filter((e) => e[0] === 'pickup').slice(n0).map((e) => e[1].kind).sort(), medkits: G.inventory.count('medkit'), cores: G.charge.cores, at: S.at() };
  }, name);

  // =========================================================================================================
  t.section(`1. boot (play.html?${URL})`);
  await b.open(URL);
  const cal = await ev(bot);
  await ev((names) => window.__T.record(names), EVENTS);
  let r = await ev(() => {
    const G = window.__ZH, T = window.__T; T.adv(0.6);
    // Mission 5 is another designer's file. While it has no steps it cannot be unlocked by anyone, so give it one.
    const m5 = G.missions.def('m5'), standin = !m5?.ready;
    if (standin) G.missions.register({ id: 'm5', title: 'Zero Hour', order: 5, sector: 'control', time: 'night', start: 'm4.start', steps: [{ id: 'later', text: 'Go to Helix Control', done: 'manual' }] });
    return { st: T.state(), v: G.missions.validate().m4, m5: G.missions.state('m5'), standin, clock: G.missions.objective.mission };
  });
  console.log(`   look calibration ${JSON.stringify(cal)}; Mission 5 ${r.standin ? 'has no steps yet: a one-step stand-in is registered for the unlock check' : 'is the real one'}`);
  t.eq('mission m4 is active at its first step', [r.st.mission, r.st.step], ['m4', 'approach']);
  t('validation: no errors, no warnings, no missing places', !r.v.errors.length && !r.v.warnings.length && !r.v.missing.length, r.v);
  t.near('player starts outside the main gate', r.st.pos, [84, 0, 33.2]);
  t.eq('three machines patrol the yard', r.st.enemies, 3);
  t.eq('Mission 5 is locked', r.m5, 'locked');
  const credits0 = r.st.credits;
  await shot('01-start');

  t.section('2. into the yard by the service gate on Coil Alley');
  r = await ev(() => {
    const S = window.__S, T = window.__T, G = window.__ZH, out = {};
    out.main = S.go([84, 0.15, 31.9], { direct: true, radius: 0.6, timeout: 6 }) && S.use('door:sub.maingate', G.world.door('sub.maingate').pos);
    out.walk = S.trail([[84, 0, 37], [60, 0, 37.4], [54, 0, 36], [54, 0, 10], [54, 0, -10]], { timeout: 20, radius: 0.8, sprint: true, until: null });
    return out;
  });
  t('the main gate refuses from the street and says why', /locked: Sealed/.test(r.main || ''), r.main);
  t('walked to the service gate', r.walk, await ev(() => window.__S.at()));
  await shot('02-sidegate');
  r = await ev(() => { const S = window.__S, T = window.__T; const door = S.door('sub.sidegate'); const go = S.go([58.6, 0.15, -10], { direct: true, timeout: 6 }); T.adv(1.2); return { door, go, step: S.step(), at: S.at() }; });
  t('opened the service gate and walked in', r.door && r.go, r);
  t.eq('next step: the patrol', r.step, 'patrol');
  await shot('03-yard-dark');
  r = await wave('patrol');
  t('patrol cleared with the sidearm', r.next === 'bay_a', r);

  t.section(`3. bay ${order[0]} and the first wave`);
  r = await bay(order[0]);
  t(`bay ${order[0]} solved at its terminal (${r.type}, ${r.steps} steps)`, r.solved && r.flag, r);
  t('its power zone is live and the wave starts', r.power && r.step === 'wave_1', r);
  await shot('04-bay-live');
  r = await ev((id) => { const G = window.__ZH; G.advance(0.2); const h = G.interact.get('terminal:' + id); return h.locked(h); }, 'm4.bay' + order[1]);
  t.eq('the other bays are held while the wave runs', r, 'Clear the yard first');
  r = await wave('wave_1');
  t('wave 1 cleared', r.next === 'bay_b', r);

  t.section(`4. resupply, bay ${order[1]}`);
  r = await collect('m4.supply.a');
  t('collected cells, a medkit and a core from the case', ['cell', 'core', 'medkit'].every((k) => r.got.includes(k)), r);
  r = await ev(() => { const S = window.__S; return S.charge(3); });
  t('charged cores on the LINK', r >= 3, r);
  r = await ev(() => {
    const G = window.__ZH, S = window.__S, T = window.__T, out = {}, L = 0.15;
    out.bench = S.go([69.1, L, 16.4], { radius: 0.5, timeout: 40 }); out.lineman = S.use('log:sub.log.lineman', [69.1, L + 0.89, 15.25]); T.adv(0.5);
    out.cage = S.go([63.2, L, -19.4], { radius: 0.6, timeout: 60 }); out.use = S.use('cache:sub.cache.caps', [61.6, L + 0.4, -19.4], { wait: 0.1 });
    for (let i = 0; i < 40 && G.wrist.isOpen && G.wrist.current?.phase !== 'ask'; i++) T.adv(1 / 60);
    out.lock = G.wrist.current?.type || null; for (let i = 0; i < 6 && !G.flags.get('cache.sub.cache.caps') && G.wrist.isOpen; i++) out.answered = S.answerWrist(); T.adv(1.5);
    out.flags = ['log.sub.log.lineman', 'cache.sub.cache.caps'].map((f) => !!G.flags.get(f)); out.optional = T.state().optional; out.ctx = G.input.context; out.at = S.at();
    return out;
  });
  t('read the lineman\'s log and solved the cache lock behind the capacitor banks', r.flags.every(Boolean) && r.optional.includes('caps:done') && r.ctx !== 'wrist', r);
  r = await bay(order[1]);
  t(`bay ${order[1]} solved (${r.type}, ${r.steps} steps)`, r.solved && r.power && r.step === 'wave_2', r);

  t.section('5. wave 2: go down once, resume at the checkpoint');
  const cp = await state();
  r = await ev(() => {
    const G = window.__ZH, S = window.__S, T = window.__T, out = {};
    for (let i = 0; i < 80 && G.enemies.alive() === 0; i++) T.adv(0.1);
    out.spawned = G.enemies.list.map((e) => e.type).sort(); out.gate = G.world.door('sub.maingate').isOpen;
    S.fight(null, { timeout: 5 }); out.before = T.state(); out.downs0 = T.count('player:down');
    G.player.damage(99999, { kind: 'test' });
    out.down = { alive: G.player.alive, events: T.count('player:down') };
    for (let i = 0; i < 60 && !S.alive(); i++) T.adv(0.1); T.adv(0.4);
    out.after = T.state(); out.respawns = T.count('player:respawn');
    return out;
  });
  t.eq('sentry and Custodians came in, main gate opened by WARDEN', [r.spawned, r.gate], [['trooper', 'trooper', 'trooper', 'turret'], true]);
  t('went down', r.down.alive === false && r.down.events === r.downs0 + 1, r.down);
  t.eq('resumed at the same step', [r.after.mission, r.after.step], ['m4', 'wave_2']);
  t.near('at the checkpoint position', r.after.pos, cp.pos, 1);
  t('full health, flags kept (two bays live), the wave starts over', r.after.health === 100 && r.after.flags['power.substation.bay' + order[0]] && r.after.flags['power.substation.bay' + order[1]] && r.after.enemies === 0, r.after);

  t.section('6. turn a sentry with the LINK, hold wave 2');
  r = await ev(() => {
    const G = window.__ZH, S = window.__S, T = window.__T, out = {};
    out.behind = S.go([88.2, 0.15, -23.6], { timeout: 25, sprint: true, radius: 0.9 });
    let e = null; for (let i = 0; i < 80 && !e; i++) { e = G.enemies.list.find((x) => x.type === 'turret'); if (!e) T.adv(0.1); }
    if (!e) return out;
    out.near = S.go([85.5, 0.15, -21.2], { timeout: 8, radius: 0.6 });
    out.prompt = S.use('m4.sentry.n', [e.pos.x, e.pos.y + 0.95, e.pos.z], { wait: 0.05 });
    out.wrist = G.wrist.current && { type: G.wrist.current.type, title: G.wrist.current.title };
    out.solved = S.answerWrist(); T.adv(0.3);
    out.friendly = e.friendly; out.hacked = T.count('enemy:hacked', (p) => p.type === 'turret' && p.seconds > 0);
    out.optional = T.state().optional;
    return out;
  });
  t('walked up behind the north sentry and turned it', r.friendly === true && r.hacked === 1, r);
  t('optional objective "Turn a sentry" is done', r.optional?.includes('sentry:done'), r.optional);
  await shot('05-sentry');
  r = await wave('wave_2');
  t('wave 2 cleared', r.next === 'bay_c', r);

  t.section(`7. resupply, bay ${order[2]}, both Aegis units`);
  r = await collect('m4.supply.b');
  t('collected the second case', r.got.filter((k) => k === 'core').length >= 2 && (r.got.includes('medkit') || await ev(() => window.__ZH.inventory.count('medkit') >= window.__ZH.inventory.max('medkit'))) && r.got.includes('cell'), r);
  await ev(() => window.__S.charge());
  r = await bay(order[2]);
  t(`bay ${order[2]} solved (${r.type}, ${r.steps} steps)`, r.solved && r.power && r.step === 'wave_3', r);
  t('three bays energise the bus', await ev(() => !!window.__ZH.flags.get('power.substation.bus')));
  r = await wave('wave_3');
  t('both Aegis units offline', r.next === 'master', r);
  await shot('06-yard-secured');

  t.section('8. the master breaker');
  r = await ev(async () => {
    const S = window.__S, T = window.__T, G = window.__ZH, out = {};
    out.hut = S.go('m4.hut', { radius: 0.8, timeout: 40, fight: true }); out.door = S.door('sub.hut.w');
    out.desk = S.go([103.9, 0.15, 19.5], { radius: 0.6, timeout: 20 }); S.use('log:sub.log.shift', [105.0, 0.15 + 0.765, 19.55]); T.adv(0.5); out.logs = T.state().optional;
    out.in = S.go('m4.master', { radius: 0.5, timeout: 30 });
    T.clearEvents(); out.power0 = ['substation', 'streets', 'garage', 'warehouse', 'waterfront'].map((z) => !!G.flags.get('power.' + z));
    const r = await S.terminal('m4.master');
    out.term = r; out.mode = G.state.mode; out.step = S.step();
    return out;
  });
  t('walked into the control hut', r.hut && r.door && r.in, r);
  t('read the shift log: both logs found', r.logs.includes('logs:done'), [r.desk, r.logs]);
  t(`master breaker solved (${r.term.type}, ${r.term.steps} steps)`, r.term.solved && r.term.flag, r.term);
  t.eq('the district was dark until now', r.power0, [false, false, false, false, false]);
  r = await ev(() => {
    const T = window.__T, G = window.__ZH, out = { on: [], modes: new Set() }, seen = {}, t0 = G.time.now;
    for (let i = 0; i < 400 && !(T.count('cinematic:end')); i++) { T.adv(0.1); out.modes.add(G.state.mode); for (const z of ['substation', 'streets', 'garage', 'warehouse', 'waterfront']) if (!seen[z] && G.flags.get('power.' + z)) { seen[z] = 1; out.on.push([z, +(G.time.now - t0).toFixed(1)]); } }
    out.length = +(G.time.now - t0).toFixed(1); out.modes = [...out.modes]; out.end = T.last('cinematic:end'); T.adv(1.5); out.step = window.__S.step(); out.helix = G.flags.get('story.helix_open'); out.mode = G.state.mode;
    return out;
  });
  console.log('   sequence:', JSON.stringify(r.on), 'length', r.length);
  t.eq('zones come back one after another, in order', r.on.map((x) => x[0]), ['substation', 'streets', 'garage', 'warehouse', 'waterfront']);
  t('they are staged, and the camera move played out', r.on.every((x, i) => !i || x[1] > r.on[i - 1][1]) && r.end && !r.end.skipped, r);
  t('Helix Control opens (story.helix_open), control is back', r.helix === true && r.mode === 'play' && r.step === 'outside', r);

  t.section('9. out into the light: mission complete');
  r = await ev(() => {
    const S = window.__S, T = window.__T, G = window.__ZH, out = {}; const c0 = G.economy.credits;
    out.walk = S.go({ clone: () => G.world.anchor('m4.hut').pos.clone().setX(91.4) }, { radius: 1, timeout: 30, until: () => S.step() !== 'outside' }); T.adv(3);
    out.active = G.missions.active?.id || null; out.m4 = G.missions.state('m4'); out.m5 = G.missions.state('m5');
    out.complete = T.last('mission:complete'); out.unlocked = T.events.filter((e) => e[0] === 'mission:unlocked').map((e) => e[1].id); out.gain = G.economy.credits - c0; out.flags = G.flags.all();
    return out;
  });
  t('mission complete, no mission active', r.complete?.id === 'm4' && r.m4 === 'done' && !r.active, [r.complete, r.m4, r.active]);
  t('700 credits paid', r.complete?.reward?.credits === 700 && r.gain >= 700, [r.complete?.reward, r.gain]);
  t('power flags of the whole district are set', ['substation', 'garage', 'streets', 'warehouse', 'waterfront'].every((z) => r.flags['power.' + z] === true));
  t('Mission 5 is unlocked', r.m5 === 'available', [r.m5, r.unlocked]);
  await shot('07-outside');

  t.section('10. free roam: the gantry landing, the cable trench, the powered yard');
  r = await ev(() => {
    const G = window.__ZH, S = window.__S, T = window.__T, out = {}, L = 0.15;
    G.player.teleport(G.world.anchor('m4.landing').pos.clone()); T.adv(0.5); out.top = S.at();
    out.down = S.trail([[59.2, 9.6, 10.6], [59.2, 6.45, 4.2], [57.4, 6.45, 4.2], [57.4, 3.3, 10.8], [59.2, 3.3, 10.8], [59.2, L, 4.2], [61.2, L, 3.4]]); out.bottom = S.at();
    out.nav = G.nav.findPath(G.world.anchor('m4.landing').pos, G.world.anchor('m4.start').pos, {})?.length || 0;
    return out;
  });
  t('walked from the gantry landing down the stair tower to the yard', r.down && r.bottom[1] < 0.4, r);
  await shot('08-landing');
  r = await ev(() => {
    const G = window.__ZH, S = window.__S, T = window.__T, out = {}, L = 0.15;
    out.to = S.go([81.15, L, 19.2], { radius: 0.5, timeout: 40 });
    G.input.setVirtual('crouch', true); out.drop = S.trail([[81.15, -1.3, 15.0]]); T.adv(0.3); out.deep = S.at(); out.crouch = G.player.crouched;
    out.crawl = S.trail([[81.0, -1.3, 0]], { timeout: 30 }); out.zone = G.world.zoneAt?.(G.player.pos)?.label || null;
    out.crawl2 = S.trail([[81.0, -1.3, -19.2]], { timeout: 40 }); out.end = S.at();
    G.input.setVirtual('crouch', false); T.adv(0.3); if (G.player.crouched) { G.input.tap('crouch'); T.adv(0.3); }
    out.out = S.trail([[81.15, L, -23.4]], { timeout: 6 }); out.up = S.at();
    out.exits = [[81.15, 16.5], [75.4, 0], [94.5, 12], [81.15, -20.5]].map(([x, z]) => { G.player.teleport(G.player.pos.clone().set(x, -0.6, z)); T.adv(0.5); return S.go('m4.supply.a', { timeout: 40 }); });
    return out;
  });
  t('walked down into the trench, crossed under the whole yard and walked out', r.drop && r.crawl && r.crawl2 && r.deep[1] < -1 && r.end[1] < -1 && r.out && r.up[1] > 0, r);
  t.eq('every hatch can be walked out of without a jump', r.exits, [true, true, true, true]);

  const stats = await ev(() => ({ ...window.__S.stats, credits: window.__ZH.economy.credits, clock: +window.__ZH.time.now.toFixed(0), log: window.__S.log.slice(-60) }));
  console.log(`\n   ${stats.shots} shots, ${stats.hits} hits, ${stats.destroyed} destroyed, ${stats.decrypts} decrypts, abilities ${JSON.stringify(stats.abilities)}, ${stats.solved} LINK answers, ${stats.medkits} medkits, ${stats.downs} unscripted downs, damage taken ${Math.round(stats.dmg)}`);
  console.log(`   game time ${stats.clock} s, credits ${credits0} -> ${stats.credits}, wall time ${Math.round((Date.now() - started) / 1000)} s`);
  if (args.log) console.log(stats.log.join('\n'));
  t('console is clean', b.errors.length === 0, b.errors.slice(0, 6));
  await b.close();
  process.exit(t.summary() ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
