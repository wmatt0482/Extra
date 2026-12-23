// The behaviour state machine every machine runs (about ten thinks a second near the player, slower far away).
//
//   idle / patrol ──(glimpse or noise)──> suspicious ──> investigate ──(nothing found)──> return ──> idle / patrol
//        │                                    │                │
//        └────────────(player identified)─────┴────────────────┴──> alert ──> combat ──(lost for a while)──> search
//                                                                     ▲          │                             │
//                                              squad order ───────────┘          └────────<── seen again ──────┘
//                                                                                        gave up ──> return
//
// 'combat' is delegated to tactics.js. 'stunned' freezes the machine and resumes where it left off.
// Public state names (enemy.state): idle, patrol, suspicious, investigate, alert, combat, search, return, stunned.
import * as THREE from 'three';
import { MODEL_STATE } from './types.js';
import { createTactics } from './tactics.js';

const _v = new THREE.Vector3();
const LOSE = { trooper: 6, hound: 5, drone: 5, turret: 3.2, aegis: 9 };      // seconds without sight before combat becomes a search
const CALM = { idle: 1, patrol: 1, return: 1 };
const PLAYER_NOISE = { shot: 1, step: 1, impact: 1 };

/** @param {object} A shared AI context */
export function createBrain(A) {
  const G = A.G, M = A.mover, P = A.perception, S = A.squads;
  const tactics = createTactics(A);

  /** Where a unit should go to stand "at" a ground point (drones hover above it). */
  const dest = (e, p) => (e.cfg.fly ? _v.set(p.x, p.y + e.cfg.hover, p.z) : p);

  function setState(e, state, sub = '') {
    const prev = e.state;
    if (prev === state) return;
    if (prev === 'combat') { A.shots.cancel(e, 0.3); S.release(e); S.unreserve(e); e.cover = null; e.leaping = false; }
    e.state = state; e.stateT = 0; e.sub = sub; e.subT = 0; e.scanning = false; e.stuck = false;
    e.robot.setState(MODEL_STATE[state] || state);
    switch (state) {
      case 'idle': M.stop(e); e.face = null; e.scanT = 0; e.turnT = A.rand(5, 9); break;
      case 'patrol': e.face = null; e.wait = 0; break;
      case 'suspicious': M.stop(e); e.face = e.focus; A.emit('enemy:servo', e); break;
      case 'investigate': e.face = null; e.searchN = 0; break;
      case 'alert':
        M.stop(e); e.face = e.focus; e.aware = 1;
        e.reactT = e.cfg.react * A.diff.react * (e.ordered ? 0.5 : 1);
        A.emit('enemy:alert', e);
        if (!e.ordered && e.target?.isPlayer) S.alert(e, e.lkp);
        e.ordered = false;
        break;
      case 'combat': e.sub = 'engage'; e.lostT = e.sees ? 0 : Math.min(e.lostT, 2); e.aware = 1; e.retreated = e.retreated && e.hp < e.maxHp * 0.3; break;
      case 'search': e.searchN = 0; e.face = null; break;
      case 'return': e.face = null; break;
      case 'stunned': M.stop(e); break;
    }
  }

  /** Hostiles go for the player unless a hacked machine is the nearer threat; hacked machines hunt hostiles. */
  function pickTarget(e) {
    if (!e.friendly && !A.friendlies) { e.target = A.target; return; }
    if (A.now < e.retargetT && e.target && e.target.alive) return;
    e.retargetT = A.now + 0.5;
    let best = e.friendly ? null : A.target, bd = e.friendly ? 45 * 45 : A.target.alive ? e.pos.distanceToSquared(A.target.pos) : Infinity;
    if (!e.friendly && !A.target.alive) best = null;
    for (let i = 0; i < A.list.length; i++) {
      const o = A.list[i];
      if (o === e || !o.alive || o.friendly === e.friendly) continue;
      let d = e.pos.distanceToSquared(o.pos);
      if (!e.friendly) d *= o === e.lastHitBy ? 0.35 : o.target === e ? 0.6 : 1.3;   // the player stays the priority unless a traitor is on this unit
      if (d < bd) { bd = d; best = o; }
    }
    if (best !== e.target) { e.target = best; e.lostT = 0; if (e.atk) A.shots.cancel(e, 0.3); }
  }

  /** Shared reactions of every calm state. Returns true when the state changed. */
  function notice(e) {
    if (e.sees) { e.focus.copy(e.lkp); setState(e, e.target.isPlayer ? 'alert' : 'combat'); return true; }
    if (e.friendly) return false;
    if (e.heardNew) {
      e.heardNew = false; e.focus.copy(e.heardPos); e.focusStrong = e.heardStrong;
      e.aware = Math.max(e.aware, e.heardStrong ? 0.55 : 0.36);
      setState(e, 'suspicious'); return true;
    }
    if (e.aware >= 0.35) { e.focus.copy(e.glimpse); e.focusStrong = false; setState(e, 'suspicious'); return true; }
    return false;
  }
  function lookAround(e) {
    const a = e.yaw + A.rand(0.9, 2.3) * (A.rnd() < 0.5 ? -1 : 1);
    e.lookPt.set(e.pos.x - Math.sin(a) * 6, e.pos.y, e.pos.z - Math.cos(a) * 6);
    e.face = e.lookPt;
  }
  const scan = (e, rate, width) => { e.scanning = true; e.scanT += 0.1; e.lookYaw = (e.cfg.fixed ? e.aimYaw : e.yaw) + Math.sin(e.scanT * rate + e.uid) * width; };

  const STATE = {
    idle(e, dt) {
      if (notice(e)) return;
      if (e.cfg.fixed) {                                                       // turrets sweep their arc
        e.scanT += dt;
        const a = e.homeYaw + Math.sin(e.scanT * e.cfg.sweep.speed + e.uid) * e.cfg.sweep.arc;
        e.lookPt.set(e.pos.x - Math.sin(a) * 20, e.pos.y + e.cfg.eye, e.pos.z - Math.cos(a) * 20); e.face = e.lookPt;
        return;
      }
      if (e.friendly) {                                                        // hacked: close in on the nearest hostile machine
        if (e.target && e.target.alive && !e.target.isPlayer) { M.moveTo(e, dest(e, e.target.pos), e.cfg.run * 0.85); e.face = null; } else M.stop(e);
        return;
      }
      if (Math.hypot(e.pos.x - e.home.x, e.pos.z - e.home.z) > 2) { setState(e, 'return'); return; }
      scan(e, 0.6, 0.8);
      e.turnT -= dt;
      if (e.turnT <= 0) {                                                      // shift the guard's facing now and then
        e.turnT = A.rand(6, 11);
        const a = e.homeYaw + A.rand(-0.9, 0.9);
        e.lookPt.set(e.pos.x - Math.sin(a) * 6, e.pos.y, e.pos.z - Math.cos(a) * 6); e.face = e.lookPt;
        A.emit('enemy:servo', e);
      }
    },
    patrol(e, dt) {
      if (notice(e)) return;
      const n = e.patrol.length;
      if (!n) { setState(e, 'idle'); return; }
      if (e.wait > 0) {                                                        // pause at the waypoint and look about
        e.wait -= dt; scan(e, 1.1, 0.9);
        if (e.wait <= 0) e.patrolI = (e.patrolI + 1) % n;
        return;
      }
      M.moveTo(e, dest(e, e.patrol[e.patrolI]), e.cfg.walk); e.face = null;
      if (M.arrived(e, 0.8) || e.stuck) { e.stuck = false; M.stop(e); e.wait = A.rand(1.6, 3.4); e.laps += e.patrolI === n - 1 ? 1 : 0; }
    },
    suspicious(e) {
      if (e.sees) { e.focus.copy(e.lkp); setState(e, 'alert'); return; }
      if (e.heardNew) { e.heardNew = false; e.focus.copy(e.heardPos); e.focusStrong = e.focusStrong || e.heardStrong; }
      else if (e.vis) e.focus.copy(e.glimpse);
      e.face = e.focus;
      const hold = (e.focusStrong ? 0.6 : 1.4) * A.diff.react;
      if (e.stateT < hold) return;
      if (e.cfg.fixed) { if (e.stateT > 4.5 && e.aware < 0.35) setState(e, 'idle'); return; }
      setState(e, 'investigate');
    },
    investigate(e) {
      if (e.sees) { e.focus.copy(e.lkp); setState(e, 'alert'); return; }
      if (e.heardNew) { e.heardNew = false; e.focus.copy(e.heardPos); e.focusStrong = e.focusStrong || e.heardStrong; e.sub = ''; }
      if (e.sub === '') {
        M.moveTo(e, dest(e, e.focus), e.focusStrong ? e.cfg.run * 0.75 : e.cfg.walk * 1.35); e.face = null;
        if (M.arrived(e, 1.3) || e.stuck || e.stateT > 14) { e.stuck = false; M.stop(e); e.sub = 'look'; e.subT = 0; e.searchN = 0; lookAround(e); }
      } else {
        scan(e, 2.2, 0.6);
        if (e.subT > 1.5) { e.subT = 0; if (++e.searchN >= 3) { giveUp(e, false); return; } lookAround(e); }
      }
      if (e.stateT > 24) giveUp(e, false);
    },
    alert(e) {
      if (e.sees) e.focus.copy(e.lkp);
      e.face = e.focus;
      if (e.stateT >= e.reactT) setState(e, 'combat');
    },
    combat(e, dt) {
      const t = e.target;
      if (!t || !t.alive) { e.aware = 0; e.hasLkp = false; setState(e, e.friendly || e.cfg.fixed ? 'idle' : 'return'); return; }
      if (e.sees) e.lostT = 0; else { e.lostT += dt; if (t.isPlayer) S.recall(e); }
      if (!e.sees && e.heardNew && PLAYER_NOISE[e.heardKind]) { e.lkp.copy(e.heardPos); e.hasLkp = true; }
      e.heardNew = false;
      if (e.lostT > LOSE[e.type] * A.diff.search && !e.atk && !e.leaping) {
        if (e.cfg.fixed) { giveUp(e, true); return; }
        setState(e, t.isPlayer ? 'search' : 'idle'); return;
      }
      tactics[e.type](e, dt);
    },
    search(e) {
      if (e.sees) { A.emit('enemy:servo', e); setState(e, 'combat'); return; }
      if (e.heardNew) { e.heardNew = false; if (PLAYER_NOISE[e.heardKind]) { e.lkp.copy(e.heardPos); e.sub = ''; e.searchN = Math.min(e.searchN, 1); } }
      if (S.recall(e)) e.sub = '';
      if (e.stateT > 17 * A.diff.search) { giveUp(e, true); return; }
      if (e.sub === '') {                                                      // go to the next place worth checking
        if (e.searchN === 0) e.focus.copy(e.lkp);
        else if (e.searchN === 1 && e.lkpVel.lengthSq() > 1) { _v.copy(e.lkpVel).setY(0).normalize().multiplyScalar(7).add(e.lkp); e.focus.copy(G.nav?.nearest(_v, { radius: 4, size: e.size }) || e.lkp); }
        else e.focus.copy(G.nav?.randomNear(e.lkp, 11, { size: e.size, rnd: A.rnd }) || e.lkp);
        e.sub = 'go'; e.subT = 0;
      }
      if (e.sub === 'go') {
        M.moveTo(e, dest(e, e.focus), e.cfg.run * 0.8 * A.diff.speed); e.face = null;
        if (M.arrived(e, 1.4) || e.stuck || e.subT > 9) { e.stuck = false; M.stop(e); e.sub = 'look'; e.subT = 0; lookAround(e); }
      } else {
        scan(e, 2.2, 0.6);
        if (e.subT > 0.8 && !e.looked) { e.looked = true; lookAround(e); }
        if (e.subT > 1.6) { e.searchN++; e.sub = ''; e.looked = false; }
      }
    },
    return(e) {
      if (notice(e)) return;
      const p = e.patrol.length ? e.patrol[e.patrolI] : e.home;
      M.moveTo(e, dest(e, p), e.cfg.walk * 1.25);
      if (M.arrived(e, 0.9) || e.stuck) {
        e.stuck = false;
        if (e.patrol.length) setState(e, 'patrol');
        else { setState(e, 'idle'); e.lookPt.set(e.pos.x - Math.sin(e.homeYaw) * 6, e.pos.y, e.pos.z - Math.cos(e.homeYaw) * 6); e.face = e.lookPt; }
      }
    },
    stunned() {},
  };

  /** Stop looking. `lost`: the unit had identified the player (emits the canonical 'enemy:lost'). */
  function giveUp(e, lost) {
    e.aware = lost ? 0.3 : 0.15; e.hasLkp = false; e.lostT = 0;
    if (lost) A.emit('enemy:lost', e); else G.bus.emit('enemy:calm', { enemy: e, type: e.type, pos: e.pos });
    setState(e, e.cfg.fixed ? 'idle' : 'return');
  }

  const brain = {
    setState, tactics,
    /** One decision step for one unit. `dt` is the time since its last think. */
    think(e, dt) {
      e.stateT += dt; e.subT += dt;
      if (e.cooldown > 0) e.cooldown -= dt;
      if (e.flinchT > 0) e.flinchT -= dt;
      if (e.cfg.shield && !e.shielded) { e.shieldT -= dt; if (e.shieldT <= 0) A.setShield(e, true); }
      if (e.hackT > 0) { e.hackT -= dt; if (e.hackT <= 0) A.api.unhack(e); }
      if (e.stunT > 0) {
        e.stunT -= dt;
        if (e.stunT > 0) return;
        e.stunT = 0;
        const back = e.stunPrev;
        setState(e, back === 'combat' || back === 'alert' || back === 'search' ? 'combat' : e.cfg.fixed ? 'idle' : 'return');
        if (e.state === 'combat') e.lostT = 0;
      }
      pickTarget(e);
      if (!e.scanning) e.lookYaw = e.cfg.fixed ? e.aimYaw : e.yaw;
      e.scanning = false;
      P.tick(e, dt);
      if (e.sees && e.target.isPlayer) S.report(e);
      if (e.order && A.now >= e.orderT) {
        e.order = null;
        if (e.state !== 'combat' && e.state !== 'alert' && !e.friendly) { e.lkp.copy(e.orderPos); e.hasLkp = true; e.focus.copy(e.orderPos); e.ordered = true; setState(e, 'alert'); }
      }
      STATE[e.state](e, dt);
    },
    /** Freeze a unit for `seconds`; it resumes its fight (or walks home) afterwards. */
    stun(e, seconds) {
      if (e.state !== 'stunned') e.stunPrev = e.state;
      e.stunT = Math.max(e.stunT, seconds);
      setState(e, 'stunned');
    },
    /** True for states in which a unit has no idea anyone is around. */
    isCalm: (e) => !!CALM[e.state],
  };
  return brain;
}
