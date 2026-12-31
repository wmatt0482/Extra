// Breakwater Works: Pump House No. 2. A harbour-board brick hall with three end-suction pump sets, a suction
// manifold along the south wall, discharge risers into an overhead header, valve wheels, an overhead hoist,
// the old gauge board and, bolted in front of it, the HELIX console `side.pumps`. The yard feeder breaker that
// brings the waterfront back is on the north wall. The pumps keep the low yard dry: see lowyard in harbour.js.
import { PAL, lantern, ring, handwheel, gateValve, lens } from './parts.js';

export const PUMP = { rect: [13, 52, 37, 68], H: 5.4, pumps: [18.5, 24.5, 30.5], pz: 58.5 };

/** One pump set on its plinth: motor, coupling guard, bearing housing, volute, suction branch and discharge riser. */
function pumpSet(kit, x, n) {
  const L = kit.LOT, z = PUMP.pz, core = kit.core, body = kit.mat(PAL.pump), pipe = PAL.pipe, yc = L + 1.07;
  kit.box({ size: [3.5, 0.35, 1.5], pos: [x, L, z], mat: { name: 'concrete', color: '#6d6b66' } });
  kit.box({ size: [3.54, 0.06, 1.54], pos: [x, L + 0.02, z], mat: 'hazard_stripes', collide: false, faces: kit.F.SIDES });
  // motor with cooling fins, feet and terminal box
  kit.cylinder({ pos: [x - 0.8, yc - 0.5, z], radius: 0.5, height: 1.3, axis: 'x', mat: PAL.pump, segs: 14 });
  for (let k = 0; k < 6; k++) core.cyl(body, [x - 1.32 + k * 0.2, yc, z], [x - 1.29 + k * 0.2, yc, z], 0.545, 0.545, { segs: 14 });
  core.cyl(body, [x - 1.62, yc, z], [x - 1.45, yc, z], 0.36, 0.5, { segs: 14, caps: 1 });
  kit.box({ size: [1.1, 0.14, 1.0], pos: [x - 0.8, L + 0.35, z], mat: PAL.steel, collide: false });
  kit.box({ size: [0.34, 0.2, 0.3], pos: [x - 0.8, yc + 0.48, z], mat: PAL.steel, collide: false });
  // coupling guard, bearing housing, volute
  kit.box({ size: [0.4, 0.62, 0.6], pos: [x + 0.05, L + 0.74, z], mat: { name: 'metal_painted', color: '#c59a1c', roughness: 0.6 }, collide: false });
  core.cyl(body, [x + 0.25, yc, z], [x + 0.62, yc, z], 0.24, 0.24, { segs: 10, caps: 0 });
  kit.box({ size: [0.36, 0.5, 0.5], pos: [x + 0.44, L + 0.35, z], mat: PAL.steel, collide: false });
  kit.cylinder({ pos: [x + 0.92, yc - 0.64, z], radius: 0.64, height: 0.56, axis: 'x', mat: PAL.pump, segs: 16 });
  core.cyl(body, [x + 1.2, yc, z], [x + 1.36, yc, z], 0.36, 0.26, { segs: 12, caps: 0 });
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; core.cyl(kit.mat(PAL.galv), [x + 0.62, yc + Math.sin(a) * 0.56, z + Math.cos(a) * 0.56], [x + 0.66, yc + Math.sin(a) * 0.56, z + Math.cos(a) * 0.56], 0.03, 0.03, { segs: 5 }); }
  kit.sign({ text: 'P' + n, pos: [x - 0.8, L + 0.19, z - 0.762], facing: 'n', style: 'stencil', height: 0.24, width: 0.5, color: '#e8e2cf' });
  kit.sign({ text: 'P' + n, pos: [x - 0.8, yc + 0.05, z - 0.556], facing: 'n', style: 'stencil', height: 0.3, width: 0.6, color: '#d5d0bf' });
  // suction branch: low along the floor from the manifold, up into the eye of the pump, with a gate valve
  kit.pipe({ path: [[x + 1.36, yc, z], [x + 2.0, yc, z], [x + 2.0, L + 0.45, z + 0.62], [x + 2.0, L + 0.45, 66.9]], radius: 0.2, mat: pipe });
  gateValve(kit, [x + 2.0, L + 0.45, 63.2], 0.2, 'z');
  for (const zz of [60.6, 65.4]) kit.box({ size: [0.5, 0.25, 0.16], pos: [x + 2.0, L, zz], mat: PAL.steel, collide: false });
  // discharge: up from the volute, non-return valve, isolating valve with a chain wheel, then over to the header
  kit.pipe({ path: [[x + 0.92, yc + 0.5, z - 0.25], [x + 0.92, 3.9, z - 0.25], [x + 0.92, 3.9, 54.0]], radius: 0.17, mat: pipe, collide: false });
  kit.collider({ size: [0.36, 2.6, 0.36], pos: [x + 0.92, yc + 0.5, z - 0.25], surface: 'metal' });
  core.cyl(kit.mat(pipe), [x + 0.92, 2.25, z - 0.25], [x + 0.92, 2.75, z - 0.25], 0.26, 0.26, { segs: 10 });
  core.cyl(kit.mat(pipe), [x + 0.92, 3.9, 56.0], [x + 0.92, 3.9, 56.5], 0.25, 0.25, { segs: 10 });
  handwheel(kit, [x + 0.92, 3.45, 56.25], 0.3, 'y');
  core.cyl(kit.mat(PAL.galv), [x + 0.92, 3.45, 56.25], [x + 0.92, 3.9, 56.25], 0.02, 0.02, { segs: 4, caps: 0 });
  for (const dx of [-0.26, 0.26]) core.cyl(kit.mat(PAL.steel), [x + 0.92 + dx, 3.42, 56.25], [x + 0.92 + dx, 1.5, 56.25], 0.008, 0.008, { segs: 3, caps: 0 });
  kit.decal('oil', { pos: [x + 0.3, L + 0.006, z + 1.05], size: 1.6, rot: n * 70 });
}

