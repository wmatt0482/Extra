// Old Town: the Harbor and Tanner corner where the night begins, and the jammed shutter into Lantern Alley.
// A Calder Grid Response van with its rear doors open, the equipment case, a Castellan barrier across Harbor
// Street. None of it blocks the street for good: the barrier is waist high and cars never drive here.
import * as THREE from 'three';
import { L, AX0, AX1, AX, BARRIER_X, VAN, CASE } from './plan.js';
import { genset } from './dressing.js';

const DARK = { name: 'metal_painted', color: '#23272b' };
const ORANGE = { name: 'metal_painted', color: '#c9571a' };
export const SHUTTER_GAP = 1.32;                    // metres of clear space under the jammed shutter (crouch height is 1.1)

/** The line of concrete across Harbor Street that teaches the first climb. */
function barrier(kit) {
  const x = BARRIER_X, c = kit.core, F = kit.F;
  kit.fence({ type: 'jersey', path: [[x, 34.5], [x, 45.5]], y: 0, stripe: true });
  kit.fence({ type: 'jersey', path: [[x, 31.02], [x, 34.45]], y: L, stripe: true });
  kit.fence({ type: 'jersey', path: [[x, 45.55], [x, 48.95]], y: L, stripe: true });
  const post = kit.mat(DARK), amber = kit.mat({ name: 'plastic', color: '#c98a1a' });
  for (const z of [35.8, 39.6, 48.2]) {               // warning lamps on the coping
    const y = z > 45.5 ? L + 0.81 : 0.81;
    c.box(amber, x, y + 0.06, z, 0.16, 0.12, 0.16, 0, F.NOBOTTOM);
    kit.light({ kind: 'hazard', pos: [x, y + 0.17, z], intensity: 7, range: 7 });
  }
  // the notice, on two posts at the north end where nobody needs to climb
  for (const z of [36.6, 39.0]) c.box(post, x + 0.34, 1.1, z, 0.06, 2.2, 0.06, 0, F.SIDES);
  kit.sign({ text: 'ROAD CLOSED', style: 'castellan', pos: [x + 0.28, 1.95, 37.8], facing: 'w', height: 0.62, width: 2.6, double: true, backing: DARK }); kit.sign({ text: 'FOR YOUR COMFORT', style: 'castellan', pos: [x + 0.28, 1.4, 37.8], facing: 'w', height: 0.38, width: 2.6, double: true, backing: DARK });
  for (const [cx, cz] of [[-108.6, 35.9], [-108.9, 47.0], [-105.4, 45.0], [-105.7, 36.4]]) kit.prop('traffic_cone_01', { pos: [cx, cz > 45.5 ? L : 0, cz], rotY: cz * 40, collide: false });
  kit.anchor('m1.barrier', [x, 0.4, 42.2], 'e');
  kit.anchor('m1.over', [x + 1.8, 0, 42.2], 'e');
}

