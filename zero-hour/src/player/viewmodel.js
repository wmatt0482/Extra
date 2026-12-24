// First-person view: the four weapons, gloved arms and the LINK wrist computer, drawn in G.gfx.viewScene and
// animated in code (sway, walk and sprint, recoil, reloads, switching, aiming, charge-up, damage, landing).
// Also the flashlight (F) and the lance scope. Publishes G.viewmodel. Registered by weapons.js.
//   models/parts.js  modelling kit and materials      models/arms.js   hands, sleeves, LINK
//   models/guns-a.js VOLT-9, PULSE                     models/guns-b.js ARC, RAIL
//   viewanim.js      springs, tracks, reload choreography     viewfx.js  muzzle flash, scope overlay
import * as THREE from 'three';
import { WEAPONS } from './weapondefs.js';
import { buildVolt, buildPulse } from './models/guns-a.js';
import { buildArc, buildRail } from './models/guns-b.js';
import { buildHand, buildArm, standbyScreen } from './models/arms.js';
import { setGlow } from './models/parts.js';
import { Spring, track, segment, RELOADS, smooth, damp, clamp } from './viewanim.js';
import { createMuzzleFlash, createScope } from './viewfx.js';

const OVER_COLOR = 0xfff2b0;
const _v = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();
/** A pose from a position, the direction of the fingers and the direction the back of the hand faces. */
function pose(pos, x, y) {
  _x.fromArray(x).normalize(); _z.crossVectors(_x, _y.fromArray(y)).normalize(); _y.crossVectors(_z, _x);
  return { p: new THREE.Vector3().fromArray(pos), q: new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(_x, _y, _z)), m: new THREE.Matrix4() };
}
const local = (o) => { const a = pose(o.pos, o.x, o.y); a.m.compose(a.p, a.q, _v.set(1, 1, 1)); return a; };

const GRIP_R = { pos: [-0.064, -0.052, 0.03], x: [0.97, -0.17, -0.16], y: [0.08, 0.3, 0.95] };
// where the right thumb lies on the left of the frame, and the web of the hand behind the back strap (gun space)
const THUMB_R = [[-0.056, -0.012, -0.002], [-0.024, -0.008, -0.0225], [0.007, -0.006, -0.023]], WEB_R = [-0.056, -0.016, 0.008];
const REST_L = pose([-0.2, -0.46, -0.3], [0.5, 0.3, -0.8], [-0.5, 0.6, 0.2]);
const RAISED_L = pose([0.184, 0.012, -0.23], [0.995, 0.03, 0.02], [0, -0.04, -1]);
const ELBOW_R = new THREE.Vector3(0.33, -0.44, 0.16), ELBOW_L = new THREE.Vector3(-0.3, -0.46, 0.06), ELBOW_L_UP = new THREE.Vector3(-0.3, -0.004, -0.262);