/** Build the pump house. Registers terminal `side.pumps`, log `waterfront.log.pumps`, door `waterfront.pump.door`, anchors waterfront.pump.*. */
export function buildPumpHouse(kit, G) {
  const L = kit.LOT, [x0, z0, x1, z1] = PUMP.rect, H = PUMP.H, core = kit.core, F = kit.F;
  const steel = kit.mat(PAL.steel), S = (a, b, w = 0.1, h = 0.1, m = steel) => kit._strut(m, a, b, w, h);

  kit.room({
    rect: PUMP.rect, height: H, wall: { out: 'brick_dark', in: 'brick_painted', thick: 0.3 }, floor: 'concrete_floor', ceil: false, baseboard: false,
    plinth: { height: 0.7, mat: 'concrete_dirty' },
    doors: [{ side: 'e', at: 9, id: 'waterfront.pump.door', width: 1.0, auto: true }, { side: 's', at: 22.2, width: 1.5, height: 2.3, type: 'open' }],
    windows: [8, 13, 22.5].map((at) => ({ side: 'n', at, width: 1.5, height: 2.6, sill: 1.6, glass: 'glass_dirty' }))
      .concat([4, 9.5, 15].map((at) => ({ side: 's', at, width: 1.5, height: 2.6, sill: 1.6, glass: 'glass_dirty' })), [{ side: 'e', at: 13, width: 1.2, height: 1.4, sill: 1.6, glass: 'glass_dirty' }]),
  });
  kit.roof({ rect: [x0, z0, x1, z1], y: L + H, type: 'gable', height: 2.4, axis: 'x', mat: 'corrugated_rust', gable: 'brick_dark', overhang: 0.45 });
  kit.box({ size: [14, 0.5, 1.2], pos: [25, L + H + 2.3, 60], mat: { name: 'corrugated_steel', color: '#5c5a55', roughness: 0.8 }, collide: false });
  kit.cylinder({ pos: [17, L + H + 1.2, 57.2], radius: 0.28, height: 2.3, mat: PAL.galv, segs: 10, collide: false });
  core.cyl(kit.mat(PAL.galv), [17, L + H + 3.5, 57.2], [17, L + H + 3.62, 57.2], 0.42, 0.12, { segs: 10 });
  kit.emitter({ kind: 'steam', pos: [17, L + H + 3.7, 57.2], zone: 'waterfront', rate: 5, size: [0.3, 2.2], alpha: 0.16 });
  // roof trusses (the hall is open to the rafters)
  for (const x of [16, 22, 28, 34]) {
    const yb = L + H - 0.12, zc = (z0 + z1) / 2;
    S([x, yb, z0 + 0.3], [x, yb, z1 - 0.3], 0.1, 0.14); S([x, yb, z0 + 0.3], [x, yb + 2.3, zc], 0.09, 0.12); S([x, yb + 2.3, zc], [x, yb, z1 - 0.3], 0.09, 0.12);
    S([x, yb, zc], [x, yb + 2.3, zc], 0.07, 0.07); S([x, yb, zc - 4], [x, yb + 1.15, zc - 4], 0.06, 0.06); S([x, yb, zc + 4], [x, yb + 1.15, zc + 4], 0.06, 0.06);
    S([x, yb, zc], [x, yb + 1.15, zc - 4], 0.06, 0.06); S([x, yb, zc], [x, yb + 1.15, zc + 4], 0.06, 0.06);
  }
  for (const z of [56, 60, 64]) S([x0 + 0.3, L + H + (z === 60 ? 2.2 : 1.1), z], [x1 - 0.3, L + H + (z === 60 ? 2.2 : 1.1), z], 0.07, 0.1);

  // ---- machinery ------------------------------------------------------------------------------------
  PUMP.pumps.forEach((x, i) => pumpSet(kit, x, i + 1));
  // suction manifold along the south wall, out through the wall to the low yard sump
  const ym = L + 0.45;
  kit.pipe({ path: [[33.4, ym, 66.9], [15.2, ym, 66.9]], radius: 0.26, mat: PAL.pipe });
  core.cyl(kit.mat(PAL.pipe), [33.4, ym, 66.9], [33.5, ym, 66.9], 0.36, 0.36, { segs: 12 });
  kit.pipe({ path: [[15.2, ym, 66.9], [15.2, ym, 69.4]], radius: 0.26, mat: PAL.pipe, flanges: false });
  gateValve(kit, [16.4, ym, 66.9], 0.26, 'x');
  for (const x of [17.5, 23.4, 29.4]) kit.box({ size: [0.2, 0.2, 0.6], pos: [x, L, 66.9], mat: PAL.steel, collide: false });
  // discharge header under the rafters, out through the west wall
  kit.pipe({ path: [[32.6, 3.9, 54.0], [11.4, 3.9, 54.0]], radius: 0.24, mat: PAL.pipe, collide: false });
  core.cyl(kit.mat(PAL.pipe), [32.6, 3.9, 54.0], [32.72, 3.9, 54.0], 0.33, 0.33, { segs: 12 });
  for (const x of [15.5, 21.5, 27.5, 33]) { S([x, 3.9 + 0.3, 54.0], [x, L + H - 0.1, 54.0], 0.03, 0.03); S([x - 0.3, 3.9 - 0.27, 54.0], [x + 0.3, 3.9 - 0.27, 54.0], 0.05, 0.05); for (const d of [-0.3, 0.3]) S([x + d, 3.9 - 0.27, 54.0], [x + d, 3.9 + 0.3, 54.0], 0.025, 0.025); }
  // overhead hoist beam with a chain block parked over pump 2
  kit.beam({ from: [x0 + 0.3, 4.95, PUMP.pz + 1.2], to: [x1 - 0.3, 4.95, PUMP.pz + 1.2], size: [0.22, 0.4], profile: 'I', mat: { name: 'metal_painted', color: '#b58d1e', roughness: 0.7 } });
  kit.box({ size: [0.5, 0.34, 0.42], pos: [26.2, 4.38, PUMP.pz + 1.2], mat: PAL.craneDark, collide: false });
  for (const d of [-0.06, 0.06]) core.cyl(steel, [26.2 + d, 4.38, PUMP.pz + 1.2], [26.2 + d, 2.7, PUMP.pz + 1.2], 0.012, 0.012, { segs: 4, caps: 0 });
  kit.box({ size: [0.16, 0.22, 0.1], pos: [26.2, 2.5, PUMP.pz + 1.2], mat: { name: 'metal_painted', color: '#c59a1c' }, collide: false });
  ring(kit, PAL.steel, [26.2, 2.38, PUMP.pz + 1.2], 0.09, 0.022, { plane: 'x', segs: 8, arc: 0.7, start: Math.PI * 0.8, tube: 4 });
  kit.sign({ text: 'SWL 2 T', pos: [24.5, 4.95, PUMP.pz + 1.08], facing: 'n', style: 'stencil', height: 0.2, width: 1.0, color: '#1c1c1c' });
  // floor: drain channel under the suction branches, sump cover, wear
  core.flags({ shadow: false }, () => { core.box(kit.mat('metal_grate'), 25, L + 0.008, 62.0, 17, 0.012, 0.5, 0, F.PY); core.box(kit.mat('metal_grate'), 14.6, L + 0.008, 60, 1.2, 0.012, 1.2, 0, F.PY); });
  kit.box({ size: [17.2, 0.02, 0.7], pos: [25, L - 0.012, 62.0], mat: { name: 'concrete', color: '#1a1c1e' }, collide: false, faces: F.PY });
  kit.puddle({ pos: [21.6, L, 64.2], size: [2.6, 1.5], rot: 20 }); kit.puddle({ pos: [28.4, L, 55.6], size: [1.8, 1.2], rot: -30 }); kit.puddle({ pos: [16.2, L, 62.8], size: [1.6, 1.1] });
  kit.decal('stain', { pos: [27, L + 0.006, 64], size: 3 }); kit.decal('grime', { pos: [20, L + 0.006, 55.5], size: 3.4 });
  kit.decal('leak', { pos: [13.32, L + 2.6, 57], normal: [1, 0, 0], size: [1.4, 3.6] }); kit.decal('leak', { pos: [22, L + 2.4, 67.68], normal: [0, 0, -1], size: [1.2, 3.2] });
  kit.emitter({ kind: 'drip', pos: [23.4, ym - 0.3, 66.9], rate: 0.8 }); kit.emitter({ kind: 'drip', pos: [25.42, 3.6, 54.0], rate: 0.6 });

  // ---- control corner (north-east): gauge board, HELIX console, desk, log --------------------------------
  const bx = x1 - 0.34;
  kit.box({ size: [0.1, 1.7, 3.4], pos: [bx, L + 0.95, 54.9], mat: { name: 'wood_planks', color: '#3b2f25' }, collide: false });
  kit.sign({ text: 'PUMP HOUSE No. 2   SUCTION · DISCHARGE · AMPS', pos: [bx - 0.055, L + 2.55, 54.9], facing: 'w', style: 'plate', height: 0.12, width: 3.0 });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
    const gz = 53.75 + i * 0.78, gy = L + 1.45 + j * 0.62;
    core.cyl(kit.mat({ name: 'copper', roughness: 0.4 }), [bx - 0.05, gy, gz], [bx - 0.1, gy, gz], 0.2, 0.2, { segs: 12, caps: 0 });
    core.cyl(kit.mat('ceramic'), [bx - 0.06, gy, gz], [bx - 0.09, gy, gz], 0.175, 0.175, { segs: 12, caps: 2 });
    const a = -2.2 + ((i * 3 + j * 5) % 7) * 0.2; kit._strut(steel, [bx - 0.1, gy, gz], [bx - 0.1, gy + Math.cos(a) * 0.14, gz + Math.sin(a) * 0.14], 0.012, 0.012, false);
  }
  for (let i = 0; i < 6; i++) lens(kit, i < 2 ? 'always' : 'waterfront', i < 2 ? 0xff3524 : 0x38e07a, [bx - 0.06, L + 1.08, 53.7 + i * 0.48], [0.02, 0.05, 0.05]);
  kit.terminal({ id: 'side.pumps', pos: [35.0, L, 54.9], facing: 'w', label: 'PUMP CONTROL', prompt: 'Use pump control', puzzle: { type: 'flow-ratio', title: 'Pump Mix Valves', fluids: ['seawater', 'priming water'] } });
  kit.box({ size: [0.85, 0.05, 1.9], pos: [bx - 0.5, L + 0.74, 58.3], mat: { name: 'wood_planks', color: '#5a4634' } });
  for (const z of [57.45, 59.15]) kit.box({ size: [0.8, 0.74, 0.06], pos: [bx - 0.5, L, z], mat: PAL.steel, collide: false });
  kit.box({ size: [0.5, 0.42, 0.44], pos: [bx - 1.3, L, 58.9], mat: { name: 'metal_painted', color: '#3f4a45' }, collide: false });                    // stool
  kit.box({ size: [0.3, 0.2, 0.22], pos: [bx - 0.42, L + 0.79, 57.75], mat: { name: 'metal_painted', color: '#7c2d22' }, collide: false });            // tool tin
  kit.cylinder({ pos: [bx - 0.6, L + 0.79, 58.75], radius: 0.045, height: 0.1, mat: 'ceramic', segs: 8, collide: false });                           // mug
  lantern(kit, [bx - 0.62, L + 0.79, 59.0], { intensity: 7, range: 10, glow: 0.3 });                                                               // Sol's lamp, still burning
  kit.log({ id: 'waterfront.log.pumps', pos: [bx - 0.55, L + 0.79, 58.25], facing: 100, title: 'Pump house night book',
    text: 'Night book, Pump House No. 2. 5:40 PM all three sets running sweet, sump at one third. 5:52 PM lights gone, sets tripped, every panel on the HELIX box asking me for a ratio I do not set. Low yard takes the tide through the old culvert when we are not pumping, so it will be over the stocks by ten. Machines on the crane. I have gone to sit with the Lunds in the net loft. If you can read this and you can do sums, prime 1 to 3 and throw the yard feeder. Sol.' });
  // yard feeder breaker on the north wall
  kit.box({ size: [1.3, 2.1, 0.42], pos: [31, L, z0 + 0.52], mat: { name: 'metal_painted', color: '#59616a', roughness: 0.6 } });
  kit.box({ size: [1.32, 0.22, 0.44], pos: [31, L + 1.85, z0 + 0.52], mat: 'hazard_stripes', collide: false, faces: F.SIDES });
  kit.box({ size: [0.5, 0.75, 0.05], pos: [31, L + 0.85, z0 + 0.75], mat: PAL.steel, collide: false });
  kit._strut(kit.mat(PAL.valve), [31.36, L + 1.25, z0 + 0.76], [31.36, L + 1.62, z0 + 0.98], 0.05, 0.05);
  kit.box({ size: [0.1, 0.1, 0.1], pos: [31.36, L + 1.2, z0 + 0.72], mat: PAL.steel, collide: false });
  kit.sign({ text: 'YARD FEEDER  WF-1', pos: [31, L + 1.72, z0 + 0.735], facing: 's', style: 'plate', height: 0.11, width: 0.9 });
  lens(kit, 'always', 0xff3524, [30.7, L + 1.45, z0 + 0.74], [0.05, 0.05, 0.02]); lens(kit, 'waterfront', 0x38e07a, [30.85, L + 1.45, z0 + 0.74], [0.05, 0.05, 0.02]);
  kit.pipe({ path: [[31, L + 2.1, z0 + 0.5], [31, L + H - 0.3, z0 + 0.5]], radius: 0.04, mat: PAL.galv, flanges: false, collide: false });
  // bench with spare valve wheels on the wall above it (west end, north wall)
  kit.box({ size: [3.2, 0.06, 0.7], pos: [16.4, L + 0.84, z0 + 0.66], mat: { name: 'wood_planks', color: '#5a4634' } });
  for (const x of [15.0, 17.8]) kit.box({ size: [0.08, 0.84, 0.6], pos: [x, L, z0 + 0.66], mat: PAL.steel, collide: false });
  kit.box({ size: [3.0, 0.04, 0.55], pos: [16.4, L + 0.3, z0 + 0.66], mat: { name: 'wood_planks', color: '#4a3a2c' }, collide: false });
  for (const [x, R, m] of [[15.2, 0.3, PAL.valve], [16.0, 0.22, PAL.pump], [16.7, 0.34, PAL.valve], [17.55, 0.26, PAL.pipe]]) handwheel(kit, [x, L + 1.75, z0 + 0.36], R, 'z', m);
  kit.box({ size: [0.5, 0.24, 0.26], pos: [15.4, L + 0.9, z0 + 0.6], mat: { name: 'metal_painted', color: '#2e4f72' }, collide: false });
  kit.cylinder({ pos: [17.3, L + 0.9, z0 + 0.62], radius: 0.09, height: 0.24, mat: { name: 'metal_painted', color: '#8a8d90' }, segs: 8, collide: false });
  kit.prop('barrel', { pos: [14.1, L, 54.4], color: '#4d5a3a' }); kit.prop('barrel', { pos: [14.2, L, 55.2], color: '#2f5d8a' }); kit.prop('pallet', { pos: [33.7, L, 65.5], rotY: 8 }); kit.prop('crate', { pos: [33.7, L + 0.14, 65.5], rotY: 14, scale: 0.8 });

  // ---- lights -----------------------------------------------------------------------------------------
  for (const x of PUMP.pumps) kit.light({ kind: 'highbay', pos: [x + 0.5, L + H - 0.9, 60.6], intensity: 70, range: 16 });
  kit.light({ kind: 'emergency', pos: [bx - 0.5, L + 3.3, 56.9], always: true });
  kit.light({ kind: 'emergency', pos: [14.2, L + 3.3, 66.6], always: true });
  kit.light({ kind: 'wall', pos: [x1 + 0.06, L + 2.75, 61], facing: 'e', color: 0xff9a33, intensity: 16, range: 9 });
  kit.sign({ text: 'PUMP HOUSE No. 2', pos: [x1 + 0.02, L + 3.3, 61], facing: 'e', style: 'plate', height: 0.3, width: 3.0 });
  kit.sign({ text: 'PORT CALDER HARBOR BOARD', pos: [x1 + 0.02, L + 3.0, 61], facing: 'e', style: 'plate', height: 0.14, width: 3.0 });
  kit.sign({ text: 'DANGER\nMOVING MACHINERY', pos: [x1 + 0.02, L + 1.6, 62.2], facing: 'e', style: 'danger', height: 0.4, width: 0.8 });

  // ---- outside: the discharge main down the west side to the quay outfall, the suction main to the low yard --
  const wx = 11.4;
  kit.pipe({ path: [[wx, 3.9, 54.0], [wx, L + 0.55, 54.0], [wx, L + 0.55, 94.4], [wx, L - 0.3, 94.4]], radius: 0.24, mat: PAL.pipe });
  for (let z = 58; z < 94; z += 6) kit.box({ size: [0.7, 0.32, 0.3], pos: [wx, L, z], mat: 'concrete_dirty', collide: false });
  gateValve(kit, [wx, L + 0.55, 90.5], 0.24, 'z');
  kit.pipe({ path: [[wx, -0.6, 103.5], [wx, -0.6, 104.5]], radius: 0.3, mat: PAL.rust, flanges: false, collide: false });       // outfall through the quay wall
  kit.emitter({ kind: 'steam', pos: [wx, -1.25, 104.9], zone: 'waterfront', rate: 6, life: 1.4, size: [0.3, 1.1], vel: [0, 0.25, 0.5], color: [0.6, 0.66, 0.7], alpha: 0.22 });
  kit.pipe({ path: [[15.2, ym, 69.4], [15.2, ym, 72.0], [15.2, L - 0.5, 72.0]], radius: 0.26, mat: PAL.pipe });
  core.cyl(kit.mat(PAL.pipe), [15.2, L - 0.5, 72.0], [15.2, L - 0.68, 72.0], 0.26, 0.4, { segs: 12, caps: 0 });
  kit.box({ size: [0.7, 0.3, 0.3], pos: [15.2, L, 70.2], mat: 'concrete_dirty', collide: false });

  kit.anchor('waterfront.pump.door', [x1 + 1.6, L, 61], 90);
  kit.anchor('waterfront.pump.desk', [33.9, L, 54.9], -90);
  kit.anchor('waterfront.pump.breaker', [31, L, z0 + 1.5], 0);
  kit.anchor('waterfront.pump.floor', [26, L, 56], 90);
  kit.zone('waterfront.pumphouse', PUMP.rect, { ambience: 'hall', label: 'Pump House No. 2', power: 'waterfront', y1: L + H });      // up to the eaves: what is in the zone is not drawn from afar, and the roof has to be
  kit.cover([20.6, L, 56.6]); kit.cover([26.6, L, 60.2]); kit.cover([33.0, L, 63.5]);
}