/** The van. Front faces east, rear doors open to the west over the equipment case. */
function van(kit) {
  const c = kit.core, F = kit.F;
  kit.vehicle('van', { pos: VAN, rotY: 'e', color: '#cfd4d2', lights: 'hazard' });
  kit.at({ pos: VAN, rotY: 'e' }, () => {
    const orange = kit.mat(ORANGE), dark = kit.mat(DARK), body = kit.mat({ name: 'metal_painted', color: '#cfd4d2' });
    for (const s of [-1, 1]) {
      c.box(orange, s * 1.004, 0.98, 0.15, 0.012, 0.16, 4.5, 0, F.PX | F.NX); c.box(kit.mat('hazard_stripes'), s * 1.004, 0.44, 0.0, 0.012, 0.14, 2.6, 0, F.PX | F.NX, 0.4);
      kit.sign({ text: 'CALDER GRID RESPONSE', style: 'stencil', pos: [s * 0.985, 1.58, 0.95], facing: s > 0 ? -90 : 90, height: 0.34, width: 2.7, color: '#1c4a58', lift: 0.02 });
      kit.sign({ text: 'UNIT 7', style: 'stencil', pos: [s * 0.985, 1.28, 1.9], facing: s > 0 ? -90 : 90, height: 0.18, width: 0.7, color: '#a8481a', lift: 0.03 });
    }
    // roof: rack, ladder, light bar (its amber lamps are the hazard lights' big brother)
    for (const z of [-0.9, 0.5, 1.9]) c.box(dark, 0, 2.27, z, 1.7, 0.05, 0.06, 0, F.ALL);
    for (const x of [-0.28, 0.12]) kit._strut(kit.mat({ name: 'steel_brushed' }), [x, 2.33, -1.2], [x, 2.33, 2.3], 0.05, 0.04, false);
    for (let z = -1.0; z < 2.2; z += 0.36) c.box(kit.mat({ name: 'steel_brushed' }), -0.08, 2.33, z, 0.4, 0.025, 0.03, 0, F.ALL);
    c.box(dark, 0, 2.27, -1.45, 1.3, 0.07, 0.3, 0, F.ALL);
    for (const x of [-0.45, 0.45]) kit.light({ kind: 'hazard', pos: [x, 2.35, -1.45], intensity: 14, range: 12, flicker: 'blink', color: 0xffa01e, glow: 0.7 });
    // the open back: a dark hold with racks and one good work light, doors swung wide
    const zr = 2.66;
    c.quad(kit.mat({ name: 'plastic', color: '#0d0f11', roughness: 0.9 }), [-0.84, 0.62, zr], [0.84, 0.62, zr], [0.84, 2.06, zr], [-0.84, 2.06, zr]);
    for (const [y, w] of [[0.98, 1.5], [1.42, 1.5]]) c.box(kit.mat({ name: 'steel_brushed' }), 0, y, zr + 0.012, w, 0.03, 0.02, 0, F.ALL);
    for (const [x, y, w, h, col] of [[-0.5, 1.12, 0.38, 0.26, '#c9571a'], [0.02, 1.1, 0.42, 0.22, '#2f5d50'], [0.5, 1.13, 0.34, 0.28, '#6f767c'], [-0.42, 1.55, 0.5, 0.24, '#3d5a80'], [0.3, 1.54, 0.6, 0.22, '#c9a227'], [0.0, 0.78, 1.3, 0.28, '#4a5560']]) c.box(kit.mat({ name: 'plastic', color: col }), x, y, zr + 0.02, w, h, 0.03, 0, F.PZ | F.PX | F.NX | F.PY);
    const em = c.own.emissive('always');
    c.flags({ shadow: false }, () => { c.colorRGB(1, 0.93, 0.8); c.box(em, 0, 1.98, zr + 0.03, 1.2, 0.05, 0.04, 0, F.ALL); c.color(null); });
    for (const s of [-1, 1]) kit.at({ pos: [s * 0.95, 0.5, zr], rotY: s * 100 }, () => {
      c.box(body, -s * 0.44, 0.8, 0, 0.88, 1.6, 0.05, 0, F.ALL); c.box(dark, -s * 0.44, 1.2, 0.028, 0.6, 0.45, 0.01, 0, F.PZ | F.NZ); c.box(orange, -s * 0.44, 0.52, 0, 0.88, 0.12, 0.056, 0, F.NZ | F.PZ);
    });
    kit.light({ kind: 'wall', pos: [0, 1.9, zr + 0.5], always: true, fixture: false, color: 0xffe2b0, intensity: 13, range: 8, pool: 3.0, glow: 0.45 });
  });
}

