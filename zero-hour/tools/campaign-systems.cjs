#!/usr/bin/env node
// Campaign stream: checks for the parts of the framework the drill mission does not use. Test missions are
// registered at runtime in the arena. Covers: any-order tasks, time limits and failure, mid-step checkpoints,
// vars, goto, radio-only steps, requires / unlocks, a walk-in briefing trigger, mission abort, validation,
// the interact system (targeting, line of sight, locked, hold modes), radio priorities, economy, inventory,
// medkits, upgrades, pickups, enemy drops, the journal, achievements and prefs.
//   node tools/campaign-systems.cjs
const { launch, checker } = require('./campaign-lib.cjs');
const URL = 'dev=1&arena=1&vlock=1&standins=1&no=enemies';

(async () => {
  const t = checker();
  const b = await launch();
  const ev = (fn, arg) => b.page.evaluate(fn, arg);
  await b.open(URL);

  t.section('1. validation catches mistakes before a mission can run');
  let s = await ev(() => {
    const G = window.__ZH, M = G.missions, out = {};
    const quiet = (fn) => { const e = console.error, w = console.warn; console.error = console.warn = () => {}; try { return fn(); } finally { console.error = e; console.warn = w; } };
    out.badCond = quiet(() => M.register({ id: 'bad1', dev: true, steps: [{ text: 'x', done: { nearby: 'arena.east' } }] }));
    out.badWord = quiet(() => M.register({ id: 'bad2', dev: true, steps: [{ text: 'Kill the drones', done: true }] }));
    out.badOpt = quiet(() => M.register({ id: 'bad3', dev: true, optional: [{ id: 'o', text: 'x', done: true, from: 'nope' }], steps: [{ text: 'x', done: true }] }));
    out.warn = quiet(() => M.register({ id: 'warn1', dev: true, trigger: false, steps: [{ text: 'Go', done: true, colour: 'red' }, { text: 'Fight', spawn: 'g' }, { done: 'manual' }] }));
    out.places = quiet(() => M.register({ id: 'place1', dev: true, trigger: false, start: 'arena.spawn', steps: [{ text: 'Go', done: { near: 'arena.nowhere' }, spawn: 'arena.nobody', checkpoint: true }] }));
    const v = M.validate(); out.missing = v.place1.missing; out.m0missing = v.m0.missing;
    out.errors = { bad1: v.bad1.errors.length, bad2: v.bad2.errors.length, bad3: v.bad3.errors.length };
    out.warnings = v.warn1.warnings;
    out.listed = M.list().map((m) => m.id);
    return out;
  });
  t('an unknown condition key is an error and the mission is not registered', s.badCond === false && s.errors.bad1 === 1 && !s.listed.includes('bad1'), s);
  t('a banned word in player-facing text is an error', s.badWord === false && s.errors.bad2 === 1, s.errors);
  t('an optional objective that points at a missing step is an error', s.badOpt === false && s.errors.bad3 === 1, s.errors);
  t('warnings: unknown key, fight without a checkpoint, step with no text', s.warn === true && s.warnings.some((w) => /unknown key "colour"/.test(w)) && s.warnings.some((w) => /without "checkpoint: true"/.test(w)) && s.warnings.some((w) => /no objective text/.test(w)), s.warnings);

  t.eq('validate() lists anchors and spawn groups the level does not have', [s.places, s.missing, s.m0missing], [true, ['arena.nowhere', 'spawn group arena.nobody'], []]);

  t.section('2. a mission with tasks, a time limit, failure, a mid-step checkpoint, vars and goto');
  s = await ev(() => {
    const G = window.__ZH, M = G.missions, T = window.__T, out = {};
    T.record(['mission:start', 'mission:step', 'mission:complete', 'mission:unlocked', 'mission:abort', 'objective', 'checkpoint', 'checkpoint:reboot', 'player:respawn', 'radio', 'radio:end', 'ui:toast', 'interact:used', 'interact:denied', 'interact:target', 'pickup', 'achievement', 'journal:log', 'credits:changed', 'inventory:used', 'autosave']);
    window.__enters = 0;
    out.reg = M.register({
      id: 't1', dev: true, title: 'Test One', trigger: false, start: 'arena.spawn', time: 'night', clock: '21:00',
      ensure: { weapons: ['sidearm'] },
      reward: { credits: 50, items: { badge: { count: 1, def: { name: 'Test badge', kind: 'quest' } } } },
      steps: [
        { id: 'tasks', text: 'Do both jobs', tasks: [{ id: 'east', text: 'Visit the east side', done: { near: 'arena.east', radius: 3 } }, { id: 'flag', text: 'Flip the switch', done: { flag: 't.w', is: true } }] },
        { id: 'timed', text: 'Beat the clock', checkpoint: true, timeLimit: { seconds: 5, text: 'Restart in' }, failText: 'Too slow', done: { flag: 't.go' } },
        { id: 'lever', text: 'Pull the lever and find two gears', checkpoint: true,
          enter(ctx) { window.__enters++; ctx.vars.visits = (ctx.vars.visits || 0) + 1;
            if (!ctx.flag('t.lever')) ctx.interact({ id: 't.lever', at: [0, 1.2, 25], prompt: 'Pull lever', onUse: (c) => { c.flag('t.lever', true); c.vars.pulled = true; c.spawn('t.mid', [{ type: 'drone', at: [8, 2, 22] }]); c.checkpoint('lever'); } }); },
          done: { all: [{ flag: 't.lever' }, { item: 'gear', count: 2 }] } },
        { id: 'fight', text: 'Clear the yard', checkpoint: true, spawn: [{ group: 't.g', list: [{ type: 'drone', at: [0, 2, 10] }, { type: 'trooper', at: [3, 0, 10] }] }], fail: { flag: 't.fail' }, failText: 'The relay was lost' },
        { id: 'jump', text: 'Wait for it', done: 'manual', enter(ctx) { ctx.after(1, (c) => c.goto('talk')); } },
        { id: 'skipped', text: 'Never shown', done: true, sets: { 't.skipped': true } },
        { id: 'talk', text: 'Listen', radio: [['VENN', 'That is all of it.'], ['TESS', 'Told you it would work.']] },
      ],
    });
    out.reg2 = M.register({ id: 't2', dev: false, side: true, title: 'Test Two', requires: ['t1'], start: [10, 0, 30], trigger: { at: [10, 0, 30], radius: 3 }, time: 'dusk',
      steps: [{ id: 'a', text: 'Stand here', done: { timer: 2 } }, { id: 'b', text: 'Then go west', done: { near: [-20, 0, 30], radius: 2 } }] });
    out.t2before = M.state('t2');
    out.start = M.start('t1'); T.adv(0.3);
    const o = G.missions.objective;
    out.tasks0 = o.tasks.map((x) => `${x.id}:${x.done}`); out.markers0 = T.state().markers;
    G.flags.set('t.w', true); T.adv(0.2);
    out.tasks1 = G.missions.objective.tasks.map((x) => `${x.id}:${x.done}`); out.step1 = T.state().step;
    G.player.teleport(G.world.anchor('arena.east').pos, 0); T.adv(1.2);
    out.step2 = T.state().step; out.timer0 = G.missions.objective.timer && { ...G.missions.objective.timer };
    T.adv(2); out.timer2 = G.missions.objective.timer && Math.round(G.missions.objective.timer.remaining);
    T.adv(3.2); out.afterLimit = { rebooting: G.checkpoints.rebooting, reboot: T.last('checkpoint:reboot') };
    T.adv(3); out.afterFail = { step: T.state().step, timer: G.missions.objective.timer && Math.round(G.missions.objective.timer.remaining), pos: T.state().pos, respawn: T.last('player:respawn') };
    G.flags.set('t.go', true); T.adv(1.2);
    out.step3 = T.state().step; out.visits0 = G.missions._run().vars.visits;
    return out;
  });
  t('test missions registered; t2 is locked behind t1', s.reg && s.reg2 && s.t2before === 'locked' && s.start, s);
  t.eq('tasks are listed for the HUD', s.tasks0, ['east:false', 'flag:false']);
  t('task markers are shown', s.markers0.some((m) => m.startsWith('objective@34.0')), s.markers0);
  t.eq('tasks complete in any order', [s.tasks1, s.step1], [['east:false', 'flag:true'], 'tasks']);
  t.eq('the step completes when every task is done', s.step2, 'timed');
  t('a time limit shows a countdown', s.timer0 && s.timer0.total === 5 && s.timer0.label === 'Restart in' && s.timer2 === 3, [s.timer0, s.timer2]);
  t('running out of time fails the step with a reboot', s.afterLimit.rebooting && s.afterLimit.reboot && s.afterLimit.reboot.kind === 'fail' && s.afterLimit.reboot.text === 'Too slow', s.afterLimit);
  t('failure returns to the checkpoint with a fresh timer', s.afterFail.step === 'timed' && s.afterFail.timer >= 3 && s.afterFail.respawn && s.afterFail.respawn.kind === 'fail', s.afterFail);
  t.eq('then the step can be completed', [s.step3, s.visits0], ['lever', 1]);

  s = await ev(() => {
    const G = window.__ZH, T = window.__T, out = {};
    G.player.teleport([0, 0, 26.8], 0); T.adv(0.3); T.lookAt(0, 1.2, 25); T.adv(0.1);
    out.target = G.interact.target && G.interact.target.id; out.key = G.interact.target && G.interact.target.key;
    G.input.tap('interact'); T.adv(0.2);
    out.used = T.count('interact:used', (p) => p.id === 't.lever'); out.flag = G.flags.get('t.lever'); out.cp = G.checkpoints.last.id; out.gone = G.interact.get('t.lever') == null;
    G.inventory.add('gear', 1, { name: 'Gear', kind: 'quest' }); T.adv(0.2);
    out.counter = G.missions.objective.counter && { ...G.missions.objective.counter };
    G.player.damage(99999, { kind: 'test' }); T.adv(3.2);
    out.restored = { step: T.state().step, flag: G.flags.get('t.lever'), gears: G.inventory.count('gear'), vars: { ...G.missions._run().vars }, enters: window.__enters, lever: G.interact.get('t.lever') != null, alive: G.player.alive, mid: G.enemies.alive('t.mid') };
    for (const e of Array.from(G.enemies.list)) G.enemies.damage(e, 9999, {});
    G.inventory.add('gear', 2, { name: 'Gear', kind: 'quest' }); T.adv(1.2);
    out.step4 = T.state().step; out.enemies = G.enemies.alive('t.g'); out.fightMarkers = T.state().markers.filter((m) => m.startsWith('enemy@')).length;
    const first = G.enemies.list[0]; G.enemies.damage(first, 9999, {}); T.adv(0.3);
    out.one = G.enemies.alive('t.g'); out.counter2 = G.missions.objective.counter && { ...G.missions.objective.counter };
    G.flags.set('t.fail', true); T.adv(3.5);
    out.failed = { step: T.state().step, enemies: G.enemies.alive('t.g'), flag: G.flags.get('t.fail'), toast: T.events.filter((e) => e[0] === 'checkpoint:reboot').map((e) => e[1].text) };
    for (const e of Array.from(G.enemies.list)) G.enemies.damage(e, 9999, {}); T.adv(1.2);
    out.step5 = T.state().step;
    T.adv(2.2); out.step6 = T.state().step; out.skippedFlag = G.flags.get('t.skipped');
    out.radio0 = G.radio.current && G.radio.current.who;
    for (let i = 0; i < 200 && G.missions.active; i++) T.adv(0.1);
    out.done = { complete: T.last('mission:complete'), state: G.missions.state('t1'), badge: G.inventory.count('badge'), unlocked: T.last('mission:unlocked'), t2: G.missions.state('t2') };
    return out;
  });
  t.eq('the lever is targeted and shows its key', [s.target, s.key], ['t.lever', 'E']);
  t('using it runs onUse once and removes it; ctx.checkpoint saved mid-step', s.used === 1 && s.flag === true && s.gone && s.cp === 't1:lever:lever', s);
  t.eq('an "all" condition reports progress for the HUD counter', s.counter && [s.counter.n, s.counter.total], [1, 2]);
  t('going down returns to the mid-step checkpoint: flag and vars kept, later items lost', s.restored.step === 'lever' && s.restored.flag === true && s.restored.gears === 0 && s.restored.vars.pulled === true && s.restored.alive, s.restored);
  t('the step was re-entered (enter ran again) and did not add the lever twice', s.restored.enters === 2 && s.restored.lever === false, s.restored);
  t.eq('a group spawned from a hook before the checkpoint comes back with it', s.restored.mid, 1);
  t.eq('next step spawns its group and marks the last machines', [s.step4, s.enemies, s.fightMarkers], ['fight', 2, 2]);
  t('"cleared" counts progress', s.one === 1 && s.counter2 && s.counter2.n === 1 && s.counter2.total === 2, s.counter2);
  t('a fail condition rewinds: both machines are back and the flag is unset', s.failed.step === 'fight' && s.failed.enemies === 2 && !s.failed.flag && s.failed.toast.includes('The relay was lost'), s.failed);
  t.eq('clearing the group completes the step', s.step5, 'jump');
  t('ctx.goto skips ahead', s.step6 === 'talk' && !s.skippedFlag, [s.step6, s.skippedFlag]);
  t.eq('a radio-only step speaks (speaker names come from the story bible)', s.radio0, 'DR. VENN');
  t('and completes when the lines are over; reward item paid', s.done.complete && s.done.complete.id === 't1' && s.done.state === 'done' && s.done.badge === 1, s.done);
  t('finishing t1 unlocks t2 (mission:unlocked)', s.done.unlocked && s.done.unlocked.id === 't2' && s.done.t2 === 'available', s.done);

  t.section('3. free roam: walk-in briefing trigger, abort');
  s = await ev(() => {
    const G = window.__ZH, T = window.__T, out = {};
    G.player.teleport([0, 0, 30], 0); T.adv(1.0);
    out.roam = { active: G.missions.active, obj: G.missions.objective && { roam: G.missions.objective.roam, text: G.missions.objective.text }, markers: T.state().markers };
    G.player.teleport([10, 0, 30], 0); T.adv(1.0);
    out.started = T.state().step; out.mission = T.state().mission; out.tod = G.gfx && G.gfx.stats && G.gfx.stats().timeOfDay;
    const credits = G.economy.credits; G.economy.add(500, 'test');
    out.abort = G.missions.abort(); T.adv(0.3);
    out.after = { mission: T.state().mission, credits: G.economy.credits === credits, event: T.count('mission:abort'), state: G.missions.state('t2') };
    T.adv(2.0); out.notRestarted = T.state().mission;                               // still standing in the trigger: it must not fire again
    G.player.teleport([30, 0, 30], 0); T.adv(1.0); G.player.teleport([10, 0, 30], 0); T.adv(1.0);
    out.again = T.state().mission;
    T.adv(2.5); out.b = T.state().step; out.bMarker = T.state().markers;
    G.missions.skip(); T.adv(1.5);
    out.end = { mission: T.state().mission, state: G.missions.state('t2') };
    return out;
  });
  t('free roam shows the next briefing point as a marker', s.roam.active === null && s.roam.markers.some((m) => m.startsWith('mission@10.0')), s.roam);
  t.eq('walking into the briefing point starts the mission in place', [s.mission, s.started], ['t2', 'a']);
  t('abort returns to free roam and rewinds the mission', s.abort && s.after.mission === null && s.after.credits && s.after.event === 1 && s.after.state === 'available', s.after);
  t.eq('the trigger does not fire again until the player has left it', s.notRestarted, null);
  t.eq('leaving and coming back starts it again', s.again, 't2');
  t('a timer condition advances the step', s.b === 'b' && s.bMarker.some((m) => m.startsWith('objective@-20.0')), [s.b, s.bMarker]);
  t('dev skip completes the last step and the mission', s.end.mission === null && s.end.state === 'done', s.end);

  t.section('4. interact: targeting, line of sight, locked, hold');
  s = await ev(() => {
    const G = window.__ZH, T = window.__T, I = G.interact, out = {};
    T.clearEvents();
    let usedA = 0, usedB = 0;
    I.add({ id: 'ia', pos: [-1, 1.2, 25], prompt: 'Thing A', onUse: () => { usedA++; } });
    I.add({ id: 'ib', pos: [1, 1.2, 25], prompt: () => 'Thing B', onUse: () => { usedB++; return false; } });
    G.player.teleport([0, 0, 26.9], 0); T.adv(0.2);
    T.lookAt(-1, 1.2, 25); T.adv(0.1); out.a = I.target && I.target.id;
    T.lookAt(1, 1.2, 25); T.adv(0.1); out.b = I.target && [I.target.id, I.target.prompt];
    G.input.tap('interact'); T.adv(0.1); out.refused = [usedB, T.count('interact:denied', (p) => p.id === 'ib'), T.count('interact:used')];
    T.lookAt(0, 6, 20); T.adv(0.1); out.none = I.target;
    G.player.teleport([0, 0, 40], 0); T.adv(0.1); T.lookAt(-1, 1.2, 25); T.adv(0.1); out.far = I.target;
    I.remove('ia'); I.remove('ib');
    // behind the doorway wall (z = 14): no line of sight
    I.add({ id: 'wall', pos: [2, 1.3, 12.8], prompt: 'Hidden', radius: 3.5 });
    G.player.teleport([2, 0, 15.6], 0); T.adv(0.2); T.lookAt(2, 1.3, 12.8); T.adv(0.1); out.blocked = I.target;
    I.get('wall').los = false; T.adv(0.1); out.noLos = I.target && I.target.id;
    I.remove('wall');
    // locked
    let key = false, opened = 0;
    I.add({ id: 'gate', pos: [0, 1.2, 25], prompt: 'Open gate', locked: () => (key ? '' : 'Needs the yard key'), onUse: () => { opened++; } });
    G.player.teleport([0, 0, 26.9], 0); T.adv(0.2); T.lookAt(0, 1.2, 25); T.adv(0.1);
    out.locked = [I.target.locked, I.target.prompt]; G.input.tap('interact'); T.adv(0.1); out.lockedUse = [opened, T.count('interact:denied', (p) => p.id === 'gate')];
    key = true; T.adv(0.3); out.unlocked = [I.target.locked, I.target.prompt]; G.input.tap('interact'); T.adv(0.1); out.opened = opened;
    I.get('gate').enabled = false; T.adv(0.3); out.disabled = I.target; I.remove('gate');
    // hold, press-once mode (the default): one press fills the bar; a second press cancels
    let held = 0;
    I.add({ id: 'valve', pos: [0, 1.2, 25], prompt: 'Turn valve', hold: 1.2, onUse: () => { held++; } });
    T.adv(0.1); G.input.tap('interact'); T.adv(0.6); out.auto1 = [+I.target.progress.toFixed(2), held];
    G.input.tap('interact'); T.adv(0.2); out.cancel = [+I.target.progress.toFixed(2), held];
    G.input.tap('interact'); T.adv(1.4); out.auto2 = held;
    // hold-to-interact setting: the key must stay down
    G.settings.set('holdToInteract', true);
    G.input.setVirtual('interact', true); T.adv(0.6); out.hold1 = [+I.target.progress.toFixed(2), held];
    G.input.setVirtual('interact', false); T.adv(0.2); out.released = +I.target.progress.toFixed(2);
    G.input.setVirtual('interact', true); T.adv(1.4); G.input.setVirtual('interact', false); out.hold2 = held;
    G.settings.set('holdToInteract', false);
    // suspend (menus, cutscenes)
    I.suspend(true); T.adv(0.1); out.suspended = I.target; I.suspend(false); T.adv(0.1); out.resumed = I.target && I.target.id;
    I.remove('valve'); T.adv(0.1); out.cleared = I.target; out.targetEvents = T.count('interact:target') > 4;
    return out;
  });
  t.eq('the interactable under the crosshair wins', [s.a, s.b], ['ia', ['ib', 'Thing B']]);
  t.eq('onUse returning false refuses: interact:denied, no interact:used', s.refused, [1, 1, 0]);
  t('nothing targeted when looking away or out of reach', s.none === null && s.far === null, [s.none, s.far]);
  t('a wall blocks the prompt; los: false ignores it', s.blocked === null && s.noLos === 'wall', [s.blocked, s.noLos]);
  t.eq('locked shows its reason and refuses', [s.locked, s.lockedUse], [[true, 'Needs the yard key'], [0, 1]]);
  t.eq('unlocked works', [s.unlocked, s.opened], [[false, 'Open gate'], 1]);
  t('disabled interactables are not offered', s.disabled === null);
  t('hold (default mode): one press fills the bar, a second press cancels', s.auto1[0] > 0.4 && s.auto1[0] < 0.6 && s.auto1[1] === 0 && s.cancel[0] === 0 && s.auto2 === 1, [s.auto1, s.cancel, s.auto2]);
  t('hold (holdToInteract setting): the key must stay down', s.hold1[0] > 0.4 && s.hold1[1] === 1 && s.released === 0 && s.hold2 === 2, [s.hold1, s.released, s.hold2]);
  t('suspend hides the target; interact:target events fire on change', s.suspended === null && s.resumed === 'valve' && s.cleared === null && s.targetEvents, s);

  t.section('5. radio');
  s = await ev(() => {
    const G = window.__ZH, T = window.__T, R = G.radio, out = {};
    R.clear(); T.adv(0.8); T.clearEvents();
    const order = [];
    const a = R.say('JUNO', 'One two three four five six seven eight nine ten.', { onEnd: () => order.push('a') }); T.adv(0.1);
    const b2 = R.say('VENN', 'Second line.', { onEnd: () => order.push('b') });
    const c = R.say('TESS', 'Background chatter.', { priority: 0 });
    out.first = [R.current.who, R.current.text.length > 0, R.busy, R.queue.length, c.state];
    out.event = T.last('radio'); out.duration = R.duration('One two three four five six seven eight nine ten.');
    const u = R.say('WARDEN', 'Critical line.', { priority: 3 }); T.adv(0.3);
    out.interrupt = [R.current.who, a.state];
    T.adv(0.1); R.skip(); T.adv(0.8); out.afterSkip = R.current && R.current.who;
    for (let i = 0; i < 100 && R.busy; i++) T.adv(0.1);
    out.order = order; out.ends = T.count('radio:end'); out.said = T.events.filter((e) => e[0] === 'radio').map((e) => e[1].who);
    out.unknown = R.say('MR. ABARA', 'Thank you.').who; T.adv(0.8); R.clear();
    out.log = G.journal.radioLog().slice(-1)[0];
    return out;
  });
  t('lines queue; chatter is dropped while the channel is busy', s.first[0] === 'JUNO' && s.first[2] === true && s.first[3] === 1 && s.first[4] === 'dropped', s.first);
  t('the radio event carries who, text, duration, color', s.event && s.event.who === 'JUNO' && s.event.duration === s.duration && /^#/.test(s.event.color), s.event);
  t('a critical line interrupts', s.interrupt[0] === 'WARDEN' && s.interrupt[1] === 'cut', s.interrupt);
  t('skip moves to the next line; radio:end fires once when the channel clears', s.afterSkip === 'DR. VENN' && s.ends === 1 && s.said.join() === 'JUNO,WARDEN,DR. VENN', [s.afterSkip, s.ends, s.said]);
  t('unknown speakers are allowed (bystanders); lines are logged in the journal', s.unknown === 'MR. ABARA' && s.log && s.log.who === 'MR. ABARA', [s.unknown, s.log]);

  t.section('6. economy, inventory, medkits, upgrades');
  s = await ev(() => {
    const G = window.__ZH, T = window.__T, E = G.economy, I = G.inventory, out = {};
    T.clearEvents();
    const c0 = E.credits; E.add(120, 'test');
    out.add = [E.credits - c0, T.last('credits:changed')];
    out.afford = [E.canAfford(E.credits), E.canAfford(E.credits + 1), E.spend(E.credits + 1, 'purchase'), E.spend(20, 'purchase'), E.credits - c0];
    I.remove('medkit', I.count('medkit'));
    out.medMax = [I.add('medkit', 5), I.count('medkit'), I.max('medkit'), I.space('medkit')];
    G.player.health = 30; const before = I.count('medkit');
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyH', key: 'h', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyH', key: 'h', bubbles: true }));
    T.adv(0.1);
    out.heal = [Math.round(G.player.health), before - I.count('medkit'), T.count('inventory:used')];
    G.player.health = G.player.maxHealth; out.full = [I.use('medkit'), I.count('medkit')];
    out.list = I.list().find((x) => x.id === 'medkit');
    const max0 = G.charge.max; out.upgrade = [I.addUpgrade('core_rack'), G.charge.max - max0, I.upgradeLevel('core_rack')];
    out.medPouch = [I.addUpgrade('medkit_pouch'), I.max('medkit')];
    const snap = I.snapshot(); I.reset(); out.reset = [I.count('medkit'), E.credits, G.charge.max === max0]; I.restore(snap); out.restoredInv = [I.count('medkit'), I.upgradeLevel('core_rack'), G.charge.max - max0];
    out.defs = Object.keys(I.upgradeDefs).length;
    return out;
  });
  t('credits: add emits credits:changed with the delta and reason', s.add[0] === 120 && s.add[1].delta === 120 && s.add[1].reason === 'test', s.add);
  t.eq('credits: canAfford and spend refuse what the player cannot pay', s.afford, [true, false, false, true, 100]);
  t.eq('medkits are capped at three', s.medMax, [3, 3, 3, 0]);
  t('the heal key (H) uses a medkit: +60 health, inventory:used', s.heal[0] === 90 && s.heal[1] === 1 && s.heal[2] === 1, s.heal);
  t.eq('a medkit is not wasted at full health', s.full, [false, 2]);
  t('inventory.list() feeds the inventory screen', s.list && s.list.name === 'Medkit' && s.list.count === 2 && s.list.kind === 'consumable', s.list);
  t('upgrades apply at once (core rack: +1 charge core) and survive snapshot / restore', s.upgrade[0] && s.upgrade[1] === 1 && s.restoredInv[1] === 1 && s.restoredInv[2] === 1 && s.reset[0] === 0 && s.reset[2], s);
  t('medkit pouch raises the carry limit', s.medPouch[0] && s.medPouch[1] === 4, s.medPouch);

  t.section('7. pickups and enemy drops');
  s = await ev(() => {
    const G = window.__ZH, T = window.__T, P = G.pickups, out = {};
    T.clearEvents(); P.clear();
    G.player.teleport([0, 0, 30], 0); T.adv(0.2);
    const c0 = G.economy.credits, cores0 = G.charge.cores;
    P.spawn({ kind: 'credits', pos: [0, 0, 30], amount: 15, tag: 'drop' });
    P.spawn({ kind: 'core', pos: [0.3, 0, 30], tag: 'drop' });
    P.spawn({ kind: 'item', pos: [-0.3, 0, 30], item: 'yard_key', def: { name: 'Yard key', kind: 'key' }, label: 'Yard key', tag: 'drop' });
    P.spawn({ kind: 'weapon', pos: [0, 0, 30.3], weapon: 'carbine', tag: 'drop' });
    out.count = P.list.length; T.adv(0.7);
    out.got = [G.economy.credits - c0, G.charge.cores - cores0, G.inventory.count('yard_key'), !!G.weapons.has('carbine') && T.count('pickup', (p) => p.weapon === 'carbine') === 1, P.list.length, T.count('pickup')];
    // a full inventory leaves the pickup on the ground
    G.inventory.add('medkit', 9); const full = G.inventory.count('medkit');
    P.spawn({ kind: 'medkit', pos: [0, 0, 30], tag: 'drop' }); T.adv(0.7);
    out.fullStay = [P.list.length, G.inventory.count('medkit') === full];
    G.inventory.remove('medkit', 1); T.adv(0.3); out.fullTaken = P.list.length;
    // magnet: small pickups slide towards the player
    P.spawn({ kind: 'salvage', pos: [2.2, 0, 30], amount: 5, tag: 'drop', pop: false }); T.adv(1.2); out.magnet = P.list.length;
    // persistent world pickup: collected once per save
    P.define({ id: 'test.cache', kind: 'credits', pos: [0, 0, 30], amount: 5 }); P.syncWorld(); T.adv(0.7);
    out.world = [G.flags.get('pickup.test.cache'), P.list.length]; P.syncWorld(); T.adv(0.1); out.worldOnce = P.list.length;
    // drops from destroyed machines
    P.seed(7); let drops = 0;
    for (let i = 0; i < 12; i++) { const e = G.enemies.spawn('trooper', [20, 0, 35], { group: 'x' }); G.enemies.damage(e, 9999, {}); }
    drops = P.list.filter((p) => p.tag === 'drop').length; out.drops = [drops, [...new Set(P.list.map((p) => p.kind))].sort()];
    P.dropsEnabled = false; const e = G.enemies.spawn('trooper', [20, 0, 35], { group: 'x' }); G.enemies.damage(e, 9999, {}); out.noDrops = P.list.length === drops; P.dropsEnabled = true;
    P.clear('drop'); out.cleared = P.list.length;
    return out;
  });
  t.eq('walking over pickups: credits, a core, a key item and a weapon', s.got, [15, 1, 1, true, 0, 4]);
  t('a pickup that does not fit stays on the ground until there is room', s.fullStay[0] === 1 && s.fullStay[1] && s.fullTaken === 0, [s.fullStay, s.fullTaken]);
  t.eq('small pickups are pulled in from a short distance', s.magnet, 0);
  t('a world pickup is collected once (flag pickup.<id>)', s.world[0] === true && s.world[1] === 0 && s.worldOnce === 0, [s.world, s.worldOnce]);
  t('destroyed machines drop salvage and supplies', s.drops[0] >= 6 && s.drops[1].includes('salvage') && s.noDrops && s.cleared === 0, s.drops);

  t.section('8. journal, achievements, prefs, saves');
  s = await ev(() => {
    const G = window.__ZH, T = window.__T, out = {};
    T.clearEvents();
    G.journal.defineLog({ id: 'test1', title: 'Shift notes', text: 'Pump three is leaking again.', sector: 'pier' });
    G.journal.defineLog({ id: 'test2', title: 'Unread', text: '...' });
    G.bus.emit('log:found', { id: 'test1', title: 'Shift notes', text: 'Pump three is leaking again.', first: true });
    G.flags.set('log.test1', true);
    out.logs = G.journal.dataLogs().filter((l) => l.id.startsWith('test')).map((l) => [l.id, l.title, l.found !== false]); out.count = G.journal.logCount(); out.logEvents = T.count('journal:log');
    const A = G.achievements, list = A.list();
    out.ach = { n: list.length, shape: list.every((a) => a.id && a.title && a.desc && typeof a.unlocked === 'boolean'), hidden: list.filter((a) => a.hidden).length };
    const was = A.has('aegis'); out.unlock = [A.unlock('aegis') || was, A.unlock('aegis'), A.has('aegis'), T.count('achievement', (p) => p.id === 'aegis') + (was ? 1 : 0)];
    const p0 = A.progress('scrap_100'); const e = G.enemies.spawn('drone', [20, 2, 35], { group: 'y' }); G.enemies.damage(e, 9999, {}); out.progress = A.progress('scrap_100') - p0; out.goal = A.catalogue.find((a) => a.id === 'scrap_100').goal;
    out.prefs = { ...G.prefs }; G.prefs.combat = 'story'; out.prefSaved = G.save.slice('prefs', {}).combat; G.prefs.combat = 'standard';
    out.save = { has: G.checkpoints.hasSave(), summary: G.checkpoints.summary(), last: G.checkpoints.last && G.checkpoints.last.id };
    out.list = G.missions.list().map((m) => ({ id: m.id, state: m.state, ready: m.ready, title: m.title, clock: m.clock, reward: m.reward && m.reward.credits }));
    out.entries = Object.keys(G.journal.entries());
    return out;
  });
  t('a found data log is listed with its text; the count knows the total', s.logs.length === 1 && s.logs[0][1] === 'Shift notes' && s.count.found >= 1 && s.count.total >= 2 && s.logEvents === 1, [s.logs, s.count, s.logEvents]);
  t('at least 20 achievements with id, title, desc, unlocked', s.ach.n >= 20 && s.ach.shape, s.ach);
  t('unlock is idempotent and emits once', s.unlock[1] === false && s.unlock[2] === true && s.unlock[3] === 1, s.unlock);
  t.eq('counted achievements advance from events', [s.progress, s.goal], [1, 100]);
  t('prefs: defaults and writes go to the profile slice', s.prefs.combat === 'standard' && s.prefs.mathGrade === 5 && s.prefSaved === 'story', s.prefs);
  t('checkpoints.hasSave / summary / last describe the save', s.save.has && s.save.summary && s.save.last === 'roam', s.save);
  const story = s.list.filter((m) => /^m[1-5]$/.test(m.id));
  t('the five story missions are listed in order with titles, clocks and rewards, locked until scripted', story.map((m) => m.id).join() === 'm1,m2,m3,m4,m5' && story.every((m) => m.state === 'locked' && !m.ready && m.title && /^\d\d:\d\d$/.test(m.clock)) && story.map((m) => m.reward).join() === '400,500,600,700,1000', story);

  t.section('documentation');
  t('the example in docs/MISSIONS.md is the shipped drill mission', require('./campaign-docs.cjs').inSync());

  t.section('console');
  t('zero console errors from the campaign stream', b.errors.length === 0, b.errors);
  await b.close();
  process.exit(t.summary() ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
