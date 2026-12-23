// First-person arms: armoured work gloves, jacket sleeves with forearm guards, and the LINK wrist computer on
// the left forearm. Local space of a hand or arm: origin at the wrist, +X toward the fingertips, +Y out of the
// back of the hand; the thumb is at -Z on the right hand and +Z on the left.
import * as THREE from 'three';
import { Kit, box, turn, prism, pill, materials, glow } from './parts.js';

const D = Math.PI / 180;
/** Finger poses: curl per joint in degrees, [index, middle, ring, little], then the thumb [swing out, drop, bend]. */
export const HAND_POSES = {
  grip: { f: [[50, 80, 40], [85, 85, 10], [86, 86, 12], [88, 88, 14]], thumb: [26, 30, 22], indexZ: -0.007 },   // pistol grip, index on the trigger
  cup: { f: [[52, 66, 36], [56, 70, 40], [60, 72, 42], [64, 74, 44]], thumb: [50, 12, 18] },        // under a fore-end, holding a cell
  relaxed: { f: [[26, 38, 22], [32, 44, 26], [38, 48, 28], [44, 52, 30]], thumb: [36, 14, 14] },
};
const FINGERS = [   // z offset from the hand's centre line (right hand), lengths of the three bones, radius
  { z: -0.0285, len: [0.040, 0.025, 0.021], r: 0.0098 }, { z: -0.0095, len: [0.044, 0.028, 0.022], r: 0.0102 },
  { z: 0.0095, len: [0.041, 0.026, 0.021], r: 0.0097 }, { z: 0.0275, len: [0.033, 0.021, 0.019], r: 0.0088 },
];

function bone(len, r, plateKey) {
  const g = new THREE.CapsuleGeometry(r, len, 3, 10); g.rotateZ(-Math.PI / 2); g.translate(len / 2, 0, 0);
  const parts = [['glove', g]];
  if (plateKey) parts.push([plateKey, box(len * 0.5, r * 0.78, 0, len * 0.74, r * 0.7, r * 1.7, 0.0022)]);
  return parts;
}
function place(kit, parts, m, shade = 1) { for (const [key, g] of parts) { g.applyMatrix4(m); kit.add(key, g, shade); } }

/**
 * A gloved hand in a fixed pose. @param {'grip'|'cup'|'relaxed'} poseName @param {boolean} left
 * @param {{ thumb?:number[][], web?:number[] }} [opts] thumb joints and the web between thumb and palm as points in
 *   hand space, for a hand that wraps a grip (the thumb then lies on the far side of the weapon)
 * @returns {THREE.Group}
 */
