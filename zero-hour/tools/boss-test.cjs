#!/usr/bin/env node
// WARDEN PRIME, end to end: the real game in headless Chromium, real input, time moved by G.advance().
//   node tools/boss-test.cjs [--diff standard] [--shots /tmp/dir]
// Checks the interface of docs/LEVELS.md, every attack against a player who stands in it, walks out of it and stands
// behind cover, a whole fight, the restart at a stage, and the ending.
const { start, checker } = require('./boss-lib.cjs');
const args = {}; for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
(async () => {
  const t = checker(), L = await start(`&diff=${args.diff || 'standard'}`), ev = (fn, a) => L.page.evaluate(fn, a);
  try {
    t.section('interface');
    let r = await ev(() => { const G = window.__ZH, b = G.boss.active; return { spawn: typeof G.boss.spawn, name: b?.name, hp: b?.hp, max: b?.maxHp, stage: b?.stage, y: b?.pos.y }; });
    t('G.boss.spawn exists and the arena helper used it', r.spawn === 'function' && r.name === 'WARDEN PRIME', r);
    t('active publishes hp, maxHp and stage', r.hp > 0 && r.hp === r.max && r.stage === 1, r);
    r = await ev(() => { const G = window.__ZH; G.boss.active.remove(); const gone = G.boss.active === null, left = G.scene.children.filter((c) => /robot:warden|boss-markers|boss-pylons/.test(c.name)).length; window.__BOSS.spawn(); window.__BOSS.spawn(); return { gone, left, count: G.scene.children.filter((c) => /robot:warden/.test(c.name)).length }; });
    t('remove() clears the world and active becomes null', r.gone && r.left === 0, r); t('spawn() twice leaves one machine', r.count === 1, r);

    t.section('attacks');
    for (const [stage, kind, dist] of [[1, 'volley', 9], [1, 'lob', 9], [3, 'stomp', 4], [2, 'sectors', 9], [3, 'sweep', 8]]) {
      r = await ev(([s, k, d]) => ({ still: window.__BOT.trial(s, k, { dist: d }), walk: window.__BOT.trial(s, k, { dist: d, move: true }) }), [stage, kind, dist]);
      t(`${kind}: hurts someone standing in it`, r.still.taken > 5, r); t(`${kind}: misses someone who walks out of it`, r.walk.taken === 0, r); t(`${kind}: at least a second of warning`, r.still.windup >= 1, r);
    }
    r = await ev(() => { const out = []; for (let i = 0; i < 8; i++) { const k = window.__BOT.trial(3, 'sweep', { dist: 5 + (i % 4) * 2, move: true, seed: 11 + i * 97 }); out.push(k.taken); } return out; });
    t('sweep: eight in a row can be walked out of, from any distance', r.every((v) => v === 0), r);
    for (const [stage, kind] of [[1, 'volley'], [3, 'sweep']]) {
      r = await ev(async ([s, k]) => {
        const G = window.__ZH, T = await import('three'), setup = () => { const p = G.player.pos; G.physics.addDynamicBox('boss-test-cover', new T.Box3(new T.Vector3(p.x - 1.6, 0, p.z - 1.8), new T.Vector3(p.x + 1.6, 2.6, p.z - 1.3)), { surface: 'concrete' }); };
        const res = window.__BOT.trial(s, k, { dist: 9, setup }); G.physics.removeDynamic('boss-test-cover'); return res;
      }, [stage, kind]);
      t(`${kind}: cover stops it`, r.taken === 0, r);
    }

    t.section('when it holds fire');
    r = await ev(() => { const G = window.__ZH, b = window.__BOSS.spawn({ stage: 1, intro: false }); let n = 0; const off = G.bus.on('boss:attack', () => n++); G.advance(4); G.setMode('cutscene'); n = 0; G.advance(8); const cine = n, busy = b.attacks.busy; G.setMode('play'); G.advance(8); off(); return { cine, busy, after: n }; });
    t('no attack in a cutscene, attacks again afterwards', r.cine === 0 && !r.busy && r.after > 0, r);
    r = await ev(() => { const G = window.__ZH, b = G.boss.last, x = b.hp; const e = b.machine.damage(500, { weapon: 'sidearm' }); return { e, same: b.hp === x, target: G.enemies.shieldedTarget()?.id }; });
    t('encrypted plates block shots', r.e.dealt === 0 && r.e.shielded && r.same, r);

    t.section('player down, restart at a stage');
    r = await ev(() => { const G = window.__ZH, b = window.__BOSS.spawn({ stage: 2 }); G.advance(5); const at = b.hp / b.maxHp, live = b.pylons.live; b.pylons.list[0].machine.damage(1, { weapon: 'nova' }); G.player.invulnerable = false; G.player.damage(9999, { kind: 'energy' }); let n = 0; const off = G.bus.on('boss:attack', () => n++); G.advance(1.5); const down = !G.player.alive, quiet = n === 0; G.advance(4); off();
      const c = G.boss.last; return { at, live, down, quiet, alive: G.player.alive, same: c === b, stage: c.stage, hp: c.hp / c.maxHp, pylons: c.pylons.live, log: window.__BOSS.log.slice() }; });
    t('spawn({ stage: 2 }) starts at stage 2 with three live pylons', Math.abs(r.at - 0.7) < 0.01 && r.live === 3, r);
    t('it holds fire while the player is down', r.down && r.quiet, r); t('the stage starts over after the respawn', r.alive && r.stage === 2 && Math.abs(r.hp - 0.7) < 0.01 && r.pylons === 3, r);
    r = await ev(() => { const b = window.__ZH.boss.last; b.restart(2); window.__ZH.advance(0.1); return [b.stage, +(b.hp / b.maxHp).toFixed(2), b.pylons.live]; }); t.eq('restart(2) works on request', r, [2, 0.7, 3]);

    t.section('stage 2 rules');
    r = await ev(() => { const G = window.__ZH, b = G.boss.last; G.advance(3); const py = b.pylons.list; const plain = py[0].machine.damage(200, { weapon: 'carbine' }), hp = b.hp; b.machine.damage(200, {}); const held = b.hp === hp, wrist = b.shielded; for (const p of py) p.machine.damage(1, { weapon: 'nova' }); G.advance(0.2); const open = b.machine.damage(100, { crit: true }); return { plain: plain.dealt, held, wrist, live: b.pylons.live, open: open.dealt }; });
    t('a normal shot does not trip a pylon and the field protects it', r.plain === 0 && r.held && !r.wrist, r); t('three trips drop the field', r.live === 0 && r.open > 0, r);

    t.section('a whole fight with real aiming, the LINK and overcharge');
    r = await ev(() => { const G = window.__ZH, V = G.camera.position.constructor; G.player.health = 100; G.player.shield = 100; G.charge.spend(G.charge.cores); G.weapons.give('carbine'); G.weapons.addAmmo('carbine', 300); G.player.teleport(new V(0, 0, -13), 0); window.__T.events.length = 0; window.__T.record(['boss:stage', 'boss:defeated', 'boss:coupler', 'boss:pylon']);
      window.__BOSS.spawn({ stage: 1 }); const seen = { bar: false, enc: false, pairs: 0 }; const spy = G.hud.boss, set = spy.set, show = spy.show; spy.show = function (o) { seen.bar = o.name; return show.call(this, o); }; spy.set = function (v, o) { if (o?.shielded) seen.enc = true; return set.call(this, v, o); };
      const s = window.__BOT.fight({ react: 0.5, aim: 0.03, think: 1.2, dodge: 0.8, until: () => { seen.pairs = Math.max(seen.pairs, G.enemies.alive('boss.adds')); return false; } }); spy.set = set; spy.show = show; G.advance(1); const b = G.boss.last;
      return { s, seen, log: window.__BOSS.log.slice(), stages: window.__T.events.filter((e) => e[0] === 'boss:stage').map((e) => e[1].stage), couplers: window.__T.count('boss:coupler'), trips: window.__T.count('boss:pylon', (e) => e.state === 'tripped'), defeated: window.__T.count('boss:defeated'), active: G.boss.active, adds: G.enemies.alive(), kneel: b.body.is.kneel, power: b.body.power, there: b.root.visible && !!b.root.parent, head: b.body.eye.matrixWorld.elements[13] - b.pos.y, musicBar: document.querySelector('.zh-hud-boss')?.classList.contains('on') }; });
    console.log('       ', JSON.stringify(r.s));
    // going down starts the same stage over and announces it again: exactly one repeat per time down, never a step back
    const once = (l) => l.filter((v, i) => v !== l[i - 1]);
    t.eq('stages in order', once(r.stages), [1, 2, 3]); t.eq('callbacks in order', once(r.log), ['stage1', 'stage2', 'stage3', 'defeated']);
    t('one restart per time down, none otherwise', r.stages.length - 3 === r.s.downs && r.log.length - 4 === r.s.downs, { stages: r.stages, downs: r.s.downs });
    t('three couplers broken, at least three pylons tripped', r.couplers === 3 && r.trips >= 3, r); t('the HUD bar showed its name and the encrypted state', r.seen.bar === 'WARDEN PRIME' && r.seen.enc, r.seen);
    t('never more than two helpers at once', r.seen.pairs <= 2, r.seen); t('boss:defeated once, active is null', r.defeated === 1 && r.active === null, r);
    t('it kneels, dark and in one piece', r.kneel === 1 && r.power === 0 && r.there && r.head < 2.6, r); t('no ordinary machines left, bar hidden', r.adds === 0 && !r.musicBar, r);
    if (args.shots) await L.shot(`${args.shots}/test-ending.png`);
    r = await ev(() => { window.__BOSS.spawn(); window.__ZH.advance(1); return window.__ZH.boss.active?.stage; }); t('it can be spawned again after the ending', r === 1, r);
  } catch (e) { t('script ran to the end', false, e.message); }
  t('no console errors', L.errors.length === 0, L.errors.slice(0, 6));
  await L.close(); process.exit(t.summary() ? 1 : 0);
})();
