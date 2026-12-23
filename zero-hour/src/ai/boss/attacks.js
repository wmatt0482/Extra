// WARDEN PRIME: its five attacks. Every one runs the same way: a wind-up the player can read (a pose, a marker on
// the floor and a rising sound), an aim that stops following before the strike, the strike, then a recovery in which
// nothing else happens. All of them are avoided on foot, and shots and the beam stop at cover.
//   volley   a lane to the player, then a burst of slow bolts down it
//   lob      charges on high arcs; a circle on the floor marks where each one lands
//   stomp    only against someone standing close; a ring that can be left or jumped
//   sectors  half of the hall's floor charges up, then arcs
//   sweep    a beam that crosses a marked wedge once
import * as THREE from 'three';
import { ATTACK, MIN_WINDUP } from './tuning.js';
import { clamp, angleDelta } from '../../core/util.js';

const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _v = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const bearing = (ax, az, bx, bz) => Math.atan2(-(bx - ax), -(bz - az));
const TAU = Math.PI * 2;

/** @param {object} B the fight's shared state (see fight.js) */
export function createAttacks(B) {
  const { G, markers, body } = B;
  const aim = new THREE.Vector3();
  let cur = null;

  const say = (name, o) => G.audio?.play?.(name, o);
  function announce(a, duration) {
    G.bus.emit('enemy:windup', { enemy: B.machine, type: 'warden', pos: B.pos, kind: a.kind, duration });
    G.bus.emit('boss:attack', { kind: a.kind, phase: 'windup', duration, pos: B.pos });
  }
  const strikeEvt = (a) => G.bus.emit('boss:attack', { kind: a.kind, phase: 'strike', duration: 0, pos: B.pos });
  /** Follow the player with a lag while the aim is still free. */
  /** Seconds of warning: scaled by the difficulty, never under MIN_WINDUP. */
  const windup = (kind) => Math.max(MIN_WINDUP, ATTACK[kind].windup * B.D.windup);
  /** Share of the wind-up during which the aim still follows. The sweep covers the most ground, so it commits early. */
  const lockAt = (a) => Math.min(B.D.settle, ATTACK[a.kind]?.lock ?? 1);
  function track(a, dt, k) { if (a.t < a.W * lockAt(a) || a.first) { B.chest(_p); if (a.first) { aim.copy(_p); a.first = false; } else aim.lerp(_p, 1 - Math.exp(-k * dt)); } }
  const laneLength = (o, yaw) => { _d.set(-Math.sin(yaw), 0, -Math.cos(yaw)); _v.set(o.x, B.floor + 0.6, o.z); const h = G.physics?.raycast?.(_v, _d, B.radius * 2 + 4); return h ? Math.max(2, h.distance) : B.radius * 2; };

  const KINDS = {
    volley: {
      begin(a) {
        const n = B.D.lanes[B.stage]; a.W = windup('volley'); a.lanes = []; a.first = true; a.shots = B.D.volley; a.off = [];
        body.point('volley', _o); B.chest(_p); const yaw = bearing(_o.x, _o.z, _p.x, _p.z);
        for (let i = 0; i < n; i++) { a.off.push((i - (n - 1) / 2) * ATTACK.volley.fan); a.lanes.push(markers.lane(_o.x, B.floor, _o.z, yaw + a.off[i], ATTACK.volley.width, 6, ATTACK.volley.color)); }
        say('rob_aegis_windup', { pos: B.pos, follow: B.machine, pitch: 0.8 / B.D.windup, volume: 1.2 });
      },
      wind(a, dt) {
        track(a, dt, 7); body.point('volley', _o);
        const yaw = bearing(_o.x, _o.z, aim.x, aim.z), p = a.t / a.W;
        a.lanes.forEach((m, i) => { markers.aimLane(m, _o.x, B.floor, _o.z, yaw + a.off[i], laneLength(_o, yaw + a.off[i])); m.prog(p); });
        // two aiming lines from the barrels: thin and amber while it follows, solid red once it has locked
        const locked = p > lockAt(a); _d.subVectors(aim, _o).normalize(); const h = G.physics?.raycast?.(_o, _d, 60);
        G.vfx?.streak?.(_o, _q.copy(_o).addScaledVector(_d, h ? h.distance : 60), locked ? 0xff2a1a : 0xffb020, locked ? 0.035 : 0.014);
        if (locked && !a.locked) { a.locked = true; say('term_ok', { pos: _o, pitch: 0.7, volume: 0.7 }); }
      },
      strike(a, dt) {
        if (!a.shotN) { a.shotN = 0; a.shotT = 0; a.lanes.forEach((m) => m.prog(1)); }
        a.shotT -= dt;
        while (a.shotT <= 0 && a.shotN < a.shots) {
          a.shotT += ATTACK.volley.gap; body.recoil(a.shotN % 4);
          for (const off of a.off) {
            body.point('volley', _o, a.shotN); _d.subVectors(aim, _o);
            if (off) _d.applyAxisAngle(UP, off);
            const side = ((a.shotN % 4) - 1.5) * 0.3; _d.normalize(); _q.set(-_d.z, 0, _d.x).normalize();      // the burst walks across the lane, never out of it
            const len = Math.max(4, Math.hypot(aim.x - _o.x, aim.z - _o.z)); _v.copy(_d).multiplyScalar(len).addScaledVector(_q, side).normalize();
            G.vfx?.muzzle?.(_o, _v, ATTACK.volley.color, 1.5);
            G.projectiles?.spawn?.({ pos: _o, vel: _v.multiplyScalar(ATTACK.volley.speed), owner: 'enemy', damage: ATTACK.volley.dmg * B.D.dmg, radius: ATTACK.volley.radius, color: ATTACK.volley.color, life: 3.2, from: B.machine, weapon: 'warden', trail: 1.5 });
          }
          say('rob_aegis_fire', { pos: _o, pitch: 1.25, volume: 0.75 }); a.shotN++;
          if (a.shotN === 1) G.gfx?.shake?.(0.12);
        }
        return a.shotN >= a.shots && a.shotT < ATTACK.volley.gap - 0.12;
      },
      end(a) { for (const m of a.lanes) m.drop(0.5); },
    },

    lob: {
      begin(a) { a.W = windup('lob'); a.first = true; a.n = B.D.lobs[B.stage]; a.i = 0; a.gapT = 0; a.air = []; say('rob_aegis_servo', { pos: B.pos, follow: B.machine, pitch: 0.7 }); say('rob_aegis_windup', { pos: B.pos, follow: B.machine, pitch: 1.1, volume: 0.9, delay: 0.15 }); },
      wind(a, dt) { track(a, dt, 6); },
      strike(a, dt) {
        a.gapT -= dt;
        const T = ATTACK.lob.flight * Math.max(1, B.D.windup), g = 15;
        while (a.gapT <= 0 && a.i < a.n) {
          a.gapT += ATTACK.lob.gap;
          // the first falls where the player stands, the rest around the way they are heading
          const P = B.player(); _p.copy(P.pos);
          if (a.i) { const ang = B.rnd() * TAU, r = 1.4 + B.rnd() * 2.8; _p.x += P.vel.x * 0.55 + Math.cos(ang) * r; _p.z += P.vel.z * 0.55 + Math.sin(ang) * r; }
          const gy = G.physics?.groundAt?.(_p.x, _p.z, _p.y + 0.8, 14)?.y ?? B.floor;
          body.point('lob', _o, a.i); body.recoil(4 + (a.i % 2));
          _v.set((_p.x - _o.x) / T, (gy - _o.y + 0.5 * g * T * T) / T, (_p.z - _o.z) / T);
          G.projectiles?.spawn?.({ pos: _o, vel: _v, owner: 'enemy', damage: 0, radius: 0.24, color: ATTACK.lob.color, life: T + 1.5, gravity: g, splash: { radius: ATTACK.lob.splash, damage: ATTACK.lob.dmg * B.D.dmg }, from: B.machine, weapon: 'warden', trail: 1.8 });
          G.vfx?.muzzle?.(_o, UP, ATTACK.lob.color, 2); G.vfx?.smoke?.(_o, { count: 2, size: 0.7, life: 1.2 });
          say('rob_aegis_fire', { pos: _o, pitch: 0.8, volume: 0.9 });
          B.falling.push({ m: markers.circle(_p.x, gy, _p.z, ATTACK.lob.splash, ATTACK.lob.color), t: 0, T });
          a.i++;
        }
        return a.i >= a.n && a.gapT < 0.05;
      },
    },

    stomp: {
      begin(a) { a.W = windup('stomp'); a.m = markers.circle(B.pos.x, B.floor, B.pos.z, ATTACK.stomp.radius, ATTACK.stomp.color); a.first = true; say('rob_aegis_servo', { pos: B.pos, follow: B.machine, pitch: 0.6, volume: 1.2 }); say('rob_aegis_windup', { pos: B.pos, follow: B.machine, pitch: 0.65, volume: 1 }); },
      wind(a, dt) { track(a, dt, 4); a.m.prog(a.t / a.W); a.m.at(B.pos.x, B.floor, B.pos.z); },
      strike(a) {
        a.m.land(0.4); a.m = null;
        body.point('stomp', _o); _o.y = B.floor + 0.1;
        G.vfx?.shockwave?.(_o, ATTACK.stomp.radius, ATTACK.stomp.color); G.vfx?.debris?.(_o, 14, 'concrete'); G.vfx?.smoke?.(_o, { count: 8, size: 1.2, spread: 2.4, color: [0.35, 0.33, 0.31], alpha: 0.35 });
        say('explosion_large', { pos: _o, pitch: 0.75, volume: 0.9 }); say('rob_aegis_step', { pos: _o, pitch: 0.6, volume: 1.4 });
        const P = B.player(), d = Math.hypot(P.pos.x - B.pos.x, P.pos.z - B.pos.z);
        G.gfx?.shake?.(clamp(0.85 - d * 0.04, 0.15, 0.8));
        if (d < ATTACK.stomp.radius && P.pos.y > B.floor - 0.5 && P.pos.y < B.floor + ATTACK.stomp.clear) B.hurt(ATTACK.stomp.dmg, 'splash');
        return true;
      },
      end(a) { a.m?.drop(); },
    },

    sectors: {
      begin(a) {
        a.pass = 0; a.passes = B.D.sectorPasses; a.parity = B.rnd() < 0.5 ? 0 : 1; a.W = windup('sectors');
        a.m = markers.sectors(B.center.x, B.floor, B.center.z, 0, B.radius, ATTACK.sectors.inner, ATTACK.sectors.color); a.first = true; a.arcT = 0;
        const s = sectorOf(); if (s >= 0) a.parity = s % 2;                    // it always asks the player to move once
        say('em_transformer', { pos: B.center, volume: 1.2 }); say('rob_aegis_windup', { pos: B.center, pitch: 0.5 / B.D.windup, volume: 1.2 }); say('wpn_lance_charge', { pos: B.center, pitch: 0.5, volume: 0.9 });
      },
      wind(a, dt) {
        track(a, dt, 3); const p = Math.min(0.999, a.t / a.W);
        for (let i = 0; i < 8; i++) a.m.u.uSec.value[i] = i % 2 === a.parity ? 0.02 + 0.979 * p : 0;
        a.arcT -= dt; if (a.arcT <= 0 && p > 0.35) { a.arcT = 0.3 - 0.22 * p; crackle(a, 0.25 + 0.5 * p); }
      },
      strike(a, dt) {
        if (a.live === undefined) {
          a.live = 0; a.tickT = 0; a.m.u.uFlash.value = 0.8;
          for (let i = 0; i < 8; i++) a.m.u.uSec.value[i] = i % 2 === a.parity ? 1.5 : 0;
          say('abl_nova', { pos: B.center, pitch: 0.62, volume: 1 }); say('sparks', { pos: B.center, volume: 1.2 }); G.gfx?.shake?.(0.3); strikeEvt(a);
        }
        a.live += dt; a.tickT -= dt; a.arcT -= dt;
        if (a.arcT <= 0) { a.arcT = 0.045; crackle(a, 1.5); }
        if (a.tickT <= 0) {
          const P = B.player();
          if (P.pos.y < B.floor + 0.35 && P.pos.y > B.floor - 0.5) { const s = sectorOf(); if (s >= 0 && s % 2 === a.parity) { B.hurt(ATTACK.sectors.dmg, 'arc'); a.tickT = ATTACK.sectors.tick; } }
        }
        if (a.live < ATTACK.sectors.hold) return false;
        if (++a.pass < a.passes) {                                             // the other half follows
          a.parity ^= 1; a.live = undefined; a.t = 0; a.W = ATTACK.sectors.windup * B.D.windup * 0.8; a.phase = 'wind';
          for (let i = 0; i < 8; i++) a.m.u.uSec.value[i] = 0;
          say('wpn_lance_charge', { pos: B.center, pitch: 0.55, volume: 0.8 });
          announce(a, a.W); return false;
        }
        return true;
      },
      end(a) { a.m.drop(0.3); },
    },

    sweep: {
      begin(a) {
        a.W = windup('sweep'); a.first = true; a.arc = B.D.sweepArc; a.T = B.D.sweepTime; a.side = B.rnd() < 0.5 ? -1 : 1; a.pass = 0;
        B.chest(_p); a.yaw = bearing(B.pos.x, B.pos.z, _p.x, _p.z);
        a.m = markers.wedge(B.pos.x, B.floor, B.pos.z, a.yaw, a.arc, B.radius * 1.9, 1.6, ATTACK.sweep.color, a.side);
        say('wpn_lance_charge', { pos: B.pos, pitch: 0.62 / B.D.windup, volume: 1.2 }); say('rob_aegis_windup', { pos: B.pos, follow: B.machine, pitch: 0.75, volume: 1 });
      },
      wind(a, dt) {
        track(a, dt, 6); const p = a.t / a.W;
        if (p < lockAt(a)) a.yaw = bearing(B.pos.x, B.pos.z, aim.x, aim.z);
        a.m.at(B.pos.x, B.floor, B.pos.z, a.yaw).prog(p);
        // a hairline shows the edge the beam starts from
        beamAt(a, a.yaw - a.side * a.arc); G.vfx?.streak?.(_o, _q, p > lockAt(a) ? 0xff3a2a : 0xffa030, 0.012 + 0.03 * p); G.vfx?.glow?.(_o, 0xff5a3a, 0.3 + 1.2 * p, 1.5);
        aimAlong(a, a.yaw - a.side * a.arc);
      },
      strike(a, dt) {
        if (a.s === undefined) { a.s = 0; a.hit = false; strikeEvt(a); a.m.u.uFlash.value = 0.5; say('wpn_lance_fire', { pos: B.pos, pitch: 0.6, volume: 1 }); a.loop = G.audio?.loop?.('em_transformer', { pos: B.pos, volume: 1.4, pitch: 1.6 }); }
        a.s = Math.min(1, a.s + dt / a.T);
        const e = a.s * a.s * (3 - 2 * a.s), yaw = a.yaw - a.side * a.arc * (1 - 2 * e); a.m.u.uSwept.value = Math.max(0.002, e);
        aimAlong(a, yaw); const len = beamAt(a, yaw), v = G.vfx;
        v?.streak?.(_o, _q, 0xffffff, 0.09); v?.streak?.(_o, _q, 0xff4a30, 0.26); v?.streak?.(_o, _q, 0xff2a1a, 0.6); v?.glow?.(_o, 0xff6a4a, 1.7, 2); v?.glow?.(_q, 0xff6a4a, 1.5, 2);
        a.sparkT = (a.sparkT ?? 0) - dt; if (a.sparkT <= 0) { a.sparkT = 0.05; v?.sparks?.(_q, UP, 5); if (a.burn !== false) v?.decal?.(_q, UP, 'scorch', { size: 0.5, heat: 1, color: 0xff4a30, life: 8 }); }
        G.gfx?.shake?.(0.05);
        // the beam leaves the outstretched arm, not the middle of the wedge: only marked ground counts
        const at = B.player().pos, marked = Math.abs(angleDelta(a.yaw, bearing(B.pos.x, B.pos.z, at.x, at.z))) < a.arc + 0.05;
        if (!a.hit && marked) {
          const P = B.player(), dx = P.pos.x - _o.x, dz = P.pos.z - _o.z, dist = Math.hypot(dx, dz), da = angleDelta(yaw, Math.atan2(-dx, -dz));
          if (Math.abs(da) < Math.PI / 2 && Math.abs(Math.sin(da)) * dist < ATTACK.sweep.width + 0.35 && dist < len + 1.2) {
            B.chest(_p); if (G.physics?.lineOfSight?.(_o, _p) ?? true) { a.hit = true; B.hurt(ATTACK.sweep.dmg, 'energy'); }
          }
        }
        return a.s >= 1;
      },
      end(a) { a.m.drop(0.3); a.loop?.stop?.(0.15); },
    },
  };

  /** Beam from the emitter along `yaw`, pitched through the height the aim settled at. Leaves the ends in _o and _q. */
  function beamAt(a, yaw) {
    body.point('sweep', _o);
    const far = Math.max(3, Math.hypot(aim.x - _o.x, aim.z - _o.z)), drop = (aim.y - _o.y) / far;
    _d.set(-Math.sin(yaw), clamp(drop, -0.6, 0.5), -Math.cos(yaw)).normalize();
    const h = G.physics?.raycast?.(_o, _d, B.radius * 2 + 6), len = h ? h.distance : B.radius * 2 + 6;
    _q.copy(_o).addScaledVector(_d, len); return len;
  }
  function aimAlong(a, yaw) { a.point ||= new THREE.Vector3(); const d = Math.max(4, Math.hypot(aim.x - B.pos.x, aim.z - B.pos.z)); a.point.set(B.pos.x - Math.sin(yaw) * d, aim.y, B.pos.z - Math.cos(yaw) * d); }
  /** Which floor sector the player stands in (clockwise from north), or -1 outside them. */
  function sectorOf() {
    const P = B.player(), dx = P.pos.x - B.center.x, dz = P.pos.z - B.center.z, r = Math.hypot(dx, dz);
    if (r < ATTACK.sectors.inner || r > B.radius) return -1;
    return Math.floor((((Math.atan2(dx, -dz) / TAU) % 1) + 1) % 1 * 8) % 8;
  }
  function crackle(a, high) {
    const k = (Math.floor(B.rnd() * 4) * 2 + a.parity + B.rnd()) / 8 * TAU, r = 3 + B.rnd() * (B.radius - 4), y = B.floor + 0.06;
    _p.set(B.center.x + Math.sin(k) * r, y, B.center.z - Math.cos(k) * r); const k2 = k + (B.rnd() - 0.5) * 0.35, r2 = r + (B.rnd() - 0.5) * 3;
    _q.set(B.center.x + Math.sin(k2) * r2, y + B.rnd() * high, B.center.z - Math.cos(k2) * r2);
    G.vfx?.arc?.(_p, _q, 0xc8c0ff, { life: 0.16, width: 0.035, jitter: 0.5 });
  }

  const api = {
    /** The attack in progress: { kind, phase: 'wind'|'strike'|'recover', t, W } or null. */
    lockAt, get current() { return cur; },
    get busy() { return !!cur; },
    /** World point the weapons are on, or null when nothing is being aimed. */
    get aim() { return cur ? cur.point || aim : null; },
    /** Wind-up progress 0..1 (1 while striking). */
    get progress() { return !cur ? 0 : cur.phase === 'wind' ? Math.min(1, cur.t / cur.W) : cur.phase === 'strike' ? 1 : Math.max(0, 1 - cur.t / cur.R); },
    begin(kind) {
      if (cur) api.cancel();
      cur = { kind, phase: 'wind', t: 0, W: 1, R: ATTACK[kind].recover * Math.max(0.8, B.D.rest) };
      KINDS[kind].begin(cur); body.setAction(kind); announce(cur, cur.W);
      return cur;
    },
    update(dt) {
      if (!cur) return;
      const a = cur, K = KINDS[a.kind];
      a.t += dt;
      if (a.phase === 'wind') { K.wind?.(a, dt); if (a.t >= a.W) { a.phase = 'strike'; a.t = 0; if (a.kind !== 'sectors' && a.kind !== 'sweep') strikeEvt(a); } }
      else if (a.phase === 'strike') { if (K.strike(a, dt)) { a.phase = 'recover'; a.t = 0; K.end?.(a); } }
      else if (a.t >= a.R) { cur = null; body.setAction(null); }
      if (cur) body.setProgress(api.progress, cur.phase); else body.setProgress(0, null);
    },
    /** Call the attack off: markers fade, nothing lands. */
    cancel() { if (!cur) return; const a = cur; cur = null; if (a.phase !== 'recover') KINDS[a.kind].end?.(a); body.setAction(null); body.setProgress(0, null); },
    sectorOf,
  };
  return api;
}
