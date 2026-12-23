// Movement motor for the first-person controller. A "floating capsule": the collision body hovers one step
// height above the feet and a fan of ground rays carries the feet, so stairs and kerbs are walked without
// jitter, slopes are followed exactly and walls only ever push sideways. Everything goes through the public
// G.physics API (resolveCapsule, raycast, overlapSphere).
//   const motor = createMotor(G, hooks);  motor.update(dt, input);  motor.state.pos ...
// input: { mx, my, yaw, pitch, jumpPressed, jumpHeld, sprint, crouch, crouchPressed, speedMul }
import * as THREE from 'three';
import { normalizeLadder } from './ladders.js';

export const MOVE = {
  radius: 0.35, height: 1.8, crouchHeight: 1.1, eyeBelowTop: 0.15,
  walk: 4.6, sprint: 7.4, crouch: 2.4,
  accel: 12, friction: 9, stopSpeed: 2.4, airAccel: 2.6,
  gravity: 22, fallMul: 1.2, lowJumpMul: 2.6, jumpApex: 1.15, terminal: 46,
  coyote: 0.12, jumpBuffer: 0.14,
  stepHeight: 0.4, snapDown: 0.42, airLift: 0.12, probeRing: 0.2, walkableY: 0.7,
  crouchTime: 0.16,
  mantleMin: 0.3, mantleMax: 2.1, mantleReach: 0.62, mantleFromGround: 0.95,
  slideSpeed: 9.4, slideTime: 1.0, slideDecel: 3.6, slideMin: 3.6, slideCooldown: 0.35,
  ladderSpeed: 3.1,
};
MOVE.jumpSpeed = Math.sqrt(2 * MOVE.gravity * MOVE.jumpApex);

const RING = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7071, 0.7071], [-0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, -0.7071]];
const DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => t * t * (3 - 2 * t);

/**
 * Create the movement motor.
 * @param {object} G game context (uses G.physics and G.world.ladders)
 * @param {{ jump?:Function, land?:Function, mantle?:Function, slide?:Function, ladder?:Function, fellOut?:Function }} hooks
 */
