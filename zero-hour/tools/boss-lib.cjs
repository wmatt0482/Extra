// WARDEN PRIME test player: injected into the page after campaign-lib's helpers. It plays with real input only
// (look, move keys, fire, ability keys, digits typed on the LINK) and has the habits of a person: a reaction delay,
// a wobbling aim, time spent thinking about a problem.   window.__BOT.fight({ react, aim, think, dodge, limit })
/* eslint-disable no-undef */
function bot() {
  const G = window.__ZH, T = window.__T, H = 1 / 60, p = G.player, V = G.camera.position.constructor, B = window.__BOSS;
  const wrap = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
  const cal = T.calibrate(), aim = new V(), go = new V(), tmp = new V();
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const KEYS = ['moveF', 'moveB', 'moveL', 'moveR', 'sprint', 'fire', 'jump'];
  const S = window.__BOT = {
    log: [], stats: null,
    release() { for (const k of KEYS) G.input.setVirtual(k, false); },
    turn(v, gain = 0.5, err = 0) {
      const e = p.eye, dx = v.x - e.x, dy = v.y - e.y, dz = v.z - e.z, t = G.time.real;
      const ey = wrap(Math.atan2(-dx, -dz) + err * Math.sin(t * 2.1) - p.yaw), ep = Math.atan2(dy, Math.hypot(dx, dz)) + err * 0.7 * Math.sin(t * 2.9 + 1) - p.pitch, lim = 200;
      G.input.addLook(Math.max(-lim, Math.min(lim, (ey / cal.kYaw) * gain)), Math.max(-lim, Math.min(lim, (ep / cal.kPitch) * gain)));
      return Math.hypot(ey, ep);
    },
    steer(x, z, sprint = false) {
      const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz);
      const f = d < 0.3 ? 0 : -(Math.sin(p.yaw) * dx + Math.cos(p.yaw) * dz) / d, r = d < 0.3 ? 0 : (Math.cos(p.yaw) * dx - Math.sin(p.yaw) * dz) / d;
      G.input.setVirtual('moveF', f > 0.38); G.input.setVirtual('moveB', f < -0.38); G.input.setVirtual('moveR', r > 0.38); G.input.setVirtual('moveL', r < -0.38); G.input.setVirtual('sprint', sprint && f > 0.7 && d > 1.5);
      return d;
    },
    key(k) { const code = /^\d$/.test(k) ? 'Digit' + k : k === '.' ? 'Period' : k === '-' ? 'Minus' : k === '/' ? 'Slash' : k; for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { key: k, code, bubbles: true, cancelable: true })); },
    /** Open the LINK, think, type the answer from the problem object. Returns the session type that was solved, or null. */
    link(think = 0, once = true) {
      S.release(); G.input.tap('wrist'); G.advance(2 * H); let n = 0, type = null;
      for (let guard = 0; guard < 4 && G.wrist.isOpen; guard++) {
        for (let i = 0; i < 120 && G.wrist.isOpen && G.wrist.current.phase !== 'ask'; i++) G.advance(H);
        const s = G.wrist.current; if (!s || !s.problem || s.finished) break;
        type = s.type; if (think) G.advance(think);
        if (!G.wrist.isOpen) return null;
        for (const ch of String(s.problem.answer)) S.key(ch); S.key('Enter'); G.advance(3 * H); n++;
        if (type === 'decrypt' || once) break;
        if (n >= 2) break;
      }
      for (let i = 0; i < 90 && G.wrist.isOpen; i++) { G.advance(H); if (type !== 'decrypt' && i > 20) break; }
      if (G.wrist.isOpen) { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'q', code: 'KeyQ', bubbles: true, cancelable: true })); window.dispatchEvent(new KeyboardEvent('keyup', { key: 'q', code: 'KeyQ', bubbles: true })); G.advance(4 * H); }
      return type;
    },
    /** Where the weak point is right now, or null when there is nothing to shoot. */
    weakSpot(b) {
      if (b.shielded || b.phase !== 'fight') return null;
      if (b.stage === 1) return b.body.point(`plate${b.coupler}`, aim);
      if (b.stage === 2) { const py = b.pylons.list.filter((q) => q.state === 'live').sort((q, w) => q.pos.distanceTo(p.pos) - w.pos.distanceTo(p.pos))[0]; if (py) return aim.set(py.pos.x, py.pos.y + 1.6, py.pos.z); const r = b.body.bones.radL.matrixWorld.elements, r2 = b.body.bones.radR.matrixWorld.elements, a = Math.hypot(r[12] - p.pos.x, r[14] - p.pos.z) < Math.hypot(r2[12] - p.pos.x, r2[14] - p.pos.z) ? r : r2; return aim.set(a[12], a[13] + 0.45, a[14]); }
      return b.body.point('core', aim);
    },
    /** Choose where to walk: away from the marked ground after the reaction delay, otherwise a slow circle at mid range. */
    dodge(b, o) {
      const a = b.attacks.current, t = G.time.now, dx = p.pos.x - b.pos.x, dz = p.pos.z - b.pos.z, d = Math.hypot(dx, dz) || 1, C = B.CENTER, edge = B.RADIUS - 2;
      const want = b.stage === 3 ? 9 : 10, ang = Math.atan2(dx, dz) + S.side * 0.25; go.set(b.pos.x + Math.sin(ang) * want, 0, b.pos.z + Math.cos(ang) * want);
      let sprint = d < 6;
      if (a && a.phase !== 'recover' && (a.kind !== 'sectors' ? a.phase === 'wind' ? a.t > o.react : true : a.phase === 'strike' || a.t > o.react) && S.willDodge) {
        if (a.kind === 'volley') { go.set(p.pos.x + (dz / d) * 4 * S.side, 0, p.pos.z - (dx / d) * 4 * S.side); }
        else if (a.kind === 'stomp') { go.set(b.pos.x + (dx / d) * 9, 0, b.pos.z + (dz / d) * 9); sprint = true; }
        else if (a.kind === 'sectors') { const s = b.attacks.sectorOf(); if (s >= 0) { const bad = a.m.u.uSec.value[s] > 0; if (bad) { const k = Math.atan2(p.pos.x - C.x, -(p.pos.z - C.z)), f = (((k / (Math.PI * 2)) * 8) % 1 + 1) % 1, dir = f > 0.5 ? 1 : -1, k2 = k + dir * 0.75, r = Math.max(5, Math.hypot(p.pos.x - C.x, p.pos.z - C.z)); go.set(C.x + Math.sin(k2) * r, 0, C.z - Math.cos(k2) * r); } else go.copy(p.pos); } }
        else if (a.kind === 'sweep') { const rel = wrap(Math.atan2(-dx, -dz) - a.yaw), side = Math.abs(rel) > a.arc ? Math.sign(rel) : a.phase === 'wind' && -rel * a.side > a.arc * 0.5 ? -a.side : a.side, k = a.yaw + side * (a.arc + 0.45); go.set(b.pos.x - Math.sin(k) * d, 0, b.pos.z - Math.cos(k) * d); sprint = true; }
      }
      for (const f of b.markers.group.children) if (f.visible && f.material.uniforms.uShape.value === 0 && S.willDodge) { const x = p.pos.x - f.position.x, z = p.pos.z - f.position.z, q = Math.hypot(x, z), r = f.scale.x / 2 + 0.6; if (q < r) go.set(p.pos.x + ((x || 0.1) / (q || 1)) * 3, 0, p.pos.z + ((z || 0.1) / (q || 1)) * 3); }
      const cx = go.x - C.x, cz = go.z - C.z, cr = Math.hypot(cx, cz); if (cr > edge) { go.x = C.x + (cx / cr) * edge; go.z = C.z + (cz / cr) * edge; if (t - S.flip > 1.5) { S.side *= -1; S.flip = t; } }
      return sprint;
    },
    /**
     * Play until the machine kneels, the time is up or `until()` says so.
     * o: { react: seconds before it reacts to a warning, aim: wobble in radians, think: game seconds a problem takes, dodge: 0..1 share of attacks it reacts to, limit, until, medkits }
     */
    fight(o = {}) {
      o = { react: 0.45, aim: 0.02, think: 1.2, dodge: 0.85, limit: 420, medkits: 3, weapon: 'carbine', ...o };
      const st = S.stats = { time: 0, hurt: 0, hits: {}, downs: 0, links: 0, cores: 0, stageAt: {}, medkits: 0, minHp: 100, attacks: {} };
      S.side = 1; S.flip = 0; S.willDodge = true; let lastA = null, lastLink = -9, kits = o.medkits;
      const off = [G.bus.on('player:damage', (e) => { st.hurt += e.amount; const k = G.boss.last?.attacks.current?.kind || e.kind; st.hits[k] = (st.hits[k] || 0) + 1; }), G.bus.on('player:down', () => { st.downs++; }), G.bus.on('boss:stage', (e) => { st.stageAt[e.stage] ??= +(G.time.now - t0).toFixed(1); }), G.bus.on('boss:attack', (e) => { if (e.phase === 'windup') st.attacks[e.kind] = (st.attacks[e.kind] || 0) + 1; })];
      const t0 = G.time.now;
      if (o.weapon) { G.weapons.give(o.weapon); G.weapons.equip(o.weapon); }
      let lastNow = -1, still = 0;
      while (G.time.now - t0 < o.limit) {
        if (G.time.now === lastNow) { if (++still > 30) { st.stuck = G.state.mode; if (G.state.mode !== 'play') G.setMode('play'); still = 0; if ((st.stalls = (st.stalls || 0) + 1) > 20) break; } G.advance(H); } else still = 0; lastNow = G.time.now;
        const b = G.boss.last; if (!b || b.phase === 'done') break;
        if (o.until && o.until(b, st)) break;
        if (!p.alive) { S.release(); if (o.stopOnDown) break; G.advance(0.25); continue; }
        st.minHp = Math.min(st.minHp, p.health);
        const a = b.attacks.current; if (a !== lastA) { lastA = a; if (a) S.willDodge = rnd() < o.dodge; }
        if (p.health < 40 && kits > 0) { kits--; st.medkits++; p.heal(60); }
        const calm = !a || a.phase === 'recover' || a.kind === 'volley' && a.phase === 'strike';
        if (b.phase === 'fight' && G.time.now - lastLink > 1.2) {
          if (b.shielded && calm) { tmp.set(b.pos.x, 2.4, b.pos.z); for (let i = 0; i < 20 && S.turn(tmp) > 0.3; i++) G.advance(H); const k = S.link(o.think); lastLink = G.time.now; if (k === 'decrypt') st.links++; continue; }
          if (b.stage === 2 && b.pylons.live && !G.abilities.overcharged && calm) {
            if (G.charge.cores < 1) { if (S.link(o.think)) st.cores++; lastLink = G.time.now; continue; }
            if (S.weakSpot(b) && S.turn(aim) < 0.25) { G.input.tap('abilityOvercharge'); G.advance(2 * H); }
          }
        }
        let target = S.weakSpot(b); const drones = G.enemies.list.filter((e) => e.alive !== false);
        if (drones.length && (!target || b.stage === 2)) { drones.sort((q, w) => q.pos.distanceTo(p.pos) - w.pos.distanceTo(p.pos)); if (drones[0].pos.distanceTo(p.pos) < 22) target = aim.copy(drones[0].pos); }
        if (!target) target = aim.set(b.pos.x, 2.6, b.pos.z);
        const sprint = S.dodge(b, o), err = S.turn(target, 0.35, o.aim), w = G.weapons.current;
        if (o.still) go.copy(p.pos); S.steer(go.x, go.z, sprint && err < 0.6 ? true : false);
        const need = b.stage === 2 && b.pylons.live && !drones.length ? G.abilities.overcharged : !b.shielded || drones.length;
        const auto = w.id === 'carbine'; G.input.setVirtual('fire', !!(b.phase === 'fight' && need && err < 0.09 && !w.reloading && (auto || G.time.frame % 14 < 2)));
        if (w.ammo <= 0 && !w.reloading) { if (w.reserve > 0) G.input.tap('reload'); else G.weapons.equip('sidearm'); }
        G.advance(H);
      }
      S.release(); for (const f of off) f(); st.time = +(G.time.now - t0).toFixed(1); st.hurt = Math.round(st.hurt); st.stage = G.boss.last?.stage; st.phase = G.boss.last?.phase; st.hp = Math.round(G.boss.last?.hp ?? 0);
      return st;
    },
    /** One attack against a player who stands still, or walks clear after `react` seconds. Returns the damage taken. */
    trial(stage, kind, o = {}) {
      const C = B.CENTER; p.invulnerable = false; p.health = p.maxHealth; p.shield = p.maxShield;
      const b = B.spawn({ stage, intro: false, ...(o.seed ? { seed: o.seed } : {}) }); b.passive = true; const dist = o.dist ?? 9;
      p.teleport(new V(C.x + 1.2, 0, C.z + dist), 0); G.advance(3.5); p.teleport(new V(b.pos.x + 1.2, 0, b.pos.z + dist), 0); G.advance(0.5);
      p.health = p.maxHealth; p.shield = p.maxShield; let taken = 0; const off = G.bus.on('player:damage', (e) => { taken += e.amount; });
      S.side = 1; S.flip = 0; S.willDodge = !!o.move; o.setup?.(b); b.attack(kind); const W = b.attacks.current.W; let t = 0;
      while (t < 12 && (b.attacks.busy || b.markers.live || t < W + 1)) { if (o.move) { tmp.set(b.pos.x, 2.4, b.pos.z); S.turn(tmp); const sp = S.dodge(b, { react: o.react ?? 0.35 }); if (b.attacks.current || b.markers.live) S.steer(go.x, go.z, sp); else S.release(); } G.advance(H); t += H; }
      S.release(); G.advance(1.2); off(); return { taken: +taken.toFixed(1), windup: +W.toFixed(2), moved: +Math.hypot(p.pos.x - b.pos.x - 1.2, p.pos.z - b.pos.z - dist).toFixed(1) };
    },
  };
  return true;
}
/* eslint-enable no-undef */
const { launch, checker } = require('./campaign-lib.cjs');
/** Open the arena with the boss helper and the bot ready. */
async function start(query = '', size = { width: 640, height: 360 }) {
  const L = await launch(size);
  await L.open(`dev=1&arena=1&vlock=1&boss=1&q=low${query}`);
  await L.page.evaluate(() => { window.__ZH.advance(0.2); });
  await L.page.evaluate(bot);
  return L;
}
module.exports = { start, checker, bot };