/** The equipment case. The VOLT lies in the foam until the player takes it (flag story.m1.armed). */
function equipmentCase(kit) {
  const c = kit.core, F = kit.F;
  kit.at({ pos: CASE, rotY: 'w' }, () => {
    const shell = kit.mat(ORANGE), dark = kit.mat(DARK), foam = kit.mat({ name: 'fabric', color: '#1b1d20' });
    c.box(dark, 0, 0.05, 0, 1.0, 0.1, 0.5, 0, F.SIDES);
    c.box(shell, 0, 0.36, 0, 1.24, 0.52, 0.66, 0, F.ALL); c.box(foam, 0, 0.622, 0, 1.12, 0.012, 0.54, 0, F.PY);
    for (const x of [-0.6, 0.6]) for (const z of [-0.31, 0.31]) c.box(dark, x, 0.36, z, 0.08, 0.54, 0.08, 0, F.ALL);
    for (const x of [-0.32, 0.32]) c.box(kit.mat('chrome'), x, 0.5, -0.335, 0.12, 0.12, 0.02, 0, F.ALL);
    kit.sign({ text: 'GRID RESPONSE FIELD KIT', style: 'stencil', pos: [0, 0.3, -0.332], facing: 0, height: 0.13, width: 0.95, color: '#fff1dc' });
    // the lid, propped open against the van
    kit.at({ pos: [0, 0.62, 0.33], rotY: 0 }, () => {
      kit._strut(shell, [0, 0, 0.02], [0, 0.6, 0.2], 1.24, 0.07); kit._strut(foam, [0, 0.05, -0.018], [0, 0.56, 0.135], 1.1, 0.02, false);
    });
    kit.sign({ text: '1  CHECK YOUR LINK\n2  TAKE YOUR VOLT\n3  LOOK OUT FOR EACH OTHER', style: 'shop', pos: [0, 0.96, 0.37], facing: 0, height: 0.3, width: 0.9, color: '#d9d2bd' });
    kit.prop('medical_box_01', { pos: [0.0, 0.0, -0.9], rotY: 14, collide: false });
  });
  kit.collider({ size: [1.24, 0.64, 0.66], pos: CASE, rotY: 'w', surface: 'metal' });
  // the sidearm in its cut-out: a simple stand-in that reads as the VOLT from two metres
  const volt = kit.dynamic(() => {
    const grey = kit.mat({ name: 'metal_painted', color: '#aeb6ba' }), blk = kit.mat({ name: 'plastic', color: '#0c0e10', roughness: 0.5 }), em = c.own.emissive('always');
    kit.at({ pos: [CASE[0], CASE[1] + 0.64, CASE[2]], rotY: 'w' }, () => kit.at({ pos: [0.02, 0, -0.02], rotY: 12 }, () => c.flags({ shadow: false }, () => {
      c.box(grey, -0.06, 0.035, 0.03, 0.4, 0.05, 0.09, 0, F.ALL); c.box(blk, 0.0, 0.03, -0.04, 0.26, 0.045, 0.06, 0, F.ALL);
      kit._strut(blk, [0.13, 0.03, -0.02], [0.18, 0.03, -0.2], 0.045, 0.08); c.box(grey, -0.29, 0.035, 0.03, 0.07, 0.035, 0.05, 0, F.ALL);
      c.colorRGB(0.35, 0.85, 1); c.box(em, -0.04, 0.064, 0.035, 0.24, 0.006, 0.016, 0, F.ALL); c.box(em, 0.1, 0.064, 0.02, 0.03, 0.006, 0.05, 0, F.ALL); c.color(null);
    })));
  });
  kit.onUpdate((dt, G) => { volt.visible = !G.flags.get('story.m1.armed'); });
  kit.light({ kind: 'screen', pos: [CASE[0], 0.95, CASE[2]], always: true, fixture: false, color: 0x7fdcff, intensity: 4, range: 3.4, glow: 0.35 });
  kit.anchor('m1.case', [CASE[0], 0.7, CASE[2]], 'e');
  kit.anchor('m1.case_front', [CASE[0] - 1.35, 0, CASE[2]], 'e');
}

function corner(kit) {
  kit.prop('flood_light_tripod_01', { pos: [-104.9, 0, 38.0], rotY: 140 });
  kit.light({ kind: 'flood', pos: [-104.9, 1.72, 38.0], dir: [-0.9, -0.7, 2.6], always: true, fixture: false, intensity: 130, range: 18, pool: 4.6, glow: 1.0 });
  kit.prop('cable_spool_01', { pos: [-101.2, 0, 42.6], rotY: 65 }); genset(kit, [-103.6, 0, 37.2], 100);
  kit.cable({ from: [-103.5, 0.3, 37.3], to: [-104.9, 0.3, 38.0], sag: 0.28 });
  for (const [x, z] of [[-105.0, 42.9], [-100.6, 41.9]]) kit.prop('traffic_cone_01', { pos: [x, 0, z], rotY: x * 31, collide: false });
  kit.puddle({ pos: [-111.2, 0, 42.2], size: [3.4, 1.8], rot: 12 }); kit.puddle({ pos: [-104.8, 0, 43.9], size: [2.6, 1.3], rot: 160 }); kit.puddle({ pos: [-92.4, 0, 40.8], size: [3.2, 1.6], rot: 30 });
}

