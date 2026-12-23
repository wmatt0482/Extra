#!/usr/bin/env node
// Scripted playthrough of Mission 1 "Blackout" in the real game: real player controller, real enemy AI, real LINK
// and terminal, driven by G.advance and the virtual input layer (tools/oldtown-bot.cjs). The player is never
// shielded: it is taken down once on purpose while holding the court, to prove the checkpoint, and if it goes down
// by itself it resumes as a person would.
//   node tools/oldtown-play.cjs [--shots <dir>] [--sectors streets,oldtown,comms] [--combat story|standard|veteran]
//        [--novice 1]   play like somebody who has never held a controller: slow to react, shaky aim, no footwork
//        [--newgame 0]  skip section 0, which starts the game from the title screen with a real keyboard and mouse
// Exit code 0 when every check passes and the console is clean.
const { launch, checker, BASE } = require('./campaign-lib.cjs');
const bot = require('./oldtown-bot.cjs');
const argv = process.argv.slice(2), args = {};
for (let i = 0; i < argv.length; i += 2) args[argv[i].replace(/^--/, '')] = argv[i + 1];
const NOVICE = !!+(args.novice || 0), COMBAT = args.combat || (NOVICE ? 'story' : 'standard');
const URL = `dev=1&vlock=1&puzzledev=1&sectors=${args.sectors || 'streets,oldtown,comms'}&mission=m1`;
const EVENTS = ['mission:start', 'mission:step', 'mission:complete', 'mission:unlocked', 'mission:wave', 'objective', 'checkpoint', 'pickup', 'player:down', 'player:respawn', 'player:mantle',
  'power:changed', 'cinematic:start', 'cinematic:end', 'credits:changed', 'ability:used', 'enemy:destroyed', 'weapon:fire', 'weapon:reloaded', 'interact:used', 'radio', 'cache:opened', 'log:found', 'ui:toast'];