export function buildHand(poseName, left = false, opts = {}) {
  const mats = materials(), kit = new Kit(), pose = HAND_POSES[poseName] || HAND_POSES.relaxed;
  const m = new THREE.Matrix4();
  // palm, heel and the pad under the thumb
  kit.add('glove', box(0.05, -0.002, 0, 0.094, 0.03, 0.083, 0.013));
  kit.add('glove', box(0.032, -0.012, -0.027, 0.056, 0.03, 0.034, 0.014));
  kit.add('rubber', box(0.052, -0.0165, 0.006, 0.07, 0.004, 0.06, 0.002), 0.8);
  // back of the hand: a shaped guard plate, knuckle bar, vent slots, strap
  const back = [[0.012, -0.03, 0.006], [0.07, -0.034, 0.006], [0.082, -0.026, 0.004], [0.082, 0.03, 0.004], [0.068, 0.036, 0.006], [0.012, 0.03, 0.006]];
  kit.add('shell', prism(back, 0.0125, 0.0165, 'y', { bevel: 0.0011, holes: [pill(0.03, 0, 0.004, 0.036), pill(0.04, 0, 0.004, 0.036), pill(0.05, 0, 0.004, 0.036)] }));
  kit.add('dark', box(0.04, 0.0128, 0, 0.034, 0.001, 0.04, 0.0004));
  kit.add('accent', prism([[0.058, -0.03, 0.002], [0.064, -0.03, 0.002], [0.064, 0.03, 0.002], [0.058, 0.03, 0.002]], 0.0163, 0.0172, 'y', { bevel: 0.0003 }));
  kit.add('accent', box(0.092, 0.0085, -0.0005, 0.02, 0.013, 0.08, 0.0055));
  kit.add('rubber', turn([[-0.004, 0.0355], [0.012, 0.035]], 0, 0, 20).scale(1, 0.62, 1.12), 0.85);
  kit.screw(0.02, 0.0165, -0.022, 0.0019, 1, 'y').screw(0.02, 0.0165, 0.022, 0.0019, 1, 'y');
  // fingers
  FINGERS.forEach((f, i) => {
    const curl = pose.f[i], fz = f.z + (i === 0 ? pose.indexZ || 0 : 0); let x = 0.094, y = -0.003, a = 0;
    for (let j = 0; j < 3; j++) {
      a -= curl[j] * D;
      m.makeRotationZ(a).setPosition(x, y, fz);
      place(kit, bone(f.len[j], f.r * (1 - j * 0.07), j === 0 ? 'plate' : j === 1 ? 'rubber' : null), m);
      x += Math.cos(a) * f.len[j]; y += Math.sin(a) * f.len[j];
    }
  });
  // thumb: two bones, either through given joints or swung out from the side of the palm
  if (opts.thumb) {
    const pts = opts.thumb.map((p) => new THREE.Vector3().fromArray(p)), X = new THREE.Vector3(1, 0, 0), q = new THREE.Quaternion();
    for (let j = 0; j < 2; j++) {
      const d = pts[j + 1].clone().sub(pts[j]), len = d.length();
      m.makeRotationFromQuaternion(q.setFromUnitVectors(X, d.normalize())).setPosition(pts[j].x, pts[j].y, pts[j].z);
      place(kit, bone(len, [0.0118, 0.0104][j], j === 0 ? 'plate' : null), m);
    }
    if (opts.web) kit.add('glove', box(opts.web[0], opts.web[1], opts.web[2], 0.03, 0.034, 0.04, 0.014));
  } else {
    const [out, drop, bend] = pose.thumb; let p = new THREE.Vector3(0.03, -0.008, -0.038);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, out * D, -drop * D, 'YZX'));
    for (let j = 0; j < 2; j++) {
      const len = [0.036, 0.029][j], rad = [0.0115, 0.0102][j];
      if (j === 1) q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -bend * D * 0.4, -bend * D)));
      m.makeRotationFromQuaternion(q).setPosition(p.x, p.y, p.z);
      place(kit, bone(len, rad, j === 0 ? 'plate' : null), m);
      p = p.clone().add(new THREE.Vector3(len, 0, 0).applyQuaternion(q));
    }
  }
  if (left) kit.mirror();
  const group = kit.build(mats, left ? 'handL' : 'handR');
  group.userData.left = left;
  return group;
}

