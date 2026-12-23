// In-page player for the Zero Hour playthrough (tools/control-play.cjs). Injected after campaign-lib's window.__T.
// Same idea as tools/warehouse-bot.cjs and tools/substation-bot.cjs, extended for the finale: circling the guardian,
// decrypting its couplers, tripping pylons with an overcharged shot. It plays through look input, keys and pointer
// events only, and never writes to the player, the machines or the flags. Exposes window.__S.
/* eslint-disable no-undef */
module.exports = function bot() {
  const G = window.__ZH, T = window.__T, H = 1 / 60;
  const V = G.player.pos.constructor;
  const wrap = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
  const cal = T.calibrate();
  const p = G.player, eye = new V(), aim = new V(), dir = new V(), tmp = new V();
  const keys = ['moveF', 'moveB', 'moveL', 'moveR', 'sprint', 'crouch', 'fire', 'jump'];
  const S = {
    log: [], stats: { abilities: {}, hacks: 0, shots: 0, hits: 0, destroyed: 0, decrypts: 0, solved: 0, wrong: 0, medkits: 0, downs: 0, reloads: 0, dmg: 0 },
    note(s) { S.log.push(`${G.time.now.toFixed(1)} ${s}`); },
    release() { for (const k of keys) G.input.setVirtual(k, false); },
    step() { return G.missions.active?.stepId || null; },
    alive() { return p.alive !== false && !G.checkpoints.rebooting; },
    at() { return [+p.pos.x.toFixed(1), +p.pos.y.toFixed(1), +p.pos.z.toFixed(1)]; },

    /** Feed look input towards a point for one frame. Returns the remaining error in radians. */
    turn(v, gain = 0.55) {
      const e = p.eye, dx = v.x - e.x, dy = v.y - e.y, dz = v.z - e.z;
      const ey = wrap(Math.atan2(-dx, -dz) - p.yaw), ep = Math.atan2(dy, Math.hypot(dx, dz)) - p.pitch;
      const lim = 260;                                       // about 30 degrees a frame at most
      G.input.addLook(Math.max(-lim, Math.min(lim, (ey / cal.kYaw) * gain)), Math.max(-lim, Math.min(lim, (ep / cal.kPitch) * gain)));
      return Math.hypot(ey, ep);
    },
    /** Hold the move keys so the player walks towards (x, z) whatever way it is facing. */
    steer(x, z, sprint = false) {
      const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz) || 1;
      const f = -(Math.sin(p.yaw) * dx + Math.cos(p.yaw) * dz) / d, r = (Math.cos(p.yaw) * dx - Math.sin(p.yaw) * dz) / d;
      G.input.setVirtual('moveF', f > 0.38); G.input.setVirtual('moveB', f < -0.38); G.input.setVirtual('moveR', r > 0.38); G.input.setVirtual('moveL', r < -0.38);
      G.input.setVirtual('sprint', sprint && f > 0.8 && d > 2);
      return d;
    },

    // ---- machines ---------------------------------------------------------------------------------------
    body(e, out) { const c = e.cfg; return out.set(e.pos.x, e.pos.y + (c ? c.aimY : 0.8), e.pos.z); },
    /** A machine the player could hit from here: in range and nothing solid in between. */
    sees(e, range = 60) {
      if (e.alive === false || e.friendly) return false;
      S.body(e, aim); eye.copy(p.eye); if (aim.distanceTo(eye) > range) return false;
      return G.physics.lineOfSight(eye, aim);
    },
    foes(group) { return Array.from(G.enemies.list).filter((e) => e.alive !== false && !e.friendly && (!group || [].concat(group).includes(e.group))); },
    nearestSeen(range) { let b = null, bd = 1e9; for (const e of S.foes()) { const d = e.pos.distanceTo(p.pos); if (d < bd && S.sees(e, range)) { b = e; bd = d; } } return b; },

    /** Look after yourself: medkit when hurt, reload when the magazine is empty. */
    upkeep(quiet) {
      if (p.health < 45 && G.inventory.count('medkit') > 0) { G.input.tap('heal'); G.advance(H); S.stats.medkits++; S.note(`medkit at ${Math.round(p.health)}`); }
      const w = G.weapons.current;
      if (w && !w.reloading && (w.ammo <= 0 || (quiet && w.ammo < w.magSize * 0.6)) && w.reserve !== 0) { G.input.tap('reload'); S.stats.reloads++; }
    },

    /** Spend charge cores the way the radio suggests: shield when it is gone, nova when crowded, overcharge on something big. */
    abilities(target) {
      const c = G.charge.cores, press = (id) => { const had = G.charge.cores; G.input.tap('ability' + id); G.advance(H); if (G.charge.cores < had) { S.stats.abilities[id] = (S.stats.abilities[id] || 0) + 1; S.note(`${id} (${G.charge.cores} cores left)`); return true; } return false; };
      if (!c) return;
      let close = 0; for (const e of G.enemies.list) if (e.alive && !e.friendly && e.pos.distanceTo(p.pos) < 7.5) close++;
      if (c >= 2 && (close >= 3 || (close >= 1 && p.shield < 20 && target?.type === 'aegis' && target.pos.distanceTo(p.pos) < 8))) { press('Nova'); return; }
      if (p.shield < 8 && p.health < 85) { press('Shield'); return; }
      if (target?.type === 'aegis' && !target.shielded && !G.abilities.overcharged && S.sees(target)) { if (c >= 3 && !G.abilities.focusActive) press('Focus'); press('Overcharge'); }
      else if (c === G.charge.max && target && !G.abilities.overcharged) press('Overcharge');
    },
    /** Solve on the LINK until `n` cores are stored (between fights). */
    charge(n = G.charge.max) { for (let i = 0; i < 8 && G.charge.cores < n; i++) if (!S.wrist('overcharge')) break; return G.charge.cores; },

    /** The wrist: open it, read the problem, type its answer, enter. */
    wrist(kind) {
      S.release();
      G.input.tap('wrist'); G.advance(2 * H);
      const s = G.wrist.current; if (!s) return false;
      if (kind && s.type !== kind) S.note(`wrist opened as ${s.type}, wanted ${kind}`);
      for (let i = 0; i < 60 && G.wrist.current && G.wrist.current.phase !== 'ask'; i++) G.advance(H);
      return S.answerWrist();
    },
    answerWrist() {
      const s = G.wrist.current; if (!s || !s.problem) return false;
      const type = s.type, ans = String(s.problem.answer);
      const prompt = s.problem.prompt;
      let ok = false; const off = G.bus.on('wrist:answer', (e) => { ok = ok || !!e.correct; });
      for (const ch of ans) S.key(ch);
      S.key('Enter');
      off(); S.stats[ok ? 'solved' : 'wrong']++;
      for (let i = 0; i < 40 && G.wrist.isOpen; i++) G.advance(H);              // the display holds its answer for a moment, then closes or asks again
      if (type === 'overcharge' || !ok) { if (G.wrist.isOpen) S.key('Escape'); } else for (let i = 0; i < 60 && G.wrist.isOpen; i++) G.advance(H);
      G.advance(3 * H);
      S.note(`${type} "${prompt}" -> ${ans} ${ok ? 'accepted' : 'REFUSED'}`);
      return ok;
    },
    key(k) {
      const code = k === 'Escape' || k === 'Enter' ? k : /^\d$/.test(k) ? 'Digit' + k : k === '.' ? 'Period' : k === '-' ? 'Minus' : k === '/' ? 'Slash' : k;
      for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { key: k, code, bubbles: true, cancelable: true }));
    },

    /**
     * Fight until `done()`, the group is offline, the player goes down or time runs out. Aims, fires on target,
     * strafes, decrypts encrypted shields, backs off when hurt, and walks to machines that are out of sight.
     */
    fight(group, o = {}) {
      const t0 = G.time.now, limit = o.timeout ?? 150, done = o.done || (() => S.foes(group).length === 0);
      let target = null, side = 1, sideT = 0, pathT = 0, path = null, k = 0, fireT = 0, lastDec = -99, lastSeen = G.time.now, retreat = 0;
      const offs = [G.bus.on('weapon:fire', () => S.stats.shots++), G.bus.on('hit:enemy', (e) => { S.stats.hits++; if (e.destroyed) S.stats.destroyed++; }), G.bus.on('player:damage', (e) => { S.stats.dmg += e.amount; })];
      const hold = o.hold ? new V(...o.hold) : null;             // a place to fight from (cover), as a person would pick
      let why = 'timeout';
      while (G.time.now - t0 < limit) {
        if (!S.alive()) { why = 'down'; break; }
        if (done()) { why = 'clear'; break; }
        if (G.state.mode !== 'play') { G.advance(H); continue; }
        S.upkeep(!target);
        if (!target || target.alive === false || !S.sees(target)) target = S.nearestSeen(o.range ?? 55);
        else { const near = S.nearestSeen(6); if (near) target = near; }
        S.abilities(target);
        if (o.each && o.each()) { target = null; path = null; continue; }
        if (target) {
          lastSeen = G.time.now;
          const d = target.pos.distanceTo(p.pos);
          if (target.shielded) {
            // an encrypted shield: solve it on the LINK, then make the seconds count
            if (G.time.now - lastDec > 1 && d < 40) { S.turn(S.body(target, tmp), 0.9); G.advance(3 * H); const n = S.wrist('decrypt'); if (n) S.stats.decrypts++; lastDec = G.time.now; continue; }
          }
          S.body(target, aim);
          // lead a little: machines move, bolts and rays are quick
          if (target.vel) aim.addScaledVector(target.vel, 0.05);
          const err = S.turn(aim), size = Math.atan2(target.type === 'aegis' ? 0.6 : target.type === 'drone' ? 0.28 : 0.3, d);
          const w = G.weapons.current;
          fireT -= H;
          if (err < size && w && !w.reloading && w.ammo > 0 && fireT <= 0) { G.input.setVirtual('fire', true); fireT = 0.2; }
          else G.input.setVirtual('fire', false);
          // footwork: strafe, keep a hound off, close on something far, fall back when hurt
          sideT -= H; if (sideT <= 0) { side = -side; sideT = 0.9 + ((S.stats.shots * 37) % 10) / 12; }
          const hurt = p.shield < 25 && p.health < 70;
          if (hurt && retreat <= 0) retreat = 2.2;
          retreat -= H;
          const ax = (target.pos.x - p.pos.x) / d, az = (target.pos.z - p.pos.z) / d;
          let mx = -az * side, mz = ax * side;
          if (d < (target.type === 'hound' ? 5 : target.type === 'aegis' ? 9 : 6) || retreat > 0) { mx -= ax * 1.3; mz -= az * 1.3; }
          else if (d > (o.close ?? 24)) { mx += ax; mz += az; }
          if (hold) { const hx = hold.x - p.pos.x, hz = hold.z - p.pos.z, hd = Math.hypot(hx, hz); if (hd > (o.leash ?? 3)) { mx = hx / hd * 1.5 + mx * 0.4; mz = hz / hd * 1.5 + mz * 0.4; } }
          S.steer(p.pos.x + mx * 3, p.pos.z + mz * 3);
          path = null;
        } else {
          G.input.setVirtual('fire', false);
          if (hold && G.time.now - lastSeen < (o.patience ?? 12)) {
            // wait at the chosen spot, watching the nearest machine's direction
            const f = S.foes(group).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
            if (f) S.turn(S.body(f, tmp), 0.2);
            if (Math.hypot(hold.x - p.pos.x, hold.z - p.pos.z) > 1) S.steer(hold.x, hold.z); else S.release();
          } else {
            // go and find it
            pathT -= H;
            const f = S.foes(group).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
            if (!f) { S.release(); G.advance(4 * H); continue; }
            if (!path || pathT <= 0) { path = G.nav.findPath(p.pos, f.pos, { partial: true, snap: 4 }); k = 1; pathT = 2; }
            const wp = path && path[Math.min(k, path.length - 1)];
            if (wp) { tmp.set(wp.x, wp.y + 1.5, wp.z); S.turn(tmp, 0.3); if (S.steer(wp.x, wp.z) < 0.7 && k < path.length - 1) k++; } else S.release();
          }
        }
        G.advance(H);
      }
      S.release(); for (const off of offs) off();
      const res = { why, t: +(G.time.now - t0).toFixed(1), left: S.foes(group).length, health: Math.round(p.health), shield: Math.round(p.shield), at: S.at() };
      if (res.left) res.where = S.foes(group).map((e) => `${e.type}:${e.state}@${e.pos.x.toFixed(0)},${e.pos.y.toFixed(1)},${e.pos.z.toFixed(0)}`);
      S.note(`fight ${group || 'any'} ${JSON.stringify(res)}`);
      return res;
    },

    // ---- getting about ------------------------------------------------------------------------------------
    /**
     * Walk to a point along the navigation grid. Fights back on the way when `o.fight` is set. Returns true on arrival.
     * o { radius, timeout, sprint, until(), fight, direct (skip the grid) }
     */
    go(to, o = {}) {
      const goal = Array.isArray(to) ? new V(...to) : typeof to === 'string' ? G.world.anchor(to).pos.clone() : to.clone();
      const r = o.radius ?? 0.8, t0 = G.time.now; let path = null, k = 1, repath = 0, best = 1e9, stuck = 0, tries = 0, doorT = 0;
      while (G.time.now - t0 < (o.timeout ?? 60)) {
        if (!S.alive()) { S.release(); return false; }
        if (o.until && o.until()) { S.release(); return true; }
        const d = Math.hypot(goal.x - p.pos.x, goal.z - p.pos.z);
        if (d < r && Math.abs(goal.y - p.pos.y) < 1.6) { S.release(); G.advance(0.1); return true; }
        if (o.fight && S.nearestSeen(30)) { let gone = 0; S.fight(null, { timeout: 40, range: 34, patience: 99, done: () => { gone = S.nearestSeen(34) ? 0 : gone + 1; return gone > 40; } }); path = null; continue; }
        repath -= H;
        if (!o.direct && (!path || repath <= 0)) { path = G.nav.findPath(p.pos, goal, { partial: true, snap: 3 }); k = 1; repath = 4; best = 1e9; }
        const wp = path ? path[Math.min(k, path.length - 1)] : goal;
        if (!o.direct && ++doorT % 12 === 0) { const shut = S.shutDoor(wp); if (shut) { S.release(); S.note(`opens ${shut.id}: ${S.door(shut.id)}`); path = null; continue; } }
        const last = !path || k >= path.length - 1;
        const tx = last && path && !path.partial ? goal : wp;
        tmp.set(tx.x, p.eye.y, tx.z);
        const err = Math.abs(wrap(Math.atan2(-(tx.x - p.pos.x), -(tx.z - p.pos.z)) - p.yaw));
        S.turn(tmp, 0.35);
        const wd = S.steer(tx.x, tx.z, o.sprint && err < 0.3);
        if (!last && wd < 0.55) { k++; best = 1e9; }
        if (wd < best - 0.01) { best = wd; stuck = 0; } else if (++stuck > 45) { G.input.tap('jump'); stuck = 0; best = 1e9; if (++tries > 6) { path = null; tries = 0; } }
        G.advance(H);
      }
      S.release(); S.note(`go to ${goal.x.toFixed(1)},${goal.y.toFixed(1)},${goal.z.toFixed(1)} timed out at ${S.at()}`);
      return false;
    },
    /** A closed door between the player and the next waypoint, within arm's reach. */
    shutDoor(wp) {
      const dx = wp.x - p.pos.x, dz = wp.z - p.pos.z, len = Math.hypot(dx, dz) || 1, reach = Math.min(len + 0.3, 2);
      for (const d of G.world.doors.values()) {
        if (d.isOpen || d.blocked() || Math.abs(d.pos.y - 1.2 - p.pos.y) > 1.6) continue;
        for (let s = 0.2; s < reach; s += 0.2) { const x = p.pos.x + (dx / len) * s, z = p.pos.z + (dz / len) * s; if (x > d.box.min.x - 0.35 && x < d.box.max.x + 0.35 && z > d.box.min.z - 0.35 && z < d.box.max.z + 0.35) return d; }
      }
      return null;
    },
    /** Walk through exact points with no grid (container tops, ladders). */
    trail(points, o = {}) {
      for (const q of points) if (!S.go(q, { radius: 0.45, timeout: 8, direct: true, ...o })) { S.note(`trail stopped before ${q} at ${S.at()}`); return false; }
      return true;
    },
    /** Jump forward at a ledge until standing at least `y` high. */
    climb(x, z, y, tries = 4) {
      for (let i = 0; i < tries; i++) {
        tmp.set(x, p.eye.y, z); for (let n = 0; n < 20; n++) { S.turn(tmp); G.advance(H); }
        G.input.setVirtual('moveF', true); G.advance(0.2); G.input.setVirtual('jump', true);
        for (let n = 0; n < 70 && p.pos.y < y - 0.12; n++) G.advance(H);
        G.input.setVirtual('jump', false); G.advance(0.12); G.input.setVirtual('moveF', false); G.advance(0.35);
        if (p.pos.y > y - 0.2) return true;
        G.input.setVirtual('moveB', true); G.advance(0.25); G.input.setVirtual('moveB', false); G.advance(0.2);
      }
      S.note(`climb to y ${y} failed at ${S.at()}`);
      return false;
    },

    // ---- things in the world --------------------------------------------------------------------------------
    /** Look at something and use it. Returns what the prompt said, or null when it never became the target. */
    use(id, pos, o = {}) {
      const at = Array.isArray(pos) ? new V(...pos) : pos.clone ? pos.clone() : pos;
      let prompt = null;
      for (let i = 0; i < 50; i++) { S.turn(at, 0.7); G.advance(H); const t = G.interact.target; if (t && t.id === id && i > 6) { prompt = t.prompt; break; } }
      const t = G.interact.target;
      if (!t || t.id !== id) { S.note(`use ${id}: target is ${t && t.id}`); return null; }
      if (t.locked) { S.note(`use ${id}: ${t.prompt}`); return 'locked: ' + t.prompt; }
      G.input.tap('interact'); G.advance((t.hold || 0) + (o.wait ?? 0.3));
      return prompt || 'used';
    },
    door(id) { const d = G.world.door(id); if (d.isOpen) { G.advance(0.1); return 'open'; } const r = S.use('door:' + id, d.pos); G.advance({ rollup: 2.3, gate: 2.7 }[d.type] || 0.7); return d.isOpen ? r : null; },
    /** Walk to a puzzle terminal, open it and solve it with real pointer and key events. */
    async terminal(id, stand) {
      if (stand && !S.go(stand, { radius: 0.5 })) return { id, error: 'could not reach it', at: S.at() };
      const h = G.interact.get('terminal:' + id), pos = h && (typeof h.pos === 'function' ? h.pos(h) : h.pos);
      const prompt = S.use('terminal:' + id, pos.pos || pos, { wait: 0.4 });
      for (let i = 0; i < 40 && !G.puzzles.current; i++) G.advance(H);
      if (!G.puzzles.current) return { id, prompt, error: 'no terminal opened' };
      const r = await G.puzzles.debug.solveAll();
      for (let i = 0; i < 60 && G.puzzles.current; i++) { G.advance(0.1); if (G.puzzles.current?.solved && i > 25) G.puzzles.close(); }
      G.advance(0.3);
      return { id, prompt, type: r.type, steps: r.steps, solved: r.solved, flag: !!G.flags.get('terminal.' + id), statuses: r.solved ? undefined : r.statuses };
    },
    terminalPos(id) { return G.world.terminals ? (G.world.terminals.get ? G.world.terminals.get(id) : G.world.terminals[id])?.pos : null; },

    // ---- the guardian --------------------------------------------------------------------------------------
    /** Where to shoot right now: { at: Vector3, what }. */
    bossAim(b) {
      if (b.stage === 1) return { what: 'plate', at: b.shielded ? tmp.set(b.pos.x, b.pos.y + 2.4, b.pos.z) : b.body.point('plate' + b.coupler, tmp) };
      if (b.stage === 2) {
        let live = null, d = 1e9; for (const y of b.pylons.list) if (y.state === 'live') { const k = y.pos.distanceTo(p.pos); aim.set(y.pos.x, y.pos.y + 2.4, y.pos.z); const seen = G.physics.lineOfSight(p.eye, tmp.copy(aim).lerp(p.eye, 1.2 / Math.max(1.3, k))); if (seen && k < d) { d = k; live = y; } }
        if (b.pylons.live) return live ? { what: 'pylon', at: tmp.set(live.pos.x, live.pos.y + 2.4, live.pos.z) } : { what: 'none', at: tmp.set(b.pos.x, b.pos.y + 2.4, b.pos.z) };
        const v = ['radL', 'radR'].map((n) => b.body.bones[n]).filter(Boolean).map((o) => new V().setFromMatrixPosition(o.matrixWorld)).sort((m, n) => m.distanceTo(p.pos) - n.distanceTo(p.pos))[0];
        return { what: 'vent', at: v ? tmp.copy(v) : b.body.point('core', tmp) };
      }
      return { what: 'core', at: b.body.point('core', tmp) };
    },
    /** One stretch of the boss fight: until the stage changes, the step ends, the player goes down or time runs out. */
    boss(o = {}) {
      const t0 = G.time.now, step0 = S.step(), stage0 = G.boss?.active?.stage ?? 0, C = o.center, lane = o.lane ?? 9.05; let way = 1, wayT = 0, fireT = 0, lastDec = -9, lastX = 0, lastZ = 0, still = 0, why = 'timeout';
      const offs = [G.bus.on('weapon:fire', () => S.stats.shots++), G.bus.on('hit:enemy', () => S.stats.hits++), G.bus.on('player:damage', (e) => { S.stats.dmg += e.amount; })];
      const press = (id) => { const had = G.charge.cores; G.input.tap('ability' + id); G.advance(H); if (G.charge.cores < had) { S.stats.abilities[id] = (S.stats.abilities[id] || 0) + 1; S.note(`${id} (${G.charge.cores} cores left)`); return true; } return false; };
      while (G.time.now - t0 < (o.timeout ?? 60)) {
        if (!S.alive()) { why = 'down'; break; }
        if (S.step() !== step0) { why = 'step'; break; }
        if (G.state.mode !== 'play') { G.advance(H); continue; }
        const b = G.boss?.active; if (b && b.stage !== stage0) { why = 'stage'; break; }
        if (!b || b.phase === 'ending') { S.release(); G.advance(4 * H); continue; }
        S.upkeep(b.phase !== 'fight');
        // drones first: they are quick to clear and always see the player
        const drone = S.foes('boss.adds').concat(S.foes()).find((e) => e.type === 'drone' && S.sees(e, 22));
        const T1 = drone ? { what: 'drone', at: S.body(drone, tmp) } : S.bossAim(b), at = T1.at.clone();
        if (p.shield < 5 && p.health < 70 && G.charge.cores > 0) press('Shield');
        if (b.phase === 'fight' && !drone) {
          if (b.shielded && G.time.now - lastDec > 0.8) { S.turn(at, 0.9); G.advance(3 * H); if (S.wrist('decrypt')) S.stats.decrypts++; lastDec = G.time.now; continue; }
          const wantOver = T1.what === 'pylon' || (!b.shielded && b.stage === 3 && G.charge.cores >= 3);
          if (wantOver && !G.abilities.overcharged) { if (G.charge.cores > 0) press('Overcharge'); else { S.wrist('overcharge'); continue; } }
          if (G.charge.cores < 2 && !b.attacks.busy && T1.what !== 'pylon' && !b.staggered && b.stage !== 2) { S.wrist('overcharge'); continue; }
        }
        // aim and fire
        const d = at.distanceTo(p.eye), err = S.turn(at), w = G.weapons.current; fireT -= H;
        const open = b.phase === 'fight' && (T1.what === 'drone' || T1.what === 'pylon' ? (T1.what !== 'pylon' || G.abilities.overcharged) : T1.what !== 'none' && !b.shielded);
        if (open && err < Math.atan2(0.3, d) && w && !w.reloading && w.ammo > 0 && fireT <= 0) { G.input.setVirtual('fire', true); fireT = 0.2; } else G.input.setVirtual('fire', false);
        // circle in the lane between the cover blocks and the pylons; turn round when something is in the way
        wayT -= H; const a = Math.atan2(p.pos.x - C[0], -(p.pos.z - C[2])), moved = Math.hypot(p.pos.x - lastX, p.pos.z - lastZ); lastX = p.pos.x; lastZ = p.pos.z;
        still = moved < 0.02 ? still + 1 : 0; if (still > 24 && wayT <= 0) { way = -way; wayT = 1.2; still = 0; }
        S.steer(C[0] + Math.sin(a + way * 0.32) * lane, C[2] - Math.cos(a + way * 0.32) * lane, false);
        G.advance(H);
      }
      S.release(); for (const off of offs) off();
      const b = G.boss?.active, res = { why, t: +(G.time.now - t0).toFixed(1), stage: b ? b.stage : null, boss: b ? Math.round((b.hp / b.maxHp) * 100) : null, health: Math.round(p.health), shield: Math.round(p.shield), cores: G.charge.cores, at: S.at() };
      S.note(`boss ${JSON.stringify(res)}`);
      return res;
    },
  };
  window.__S = S;
  return cal;
};
