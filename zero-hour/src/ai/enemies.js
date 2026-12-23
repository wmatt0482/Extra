// G.enemies (contract 5.9): spawns and owns the machines, runs their brains at a distance-based rate, answers
// the player's weapon raycasts against robot hitboxes, applies damage / stun / hack / decrypt, and reports
// the overall combat state. Behaviour is in brain.js + tactics.js, senses in perception.js, movement in
// mover.js, attacks in shots.js, coordination in squad.js, numbers in types.js.
//
// Robot models come from src/ai/models/index.js (createRobot); when that module is missing or a model throws,
// a stand-in from standin.js is used instead. The target is G.player; in dev without a player (or with
// ?aifake=1) a scripted stand-in target from src/dev/ai-fakeplayer.js takes its place.
import * as THREE from 'three';
import { params, mulberry32 } from '../core/util.js';
import { TYPES, DIFFICULTY, PART_MULT } from './types.js';
import { createStandIn } from './standin.js';
import { createPerception } from './perception.js';
import { createSquads } from './squad.js';
import { createMover } from './mover.js';
import { createShots } from './shots.js';
import { createFx } from './fx.js';
import { createBrain } from './brain.js';

const LOD_NEAR = 45, LOD_MID = 90;                        // metres from the camera
const THINK = [0.1, 0.25, 1];                             // seconds between thinks per LOD
const _v = new THREE.Vector3(), _o = new THREE.Vector3(), _d = new THREE.Vector3(), _inv = new THREE.Matrix4(), _c = new THREE.Vector3();
const v3 = (p, out) => (Array.isArray(p) ? out.set(p[0], p[1], p[2]) : out.set(p.x, p.y, p.z));
const NOWHERE = new THREE.Vector3(0, -9999, 0), ZERO = new THREE.Vector3();
const ALIAS = { wasp: 'drone', custodian: 'trooper', sentry: 'turret', turret_ceiling: 'turret' };
// a turret hung from a ceiling: its root is the mounting point, the head hangs below it
const CEILING = Object.assign(Object.create(TYPES.turret), { eye: -0.55, aimY: -0.5, ceiling: true });

