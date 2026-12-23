#!/usr/bin/env node
// Campaign stream: scripted playthrough of the drill mission in the test arena, driven by G.advance and the
// virtual input layer. Covers: a full run end to end, going down mid-mission and respawning at the checkpoint,
// reloading the page and continuing from the save, restarting the mission, replaying it after completion.
//   node tools/campaign-mission.cjs [--real] [--shots <dir>]
// By default the enemy system is left out (&no=enemies) and passive stand-in machines take its place, so the run
// is exact and repeatable. --real plays the same script against the real enemy AI (the player is shielded from
// harm except where the script takes them down on purpose).
// Exit code 0 when every check passes and the console is clean.
const { launch, checker } = require('./campaign-lib.cjs');
const argv = process.argv.slice(2), REAL = argv.includes('--real');
const args = {}; { const a = argv.filter((x) => x !== '--real'); for (let i = 0; i < a.length; i += 2) args[a[i].replace(/^--/, '')] = a[i + 1]; }
const URL = 'dev=1&arena=1&vlock=1&standins=1&devhud=1' + (REAL ? '' : '&no=enemies');
const EVENTS = ['mission:start', 'mission:step', 'mission:complete', 'mission:wave', 'mission:unlocked', 'objective', 'checkpoint', 'radio', 'pickup', 'interact:used',
  'player:down', 'player:respawn', 'checkpoint:reboot', 'cinematic:start', 'cinematic:end', 'achievement', 'enemy:destroyed', 'credits:changed', 'power:changed', 'autosave'];

