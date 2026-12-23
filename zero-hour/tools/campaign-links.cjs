#!/usr/bin/env node
// The joins between the missions, in one session on the full district. Each mission has its own playthrough
// (tools/*-play.cjs); this checks what lies between them: the reward, the next mission offered with a marker, a route
// the player can walk from where one mission ends to where the next begins, the start on arrival, and the ending.
//   node tools/campaign-links.cjs [--from 1] [--to 5] [--sectors a,b,c] [--shots <dir>]
// Missions are jumped to their last step (that applies every earlier step's flags) and then completed. The walks are
// real: virtual input through the navigation mesh, fighting whatever patrols are in the way.
const { launch, checker } = require('./campaign-lib.cjs');
const bot = require('./comms-bot.cjs');
const args = {}; { const a = process.argv.slice(2); for (let i = 0; i < a.length; i += 2) args[a[i].replace(/^--/, '')] = a[i + 1]; }
const FROM = +args.from || 1, TO = +args.to || 5;

(async () => {
  const t = checker(), b = await launch({ width: 960, height: 540 });
  const ev = (fn, arg) => b.page.evaluate(fn, arg);
  const shot = async (n) => { if (args.shots) await b.shot(`${args.shots}/${n}.png`); };
  await b.open(`dev=1&vlock=1&q=low&puzzledev=1&mission=m${FROM}${args.sectors ? '&sectors=' + args.sectors : ''}`);
  await ev(bot); await ev((n) => window.__T.record(n), ['mission:complete', 'mission:unlocked', 'mission:start', 'player:down']);
  await ev(() => {                                                 // finish a mission from its last step
    const G = window.__ZH, T = window.__T;
    window.__finish = (id) => {
      const def = G.missions.def(id), last = def.steps[def.steps.length - 1].id, o = { last, credits: G.economy.credits };
      if (G.missions.active?.id !== id) return { error: 'not active', active: G.missions.active?.id || null };
      if (G.missions.active.stepId !== last) { G.missions.abort({ silent: true }); G.missions.start(id, last); }   // the dev jump also moves the player there
      T.adv(1.5); window.__W.watch(30);
      o.reached = G.missions.active?.stepId || null;
      if (G.missions.active?.id === id) G.missions.complete();
      T.adv(2.5); window.__W.watch(60);
      o.done = G.missions.state(id); o.paid = G.economy.credits - o.credits; o.mode = G.state.mode; o.pos = window.__W.at();
      return o;
    };
  });

  for (let n = FROM; n <= TO; n++) {
    const id = 'm' + n, next = 'm' + (n + 1);
    t.section(`Mission ${n}${n < 5 ? ` to Mission ${n + 1}` : ' and the ending'}`);
    let r = await ev((i) => window.__finish(i), id);
    t(`Mission ${n} completes and pays`, r.done === 'done' && r.paid > 0, r);
    console.log(`     ended at ${r.pos}, paid ${r.paid}`);
    if (n === 5) { await shot('ending'); t('the ending leaves a working game', ['play', 'menu', 'cutscene'].includes(r.mode), r); break; }
    r = await ev((i) => {
      const G = window.__ZH, m = G.missions.markers.find((x) => x.kind === 'mission' && x.visible), o = G.missions.objective;
      return { state: G.missions.state(i), title: G.missions.def(i)?.title, text: o?.text || null, marker: m ? [m.pos.x, m.pos.y, m.pos.z].map((v) => +v.toFixed(1)) : null };
    }, next);
    t(`Mission ${n + 1} is offered with a marker`, r.state === 'available' && !!r.marker && (r.text || '').includes(r.title), r);
    if (r.state !== 'available') break;
    r = await ev(([i, pos]) => {
      const G = window.__ZH, W = window.__W, t0 = G.time.now, d0 = window.__T.count('player:down'); W.log.length = 0; let ok = false;
      for (let k = 0; k < 4 && !ok; k++) {                          // going down on the way is allowed: walk on from the safe point
        W.go([pos[0], pos[1], pos[2]], { radius: 1.2, timeout: 240, fight: true, sprint: true, until: () => G.missions.active?.id === i });
        for (let s = 0; s < 60 && (G.checkpoints.rebooting || G.player.alive === false); s++) G.advance(0.25);
        ok = G.missions.active?.id === i;
      }
      return { ok, at: W.at(), seconds: Math.round(G.time.now - t0), downs: window.__T.count('player:down') - d0, log: W.log.slice(-12) };
    }, [next, r.marker || [0, 0, 0]]);
    console.log(`     walked ${r.seconds} s, ${r.downs} down`); for (const l of r.log) console.log('     . ' + l);
    t(`walking to the marker starts Mission ${n + 1}`, r.ok, r);
    await shot(`start-m${n + 1}`);
    if (!r.ok) break;
  }
  t('console is clean', b.errors.length === 0, b.errors.slice(0, 6));
  if (b.peer.length) console.log('     missing files: ' + [...new Set(b.peer)].join(', '));
  const bad = t.summary(); await b.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
