#!/usr/bin/env node
// Position checks (src/game/pacer.js): one problem on LINK for every so many metres walked. Covers the distance, the
// Mission 1 lesson gate, waiting for a quiet moment, right and wrong answers, putting a check off, the setting, and
// the distance surviving a reload.
//   node tools/pacer-test.cjs [--shots <dir>] [--part a|b]     a: sections 1 to 4, b: 5 and 6 (they can run side by side)
const { launch, checker } = require('./campaign-lib.cjs');
const args = {}; for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const PART = args.part || 'ab';
const URL = 'dev=1&vlock=1&checks=1&sectors=streets&power=all&q=' + (args.shots ? 'medium' : 'low');

(async () => {
  const t = checker(), b = await launch({ width: 1280, height: 720 }), ev = (fn, a) => b.page.evaluate(fn, a);
  b.page.setDefaultTimeout(300000);
  const shot = async (n) => { if (args.shots) await b.shot(`${args.shots}/${n}.png`); };
  const helpers = () => ev(() => {
    const G = window.__ZH, T = window.__T, P = window.__P = { toasts: [] };
    G.bus.on('ui:toast', (e) => P.toasts.push(e.text));
    G.enemies.clear?.(); if (G.ambient) G.ambient.grace(1e6);
    P.home = G.player.pos.clone();
    /** Walk back and forth in the open until `m` metres are covered or `until` holds. Returns the metres walked. */
    P.walk = (m, until) => {
      const d0 = G.player.stats.distance; let leg = 0;
      while (G.player.stats.distance - d0 < m && leg < 400) {
        const yaw = leg % 2 ? Math.PI : 0; G.player.yaw = yaw; G.input.setVirtual('moveF', true);
        for (let i = 0; i < 60 && G.player.stats.distance - d0 < m; i++) { G.advance(1 / 30); if (until?.()) { G.input.setVirtual('moveF', false); return G.player.stats.distance - d0; } }
        leg++;
      }
      G.input.setVirtual('moveF', false); G.advance(0.1); return G.player.stats.distance - d0;
    };
    P.key = (k) => { const code = /\d/.test(k) ? 'Digit' + k : k === 'Enter' ? 'Enter' : k === 'q' ? 'KeyQ' : k === '/' ? 'Slash' : k === '.' ? 'Period' : k === '-' ? 'Minus' : k === ' ' ? 'Space' : k; for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { key: k, code, bubbles: true, cancelable: true })); };
    P.answer = (text) => { for (const ch of String(text)) P.key(ch); P.key('Enter'); };
    P.open = () => G.wrist.isOpen && G.wrist.current.type === 'travel';
    P.settle = () => G.advance(20);            // past the pause after a start or an answer
  });

  await b.open(URL); await helpers();
  let r;
  if (PART.includes('a')) {
  t.section('1. the lesson comes first');
  r = await ev(() => { const P = window.__P, G = window.__ZH; P.settle(); const m = P.walk(360, P.open); return { m, open: P.open(), progress: G.pacer.progress }; });
  t('no check before LINK has been introduced', !r.open && r.progress === null && r.m >= 359, r);

  t.section('2. the first check, 40 m after the lesson');
  r = await ev(() => {
    const P = window.__P, G = window.__ZH;
    G.input.tap('wrist'); G.advance(0.1); P.answer(G.wrist.current.problem.answer); G.advance(1.5); if (G.wrist.isOpen) G.wrist.close(); P.settle();
    const c = G.charge.cores, m1 = P.walk(25, P.open), early = P.open(), prog = G.pacer.progress, m2 = P.walk(200, P.open);
    return { early, prog, total: m1 + m2, open: P.open(), toast: P.toasts.at(-1), prompt: G.wrist.current?.problem.prompt, skill: G.wrist.current?.problem.skill, scale: G.time.scale, ctx: G.input.context, cores: c };
  });
  console.log('   ' + JSON.stringify(r));
  t('nothing at 25 m, and the distance is counted', !r.early && r.prog.every === 200 && Math.abs(r.prog.m - 185) < 4, r.prog);
  t('opens by itself just past 40 m', r.open && r.total >= 39 && r.total < 70, r.total);
  t('it is announced first, and explained the first time', /Positioning went down/.test(r.toast || ''), r.toast);
  t('time slows and keys go to the answer', r.scale <= 0.21 && r.ctx === 'wrist', r);
  await ev(() => __ZH.advance(1)); await shot('check');

  t.section('3. answers');
  r = await ev(() => {
    const P = window.__P, G = window.__ZH, a = String(G.wrist.current.problem.answer), before = { cores: G.charge.cores, credits: G.economy.credits };
    P.answer('98765'); G.advance(0.3); const miss = { open: P.open(), hint: G.wrist.current.hint, cores: G.charge.cores };
    P.answer(a); const right = { phase: G.wrist.current.phase, hint: G.wrist.current.hint }; G.advance(0.4); window.__mid = 1;
    return { before, miss, right, cores: G.charge.cores, credits: G.economy.credits };
  });
  console.log('   ' + JSON.stringify(r)); await shot('right');
  t('a wrong answer costs nothing and gives a hint', r.miss.open && !!r.miss.hint && r.miss.cores === r.before.cores, r.miss);
  t('a right answer pays 20 credits and a core', r.right.phase === 'right' && r.credits - r.before.credits === 20 && r.cores === r.before.cores + 1, r);
  r = await ev(() => { const G = window.__ZH; G.advance(2); const p0 = G.player.pos.clone(); G.input.setVirtual('moveF', true); G.advance(0.5); G.input.setVirtual('moveF', false); return { open: G.wrist.isOpen, ctx: G.input.context, scale: G.time.scale, moved: G.player.pos.distanceTo(p0), m: G.pacer.progress.m }; });
  t('LINK lowers itself, play goes on and the count starts over', !r.open && r.ctx === 'game' && r.scale === 1 && r.moved > 1 && r.m < 10, r);
  await shot('hud');

  t.section('4. every 200 m from then on, and putting one off');
  r = await ev(() => {
    const P = window.__P, G = window.__ZH; P.settle(); const d = P.walk(340, P.open), first = G.wrist.current?.problem.prompt; G.advance(0.2); P.key('q'); G.advance(0.3);
    const shut = !G.wrist.isOpen, back = P.walk(120, P.open); return { d, first, shut, back, again: G.wrist.current?.problem.prompt, toast: P.toasts.at(-1) };
  });
  console.log('   ' + JSON.stringify(r));
  t('the next one comes about 200 m later', r.d > 185 && r.d < 225, r.d);
  t('the LINK key puts it off, and the same problem returns about 60 m on', r.shut && r.first && r.again === r.first && r.back > 55 && r.back < 90, r);
  t('later checks are announced briefly', r.toast === 'LINK needs a position check.', r.toast);
  await ev(() => { const P = window.__P, G = window.__ZH; P.answer(G.wrist.current.problem.answer); G.advance(2.5); P.settle(); });

  }
  if (PART.includes('b')) {
  if (PART === 'b') await ev(() => { const P = window.__P, G = window.__ZH; P.settle(); G.input.tap('wrist'); G.advance(0.1); P.answer(G.wrist.current.problem.answer); G.advance(1.5); if (G.wrist.isOpen) G.wrist.close(); P.settle(); P.walk(160, P.open); P.answer(G.wrist.current.problem.answer); G.advance(2.5); P.settle(); });
  t.section('5. waits for a quiet moment');
  r = await ev(() => {
    const P = window.__P, G = window.__ZH, out = {};
    const tryIt = (name) => { P.walk(8, P.open); out[name] = { open: P.open(), waiting: G.pacer.waiting }; };
    P.walk(190, P.open); out.before = P.open();
    G.bus.emit('combat:state', { state: 'combat', hostiles: 2 }); P.walk(25, P.open); tryIt('fight'); G.bus.emit('combat:state', { state: 'calm', hostiles: 0 });
    G.bus.emit('player:damage', { amount: 1 }); tryIt('hurt');
    G.input.setVirtual('ads', true); G.advance(6); tryIt('aiming'); G.input.setVirtual('ads', false); G.advance(0.4);
    out.due = G.pacer.progress.due; P.walk(40, P.open); out.after = P.open(); return out;
  });
  console.log('   ' + JSON.stringify(r));
  t('not in a fight', !r.before && !r.fight.open && r.fight.waiting === 'fight', r.fight);
  t('not right after being hit', !r.hurt.open && r.hurt.waiting === 'breather', r.hurt);
  t('not while aiming', !r.aiming.open && r.aiming.waiting === 'hands', r.aiming);
  t('then it comes up', r.due && r.after, r);
  await ev(() => { const P = window.__P, G = window.__ZH; P.answer(G.wrist.current.problem.answer); G.advance(2.5); P.settle(); });

  t.section('6. the setting');
  r = await ev(async () => {
    const P = window.__P, G = window.__ZH, { setPrefs } = await import('/src/ui/data.js');
    setPrefs(G, { mathDistance: 0 }); const off = P.walk(400, P.open), offOpen = P.open(), offProg = G.pacer.progress;
    setPrefs(G, { mathDistance: 100 }); G.advance(0.5); const m = P.walk(160, P.open); return { off, offOpen, offProg, m, open: P.open() };
  });
  console.log('   ' + JSON.stringify(r));
  t('Off means none', !r.offOpen && r.offProg === null, r);
  t('100 m asks sooner', r.open && r.m < 135, r);
  r = await ev(() => { const P = window.__P, G = window.__ZH; P.answer(G.wrist.current.problem.answer); G.advance(2.5); P.settle(); P.walk(70, P.open); G.save.commit(); G.save.flush?.(); return G.pacer.progress; });
  await shot('line');
  await b.open(URL + '&continue=1'); await helpers();
  const r2 = await ev(() => window.__ZH.pacer.progress);
  t('the distance survives a reload', r2 && r2.every === 100 && Math.abs(r2.m - r.m) < 3, { before: r, after: r2 });
  }
  t('no console errors', !b.errors.length, b.errors.slice(0, 4));
  await b.close(); process.exit(t.summary() ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