export function createMotor(G, hooks = {}) {
  const R = MOVE.radius;
  const pos = new THREE.Vector3(), vel = new THREE.Vector3();
  const s = {
    pos, vel,
    mode: 'walk',              // 'walk' | 'mantle' | 'ladder'
    grounded: false, surface: 'concrete', groundNormal: new THREE.Vector3(0, 1, 0),
    height: MOVE.height, crouchT: 0, crouched: false, sprinting: false,
    sliding: false, slideT: 0, slideCool: 0,
    coyote: 0, jumpBuf: 0, jumping: false, airTime: 0, airOriginY: 0, groundTime: 0,
    stepLag: 0, stepLagV: 0,   // camera-only vertical smoothing for steps (subtract from the eye height)
    mantleT: 0, mantleRise: 0, mantleCool: 0,
    ladder: null, ladderCool: 0, climbed: 0,
    lastSafe: new THREE.Vector3(), safeT: 0, hasSafe: false,
    hitCeiling: false, moved: 0, // metres travelled on the ground this update (for footsteps)
  };
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _out = new THREE.Vector3(), _o = new THREE.Vector3();
  const _d = new THREE.Vector3(), _c = new THREE.Vector3();
  const mantle = { from: new THREE.Vector3(), to: new THREE.Vector3(), t: 0, dur: 0.4, crouch: false, carry: 0, fx: 0, fz: 0 };
  const ledge = { x: 0, y: 0, z: 0, crouch: false };
  let probeSurface = 'concrete', bodySupport = 0;
  const probeNormal = new THREE.Vector3(0, 1, 0);

  // --- ground probing ---------------------------------------------------------------------------------
  /** Highest walkable ground under the feet within [yBottom, yTop], or -Infinity. Sets probeSurface/probeNormal. */
  function probeGround(yTop, yBottom) {
    const phys = G.physics; let best = -Infinity;
    const oy = Math.max(pos.y, yTop - MOVE.stepHeight) + MOVE.stepHeight + 0.06;
    for (let i = 0; i < RING.length; i++) {
      _o.set(pos.x + RING[i][0] * MOVE.probeRing, oy, pos.z + RING[i][1] * MOVE.probeRing);
      const h = phys.raycast(_o, DOWN, oy - yBottom);
      if (!h || h.normal.y < MOVE.walkableY) continue;
      const y = h.point.y;
      if (y > yTop + 1e-3) continue;
      if (y > best + (i === 0 ? -0.001 : 0.004)) { best = y; probeSurface = h.surface; probeNormal.copy(h.normal); }
    }
    return best;
  }

  // --- body collision ---------------------------------------------------------------------------------
  /** Push the body capsule out of the world. Grounded: walls push sideways only. */
  function collide(grounded) {
    const phys = G.physics, lift = grounded ? MOVE.stepHeight : MOVE.airLift;
    bodySupport = 0; s.hitCeiling = false;
    for (let it = 0; it < 4; it++) {
      const y0 = pos.y + lift + R, y1 = Math.max(y0, pos.y + s.height - R);
      _a.set(pos.x, y0, pos.z); _b.set(pos.x, y1, pos.z);
      phys.resolveCapsule(_a, _b, R, _out);
      const L = _out.length();
      if (L < 1e-5) break;
      const ny = _out.y / L;
      const keepY = !grounded && (ny >= MOVE.walkableY || ny < -0.05);
      pos.x += _out.x; pos.z += _out.z;
      if (keepY) {
        pos.y += _out.y;
        _d.copy(_out).multiplyScalar(1 / L);
        if (ny > bodySupport) bodySupport = ny;
        if (ny < -0.5) s.hitCeiling = true;
      } else {
        const hl = Math.hypot(_out.x, _out.z);
        if (hl < 1e-5) break;
        _d.set(_out.x / hl, 0, _out.z / hl);
      }
      const vn = vel.dot(_d);
      if (vn < 0) vel.addScaledVector(_d, -vn);
      if (keepY) break;
    }
  }

  /** True when a body of `height` fits with its feet at (x, y, z). */
  function fits(x, y, z, height) {
    const phys = G.physics, r = R - 0.03, top = y + height - R;
    for (let cy = y + 0.42; ; cy += 0.5) {
      const yy = Math.min(cy, top);
      if (phys.overlapSphere(_c.set(x, yy, z), r)) return false;
      if (yy >= top) break;
    }
    return true;
  }
  const canStand = () => fits(pos.x, pos.y + (s.grounded ? 0 : 0.05), pos.z, MOVE.height);

  // --- mantling ---------------------------------------------------------------------------------------
  /**
   * Look for a ledge in front (fx, fz unit). The top must be between minY and maxY (world). Fills `ledge`.
   */
  function findLedge(fx, fz, minY, maxY) {
    const phys = G.physics;
    // head room above the player limits how high we can look
    let top = maxY + 0.1;
    const headY = pos.y + s.height - 0.05;
    if (top > headY) {
      const up = phys.raycast(_o.set(pos.x, headY, pos.z), UP, top - headY + 0.3);
      if (up) top = Math.min(top, up.point.y - 0.32);
    }
    if (top <= minY) return false;
    // scan forward for the first walkable top
    let ly = -Infinity, dEdge = 0;
    for (let i = 0; i < 6; i++) {
      const d = R + 0.06 + i * 0.11;
      const h = phys.raycast(_o.set(pos.x + fx * d, top, pos.z + fz * d), DOWN, top - minY);
      if (!h) continue;
      if (h.normal.y < MOVE.walkableY || h.point.y > maxY) return false;
      ly = h.point.y; dEdge = d; break;
    }
    if (ly === -Infinity) return false;
    // there must be a face under the lip (not a far floor seen across a gap)
    _d.set(fx, 0, fz);
    if (!phys.raycast(_o.set(pos.x, ly - 0.06, pos.z), _d, dEdge + 0.08)) return false;
    // how deep is the ledge: stand as far in as it allows
    let dDest = dEdge + 0.04;
    for (const extra of [0.2, 0.38]) {
      const h = phys.raycast(_o.set(pos.x + fx * (dEdge + extra), ly + 0.3, pos.z + fz * (dEdge + extra)), DOWN, 0.5);
      if (h && h.normal.y >= MOVE.walkableY && Math.abs(h.point.y - ly) < 0.16) dDest = dEdge + extra; else break;
    }
    // clear path over the lip, at shin and at chest height of a crouched body
    if (phys.raycast(_o.set(pos.x, ly + 0.22, pos.z), _d, dDest + 0.3)) return false;
    if (phys.raycast(_o.set(pos.x, ly + 0.85, pos.z), _d, dDest + 0.3)) return false;
    // clear column above the player up to the pulled-up pose
    const need = ly + MOVE.crouchHeight - 0.05;
    if (need > headY && phys.raycast(_o.set(pos.x, headY, pos.z), UP, need - headY)) return false;
    const x = pos.x + fx * dDest, z = pos.z + fz * dDest;
    if (fits(x, ly, z, MOVE.height)) ledge.crouch = false;
    else if (fits(x, ly, z, MOVE.crouchHeight)) ledge.crouch = true;
    else return false;
    ledge.x = x; ledge.y = ly; ledge.z = z;
    return true;
  }

  function startMantle(fx, fz, speedCarry) {
    mantle.from.copy(pos); mantle.to.set(ledge.x, ledge.y, ledge.z);
    const rise = Math.max(0, ledge.y - pos.y);
    mantle.t = 0; mantle.dur = 0.26 + 0.24 * clamp(rise / MOVE.mantleMax, 0, 1) + (rise > 1.4 ? 0.07 : 0);
    mantle.crouch = ledge.crouch; mantle.carry = speedCarry; mantle.fx = fx; mantle.fz = fz;
    s.mode = 'mantle'; s.mantleT = 0; s.mantleRise = rise; s.sliding = false; s.jumpBuf = 0; s.coyote = 0;
    s.grounded = false; s.jumping = false; vel.set(0, 0, 0);
    hooks.mantle?.(rise);
  }

  function stepMantle(h) {
    mantle.t += h; const t = clamp(mantle.t / mantle.dur, 0, 1);
    const ty = smooth(clamp(t / 0.8, 0, 1)), th = smooth(clamp((t - 0.34) / 0.66, 0, 1));
    const prevY = pos.y;
    pos.x = mantle.from.x + (mantle.to.x - mantle.from.x) * th;
    pos.z = mantle.from.z + (mantle.to.z - mantle.from.z) * th;
    pos.y = mantle.from.y + (mantle.to.y - mantle.from.y) * ty;
    s.mantleT = t; vel.y = (pos.y - prevY) / Math.max(h, 1e-5);
    if (mantle.crouch) { s.crouchT = Math.min(1, s.crouchT + h / MOVE.crouchTime); applyStance(); }
    if (t >= 1) {
      s.mode = 'walk'; s.mantleT = 0; s.mantleCool = 0.2;
      vel.set(mantle.fx * mantle.carry, 0, mantle.fz * mantle.carry);
      s.grounded = true; s.airTime = 0; s.groundTime = 0; s.surface = probeSurface;
      const gy = probeGround(pos.y + 0.25, pos.y - 0.4);
      if (gy > -Infinity) { pos.y = gy; s.surface = probeSurface; }
    }
  }

  /** Try to grab a ledge in front of the view. `fromGround`: only ledges a jump would not clear. */
  function tryMantle(inp, fromGround) {
    if (s.mantleCool > 0) return false;
    const fx = -Math.sin(inp.yaw), fz = -Math.cos(inp.yaw);
    // reach is measured from where the jump started, so a jump never adds height to a pull-up
    const base = fromGround ? pos.y : Math.min(pos.y, s.airOriginY);
    const minY = pos.y + (fromGround ? MOVE.mantleFromGround : MOVE.mantleMin);
    if (!findLedge(fx, fz, minY, base + MOVE.mantleMax + 0.02)) return false;
    startMantle(fx, fz, clamp(Math.hypot(vel.x, vel.z), 1.6, 4.6));
    return true;
  }

  // --- ladders ----------------------------------------------------------------------------------------
  const extraLadders = [];
  let ladderSrc = null, ladderN = -1, ladders = [];
  function ladderList() {
    const src = G.world?.ladders || null;
    const n = !src ? 0 : Array.isArray(src) ? src.length : (src.size ?? Object.keys(src).length);
    if (src !== ladderSrc || n !== ladderN) {
      ladderSrc = src; ladderN = n; ladders = [];
      const items = !src ? [] : Array.isArray(src) ? src : (typeof src.values === 'function' ? Array.from(src.values()) : Object.values(src));
      for (const raw of items) { const L = normalizeLadder(raw); if (L) ladders.push(L); }
      for (const L of extraLadders) ladders.push(L);
    }
    return ladders;
  }
  function ladderAt() {
    const list = ladderList();
    for (let i = 0; i < list.length; i++) {
      const L = list[i];
      if (pos.y < L.y0 - 0.25 || pos.y > L.y1 - 0.25) continue;
      const dx = pos.x - L.x, dz = pos.z - L.z;
      const dn = dx * L.nx + dz * L.nz, dl = dx * -L.nz + dz * L.nx;
      if (dn < -0.25 || dn > (s.grounded ? R + 0.4 : 1.1) || Math.abs(dl) > L.halfW + 0.12) continue;
      return L;
    }
    return null;
  }
  function stepLadder(h, inp) {
    const L = s.ladder;
    const dx = pos.x - L.x, dz = pos.z - L.z;
    let dn = dx * L.nx + dz * L.nz, dl = dx * -L.nz + dz * L.nx;
    const dir = inp.pitch < -0.75 ? -1 : 1;
    let climb = inp.my * dir * MOVE.ladderSpeed * (inp.sprint ? 1.25 : 1);
    if (firstSub && inp.jumpPressed) {              // push off
      s.mode = 'walk'; s.ladder = null; s.ladderCool = 0.45; s.grounded = false; s.jumping = false; s.airOriginY = pos.y;
      const fx = -Math.sin(inp.yaw), fz = -Math.cos(inp.yaw), away = fx * L.nx + fz * L.nz;
      if (away > 0.2) vel.set(fx * 4.2, 4.6, fz * 4.2); else vel.set(L.nx * 3.4, 3.2, L.nz * 3.4);
      hooks.jump?.(); return;
    }
    // hug the rungs, drift sideways with strafe (relative to the ladder)
    dn += (R + 0.06 - dn) * Math.min(1, h * 14);
    const side = (inp.mx * (Math.cos(inp.yaw) * -L.nz + -Math.sin(inp.yaw) * L.nx)) * 1.6;
    dl += side * h;
    const topFeet = L.y1 - 0.02;
    let ny = pos.y + climb * h;
    // top out onto whatever is behind the ladder
    if (climb > 0 && ny > L.y1 - 1.05) {
      const bx = L.x - L.nx * 0.6 + -L.nz * dl, bz = L.z - L.nz * 0.6 + L.nx * dl;
      const g = G.physics.raycast(_o.set(bx, L.y1 + 1.0, bz), DOWN, 1.9);
      if (g && g.normal.y >= MOVE.walkableY && g.point.y > L.y1 - 0.8 && ny > g.point.y - 0.95) {
        const crouch = !fits(bx, g.point.y, bz, MOVE.height);
        if (!crouch || fits(bx, g.point.y, bz, MOVE.crouchHeight)) {
          ledge.x = bx; ledge.y = g.point.y; ledge.z = bz; ledge.crouch = crouch;
          pos.x = L.x + L.nx * dn + -L.nz * dl; pos.z = L.z + L.nz * dn + L.nx * dl; pos.y = ny;
          s.ladder = null; s.ladderCool = 0.5;
          startMantle(-L.nx, -L.nz, 2.2);
          return;
        }
      }
    }
    if (ny > topFeet) ny = topFeet;
    s.climbed += Math.abs(ny - pos.y);
    pos.x = L.x + L.nx * dn + -L.nz * dl; pos.z = L.z + L.nz * dn + L.nx * dl; pos.y = ny;
    vel.set(0, climb, 0);
    collide(false);
    // step off: sideways out of the volume, or at the bottom
    if (Math.abs(dl) > L.halfW + 0.14) { s.mode = 'walk'; s.ladder = null; s.ladderCool = 0.3; s.grounded = false; s.airOriginY = pos.y; vel.set(0, 0, 0); return; }
    if (climb <= 0) {
      const gy = probeGround(pos.y + 0.1, pos.y - 0.08);
      if (gy > -Infinity && (climb < 0 || inp.mx !== 0)) { pos.y = gy; s.mode = 'walk'; s.ladder = null; s.ladderCool = 0.25; s.grounded = true; s.surface = probeSurface; vel.set(0, 0, 0); }
    }
  }
  let firstSub = true;

  // --- stance -----------------------------------------------------------------------------------------
  function applyStance() { s.height = MOVE.height + (MOVE.crouchHeight - MOVE.height) * smooth(s.crouchT); s.crouched = s.crouchT > 0.5; }
  function updateStance(h, inp) {
    let want = inp.crouch || s.sliding;
    if (!want && s.crouchT > 0 && !canStand()) want = true;
    s.forcedCrouch = want && !inp.crouch && !s.sliding;
    const k = h / MOVE.crouchTime;
    s.crouchT = want ? Math.min(1, s.crouchT + k) : Math.max(0, s.crouchT - k);
    applyStance();
  }

  // --- walking ----------------------------------------------------------------------------------------
  function friction(h, f) {
    const sp = Math.hypot(vel.x, vel.z);
    if (sp < 1e-4) { vel.x = vel.z = 0; return; }
    const drop = Math.max(sp, MOVE.stopSpeed) * f * h, k = Math.max(0, sp - drop) / sp;
    vel.x *= k; vel.z *= k;
  }
  function accelerate(wx, wz, wishSpeed, accel, h) {
    const cur = vel.x * wx + vel.z * wz, add = wishSpeed - cur;
    if (add <= 0) return;
    const a = Math.min(accel * wishSpeed * h, add);
    vel.x += wx * a; vel.z += wz * a;
  }
  function land(gy) {
    const speed = -vel.y, air = s.airTime;
    pos.y = gy; vel.y = 0; s.grounded = true; s.jumping = false; s.airTime = 0; s.groundTime = 0; s.surface = probeSurface; s.groundNormal.copy(probeNormal);
    hooks.land?.(speed, air);
  }

  function step(h, inp) {
    if (s.mantleCool > 0) s.mantleCool -= h;
    if (s.ladderCool > 0) s.ladderCool -= h;
    if (s.slideCool > 0) s.slideCool -= h;
    if (firstSub && inp.jumpPressed) s.jumpBuf = MOVE.jumpBuffer; else if (s.jumpBuf > 0) s.jumpBuf -= h;
    if (s.mode === 'mantle') { stepMantle(h); return; }
    if (s.mode === 'ladder') { s.crouchT = Math.max(0, s.crouchT - h / MOVE.crouchTime); applyStance(); stepLadder(h, inp); return; }
    updateStance(h, inp);

    const sy = Math.sin(inp.yaw), cy = Math.cos(inp.yaw);
    let wx = -sy * inp.my + cy * inp.mx, wz = -cy * inp.my - sy * inp.mx;
    const wl = Math.hypot(wx, wz);
    if (wl > 1e-4) { wx /= wl; wz /= wl; }
    const wish = Math.min(1, wl);

    // ladder grab: walking into one, or falling past one
    if (s.ladderCool <= 0) {
      const L = ladderAt();
      if (L && ((wish > 0 && wx * -L.nx + wz * -L.nz > 0.35) || (!s.grounded && vel.y < -1 && s.airTime > 0.12))) {
        s.mode = 'ladder'; s.ladder = L; s.grounded = false; s.sliding = false; s.jumping = false; s.sprinting = false; vel.set(0, 0, 0);
        hooks.ladder?.(); stepLadder(h, inp); return;
      }
    }

    const hSpeed = Math.hypot(vel.x, vel.z);
    const forwardish = inp.my > 0 && Math.abs(inp.mx) <= inp.my;
    if (s.grounded) s.sprinting = !!inp.sprint && forwardish && s.crouchT < 0.5 && !s.sliding && (inp.speedMul ?? 1) > 0.9;
    else if (!inp.sprint || !forwardish) s.sprinting = false;

    // slide: crouch pressed at a sprint
    if (firstSub && inp.crouchPressed && s.grounded && !s.sliding && s.slideCool <= 0 && hSpeed > MOVE.walk + 1.2 && inp.my > 0) {
      const k = Math.max(hSpeed * 1.12, MOVE.slideSpeed) / hSpeed;
      vel.x *= k; vel.z *= k; s.sliding = true; s.slideT = 0; s.sprinting = false; hooks.slide?.();
    }

    let maxSpeed = (s.crouchT > 0.5 ? MOVE.crouch : s.sprinting ? MOVE.sprint : MOVE.walk) * (inp.speedMul ?? 1);
    if (s.grounded) {
      s.groundTime += h;
      if (s.sliding) {
        s.slideT += h;
        const sp = Math.hypot(vel.x, vel.z);
        if (sp > 1e-3) {
          const dec = Math.max(0, sp - MOVE.slideDecel * h) / sp; vel.x *= dec; vel.z *= dec;
          // gravity along the slope keeps a downhill slide alive
          vel.x += s.groundNormal.x * s.groundNormal.y * MOVE.gravity * h; vel.z += s.groundNormal.z * s.groundNormal.y * MOVE.gravity * h;
          if (wish > 0) accelerate(wx, wz, sp, 0.35, h);
        }
        if (s.slideT > MOVE.slideTime || sp < MOVE.slideMin || (!inp.crouch && s.slideT > 0.18)) { s.sliding = false; s.slideCool = MOVE.slideCooldown; }
      } else {
        friction(h, MOVE.friction);
        accelerate(wx, wz, maxSpeed * wish, MOVE.accel, h);
      }
    } else {
      const cap = Math.max(hSpeed, MOVE.walk * 0.85 * (inp.speedMul ?? 1));
      accelerate(wx, wz, Math.max(maxSpeed, hSpeed) * wish, MOVE.airAccel, h);
      const ns = Math.hypot(vel.x, vel.z);
      if (ns > cap) { vel.x *= cap / ns; vel.z *= cap / ns; }
    }

    // jump or pull up
    if (s.jumpBuf > 0 && (s.grounded || s.coyote > 0)) {
      if (s.grounded && tryMantle(inp, true)) return;
      if (s.crouchT < 0.5 || s.sliding || canStand()) {
        vel.y = MOVE.jumpSpeed; s.airOriginY = pos.y; s.grounded = false; s.coyote = 0; s.jumpBuf = 0; s.jumping = true; s.airTime = 0;
        if (s.sliding) { s.sliding = false; s.slideCool = MOVE.slideCooldown; }
        hooks.jump?.();
      }
    }

    // integrate
    const prevY = pos.y, px = pos.x, pz = pos.z;
    if (!s.grounded) {
      let g = MOVE.gravity;
      if (vel.y > 0 && s.jumping && !inp.jumpHeld) g *= MOVE.lowJumpMul; else if (vel.y < 0) g *= MOVE.fallMul;
      pos.y += vel.y * h - 0.5 * g * h * h;
      vel.y = Math.max(vel.y - g * h, -MOVE.terminal);
    }
    pos.x += vel.x * h; pos.z += vel.z * h;
    collide(s.grounded);
    const moved = Math.hypot(pos.x - px, pos.z - pz);

    if (s.grounded) {
      const gy = probeGround(pos.y + MOVE.stepHeight, pos.y - MOVE.snapDown);
      if (gy > -Infinity) {
        const d = gy - pos.y;
        if (Math.abs(d) > 0.03 + moved) s.stepLag = clamp(s.stepLag + d, -0.6, 0.6);
        pos.y = gy; s.surface = probeSurface; s.groundNormal.copy(probeNormal); s.moved += moved;
        if (probeSurface !== 'water') { s.safeT += h; if (s.safeT > 0.4) { s.safeT = 0; s.lastSafe.copy(pos); s.hasSafe = true; } }
      } else { s.grounded = false; s.coyote = MOVE.coyote; s.airOriginY = pos.y; s.jumping = false; s.airTime = 0; s.sliding = false; }
    } else {
      s.coyote -= h; s.airTime += h;
      if (vel.y > 0 && s.hitCeiling) vel.y = 0;
      if (vel.y <= 0) {
        const gy = probeGround(Math.max(prevY, pos.y) + MOVE.airLift, pos.y - 0.02);
        if (gy > -Infinity) land(gy);
        else if (bodySupport > 0.92) { probeSurface = s.surface; land(pos.y); }
      }
      if (!s.grounded && s.airTime > 0.06 && (inp.my > 0 || inp.jumpHeld) && s.mode === 'walk') tryMantle(inp, false);
    }
  }

  const api = {
    state: s, MOVE,
    /** Advance the motor by dt seconds (sub-stepped so fast falls and low frame rates stay solid). */
    update(dt, inp) {
      if (!G.physics || dt <= 0) return;
      s.moved = 0;
      const sp = vel.length();
      const n = clamp(Math.ceil(Math.max(dt / (1 / 60 + 1e-4), (sp * dt) / 0.14)), 1, 8), h = dt / n;
      for (let i = 0; i < n; i++) { firstSub = i === 0; step(h, inp); }
      // camera smoothing for steps: a critically damped spring (exact solution, so any frame rate is stable).
      // A step moves the feet at once; the eye keeps its velocity and catches up.
      const w = 19 + 2.3 * Math.hypot(vel.x, vel.z), x0 = s.stepLag, v0 = s.stepLagV, e = Math.exp(-w * dt), c = v0 + w * x0;
      s.stepLag = (x0 + c * dt) * e; s.stepLagV = (v0 - c * w * dt) * e;
      if (Math.abs(s.stepLag) < 0.001 && Math.abs(s.stepLagV) < 0.01) s.stepLag = s.stepLagV = 0;
      if (pos.y < (G.world?.killY ?? -40)) hooks.fellOut?.();
    },
    /** Place the feet at p. Snaps to ground when it is within half a metre below. */
    teleport(p) {
      pos.set(p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]); vel.set(0, 0, 0);
      s.mode = 'walk'; s.ladder = null; s.sliding = false; s.jumping = false; s.stepLag = s.stepLagV = 0; s.crouchT = 0; applyStance();
      s.grounded = false; s.airTime = 0; s.airOriginY = pos.y; s.coyote = 0; s.jumpBuf = 0;
      if (G.physics?.ready) { const gy = probeGround(pos.y + 0.3, pos.y - 0.6); if (gy > -Infinity) { pos.y = gy; s.grounded = true; s.surface = probeSurface; } }
      s.lastSafe.copy(pos); s.hasSafe = true;
    },
    canStand, fits,
    /** Register an extra ladder (dev arena). Same shape the kit uses. */
    addLadder(raw) { const L = normalizeLadder(raw); if (L) { extraLadders.push(L); ladderN = -1; } return L; },
  };
  return api;
}
