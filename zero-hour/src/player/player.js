// The first-person controller: input, health and shield, the down state, checkpoints and the public G.player.
// Movement physics live in motor.js, camera feel in camera.js. Runs only while the game simulates; input is
// only read in mode 'play' with input context 'game'.
import * as THREE from 'three';
import { createMotor, MOVE } from './motor.js';
import { createCameraRig, stepLength } from './camera.js';
import projectiles from './projectiles.js';

const LOOK = 0.0022;                   // radians per mouse count at sensitivity 1
const TURN = { slow: 0.7, fast: 2.5, ramp: 0.45, pitch: 0.55 };   // arrow-key turning: rad/s at the first touch, rad/s once held for `ramp` seconds, and the up/down share
const PITCH_MAX = 1.553;               // 89 degrees
export const VITALS = {
  health: 100, shield: 100, overShield: 60,
  shieldDelay: 5, shieldRate: 24,       // seconds without damage before the shield recharges, points per second
  mercyHealth: 30, mercyDelay: 7, mercyRate: 5,   // slow recovery up to a floor so nobody is stuck on a sliver
  fallSafe: 17, fallScale: 6, fallMax: 55,        // landing speed (m/s) that starts to hurt, damage per m/s over it
  focusPlayerScale: 0.85,               // the player's own time scale while focus slows the world
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const v3 = (p, out) => (Array.isArray(p) ? out.set(p[0], p[1], p[2]) : out.set(p.x, p.y, p.z));

export default {
  name: 'player', always: false,
  /** @param {object} G */
  init(G) {
    const bus = G.bus;
    const _turn = { x: 0, y: 0 }; let turnT = 0;
    const _look = { dx: 0, dy: 0 }, _mv = { x: 0, y: 0 }, _p = new THREE.Vector3(), _q = new THREE.Vector3();
    const evPos = new THREE.Vector3();
    const stepEvt = { pos: evPos, surface: 'concrete', speed: 0, crouched: false };
    const noiseEvt = { pos: evPos, radius: 0, kind: 'step' };
    const inp = { mx: 0, my: 0, yaw: 0, pitch: 0, jumpPressed: false, jumpHeld: false, sprint: false, crouch: false, crouchPressed: false, speedMul: 1 };
    let control = true, crouchLatch = false, sprintLatch = false, lastDamage = -100, downT = 0, shieldWasFull = true, overlay = 0, lastStepIndex = 0;
    let climbStep = 0, spawned = false;

    const rig = createCameraRig(G);
    const motor = createMotor(G, {
      jump() { rig.impulse(0.55); player.stats.jumps++; bus.emit('player:jump', { pos: evPos.copy(m.pos) }); },
      land(speed, air) {
        rig.impulse(-clamp(speed * 0.21, 0.35, 3.2));
        if (speed > 3) { G.gfx?.shake?.(clamp((speed - 3) / 40, 0, 0.5)); }
        bus.emit('player:land', { pos: evPos.copy(m.pos), speed, surface: m.surface });
        if (speed > 5) bus.emit('noise', { pos: evPos, radius: clamp(speed * 1.3, 6, 22), kind: 'step' });
        if (speed > VITALS.fallSafe && player.alive) {
          const dmg = Math.min(VITALS.fallMax, (speed - VITALS.fallSafe) * VITALS.fallScale);
          player.stats.falls++; player.damage(dmg, { kind: 'fall' });
        }
        lastStepIndex = Math.floor((rig.bobPhase - Math.PI * 0.75) / Math.PI);
      },
      mantle(rise) { player.stats.mantles++; bus.emit('player:mantle', { pos: evPos.copy(m.pos), rise }); },
      slide() { player.stats.slides++; bus.emit('player:slide', { pos: evPos.copy(m.pos) }); },
      ladder() { bus.emit('player:ladder', { pos: evPos.copy(m.pos) }); },
      fellOut() {
        // out of the world or into deep water: put the player back on the last solid ground
        const to = m.hasSafe ? m.lastSafe : (G.world?.anchor?.('m1.start')?.pos || _p.set(0, 2, 0));
        motor.teleport(to); bus.emit('player:fell', { pos: evPos.copy(m.pos) });
        if (player.alive) player.damage(Math.min(15, Math.max(0, player.health - 1)), { kind: 'fall' });
      },
    });
    const m = motor.state;
    let wade = 0;                                                             // seconds spent on the harbour bed

    const player = G.player = {
      pos: m.pos, vel: m.vel, yaw: 0, pitch: 0, eye: rig.eye, forward: rig.forward,
      health: VITALS.health, maxHealth: VITALS.health, shield: VITALS.shield, maxShield: VITALS.shield,
      alive: true, grounded: false, crouched: false, sprinting: false, sliding: false, climbing: false, mantling: false,
      /** Aim-down-sights amount 0..1 (written by the weapons system). */
      ads: 0,
      /** FOV multiplier at full aim (written by the weapons system). */
      adsZoom: 1,
      surface: 'concrete', speed: 0, height: MOVE.height, invulnerable: false,
      /** The player's own time step this frame, and its scale against real time (differs from G.time under focus). */
      dt: 0, timeScale: 1,
      /** Head-bob phase (one step per π) and strength 0..~1.7, for the viewmodel. */
      bobPhase: 0, bobAmp: 0, landDip: 0, mantleT: 0,
      stats: { distance: 0, jumps: 0, mantles: 0, slides: 0, falls: 0, steps: 0, damageTaken: 0, downs: 0 },
      MOVE, VITALS, motor, rig,
      /**
       * Move the player. pos is the feet position (Vector3 or [x, y, z]); yaw in radians (0 faces north).
       */
      teleport(pos, yaw) {
        motor.teleport(v3(pos, _q));
        if (typeof yaw === 'number') { player.yaw = yaw; player.pitch = 0; }
        rig.reset(); sync(0);
      },
      /**
       * Hurt the player. The shield soaks first.
       * @param {number} amount
       * @param {{ from?: THREE.Vector3|{pos:THREE.Vector3}, kind?: string }} [opts] kind: 'energy' | 'melee' | 'splash' | 'fall' | ...
       * @returns {number} damage actually applied
       */
      damage(amount, opts = {}) {
        if (!player.alive || player.invulnerable || !(amount > 0)) return 0;
        if (opts.kind !== 'fall') amount *= G.assist?.damage ?? 1;
        const soak = Math.min(player.shield, amount), hadShield = player.shield > 0;
        player.shield -= soak; player.health = Math.max(0, player.health - (amount - soak));
        lastDamage = G.time.now; shieldWasFull = false; player.stats.damageTaken += amount;
        const from = opts.from?.pos || opts.from || null;
        let side = 0;
        if (from && from.isVector3) {
          const dx = from.x - m.pos.x, dz = from.z - m.pos.z, l = Math.hypot(dx, dz) || 1;
          side = clamp((dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)) / l, -1, 1);
        } else side = Math.random() < 0.5 ? -0.6 : 0.6;
        const k = clamp(amount / 30, 0.25, 1);
        rig.flinch(side, k); G.gfx?.shake?.(0.12 + 0.3 * k); overlay = Math.min(1, overlay + 0.35 + 0.5 * k);
        bus.emit('player:damage', { amount, from, kind: opts.kind || 'energy', shield: player.shield, health: player.health });
        if (hadShield && player.shield <= 0) bus.emit('player:shield', { state: 'broken' });
        if (player.health <= 0) goDown();
        return amount;
      },
      /** Restore health. @returns {number} points actually added */
      heal(n) {
        const before = player.health; player.health = Math.min(player.maxHealth, player.health + Math.max(0, n));
        const d = player.health - before; if (d > 0) bus.emit('player:heal', { amount: d, kind: 'health' });
        return d;
      },
      /** Add shield. `over` lets it pass the normal maximum (the shield ability). @returns {number} points added */
      addShield(n, over = false) {
        const cap = player.maxShield + (over ? VITALS.overShield : 0), before = player.shield;
        player.shield = Math.max(before, Math.min(cap, before + Math.max(0, n)));
        const d = player.shield - before; if (d > 0) bus.emit('player:heal', { amount: d, kind: 'shield' });
        return d;
      },
      /** Enable or disable player input (cutscenes, scripted moments). Physics keeps running. */
      setControl(on) { control = !!on; },
      get control() { return control; },
      /**
       * Ray against the player's body, for enemy shots. `dir` normalised.
       * @returns {number|null} distance to the hit
       */
      hitTest(origin, dir, maxDist = 500) {
        if (!player.alive) return null;
        const r = MOVE.radius + 0.03, y0 = m.pos.y + r, y1 = Math.max(y0, m.pos.y + m.height - r);
        // closest approach between the ray and the capsule axis
        const ox = origin.x - m.pos.x, oz = origin.z - m.pos.z;
        const a = dir.x * dir.x + dir.z * dir.z;
        let t = a > 1e-8 ? -(ox * dir.x + oz * dir.z) / a : 0;
        t = clamp(t, 0, maxDist);
        for (let i = 0; i < 2; i++) {                    // refine against the clamped axis height
          const py = clamp(origin.y + dir.y * t, y0, y1);
          const ex = ox, ey = origin.y - py, ez = oz;
          t = clamp(-(ex * dir.x + ey * dir.y + ez * dir.z), 0, maxDist);
        }
        const py = clamp(origin.y + dir.y * t, y0, y1);
        const cx = ox + dir.x * t, cyy = origin.y + dir.y * t - py, cz = oz + dir.z * t;
        const d2 = cx * cx + cyy * cyy + cz * cz;
        if (d2 > r * r) return null;
        return Math.max(0, t - Math.sqrt(r * r - d2));
      },
      /** Checkpoint data (plain JSON). */
      snapshot() { return { pos: [m.pos.x, m.pos.y, m.pos.z], yaw: player.yaw, pitch: player.pitch, health: player.health, shield: player.shield }; },
      /** Restore a snapshot() and bring the player back up if they were down. */
      restore(o) {
        if (!o) return;
        player.health = clamp(o.health ?? player.maxHealth, 1, player.maxHealth);
        player.shield = clamp(o.shield ?? player.maxShield, 0, player.maxShield + VITALS.overShield);
        if (o.pos) motor.teleport(v3(o.pos, _q));
        if (typeof o.yaw === 'number') player.yaw = o.yaw;
        player.pitch = o.pitch ?? 0;
        revive(false);
      },
      /** Add weapon recoil to the view (radians up, radians sideways). */
      addRecoil(up, side) { rig.addRecoil(up, side); },
    };

    function goDown() {
      if (!player.alive) return;
      player.alive = false; downT = 0; player.stats.downs++; m.vel.x = m.vel.z = 0;
      bus.emit('player:down', { pos: evPos.copy(m.pos) });
    }
    function revive(full) {
      if (full || player.health <= 0) { player.health = player.maxHealth; player.shield = player.maxShield; }
      player.alive = true; downT = 0; overlay = 0; lastDamage = -100; rig.reset(); sync(0);
    }
    bus.on('player:respawn', () => { if (!player.alive) revive(true); });

    function sync(dt) {
      player.grounded = m.grounded; player.crouched = m.crouched; player.sprinting = m.sprinting; player.sliding = m.sliding;
      player.climbing = m.mode === 'ladder'; player.mantling = m.mode === 'mantle'; player.mantleT = m.mantleT;
      player.surface = m.surface; player.height = m.height;
      const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
      const lateral = m.vel.x * cy - m.vel.z * sy;
      player.speed = Math.hypot(m.vel.x, m.vel.z);
      rig.update(dt, { m, yaw: player.yaw, pitch: player.pitch, ads: player.ads, zoom: player.adsZoom, alive: player.alive, lateral, speed: player.speed });
      player.bobPhase = rig.bobPhase; player.bobAmp = rig.bobAmp; player.landDip = rig.dipY;
    }

    function spawn(G, opts = {}) {
      const a = (n) => G.world?.anchor?.(n);
      let pos = null, yaw = 0;
      if (opts.spawn && opts.spawn.length >= 3 && opts.spawn.every((n) => isFinite(n))) pos = _p.set(opts.spawn[0], opts.spawn[1], opts.spawn[2]);
      else { const an = (G.state.arena && a('arena.spawn')) || a('m1.start') || a('arena.spawn'); if (an) { pos = an.pos; yaw = an.yaw || 0; } }
      player.health = player.maxHealth; player.shield = player.maxShield; player.alive = true; player.invulnerable = false;
      control = true; crouchLatch = sprintLatch = false; lastDamage = -100; overlay = 0; shieldWasFull = true;
      for (const k of Object.keys(player.stats)) player.stats[k] = 0;
      player.yaw = yaw; player.pitch = 0;
      motor.teleport(pos || _p.set(0, 0.1, 0)); rig.reset(); sync(0); spawned = true;
    }

    this.ready = (G) => {
      // the dev arena marks its ladder with an anchor; give it a climb volume
      const la = G.state.arena && G.world?.anchor?.('arena.ladder');
      const known = la && Array.isArray(G.world.ladders) && G.world.ladders.some((L) => L?.pos && Math.hypot(L.pos.x - la.pos.x, L.pos.z - la.pos.z) < 1.5);
      if (la && !known) motor.addLadder({ pos: [la.pos.x, la.pos.y, la.pos.z + 0.35], height: la.height || 6.9, facing: la.yaw || 0, width: 0.6 });
      // dev: moving target dummies with the G.enemies contract, when the enemy system is not loaded
      if (G.dev && G.params?.has('dummies') && !G.enemies) return import('../dev/player-dummies.js').then((mod) => { G.loop.add(mod.install(G)); }).catch((e) => console.error('[player] dummies failed', e));
    };
    this.start = (G, opts) => spawn(G, opts);
    this.reset = () => { G.time.clearScale?.('focus'); player.ads = 0; spawned = false; };

    this.update = (dt, G) => {
      if (!spawned) spawn(G, {});
      const set = G.settings, input = G.input, time = G.time;
      // the player keeps most of their own speed while focus slows the world
      let pdt = dt;
      const focus = G.abilities?.focusActive;
      if (focus && time.unscaledDt > 0 && time.scale > 0.3) pdt = time.unscaledDt * Math.max(time.scale, VITALS.focusPlayerScale);
      player.dt = pdt; player.timeScale = time.unscaledDt > 0 ? pdt / time.unscaledDt : 1;

      const live = control && player.alive && G.state.mode === 'play' && input.context === 'game';
      input.look(_look);
      if (live && input.locked) {
        const fovScale = rig.fov && set.get('fov') ? clamp(rig.fov / set.get('fov'), 0.2, 1.2) : 1;
        const k = LOOK * (set.get('sensitivity') ?? 1) * (1 + ((set.get('adsSensitivity') ?? 0.7) * Math.min(1, fovScale) - 1) * player.ads) * (G.weapons?.lookScale ?? 1);
        player.yaw -= _look.dx * k;
        player.pitch = clamp(player.pitch - _look.dy * k * (set.get('invertY') ? -1 : 1), -PITCH_MAX, PITCH_MAX);
        if (player.yaw > Math.PI) player.yaw -= Math.PI * 2; else if (player.yaw < -Math.PI) player.yaw += Math.PI * 2;
      }
      if (live && input.turn) {
        input.turn(_turn);
        turnT = _turn.x || _turn.y ? turnT + time.unscaledDt : 0;
        if (turnT > 0) {
          const w = (TURN.slow + (TURN.fast - TURN.slow) * Math.min(1, turnT / TURN.ramp)) * (set.get('sensitivity') ?? 1) * (1 - 0.55 * player.ads) * (G.weapons?.lookScale ?? 1) * Math.min(0.05, time.unscaledDt);
          player.yaw -= _turn.x * w;
          player.pitch = clamp(player.pitch - _turn.y * w * TURN.pitch * (set.get('invertY') ? -1 : 1), -PITCH_MAX, PITCH_MAX);
          if (player.yaw > Math.PI) player.yaw -= Math.PI * 2; else if (player.yaw < -Math.PI) player.yaw += Math.PI * 2;
        }
      }
      inp.mx = inp.my = 0; inp.jumpPressed = inp.jumpHeld = inp.crouchPressed = false;
      if (live) {
        input.move(_mv); inp.mx = _mv.x; inp.my = _mv.y;
        inp.jumpPressed = input.pressed('jump'); inp.jumpHeld = input.down('jump');
        const cp = input.pressed('crouch'), spr = input.pressed('sprint');
        inp.crouchPressed = cp;
        if (set.get('toggleCrouch')) { if (cp) crouchLatch = !crouchLatch; if (inp.jumpPressed || spr) crouchLatch = false; inp.crouch = crouchLatch; }
        else { crouchLatch = false; inp.crouch = input.down('crouch'); }
        if (set.get('toggleSprint')) { if (spr) sprintLatch = !sprintLatch; if (inp.my <= 0 || cp) sprintLatch = false; inp.sprint = sprintLatch; }
        else { sprintLatch = false; inp.sprint = input.down('sprint'); }
        if (inp.sprint && m.crouched && !m.sliding && !cp && inp.my > 0) { crouchLatch = false; if (set.get('toggleCrouch')) inp.crouch = false; }
      } else { inp.sprint = false; inp.crouch = crouchLatch && player.alive; }
      inp.yaw = player.yaw; inp.pitch = player.pitch;
      inp.speedMul = G.weapons?.moveScale ?? 1;

      const px = m.pos.x, pz = m.pos.z;
      motor.update(pdt, inp);
      // nobody swims out to sea: after a while in the harbour, or well out from where they fell in, the player is back on dry land
      if (m.grounded && m.surface === 'water' && m.pos.y > -3 && m.pos.y < -2) {
        wade += pdt;
        if (m.hasSafe && (wade > 14 || (wade > 1 && m.pos.distanceToSquared(m.lastSafe) > 256))) {
          wade = 0; motor.teleport(m.lastSafe); bus.emit('player:fell', { pos: evPos.copy(m.pos) });
          bus.emit('ui:toast', { text: 'The current is too strong out there. Back on dry land.', kind: 'info' });
        }
      } else if (m.grounded || m.climbing) wade = 0;
      player.stats.distance += Math.hypot(m.pos.x - px, m.pos.z - pz);
      sync(pdt);

      // footsteps: one per half bob cycle, on the down beat
      if (m.grounded && m.mode === 'walk' && !m.sliding && player.speed > 1) {
        const idx = Math.floor((rig.bobPhase - Math.PI * 0.75) / Math.PI);
        if (idx !== lastStepIndex) { lastStepIndex = idx; footstep(player.speed, m.surface); }
      } else if (m.mode === 'ladder') {
        if (m.climbed - climbStep > 0.5) { climbStep = m.climbed; footstep(2.5, 'metal'); }
      }

      // vitals
      if (player.alive) {
        const since = time.now - lastDamage;
        if (player.shield < player.maxShield && since > VITALS.shieldDelay) {
          if (shieldWasFull === false && player._regen !== true) { player._regen = true; bus.emit('player:shield', { state: 'recharging' }); }
          player.shield = Math.min(player.maxShield, player.shield + VITALS.shieldRate * dt);
          if (player.shield >= player.maxShield) { shieldWasFull = true; player._regen = false; bus.emit('player:shield', { state: 'full' }); }
        } else if (since <= VITALS.shieldDelay) player._regen = false;
        if (player.health < VITALS.mercyHealth && since > VITALS.mercyDelay) player.health = Math.min(VITALS.mercyHealth, player.health + VITALS.mercyRate * dt);
      } else {
        downT += time.unscaledDt;
        // nobody to respawn us (campaign stream absent): get back up at the last safe ground
        if (downT > 3.2 && !G.checkpoints && !G.missions) { if (m.hasSafe) motor.teleport(m.lastSafe); revive(true); bus.emit('player:respawn', { pos: evPos.copy(m.pos) }); }
      }
      // red edge: a pulse per hit plus a steady warning when health is low
      overlay = Math.max(0, overlay - dt * 1.6);
      const low = player.alive ? clamp(1 - player.health / 35, 0, 1) * 0.45 : 0.8;
      const ov = Math.max(overlay * 0.8, low);
      if (Math.abs(ov - (player._ov ?? 0)) > 0.01) { player._ov = ov; G.gfx?.setDamageOverlay?.(ov); }
    };

    function footstep(speed, surface) {
      player.stats.steps++;
      stepEvt.pos = evPos.copy(m.pos); stepEvt.surface = surface; stepEvt.speed = speed; stepEvt.crouched = m.crouched;
      bus.emit('player:footstep', stepEvt);
      if (!m.crouched) { noiseEvt.pos = evPos; noiseEvt.radius = m.sprinting ? 13 : 7; noiseEvt.kind = 'step'; bus.emit('noise', noiseEvt); }
    }
    player.stepLength = stepLength;

    if (!G.projectiles) { projectiles.init(G); G.loop.add(projectiles); }
  },
};
