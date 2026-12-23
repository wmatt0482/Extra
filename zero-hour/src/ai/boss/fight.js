// WARDEN PRIME: the fight. One instance per spawn(). It owns the machine, the pylons, the markers and the state
// machine: intro -> (fight <-> stagger) -> change of stage -> ... -> ending -> done. Numbers are in tuning.js,
// attacks in attacks.js. The player's arithmetic matters in every stage:
//   1 Lockdown  three couplers behind encrypted plates: a LINK decrypt opens one, shots break it
//   2 Feedback  a field fed by three pylons: overcharged shots (or the Nova pulse) trip them, then its radiators open
//   3 Zero      the reactor is open and it advances; now and then it encrypts itself again and needs one more decrypt
import * as THREE from 'three';
import { clamp, angleDelta, mulberry32 } from '../../core/util.js';
import { DIFF, STAGE_HP, STAGE_NAME, MULT, OVERCHARGE_BONUS, ATTACK, PLAYBOOK, REST, RANGE } from './tuning.js';
import { createMarkers } from './markers.js';
import { createPylons } from './pylons.js';
import { createAttacks } from './attacks.js';
import { createGround } from './ground.js';
import { createWarden } from '../models/warden.js';

export const NAME = 'WARDEN PRIME';
const GROUP = 'boss.adds', _a = new THREE.Vector3(), _b = new THREE.Vector3(), _go = new THREE.Vector3(), _go2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const v3 = (p) => (Array.isArray(p) ? new THREE.Vector3(p[0], p[1], p[2]) : new THREE.Vector3(p.x, p.y, p.z));

/**
 * @param {object} G game context
 * @param {object} o { center, radius, pylons, onStage, onDefeated, stage, yaw, intro, collars } (see src/ai/boss.js)
 * @param {() => void} onGone called when the fight has been removed
 */