export default {
  name: 'viewmodel', always: false,
  /** @param {object} G */
  init(G) {
    const bus = G.bus, viewScene = G.gfx?.viewScene;
    const root = new THREE.Group(); root.name = 'viewmodel'; root.visible = false; G.bus.on('game:mode', (e) => { if (e.mode === 'title' || e.mode === 'boot') root.visible = false; });
    const vm = G.viewmodel = {
      root, wristRaised: false, models: {},
      /** Raise or lower the LINK wrist computer. The weapon lowers out of the way while it is up. */
      setWristRaised(on) { vm.wristRaised = !!on; },
      /** Texture shown on the LINK's 4:3 screen (the puzzle system draws it). null returns to the standby card. */
      setWristScreen(tex) { screenTex = tex || standby; if (link) { link.screen.material.map = screenTex; link.screen.material.needsUpdate = true; } },
      /** Flashlight state. Assign to switch it. */
      get flashlight() { return lightOn; },
      set flashlight(v) { setLight(!!v); },
      /** World position that lines up with the weapon's muzzle on screen. @param {THREE.Vector3} out @returns {THREE.Vector3|null} */
      muzzleWorld(out) {
        if (!shown || !G.camera || hidden > 0.6) return null;
        const d = Math.max(0.35, -muzzleView.z), k = Math.tan((G.camera.fov * Math.PI) / 360) / Math.tan((viewFov * Math.PI) / 360);
        return out.set((muzzleView.x / -muzzleView.z) * k * d, (muzzleView.y / -muzzleView.z) * k * d, -d).applyQuaternion(G.camera.quaternion).add(G.camera.position);
      },
      /** Dev: { gun:[x,y,z,rx,ry,rz], reload:0..1, weapon:id, hands:false } overrides the animation for screenshots. */
      debug: null,
    };
    if (!viewScene) return;      // no renderer (unit tests): the API above still answers
    viewScene.add(root);
    const viewFov = G.gfx.viewCamera?.fov || 55;

    // ---- rig --------------------------------------------------------------------------------------------
    const gun = new THREE.Group(), yaw = new THREE.Group(); yaw.rotation.y = Math.PI / 2; gun.add(yaw); root.add(gun);
    const models = vm.models;
    for (const build of [buildVolt, buildPulse, buildArc, buildRail]) {
      const m = build(); models[m.id] = m; m.group.visible = false; yaw.add(m.group);
      if (m.gripL) m.gripL.l = local(m.gripL);
      m.cellHand.l = local(m.cellHand);
      m.reload = RELOADS[m.reloadStyle];
    }
    const gr = local(GRIP_R), toHand = gr.m.clone().invert(), inHand = (p) => _v.fromArray(p).applyMatrix4(toHand).toArray();
    const handR = buildHand('grip', false, { thumb: THUMB_R.map(inHand), web: inHand(WEB_R) }), handL = buildHand('cup', true), armR = buildArm(false), armL = buildArm(true);
    handR.position.copy(gr.p); handR.quaternion.copy(gr.q); yaw.add(handR);
    root.add(armR, handL, armL);
    const link = armL.userData.link, standby = standbyScreen();
    let screenTex = standby; link.screen.material.map = standby;
    const flash = createMuzzleFlash(); yaw.add(flash.group);
    const scope = createScope(); root.add(scope.mesh);

    // ---- state ------------------------------------------------------------------------------------------
    let shown = null, clk = 0, lastYaw = 0, lastPitch = 0, hidden = 1, sprintW = 0, lowerW = 0, wr = 0, vyLag = 0, swayX = 0, swayY = 0, moveX = 0;
    const BEAM = 85;      // flashlight, candela
    let slideT = 0, pumpT = -1, fireGlow = 0, lightOn = false, lightHandle = null;
    const kick = { z: new Spring(300, 24), r: new Spring(240, 20), roll: new Spring(200, 16), y: new Spring(260, 22), side: new Spring(200, 18) };
    const land = new Spring(170, 17), flinchR = new Spring(150, 14), flinchP = new Spring(150, 14);
    const muzzleView = new THREE.Vector3(0.15, -0.1, -0.7), tA = new THREE.Vector3(), tB = new THREE.Vector3(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), seg = {};
    const g6 = [0, 0, 0, 0, 0, 0], c5 = [0, 0, 0, 0, 1], p1 = [0], elbow = new THREE.Vector3(), lightPos = new THREE.Vector3(), lightDir = new THREE.Vector3(0, 0, -1);

    function show(id) {
      if (shown) shown.group.visible = false;
      shown = models[id] || models.sidearm; shown.group.visible = true;
      flash.group.position.fromArray(shown.muzzle); flash.setColor(WEAPONS[shown.id].color);
      slideT = 0; pumpT = -1;
    }
    function setLight(on) {
      if (on === lightOn) return;
      lightOn = on;
      if (on && !lightHandle && G.gfx?.lights?.add) lightHandle = G.gfx.lights.add({ type: 'spot', pos: [0, 0, 0], dir: [0, 0, -1], angle: 0.46, penumbra: 0.7, color: 0xe6efff, intensity: BEAM, range: 34, priority: 4, castShadow: true });
      if (lightHandle) lightHandle.enabled = on;
      bus.emit('player:flashlight', { on });
    }

    /** View-space pose of the left hand for one keyframe target. */
    function handTarget(at, p, q) {
      if (at === 'rest' || (at === 'grip' && !shown.gripL)) { p.copy(REST_L.p); q.copy(REST_L.q); return; }
      const parent = at === 'cell' ? shown.cell : (shown.gripL.parent || yaw), l = at === 'cell' ? shown.cellHand.l : shown.gripL.l;
      _m.multiplyMatrices(parent.matrixWorld, l.m); _m.decompose(p, q, _v);
    }
    /** Point an arm from the wrist of a hand back toward an elbow position. */
    function aimArm(arm, hand, el) {
      hand.getWorldPosition(_v); arm.position.copy(_v);
      _x.subVectors(_v, el).normalize();
      hand.getWorldQuaternion(qA); _y.set(0, 1, 0).applyQuaternion(qA);
      _z.crossVectors(_x, _y).normalize(); _y.crossVectors(_z, _x);
      arm.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
    }

    // ---- events -----------------------------------------------------------------------------------------
    bus.on('weapon:fire', (e) => {
      const d = WEAPONS[e.id]; if (!d || !shown) return;
      const P = G.player, k = d.recoil.kick * (1 - 0.45 * (P?.ads || 0)) * (0.55 + 0.45 * (e.power ?? 1));
      kick.z.kick(k * 0.95); kick.r.kick(k * 2.6); kick.y.kick(k * 0.22); kick.roll.kick((Math.random() - 0.5) * k * 1.6); kick.side.kick((Math.random() - 0.5) * k * 0.5);
      if (e.id === 'sidearm') slideT = 1;
      if (e.id === 'scatter') pumpT = 0;
      fireGlow = 1;
      flash.fire(shown.flash * (0.75 + 0.25 * (e.power ?? 1)) * (G.settings.get('reduceFlashes') ? 0.5 : 1), e.overcharged ? OVER_COLOR : d.color);
    });
    bus.on('weapon:switch', () => { kick.z.reset(); kick.r.reset(); });
    bus.on('player:land', (e) => land.kick(-clamp(e.speed || 0, 0, 16) * 0.03));
    bus.on('player:jump', () => land.kick(0.14));
    bus.on('player:damage', (e) => { const s = clamp((e.amount || 10) / 30, 0.25, 1); flinchR.kick((Math.random() < 0.5 ? -1 : 1) * s * 1.9); flinchP.kick(s * 1.4); });
    bus.on('weapon:empty', () => kick.r.kick(-0.5));

    this.start = () => { show(G.weapons?.view?.id || 'sidearm'); hidden = 1; wr = 0; vm.wristRaised = false; lastYaw = G.player?.yaw || 0; lastPitch = G.player?.pitch || 0; for (const s of Object.values(kick)) s.reset(); land.reset(); };
    this.reset = () => { setLight(false); vm.wristRaised = false; wr = 0; scope.set(0, 0, 0); };

    // ---- per frame --------------------------------------------------------------------------------------
    this.update = (dt, G) => {
      const P = G.player, W = G.weapons, view = W?.view, dbg = vm.debug;
      if (!P || !view) { root.visible = false; return; }
      root.visible = G.state.mode !== 'menu' && G.state.mode !== 'boot' && G.state.mode !== 'title' && !!G.session?.active;
      const pdt = Math.min(P.dt || dt, 0.05), udt = Math.min(G.time.unscaledDt || dt, 0.05), set = G.settings;
      clk += pdt;
      if (!shown) show(view.id);
      const id = dbg?.weapon || view.id;
      if (shown.id !== id && (view.phase !== 'holster' || dbg?.weapon)) show(id);
      const def = WEAPONS[shown.id], ads = view.ads, model = shown;

      // flashlight
      if (G.state.mode === 'play' && G.input.context === 'game' && P.alive && G.input.pressed('flashlight')) setLight(!lightOn);
      if (lightHandle && lightOn) {
        lightDir.lerp(P.forward, clamp(udt * 16, 0, 1)).normalize();
        _x.crossVectors(P.forward, _y.set(0, 1, 0)).normalize();
        lightPos.copy(P.eye).addScaledVector(_x, 0.14).addScaledVector(lightDir, 0.1); lightPos.y -= 0.12;
        lightHandle.pos.copy(lightPos); lightHandle.dir.copy(lightDir);
        // the beam eases off close to a wall, the way eyes adapt, so that pale walls and panels keep their detail
        const wall = G.physics?.ready ? G.physics.raycast(lightPos, lightDir, 5, { staticOnly: true }) : null, want = BEAM * clamp(Math.pow((wall ? wall.distance : 5) / 5, 1.3), 0.09, 1);
        lightHandle.intensity += (want - lightHandle.intensity) * clamp(udt * 9, 0, 1);
      }

      // weights
      const reloading = view.reload >= 0, switching = view.phase !== 'none';
      sprintW = damp(sprintW, P.sprinting && P.speed > 5.4 && !reloading && ads < 0.1 && W.moveScale > 0.95 ? 1 : 0, 9, pdt);
      const wantLow = P.mantling || P.climbing || !P.alive || vm.wristRaised || P.control === false;
      lowerW = damp(lowerW, wantLow ? 1 : 0, wantLow ? 12 : 9, vm.wristRaised ? udt : pdt);
      wr = clamp(wr + (vm.wristRaised ? udt : -udt) / 0.3, 0, 1);
      const wrK = smooth(wr), headBob = clamp(set.get('headBob') ?? 1, 0, 1.5);

      // look sway: the weapon trails the view a little
      let dYaw = P.yaw - lastYaw; if (dYaw > Math.PI) dYaw -= Math.PI * 2; else if (dYaw < -Math.PI) dYaw += Math.PI * 2;
      const dPitch = P.pitch - lastPitch; lastYaw = P.yaw; lastPitch = P.pitch;
      const inv = pdt > 1e-5 ? 1 / pdt : 0;
      swayX = damp(swayX, clamp(dYaw * inv * 0.012, -0.07, 0.07), 11, pdt); swayY = damp(swayY, clamp(dPitch * inv * 0.012, -0.06, 0.06), 11, pdt);
      // strafe lean and vertical lag
      const cy = Math.cos(P.yaw), sy = Math.sin(P.yaw), lateral = P.vel.x * cy - P.vel.z * sy;
      moveX = damp(moveX, clamp(lateral / 7.4, -1, 1), 8, pdt);
      vyLag = damp(vyLag, P.grounded ? 0 : clamp(P.vel.y, -9, 9), 9, pdt);

      // base pose: hip to sights
      const hip = model.hip, aimK = 1 - ads, bobK = (0.35 + 0.65 * headBob) * (1 - 0.86 * ads);
      let px = hip.pos[0] * aimK, py = hip.pos[1] * aimK - model.sightY * ads, pz = hip.pos[2] * aimK + model.adsZ * ads;
      let rx = hip.rot[0] * aimK, ry = hip.rot[1] * aimK, rz = hip.rot[2] * aimK;
      // idle breathing
      const idle = 1 - 0.75 * ads;
      py += Math.sin(clk * 1.55) * 0.0016 * idle; px += Math.sin(clk * 0.8 + 1) * 0.0009 * idle; rx += Math.sin(clk * 1.55 + 0.8) * 0.0045 * idle; rz += Math.sin(clk * 0.95) * 0.004 * idle;
      // walking and sprinting
      const ph = P.bobPhase || 0, amp = (P.bobAmp || 0) * bobK;
      px += Math.sin(ph) * 0.0052 * amp; py += Math.sin(ph * 2) * 0.0036 * amp - Math.abs(Math.sin(ph)) * 0.002 * amp; rz += Math.sin(ph) * 0.013 * amp; rx += Math.sin(ph * 2 + 0.6) * 0.007 * amp; ry += Math.sin(ph) * 0.008 * amp;
      px += -0.035 * sprintW + Math.sin(ph) * 0.012 * sprintW; py += -0.03 * sprintW + Math.sin(ph * 2) * 0.007 * sprintW; pz += 0.02 * sprintW;
      rx += -0.16 * sprintW; ry += 0.5 * sprintW; rz += 0.16 * sprintW + Math.sin(ph) * 0.03 * sprintW;
      // sway, lean, air
      const swK = 1 - 0.6 * ads;
      ry -= swayX * swK; rx -= swayY * swK; rz += swayX * 0.7 * swK; px -= swayX * 0.05 * swK; py += swayY * 0.04 * swK;
      rz -= moveX * 0.045 * swK; px += moveX * 0.008 * swK;
      py -= vyLag * 0.0042 * swK; rx += vyLag * 0.011 * swK;
      const ld = land.step(pdt); py += ld * (1 - 0.5 * ads); rx -= ld * 1.2 * (1 - 0.5 * ads);
      rz += flinchR.step(pdt) * 0.06; rx += flinchP.step(pdt) * 0.05; py -= Math.abs(flinchP.x) * 0.01;
      // recoil
      pz += kick.z.step(pdt) * 0.062; rx += kick.r.step(pdt) * 0.05; rz += kick.roll.step(pdt) * 0.03; py += kick.y.step(pdt) * 0.03; ry += kick.side.step(pdt) * 0.03;
      // charge-up tremor
      if (view.charge > 0) { const c = view.charge * view.charge; px += Math.sin(clk * 71) * 0.0009 * c; py += Math.sin(clk * 83 + 1) * 0.0009 * c; rz += Math.sin(clk * 59) * 0.004 * c; pz += 0.012 * c; }
      // switching: drop and tip away, come up with a small overshoot
      let drop = 0;
      if (view.phase === 'holster') drop = smooth(view.switchT);
      else if (view.phase === 'draw') { const t = view.switchT; drop = 1 - smooth(t) - Math.sin(t * Math.PI) * 0.12 * t; }
      hidden = Math.max(drop, lowerW, W.scope);
      py -= 0.26 * drop; rx -= 0.75 * drop; rz += 0.35 * drop; px += 0.03 * drop;
      py -= 0.3 * lowerW; rx -= 0.6 * lowerW; px += 0.06 * lowerW; ry += 0.3 * lowerW;
      py -= 0.2 * W.scope;

      // shove: a short draw back, then the weapon goes out sideways and forward
      if (view.shove >= 0) {
        const t = view.shove, back = Math.sin(clamp(t / 0.2, 0, 1) * Math.PI) * 0.6, out = t < 0.12 ? 0 : t < 0.3 ? smooth((t - 0.12) / 0.18) : 1 - smooth(clamp((t - 0.36) / 0.64, 0, 1));
        pz += 0.05 * back - 0.17 * out; px += 0.03 * back - 0.11 * out; py += 0.05 * out; ry += 0.75 * out - 0.15 * back; rz += 0.5 * out; rx += 0.12 * back + 0.1 * out;
      }

      // reload choreography
      const u = dbg?.reload ?? view.reload, R = model.reload;
      let partV = 0;
      if (u >= 0) {
        track(R.gun, u, g6); px += g6[0]; py += g6[1]; pz += g6[2]; rx += g6[3]; ry += g6[4]; rz += g6[5];
        track(R.cell, u, c5); partV = track(R.part, u, p1)[0];
        model.cell.position.set(model.cellHome[0] + c5[0], model.cellHome[1] + c5[1], model.cellHome[2] + c5[2]); model.cell.rotation.z = (model.cellRot || 0) + c5[3]; model.cell.visible = c5[4] > 0.5;
      } else { model.cell.position.fromArray(model.cellHome); model.cell.rotation.z = model.cellRot || 0; model.cell.visible = true; }
      // moving parts
      if (model.slide) { slideT = Math.max(0, slideT - pdt * 9); model.slide.position.x = -0.02 * (Math.sin(Math.min(1, slideT) * Math.PI) * 0.9 + partV); }
      if (model.hinge) model.hinge.rotation.z = -0.55 * partV;
      if (model.pump) { if (pumpT >= 0) { pumpT += pdt / 0.42; if (pumpT >= 1) pumpT = -1; } const t = pumpT < 0 ? 0 : pumpT; model.pump.position.x = -0.04 * smooth(clamp((t - 0.25) / 0.3, 0, 1)) * (1 - smooth(clamp((t - 0.62) / 0.3, 0, 1))); }

      if (dbg?.gun) { [px, py, pz, rx, ry, rz] = dbg.gun; }
      gun.position.set(px, py, pz); gun.rotation.set(rx, ry, rz, 'YXZ');
      gun.updateMatrixWorld(true);
      muzzleView.fromArray(model.muzzle).applyMatrix4(yaw.matrixWorld);

      // left hand: a keyframed target on the weapon, blended toward the raised wrist
      if (u >= 0) { segment(R.hand, u, seg); handTarget(seg.a.at, tA, qA); handTarget(seg.b.at, tB, qB); tA.lerp(tB, seg.k); qA.slerp(qB, seg.k); }
      else handTarget('grip', tA, qA);
      if (lowerW > 0.001 && !vm.wristRaised && wr <= 0) { tA.lerp(REST_L.p, lowerW * 0.6); }
      if (wrK > 0) { tA.lerp(RAISED_L.p, wrK); qA.slerp(RAISED_L.q, wrK); tA.y -= Math.sin(wrK * Math.PI) * 0.05; }
      handL.position.copy(tA); handL.quaternion.copy(qA); handL.updateMatrixWorld(true);
      elbow.copy(ELBOW_L).lerp(ELBOW_L_UP, wrK); aimArm(armL, handL, elbow);
      elbow.copy(ELBOW_R); elbow.x += px * 0.5; elbow.y += py * 0.4; aimArm(armR, handR, elbow);
      const vis = dbg?.hands !== false; handR.visible = armR.visible = handL.visible = armL.visible = vis;

      // glow: cells dim as they empty, emitters flare on each shot, the lance coils light with the charge
      fireGlow = Math.max(0, fireGlow - pdt * 7);
      const over = view.overcharged, col = over ? OVER_COLOR : def.color, frac = view.magSize > 0 ? view.ammo / view.magSize : 0;
      const pulse = over ? 1.15 + Math.sin(clk * 18) * 0.25 : 1;
      setGlow(model.mats.cellGlow, (0.1 + 0.9 * Math.sqrt(frac)) * pulse * (1 + fireGlow * 0.6), col);
      setGlow(model.mats.glow, (0.85 + fireGlow * 1.4 + view.heat * 0.5) * pulse, col);
      if (model.gauge) { const f = Math.max(0.03, frac); model.gauge.scale.z = f; model.gauge.position.z = -(1 - f) * 0.00875; }
      if (model.coils) for (let i = 0; i < model.coils.length; i++) setGlow(model.coils[i], 0.06 + 2.2 * clamp(view.charge * model.coils.length - i, 0, 1) + fireGlow * 1.5 * (1 - i / model.coils.length), col);

      // LINK screen: steady brightness whatever the scene exposure is doing
      const exposure = G.gfx?.sky?.state?.exposure || 1;
      link.screen.material.color.setScalar(clamp((0.55 + 0.95 * wrK) / exposure, 0.2, 4));
      setGlow(link.led, 0.6 + 0.4 * Math.sin(clk * 2.2));

      flash.update(pdt);
      scope.set(W.scope, view.charge, G.renderer ? G.renderer.domElement.width / Math.max(1, G.renderer.domElement.height) : 16 / 9, col);
      const gone = W.scope > 0.85; model.group.visible = !gone; if (gone) handR.visible = armR.visible = handL.visible = armL.visible = false;
    };
  },
};