(async () => {
  const t = checker(), b = await launch({ width: 1280, height: 720 }), started = Date.now();
  b.page.setDefaultTimeout(600000);
  const cdp = await b.context.newCDPSession(b.page); await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  const ev = (fn, arg) => b.page.evaluate(fn, arg);
  const shot = async (name) => { if (args.shots) await b.shot(`${args.shots}/${name}.png`); };
  const at = (r) => JSON.stringify(r);

  /** Fight until the step changes, resuming at the checkpoint as often as needed. */
  const fight = async (step, opts = {}) => {
    const r = { downs: 0, fights: [] };
    for (let i = 0; i < 30; i++) {
      const o = await ev(({ step, opts }) => {
        const S = window.__S, T = window.__T, G = window.__ZH;
        if (S.step() !== step) return { over: true, step: S.step() };
        const f = S.fight(null, { timeout: 25, done: () => S.step() !== step, ...opts });
        if (f.why === 'down') { S.stats.downs++; for (let k = 0; k < 40 && !S.alive(); k++) T.adv(0.1); T.adv(0.3); }
        T.adv(0.5); return f;
      }, { step, opts: { ...opts, novice: NOVICE } });
      if (o.over) { r.next = o.step; break; }
      r.fights.push(`${o.why} ${o.t}s hp${o.health}/${o.shield}${o.left ? ' left ' + o.left : ''}`);
      if (o.why === 'down') r.downs++;
      if (r.downs > 5) { r.stuck = true; break; }
    }
    r.state = await ev(() => { const G = window.__ZH; return { step: window.__S.step(), health: Math.round(G.player.health), medkits: G.inventory.count('medkit') }; });
    console.log(`   ${step}: ${at(r.fights)}, ${r.downs} downs -> ${at(r.state)}`);
    return r;
  };

  let r;
  // =========================================================================================================
  if (args.newgame !== '0') {
    t.section('0. title screen, New Game (real keyboard and mouse, no dev switches)');
    await b.page.goto(`${BASE}?vlock=1&q=low`, { waitUntil: 'load', timeout: 300000 });
    await b.page.waitForFunction(() => window.__ZH && window.__ZH.ready, null, { timeout: 900000 });
    const settle = (ms) => b.page.waitForTimeout(ms);                       // menus animate in real time
    await b.page.keyboard.press('Enter'); await settle(900);
    await b.page.getByText(/^New Game/i).first().click(); await settle(900);
    await b.page.fill('input.zh-input', 'Tester');
    await b.page.locator('[data-submit]').click();
    await b.page.waitForFunction(() => window.__ZH.state.mode === 'play' && window.__ZH.missions.active, null, { timeout: 300000 }).catch(() => {});
    r = await ev(() => { const G = window.__ZH; G.loop.stop(); G.advance(0.5); let shots = 0; G.bus.on('weapon:fire', () => shots++); G.input.setVirtual('fire', true); G.advance(0.4); G.input.setVirtual('fire', false); G.advance(0.2);
      return { mission: G.missions.active?.id, step: G.missions.active?.stepId, owned: [...G.weapons.owned], current: G.weapons.current?.id ?? null, shots, pos: G.player.pos.toArray().map((v) => +v.toFixed(1)), credits: G.economy.credits, medkits: G.inventory.count('medkit'), clock: G.missions.objective?.text }; });
    t.eq('New Game starts Mission 1 at its first step', [r.mission, r.step], ['m1', 'barrier']);
    t.near('at the Grid Response corner', r.pos, [-116, 0, 44]);
    t('empty hands: no weapon owned, none current, the fire button does nothing', r.owned.length === 0 && r.current === null && r.shots === 0, r);
    await shot('00-newgame');
  }

  t.section(`1. boot (play.html?${URL})`);
  await b.open(URL);
  await ev(bot);
  await ev((names) => window.__T.record(names), EVENTS);
  r = await ev((combat) => { const G = window.__ZH, T = window.__T; G.enemies.difficulty = combat; T.adv(0.6); return { st: T.state(), v: G.missions.validate().m1, m2: G.missions.state('m2'), m2ready: !!G.missions.def('m2')?.ready, combat: G.enemies.difficulty, owned: [...G.weapons.owned] }; }, COMBAT);
  console.log(`   combat setting: ${r.combat}${NOVICE ? ', novice hands' : ''}`);
  t('validation: no errors, no warnings, no missing places', !r.v.errors.length && !r.v.warnings.length && !r.v.missing.length, r.v);
  t.eq('mission m1 is active at its first step', [r.st.mission, r.st.step], ['m1', 'barrier']);
  t.eq('the player owns no weapon yet', r.owned, []);
  t('Juno opens on the radio', /^Relay, this is Juno/.test(r.st.radio || ''), r.st.radio);
  await shot('01-start');

  t.section('2. over the barrier, the case, the shutter');
  r = await ev(() => {
    const G = window.__ZH, T = window.__T, S = window.__S, out = {}; const L = 1 / 60;
    out.walk = S.go([-107.9, 0, 42.2], { direct: true, radius: 0.35, timeout: 12 });
    G.input.setVirtual('moveF', true); T.adv(1.2); G.input.setVirtual('moveF', false); out.blocked = S.at()[0] < -107;
    out.climb = S.climb(-104, 42.2, 0, 2); out.off = S.go([-105.2, 0, 42.2], { direct: true, radius: 0.5, timeout: 6 }); T.adv(0.8);
    out.mantles = T.count('player:mantle'); out.step1 = S.step();
    return out;
  });
  t('the barrier stops a walking player', r.blocked, r);
  t('jumping at it climbs over', r.climb && r.off && r.mantles >= 1 && r.step1 === 'case', r);
  await shot('02-case');
  r = await ev(() => {
    const G = window.__ZH, T = window.__T, S = window.__S, out = {};
    out.go = S.go('m1.case_front', { radius: 0.45, timeout: 12 }); out.use = S.use('m1.case', G.world.anchor('m1.case').pos); T.adv(1.3);
    out.owned = [...G.weapons.owned]; out.current = G.weapons.current?.id; out.step = S.step(); const n = T.count('weapon:fire');
    G.input.setVirtual('fire', true); T.adv(0.05); G.input.setVirtual('fire', false); T.adv(0.4); out.fired = T.count('weapon:fire') - n; return out;
  });
  t('took the VOLT from the case, and it fires', r.use === 'Take the VOLT sidearm' && r.current === 'sidearm' && r.owned.length === 1 && r.fired === 1 && r.step === 'shutter', r);
  r = await ev(() => {
    const G = window.__ZH, T = window.__T, S = window.__S, out = {};
    out.go = S.go('m1.shutter_front', { radius: 0.6, timeout: 60 });
    S.steer(-60.6, 28); for (let i = 0; i < 70; i++) { S.steer(-60.6, 28); T.adv(1 / 60); } S.release(); out.standing = S.at();
    G.input.setVirtual('crouch', true); T.adv(0.4);
    for (let i = 0; i < 260 && G.player.pos.z > 28.6; i++) { S.steer(-60.6, 28); T.adv(1 / 60); }
    S.release(); T.adv(0.9); out.under = S.at(); out.stood = !G.player.crouched; out.step = S.step(); return out;
  });
  t('the shutter stops a standing player', r.go && r.standing[2] > 30.5, r);
  t('crouching passes under it, and the player stands up inside', r.under[2] < 29 && r.stood && r.step === 'dark', r);
  await shot('03-alley-dark');

  t.section('3. flashlight, the Wasp, reload, the Hound');
  r = await ev(() => { const G = window.__ZH, T = window.__T, S = window.__S; G.input.tap('flashlight'); T.adv(1.2); return { light: G.viewmodel.flashlight, step: S.step(), foes: S.foes().map((e) => e.type), cp: T.state().last.id }; });
  t('flashlight on; checkpoint; one Wasp in the alley', r.light === true && r.step === 'wasp' && at(r.foes) === '["drone"]' && r.cp === 'm1:wasp', r);
  await ev(() => window.__S.go('m1.alley_mid', { timeout: 15 }));
  r = await fight('wasp'); t('Wasp offline', r.next === 'reload', r);
  r = await ev(() => { const G = window.__ZH, T = window.__T, S = window.__S; T.adv(0.5); const n = T.count('weapon:reloaded'); G.input.tap('reload'); T.adv(2.6); return { n: T.count('weapon:reloaded') - n, step: S.step(), cp: T.state().last.id }; });
  t('reloaded, on to the Hound with a checkpoint', r.step === 'hound' && r.cp === 'm1:hound', r);
  await ev(() => { const S = window.__S, T = window.__T; for (let i = 0; i < 90 && !S.foes().length; i++) T.adv(0.1); T.adv(1); });
  await shot('04-hound');
  r = await fight('hound'); t('Hound offline', r.next === 'link', r);
  t('it came out of the workshop side door', await ev(() => window.__ZH.world.door('m1.side_door').isOpen));

  t.section('4. LINK, overcharge, the fused lock');
  r = await ev(() => {
    const G = window.__ZH, T = window.__T, S = window.__S, out = {};
    S.go('m1.gate', { timeout: 20 }); const L = G.world.anchor('m1.lock').pos;
    const shoot = () => { for (let i = 0; i < 40; i++) { S.turn(L, 0.7); T.adv(1 / 60); } G.input.setVirtual('fire', true); T.adv(0.04); G.input.setVirtual('fire', false); T.adv(0.7); };
    const gate = G.world.door('m1.court_gate'); out.gate0 = gate.blocked();
    out.solved = S.wrist('overcharge'); T.adv(1); out.mode = G.state.mode; out.cores = G.charge.cores; out.step = S.step();
    shoot(); out.plain = !!G.flags.get('m1.lock_broken');
    G.input.tap('abilityOvercharge'); T.adv(0.5); out.over = G.abilities.overcharged; T.adv(11); out.lapsed = !G.abilities.overcharged; out.text = G.missions.objective.text;      // waited too long
    S.wrist('overcharge'); T.adv(0.6); G.input.tap('abilityOvercharge'); T.adv(0.5); shoot(); out.broken = !!G.flags.get('m1.lock_broken'); T.adv(1.6);
    out.open = gate.isOpen; out.end = S.step(); out.log = S.log.slice(-3); return out;
  });
  t('the gate is locked; one LINK answer stores a core', r.gate0 === 'Locked' && r.solved && r.cores === 1 && r.step === 'lock' && r.mode === 'play', r);
  t('an ordinary shot does not break the lock', r.plain === false, r);
  t('letting the overcharge run out is not a dead end: the objective asks for another core', r.over && r.lapsed && r.text === 'Open LINK for another core', r);
  t('an overcharged shot breaks it and the gate opens', r.broken && r.open && r.end === 'court', r);
  await shot('05-gate-open');

  t.section('5. Lantern Court and the transformer');
  r = await ev(() => { const T = window.__T, S = window.__S; return { foes: S.foes().map((e) => e.type).sort(), cp: T.state().last.id, med: T.state().medkits }; });
  t.eq('two Wasps and a Hound; checkpoint; a medkit in the bag', [r.foes, r.cp, r.med >= 1], [['drone', 'drone', 'hound'], 'm1:court', true]);
  r = await fight('court', { hold: [-59.6, 0.15, 11.6], leash: 4 }); t('court cleared', r.next === 'transformer', r);
  r = await ev(async () => { const G = window.__ZH, T = window.__T, S = window.__S; const o = await S.terminal('m1.transformer', 'm1.terminal_front'); o.dark = !G.flags.get('power.oldtown'); return o; });
  t(`transformer solved at its terminal (${r.type}, ${r.steps} steps)`, r.solved && r.flag && r.type === 'load-balance', r);
  r = await ev(() => {
    const G = window.__ZH, T = window.__T, S = window.__S, out = { modes: new Set() };
    for (let i = 0; i < 160 && S.step() !== 'hold'; i++) { T.adv(0.1); out.modes.add(G.state.mode); if (i === 74) out.mid = true; }
    out.modes = [...out.modes]; out.power = !!G.flags.get('power.oldtown'); out.step = S.step(); out.gates = ['w', 'e', 'n'].map((k) => G.world.door('oldtown.gate_' + k).isOpen || !!G.flags.get(`door.oldtown.gate_${k}.open`)); return out;
  });
  t('power is back after a short camera move, lockdown gates roll open', r.power && r.modes.includes('cutscene') && r.step === 'hold' && r.gates.every(Boolean), r);

  t.section('6. hold the court: go down once, resume, win');
  const cp = await ev(() => { window.__T.adv(0.4); return window.__T.state(); });
  r = await ev(() => {
    const G = window.__ZH, T = window.__T, S = window.__S, out = {};
    S.go('m1.hold', { timeout: 15 }); for (let i = 0; i < 200 && !S.foes().length; i++) T.adv(0.1); T.adv(3); out.foes = S.foes().map((e) => e.type).sort(); out.d0 = T.count('player:down');
    G.player.damage(99999, { kind: 'test' }); out.down = G.player.alive === false; for (let i = 0; i < 60 && !S.alive(); i++) T.adv(0.1); T.adv(0.4); out.after = T.state(); out.owned = [...G.weapons.owned]; return out;
  });
  t.eq('first group: two Wasps and a Hound', r.foes, ['drone', 'drone', 'hound']);
  t('went down, resumed at the same step with full health and the VOLT', r.down && r.after.step === 'hold' && r.after.health === 100 && r.owned.includes('sidearm') && r.after.downs === 1, r);
  t.near('at the checkpoint position', r.after.pos, cp.pos, 1);
  t('the power stays on and the group starts over', r.after.flags['power.oldtown'] === true && r.after.enemies === 0, r.after);
  r = await fight('hold', { hold: [-57.2, 0.15, -4.4], leash: 5 });
  const down = await ev(() => { const T = window.__T; return { waves: T.events.filter((e) => e[0] === 'mission:wave').map((e) => e[1].n), gone: T.count('enemy:destroyed') }; });
  t('both groups offline: the court is held', r.next === 'tess', [r, down]);
  await shot('06-court-held');

  t.section('7. Tess, reward, Mission 2');
  r = await ev(() => {
    const G = window.__ZH, T = window.__T, S = window.__S, out = { c0: G.economy.credits, m0: G.inventory.count('medkit') };
    out.go = S.go('safehouse', { radius: 1.2, timeout: 60, until: () => !G.missions.active }); T.adv(1.5);
    out.complete = T.last('mission:complete'); out.credits = G.economy.credits; out.med = G.inventory.count('medkit'); out.m1 = G.missions.state('m1'); out.m2 = G.missions.state('m2'); out.unlocked = T.events.filter((e) => e[0] === 'mission:unlocked').map((e) => e[1].id); out.told = T.events.some((e) => e[0] === 'ui:toast' && /Mission 2 is not available yet/.test(e[1]?.text || ''));
    out.active = G.missions.active?.id ?? null; out.mode = G.state.mode; out.text = G.missions.objective?.text; out.flag = G.flags.get('mission.m1'); out.markers = G.missions.markers.filter((m) => m.visible).map((m) => [m.kind, +m.pos.x.toFixed(0), +m.pos.z.toFixed(0)]);
    out.shop = S.use('shop:tess', G.interact.get('shop:tess')?.pos?.clone?.() || G.world.anchor('safehouse').pos) || Object.keys(G.interact.target || {}).join(); out.target = G.interact.target?.id; T.adv(0.3); out.ui = G.ui?.current; out.modeShop = G.state.mode;
    return out;
  });
  t('mission complete: 400 credits and a medkit paid', r.complete?.id === 'm1' && r.complete.first && r.credits >= r.c0 + 400 && r.med === r.m0 + 1 && r.flag === 'done', r);
  if (r.m2 === 'available') t('Mission 2 is unlocked and offered in free roam', r.unlocked.includes('m2') && r.active === null && /Signal Lost/.test(r.text || ''), r);
  else t('Mission 2 is not ready: the player is told so', r.told, r);
  console.log(`   free roam: ${at([r.text, r.markers])}; shop: ${at([r.shop, r.target, r.ui, r.modeShop])}`);
  await shot('07-tess');

  const s = await ev(() => ({ ...window.__S.stats, clock: +window.__ZH.time.now.toFixed(0), log: window.__S.log.slice(-60) }));
  console.log(`\n   ${s.shots} shots, ${s.hits} hits, ${s.destroyed} machines offline, ${s.solved} LINK answers, ${s.medkits} medkits used, ${s.downs} unscripted downs, damage taken ${Math.round(s.dmg)}`);
  console.log(`   game time ${s.clock} s, wall time ${Math.round((Date.now() - started) / 1000)} s`);
  if (args.log) console.log(s.log.join('\n'));
  t('console is clean', b.errors.length === 0, b.errors.slice(0, 6));
  await b.close();
  process.exit(t.summary() ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
