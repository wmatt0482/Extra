#!/usr/bin/env node
// Conduit 7: screenshots through the real player's eyes (tunnels are judged from 1.65 m, with and without the flashlight).
//   node tools/underground-shots.cjs --dir /tmp/shots [--sectors streets,underground] [--q "&q=high"] [--w 1280 --h 720]
//        [--light on|off|both] [--hud 1] [--eval "js once"] [--each "js before every shot"] --shots "name:x,y,z,yawDeg,pitchDeg;..."       (y = floor height)
// Prints draw calls and triangles per shot and any console errors.
const { launch } = require('./campaign-lib.cjs');
const args = {}; for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
(async () => {
  const g = await launch({ width: +(args.w || 1280), height: +(args.h || 720) }), out = {};
  try {
    await g.open(`dev=1&vlock=1&tod=${args.tod || 'night'}&${args.sectors === 'all' ? '' : 'sectors=' + (args.sectors || 'streets,underground')}${args.q || ''}`);
    if (!args.hud) await g.page.addStyleTag({ content: '#hud, .hud, #ui { visibility: hidden !important; }' });
    await g.page.evaluate(() => { const G = window.__ZH; G.player.invulnerable = true; if (!G.session.active) G.session.start({}); G.advance(0.5); });
    if (args.eval) console.log('eval', JSON.stringify(await g.page.evaluate(`(async () => { const G = window.__ZH; ${args.eval} })()`)));
    for (const s of (args.shots || '').split(';').filter(Boolean)) {
      const [name, cam] = s.split(':'), c = cam.split(',').map(Number);
      for (const on of { on: [true], off: [false], both: [false, true] }[args.light || 'off']) {
        const st = await g.page.evaluate(([[x, y, z, yaw, pitch], lit]) => {
          const G = window.__ZH, p = G.player, r = Math.PI / 180;
          p.teleport([x, y + 0.02, z], (yaw || 0) * r); G.viewmodel.flashlight = lit; G.advance(0.1);
          const e = p.eye, a = (yaw || 0) * r, b = (pitch || 0) * r; window.__T.lookAt(e.x - Math.sin(a) * Math.cos(b) * 5, e.y + Math.sin(b) * 5, e.z - Math.cos(a) * Math.cos(b) * 5, 30);
          G.advance(2.5); G.gfx.render(0.016); G.gfx.render(0.016); const t = G.gfx.stats();
          return { calls: t.calls, tris: t.tris, at: [p.pos.x, p.pos.y, p.pos.z].map((v) => +v.toFixed(2)), zone: G.world.zoneAt(p.pos)?.label };
        }, [c, on]);
        if (args.each) await g.page.evaluate(`(async () => { const G = window.__ZH, V = G.player.pos.constructor; ${args.each}; G.gfx.render(0.016); G.gfx.render(0.016); })()`);
        const file = `${args.dir}/${name}${args.light === 'both' ? (on ? '_on' : '_off') : ''}.png`; await g.page.screenshot({ path: file }); out[name + (on ? '+light' : '')] = st;
      }
    }
    console.log(JSON.stringify(out, null, 0).replace(/\},/g, '},\n')); console.log('errors', JSON.stringify(g.errors));
  } finally { await g.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