/** Forearm and upper sleeve, running from the wrist back along -X. The left arm carries the LINK. */
export function buildArm(left = false) {
  const mats = materials(), kit = new Kit(), group = new THREE.Group(); group.name = left ? 'armL' : 'armR';
  const sq = (g) => g.scale(1, 0.9, 1);
  kit.add('fabric', sq(turn([[-0.62, 0], [-0.62, 0.062], [-0.44, 0.058], [-0.3, 0.052], [-0.2, 0.046], [-0.07, 0.0375], [-0.022, 0.0365], [-0.018, 0.033], [-0.018, 0]], 0, 0, 22)), 1, 70);
  // cuff: orange piping, a closure tab and its strap
  kit.add('accent', sq(turn([[-0.034, 0.0372], [-0.034, 0.0388], [-0.027, 0.0388], [-0.027, 0.0372]], 0, 0, 22)));
  kit.add('rubber', sq(turn([[-0.064, 0.038], [-0.064, 0.0405], [-0.042, 0.0398], [-0.042, 0.037]], 0, 0, 22)), 0.9);
  kit.add('frame', box(-0.053, 0.0, left ? 0.04 : -0.04, 0.026, 0.02, 0.006, 0.002));
  // forearm guard: a curved shell on the back of the arm with a raised spine
  const arc = (prof, a0, a1, key, shade) => { const g = new THREE.LatheGeometry(prof.map(([h, r]) => new THREE.Vector2(r, h)), 12, a0, a1 - a0); g.rotateZ(-Math.PI / 2); kit.add(key, sq(g), shade, 40); };
  const top = Math.PI * 1.5, guard = [[-0.3, 0.052], [-0.3, 0.0575], [-0.285, 0.0595], [-0.2, 0.0535], [-0.1, 0.046], [-0.086, 0.044], [-0.086, 0.04]];
  arc(guard, top - 1.05, top + 1.05, 'plate');
  arc([[-0.292, 0.0605], [-0.2, 0.0545], [-0.1, 0.047]], top - 1.02, top - 0.86, 'accent');
  if (!left) {
    kit.at(new THREE.Matrix4().makeRotationZ(-0.0635));
    kit.add('frame', prism([[-0.28, -0.014, 0.004], [-0.11, -0.011, 0.004], [-0.11, 0.011, 0.004], [-0.28, 0.014, 0.004]], 0.0335, 0.0385, 'y', { bevel: 0.0012 }));
    kit.label('cgrDark', -0.195, 0, 0.0385, 0.014, 0).label('chevrons', -0.13, 0, 0.0385, 0.008, 0);
    kit.at(null);
  }
  for (const x of [-0.275, -0.115]) kit.add('rubber', sq(turn([[x - 0.009, 0.03], [x - 0.009, x < -0.2 ? 0.0572 : 0.0485], [x + 0.009, x < -0.2 ? 0.056 : 0.0473], [x + 0.009, 0.03]], 0, 0, 22)), 0.85);
  group.add(kit.build(mats, group.name));
  // the LINK sits on the inside of the left forearm: it faces up while that hand supports a weapon, and faces
  // the eyes when the arm is raised with the palm toward the face
  if (left) { const link = buildLink(); link.group.position.set(-0.196, -0.0405, 0); link.group.rotation.set(Math.PI, 0, -0.057); group.add(link.group); group.userData.link = link; }
  return group;
}

/**
 * The LINK wrist computer. Local space: X along the forearm (toward the hand), Y out of the screen, the top of
 * the picture toward -Z. The screen is 4:3.
 * @returns {{ group:THREE.Group, screen:THREE.Mesh, led:THREE.Material, W:number, H:number }}
 */
