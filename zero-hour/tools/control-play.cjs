#!/usr/bin/env node
// Scripted playthrough of Mission 5 "Zero Hour" in the real game: real player controller, real machines, real puzzles
// and WARDEN PRIME (or the two Aegis units that stand in for it), driven by G.advance and the virtual input layer
// (tools/control-bot.cjs). The player is not shielded from harm: it fights, spends charge cores, uses medkits, and is
// taken down once on purpose in the second stage of the boss fight to prove the stage checkpoint. If it goes down by
// itself as well, it resumes at the checkpoint, as a person would.
//   node tools/control-play.cjs [--route gate|plaza|conduit [--entry u1|u2|u3]] [--combat story|standard|veteran] [--order cooling,routing,access]
//                               [--boss off (fight the stand-in)] [--from <stepId>] [--until systems] [--sectors streets,control] [--shots <dir>] [--log 1]
// Exit code 0 when every check passes and the console is clean.
const { launch, checker } = require('./campaign-lib.cjs');
const bot = require('./control-bot.cjs');
const argv = process.argv.slice(2), args = {};
for (let i = 0; i < argv.length; i += 2) args[argv[i].replace(/^--/, '')] = argv[i + 1];
const order = (args.order || 'access,routing,cooling').split(','), route = args.route || 'gate';
const SECTORS = args.sectors || (route === 'conduit' ? 'streets,underground,control' : 'streets,control');
// each way down: the sidewalk by the stairs, then the bends of the tunnels as far as the junction vault
const NORTH = [[0, -5, -44], [0, -5, -64], [0, -5, -84]], WEST = [[0, -5, 38], [0, -5, 4], [5, -5, -4], [5, -5, -37], [0, -5, -40]];
const DOWN = {
  u1: { top: [-34.6, 0.15, -32.75], pts: [[-47.5, -5, -35], [-46, -5, -40], [-20, -5, -40], [0, -5, -40], ...NORTH] },
  u2: { top: [67.6, 0.15, 32.75], pts: [[80.5, -5, 35], [78, -5, 44], [50, -5, 44], [38, -5, 40], ...WEST, ...NORTH] },
  u3: { top: [27.6, 0.15, 98.25], pts: [[40.6, -5, 101.4], [20, -5, 101.4], [0, -5, 98], [0, -5, 76], [-5, -5, 66], [-5, -5, 42], ...WEST, ...NORTH] },
}[args.entry || 'u1'];
const URL = `dev=1&vlock=1&puzzledev=1&sectors=${SECTORS}&mission=m5`;
const EVENTS = ['mission:start', 'mission:step', 'mission:complete', 'objective', 'checkpoint', 'pickup', 'player:down', 'player:respawn', 'power:changed', 'cinematic:start', 'cinematic:end',
  'credits:changed', 'ability:used', 'enemy:destroyed', 'terminal:solved', 'interact:denied', 'boss:stage', 'boss:defeated', 'boss:pylon', 'boss:coupler', 'gfx:timeofday', 'achievement'];
const C = [86, -5, -90];
const STAND = { cooling: 'm5.cooling', routing: 'm5.ops', access: 'm5.access' };

