// Kessler Parking and Coil Alley: the three-level parking structure on the north-east block, its roof, the cable
// gantry to the substation landing and the alley under it. The parts live in ./garage/:
//   layout.js     shared dimensions, paint and lamp helpers
//   structure.js  slabs, parapets, columns, ramps
//   tower.js      stair tower, lift lobbies, the lookout on the stair head
//   entry.js      barriers and booth on Kessler Street, street signs
//   fittings.js   trolleys, machines, hanging signs and other small parts
//   decks.js      bays, pipes, lamps, cars: the dressing of each deck
//   roof.js       plant, line crew's drums, RAIL lance cache, gantry
//   alley.js      Coil Alley
//   gameplay.js   anchors, patrols, spawn groups, cover, the camp under the ramp
// Ways up: the three ramps (vehicle entry at (9, 0) on Kessler) and the stair tower (50, 31) on Harbor; machines
// use both. A side door at (52, -10) opens on Coil Alley, opposite the substation side gate.
import { X0, X1, Z0, Z1, F2F, Y, ROOF, TOWER, LOBBY } from './garage/layout.js';
import { buildStructure } from './garage/structure.js';
import { buildTower, LOOKOUT } from './garage/tower.js';
import { buildEntry } from './garage/entry.js';
import { buildDecks } from './garage/decks.js';
import { buildRoof } from './garage/roof.js';
import { buildAlley } from './garage/alley.js';
import { buildGameplay } from './garage/gameplay.js';

// Finish per material: every painted, brushed or moulded part of the garage shares one, so that colours (vertex tints)
// are the only difference between them and each material stays one batch.
const FINISH = { metal_painted: { roughness: 0.6 }, steel_brushed: { color: '#9da2a5' }, plastic: { roughness: 0.6, color: '#8a8d90' }, rubber: { color: '#1b1b1d' }, fabric: { color: '#8f8f8c' }, tarp: { color: '#7d8288' } };
// Only the frame throws shadows; fittings stand on covered decks, and what stands under the open sky hides a plain
// concrete block that casts for it (cars below, air plant in roof.js).
const CASTS = /^(concrete|brick|roof|metal_grate|corrugated)/;

/** The kit as the garage uses it: shared finishes, no shadow pass for fittings, no separate detail batches. */
function lean(kit) {
  const own = new Map(), core = Object.create(kit.core), K = Object.create(kit);
  K.mat = (spec) => {
    if (!spec || spec.mat || spec.isMaterial) return kit.mat(spec);
    if (spec === 'chrome') spec = { name: 'steel_brushed', color: '#cfd4d8' };
    const name = typeof spec === 'string' ? spec : spec.name, key = typeof spec === 'string' ? spec : JSON.stringify(spec);
    let r = own.get(key); if (r) return r;
    const f = FINISH[name]; let sp = spec;
    if (f) { const o = typeof spec === 'string' ? {} : spec; sp = o.emissive || o.opacity !== undefined ? spec : { name, ...f, ...(o.color ? { color: o.color } : {}) }; if (Object.keys(sp).length === 1) sp = name; }
    r = kit.mat(sp); if (!CASTS.test(name)) r = { ...r, noShadow: true };
    own.set(key, r); return r;
  };
  core.mat = K.mat; core.flags = (f, fn) => { const { detail, shadow, ...rest } = f; return kit.core.flags(rest, fn); };
  K.core = core;
  for (const k of ['prop', 'light', 'sign', 'door', 'cache', 'log', 'pickup', 'breakable', 'streetLamp', 'wire', 'cable', 'fence', 'drain', 'ladder', 'railing', 'pipe']) if (typeof kit[k] === 'function') K[k] = (...a) => kit.core.flags({ shadow: false }, () => kit[k](...a));
  // cars under the open sky carry a plain block inside the body that throws their shadow in the frame's own batch
  K.vehicle = (kind, o) => {
    kit.core.flags({ shadow: false }, () => kit.vehicle(kind, o)); if (o.pos[1] < ROOF - 0.1) return;
    const [L, W, belt, top, a, b] = CAR[kind] || CAR.sedan;
    kit.at({ pos: o.pos, rotY: o.rotY }, () => { const m = kit.mat('concrete'); kit.core.box(m, 0, belt / 2 + 0.1, 0, W - 0.16, belt - 0.28, L - 0.4, 0, kit.F.ALL); kit.core.box(m, 0, (belt + top) / 2 - 0.08, (a + b) / 2, W - 0.55, top - belt, b - a, 0, kit.F.ALL); });
  };
  return K;
}
// length, width, belt line, roof height less a little, cabin from and to (z, nose at the front)
const CAR = { sedan: [4.6, 1.8, 0.84, 1.36, -0.3, 0.6], hatchback: [4.1, 1.75, 0.86, 1.4, -0.25, 1.4], suv: [4.8, 1.92, 1.02, 1.66, -0.5, 1.9], pickup: [5.4, 1.95, 1.04, 1.7, -0.75, 0.6], van: [5.3, 2.0, 1.2, 2.1, -1.4, 2.5] };

export default {
  id: 'garage',
  bounds: [9, -31, 56, 31],
  build(kit) {
    const R = [X0, Z0, X1, Z1];
    kit.zone('garage', R, { label: 'Kessler Parking', ambience: 'industrial', y0: -1, y1: ROOF - 0.4, interior: 0.15 });
    for (let k = 1; k < 3; k++) kit.zone('garage.level' + (k + 1), R, { label: `Kessler Parking, Level ${k + 1}`, ambience: 'industrial', y0: Y[k] - 0.4, y1: Y[k] + F2F - 0.4, interior: 0.15, mapLabel: false });
    kit.zone('garage.roof', R, { label: 'Garage Roof', ambience: 'rooftop', y0: ROOF - 0.4, y1: LOOKOUT + 20, mapLabel: false });
    kit.zone('garage.stairs', TOWER, { ambience: 'interior', y0: 0, y1: LOOKOUT - 0.4, mapLabel: false });
    kit.zone('garage.lobby', LOBBY, { ambience: 'interior', y0: 0, y1: LOOKOUT - 0.4, mapLabel: false });
    const K = lean(kit);
    buildStructure(K); buildTower(K); buildEntry(K); buildDecks(K); buildRoof(K); buildAlley(K); buildGameplay(K);
  },
};