(async () => {
  const t = checker();
  const b = await launch();
  const ev = (fn, arg) => b.page.evaluate(fn, arg);
  const shot = async (name) => { if (args.shots) await b.shot(`${args.shots}/${name}.png`); };
  const rec = () => ev((names) => window.__T.record(names), EVENTS);

  // ---- helpers that run in the page ---------------------------------------------------------------------
  const toBreaker = () => ev(() => {
    const T = window.__T, G = window.__ZH, out = {};
    out.s0 = T.state();
    out.walkDoor = T.walkTo(-1.9, 11.5, { radius: 0.8, until: () => G.missions.active?.stepId !== 'doorway' }); T.adv(1.2);
    out.s1 = T.state();
    out.walkCells = T.walkTo(-1.9, 8.5, { radius: 0.4, until: () => G.missions.active?.stepId !== 'cells' }); T.adv(1.2);
    out.s2 = T.state();
    out.walkBreaker = T.walkTo(2, 8.3, { radius: 0.4 });
    out.aim = T.lookAt(2, 1.3, 6.45); T.adv(0.1);
    const tg = G.interact.target; out.target = tg && { id: tg.id, prompt: tg.prompt, hold: tg.hold, key: tg.key };
    G.input.tap('interact'); T.adv(0.5); out.progress = G.interact.target?.progress ?? null;
    T.adv(0.7); out.afterUse = T.state();
    T.adv(1.0); out.s3 = T.state();
    return out;
  });
  const fightWaves = (stopAfterWave1) => ev((stop) => {
    const T = window.__T, G = window.__ZH, out = { modeAtStart: G.state.mode, safeInCutscene: G.state.mode !== 'cutscene' || G.player.invulnerable === true };
    for (let i = 0; i < 80 && G.state.mode === 'cutscene'; i++) T.adv(0.1);            // let the camera move play out
    out.modeAfter = G.state.mode; out.vulnerableAfter = G.player.invulnerable !== true;
    if (!G.enemies.standin && G.player) G.player.invulnerable = true;                  // real AI: keep the scripted run alive
    out.lane = T.path([[4.5, 8.3], [4.5, -9]], { radius: 0.6, timeout: 12 });           // step out from behind the pillar to a clear firing line
    for (let i = 0; i < 40 && G.enemies.alive() === 0; i++) T.adv(0.1);
    out.wave1 = { alive: G.enemies.alive(), counter: G.missions.objective.counter && { ...G.missions.objective.counter }, groups: [...new Set(G.enemies.list.map((e) => e.group))] };
    out.shots1 = T.clearEnemies();
    out.afterWave1 = { alive: G.enemies.alive(), drops: G.pickups.list.filter((p) => p.tag === 'drop').length };
    if (stop) return out;
    for (let i = 0; i < 80 && G.enemies.alive() === 0 && G.missions.active?.stepId === 'drones'; i++) T.adv(0.1);
    out.wave2 = { alive: G.enemies.alive(), counter: G.missions.objective?.counter && { ...G.missions.objective.counter }, types: G.enemies.list.map((e) => e.type).sort() };
    out.shots2 = T.clearEnemies();
    T.adv(1.5);
    out.end = T.state();
    return out;
  }, !!stopAfterWave1);

  // =========================================================================================================
  t.section('1. boot into the drill (play.html?dev=1&arena=1&vlock=1&mission=m0)');
  await b.open(URL + '&mission=m0');
  await rec();
  let s = await ev(() => { window.__T.adv(0.5); return { st: window.__T.state(), list: window.__ZH.missions.list().map((m) => `${m.id}:${m.state}`), has: !!window.__ZH.weapons?.has?.('sidearm'), validate: window.__ZH.missions.validate() }; });
  console.log('   stand-ins in use:', JSON.stringify(s.st.standins), REAL ? '(real enemy AI)' : '(passive stand-in machines)');
  t.eq('mission m0 is active at step "doorway"', [s.st.mission, s.st.step], ['m0', 'doorway']);
  t.eq('objective text', s.st.text, 'Go through the doorway');
  t('objective marker and optional marker are visible', s.st.markers.length === 2 && s.st.markers[0].startsWith('objective@-1.9') && s.st.markers[1].startsWith('optional@'), s.st.markers);
  t.eq('checkpoint saved at mission start', s.st.last && s.st.last.id, 'm0:doorway');
  t('Juno is on the radio', /^Relay, this is Juno/.test(s.st.radio || ''), s.st.radio);
  t('mission list: m0 active, story missions locked until scripted', s.list[0] === 'm0:active' && s.list.includes('m1:locked'), s.list);
  t('the sidearm is guaranteed by ensure', s.has);
  t('the drill passes validation', s.validate.m0.errors.length === 0 && s.validate.m0.warnings.length === 0, s.validate.m0);
  t.near('player starts on the start pad', s.st.pos, [0, 0, 30]);
  await shot('01-start');

  t.section('2. movement, pickup, interactable');
  let r = await toBreaker();
  t('walked through the doorway (virtual input)', r.walkDoor && r.s1.step === 'cells', r.s1.pos);
  t('marker moved to the cells', r.s1.markers.some((m) => m.startsWith('objective@-1.9,0.0,8.5')), r.s1.markers);
  t('cells collected by walking over them', r.walkCells && r.s2.step === 'breaker' && r.s2.flags['pickup.m0.cells.p0'] === true, r.s2.flags);
  t.eq('interact target is the breaker', r.target, { id: 'm0.breaker', prompt: 'Reset breaker', hold: 1, key: 'E' });
  t('hold shows progress (0.5 s into a 1 s hold)', r.progress > 0.35 && r.progress < 0.65, r.progress);
  t('breaker used: power.arena and the step flag are set', r.afterUse.flags['power.arena'] === true && r.afterUse.flags['story.m0.breaker'] === true, r.afterUse.flags);
  t.eq('next step is the fight, with a checkpoint', [r.s3.step, r.s3.last.id], ['drones', 'm0:drones']);
  t('a medkit is guaranteed before the fight', r.s3.medkits >= 1, r.s3.medkits);
  const e2 = await ev(() => ({ picks: window.__T.count('pickup', (p) => p.kind === 'cell'), used: window.__T.count('interact:used', (p) => p.id === 'm0.breaker'), cps: window.__T.events.filter((e) => e[0] === 'checkpoint').map((e) => e[1].id), power: window.__T.count('power:changed', (p) => p.zone === 'arena' && p.on) }));
  t.eq('events: pickup, interact:used, power:changed, two checkpoints', e2, { picks: 1, used: 1, cps: ['m0:drones'], power: 1 });
  const cpState = r.s3;
  await shot('02-fight-start');

  t.section('3. reload the page and continue from the save');
  await b.page.waitForTimeout(700);                              // the store writes 400 ms after a commit
  await b.open(URL + '&continue=1');
  await rec();
  s = await ev(() => { window.__T.adv(0.3); return window.__T.state(); });
  t.eq('continue resumes mission m0 at the checkpoint step', [s.mission, s.step], ['m0', 'drones']);
  t.near('player is where the checkpoint was taken', s.pos, cpState.pos, 0.6);
  t('flags came back (power.arena, breaker, collected cells)', s.flags['power.arena'] === true && s.flags['story.m0.breaker'] === true && s.flags['pickup.m0.cells.p0'] === true, s.flags);
  t.eq('inventory came back', [s.medkits, s.credits], [cpState.medkits, cpState.credits]);
  t('the step briefing is spoken again after a reload', /Training machines inbound/.test(s.radio || ''), s.radio);
  t('the optional pickup is back in the world', s.pickups.includes('item:mission'), s.pickups);

  t.section('4. go down mid-mission, respawn at the checkpoint');
  r = await fightWaves(true);
  t('the fight opens with a camera move, then gives control back', r.modeAtStart === 'play' || r.modeAfter === 'play', [r.modeAtStart, r.modeAfter]);
  t('the player cannot be hurt during the camera move, and can afterwards', r.safeInCutscene && r.vulnerableAfter, [r.safeInCutscene, r.vulnerableAfter]);
  t('wave 1: two machines, HUD counter 1 / 2', r.wave1.alive === 2 && r.wave1.counter && r.wave1.counter.n === 1 && r.wave1.counter.total === 2, r.wave1);
  t('wave 1 cleared with the weapon (aim with look input, fire with the fire action)', r.afterWave1.alive === 0 && (REAL ? r.shots1.includes('shot') : r.shots1.every((x) => x === 'shot')), r.shots1);
  console.log('   shots:', JSON.stringify(r.shots1), 'drops on the ground:', r.afterWave1.drops);
  s = await ev(() => {
    const T = window.__T, G = window.__ZH, out = {};
    for (let i = 0; i < 80 && G.enemies.alive() === 0; i++) T.adv(0.1);             // wave 2 arrives
    T.walkTo(0, 2, { radius: 1.5, timeout: 6 });                                    // wander off, collect some salvage
    out.before = T.state(); out.wave = G.missions.objective.counter && G.missions.objective.counter.n;
    G.player.invulnerable = false;
    G.player.damage(99999, { kind: 'test' });
    if (G.player.alive !== false) G.bus.emit('player:down', { pos: G.player.pos });
    out.down = T.state(); out.downEvents = T.count('player:down');
    T.adv(1.0); out.mid = T.state();
    T.adv(1.8); out.after = T.state(); out.respawns = T.count('player:respawn'); out.reboots = T.count('checkpoint:reboot');
    for (let i = 0; i < 40 && G.enemies.alive() === 0; i++) T.adv(0.1);
    out.again = { alive: G.enemies.alive(), counter: G.missions.objective.counter && { ...G.missions.objective.counter } };
    return out;
  });
  t('went down during wave 2', s.wave === 2 && s.down.alive === false && s.downEvents === 1, [s.wave, s.down.alive, s.downEvents]);
  t('reboot sequence: frozen for about 2.4 s', s.down.rebooting && s.mid.rebooting && !s.after.rebooting && s.reboots === 1, [s.down.rebooting, s.mid.rebooting, s.after.rebooting]);
  t.eq('player:respawn emitted once', s.respawns, 1);
  t.eq('back at the checkpoint step', [s.after.mission, s.after.step], ['m0', 'drones']);
  t.near('respawned at the checkpoint position', s.after.pos, cpState.pos, 0.6);
  t('alive with full health', s.after.alive === true && s.after.health === 100, [s.after.alive, s.after.health]);
  t.eq('credits rewound to the checkpoint (salvage after it is lost)', s.after.credits, cpState.credits);
  t('salvage drops were cleared', !s.after.pickups.includes('salvage:drop'), s.after.pickups);
  t('world flags kept', s.after.flags['power.arena'] === true);
  t.eq('the mission counts the down', s.after.downs, 1);
  t('enemies of the step were reset: wave 1 again', s.again.alive === 2 && s.again.counter && s.again.counter.n === 1, s.again);
  await shot('03-respawned');

  t.section('5. restart the mission');
  s = await ev(() => { const T = window.__T, G = window.__ZH; const ok = G.missions.restart(); T.adv(0.4); return { ok, st: T.state(), cells: G.pickups.list.filter((p) => p.kind === 'cell').length }; });
  t('restart() goes back to step 0 on the start pad', s.ok && s.st.step === 'doorway' && Math.hypot(s.st.pos[0], s.st.pos[2] - 30) < 1, s.st.pos);
  t('the world is as it was at mission start (no power, no breaker flag)', !s.st.flags['power.arena'] && !s.st.flags['story.m0.breaker'] && !s.st.flags['pickup.m0.cells.p0'], s.st.flags);
  t('enemies removed, downs reset', s.st.enemies === 0 && s.st.downs === 0, [s.st.enemies, s.st.downs]);
  t('restart speaks the briefing again', /^Relay, this is Juno/.test(s.st.radio || ''), s.st.radio);

  t.section('6. complete the drill end to end');
  await ev(() => window.__T.clearEvents());
  r = await toBreaker();
  t('steps 1 to 3 again after the restart', r.s1.step === 'cells' && r.s2.step === 'breaker' && r.s3.step === 'drones', [r.s1.step, r.s2.step, r.s3.step]);
  r = await fightWaves(false);
  t('wave 2: hound, drone and trooper, HUD counter 2 / 2', r.wave2.alive === 3 && r.wave2.counter && r.wave2.counter.n === 2 && JSON.stringify(r.wave2.types) === '["drone","hound","trooper"]', r.wave2);
  t.eq('after both waves the step is "return"', r.end.step, 'return');
  if (!REAL) t('every machine was taken offline by weapon fire', r.shots1.concat(r.shots2).every((x) => x === 'shot'), r.shots1.concat(r.shots2));
  console.log('   shots:', JSON.stringify(r.shots1.concat(r.shots2)));
  s = await ev(() => {
    const T = window.__T, G = window.__ZH, out = {};
    out.before = T.state();
    out.climb = T.path([[-30, -21], [-30, -12.5], [-27.5, -10.5]], { radius: 0.7, timeout: 25 });
    T.adv(0.5); out.top = T.state();
    out.optEvents = T.events.filter((e) => e[0] === 'objective' && e[1].optional && e[1].done).length;
    out.back = T.path([[-19.5, -9], [-19, 3], [-12, 10], [-12, 19], [0, 29.5]], { radius: 1.0, timeout: 25 });   // off the platform, round the ramp and the wall
    T.adv(1.5); out.end = T.state();
    out.complete = T.last('mission:complete'); out.ach = T.events.filter((e) => e[0] === 'achievement').map((e) => e[1].id);
    out.list = G.missions.list().find((m) => m.id === 'm0'); out.autosaves = T.count('autosave');
    out.journal = { radio: G.journal.radioLog().length, objectives: G.journal.objectives() };
    for (let i = 0; i < 150 && G.radio.busy; i++) T.adv(0.1);
    out.closing = T.events.filter((e) => e[0] === 'radio').map((e) => e[1].text).slice(-1)[0];
    return out;
  });
  t('climbed the stairs to the platform', s.climb && s.top.pos[1] > 2.5, s.top.pos);
  t('optional objective done: token collected, 40 credits paid', s.top.optional[0] === 'token:done' && s.optEvents === 1 && s.top.credits >= s.before.credits + 40, [s.top.optional, s.before.credits, s.top.credits]);
  t('walked back to the start pad', s.back, s.end.pos);
  t('mission:complete fired with the reward', s.complete && s.complete.id === 'm0' && s.complete.first === true && s.complete.reward.credits === 100 && s.complete.reward.cores === 1 && s.complete.reward.medkits === 1, s.complete);
  t.eq('optional objectives reported 1 / 1', s.complete && s.complete.optional, { done: 1, total: 1 });
  t('reward paid: +100 credits, +1 core, +1 medkit', s.end.credits >= s.top.credits + 100 && s.end.cores === s.top.cores + 1 && s.end.medkits === s.top.medkits + 1, [s.top.credits, s.end.credits, s.end.cores, s.end.medkits]);
  t('mission is done, nothing active, flag mission.m0 = done', s.end.mission === null && s.list.state === 'done' && s.end.flags['mission.m0'] === 'done', [s.end.mission, s.list.state]);
  t('achievement "drill" unlocked', s.ach.includes('drill'), s.ach);
  t('free roam autosave written', s.autosaves >= 1 && s.end.last && s.end.last.id === 'roam', s.end.last);
  t('journal logged the radio', s.journal.radio >= 5 && s.journal.objectives === null, s.journal.radio);
  t('the closing line from onComplete is spoken after the mission ends', /^Drill complete/.test(s.closing || ''), s.closing);
  const done = s.end;
  await shot('04-complete');

  t.section('7. replay after completion');
  s = await ev(() => { const T = window.__T, G = window.__ZH; T.clearEvents(); const ok = G.missions.start('m0'); T.adv(0.4); return { ok, st: T.state() }; });
  t('a finished mission can be started again as a replay', s.ok && s.st.mission === 'm0' && s.st.replay === true && s.st.step === 'doorway', s.st);
  t('the replay starts from the world as it was before the mission', !s.st.flags['power.arena'] && !s.st.flags['mission.m0'] && !s.st.flags['pickup.m0.cells.p0'], s.st.flags);
  t.eq('what the player owns is kept', [s.st.credits, s.st.cores], [done.credits, done.cores]);
  r = await toBreaker();
  r = await fightWaves(false);
  s = await ev(() => { const T = window.__T, G = window.__ZH; T.path([[-12, 10], [-12, 19], [0, 29.5]], { radius: 1.0, timeout: 25 }); T.adv(1.5); return { st: T.state(), complete: T.last('mission:complete'), list: G.missions.list().find((m) => m.id === 'm0') }; });
  t('replay completed', s.complete && s.complete.id === 'm0' && s.complete.first === false && s.st.mission === null, s.complete);
  t.eq('replay pays 20% of the credits and nothing else', s.complete && s.complete.reward, { credits: 20 });
  t.eq('completions counted', s.list.completions, 2);
  t('after the replay the world is back in its finished state', s.st.flags['mission.m0'] === 'done' && s.st.flags['power.arena'] === true, s.st.flags);

  t.section('8. free roam: ambient patrols, going down, session flows');
  s = await ev(() => {
    const T = window.__T, G = window.__ZH, out = {};
    T.adv(40); out.secured = G.enemies.alive();                                     // arena power is on: secured, nothing spawns
    G.flags.set('power.arena', false);
    let dmin = Infinity; const off = G.bus.on('enemy:spawn', (e) => { dmin = Math.min(dmin, e.pos.distanceTo(G.player.pos)); });
    T.adv(60); off();
    out.patrol = { alive: G.enemies.alive(), groups: [...new Set(G.enemies.list.map((e) => e.group))], dmin: Math.round(dmin) };
    T.adv(120); out.later = G.enemies.alive();                                      // one patrol per zone, no pile-up
    const credits = G.economy.credits;
    G.player.invulnerable = false;
    G.player.damage(99999, { kind: 'test' }); T.adv(3);
    out.roamDown = { st: T.state(), creditsKept: G.economy.credits === credits };
    for (const e of Array.from(G.enemies.list)) G.enemies.damage(e, 99999, {});
    T.adv(30); out.cooldown = G.enemies.alive();                                    // cleared patrol: the zone stays quiet for a while
    G.flags.set('power.arena', true);
    return out;
  });
  t.eq('secured zone: no ambient machines', s.secured, 0);
  t('unsecured zone: one small patrol, spawned far from the player', s.patrol.alive >= 1 && s.patrol.alive <= 2 && s.patrol.groups.join() === 'ambient.arena' && s.patrol.dmin >= 38, s.patrol);
  t('patrols do not pile up', s.later <= 2, s.later);
  t('down in free roam: respawn, nothing lost', s.roamDown.st.alive === true && s.roamDown.st.health === 100 && s.roamDown.creditsKept && s.roamDown.st.mission === null, s.roamDown.st);
  t.eq('a cleared patrol does not come straight back', s.cooldown, 0);

  s = await ev(() => {
    const T = window.__T, G = window.__ZH, out = {};
    const credits = G.economy.credits;
    G.session.end(); out.ended = { mode: G.state.mode, active: G.missions.active, pickups: G.pickups.list.length };
    G.session.start({ continue: true }); G.input.setContext('game'); G.input.setVirtualLock(true); T.adv(0.3);
    out.cont = { st: T.state(), sameCredits: G.economy.credits === credits };
    G.session.end(); G.session.start({ mission: 'm0' }); G.input.setContext('game'); G.input.setVirtualLock(true); T.adv(0.3);
    out.select = T.state();
    G.session.end(); G.session.start({ newGame: true }); G.input.setContext('game'); G.input.setVirtualLock(true); T.adv(0.3);
    out.fresh = { st: T.state(), list: G.missions.list().map((m) => `${m.id}:${m.state}`), has: G.checkpoints.hasSave() };
    return out;
  });
  t('session end cleans up', s.ended.mode === 'title' && s.ended.active === null && s.ended.pickups === 0, s.ended);
  t('{ continue } restores free roam with the saved inventory', s.cont.st.mission === null && s.cont.sameCredits && s.cont.st.flags['mission.m0'] === 'done', s.cont.st);
  t('{ mission } from mission select starts a replay with the profile inventory', s.select.mission === 'm0' && s.select.replay === true && s.select.credits > 0, [s.select.mission, s.select.replay, s.select.credits]);
  t('{ newGame } wipes campaign progress', s.fresh.st.mission === null && s.fresh.st.credits === 0 && s.fresh.list[0] === 'm0:available' && Object.keys(s.fresh.st.flags).length === 0, s.fresh);

  t.section('console');
  t('zero console errors from the campaign stream', b.errors.length === 0, b.errors);
  const peers = [...new Set(b.peer)];
  if (peers.length) console.log('   (not counted: files other streams have not landed yet: ' + peers.join(', ') + ')');
  await b.close();
  process.exit(t.summary() ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