export function buildLink() {
  const mats = materials(), kit = new Kit(), W = 0.124, H = 0.093, bw = 0.156, bh = 0.118;
  const rect = (w, h, r) => [[-w / 2, -h / 2, r], [w / 2, -h / 2, r], [w / 2, h / 2, r], [-w / 2, h / 2, r]];
  // chassis, then a bezel with a real opening so the screen sits below the surface
  kit.add('frame', prism(rect(bw, bh, 0.012), 0, 0.015, 'y', { bevel: 0.002, curve: 6 }));
  kit.add('metal', prism(rect(bw + 0.004, bh + 0.004, 0.014), 0.004, 0.009, 'y', { bevel: 0.0012, curve: 6 }), 0.9);
  kit.add('shell', prism(rect(bw - 0.004, bh - 0.004, 0.011), 0.015, 0.0185, 'y', { bevel: 0.0011, curve: 6, holes: [rect(W + 0.003, H + 0.003, 0.004)] }));
  kit.add('dark', prism(rect(W + 0.004, H + 0.004, 0.004), 0.0148, 0.0158, 'y', { bevel: 0 }));
  // hand-side grip rail with the dial, elbow-side antenna block, edge keys along the top
  kit.add('frame', box(bw / 2 + 0.004, 0.008, 0, 0.012, 0.014, bh * 0.72, 0.004));
  kit.add('steel', turn([[0, 0], [0, 0.0085], [0.001, 0.0095], [0.007, 0.0095], [0.008, 0.0085], [0.008, 0]], 0.009, 0.03, 14, 'x', bw / 2 + 0.009));
  kit.add('accent', turn([[0.008, 0], [0.008, 0.0045], [0.0095, 0.0045], [0.0095, 0]], 0.009, 0.03, 10, 'x', bw / 2 + 0.009));
  kit.add('rubber', box(-bw / 2 - 0.006, 0.0075, -0.02, 0.014, 0.012, 0.05, 0.004));
  kit.add('metal', turn([[0, 0], [0, 0.0032], [0.034, 0.0026], [0.036, 0.0036], [0.04, 0.0036], [0.041, 0]], 0, 0, 10, 'z').rotateY(Math.PI).translate(-bw / 2 - 0.006, 0.0105, -0.04));
  for (let i = 0; i < 4; i++) kit.add(i === 3 ? 'accent' : 'rubber', box(-0.044 + i * 0.024, 0.011, -bh / 2 - 0.0025, 0.016, 0.006, 0.006, 0.0018));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.screw(sx * (bw / 2 - 0.0075), 0.0185, sz * (bh / 2 - 0.0075), 0.0021, 1, 'y');
  kit.label('link', -0.03, bh / 2 - 0.0058, 0.0185, 0.0055, 0, 0).label('dots', 0.045, bh / 2 - 0.0058, 0.0185, 0.0042, 0, 0);
  // straps round the forearm
  for (const [x, r] of [[-0.05, 0.0515], [0.05, 0.046]]) kit.add('rubber', turn([[x - 0.011, 0.03], [x - 0.011, r], [x + 0.011, r], [x + 0.011, 0.03]], 0, 0, 22).scale(1, 0.9, 1).translate(0, -0.0405, 0), 0.8);
  const group = kit.build(mats, 'link');
  const led = glow(0x58f0c0, 2.4);
  const ledMesh = new THREE.Mesh(box(0.062, 0.0188, -bh / 2 + 0.0055, 0.01, 0.001, 0.003, 0.0004), led); ledMesh.frustumCulled = false;
  const sg = new THREE.PlaneGeometry(W, H); sg.rotateX(-Math.PI / 2); sg.translate(0, 0.0162, 0);
  const screen = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); screen.name = 'link.screen'; screen.frustumCulled = false;
  group.add(screen, ledMesh);
  return { group, screen, led, W, H };
}

/** The picture shown before the puzzle system hands over its own: a quiet standby card. */
export function standbyScreen() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 384;
  const c = cv.getContext('2d');
  c.fillStyle = '#061016'; c.fillRect(0, 0, 512, 384);
  c.strokeStyle = 'rgba(88,240,192,0.16)'; c.lineWidth = 1; for (let i = 0; i < 512; i += 32) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 384); c.stroke(); } for (let i = 0; i < 384; i += 32) { c.beginPath(); c.moveTo(0, i); c.lineTo(512, i); c.stroke(); }
  c.fillStyle = '#58f0c0'; c.font = '900 92px "Arial Narrow", Arial, sans-serif'; c.textBaseline = 'middle'; c.fillText('LINK', 40, 150);
  c.font = '600 26px Arial, sans-serif'; c.fillStyle = '#b9efe0'; c.fillText('CALDER GRID RESPONSE', 44, 226); c.fillStyle = '#f26a1b'; c.fillRect(44, 256, 300, 6);
  c.font = '600 22px Arial, sans-serif'; c.fillStyle = '#7fb8aa'; c.fillText('STANDBY  ·  FIELD UNIT 07', 44, 300);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
