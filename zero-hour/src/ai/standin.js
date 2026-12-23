// Stand-in robots: simple, readable block models that implement the robot interface of contract 5.8.
// enemies.js uses them only when src/ai/models/index.js is missing (or fails), so the AI can be developed
// and tested on its own. Origin at the feet (drones: at the body centre), facing -Z at rotation.y = 0.
import * as THREE from 'three';

const BOX = new THREE.BoxGeometry(1, 1, 1), SPHERE = new THREE.SphereGeometry(1, 14, 10), CYL = new THREE.CylinderGeometry(1, 1, 1, 14);
const shared = {};
const mat = (key, hex, rough = 0.6, metal = 0.3) => (shared[key] ||= new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal }));
const SENSOR = { hostile: 0xff2a1a, friendly: 0x35d0ff, offline: 0x101214 };
const _v = new THREE.Vector3(), _m = new THREE.Matrix4();

/**
 * @param {'drone'|'hound'|'trooper'|'turret'|'aegis'} type
 * @returns {object} robot (see contract 5.8)
 */
export function createStandIn(type) {
  const root = new THREE.Group(); root.name = 'standin-' + type;
  const armor = mat('armor', 0xd9d6cc, 0.55, 0.25), dark = mat('dark', 0x23272e, 0.7, 0.5), stripe = mat('stripe', 0xd9a521, 0.6, 0.2);
  const sensorMat = new THREE.MeshStandardMaterial({ color: 0x110000, emissive: SENSOR.hostile, emissiveIntensity: 2.2, roughness: 0.4 });
  const own = [sensorMat];
  const parts = [], hitboxes = [], muzzles = [];
  const body = new THREE.Group(); root.add(body);
  function mesh(geo, m, sx, sy, sz, x, y, z, parent = body) {
    const o = new THREE.Mesh(geo, m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); o.castShadow = true; parent.add(o); parts.push(o); return o;
  }
  function hit(part, mult, shape, size, x, y, z, parent = body) {
    const node = new THREE.Object3D(); node.position.set(x, y, z); parent.add(node);
    hitboxes.push(shape === 'sphere' ? { node, shape, radius: size, mult, part } : { node, shape, half: new THREE.Vector3(...size), mult, part });
  }
  function muzzle(x, y, z, parent = body) { const o = new THREE.Object3D(); o.position.set(x, y, z); parent.add(o); muzzles.push(o); return o; }
  const eye = new THREE.Object3D();
  const legs = [], rotors = [];
  let head = body, height = 1.8, radius = 0.45, shield = null, t = 0, kick = 0, tilt = 0, state = 'idle', allegiance = 'hostile', power = 1;
  const tiltAxis = new THREE.Vector3(1, 0, 0);

  if (type === 'trooper') {
    height = 1.9; radius = 0.45;
    for (const s of [-1, 1]) legs.push(mesh(BOX, dark, 0.18, 0.9, 0.22, 0.16 * s, 0.45, 0));
    mesh(BOX, armor, 0.56, 0.62, 0.34, 0, 1.22, 0); mesh(BOX, stripe, 0.57, 0.08, 0.35, 0, 1.0, 0);
    head = new THREE.Group(); head.position.set(0, 1.7, 0); body.add(head);
    mesh(BOX, armor, 0.28, 0.26, 0.3, 0, 0, 0, head); mesh(BOX, sensorMat, 0.24, 0.05, 0.03, 0, 0.02, -0.16, head);
    mesh(BOX, dark, 0.11, 0.12, 0.62, 0.36, 1.25, -0.28); mesh(BOX, dark, 0.12, 0.42, 0.14, -0.36, 1.2, 0);
    muzzle(0.36, 1.25, -0.62); eye.position.set(0, 0.02, -0.18); head.add(eye);
    hit('head', 2, 'sphere', 0.2, 0, 1.7, 0); hit('body', 1, 'box', [0.3, 0.36, 0.2], 0, 1.2, 0); hit('leg', 0.8, 'box', [0.28, 0.45, 0.16], 0, 0.45, 0);
  } else if (type === 'hound') {
    height = 1.0; radius = 0.5;
    mesh(BOX, armor, 0.42, 0.34, 1.05, 0, 0.62, 0); mesh(BOX, stripe, 0.43, 0.06, 0.3, 0, 0.8, 0.2);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) legs.push(mesh(BOX, dark, 0.1, 0.5, 0.12, 0.2 * sx, 0.25, 0.38 * sz));
    head = new THREE.Group(); head.position.set(0, 0.74, -0.66); body.add(head);
    mesh(BOX, armor, 0.28, 0.24, 0.36, 0, 0, 0, head); mesh(BOX, sensorMat, 0.24, 0.05, 0.03, 0, 0.03, -0.19, head);
    muzzle(0, 0, -0.22, head); eye.position.set(0, 0.03, -0.2); head.add(eye);
    hit('head', 2, 'sphere', 0.22, 0, 0.74, -0.66); hit('body', 1, 'box', [0.25, 0.24, 0.56], 0, 0.6, 0);
  } else if (type === 'drone') {
    height = 0.6; radius = 0.5;
    mesh(BOX, armor, 0.46, 0.2, 0.5, 0, 0, 0); mesh(BOX, stripe, 0.47, 0.04, 0.16, 0, 0.09, 0.14);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { mesh(BOX, dark, 0.05, 0.05, 0.32, 0.26 * sx, 0.06, 0.26 * sz).rotation.y = Math.atan2(sx, sz); rotors.push(mesh(CYL, dark, 0.2, 0.015, 0.2, 0.36 * sx, 0.12, 0.36 * sz)); }
    mesh(BOX, sensorMat, 0.3, 0.05, 0.03, 0, 0, -0.26); mesh(BOX, dark, 0.08, 0.08, 0.3, 0, -0.14, -0.12);
    muzzle(0, -0.14, -0.3); eye.position.set(0, 0, -0.28); body.add(eye);
    hit('body', 1, 'sphere', 0.36, 0, 0, 0); hit('rotor', 1.25, 'box', [0.52, 0.06, 0.52], 0, 0.12, 0);
  } else if (type === 'turret') {
    height = 1.3; radius = 0.5;
    mesh(CYL, dark, 0.36, 0.6, 0.36, 0, 0.3, 0, root); mesh(CYL, stripe, 0.37, 0.06, 0.37, 0, 0.56, 0, root);
    head = new THREE.Group(); head.position.set(0, 0.92, 0); root.add(head);
    mesh(BOX, armor, 0.52, 0.36, 0.56, 0, 0, 0, head); mesh(BOX, sensorMat, 0.3, 0.05, 0.03, 0, 0.1, -0.29, head);
    for (const s of [-1, 1]) { mesh(BOX, dark, 0.09, 0.09, 0.6, 0.14 * s, -0.04, -0.45, head); muzzle(0.14 * s, -0.04, -0.78, head); }
    eye.position.set(0, 0.1, -0.3); head.add(eye);
    hit('head', 1.25, 'box', [0.27, 0.2, 0.3], 0, 0, 0, head); hit('base', 0.7, 'box', [0.36, 0.3, 0.36], 0, 0.3, 0, root);
  } else {                                                                 // aegis
    height = 2.6; radius = 0.95;
    for (const s of [-1, 1]) legs.push(mesh(BOX, dark, 0.42, 1.15, 0.56, 0.5 * s, 0.575, 0));
    mesh(BOX, armor, 1.6, 1.0, 1.05, 0, 1.7, 0); mesh(BOX, stripe, 1.62, 0.1, 1.06, 0, 1.28, 0);
    head = new THREE.Group(); head.position.set(0, 2.3, -0.1); body.add(head);
    mesh(BOX, armor, 0.6, 0.3, 0.5, 0, 0, 0, head); mesh(BOX, sensorMat, 0.5, 0.06, 0.03, 0, 0.02, -0.26, head);
    for (const s of [-1, 1]) { mesh(BOX, dark, 0.26, 0.26, 0.9, 0.95 * s, 1.85, -0.25); muzzle(0.95 * s, 1.85, -0.74); }
    mesh(SPHERE, stripe, 0.24, 0.24, 0.24, 0, 1.75, 0.56);
    eye.position.set(0, 0.02, -0.28); head.add(eye);
    hit('core', 1.5, 'sphere', 0.3, 0, 1.75, 0.56); hit('body', 1, 'box', [0.8, 0.5, 0.52], 0, 1.7, 0); hit('leg', 0.8, 'box', [0.72, 0.58, 0.3], 0, 0.58, 0); hit('head', 1.5, 'sphere', 0.3, 0, 2.3, -0.1);
    const sm = new THREE.MeshBasicMaterial({ color: 0x48c8ff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    own.push(sm);
    shield = new THREE.Mesh(SPHERE, sm); shield.scale.setScalar(1.85); shield.position.y = 1.35; shield.visible = false; root.add(shield);
  }

  function refreshSensor() {
    sensorMat.emissive.setHex(SENSOR[allegiance] ?? SENSOR.hostile);
  }
  const robot = {
    type, root, height, radius, hitboxes, muzzles, eye, standIn: true,
    /** Named pose/behaviour hint: idle, patrol, alert, combat, aim, attack, search, stunned, offline. */
    setState(name) { state = name; },
    /** @param {number} dt @param {{ speed?:number, turn?:number, aim?:THREE.Vector3|null, alert0to1?:number }} p */
    animate(dt, p) {
      if (allegiance === 'offline') { power = Math.max(0, power - dt * 1.5); body.rotation.x = (1 - power) * (type === 'drone' ? 0.9 : 0.35); return; }
      const speed = p.speed || 0;
      t += dt * (1 + speed * 1.6);
      kick = Math.max(0, kick - dt * 5); tilt = Math.max(0, tilt - dt * 3.5);
      const stun = state === 'stunned';
      if (type === 'drone') {
        for (let i = 0; i < rotors.length; i++) rotors[i].rotation.y += dt * (stun ? 8 : 60);
        body.position.y = Math.sin(t * 2.2) * 0.05 - (stun ? 0.15 : 0);
        body.rotation.x = -Math.min(0.35, speed * 0.04) + kick * 0.2; body.rotation.z = -(p.turn || 0) * 0.12 + (stun ? Math.sin(t * 20) * 0.12 : 0);
      } else if (legs.length) {
        const swing = Math.min(1, speed / 2) * (type === 'aegis' ? 0.35 : 0.6);
        for (let i = 0; i < legs.length; i++) legs[i].rotation.x = Math.sin(t * (type === 'hound' ? 5 : 3) + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI : 0)) * swing;
        body.position.y = Math.abs(Math.sin(t * 3)) * 0.03 * Math.min(1, speed) - (state === 'aim' && type === 'hound' ? 0.12 : 0);
        body.rotation.x = kick * 0.08 + (stun ? 0.25 + Math.sin(t * 18) * 0.04 : 0);
      }
      if (tilt > 0) body.rotateOnAxis(tiltAxis, tilt * 0.25);
      if (head !== body) {
        let yaw = 0, pitch = 0;
        if (p.aim && !stun) {
          root.updateWorldMatrix(true, false);
          _v.copy(p.aim).applyMatrix4(_m.copy(root.matrixWorld).invert());
          _v.y -= head.position.y;
          yaw = Math.atan2(-_v.x, -_v.z); pitch = Math.atan2(_v.y, Math.hypot(_v.x, _v.z));
          if (type !== 'turret') { yaw = Math.max(-1.2, Math.min(1.2, yaw)); }
          pitch = Math.max(-0.7, Math.min(0.7, pitch));
        } else if (!stun && (state === 'idle' || state === 'search' || state === 'patrol')) yaw = Math.sin(t * 0.7) * 0.5;
        const k = 1 - Math.exp(-dt * 12);
        let dy = yaw - head.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        head.rotation.y += dy * k; head.rotation.x += (pitch - head.rotation.x) * k;
        head.position.z += ((type === 'turret' ? 0 : head.userData.z0 ?? (head.userData.z0 = head.position.z)) + kick * 0.05 - head.position.z) * 0.5;
      }
      const a = p.alert0to1 || 0;
      sensorMat.emissiveIntensity = stun ? (Math.sin(t * 30) > 0 ? 3 : 0.2) : 1.4 + a * 3.2 + (state === 'aim' ? 2.5 * (0.5 + 0.5 * Math.sin(t * 16)) : 0);
      if (shield && shield.visible) shield.material.opacity = 0.13 + 0.05 * Math.sin(t * 3);
    },
    recoil() { kick = 1; },
    /** @param {THREE.Vector3} [dir] world direction the hit travelled */
    flinch(dir) { tilt = 1; if (dir) { tiltAxis.set(dir.z, 0, -dir.x).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -root.rotation.y).normalize(); if (!tiltAxis.lengthSq()) tiltAxis.set(1, 0, 0); } },
    setShield(on) { if (shield) shield.visible = !!on; },
    /** @param {'hostile'|'friendly'|'offline'} a */
    setAllegiance(a) { allegiance = a; refreshSensor(); if (a === 'offline') { sensorMat.emissiveIntensity = 0; if (shield) shield.visible = false; } else power = 1; },
    /** Break apart: returns the loose pieces (still parented to root; the caller scatters or removes them). */
    destroy() { allegiance = 'offline'; refreshSensor(); sensorMat.emissiveIntensity = 0; if (shield) shield.visible = false; return parts.slice(); },
    dispose() { root.removeFromParent(); for (const m of own) m.dispose(); },
  };
  return robot;
}