(async () => {
  const t = checker(), b = await launch({ width: 960, height: 540 }), started = Date.now();
  b.page.setDefaultTimeout(800000);
  const cdp = await b.context.newCDPSession(b.page); await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  const ev = (fn, arg) => b.page.evaluate(fn, arg);
  const shot = async (name) => { if (args.shots) await b.shot(`${args.shots}/${name}.png`); };
  let unscripted = 0;
  /** Wait out a reboot and report where the player came back. */
  const recover = () => ev(() => { const S = window.__S, T = window.__T; for (let k = 0; k < 60 && !S.alive(); k++) T.adv(0.1); T.adv(0.4); return T.state(); });
  /** Walk somewhere, fighting whatever is in the way; resumes after a reboot. */
  const reach = async (to, o = {}) => {
    for (let i = 0; i < 30; i++) {
      const r = await ev(({ to, o, step }) => { const S = window.__S; const s0 = S.step(); const ok = S.go(to, { radius: 0.8, timeout: 45, fight: true, ...o, until: o.leave ? () => S.step() !== s0 : null }); return { ok, alive: S.alive(), step: S.step(), at: S.at(), mode: window.__ZH.state.mode }; }, { to, o });
      if (!r.alive) { unscripted++; await recover(); continue; }
      if (r.ok || (o.leave && r.step !== o.leave)) return { ...r, ok: true };
      if (i > 5) return r;
    }
    return { ok: false };
  };
  const terminal = async (id, stand) => {
    for (let i = 0; i < 12; i++) {
      const w = await reach(stand, { radius: 0.5 }); if (!w.ok) return { error: 'could not reach it', ...w };
      const r = await ev(async ({ id, stand }) => { const S = window.__S; const f = S.nearestSeen(26) ? S.fight(null, { timeout: 40 }) : null; if (f && !S.alive()) return { down: true }; const r = await S.terminal(id, stand); r.alive = S.alive(); r.result = window.__ZH.flags.get(`terminal.${id}.result`); return r; }, { id, stand });
      if (r.down || r.alive === false) { unscripted++; await recover(); continue; }
      if (r.solved || i > 3) return r;
    }
    return { error: 'gave up' };
  };

  // =========================================================================================================
  t.section(`1. boot (play.html?${URL})`);
  await b.open(URL);
  await ev(bot);
  await ev((names) => window.__T.record(names), EVENTS);
  if (args.boss === 'off') await ev(() => { window.__ZH.boss = undefined; });
  let r = await ev((combat) => {
    const G = window.__ZH, T = window.__T; if (combat) G.enemies.difficulty = combat; T.adv(0.6);
    return { st: T.state(), v: G.missions.validate().m5, tod: G.gfx.timeOfDay, boss: !!G.boss?.spawn, diff: G.enemies.difficulty, doors: ['control.gate', 'control.shutter', 'control.dock'].map((d) => G.world.door(d).isOpen), core: G.world.door('m5.coredoor').isOpen };
  }, args.combat || null);
  const hasBoss = r.boss, credits0 = r.st.credits; console.log(`   guardian: ${hasBoss ? 'WARDEN PRIME' : 'stand-in (two Aegis units)'}, combat setting: ${r.diff}`);
  t.eq('mission m5 is active at its first step', [r.st.mission, r.st.step], ['m5', 'approach']);
  t('validation: no errors, no warnings, no missing places', !r.v.errors.length && !r.v.warnings.length && !r.v.missing.length, r.v);
  t.near('player starts on the Kessler sidewalk', r.st.pos, [7.2, 0, -86.5]);
  t.eq('it is night', r.tod, 'night');
  t.eq('all three shutters are open, the core door is shut', [r.doors, r.core], [[true, true, true], false]);
  await shot('01-start');

  if (!args.from) {
    t.section(`2. inside by the ${{ plaza: 'front doors', gate: 'service gate', conduit: 'conduit' }[route]}`);
    if (route === 'plaza') r = await reach([49, 0.15, -90], { leave: 'approach' });
    else if (route === 'conduit') {
      if ((args.entry || 'u1') === 'u1') { await reach([7.0, 0.15, -43], { fight: false, sprint: true }); r = await reach(DOWN.top, { fight: false, sprint: true }); t('walked to the marked stairs on Marrow', r.ok, r); }
      else await ev((p) => { window.__ZH.player.teleport(p, 0); window.__T.adv(0.5); }, DOWN.top);                 // the far stairs: start on the sidewalk beside them
      r = await ev(() => ({ up: window.__ZH.enemies.list.filter((e) => /conduit/.test(e.group)).length, plant: window.__ZH.enemies.alive('m5.plant') }));
      t.eq('no tunnel machine is up before the player is below', r, { up: 0, plant: 0 });
      const seen = {}; let peak = 0;
      for (const [i, q] of DOWN.pts.entries()) {
        r = await reach(q); if (!r.ok) break;
        const g = await ev(() => { const o = {}; for (const e of window.__ZH.enemies.list) if (e.alive && /conduit|plant/.test(e.group)) o[e.group] = (o[e.group] || 0) + 1; return o; });
        for (const k in g) seen[k] = Math.max(seen[k] || 0, g[k]); peak = Math.max(peak, Object.values(g).reduce((a, b) => a + b, 0));
        if (i === 0) await shot('02-stairs'); if (i === 2) await shot('02-tunnel');
      }
      const st = await ev(() => ({ ...window.__S.stats, at: window.__S.at(), destroyed: window.__T.events.filter((e) => e[0] === 'enemy:destroyed').length }));
      t(`fought through to the junction vault (${JSON.stringify(seen)}, most at once ${peak}, ${st.destroyed} destroyed, ${Math.round(st.dmg)} damage taken)`, r.ok && !seen['m5.plant'] && Object.keys(seen).length > 0, [r, seen]);
      r = await terminal('m5.conduit', [2.3, -5, -86.95]); t('the survey is filed at the gate (cable-measure)', r.solved && r.flag && r.type === 'cable-measure', r);
      r = await ev(() => { window.__T.adv(2.5); return { open: window.__ZH.world.door('m5.conduit.gate').isOpen, cp: window.__T.last('checkpoint')?.id, step: window.__S.step() }; });
      t.eq('the gate opens and a checkpoint is saved', r, { open: true, cp: 'm5:approach:gate', step: 'approach' }); await shot('02-gate');
      r = await ev(() => { const G = window.__ZH, T = window.__T, down = T.count('player:down'); for (let i = 0; i < 6 && G.player.alive; i++) G.player.damage(400, { type: 'arc' }); T.adv(0.2); return T.count('player:down') - down; });
      const back = await recover(); t('taken down there on purpose, resumes at the gate with it open', r === 1 && back.step === 'approach' && back.pos[1] < -4 && Math.hypot(back.pos[0], back.pos[2] + 88) < 9 && await ev(() => window.__ZH.world.door('m5.conduit.gate').isOpen), back);
      r = await reach([42, -5, -90], { leave: 'approach' });
    }
    else { await reach([7.0, 0.15, -43], { fight: false, sprint: true }); await reach([58, 0.15, -44.6], { fight: false, sprint: true }); await shot('02-gate'); r = await reach([64.5, 0.15, -64.8], { leave: 'approach' }); }
    r.step = await ev(() => { window.__T.adv(1.6); return window.__S.step(); });
    t.eq('inside, next step: the three subsystems', [r.ok, r.step], [true, 'systems']);
    await shot('03-inside');
    if (args.until === 'systems') { const n = await ev(() => ({ ...window.__S.stats, enemies: window.__ZH.enemies.list.filter((e) => e.alive).map((e) => e.group) })); console.log('   ' + JSON.stringify(n)); t('console is clean', b.errors.length === 0, b.errors.slice(0, 5)); await b.close(); process.exit(t.summary() ? 1 : 0); }

    t.section(`3. three subsystems (${order.join(', ')})`);
    r = await ev(() => { const G = window.__ZH, h = G.interact.get('terminal:m5.coredoor'); return typeof h.locked === 'function' ? h.locked(h) : h.locked; });
    t('the core door keypad waits for the subsystems', /cooling, routing and access/.test(r || ''), r);
    const values = {};
    for (const name of order) {
      r = await terminal('m5.' + name, STAND[name]);
      values[name] = r.result;
      t(`${name} solved at its terminal (${r.type}, ${r.steps} steps), result value ${r.result}`, r.solved && r.flag && /^\d$/.test(String(r.result)), r);
      await shot('04-' + name);
    }
    r = await ev(() => { window.__T.adv(2); return window.__T.state(); });
    t.eq('next step: the core door', r.step, 'coredoor');
    t('each subsystem saved a checkpoint', await ev(() => window.__T.count('checkpoint', (p) => /m5:systems/.test(p.id)) >= 3));

    t.section('4. the core door');
    r = await terminal('m5.coredoor', 'm5.keypad');
    t(`keypad opened with the three result values ${['cooling', 'routing', 'access'].map((k) => values[k]).join('')}`, r.solved && r.flag, r);
    r = await ev(() => { const G = window.__ZH; window.__T.adv(2.5); return { open: G.world.door('m5.coredoor').isOpen, step: window.__S.step() }; });
    t.eq('the core door slides open', r, { open: true, step: 'hall' });
    await shot('05-coredoor');
  } else {
    await ev((s) => { window.__ZH.missions.start('m5', s); window.__T.adv(1); }, args.from);
  }
  const early = await ev(() => window.__S.step());
  if (['hall', 'boss'].includes(early)) {
    if (early === 'hall') { r = await reach('m5.core.door', { leave: 'hall', radius: 0.6 }); await ev(() => window.__T.adv(1.2)); }

    // =======================================================================================================
    t.section('5. the core guardian');
    r = await ev(() => { const G = window.__ZH, T = window.__T; for (let i = 0; i < 160 && (G.state.mode !== 'play' || window.__S.step() !== 'boss'); i++) T.adv(0.1); T.adv(0.3); return { st: T.state(), boss: G.boss?.active && { name: G.boss.active.name, stage: G.boss.active.stage, maxHp: G.boss.active.maxHp }, cp: T.events.filter((e) => e[0] === 'checkpoint').map((e) => e[1].id), cine: T.count('cinematic:end'), door: G.world.door('m5.coredoor').isOpen }; });
    t('the fight starts behind a closed door, with a checkpoint before it', r.st.step === 'boss' && r.cp.includes('m5:boss') && r.cine >= 1 && r.door === false, r);
    if (hasBoss) t('WARDEN PRIME is up at stage 1', r.boss?.stage === 1, r.boss);
    await shot('06-boss');
    // down the north stair first, then fight on the floor
    const descend = () => ev(() => { const S = window.__S; return S.go('m5.core.n', { radius: 1.2, timeout: 25, sprint: true }) && window.__ZH.player.pos.y < -4; });
    r = await descend(); t('walked down the curved stair to the floor', r, await ev(() => window.__S.at()));
    const log = []; let scripted = false, downs = 0;
    for (let i = 0; i < 60; i++) {
      const s = await ev(({ C, hasBoss }) => {
        const S = window.__S, G = window.__ZH; if (S.step() !== 'boss') return { over: true, step: S.step() };
        const f = hasBoss ? S.boss({ center: C, timeout: 45 }) : S.fight('m5.guardian', { timeout: 30, done: () => S.step() !== 'boss' });
        f.vars = { ...(G.missions.active?.vars || {}) }; f.flag = G.flags.get('story.m5.guardian'); return f;
      }, { C, hasBoss });
      if (s.over) { r = s; break; }
      log.push(`${s.why} ${s.t}s stage ${s.flag} boss ${s.boss ?? '-'}% hp ${s.health}/${s.shield} cores ${s.cores ?? '-'}`); console.log('   ' + log[log.length - 1]);
      if (s.why === 'stage') { await ev(() => window.__T.adv(0.5)); await shot('07-stage' + s.flag); }
      if (s.why === 'down') { downs++; await recover(); if (downs > 12) break; continue; }
      if (s.flag === '2' && !scripted) {
        // go down once on purpose, a little way into stage 2
        scripted = true;
        r = await ev(() => {
          const G = window.__ZH, S = window.__S, T = window.__T, out = {}; T.adv(3.5); out.before = T.state(); out.downs0 = T.count('player:down');
          G.player.damage(99999, { kind: 'test' }); out.down = T.count('player:down'); out.alive = G.player.alive;
          for (let k = 0; k < 60 && !S.alive(); k++) T.adv(0.1); T.adv(0.6);
          out.after = T.state(); out.last = G.checkpoints.last?.id; out.boss = G.boss?.active && { stage: G.boss.active.stage, frac: +(G.boss.active.hp / G.boss.active.maxHp).toFixed(2) }; out.door = G.world.door('m5.coredoor').isOpen; return out;
        });
        t('went down in stage 2', r.down === r.downs0 + 1 && r.alive === false, r);
        t.eq('resumed at the stage 2 checkpoint', [r.after.step, r.last], ['boss', 'm5:boss:stage2']);
        t('back on the floor at full health, away from the guardian', r.after.health === 100 && r.after.pos[1] < -4 && Math.hypot(r.after.pos[0] - C[0], r.after.pos[2] - C[2]) > 8, r.after);
        if (hasBoss) t('the guardian starts stage 2 again', r.boss?.stage === 2 && Math.abs(r.boss.frac - 0.7) < 0.02, r.boss);
        await shot('08-resumed');
      }
    }
    unscripted += downs;
    t(`the guardian is down (${downs} unscripted reboots)`, r.over && r.step === 'decimal', { r, log });
    if (hasBoss) t.eq('three stages in order, ending in boss:defeated', await ev(() => { const s = window.__T.events.filter((e) => e[0] === 'boss:stage').map((e) => e[1].stage); return [[...new Set(s)], window.__T.count('boss:defeated')]; }), [[1, 2, 3], 1]);
    t('a checkpoint at each stage', await ev(() => { const c = window.__T.events.filter((e) => e[0] === 'checkpoint').map((e) => e[1].id); return ['m5:boss', 'm5:boss:stage2', 'm5:boss:stage3'].every((k) => c.includes(k)); }));
    await shot('09-kneeling');
  }

  // =========================================================================================================
  t.section('6. the demand table');
  r = await terminal('m5.decimal', 'm5.console');
  t(`the table is corrected (${r.type}, ${r.steps} steps)`, r.solved && r.flag, r);
  r = await ev(async () => {
    const G = window.__ZH, T = window.__T, out = { tod: [], on: {} }; const t0 = G.time.now;
    for (let i = 0; i < 500 && window.__S.step() !== 'dawn'; i++) { T.adv(0.1); if (G.enemies.alive('m5.last') && !out.bowed) out.bowed = G.enemies.list.filter((e) => e.group === 'm5.last').length; }
    out.length = +(G.time.now - t0).toFixed(1); T.adv(3); out.end = T.last('cinematic:end'); out.st = T.state(); out.time = G.gfx.timeOfDay; out.down = G.flags.get('story.warden_down');
    out.dark = ['oldtown', 'streets', 'comms', 'warehouse', 'waterfront', 'garage', 'substation', 'control'].filter((z) => !G.flags.get('power.' + z)); out.clock = G.missions.objective.clock; return out;
  });
  t('midnight plays out and cuts to dawn', r.end && !r.end.skipped && r.st.step === 'dawn' && r.time === 'dawn', r);
  t('every zone has power and every machine is gone', !r.dark.length && r.st.enemies === 0 && r.down === true, [r.dark, r.st.enemies, r.down]);
  t.near('the player stands on the plaza', r.st.pos, [16, 0, -90], 2);
  await shot('10-dawn');

  t.section('7. epilogue, reward, credits, free roam');
  r = await ev(() => {
    const G = window.__ZH, T = window.__T, S = window.__S, out = {}; S.go('m5.venn', { radius: 2, timeout: 10 });
    for (let i = 0; i < 1200 && G.missions.active; i++) T.adv(0.1);
    out.complete = T.last('mission:complete'); out.state = G.missions.state('m5'); out.active = G.missions.active?.id || null; out.credits = G.economy.credits; T.adv(0.5);
    out.achievements = G.achievements?.unlocked?.() || T.events.filter((e) => e[0] === 'achievement').map((e) => e[1].id);
    for (let i = 0; i < 300 && G.state.mode === 'play'; i++) T.adv(0.1);
    out.mode = G.state.mode; out.screen = G.ui?.current?.id || G.ui?.current || null; return out;
  });
  t('mission complete, no mission active', r.complete?.id === 'm5' && r.state === 'done' && !r.active, r);
  t('1000 credits paid', r.complete?.reward?.credits === 1000 && r.credits >= credits0 + 1000, [r.complete?.reward, credits0, r.credits]);
  t('the credits roll after the last line', r.mode !== 'play', [r.mode, r.screen]);
  await b.page.waitForTimeout(600); if (args.shots) await b.page.screenshot({ path: `${args.shots}/11-credits.png` });
  await ev(() => { window.__ZH.ui?.close?.(); });
  for (let i = 0; i < 20 && await ev(() => window.__ZH.state.mode !== 'play'); i++) await b.page.waitForTimeout(100);      // the menu closes in real time
  r = await ev(() => {
    const G = window.__ZH, T = window.__T, S = window.__S, out = {}; if (G.state.mode !== 'play') return { mode: G.state.mode };
    out.mode = G.state.mode; out.time = G.gfx.timeOfDay; const a = S.at(); out.walk = S.go([10, 0.15, -90], { radius: 1, timeout: 15 }); out.from = a; out.to = S.at();
    T.adv(120); out.enemies = G.enemies.alive(); out.mission = G.missions.active?.id || null; out.alive = S.alive(); return out;
  });
  t('free roam continues at dawn', r.mode === 'play' && r.time === 'dawn' && r.walk && !r.mission && r.alive, r);
  t('two minutes later the district is still peaceful', r.enemies === 0, r.enemies);
  await shot('12-roam');

  const stats = await ev(() => ({ ...window.__S.stats, clock: +window.__ZH.time.now.toFixed(0), log: window.__S.log.slice(-90) }));
  console.log(`\n   ${stats.shots} shots, ${stats.hits} hits, ${stats.decrypts} decrypts, abilities ${JSON.stringify(stats.abilities)}, ${stats.solved} LINK answers, ${stats.medkits} medkits, ${unscripted} unscripted reboots, ${Math.round(stats.dmg)} damage taken`);
  console.log(`   game time ${stats.clock} s, wall time ${Math.round((Date.now() - started) / 1000)} s`);
  if (args.log) console.log(stats.log.join('\n'));
  t('console is clean', b.errors.length === 0, b.errors.slice(0, 6));
  await b.close();
  process.exit(t.summary() ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
