// In-page player for the Meridian Relay playthrough (tools/comms-play.cjs). Injected after campaign-lib's window.__T.
// Plays the way a person does: look input, move keys, jump, fire, reload, medkit, the wrist computer through real key
// events. It never writes to the player, the machines or the flags. Same approach as tools/warehouse-bot.cjs; this one
// also climbs ladders, slips past a sweeping sentry and leaves machines behind the glass alone. Exposes window.__W.
/* eslint-disable no-undef */
module.exports = function bot() {
  const G = window.__ZH, T = window.__T, H = 1 / 60;
  const V = G.player.pos.constructor;
  const wrap = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
  const cal = T.calibrate();
  const p = G.player, eye = new V(), aim = new V(), dir = new V(), tmp = new V();
  const keys = ['moveF', 'moveB', 'moveL', 'moveR', 'sprint', 'crouch', 'fire', 'jump'];
  const W = {
    log: [], stats: { shots: 0, hits: 0, destroyed: 0, decrypts: 0, solved: 0, wrong: 0, medkits: 0, downs: 0, reloads: 0, dmg: 0 },
    note(s) { W.log.push(`${G.time.now.toFixed(1)} ${s}`); },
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
      if (e.alive === false || e.friendly || e.stunT > 100) return false;
      W.body(e, aim); eye.copy(p.eye); if (aim.distanceTo(eye) > range) return false;
      return G.physics.lineOfSight(eye, aim);
    },
    foes(group) { return Array.from(G.enemies.list).filter((e) => e.alive !== false && !e.friendly && !(e.stunT > 100) && (!group || [].concat(group).includes(e.group))); },
    nearestSeen(range) { let b = null, bd = 1e9; for (const e of W.foes()) { const d = e.pos.distanceTo(p.pos); if (d < bd && W.sees(e, range)) { b = e; bd = d; } } return b; },

    /** Look after yourself: medkit when hurt, reload when the magazine is empty. */
    upkeep(quiet) {
      if (p.health < 45 && G.inventory.count('medkit') > 0) { G.input.tap('heal'); G.advance(H); W.stats.medkits++; W.note(`medkit at ${Math.round(p.health)}`); }
      const w = G.weapons.current;
      if (w && !w.reloading && (w.ammo <= 0 || (quiet && w.ammo < w.magSize * 0.6)) && w.reserve !== 0) { G.input.tap('reload'); W.stats.reloads++; }
    },

    /** The wrist: open it, read the problem, type its answer, enter. */
    wrist(kind) {
      W.release();
      G.input.tap('wrist'); G.advance(2 * H);
      const s = G.wrist.current; if (!s) return false;
      if (kind && s.type !== kind) W.note(`wrist opened as ${s.type}, wanted ${kind}`);
      for (let i = 0; i < 60 && G.wrist.current && G.wrist.current.phase !== 'ask'; i++) G.advance(H);
      return W.answerWrist();
    },
    answerWrist() {
      const s = G.wrist.current; if (!s || !s.problem) return false;
      const type = s.type, ans = String(s.problem.answer);
      for (const ch of ans) W.key(ch);
      W.key('Enter');
      let ok = false; const off = G.bus.on('math:answered', (e) => { ok = ok || !!e.correct; });
      for (let i = 0; i < 400 && G.wrist.isOpen; i++) { G.advance(H); if (G.wrist.current?.phase !== 'ask') ok = true; }
      off(); W.stats[ok ? 'solved' : 'wrong']++;
      W.note(`${type} "${s.problem.prompt}" -> ${ans} ${ok ? 'accepted' : 'REFUSED'}`);
      if (G.wrist.isOpen) { G.input.tap('wrist'); G.advance(0.2); }
      return ok;
    },
    key(k) {
      const code = /^\d$/.test(k) ? 'Digit' + k : k === '.' ? 'Period' : k === '-' ? 'Minus' : k === '/' ? 'Slash' : k;
      for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { key: k, code, bubbles: true, cancelable: true }));
    },

    /**
     * Fight until `done()`, the group is offline, the player goes down or time runs out. Aims, fires on target,
     * strafes, decrypts encrypted shields, backs off when hurt, and walks to machines that are out of sight.
     */
    fight(group, o = {}) {
      const t0 = G.time.now, limit = o.timeout ?? 150, done = o.done || (() => W.foes(group).length === 0);
      let target = null, side = 1, sideT = 0, pathT = 0, path = null, k = 0, fireT = 0, lastDec = -99, lastSeen = G.time.now, retreat = 0;
      const offs = [G.bus.on('weapon:fire', () => W.stats.shots++), G.bus.on('hit:enemy', (e) => { W.stats.hits++; if (e.destroyed) W.stats.destroyed++; }), G.bus.on('player:damage', (e) => { W.stats.dmg += e.amount; })];
      const hold = o.hold ? new V(...o.hold) : null;             // a place to fight from (cover), as a person would pick
      let why = 'timeout';
      while (G.time.now - t0 < limit) {
        if (!W.alive()) { why = 'down'; break; }
        if (done()) { why = 'clear'; break; }
        if (G.state.mode !== 'play') { G.advance(H); continue; }
        W.upkeep(!target);
        if (!target || target.alive === false || !W.sees(target)) target = W.nearestSeen(o.range ?? 55);
        else { const near = W.nearestSeen(6); if (near) target = near; }
        if (target) {
          lastSeen = G.time.now;
          const d = target.pos.distanceTo(p.pos);
          if (target.shielded) {
            // an encrypted shield: solve it on the LINK, then make the seconds count
            if (G.time.now - lastDec > 1 && d < 40) { W.turn(W.body(target, tmp), 0.9); G.advance(3 * H); const n = W.wrist('decrypt'); if (n) W.stats.decrypts++; lastDec = G.time.now; continue; }
          }
          W.body(target, aim);
          // lead a little: machines move, bolts and rays are quick
          if (target.vel) aim.addScaledVector(target.vel, 0.05);
          const err = W.turn(aim), size = Math.atan2(target.type === 'aegis' ? 0.6 : target.type === 'drone' ? 0.28 : 0.3, d);
          const w = G.weapons.current;
          fireT -= H;
          if (err < size && w && !w.reloading && w.ammo > 0 && fireT <= 0) { G.input.setVirtual('fire', true); fireT = 0.2; }
          else G.input.setVirtual('fire', false);
          // footwork: strafe, keep a hound off, close on something far, fall back when hurt
          sideT -= H; if (sideT <= 0) { side = -side; sideT = 0.9 + ((W.stats.shots * 37) % 10) / 12; }
          const hurt = p.shield < 25 && p.health < 70;
          if (hurt && retreat <= 0) retreat = 2.2;
          retreat -= H;
          const ax = (target.pos.x - p.pos.x) / d, az = (target.pos.z - p.pos.z) / d;
          let mx = -az * side, mz = ax * side;
          if (d < (target.type === 'hound' ? 5 : target.type === 'aegis' ? 9 : 6) || retreat > 0) { mx -= ax * 1.3; mz -= az * 1.3; }
          else if (d > (o.close ?? 24)) { mx += ax; mz += az; }
          if (hold) { const hx = hold.x - p.pos.x, hz = hold.z - p.pos.z, hd = Math.hypot(hx, hz); if (hd > (o.leash ?? 3)) { mx = hx / hd * 1.5 + mx * 0.4; mz = hz / hd * 1.5 + mz * 0.4; } }
          W.steer(p.pos.x + mx * 3, p.pos.z + mz * 3);
          path = null;
        } else {
          G.input.setVirtual('fire', false);
          if (hold && G.time.now - lastSeen < (o.patience ?? 12)) {
            // wait at the chosen spot, watching the nearest machine's direction
            const f = W.foes(group).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
            if (f) W.turn(W.body(f, tmp), 0.2);
            if (Math.hypot(hold.x - p.pos.x, hold.z - p.pos.z) > 1) W.steer(hold.x, hold.z); else W.release();
          } else {
            // go and find it
            pathT -= H;
            const f = W.foes(group).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
            if (!f) { W.release(); G.advance(4 * H); continue; }
            if (!path || pathT <= 0) { path = G.nav.findPath(p.pos, f.pos, { partial: true, snap: 4 }); k = 1; pathT = 2; }
            const wp = path && path[Math.min(k, path.length - 1)];
            if (wp) { tmp.set(wp.x, wp.y + 1.5, wp.z); W.turn(tmp, 0.3); if (W.steer(wp.x, wp.z) < 0.7 && k < path.length - 1) k++; } else W.release();
          }
        }
        G.advance(H);
      }
      W.release(); for (const off of offs) off();
      const res = { why, t: +(G.time.now - t0).toFixed(1), left: W.foes(group).length, health: Math.round(p.health), shield: Math.round(p.shield), at: W.at() };
      if (res.left) res.where = W.foes(group).map((e) => `${e.type}:${e.state}@${e.pos.x.toFixed(0)},${e.pos.y.toFixed(1)},${e.pos.z.toFixed(0)}`);
      W.note(`fight ${group || 'any'} ${JSON.stringify(res)}`);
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
        if (!W.alive()) { W.release(); return false; }
        if (o.until && o.until()) { W.release(); return true; }
        const d = Math.hypot(goal.x - p.pos.x, goal.z - p.pos.z);
        if (d < r && Math.abs(goal.y - p.pos.y) < 1.6) { W.release(); G.advance(0.1); return true; }
        if (o.fight && W.nearestSeen(30)) { let gone = 0; W.fight(null, { timeout: 40, range: 34, patience: 99, done: () => { gone = W.nearestSeen(34) ? 0 : gone + 1; return gone > 40; } }); path = null; continue; }
        repath -= H;
        if (!o.direct && (!path || repath <= 0)) { path = G.nav.findPath(p.pos, goal, { partial: true, snap: 3 }); k = 1; repath = 4; best = 1e9; }
        const wp = path ? path[Math.min(k, path.length - 1)] : goal;
        if (!o.direct && ++doorT % 12 === 0) { const shut = W.shutDoor(wp); if (shut) { W.release(); W.note(`opens ${shut.id}: ${W.door(shut.id)}`); path = null; continue; } }
        const last = !path || k >= path.length - 1;
        const tx = last && path && !path.partial ? goal : wp;
        tmp.set(tx.x, p.eye.y, tx.z);
        const err = Math.abs(wrap(Math.atan2(-(tx.x - p.pos.x), -(tx.z - p.pos.z)) - p.yaw));
        W.turn(tmp, 0.35);
        const wd = W.steer(tx.x, tx.z, o.sprint && err < 0.3);
        if (!last && wd < 0.55) { k++; best = 1e9; }
        if (wd < best - 0.01) { best = wd; stuck = 0; } else if (++stuck > 45) { G.input.tap('jump'); stuck = 0; best = 1e9; if (++tries > 6) { path = null; tries = 0; } }
        G.advance(H);
      }
      W.release(); W.note(`go to ${goal.x.toFixed(1)},${goal.y.toFixed(1)},${goal.z.toFixed(1)} timed out at ${W.at()}`);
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
      for (const q of points) if (!W.go(q, { radius: 0.45, timeout: 8, direct: true, ...o })) { W.note(`trail stopped before ${q} at ${W.at()}`); return false; }
      return true;
    },
    /** Jump forward at a ledge until standing at least `y` high. */
    climb(x, z, y, tries = 4) {
      for (let i = 0; i < tries; i++) {
        tmp.set(x, p.eye.y, z); for (let n = 0; n < 20; n++) { W.turn(tmp); G.advance(H); }
        G.input.setVirtual('moveF', true); G.advance(0.2); G.input.setVirtual('jump', true);
        for (let n = 0; n < 70 && p.pos.y < y - 0.12; n++) G.advance(H);
        G.input.setVirtual('jump', false); G.advance(0.12); G.input.setVirtual('moveF', false); G.advance(0.35);
        if (p.pos.y > y - 0.2) return true;
        G.input.setVirtual('moveB', true); G.advance(0.25); G.input.setVirtual('moveB', false); G.advance(0.2);
      }
      W.note(`climb to y ${y} failed at ${W.at()}`);
      return false;
    },

    // ---- things in the world --------------------------------------------------------------------------------
    /** Look at something and use it. Returns what the prompt said, or null when it never became the target. */
    use(id, pos, o = {}) {
      const at = Array.isArray(pos) ? new V(...pos) : pos.clone ? pos.clone() : pos;
      let prompt = null;
      for (let i = 0; i < 50; i++) { W.turn(at, 0.7); G.advance(H); const t = G.interact.target; if (t && t.id === id && i > 6) { prompt = t.prompt; break; } }
      const t = G.interact.target;
      if (!t || t.id !== id) { W.note(`use ${id}: target is ${t && t.id}`); return null; }
      if (t.locked) { W.note(`use ${id}: ${t.prompt}`); return 'locked: ' + t.prompt; }
      G.input.tap('interact'); G.advance((t.hold || 0) + (o.wait ?? 0.3));
      return prompt || 'used';
    },
    door(id) { const d = G.world.door(id); if (d.isOpen) { G.advance(0.1); return 'open'; } const r = W.use('door:' + id, d.pos); G.advance({ rollup: 2.3, gate: 2.7 }[d.type] || 0.7); return d.isOpen ? r : null; },
    terminalPos(id) { return G.world.terminals ? (G.world.terminals.get ? G.world.terminals.get(id) : G.world.terminals[id])?.pos : null; },
  };
  /** Ladder: walk into it and hold forward until `y`. */
  W.ladder = (x, z, y) => {
    tmp.set(x, p.eye.y, z); for (let n = 0; n < 30; n++) { W.turn(tmp); G.advance(H); }
    G.input.setVirtual('moveF', true);
    let n = 0; for (; n < 1500 && p.pos.y < y - 0.1; n++) G.advance(H);
    G.advance(0.35); G.input.setVirtual('moveF', false); G.advance(0.3);
    W.note(`ladder to y ${p.pos.y.toFixed(1)} in ${(n * H).toFixed(1)} s`);
    return p.pos.y > y - 0.3;
  };
  /** Back down a ladder whose rungs face south: step off the platform edge onto it, then back down to `y`. */
  W.descend = (x, z, y) => {
    if (!W.go([x, p.pos.y, z - 1.2], { radius: 0.3, timeout: 10, direct: true })) return false;
    const top = p.pos.y; tmp.set(x, p.eye.y, z + 12); for (let n = 0; n < 30; n++) { W.turn(tmp); G.advance(H); }
    G.input.setVirtual('moveF', true); for (let n = 0; n < 120 && p.pos.y > top - 0.15; n++) G.advance(H);
    G.input.setVirtual('moveF', false); G.advance(0.2);
    tmp.set(x, p.eye.y, z - 12); for (let n = 0; n < 30; n++) { tmp.y = p.eye.y; W.turn(tmp); G.advance(H); }
    G.input.setVirtual('moveB', true); for (let n = 0; n < 1500 && p.pos.y > y + 0.1; n++) G.advance(H);
    G.input.setVirtual('moveB', false); G.advance(0.3);
    W.note(`down to y ${p.pos.y.toFixed(1)}`); return p.pos.y < y + 0.3;
  };
  /** Stand still in the open until the machines take the player down. Returns seconds, or null when they did not. */
  W.soak = (limit) => { const t0 = G.time.now; while (G.time.now - t0 < limit) { if (!W.alive()) return +(G.time.now - t0).toFixed(1); G.advance(H * 2); } return null; };
  /** A sealed cache: every problem in turn, typed on the LINK, until the wrist computer closes by itself. */
  W.lockbox = (id, pos) => {
    const used = W.use('cache:' + id, pos, { wait: 0.1 }), solved = [];
    for (let n = 0; n < 1200 && (G.wrist.isOpen || n < 20); n++) {
      const s = G.wrist.current;
      if (s && s.phase === 'ask' && s.problem) { const ans = String(s.problem.answer); solved.push(`${s.problem.prompt} ${ans}`); for (const ch of ans) W.key(ch); W.key('Enter'); for (let i = 0; i < 30 && G.wrist.current?.phase === 'ask'; i++) G.advance(H); }
      G.advance(H);
    }
    G.advance(0.8); W.stats.solved += solved.length; W.note(`cache ${id}: ${solved.join(' | ')}`);
    return { used, solved: solved.length, open: !!G.flags.get('cache.' + id) };
  };
  /** Walk to a drop of this kind (weapons and medkits do not fly to the player). Returns true once it is gone from the floor. */
  W.grab = (kind, reach = 6) => {
    const find = () => G.pickups.list.find((x) => x.kind === kind && x.pos.distanceTo(p.pos) < reach);
    G.advance(1.6); const it = find(); if (!it) { W.note(`grab ${kind}: none on the floor`); return false; }
    const at = it.pos.clone(); W.go(at, { radius: 0.35, timeout: 12, until: () => !G.pickups.list.includes(it) }); G.advance(0.3);
    const got = !G.pickups.list.includes(it); if (!got) W.note(`grab ${kind}: still at ${at.x.toFixed(1)},${at.y.toFixed(1)},${at.z.toFixed(1)}, player ${W.at()}`); return got;
  };
  /** Read a log: open it and close it again. */
  W.read = (id, pos) => { const used = W.use('log:' + id, pos, { wait: 0.2 }), mode = G.state.mode; if (G.state.mode !== 'play') { W.key('Escape'); G.advance(0.2); if (G.state.mode !== 'play') G.setMode('play'); G.advance(0.2); } return { used, mode, read: !!G.flags.get('log.' + id) }; };
  /** Let a camera move play out. */
  W.watch = (limit = 20) => { let t = 0; while (G.state.mode === 'cutscene' && t < limit) { G.advance(0.1); t += 0.1; } return +t.toFixed(1); };
  window.__W = W;
  return cal;
};