/** The roller shutter at the mouth of the alley: jammed waist high on a stack of crates until the power is back. */
function shutter(kit, G) {
  const c = kit.core, F = kit.F, z = 31.0, top = L + 3.35, drop = top - (L + SHUTTER_GAP), w = AX1 - AX0;
  // portal between the two buildings, with the alley's name over it
  kit.box({ size: [w, 1.15, 0.5], pos: [AX, top, z - 0.1], mat: 'brick_dark' }); kit.box({ size: [w + 0.2, 0.12, 0.64], pos: [AX, top + 1.15, z - 0.1], mat: 'concrete' });
  kit.sign({ text: 'LANTERN ALLEY', style: 'shop', pos: [AX, top + 0.62, z + 0.16], facing: 's', height: 0.42, width: 2.9, color: '#e0cfa0' });
  c.box(kit.mat(DARK), AX, top - 0.12, z - 0.1, w, 0.46, 0.44, 0, F.ALL);
  for (const x of [AX0 + 0.07, AX1 - 0.07]) c.box(kit.mat(DARK), x, L + 1.65, z - 0.1, 0.14, 3.4, 0.16, 0, F.SIDES);
  const leaf = kit.dynamic(() => {
    const m = kit.mat({ name: 'corrugated_steel', color: '#7f8a90' }), dk = kit.mat(DARK);
    kit.at({ pos: [0, 0, 0] }, () => {
      c.box(m, 0, -drop / 2, 0, w - 0.28, drop, 0.05, 0, F.ALL, 0.6);
      for (let y = 0.2; y < drop; y += 0.2) c.box(dk, 0, -y, 0, w - 0.28, 0.014, 0.062, 0, F.NZ | F.PZ);
      c.box(kit.mat('hazard_stripes'), 0, -drop + 0.07, 0, w - 0.28, 0.14, 0.075, 0, F.ALL, 0.5);
      kit.sign({ text: 'JAMMED. MIND YOUR HEAD.\nPELL, NO. 3', style: 'info', pos: [0.75, -drop + 0.55, 0.034], facing: 's', height: 0.4, width: 1.05 });
      kit.sign({ text: 'NO PARKING · DELIVERIES 6 TO 10', style: 'stencil', pos: [-0.75, -drop + 1.35, 0.034], facing: 's', height: 0.16, width: 1.9, color: '#d9d2bd' });
    });
  });
  leaf.position.set(AX, top, z - 0.1);
  const box = new THREE.Box3(new THREE.Vector3(AX0, L + SHUTTER_GAP, z - 0.16), new THREE.Vector3(AX1, top + 0.1, z - 0.04));
  G.physics?.addDynamicBox('m1.shutter', box, { enabled: true, surface: 'metal' });
  // what jams it: three plastic crates somebody pushed under the bottom bar
  for (let i = 0; i < 3; i++) kit.prop('container_plastic_02', { pos: [AX1 - 0.52, L + i * 0.434, z - 0.1], rotY: 88 + i * 5 });
  // with the power back the motor finally lifts it clear, and it stays up
  let t = 0;
  kit.onUpdate((dt, g) => {
    const want = g.flags.get('power.oldtown') ? 1 : 0;
    if (t === want) return;
    const was = t; t = want > t ? Math.min(1, t + dt / 3.2) : 0;
    leaf.scale.y = 1 - 0.9 * t * t * (3 - 2 * t);
    g.physics?.setDynamicEnabled('m1.shutter', t < 0.8);
    if (was < 1 && t === 1) g.bus.emit('door:opened', { id: 'm1.shutter', pos: new THREE.Vector3(AX, L + 1.2, z) });
  });
  kit.light({ kind: 'emergency', pos: [AX1 - 0.5, top - 0.5, z - 0.6], intensity: 7, range: 7 });
  kit.anchor('m1.shutter', [AX - 0.6, L + 0.7, z + 0.2], 'n'); kit.anchor('m1.shutter_front', [AX - 0.6, L, z + 2.2], 'n');
  kit.anchor('m1.alley_in', [AX, L, 28.2], 'n');
}

export function buildStart(kit, G) { barrier(kit); van(kit); equipmentCase(kit); corner(kit); shutter(kit, G); }
