#!/usr/bin/env node
// WARDEN PRIME screenshots: one headless browser, many poses. Time only moves through G.advance().
//   node tools/boss-shots.cjs --out /tmp/shots [--only name,name] [--set beauty|attacks|all] [--q high] [--w 1280 --h 720] [--diff story]
// Each shot: { name, run (js, G / B = window.__BOSS / b = the live boss in scope), adv (seconds), orbit: [yawDeg, pitchDeg, dist, height] }
// The orbit is around the machine and relative to its heading (0 = looking at its face).
const fs = require('fs'), path = require('path');
const { launch } = require('./campaign-lib.cjs');
const args = {}; for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];

const fresh = (stage, extra = '') => `b = B.spawn({ stage: ${stage}, intro: false }); b.passive = true; ${extra} G.advance(3.4);`;
const attack = (stage, kind, at, extra = '') => `${fresh(stage, extra)} b.attack('${kind}'); G.advance(b.attacks.current.W * ${at});`;
const SHOTS = [
  { set: 'beauty', name: 'front', run: fresh(1), orbit: [0, 2, 8.5, 2.3] },
  { set: 'beauty', name: 'threequarter', run: fresh(3, 'b.body.setShield(false);'), orbit: [-34, -2, 8, 2.4] },
  { set: 'beauty', name: 'open_plate', run: `${fresh(1)} b.machine.decrypt(12); G.advance(1.6);`, orbit: [-28, 0, 7.5, 2.6] },
  { set: 'beauty', name: 'head', run: `${fresh(3)}`, orbit: [-24, 3, 3.2, 3.9] },
  { set: 'beauty', name: 'core', run: `${fresh(3)}`, orbit: [8, 0, 3.6, 3.0] },
  { set: 'beauty', name: 'side', run: fresh(3), orbit: [88, 2, 8, 2.4] },
  { set: 'beauty', name: 'back', run: fresh(3), orbit: [160, 8, 8, 2.6] },
  { set: 'beauty', name: 'rads', run: `${fresh(2)} G.abilities && 0; for (const p of b.pylons.list) p.machine.damage(1, { weapon: 'nova' }); G.advance(1.4);`, orbit: [-30, 6, 8.5, 2.8] },
  { set: 'beauty', name: 'walk', run: `${fresh(3)} b.passive = true; G.player.teleport([0, 0, 0], 0); G.advance(2.2);`, orbit: [-40, 0, 8.5, 2.2] },
  { set: 'beauty', name: 'kneel', run: `${fresh(3)} b.machine.hp = 1; b.machine.damage(50, { crit: true }); G.advance(6.5);`, orbit: [-30, 4, 7.5, 1.9] },
  { set: 'beauty', name: 'asleep', run: `b = B.spawn({ stage: 1, intro: true }); G.advance(0.5);`, orbit: [-30, 4, 7.5, 1.9] },
  { set: 'attacks', name: 'a_volley', run: attack(1, 'volley', 0.8), orbit: [-20, 16, 12, 1.6] },
  { set: 'attacks', name: 'a_lob', run: `${attack(1, 'lob', 1)} G.advance(1.1);`, orbit: [-35, 22, 17, 1.6] },
  { set: 'attacks', name: 'a_sectors', run: attack(2, 'sectors', 0.85), orbit: [-20, 30, 24, 0.5] },
  { set: 'attacks', name: 'a_sectors_live', run: `${attack(2, 'sectors', 1)} G.advance(0.35);`, orbit: [-20, 30, 24, 0.5] },
  { set: 'attacks', name: 'a_stomp', run: attack(3, 'stomp', 0.85), orbit: [-25, 14, 11, 1.6] },
  { set: 'attacks', name: 'a_sweep', run: attack(3, 'sweep', 0.8), orbit: [-25, 20, 13, 1.6] },
  { set: 'attacks', name: 'a_sweep_live', run: `${attack(3, 'sweep', 1)} G.advance(b.tuning.sweepTime * 0.5);`, orbit: [-25, 20, 13, 1.6] },
  { set: 'attacks', name: 'p_volley', run: attack(1, 'volley', 0.8), player: true },
  { set: 'attacks', name: 'p_sectors', run: attack(2, 'sectors', 0.8), player: true },
  { set: 'attacks', name: 'p_sweep', run: attack(3, 'sweep', 0.8), player: true },
];
(async () => {
  const out = args.out || '/tmp/boss-shots'; fs.mkdirSync(out, { recursive: true });
  const only = args.only ? new Set(args.only.split(',')) : null, set = args.set || 'all';
  const L = await launch({ width: +(args.w || 1280), height: +(args.h || 720) });
  const res = {};
  try {
    await L.open(`dev=1&arena=1&vlock=1&boss=1&passive=1${args.q ? `&q=${args.q}` : ''}${args.diff ? `&diff=${args.diff}` : ''}`);
    await L.page.evaluate(() => { const G = window.__ZH; G.advance(0.3); G.player.invulnerable = true; });
    for (const s of SHOTS) {
      if (only ? !only.has(s.name) : set !== 'all' && s.set !== set) continue;
      try {
        res[s.name] = await L.page.evaluate(`(() => { const G = window.__ZH, B = window.__BOSS; let b = G.boss.last; const v = (x, y, z) => new G.camera.position.constructor(x, y, z);
          G.player.teleport(v(B.CENTER.x, 0, B.CENTER.z + 11), 0); ${s.run}
          const o = ${JSON.stringify(s.orbit || null)};
          if (o) { const r = Math.PI / 180, a = b.yaw + Math.PI + o[0] * r, p = o[1] * r, c = G.camera; const t = v(b.pos.x, b.pos.y + o[3], b.pos.z); c.position.set(t.x + Math.sin(a) * Math.cos(p) * o[2], t.y + Math.sin(p) * o[2], t.z + Math.cos(a) * Math.cos(p) * o[2]); c.lookAt(t); c.fov = 46; c.updateProjectionMatrix(); c.updateMatrixWorld(true); }
          document.querySelectorAll('.zh-hud, #hud').forEach((e) => { e.style.visibility = ${!!s.player} ? '' : 'hidden'; }); if (G.viewmodel?.root) G.viewmodel.root.visible = ${!!s.player};
          return { phase: b.phase, stage: b.stage, hp: Math.round(b.hp) }; })()`);
        await L.page.evaluate(() => { const G = window.__ZH; for (let i = 0; i < 3; i++) G.gfx.render(0.016); });
        res[s.name].stats = await L.page.evaluate(() => { const s = window.__ZH.gfx.stats(); return [s.calls ?? s.drawCalls, s.triangles ?? s.tris]; });
        await L.page.screenshot({ path: path.join(out, s.name + '.png') });
      } catch (e) { L.errors.push(`[shot ${s.name}] ${e.message}`); }
    }
    res.info = await L.page.evaluate(async () => { const m = await import('/src/ai/models/warden.js'); return m.wardenInfo(window.__ZH); });
  } catch (e) { L.errors.push(String(e.message || e)); }
  console.log(JSON.stringify({ res, errors: L.errors, peer: L.peer }, null, 0));
  await L.close();
  process.exit(L.errors.length ? 1 : 0);
})();
