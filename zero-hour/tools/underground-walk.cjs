#!/usr/bin/env node
// Conduit 7, played: the real player walks every way in to the junction, files the survey, and goes through the gate.
//   node tools/underground-walk.cjs [--control 1 | --all 1] [--only ground,nav,walk,tops,crawl,vault,robots]
// Movement goes through look input and move keys only (campaign-lib's walkTo); time moves with G.advance().
const { launch, checker } = require('./campaign-lib.cjs');
const args = {}; for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const only = args.only ? args.only.split(',') : null, want = (k) => !only || only.includes(k);
(async () => {
  const t = checker(), g = await launch({ width: 640, height: 360 }), ev = (fn, a) => g.page.evaluate(fn, a);
  try {
    await g.open(`dev=1&vlock=1&puzzledev=1&q=low${args.all ? '' : `&sectors=streets,underground${args.control ? ',control' : ''}`}`);
    await ev(() => {
      const G = window.__ZH, T = window.__T; if (!G.session.active) G.session.start({}); G.player.invulnerable = true; G.advance(0.5);
      T.record(['trigger:enter', 'terminal:solved', 'door:opened', 'door:closed', 'player:fell', 'zone:enter', 'log:found', 'cache:opened', 'pickup']); G.enemies?.clear?.(); G.advance(3);
      window.__W = {
        at: () => { const p = G.player.pos; return [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)]; },
        go(points, o = {}) { const log = []; for (const [x, z] of points) { const ok = T.walkTo(x, z, { radius: 0.55, timeout: 25, ...o }); log.push([ok ? 1 : 0, ...window.__W.at()]); if (!ok) break; } return { ok: log.every((l) => l[0]) && log.length === points.length, end: window.__W.at(), last: log.at(-1), n: log.length }; },
        put(x, y, z) { G.player.teleport([x, y, z], 0); G.advance(0.4); return window.__W.at(); },
        zone: () => G.world.zoneAt(G.player.pos)?.name,
      };
    });
    const go = (pts, o) => ev(([p, q]) => window.__W.go(p, q), [pts, o]), put = (x, y, z) => ev(([a, b, c]) => window.__W.put(a, b, c), [x, y, z]);
    // routes, each from the sidewalk by the stairs to a spot in the junction vault
    const north = [[0, -44], [0, -64], [0, -83], [0, -87]], R = {
      u1: { top: [-34.6, 0.17, -32.75], pts: [[-37.5, -32.75], [-42, -32.75], [-48, -32.75], [-48, -35], [-48, -39.6], [-30, -40], [-12, -40], [0, -40], ...north] },
      u2: { top: [67.6, 0.17, 32.75], pts: [[70.5, 32.75], [75, 32.75], [81, 32.75], [81, 35], [81, 43.8], [60, 44], [46.7, 44], [46.7, 39.9], [41.3, 40], [20, 40], [0, 40], [0, 20], [0, 4], [0, 0.6], [5, 0.4], [5, -3], [5, -20], [5, -39.4], [0, -40], ...north] },
      u3: { top: [27.6, 0.17, 98.25], pts: [[30.5, 98.25], [35, 98.25], [41, 98.25], [41, 100.5], [40.6, 101.4], [20, 101.4], [0, 101.4], [0, 98], [0, 80], [0, 73], [-2.4, 71.7], [-5, 70.5], [-5, 66], [-5, 50], [-5, 40.4], [0, 40], [0, 20], [0, 0.6], [5, 0.4], [5, -20], [5, -39.4], [0, -40], ...north] },
    };
    if (want('ground')) {
      t.section('ground');
      const r = await ev(() => { const G = window.__ZH, a = (x, z, y) => { const h = G.physics.groundAt(x, z, y, 30); return h ? +h.y.toFixed(2) : null; }, out = {};
        for (const [k, x, z] of [['marrow', -20, -40], ['trunk', 0, -60], ['vault', -16, 40], ['harbor', 20, 40], ['switch', 41.2, 39], ['sump', -4, 71], ['quay', 14, 101.4], ['gallery', -10, 98], ['junction', -2, -89]]) out[k] = [a(x, z, 4), a(x, z, -2.6)]; return out; });
      for (const k in r) t(`${k}: street above ${r[k][0]}, tunnel floor ${r[k][1]}`, r[k][0] > -0.05 && r[k][0] < 0.2 && r[k][1] <= -4.95 && r[k][1] >= -5.4, r[k]);
    }
    t.section('doors at the start');
    const d0 = await ev(() => ['ug.u1.cage', 'ug.u2.cage', 'ug.u3.cage', 'm5.conduit.gate'].map((id) => { const d = window.__ZH.world.door(id); return [d.isOpen, d.locked]; }));
    t.eq('cages open, gate shut and locked', d0, [[true, false], [true, false], [true, false], [false, true]]);
    if (want('nav')) {
      t.section('navigation');
      const r = await ev(() => {
        const G = window.__ZH, A = (n) => G.world.anchor(n).pos, V = A('ug.u1').constructor, out = [];
        const len = (p) => { let L = 0; for (let i = 1; i < p.length; i++) L += p[i].distanceTo(p[i - 1]); return Math.round(L); };
        const P = [['ug.u1', 'ug.u2'], ['ug.u1', 'ug.u3'], ['ug.u2', 'ug.u3'], ['ug.u1', 'ug.junction'], ['ug.u3', 'ug.junction'], ['ug.junction', 'ug.vault'], ['ug.junction', 'ug.bay'], ['ug.sump', 'ug.switch'], ['stairwell.U1', 'ug.u1'], ['stairwell.U2', 'ug.u2'], ['stairwell.U3', 'ug.u3']];
        for (const size of [0, 1]) for (const [a, b] of P) { const p = G.nav.findPath(A(a), A(b), { size }); out.push([`${a} -> ${b} size ${size}`, p ? len(p) : null, p ? +p.at(-1).distanceTo(A(b)).toFixed(1) : null]); }
        const bad = G.world.spawns ? [] : null; for (const gr of ['ambient.underground', ...['marrow', 'trunk', 'harbor', 'quay', 'junction', 'vault'].map((k) => 'm5.conduit.' + k)]) { const list = G.world.spawns(gr); if (!list.length) bad.push(gr + ' empty'); for (const s of list) { if (s.type === 'drone') continue; for (const q of [s.pos, ...(s.patrol || []).map((v) => Array.isArray(v) ? new V(...v) : A(v))]) { const n = G.nav.nearest(q); if (!n || n.distanceTo(q) > 0.9) bad.push([gr, s.type, +q.x.toFixed(1), +q.z.toFixed(1), n ? +n.distanceTo(q).toFixed(2) : null]); } } }
        return { out, bad };
      });
      for (const [n, L, e] of r.out) t(`${n}: ${L} m`, L !== null && e < 1.5, [L, e]);
      t('every ground spawn and patrol point stands on the nav grid', r.bad.length === 0, r.bad);
    }
    if (want('walk')) {
      for (const k of ['u1', 'u2', 'u3']) {
        t.section(`walk ${k.toUpperCase()} to the junction`);
        await put(...R[k].top); const a = await go(R[k].pts);
        t(`arrived at ${a.end}`, a.ok && Math.hypot(a.end[0], a.end[2] + 87) < 1 && Math.abs(a.end[1] + 5) < 0.1, a);
        t.eq('zone', await ev(() => window.__W.zone()), 'ug.junction');
      }
      t.section('the junction gate');
      let a = await go([[2.4, -90], [6, -90]], { timeout: 5 });
      t(`the shut gate stops the player at x ${a.end[0]}`, a.end[0] < 3.25 && a.end[0] > 2.2, a);
      await go([[2.3, -86.95]]);
      const pr = await ev(async () => { const G = window.__ZH, T = window.__T, p = G.world.terminal ? G.world.terminal('m5.conduit') : null; T.lookAt(3.36, -3.58, -86.9); G.advance(0.2); const target = G.interact.target && G.interact.target.id, prompt = G.interact.target && G.interact.target.prompt; G.input.tap('interact'); G.advance(0.3); const cur = G.puzzles.current; if (!cur) return { target, prompt, open: false }; const r = await G.puzzles.debug.solveAll(); for (let i = 0; i < 60 && G.puzzles.current; i++) { G.advance(0.1); if (G.puzzles.current?.solved && i > 25) G.puzzles.close(); } G.advance(4); return { target, prompt, type: r.type, solved: r.solved, flag: G.flags.get('terminal.m5.conduit'), open: G.world.door('m5.conduit.gate').isOpen, void: !!p }; });
      t('terminal: prompt, cable-measure puzzle, solved, gate opens by itself', pr.target === 'terminal:m5.conduit' && pr.solved && pr.flag === true && pr.open === true, pr);
      a = await go([[1.5, -90], [5, -90], [7.9, -90]]); t(`through the gate to ${a.end}`, a.ok && a.end[0] > 7.2, a);
      if (args.control || args.all) {
        a = await go([[10, -90], [20, -90], [30, -90], [42, -90]]); t(`into the Helix basement link, ${a.end}`, a.ok && a.end[0] > 41 && Math.abs(a.end[1] + 5) < 0.1, a);
        t('trigger m5.in.conduit fired', await ev(() => window.__T.count('trigger:enter', (e) => e.id === 'm5.in.conduit') > 0));
        t('nav: U1 lobby to m5.link through the gate', await ev(() => { const G = window.__ZH, p = G.nav.findPath(G.world.anchor('ug.u1').pos, G.world.anchor('m5.link').pos); return !!p && p.at(-1).distanceTo(G.world.anchor('m5.link').pos) < 1.5; }));
        a = await go([[30, -90], [12, -90], [5, -90], [1, -90]]); t(`and back again, ${a.end}`, a.ok, a);
      }
      t.section('a restored save');
      const rs = await ev(() => { const G = window.__ZH, all = G.flags.all(), d = (id) => G.world.door(id).isOpen; G.world.door('ug.u2.cage').close(); G.advance(1); const saved = G.flags.all(); G.flags.load({}); G.advance(3); const fresh = [d('m5.conduit.gate'), d('ug.u1.cage'), d('ug.u2.cage')]; G.flags.load({ 'terminal.m5.conduit': true }); G.advance(3); const solved = d('m5.conduit.gate'); G.flags.load(saved); G.advance(3); const back = [d('m5.conduit.gate'), d('ug.u1.cage'), d('ug.u2.cage')]; void all; G.world.door('ug.u2.cage').open(); G.advance(1); return { fresh, solved, back }; });
      t.eq('fresh: gate shut, cages open; solved: gate open; saved: a cage somebody shut stays shut', rs, { fresh: [false, true, true], solved: true, back: [true, true, false] });
      t.section('back up the stairs');
      for (const [k, x0, z0, pts] of [['u1', -48, -33, [[-46.4, -32.75], [-42, -32.75], [-37.6, -32.75], [-34.6, -32.75]]], ['u2', 81, 33, [[79.4, 32.75], [75, 32.75], [70.6, 32.75], [67.6, 32.75]]], ['u3', 41, 98.5, [[39.4, 98.25], [35, 98.25], [30.6, 98.25], [27.6, 98.25]]]]) {
        await put(x0, -4.95, z0); const s = await go(pts, { sprint: true }); t(`${k} at a run, out at ${s.end}`, s.ok && Math.abs(s.end[1] - 0.15) < 0.12, s);
      }
      t('nobody fell out of the world', await ev(() => window.__T.count('player:fell') === 0));
    }
    if (want('tops')) {
      t.section('stair tops: hug the walls down and up');
      for (const [k, sx, dir, z0, z1] of [['u1', -37, -1, -34, -31.5], ['u2', 70, 1, 31.5, 34], ['u3', 30, 1, 97, 99.5]]) for (const z of [z0 + 0.42, z1 - 0.42]) {
        await put(sx - dir * 1.4, 0.17, (z0 + z1) / 2); const a = await go([[sx + dir * 0.6, z], [sx + dir * 5, z], [sx + dir * 10.7, z]], { timeout: 10 }); const b = await go([[sx + dir * 5, z], [sx - dir * 0.9, z]], { timeout: 10 });
        t(`${k} z ${z.toFixed(2)}: down to ${a.end[1]}, up to ${b.end[1]}`, a.ok && b.ok && a.end[1] < -4.9 && Math.abs(b.end[1] - 0.15) < 0.12, { a, b });
      }
    }
    if (want('crawl')) {
      t.section('the cable duct');
      await put(-10.6, -4.95, -47); const a = await go([[-9.9, -47], [-6, -47]], { timeout: 4 }); t(`standing, the duct stops you at x ${a.end[0]}`, a.end[0] < -9.4, a);
      await ev(() => { window.__ZH.input.setVirtual('crouch', true); window.__ZH.advance(0.4); });
      const b = await go([[-9.2, -47], [-5.5, -47], [-1, -47], [0, -47]]); await ev(() => { window.__ZH.input.setVirtual('crouch', false); window.__ZH.advance(0.6); });
      t(`crouched, through to the trunk at ${b.end}`, b.ok, b); t('standing again', await ev(() => window.__ZH.player.height > 1.7));
    }
    if (want('vault')) {
      t.section('overflow vault, gallery, bay, deck');
      await put(-9.4, -4.95, 40); let a = await go([[-12.4, 38], [-16, 37.6]]); t(`wade into the basin, floor ${a.end[1]}`, a.ok && a.end[1] < -5.2, a);
      a = await go([[-16, 40], [-22.4, 40], [-9.6, 40], [-9.4, 44.5], [-5, 44.5]]); t(`out again and through the south door to ${a.end}`, a.ok && a.end[1] > -5.05, a);
      await put(0, -4.95, 97); a = await go([[-2.6, 98], [-5, 98.2], [-10, 97.6], [-18.6, 98], [-19.6, 98]]); t(`gallery 7-Q to its end, ${a.end}`, a.ok && a.end[1] > -4.75, a);
      const L = await ev(() => { const G = window.__ZH, T = window.__T; T.lookAt(-19.5, -4.6, 98.8); G.advance(0.2); const id = G.interact.target?.id; G.input.tap('interact'); G.advance(0.4); const f = G.flags.get('log.ug.gallery'); G.closeAll?.(); return [id, f]; }); t('the log at the end reads', L[1] === true, L);
      await put(0, -4.95, -87); a = await go([[-5.8, -89.6], [-7.2, -91.4], [-7.2, -94.4], [1.6, -94.4], [1.6, -91.2]]); t(`over the cable deck and down the other stair, ${a.end}`, a.ok && Math.abs(a.end[1] + 5) < 0.1, a);
    }
    if (want('robots')) {
      t.section('machines patrol from each line through the cage to the street');
      for (const [k, pts, pl] of [['U1', [[-48, -5, -40], [-48, -5, -32.75], [-33, 0.15, -32.75]], [10, 0.2, -70]], ['U2', [[81, -5, 44], [81, -5, 32.75], [66, 0.15, 32.75]], [100, 0.2, 40]], ['U3', [[41, -5, 101.5], [41, -5, 98.25], [26, 0.15, 98.25]], [60, 0.2, 85]]]) for (const type of ['hound', 'trooper']) {
        const r = await ev(([ty, P, at]) => { const G = window.__ZH, V = G.player.pos.constructor; G.enemies.clear(); G.player.teleport(at, 0); G.advance(0.3);
          const e = G.enemies.spawn(ty, new V(...P[0]), { group: 'walk', alert: false, patrol: P }), hit = P.map(() => null); for (let s = 0; s < 45 && hit.includes(null); s += 0.25) { G.advance(0.25); P.forEach((p, i) => { if (hit[i] === null && e.pos.distanceTo(new V(...p)) < 1.6) hit[i] = s; }); }
          G.enemies.clear(); return { hit, end: [+e.pos.x.toFixed(1), +e.pos.y.toFixed(1), +e.pos.z.toFixed(1)] }; }, [type, pts, pl]);
        t(`${type} ${k}: lobby at ${r.hit[1]} s, street at ${r.hit[2]} s`, !r.hit.includes(null), r);
      }
    }
    t('no console errors', g.errors.length === 0, g.errors);
  } catch (e) { t('script', false, String(e.stack || e)); } finally { await g.close(); }
  process.exit(t.summary() ? 1 : 0);
})();