/** @param {object} G game context */
function createEnemies(G) {
  const list = [], wrecks = [], noModel = {};
  let createRobot = null, uid = 0, diffName = 'standard', diffForced = false;
  let combat = 'calm', combatHold = 0, combatT = 0, hostiles = 0, frame = 0;
  const rayHit = { enemy: null, point: new THREE.Vector3(), distance: 0, part: 'body', mult: 1 };
  const animP = { speed: 0, turn: 0, aim: null, alert0to1: 0 };
  const lookAim = new THREE.Vector3();

  // the thing the machines fight: an adapter over G.player (or the dev stand-in)
  const target = { isPlayer: true, ref: null, pos: NOWHERE, vel: ZERO, alive: false, aimY: 1.1, eyeY: 1.65, crouched: false, sprinting: false, radius: 0.35 };
  const A = {
    G, list, target, now: 0, rnd: mulberry32(0x2e0a0), diff: DIFFICULTY.standard, mercy: false, friendlies: 0, pathBudget: 2, fake: null, api: null,
    rand: (a, b) => a + (b - a) * A.rnd(),
    emit(type, e, extra) { const p = { enemy: e, type: e.type, pos: e.pos, group: e.group }; if (extra) Object.assign(p, extra); G.bus.emit(type, p); },
    syncRoot(e) { const r = e.robot.root; r.position.copy(e.pos); r.rotation.y = e.cfg.fixed ? e.homeYaw : e.yaw; },
    setShield(e, up, quiet) {
      if (e.shielded === up) return;
      e.shielded = up; e.robot.setShield?.(up);
      if (up) e.shieldHp = e.cfg.shield * A.diff.hp;
      if (!quiet) A.emit('enemy:shield', e, { up });
    },
    rayEnemies: (origin, dir, max, shooter) => cast(origin, dir, max, shooter),
    /** World position of a machine's main hull hitbox (what other machines shoot at). */
    bodyPoint(e, out) { if (!e.aimNode) return out.set(e.pos.x, e.pos.y + e.cfg.aimY, e.pos.z); freshMatrices(e); return out.setFromMatrixPosition(e.aimNode.matrixWorld); },
  };
  A.fx = createFx(A); A.squads = createSquads(A); A.perception = createPerception(A); A.mover = createMover(A); A.shots = createShots(A);
  const brain = A.brain = createBrain(A);

  function syncTarget() {
    const p = A.fake && (A.forceFake || !G.player) ? A.fake : G.player;
    target.ref = p || null;
    if (!p) { target.alive = false; target.pos = NOWHERE; target.vel = ZERO; return; }
    target.pos = p.pos; target.vel = p.vel || ZERO; target.alive = p.alive !== false;
    target.crouched = !!p.crouched; target.sprinting = !!p.sprinting;
    const h = p.eye && p.eye.isVector3 ? p.eye.y - p.pos.y : target.crouched ? 1.0 : 1.65;
    target.eyeY = h > 0.4 && h < 2.2 ? h : 1.65; target.aimY = target.eyeY * 0.68;
    A.mercy = diffName !== 'veteran' && target.alive && p.health !== undefined && p.health <= (p.maxHealth || 100) * 0.3;
  }
  function refreshDifficulty() {
    if (!diffForced) {
      let n = params.get('combat') || G.prefs?.combat;
      if (!n && G.save?.active?.()) { try { n = G.save.slice('prefs', { combat: 'standard' }).combat; } catch { /* storage blocked */ } }
      diffName = DIFFICULTY[n] ? n : 'standard';
    }
    A.diff = DIFFICULTY[diffName];
  }
  function makeRobot(type, unit, mount) {
    if (createRobot && !noModel[type]) {
      try { const r = createRobot(type, G, mount ? { unit, mount } : { unit }); if (r && r.root) return r; }
      catch (err) { noModel[type] = true; console.warn(`[enemies] no model for "${type}" yet, using the stand-in (${err.message})`); }
    }
    return createStandIn(type, G);
  }

  // ---- hit detection ---------------------------------------------------------
  function freshMatrices(e) {
    if (e.matFrame === frame) return;
    e.matFrame = frame; A.syncRoot(e); e.robot.root.updateMatrixWorld(true);
  }
  /** Distance along a ray to one hitbox, or -1. */
  function rayBox(hb, origin, dir, maxDist) {
    const m = hb.node.matrixWorld.elements;
    if (hb.shape === 'sphere') {
      const r = hb.radius * Math.hypot(m[0], m[1], m[2]);
      const ox = origin.x - m[12], oy = origin.y - m[13], oz = origin.z - m[14];
      const b = ox * dir.x + oy * dir.y + oz * dir.z, c = ox * ox + oy * oy + oz * oz - r * r;
      if (c > 0 && b > 0) return -1;
      const disc = b * b - c;
      if (disc < 0) return -1;
      const t = Math.max(0, -b - Math.sqrt(disc));
      return t <= maxDist ? t : -1;
    }
    _inv.copy(hb.node.matrixWorld).invert();
    _o.copy(origin).applyMatrix4(_inv);
    const ie = _inv.elements, dx = dir.x * ie[0] + dir.y * ie[4] + dir.z * ie[8], dy = dir.x * ie[1] + dir.y * ie[5] + dir.z * ie[9], dz = dir.x * ie[2] + dir.y * ie[6] + dir.z * ie[10];
    const h = hb.half;
    let t0 = 0, t1 = maxDist;
    for (let a = 0; a < 3; a++) {
      const o = a === 0 ? _o.x : a === 1 ? _o.y : _o.z, d = a === 0 ? dx : a === 1 ? dy : dz, hh = a === 0 ? h.x : a === 1 ? h.y : h.z;
      if (Math.abs(d) < 1e-9) { if (o < -hh || o > hh) return -1; continue; }
      let a0 = (-hh - o) / d, a1 = (hh - o) / d;
      if (a0 > a1) { const s = a0; a0 = a1; a1 = s; }
      if (a0 > t0) t0 = a0;
      if (a1 < t1) t1 = a1;
      if (t0 > t1) return -1;
    }
    return t0;
  }
  /** Closest hitbox along a ray. `shooter`: skip that unit and everything on its side (machine against machine fire). */
  function cast(origin, dir, maxDist, shooter) {
    let best = maxDist, found = false;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (shooter && (e === shooter || e.friendly === shooter.friendly)) continue;
      const cfg = e.cfg, cy = e.pos.y + (cfg.fly ? 0 : cfg.ceiling ? -cfg.height * 0.5 : cfg.height * 0.5), R = Math.max(cfg.height * 0.5, cfg.radius) + 0.9;
      const ox = e.pos.x - origin.x, oy = cy - origin.y, oz = e.pos.z - origin.z;
      const along = ox * dir.x + oy * dir.y + oz * dir.z;
      if (along < -R || along > best + R) continue;
      if (ox * ox + oy * oy + oz * oz - along * along > R * R) continue;
      freshMatrices(e);
      const hbs = e.robot.hitboxes;
      for (let k = 0; k < hbs.length; k++) {
        const t = rayBox(hbs[k], origin, dir, best);
        if (t < 0 || t >= best) continue;
        best = t; found = true;
        rayHit.enemy = e; rayHit.part = hbs[k].part || 'body'; rayHit.mult = hbs[k].mult ?? PART_MULT[rayHit.part] ?? 1;
      }
    }
    if (!found) return null;
    rayHit.distance = best; rayHit.point.copy(origin).addScaledVector(dir, best);
    return rayHit;
  }

  // ---- life cycle ------------------------------------------------------------
  function destroy(e, opts) {
    e.alive = false; e.hp = 0;
    A.shots.cancel(e); A.fx.hide(e); A.squads.remove(e);
    const i = list.indexOf(e); if (i >= 0) list.splice(i, 1);
    if (e.friendly) A.friendlies = Math.max(0, A.friendlies - 1);
    e.state = 'destroyed'; e.sub = ''; e.shielded = false;
    e.robot.setShield?.(false); e.robot.setState?.('offline'); e.robot.setAllegiance?.('offline');
    _c.set(e.pos.x, e.pos.y + (e.cfg.fly ? 0 : e.cfg.height * 0.55), e.pos.z);
    let pieces = null;
    try { pieces = e.robot.destroy?.() || null; } catch (err) { console.warn('[enemies] robot.destroy failed', err); }
    G.vfx?.explosion?.(_c, e.cfg.radius * 2.4, { color: 0xffb060 });
    if (G.vfx?.robotDebris) G.vfx.robotDebris(pieces, _c, e);                  // a VFX system that wants the pieces takes them
    else {
      G.vfx?.debris?.(_c, e.type === 'aegis' ? 16 : 8, 'robot');
      if (pieces && pieces.length) { if (pieces[0].mesh && pieces[0].velocity && A.stepDebris) A.fx.wreckage(pieces, _c); else A.fx.scatter(pieces, _c); }
    }
    A.emit('enemy:destroyed', e, { weapon: opts?.weapon || null });
    G.bus.emit('noise', { pos: e.pos, radius: 24, kind: 'explosion', source: 'enemy' });
    wrecks.push(e); e.wreckT = 0; e.fallV = 0;
  }
  function remove(e, silent) {
    const i = list.indexOf(e); if (i >= 0) list.splice(i, 1);
    if (e.alive) { e.alive = false; A.squads.remove(e); if (e.friendly) A.friendlies = Math.max(0, A.friendlies - 1); }
    A.shots.cancel(e); A.fx.release(e);
    try { e.robot.dispose?.(); } catch (err) { if (!silent) console.warn('[enemies] robot.dispose failed', err); }
    e.robot.root.removeFromParent();
  }

  const api = A.api = {
    /** Live machines (destroyed ones leave this list at once). Do not mutate. */
    list,
    /** Tuning tables, for tools and UI. */
    types: TYPES,
    /**
     * Spawn a machine.
     * @param {'drone'|'hound'|'trooper'|'turret'|'aegis'} type
     * @param {THREE.Vector3|number[]} pos feet position (ground units snap to the nav grid; a drone given a ground point hovers above it)
     * @param {{ group?:string, patrol?:(THREE.Vector3|number[])[], yaw?:number, alert?:boolean, friendly?:boolean }} [opts]
     * @returns {object|null} enemy: { id, unit, type, pos, hp, maxHp, state, shielded, group, alive, ... }
     */
    spawn(type, pos, opts = {}) {
      const ceiling = type === 'turret_ceiling' || (type === 'turret' && opts.mount === 'ceiling');
      if (ALIAS[type]) type = ALIAS[type];
      let cfg = TYPES[type];
      if (!cfg) { console.warn(`[enemies] unknown type "${type}"`); return null; }
      if (ceiling) cfg = CEILING;
      refreshDifficulty();
      const n = ++uid, unit = 10 + ((n * 37) % 90);
      const robot = makeRobot(type, unit, ceiling ? 'ceiling' : undefined);
      const e = {
        id: `${type}-${n}-${unit}`, uid: n, unit: robot.unit ?? unit, type, cfg, group: opts.group || 'default', robot,
        pos: v3(pos, new THREE.Vector3()), vel: new THREE.Vector3(), yaw: opts.yaw || 0, speed: 0, turn: 0,
        hp: cfg.hp * A.diff.hp, maxHp: cfg.hp * A.diff.hp, alive: true, state: '', sub: '', shielded: false, friendly: !!opts.friendly, bornFriendly: !!opts.friendly,
        radius: cfg.radius, aimY: cfg.aimY, eyeY: cfg.eye, isPlayer: false,
        // navigation
        size: cfg.size, node: -1, navVersion: -1, path: null, pathI: 0, goal: new THREE.Vector3(), hasGoal: false, moveSpeed: 0, face: null,
        pathPending: false, pathDone: false, unreachable: false, repathT: 0, doorV: 0, pgx: 0, pgz: 0, progT: 0, progX: 0, progZ: 0, stuckN: 0, stuckTime: 0, stuck: false,
        feel: n % 3, floorY: undefined, ceilY: Infinity, direct: true, blockedT: 0,
        // senses
        target: null, aware: 0, vis: false, sees: false, seenT: -100, visT: -100, tdist: 999, lookYaw: opts.yaw || 0, scanning: false,
        lkp: new THREE.Vector3(), lkpVel: new THREE.Vector3(), hasLkp: false, glimpse: new THREE.Vector3(), glimpseT: -100, recallT: -100,
        heardPos: new THREE.Vector3(), heardT: -100, heardKind: '', heardStrong: false, heardNew: false,
        // brain
        stateT: 0, subT: 0, thinkAcc: (n % 10) * 0.01, moveAcc: 0, lod: 0, home: new THREE.Vector3(), homeYaw: opts.yaw || 0, aimYaw: opts.yaw || 0, turnScale: 1,
        patrol: (opts.patrol || []).map((p) => v3(p, new THREE.Vector3())), patrolI: 0, wait: 0, laps: 0, scanT: 0, turnT: 6,
        focus: new THREE.Vector3(), focusStrong: false, lookPt: new THREE.Vector3(), searchN: 0, looked: false, reactT: 0.5, lostT: 0,
        order: null, orderT: 0, orderPos: new THREE.Vector3(), ordered: false, squad: null, side: 1, role: '', retargetT: 0, lastHitBy: null,
        // combat
        cooldown: A.rand(0.2, 0.9), flinchT: 0, stunT: 0, stunPrev: 'idle', hackT: 0, shieldHp: 0, shieldT: 0, lastHitT: -100, lastFireT: -100, tokenT: 0,
        atk: null, atkKind: '', atkT: 0, atkDur: 0, burstLeft: 0, shotT: 0, shotN: 0, bursts: 0, burst0: 0, blindT: 0, sigma: 0.03, errX: 0, errY: 0,
        aimPoint: new THREE.Vector3(), aimInit: false, ring: null,
        cover: null, coverNode: -1, coverTX: 0, coverTZ: 0, exposedT: 0, cycles: 0, hideT: 0, movedShot: false, openT: 4, strafeT: 0, retreated: false, fallback: new THREE.Vector3(),
        leaping: false, leapFrom: new THREE.Vector3(), leapTo: new THREE.Vector3(), leapNode: -1, leapT: 0, leapDur: 0.5, leapHit: false, windT: 0.5, recoverT: 1,
        orbitA: 0, orbitR: 10, checkT: 0, stompT: 2,
        fxLaser: null, fxGlow: null, matFrame: -1, aimNode: null, wreckT: 0, fallV: 0, stride: 0, stepT: -1, realSteps: false,
      };
      // place it
      if (cfg.fly) {
        const g = G.physics?.groundAt?.(e.pos.x, e.pos.z, e.pos.y + 0.5, 30);
        if (g && e.pos.y - g.y < 1.2) e.pos.y = g.y + cfg.hover;
      } else if (!cfg.fixed) A.mover.ensureNode(e);
      e.home.copy(e.pos); if (cfg.fly) e.home.y -= cfg.hover;
      if (cfg.fly && e.patrol.length === 0) e.home.copy(e.pos).y -= cfg.hover;
      let vol = 0;
      for (const hb of robot.hitboxes || []) {                                // the biggest hull box: other machines aim here
        if (hb.part !== 'body' && hb.part !== 'torso' && hb.part !== 'core') continue;
        const v = hb.shape === 'sphere' ? 4.19 * hb.radius ** 3 : 8 * hb.half.x * hb.half.y * hb.half.z;
        if (v > vol) { vol = v; e.aimNode = hb.node; }
      }
      A.syncRoot(e); G.scene.add(robot.root);
      if ('onStep' in robot) { e.realSteps = true; robot.onStep = () => { if (e.lod === 0 && A.now - e.stepT > 0.14) { e.stepT = A.now; A.emit('enemy:step', e); } }; }
      robot.setAllegiance?.(e.friendly ? 'friendly' : 'hostile');
      if (e.friendly) A.friendlies++;
      list.push(e); A.squads.add(e);
      if (cfg.shield) A.setShield(e, true, true);
      A.emit('enemy:spawn', e);
      syncTarget(); e.target = e.friendly ? null : target;
      brain.setState(e, e.patrol.length ? 'patrol' : 'idle');
      if (opts.alert && !e.friendly && target.alive) { e.lkp.copy(target.pos); e.hasLkp = true; e.focus.copy(target.pos); e.aware = 1; brain.setState(e, 'combat'); }
      return e;
    },
    /** Spawn every entry the world kit registered for a group (G.world.spawns), resolving patrol anchors. */
    spawnGroup(group, opts = {}) {
      const out = [];
      for (const s of G.world?.spawns?.(group) || []) {
        const patrol = (s.patrol || []).map((p) => (typeof p === 'string' ? G.world.anchor?.(p)?.pos : p)).filter(Boolean);
        const yaw = s.yaw ?? (s.yawDeg != null ? (s.yawDeg * Math.PI) / 180 : 0);
        const e = api.spawn(s.type, s.pos, { group, patrol, yaw, alert: opts.alert, friendly: s.friendly });
        if (e) out.push(e);
      }
      return out;
    },
    /** Number of hostile machines still running, in one group or in all. */
    alive(group) { let n = 0; for (let i = 0; i < list.length; i++) if (!list[i].bornFriendly && (group == null || list[i].group === group)) n++; return n; },
    /** Remove machines without drops, effects or events (a group, or everything). */
    clear(group) {
      for (let i = list.length - 1; i >= 0; i--) if (group == null || list[i].group === group) remove(list[i], true);
      for (let i = wrecks.length - 1; i >= 0; i--) if (group == null || wrecks[i].group === group) { remove(wrecks[i], true); wrecks.splice(i, 1); }
      if (group == null) { A.squads.reset(); A.shots.clear(); A.fx.clear(); A.friendlies = 0; setCombat('calm', 0, true); }
    },
    /**
     * Ray against every machine's hitboxes (for the player's weapons). `dir` normalised.
     * The result object is reused between calls. -> { enemy, point, distance, part, mult } | null
     */
    raycast(origin, dir, maxDist = 500) { return cast(origin, dir, maxDist, null); },
    /** Machines whose body is within `r` metres of a point (new array). */
    inRadius(pos, r) {
      const out = [];
      for (let i = 0; i < list.length; i++) { const e = list[i]; _v.set(e.pos.x, e.pos.y + (e.cfg.fly ? 0 : e.cfg.height * 0.5), e.pos.z); if (_v.distanceTo(pos) <= r + e.cfg.radius) out.push(e); }
      return out;
    },
    /**
     * Hurt a machine. `amount` is final (apply the part multiplier from raycast() before calling).
     * An encrypted shield soaks the hit instead (enemy.hp does not change) until it is broken or decrypted.
     * @param {{ point?:THREE.Vector3, dir?:THREE.Vector3, weapon?:string, crit?:boolean, source?:object }} [opts]
     * @returns {{ dealt:number, shielded:boolean, destroyed:boolean, crit:boolean }}
     */
    damage(e, amount, opts = {}) {
      const res = { dealt: 0, shielded: false, destroyed: false, crit: !!opts.crit };
      if (!e || !e.alive || !(amount > 0)) return res;
      e.lastHitT = A.now; e.lastHitBy = opts.source || null;
      // whoever was hit knows roughly where it came from
      if (!e.friendly && e.state !== 'combat' && e.state !== 'alert' && e.state !== 'stunned') {
        const src = opts.source?.pos || (target.alive ? target.pos : null);
        if (src) { e.order = 'alert'; e.orderT = A.now + 0.15; e.orderPos.copy(src); }
      }
      if (e.shielded) {
        res.shielded = true; e.shieldHp -= amount;
        if (opts.point) e.robot.shieldHit?.(opts.point);
        if (e.shieldHp <= 0) { A.setShield(e, false); e.shieldT = e.cfg.shieldDown; e.flinchT = 1.2; A.shots.cancel(e, 1.5); e.robot.flinch?.(opts.dir); }
        return res;
      }
      res.dealt = Math.min(e.hp, amount); e.hp -= res.dealt;
      e.robot.flinch?.(opts.dir);
      if (opts.crit || amount >= e.maxHp * 0.14) {
        e.flinchT = Math.max(e.flinchT, e.type === 'aegis' ? 0.15 : 0.4);
        if (e.atk === 'windup' && !e.cfg.fixed && e.type !== 'aegis') A.shots.cancel(e, 0.5);
      }
      brain.tactics.hit(e, amount);
      A.emit('enemy:damaged', e, { amount: res.dealt, crit: res.crit, weapon: opts.weapon || null });
      if (e.hp <= 0) { destroy(e, opts); res.destroyed = true; }
      return res;
    },
    /** Freeze a machine for `seconds` (arc hits, nova). */
    stun(e, seconds) {
      if (!e || !e.alive || !(seconds > 0)) return false;
      A.shots.cancel(e, 0.5); A.squads.release(e); e.leaping = false;
      brain.stun(e, seconds);
      A.emit('enemy:servo', e); G.bus.emit('enemy:stunned', { enemy: e, type: e.type, pos: e.pos, seconds });
      return true;
    },
    /** Drop a machine's encrypted shield for `seconds`. Returns false for machines without one. */
    decrypt(e, seconds) {
      if (!e || !e.alive || !e.cfg.shield) return false;
      e.shieldT = Math.max(seconds, e.shielded ? 0 : e.shieldT);
      if (e.shielded) { A.setShield(e, false); e.flinchT = 1; A.shots.cancel(e, 1.2); }
      return true;
    },
    /** Turn a machine against its own side for `seconds`. */
    hack(e, seconds) {
      if (!e || !e.alive || !(seconds > 0)) return false;
      if (!e.friendly) A.friendlies++;
      e.friendly = true; e.hackT = Math.max(e.hackT, seconds); e.target = null; e.order = null; e.aware = 0; e.retargetT = 0;
      A.shots.cancel(e, 0.4); A.squads.release(e);
      e.robot.setAllegiance?.('friendly');
      brain.setState(e, 'idle');
      G.bus.emit('enemy:hacked', { enemy: e, type: e.type, pos: e.pos, seconds });
      return true;
    },
    /** End a hack early (also called when its timer runs out). */
    unhack(e) {
      if (!e || !e.alive || !e.friendly || e.bornFriendly) return;
      e.friendly = false; e.hackT = 0; e.target = target; e.retargetT = 0; A.friendlies = Math.max(0, A.friendlies - 1);
      A.shots.cancel(e, 0.6);
      e.robot.setAllegiance?.('hostile');
      e.aware = 0.5; brain.setState(e, e.cfg.fixed ? 'idle' : 'return');
      G.bus.emit('enemy:hacked', { enemy: e, type: e.type, pos: e.pos, seconds: 0 });
    },
    /** The shielded machine the player is looking at (for the LINK decrypt prompt), or the nearest one in the fight. */
    shieldedTarget() {
      const p = target.ref; if (!p || !target.alive) return null;
      const fwd = p.forward && p.forward.isVector3 ? p.forward : null;
      let best = null, bs = Infinity;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (!e.shielded || e.friendly) continue;
        _v.set(e.pos.x - p.pos.x, e.pos.y + e.cfg.aimY - (p.pos.y + target.eyeY), e.pos.z - p.pos.z);
        const d = _v.length(); if (d > 45 || d < 0.01) continue;
        const dot = fwd ? _v.dot(fwd) / d : 0.5;
        if (dot < 0.2 && !(e.state === 'combat' && d < 14)) continue;
        const s = d * (1.6 - dot);
        if (s < bs) { bs = s; best = e; }
      }
      return best;
    },
    /** 'story' | 'standard' | 'veteran'. Follows the profile slice 'prefs' unless set here. */
    get difficulty() { return diffName; },
    set difficulty(v) { if (DIFFICULTY[v]) { diffName = v; diffForced = true; A.diff = DIFFICULTY[v]; } },
    /** 'calm' | 'tension' | 'combat' (the last combat:state emitted). */
    get combatState() { return combat; },
    /** Highest detection meter among calm machines, 0..1, for a HUD stealth cue. */
    get detection() { let m = 0; for (let i = 0; i < list.length; i++) { const e = list[i]; if (!e.friendly && e.state !== 'combat' && e.aware > m) m = e.aware; } return m; },
    /** What the machines are fighting: the player adapter ({ pos, vel, alive, ref, ... }). */
    get target() { return target; },
    /** Restart the AI's random stream; with no machines left, unit numbering restarts too (session start, tests). */
    reseed(seed = 0x2e0a0) { A.rnd = mulberry32(seed); if (!list.length) uid = 0; },
    /** Internals for the dev helpers and tests. */
    _: A,
  };

  // ---- combat state ----------------------------------------------------------
  function setCombat(state, n, force) {
    if (state === combat && n === hostiles && !force) return;
    const changed = state !== combat || (state === 'combat' && n !== hostiles);
    combat = state; hostiles = n;
    if (changed) G.bus.emit('combat:state', { state, hostiles: n });
  }
  function evalCombat(dt) {
    let engaged = 0, wary = 0;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.friendly) continue;
      if (e.state === 'combat' || e.state === 'alert') engaged++;
      else if (e.state === 'search' || e.state === 'investigate' || e.state === 'suspicious' || e.aware > 0.4) wary++;
    }
    const want = engaged ? 'combat' : wary ? 'tension' : 'calm';
    const rank = want === 'combat' ? 2 : want === 'tension' ? 1 : 0, cur = combat === 'combat' ? 2 : combat === 'tension' ? 1 : 0;
    if (rank >= cur) { combatHold = 0; setCombat(want, engaged); return; }
    combatHold += dt;                                                         // stepping down waits a moment, so music does not flap
    if (combatHold > (cur === 2 ? 2.5 : 2)) { combatHold = 0; setCombat(want, engaged); }
  }

  // ---- per-frame update ------------------------------------------------------
  function update(dt) {
    frame++; A.now = G.time.now; A.pathBudget = 2;
    if (A.fake) A.fake.update(dt);
    syncTarget();
    const cam = A.viewer || G.camera?.position || target.pos;   // A.viewer: a test can stand in for the camera
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      // full rate near the camera or near whatever the machines are fighting (the same place, outside dev tools)
      const dx = e.pos.x - cam.x, dz = e.pos.z - cam.z, tx = e.pos.x - target.pos.x, tz = e.pos.z - target.pos.z, d2 = Math.min(dx * dx + dz * dz, tx * tx + tz * tz);
      const lod = e.lod = d2 < LOD_NEAR * LOD_NEAR ? 0 : d2 < LOD_MID * LOD_MID ? 1 : 2;
      e.thinkAcc += dt;
      if (e.thinkAcc >= THINK[lod]) { const t = e.thinkAcc; e.thinkAcc = 0; brain.think(e, t); if (!e.alive) { i--; continue; } }
      // movement: every frame near the player, every other frame further out, four times a second when far
      e.moveAcc += dt;
      const cfg = e.cfg;
      if (e.leaping) { brain.tactics.frame(e, e.moveAcc); e.moveAcc = 0; }
      else if (lod === 0 || (lod === 1 && (frame + e.uid) % 2 === 0) || e.moveAcc >= 0.25) {
        let h = e.moveAcc; e.moveAcc = 0;
        if (cfg.fixed) A.mover.stepFixed(e, h);
        else if (cfg.fly) { while (h > 0) { const s = Math.min(h, 0.05); A.mover.stepDrone(e, s); h -= s; } }
        else if (lod === 2 && !e.atk) A.mover.stepFar(e, h);
        else if (e.stunT > 0) { e.vel.set(0, 0, 0); e.speed = 0; }
        else { while (h > 0) { const s = Math.min(h, 0.05); A.mover.stepGround(e, s); h -= s; } }
      }
      if (e.atk) A.shots.update(e, dt);
      if (lod < 2 || e.atk) {
        A.syncRoot(e);
        if (lod === 0 || (frame + e.uid) % 2 === 0) {
          animP.speed = e.speed; animP.turn = e.turn;
          animP.alert0to1 = e.state === 'combat' || e.state === 'alert' ? 1 : e.aware;
          if (e.atk) animP.aim = e.aimPoint;
          else if (e.state === 'combat' && e.target && e.lostT < 3) animP.aim = lookAim.set(e.focus.x, e.focus.y + (cfg.fly || cfg.fixed ? 0 : e.target.aimY), e.focus.z);
          else if (e.face) animP.aim = lookAim.set(e.face.x, e.face.y + (e.face === e.lookPt && !cfg.fixed ? cfg.eye : 0), e.face.z);
          else if (e.scanning) animP.aim = lookAim.set(e.pos.x - Math.sin(e.lookYaw) * 8, e.pos.y + cfg.eye, e.pos.z - Math.cos(e.lookYaw) * 8);
          else animP.aim = null;
          e.robot.animate(lod === 0 ? dt : dt * 2, animP);
        }
        // footsteps for audio: one event per stride, near the player only
        if (lod === 0 && !e.realSteps && !cfg.fly && !cfg.fixed && e.speed > 0.6) {
          e.stride += e.speed * dt;
          if (e.stride > (e.type === 'aegis' ? 1.5 : e.type === 'hound' ? 1.9 : 1.15)) { e.stride = 0; A.emit('enemy:step', e); }
        }
      }
    }
    A.shots.tick(dt); A.fx.tick(dt); A.squads.update();
    combatT += dt; if (combatT >= 0.25) { evalCombat(combatT); combatT = 0; }
    // wrecks: a downed drone drops, then every wreck is cleared after a few seconds
    for (let i = wrecks.length - 1; i >= 0; i--) {
      const e = wrecks[i]; e.wreckT += dt;
      if (e.cfg.fly && e.wreckT < 3) {
        const floor = (e.floorY ?? e.pos.y - 3) + 0.25;
        if (e.pos.y > floor) { e.fallV += 14 * dt; e.pos.y = Math.max(floor, e.pos.y - e.fallV * dt); e.robot.root.position.copy(e.pos); }
      }
      if (e.wreckT < 4.5) e.robot.animate?.(dt, animP);
      if (e.wreckT > 7) { remove(e, true); wrecks.splice(i, 1); }
    }
  }

  // ---- listening to the world ---------------------------------------------------
  G.bus.on('noise', (p) => { if (p && p.pos) A.perception.hear(p.pos, p.radius || 10, p.kind || 'impact', p.source); });
  G.bus.on('weapon:fire', (p) => { if (p && p.pos && G.time.now - A.perception.lastShotT > 0.05) A.perception.hear(p.pos, 36, 'shot'); });
  G.bus.on('hit:world', (p) => { if (p && p.point && p.source === 'player') A.perception.hear(p.point, 9, 'impact'); });
  G.bus.on('profile:changed', () => { diffForced = false; refreshDifficulty(); });

  return {
    api, A, update,
    async loadModels() {
      if (params.has('standin')) return false;
      try {
        const m = await import('./models/index.js');
        createRobot = m.createRobot || m.default?.createRobot || (typeof m.default === 'function' ? m.default : null);
        A.stepDebris = m.stepDebris || null;
      } catch { createRobot = null; }
      return !!createRobot;
    },
    refreshDifficulty,
  };
}

let sys = null;
export default {
  name: 'enemies', always: false,
  init(G) { sys = createEnemies(G); G.enemies = sys.api; },
  async ready(G) {
    const real = await sys.loadModels();
    if (G.dev && !real) console.info('[enemies] robot models not loaded: using stand-ins');
    const fake = params.has('aifake') || params.has('aitest');
    if (G.dev && (fake || !G.player)) {
      try { const m = await import('../dev/ai-fakeplayer.js'); sys.A.fake = m.create(G); sys.A.forceFake = fake; }
      catch (e) { console.warn('[enemies] dev target not loaded', e); }
    }
    if (G.dev && params.has('aitest')) {
      try { (await import('../dev/ai-scenarios.js')).install(G); } catch (e) { console.warn('[enemies] test scenarios not loaded', e); }
    }
  },
  start(G) { G.enemies.clear(); sys.refreshDifficulty(); G.enemies.reseed(); },
  reset(G) { G.enemies.clear(); },
  update(dt, G) { if (dt > 0) sys.update(dt); },
};
