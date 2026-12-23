#!/usr/bin/env node
// Scripted check of Kessler Parking (src/world/sectors/garage.js) in the real game: the player controller walks from
// the street up every ramp, up the stair tower, up the lookout ladder, opens the caches, reads the logs, and in
// Mission 4 crosses the gantry into the substation yard. Input goes through the virtual input layer only.
//   node tools/garage-test.cjs [--shots <dir>] [--part 1|2]     part 1: free roam, part 2: Mission 4 over the gantry
// Exit code 0 when every check passes and the console is clean.
const { launch, checker } = require('./campaign-lib.cjs');
const bot = require('./substation-bot.cjs');
const argv = process.argv.slice(2), args = {};
for (let i = 0; i < argv.length; i += 2) args[argv[i].replace(/^--/, '')] = argv[i + 1];
const Y = [0.15, 3.3, 6.45, 9.6], LOOKOUT = 12.6;

(async () => {
  const t = checker(), b = await launch({ width: 1280, height: 720 }), started = Date.now();
  b.page.setDefaultTimeout(850000);
  const cdp = await b.context.newCDPSession(b.page); await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  const ev = (fn, arg) => b.page.evaluate(fn, arg);
  const shot = async (name) => { if (args.shots) await b.shot(`${args.shots}/${name}.png`); };
  const high = (name, at, y, tol = 0.12) => t(`${name}: standing at y ${y}`, at && Math.abs(at[1] - y) <= tol, at);
  const walk = (points, o = {}) => ev(({ points, o }) => { const S = window.__S, G = window.__ZH, ok = S.trail(points, { timeout: 14, radius: 0.6, sprint: true, ...o }); return { ok, at: [G.player.pos.x, G.player.pos.y, G.player.pos.z].map((v) => +v.toFixed(2)), log: S.log.slice(-2) }; }, { points, o });
  const boot = async (q) => { await b.open(q); await ev(bot); await ev(() => { const T = window.__T; T.record(['cache:opened', 'log:found', 'pickup', 'mission:step', 'objective', 'zone:enter']); T.adv(0.6); }); };
  const teleport = (x, y, z) => ev(([x, y, z]) => { const G = window.__ZH; G.player.teleport(new (G.player.pos.constructor)(x, y, z)); G.advance(0.5); }, [x, y, z]);

  if (args.part !== '2') {
    t.section('1. free roam: navigation');
    await boot('dev=1&vlock=1&tod=night&sectors=streets,garage');
    const nav = await ev(() => {
      const G = window.__ZH, V = G.player.pos.constructor, f = (a, b, size) => { const p = G.nav.findPath(new V(...a), new V(...b), { size, snap: 1.6 }); if (!p) return null; let L = 0; for (let i = 1; i < p.length; i++) L += p[i].distanceTo(p[i - 1]); const e = p[p.length - 1]; return { len: +L.toFixed(1), end: [e.x, e.y, e.z].map((v) => +v.toFixed(2)), partial: !!p.partial }; };
      const out = { roof: f([5, 0, 1.8], [43, 9.6, 8]), harbor: f([50, 0.15, 33], [46.3, 9.6, 25]), alley: f([54, 0.15, -10], [43, 9.6, 8]), down: f([43, 9.6, 8], [5, 0, 1.8]), ramps: [], wide: [], stairs: [] };
      const Y = [0.15, 3.3, 6.45, 9.6];
      for (let k = 0; k < 3; k++) { out.ramps.push(f([30.5, Y[k], 14], [30.5, Y[k + 1], -14], 1)); out.wide.push(f([30.5, Y[k], 14], [30.5, Y[k + 1], -14], 2)); out.stairs.push(f([46.3, Y[k], 26], [46.3, Y[k + 1], 26], 1)); }
      out.loop = f([30.5, Y[1], -14], [30.5, Y[1], 14], 2); out.entry = f([5, 0, 1.8], [30.5, Y[0], 14], 2);
      out.spawns = Object.fromEntries(['ambient.garage', 'm4.garage.ground', 'm4.garage.level2', 'm4.garage.level3', 'm4.garage.roof', 'm4.garage.sniper'].map((g) => [g, G.world.spawns(g).map((s) => { const n = G.nav.nearest ? f([s.pos.x, s.type === 'drone' ? 9.6 : s.pos.y, s.pos.z], [43, 9.6, 8], 1) : null; return `${s.type}:${n && !n.partial ? 'ok' : 'NO PATH ' + s.pos.toArray()}`; })]));
      return out;
    });
    for (const [k, y] of [['roof', 9.6], ['harbor', 9.6], ['alley', 9.6], ['down', 0]]) t(`nav path ${k}`, nav[k] && !nav[k].partial && Math.abs(nav[k].end[1] - y) < 0.2, nav[k]);
    nav.ramps.forEach((r, i) => t(`ramp ${i + 1} is a straight nav path of about 28 m`, r && !r.partial && r.len < 31, r)); nav.wide.forEach((r, i) => t(`ramp ${i + 1} takes the wide machines`, r && !r.partial && r.len < 33, r));
    nav.stairs.forEach((r, i) => t(`stair flight ${i + 1} is a nav path`, r && !r.partial && r.len < 32, r)); t('wide machines can go round a deck', nav.loop && !nav.loop.partial, nav.loop); t('wide machines can drive in from Kessler', nav.entry && !nav.entry.partial, nav.entry);
    t('every spawn point can reach the roof', !JSON.stringify(nav.spawns).includes('NO'), nav.spawns);

    t.section('2. on foot: street, three ramps, roof');
    await teleport(4.5, 0, 1.8);
    let r = await walk([[9, 0.15, 1.8], [15, 0.15, 1.9], [20.6, 0.15, 5], [20.6, 0.15, 20], [30.5, 0.15, 21], [30.5, 0.15, 13]]); t('walked in past the raised arm', r.ok, r); high('foot of ramp 1', r.at, Y[0]);
    for (let k = 0; k < 3; k++) {
      r = await walk([[30.5, Y[k] + 1.6, 0]]); high(`half way up ramp ${k + 1}`, r.at, (Y[k] + Y[k + 1]) / 2, 0.2);
      r = await walk([[30.5, Y[k + 1], -13.8]]); high(`head of ramp ${k + 1}`, r.at, Y[k + 1]); await shot(`ramp${k + 1}-head`);
      if (k < 2) { r = await walk([[k === 1 ? 35.6 : 33, Y[k + 1], -21.5], [41, Y[k + 1], -21], [41, Y[k + 1], 21], [30.5, Y[k + 1], 20.6], [30.5, Y[k + 1], 13]], { timeout: 24 }); t(`walked round deck ${k + 2} to the next ramp`, r.ok, r); }
    }

    t.section('3. on foot: Harbor Street, the stair tower, every level');
    await teleport(50, 0.15, 34);
    r = await walk([[50, 0.15, 29.9], [50.9, 0.15, 29.3]]); high('tower ground floor', r.at, Y[0]);
    for (let k = 0; k < 3; k++) {
      r = await walk([[50.95, Y[k], 28.9], [50.95, Y[k] + 1.6, 25.5], [49.15, Y[k] + 1.6, 25.4], [49.15, Y[k + 1], 29.2]], { sprint: false }); high(`landing of level ${k + 2}`, r.at, Y[k + 1]);
      r = await walk([[47.4, Y[k + 1], 29.6], [46.3, Y[k + 1], 28.4], [46.3, Y[k + 1], 25.4]], { sprint: false }); t(`out through the lobby of level ${k + 2}`, r.ok, r); high(`deck ${k + 2}`, r.at, Y[k + 1]); await shot(`lobby${k + 2}`);
      if (k < 2) { r = await walk([[46.3, Y[k + 1], 28.4], [47.4, Y[k + 1], 29.6], [49.6, Y[k + 1], 29.62], [50.9, Y[k + 1], 29.3]], { sprint: false }); t(`back into the tower from level ${k + 2}`, r.ok, r); }
    }

    t.section('4. the lookout and the RAIL lance');
    r = await walk([[41.2, Y[3], 25.9], [40.6, Y[3], 29.4], [41.4, Y[3], 29.4]], { sprint: false });
    r = await walk([[43.4, LOOKOUT, 29.4]], { sprint: false, timeout: 14, radius: 0.7 }); high('climbed the ladder to the lookout', r.at, LOOKOUT); await shot('lookout');
    r = await walk([[47.4, LOOKOUT, 28.9], [49.4, LOOKOUT, 27.6], [50.5, LOOKOUT, 28.7]], { sprint: false });
    r = await ev(() => {
      const S = window.__S, T = window.__T, G = window.__ZH, c = G.kit.reg.caches.get('garage.lance'), had = JSON.stringify(G.weapons.owned || G.inventory.weapons || null), used = S.use('cache:garage.lance', c.pos), type = G.wrist.current?.type, prompt = G.wrist.current?.problem?.prompt; let solved = S.answerWrist(); for (let i = 0; i < 6 && G.wrist.isOpen; i++) solved = S.answerWrist() && solved; T.adv(2.5);
      const drop = () => [...G.pickups.list].find((p) => p.kind === 'weapon'); for (let i = 0; i < 4 && drop(); i++) { const p = drop(); S.trail([[p.pos.x, p.pos.y, p.pos.z]], { radius: 0.4, timeout: 4 }); if (drop()) S.use(drop().interact || 'pickup', drop().pos); T.adv(0.5); }
      return { used, type, prompt, solved, open: c.opened, got: T.events.filter((e) => e[0] === 'pickup').map((e) => [e[1].kind, e[1].weapon]), had, now: G.weapons.list ? [...G.weapons.list].map((w) => w.id || w) : Object.keys(G.weapons) };
    });
    t('the long case asks for a LINK problem and opens', r.used && r.solved && r.open, r); t('the RAIL lance is picked up', r.got.some((g) => g[0] === 'weapon' && g[1] === 'lance'), r.got); await shot('lance');

    t.section('5. booth, camp under the ramp, logs');
    const read = (id) => ev((id) => { const G = window.__ZH, S = window.__S, l = G.kit.reg.logs.get(id), u = S.use('log:' + id, l.pos); window.__T.adv(0.3); const f = l.found; for (let i = 0; i < 6 && G.state?.mode !== 'play'; i++) { G.input.tap('pause'); G.advance(0.15); } return { u, f, at: S.at(), mode: G.state?.mode }; }, id);
    await teleport(15.2, 0.15, 7.3);
    r = await ev(() => { const S = window.__S, G = window.__ZH; const d = S.door('garage.booth'); const ok = S.trail([[12.6, 0.15, 7.26], [11.6, 0.15, 6.4]], { timeout: 6 }); return { d, ok, at: S.at(), zone: G.world.zone?.name }; }); t('into the booth', r.d && r.ok, r); await shot('booth');
    r = await read('garage.log.attendant'); t('the attendant\'s log', r.f, r);
    await teleport(30.5, 0.15, -14); r = await walk([[30.5, 0.15, -10], [32.2, 0.15, -6.4]], { sprint: false }); t('under the first ramp', r.ok, r); await shot('den');
    r = await ev(() => { const S = window.__S, G = window.__ZH, c = G.kit.reg.caches.get('garage.den'); const u = S.use('cache:garage.den', c.pos, { wait: 0.8 }); return { u, open: c.opened }; }); t('the cache under the ramp opens freely', r.open, r);
    await teleport(48.4, 9.6, 12.6); r = await walk([[49.9, 9.6, 13.6], [50.3, 9.6, 15.2]], { sprint: false, radius: 0.35 }); r = await read('garage.log.linecrew'); t('the line crew\'s log', r.f, r);
    r = await ev(() => { const G = window.__ZH; G.world.setPower('garage', true); G.advance(3); return { on: !!G.flags.get('power.garage'), view: G.gfx.stats() }; }); t('power.garage switches on', r.on, r);
  }

  if (args.part !== '1') {
    t.section('6. Mission 4: over the gantry');
    await boot('dev=1&vlock=1&puzzledev=1&sectors=streets,garage,substation&mission=m4');
    let r = await ev(() => { const G = window.__ZH; return { step: window.__S.step(), garage: G.world.hasSector('garage'), markers: (G.missions.markers || G.missions.objective?.markers || []).map((m) => m.label || m.text || m.id), v: G.missions.validate().m4 }; });
    t.eq('mission m4 waits at its first step', r.step, 'approach'); t('the roof gantry is marked', JSON.stringify(r.markers).includes('Roof gantry'), r.markers); t('mission data valid', !r.v.errors.length && !r.v.missing.length, r.v);
    r = await walk([[84, 0, 37], [60, 0, 37.4], [50, 0, 36], [50, 0.15, 29.9], [50.9, 0.15, 29.3]], { timeout: 22 }); t('from the mission start to the stair tower on Harbor', r.ok, r);
    r = await ev(() => { const S = window.__S; const ok = S.go('garage.gantry', { timeout: 60 }); return { ok, at: S.at(), step: S.step(), log: S.log.slice(-3) }; }); t('up the tower to the gantry on the nav path', r.ok, r); high('gantry gate', r.at, 9.6); await shot('gantry');
    r = await walk([[51.6, 9.6, 12], [54, 9.6, 12]], { sprint: false }); high('middle of the gantry', r.at, 9.6); await shot('gantry-mid');
    r = await walk([[58, 9.6, 12]], { sprint: false }); high('substation landing', r.at, 9.6); r = await ev(() => { window.__T.adv(1.2); return { step: window.__S.step(), at: window.__S.at() }; }); t.eq('crossing completes the approach step', r.step, 'patrol'); await shot('landing');
    r = await ev(() => { const S = window.__S, G = window.__ZH; const ok = S.go([61.6, 0.15, 6], { timeout: 60, until: () => G.player.pos.y < 0.3 }); return { ok, at: S.at(), alive: S.alive() }; }); t('down the landing stairs into the yard', r.ok && r.at[1] < 0.4, r); await shot('yard');
  }

  t.section('console'); t('no console errors', !b.errors.length, b.errors.slice(0, 5));
  const bad = t.summary(); console.log(`${((Date.now() - started) / 1000).toFixed(0)} s`);
  await b.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