export function createFight(G, o, onGone) {
  const center = v3(o.center), radius = o.radius ?? 15, ground = createGround(G, center, radius);
  center.y = ground.floor;
  const body = createWarden(G), markers = createMarkers(G), pos = new THREE.Vector3(), cbs = [];
  G.scene.add(body.root);
  const diffName = () => (DIFF[G.enemies?.difficulty] ? G.enemies.difficulty : DIFF[G.prefs?.combat] ? G.prefs.combat : 'standard');
  let D = DIFF[diffName()];

  const lamp = G.gfx?.lights?.add?.({ type: 'point', pos: new THREE.Vector3(), color: 0xff7a22, intensity: 0, range: 11, priority: 3 }) || null;

  // ---- the machine as the rest of the game sees it
  let encrypted = false, exposeT = 0, coupler = 0, couplerHp = 0, stage = 1, phase = 'intro', phaseT = 0, stunT = 0, stunHold = 0, restT = 1.5, hold = false, gone = false;
  let yaw = o.yaw ?? 0, speed = 0, walk = 0, pathT = 0, lastKind = '', repeats = 0, rebootT = 0, pairs = 0, pairT = 0, gate = 0, hinted = {}, hudKey = 0, hudHp = -1, scoldT = 0, defeatedSent = false, pendingRestart = 0, fresh = true, stageSaid = 0;
  const rnd = mulberry32(o.seed ?? 20451);
  let blocked = false;
  const hit = { distance: 0, part: 'shell', mult: 1 };
  const machine = {
    id: 'warden-prime', unit: 0, type: 'warden', pos, alive: true, hp: D.hp, maxHp: D.hp, radius: 1.4, height: 4.4, friendly: false, group: 'boss', root: body.root, hitboxes: body.hitboxes,
    /** Encrypted. Also true for the one read after a shot that bounced off (pylon field, change of stage), so the hit marker shows a block. */
    get shielded() { const b = blocked; blocked = false; return encrypted || b; },
    raycast(origin, dir, max) {
      const h = body.raycast(origin, dir, max); if (!h) return null;
      hit.distance = h.distance; hit.part = h.part; hit.mult = h.shield ? 1 : partMult(h.part); return hit;
    },
    damage, stun, decrypt,
  };

  /** Multiplier for a part right now: weak points only count while they are open. */
  function partMult(part) {
    if (stage === 1) return !encrypted && part === (coupler === 2 ? 'chest' : `plate${coupler}`) ? MULT.plate : MULT.shell;
    if (stage === 2) return part === 'vent' && phase !== 'change' && !fielded() ? MULT.vent : MULT.shell;
    return part === 'chest' && !encrypted ? MULT.core : MULT.shell;
  }
  const fielded = () => stage === 2 && (pylons.live > 0 || phase === 'change' || phase === 'intro');

  /** Contract: amount is final (part multiplier and overcharge already applied by the weapon). */
  function damage(amount, opts = {}) {
    const none = { dealt: 0, shielded: true, destroyed: false, crit: false };
    if (!machine.alive || phase === 'ending' || phase === 'done') return { ...none, shielded: false };
    if (encrypted || fielded() || phase === 'change' || phase === 'intro') {
      blocked = !encrypted; body.shieldHit(opts.point || _a.copy(pos).setY(pos.y + 2.4));
      if (scoldT <= 0) { scoldT = 6; if (encrypted) say('locked', `Its shield is encrypted. Press ${key('wrist', 'Q')} to decrypt it.`); else if (fielded() && pylons.live) say('pylons', pylonHint()); }
      return none;
    }
   
    const crit = opts.weapon !== 'nova' && !!opts.crit, over = !!G.abilities?.overcharged && opts.weapon !== 'nova';
    let dmg = amount * (over && crit ? OVERCHARGE_BONUS : 1);
    const floor = stageFloor(), before = machine.hp;
    if (stage === 1) { dmg = Math.min(dmg, couplerHp); couplerHp -= dmg; }
    machine.hp = Math.max(floor, machine.hp - dmg);
    const dealt = before - machine.hp;
    body.flinch(opts.dir, crit ? 0.5 : 0.15);
    if (crit) { body.pulse = Math.max(body.pulse, 0.5); if (opts.point && rnd() < 0.5) G.vfx?.sparks?.(opts.point, UP, 4, 0xffb060); }
    if (stage === 1) { if (couplerHp <= 0.01) breakCoupler(); }
    else if (stage === 2) { if (machine.hp <= floor + 0.01) nextStage(3); }
    else if (machine.hp <= 0.01) { machine.hp = 0; powerDown(); }
    else checkGate();
    return { dealt, shielded: false, destroyed: false, crit };
  }

  /** Stop it for a while (the Nova pulse). Only when nothing protects it. */
  function stun(seconds) {
    if (!machine.alive || encrypted || fielded() || phase !== 'fight' || stunHold > 0) return false;
    stagger(clamp(seconds, 0.5, 4), 0.8); stunHold = 6 + seconds;
    G.bus.emit('enemy:stunned', { enemy: machine, pos }); return true;
  }

  /** A solved LINK decrypt (12 s) or the Nova pulse (4 s) drops the encryption. */
  function decrypt(seconds) {
    if (!encrypted || !machine.alive || phase === 'intro' || phase === 'change') return false;
    encrypted = false; body.setShield(false); G.bus.emit('enemy:shield', { enemy: machine, up: false, pos });
    if (stage === 1) {
      exposeT = seconds < 8 ? seconds + 2 : D.exposed; body.setOpen(coupler, true);
      G.audio?.play?.('rob_aegis_servo', { pos, volume: 1.2, pitch: 0.9 }); G.vfx?.smoke?.(body.point(`plate${coupler}`, _a), { count: 4, size: 0.6, life: 1, color: [0.8, 0.85, 0.9], alpha: 0.35 });
      stagger(1.4, 0.5); say('plate', 'A coupler is open. Aim for the amber light.');
    } else { gate++; body.want.core = 1; body.setOpen(2, true); stagger(2, 0.7); }
    attacks.cancel(); return true;
  }

  // ---- parts of the fight
  const B = {
    G, body, markers, machine, pos, center, radius, floor: ground.floor, rnd, falling: [],
    get D() { return D; }, get stage() { return stage; },
    player: () => G.player,
    chest: (out) => { const P = G.player; return out.set(P.pos.x, P.pos.y + (P.crouched ? 0.75 : 1.15), P.pos.z); },
    hurt: (amount, kind) => { restT = Math.max(restT, 0.8 * D.mercy); return G.player?.damage?.(amount * D.dmg, { from: machine, kind }) ?? 0; },
  };
  const attacks = createAttacks(B);
  const pylons = createPylons(G, {
    positions: (o.pylons || []).map(v3), floor: ground.floor, collars: o.collars,
    onTrip(i, left) {
      body.stagger(0.5); hudKey = 0;
      if (left) { say(`trip${left}`, left === 1 ? 'One pylon left.' : `${left} pylons left.`); return; }
      fieldDown();
    },
    onBlocked() { if (scoldT <= 0) { scoldT = 6; say('pylons', pylonHint()); } },
  });
  const key = (action, fallback) => G.input?.label?.(action) || fallback;
  const pylonHint = () => ((G.charge?.cores ?? 1) > 0 ? `Its pylons only trip to an overcharged shot. Press ${key('abilityOvercharge', '1')}, then shoot a pylon.` : `You need a charge core to overcharge. Press ${key('wrist', 'Q')} and solve one.`);
  function say(id, text) { if (hinted[id] && G.time.now - hinted[id] < 14) return; hinted[id] = G.time.now; G.bus.emit('ui:toast', { text, kind: 'info' }); }
  const stageFloor = () => (stage === 1 ? STAGE_HP[2] : stage === 2 ? STAGE_HP[3] : 0) * machine.maxHp;

  function lock() { encrypted = true; body.want.field = 0; body.setShield(true); G.bus.emit('enemy:shield', { enemy: machine, up: true, pos }); }
  function stagger(seconds, k = 1) { stunT = Math.max(stunT, seconds); body.stagger(k); attacks.cancel(); restT = 0.35 * D.rest; }

  function breakCoupler() {
    const i = coupler; body.setBroken(i); body.point(`plate${i}`, _a);
    G.vfx?.explosion?.(_a, 1.3, { color: 0xffb040, scorch: false }); G.vfx?.sparks?.(_a, UP, 22, 0xffc060);
    G.audio?.play?.('explosion_small', { pos: _a, volume: 1 }); G.audio?.play?.('rob_aegis_hurt', { pos, volume: 1.3, pitch: 0.75 });
    G.bus.emit('boss:coupler', { index: i, left: 2 - i, pos: _a });
    coupler++;
    if (coupler > 2) { machine.hp = stageFloor(); nextStage(2); return; }
    couplerHp = machine.hp - (STAGE_HP[1] - ((STAGE_HP[1] - STAGE_HP[2]) * (coupler + 1)) / 3) * machine.maxHp;
    exposeT = 0; stagger(3.2, 1.3); relockT = 2.6;
  }
  let relockT = 0;

  function fieldDown() {
    rebootT = D.reboot; body.setShield(false); body.want.field = 0; body.want.rads = 1; stagger(3.4, 1.4);
    G.bus.emit('enemy:shield', { enemy: machine, up: false, pos });
    G.audio?.play?.('power_off', { pos, volume: 1.3, pitch: 0.8 }); G.audio?.play?.('steam_burst', { pos, volume: 1.2 });
    for (const n of ['radL', 'radR']) G.vfx?.smoke?.(_a.setFromMatrixPosition(body.bones[n].matrixWorld).setY(pos.y + 4), { count: 7, size: 1.1, life: 2, rise: 1.6, color: [0.85, 0.88, 0.92], alpha: 0.4 });
    say('field', 'Its field is down. Hit the amber radiators on its back.');
  }
  function fieldUp(n) { if (stage === 2 && !pylons.list.length && rebootT > 0) return; rebootT = 0; pylons.power(n); body.want.rads = 0; body.want.field = 1; body.setShield(true); G.bus.emit('enemy:shield', { enemy: machine, up: true, pos }); if (pairs < D.dronePairs) pairT = 2.5; }

  function checkGate() {
    // stage 3: at even steps of the remaining bar it encrypts itself once more
    const n = D.gates, at = STAGE_HP[3] * (1 - (gate + 1) / (n + 1)) * machine.maxHp;
    if (gate < n && machine.hp <= at) { machine.hp = Math.max(1, machine.hp); body.want.core = 0; body.setOpen(2, false); stagger(1.8, 0.8); lock(); say('gate', `It has encrypted itself again. Press ${key('wrist', 'Q')} to decrypt.`); }
  }

  /** Two drones from the edge of the hall. Never more than one pair at a time. */
  function sendPair() {
    if (!G.enemies?.spawn || (G.enemies.alive?.(GROUP) ?? 0) > 0) return false;
    pairs++;
    for (const s of [-1, 1]) {
      const P = G.player.pos, r = radius * 0.6; let a = Math.atan2(pos.x - P.x, pos.z - P.z) + s * 0.9;
      for (let k = 0; k < 8; k++, a += s * 0.35) { _a.set(center.x + Math.sin(a) * r, ground.floor + 3.1, center.z + Math.cos(a) * r); if (!G.physics?.overlapSphere?.(_a, 0.7)) break; }
      G.enemies.spawn('drone', _a, { group: GROUP, alert: true });
    }
    G.audio?.play?.('spot_alarm', { pos: center, volume: 0.7 }); return true;
  }
  function clearAdds() { G.enemies?.clear?.(GROUP); }

  // ---- stages
  /** Put everything where the stage begins. */
  function enterStage(n, intro = false) {
    stage = n; D = DIFF[diffName()]; const frac = machine.maxHp ? machine.hp / machine.maxHp : 1; if (machine.maxHp !== D.hp) { machine.maxHp = D.hp; machine.hp = frac * D.hp; }
    exposeT = 0; relockT = 0; gate = 0; pairs = 0; pairT = 0; rebootT = 0; repeats = 0; hudKey = 0;
    machine.hp = STAGE_HP[n] * machine.maxHp;
    for (let i = 0; i < 3; i++) { body.setOpen(i, false); body.setBroken(i, n > 1); }
    body.want.core = 0; body.want.rads = 0;
    if (n === 1) { coupler = 0; couplerHp = ((STAGE_HP[1] - STAGE_HP[2]) / 3) * machine.maxHp; pylons.show(false); if (!intro) lock(); }
    else if (n === 2) { encrypted = false; pylons.show(true); fieldUp(); pairT = 6; if (!pylons.list.length) fieldDown(); }
    else { encrypted = false; pylons.kill(); pylons.show(false); body.setShield(false); body.want.field = 0; body.want.core = 1; body.setOpen(2, true); if (D.drones[3]) pairT = 9; }
  }
  function announce() { G.bus.emit('boss:stage', { stage, name: STAGE_NAME[stage] }); try { o.onStage?.(stage, boss); } catch (e) { console.error('[boss] onStage failed', e); } }
  function nextStage(n) {
    phase = 'change'; phaseT = 0; stunT = 0; attacks.cancel(); clearAdds(); body.stagger(1.8); body.setShield(false); encrypted = false;
    pending = n; body.want.rads = 0;
    body.point('core', _a); G.vfx?.explosion?.(_a.setY(pos.y + 3), 2.2, { color: 0xffa040, scorch: false }); G.vfx?.shockwave?.(_b.copy(pos).setY(pos.y + 0.1), 6, 0x8478ff);
    G.audio?.play?.('explosion_large', { pos, volume: 0.9 }); G.audio?.play?.('rob_aegis_alert', { pos, volume: 1.4, pitch: 0.6, delay: 0.9 }); G.gfx?.shake?.(0.6);
  }
  let pending = 0;

  /** Zero health: nothing explodes. The lights go out one after another and it kneels. */
  function powerDown() {
    phase = 'ending'; phaseT = 0; machine.alive = false; encrypted = false; stunT = 0; attacks.cancel(); clearAdds(); pylons.kill(); pylons.show(false);
    for (const f of B.falling) f.m.drop(); B.falling.length = 0; G.projectiles?.clear?.('enemy');
    body.setShield(false); body.stagger(1.2); body.setOpen(2, true); body.want.rads = 0; body.ember = 1;
    G.hud?.boss?.set?.(0, { shielded: false, sub: 'Powering down' });
    G.audio?.play?.('rob_aegis_down', { pos, volume: 1.3, pitch: 0.7 }); G.audio?.play?.('power_off', { pos, volume: 1.2, pitch: 0.7, delay: 0.7 }); G.audio?.music?.setState?.('silence');
  }

  function hud() {
    const H = G.hud?.boss; if (!H || phase === 'ending' || phase === 'done') return;
    const live = pylons.live, k = stage * 1000 + (phase === 'intro' ? 100 : phase === 'change' ? 200 : 0) + (encrypted ? 50 : 0) + coupler * 10 + live;
    if (k !== hudKey) {
      const sub = phase === 'intro' ? 'Starting up' : phase === 'change' ? 'Changing mode' : stage === 1 ? `Coupler ${coupler + 1} of 3 open`
        : stage === 2 ? (live ? `Powered by ${live} pylon${live > 1 ? 's' : ''}` : 'Field down') : 'Reactor open';
      if (!hudKey) H.show({ name: NAME, sub, value: machine.hp / machine.maxHp, shielded: encrypted });
      hudKey = k; hudHp = machine.hp; H.set(machine.hp / machine.maxHp, { shielded: encrypted, sub });
    } else if (machine.hp !== hudHp) { hudHp = machine.hp; H.set(machine.hp / machine.maxHp); }
  }

  // ---- thinking
  function pickAttack(dist) {
    const P = G.player; if (dist < ATTACK.stomp.reach && Math.abs(P.pos.y - ground.floor) < 1.6 && lastKind !== 'stomp') return 'stomp';
    const book = PLAYBOOK[stage]; let sum = 0;
    const seen = G.physics?.lineOfSight?.(body.point('head', _b), B.chest(_go2)) ?? true;                       // hiding: it lobs over the cover instead
    const w = (k) => (!seen && (k === 'volley' || k === 'sweep') ? 0 : k === 'sectors' && (attacks.sectorOf() < 0 || P.pos.y > ground.floor + 0.6) ? 0 : k === lastKind && seen ? (repeats > 1 ? 0 : book[k] * 0.35) : book[k]);
    for (const k in book) sum += w(k);
    let r = rnd() * sum; for (const k in book) { r -= w(k); if (r <= 0) return k; }
    return 'lob';
  }
  /** Free to act: turn, walk, attack. */
  function think(dt) {
    const P = G.player; _a.subVectors(P.pos, pos); _a.y = 0; const dist = _a.length(), to = Math.atan2(-_a.x, -_a.z), off = angleDelta(yaw, to);
    const busy = attacks.busy, cur = attacks.current;
    // turning: slower while it is winding up, held still once the aim has locked
    const free = !busy || (cur.phase === 'wind' && cur.t < cur.W * attacks.lockAt(cur)), rate = D.turn * (busy ? 0.55 : 1);
    if (free) yaw += clamp(off * 2.6, -rate, rate) * dt;
    // walking: only between attacks
    let want = 0;
    if (!busy) {
      const [near, far] = RANGE[stage]; pathT -= dt;
      if (stage === 2) { if (pathT <= 0) { pathT = 0.7; ground.nearest(center.x, center.z, _b); hasGo = Math.hypot(_b.x - pos.x, _b.z - pos.z) > 1.4 && ground.step(pos, _b, _go); } want = hasGo ? D.walk : 0; }
      else if (dist > far) { if (pathT <= 0) { pathT = 0.6; ground.nearest(P.pos.x, P.pos.z, _b); hasGo = ground.step(pos, _b, _go); } want = hasGo ? (stage === 3 ? D.advance : D.walk) : 0; }
      else if (dist < near && stage === 1) { _b.copy(pos).addScaledVector(_a.normalize(), -1.2); if (ground.free(_b.x, _b.z)) { _go.copy(_b); want = D.walk * 0.7; } }
    }
    move(dt, want);
    if (busy || hold) return;
    restT -= dt;
    if (restT <= 0 && Math.abs(off) < 0.9 && P.alive) {
      const kind = pickAttack(dist); repeats = kind === lastKind ? repeats + 1 : 0; lastKind = kind;
      attacks.begin(kind); restT = REST[stage] * D.rest;
    }
  }
  let hasGo = false;
  function move(dt, want) {
    walk += clamp(want - walk, -3 * dt, 1.8 * dt); speed = walk;
    if (walk < 0.02) { walk = want ? walk : 0; return; }
    const dx = _go.x - pos.x, dz = _go.z - pos.z, d = Math.hypot(dx, dz); if (d < 0.05) return;
    const s = Math.min(d, walk * dt), nx = pos.x + (dx / d) * s, nz = pos.z + (dz / d) * s;
    if (ground.free(nx, nz) || !ground.free(pos.x, pos.z)) { pos.x = nx; pos.z = nz; } else pathT = 0;
  }
  /** It is solid: ease the player out of its footprint. */
  function shove(dt) {
    const P = G.player; if (!P?.alive || P.pos.y > pos.y + 3.6 || P.pos.y < pos.y - 1) return;
    const dx = P.pos.x - pos.x, dz = P.pos.z - pos.z, d = Math.hypot(dx, dz), R = 1.45; if (d >= R) return;
    const k = Math.min(R - d, 5 * dt) / (d || 1); P.pos.x += (d ? dx : 1) * k; P.pos.z += dz * k;
  }

  function endingStep(dt) {
    const t = phaseT;
    if (t > 0.9 && body.mode !== 'offline') { body.want.kneel = 1; body.setState('offline'); G.audio?.play?.('rob_aegis_servo', { pos, volume: 1.2, pitch: 0.5 }); }
    if (t > 2.9 && t - dt <= 2.9) { G.audio?.play?.('rob_aegis_step', { pos, volume: 1.4, pitch: 0.55 }); G.audio?.play?.('steam_burst', { pos, volume: 0.8 }); G.gfx?.shake?.(0.3); G.vfx?.smoke?.(_a.copy(pos).setY(pos.y + 0.2), { count: 10, size: 1.4, spread: 2.2, color: [0.5, 0.48, 0.46], alpha: 0.35 }); }
    if (t > 3.4 && t - dt <= 3.4) G.hud?.boss?.hide?.();
    body.ember = t < 4 ? 1 : Math.max(0.16, 1 - (t - 4) / 5);
    if (t > 4.2 && !defeatedSent) {
      defeatedSent = true; phase = 'done'; G.audio?.music?.setState?.('explore');
      G.bus.emit('boss:defeated', {}); try { o.onDefeated?.(boss); } catch (e) { console.error('[boss] onDefeated failed', e); }
    }
  }

  // ---- the handle the mission holds
  const boss = {
    name: NAME, machine, root: body.root, body, pos, pylons, attacks, markers, ground,
    get hp() { return machine.hp; }, get maxHp() { return machine.maxHp; }, get stage() { return stage; }, get shielded() { return encrypted; },
    /** 'intro' | 'fight' | 'change' | 'ending' | 'done' */
    get phase() { return phase; }, get alive() { return machine.alive; }, get yaw() { return yaw; }, get coupler() { return coupler; }, get staggered() { return stunT > 0; }, get gate() { return gate; }, get removed() { return gone; },
    get tuning() { return D; },
    /** Start again at the beginning of a stage (default: the current one). Health, shields, pylons and helpers are reset; the player is not moved. */
    restart(n = stage) { if (gone) return boss; begin(clamp(n | 0, 1, 3), false); return boss; },
    /** Take the machine and everything it brought out of the world. Safe to call twice. */
    remove() {
      if (gone) return; gone = true; attacks.cancel(); clearAdds(); for (const c of cbs) c?.(); pylons.dispose(); markers.dispose(); lamp?.remove?.(); B.falling.length = 0;
      G.enemies?.unregister?.(machine); machine.alive = false; if (defeatedSent || hudKey) G.hud?.boss?.hide?.(); if (!defeatedSent) G.audio?.music?.setState?.('explore'); body.dispose(); onGone?.(boss);
    },
    /** Dev and tests: force one attack now. */
    attack(kind) { if (phase === 'fight') { stunT = 0; attacks.begin(kind); } },
    /** Dev and tests: hold every new attack. */
    set passive(v) { hold = !!v; }, get passive() { return hold; },
    update, get waiting() { return pendingRestart; },
  };

  function begin(n, intro) {
    attacks.cancel(); clearAdds(); for (const f of B.falling) f.m.drop(0.05); B.falling.length = 0; G.projectiles?.clear?.('enemy');
    defeatedSent = false; pendingRestart = 0; machine.alive = true; machine.maxHp = 0; stunT = 0; stunHold = 0; walk = 0; restT = 1.6; hinted = {}; lastKind = '';
    D = DIFF[diffName()]; machine.maxHp = D.hp; machine.hp = D.hp;
    ground.nearest(o.at ? v3(o.at).x : center.x, o.at ? v3(o.at).z : center.z, pos);
    const P = G.player?.pos; yaw = o.yaw ?? (P ? Math.atan2(-(P.x - pos.x), -(P.z - pos.z)) : 0);
    body.want.kneel = 0; body.setState('active'); body.ember = 0;
    if (intro) body.sleep(); else { body.is.kneel = 0; body.power = 1; }
    if (intro) body.setState('offline');
    enterStage(n, intro);
    phase = 'intro'; phaseT = intro ? 0 : 2; fresh = intro; stageSaid = 0; hudKey = 0;
    G.audio?.music?.setState?.('boss'); G.enemies?.register?.(machine);
    place(1 / 60);
  }

  function place(dt) { body.root.position.copy(pos); body.root.rotation.y = yaw; body.animate(dt, { speed, aim: aimPoint(), alert: phase === 'ending' || phase === 'done' ? 0 : phase === 'intro' ? 0.6 : 1 }); }
  /** One virtual light: the beam while it fires, the reactor while it is open, the ember at the end. */
  function glow() {
    if (!lamp) return; const a = attacks.current, beam = a?.kind === 'sweep' ? attacks.progress : 0, core = body.is.core * (body.want.kneel ? body.ember : 1);
    body.point(beam > 0.2 ? 'sweep' : 'core', lamp.pos); lamp.pos.x -= Math.sin(yaw) * 1.3; lamp.pos.z -= Math.cos(yaw) * 1.3;
    lamp.intensity = beam > 0.2 ? 14 * beam : 9 * core * (0.9 + 0.1 * Math.sin(phaseT * 9)); lamp.color?.setHex?.(beam > 0.2 ? 0xff4a30 : 0xff8a34);
  }
  function aimPoint() {
    if (!G.player || phase === 'ending' || phase === 'done' || stunT > 0 || (phase === 'intro' && phaseT < 1.6)) return null;
    return attacks.aim || B.chest(_b);
  }

  function update(dt) {
    if (gone || !(dt > 0)) return;
    phaseT += dt; scoldT -= dt; stunHold -= dt; blocked = false; dt = Math.min(dt, 0.1);
    const cine = G.state.mode === 'cutscene';
    if (!stageSaid) { stageSaid = stage; announce(); if (gone) return; }
    if (phase === 'intro') {
      if (fresh && phaseT < 2) { if (phaseT > 0.7 && body.mode === 'offline') { body.setState('active'); body.want.kneel = 0; G.audio?.play?.('power_on', { pos, volume: 1.3, pitch: 0.7 }); G.audio?.play?.('rob_aegis_alert', { pos, volume: 1.4, pitch: 0.55, delay: 1.3 }); } }
      else if (fresh) { fresh = false; if (stage === 1) lock(); }
      if (phaseT > 3.2 && !cine) { phase = 'fight'; if (stage === 1) say('locked', `Its shield is encrypted. Press ${key('wrist', 'Q')} to decrypt it.`); else if (stage === 2) say('pylons', pylonHint()); }
    } else if (phase === 'change') {
      if (phaseT > 1.7 && pending) { const n = pending; pending = 0; enterStage(n); announce(); if (gone) return; }
      if (phaseT > 3.4 && !cine) { phase = 'fight'; restT = 1.2; if (stage === 2) say('pylons', pylonHint()); else say('core', 'Its reactor is open. Aim for the light in its chest.'); }
    } else if (phase === 'ending') endingStep(dt);
    if (gone) return;

    body.urgent = (exposeT > 0 && exposeT < 3.5) || (rebootT > 0 && rebootT < 5);
    if (phase === 'fight') {
      if (cine) { attacks.cancel(); move(dt, 0); }
      else {
        if (stunT > 0) { stunT -= dt; move(dt, 0); } else think(dt);
        attacks.update(dt);
        if (relockT > 0 && (relockT -= dt) <= 0) { body.setOpen(coupler - 1, false); lock(); }
        if (exposeT > 0 && stage === 1 && (exposeT -= dt) <= 0) { body.setOpen(coupler, false); lock(); say('again', 'The plate has closed. Decrypt it again.'); }
        if (rebootT > 0 && pylons.list.length) { rebootT -= dt; pylons.reboot(1 - rebootT / D.reboot); if (rebootT <= 0) { fieldUp(D.back); say('back', D.back === 1 ? 'A pylon is back. Trip it again.' : 'Pylons are back. Trip them again.'); } }
        if (pairT > 0 && !hold && (pairT -= dt) <= 0 && !sendPair()) pairT = 3;
        shove(dt);
      }
      body.setState(stunT > 0.25 ? 'stunned' : 'active');
    } else if (phase !== 'ending' && phase !== 'done') { move(dt, 0); shove(dt); if (phase === 'change') body.setState(phaseT < 1.5 ? 'stunned' : 'active'); }
    if (phase === 'done' || phase === 'ending') { shove(dt); speed = walk = 0; }
    for (let i = B.falling.length - 1; i >= 0; i--) { const f = B.falling[i]; f.t += dt; f.m.prog(Math.min(1, f.t / f.T)); if (f.t >= f.T) { f.m.land(0.3); B.falling.splice(i, 1); } }
    place(dt); pylons.update(dt, body.sinks()); markers.update(dt); glow(); hud();
  }

  body.onStep = (i, p) => {
    G.audio?.play?.('rob_aegis_step', { pos: p, volume: 1.1, pitch: 0.72 });
    const d = G.player ? G.player.pos.distanceTo(p) : 99; if (d < 22) G.gfx?.shake?.(0.22 * (1 - d / 22));
    G.vfx?.smoke?.(p, { count: 2, size: 0.6, life: 0.9, spread: 0.8, color: [0.5, 0.48, 0.45], alpha: 0.22 });
  };
  cbs.push(G.bus.on('player:down', () => { if (phase === 'done' || phase === 'ending') return; pendingRestart = stage; hold = true; attacks.cancel(); }));
  cbs.push(G.bus.on('player:respawn', () => { if (gone) return; const n = pendingRestart; hold = false; if (n) begin(n, false); }));
  begin(clamp((o.stage ?? 1) | 0, 1, 3), o.intro ?? (o.stage ?? 1) === 1);
  return boss;
}
