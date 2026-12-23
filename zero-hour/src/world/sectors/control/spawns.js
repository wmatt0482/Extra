// Helix Control: where the machines stand. Mission 5 uses the m5.* groups; the campaign's free-roam rules pick from
// ambient.control until the building is calm. Facing: w = 90 looks at Kessler Avenue, s = 180 at Marrow Street.
import { L, B, F1, CX, CZ, ring } from './shared.js';

export function buildSpawns(kit) {
  const s = (group, type, x, y, z, yawDeg = 0, patrol = null) => kit.spawn(group, type, [x, y, z], { yawDeg, ...(patrol ? { patrol } : {}) });
  const FLY = L + 3.2;
  // the plaza: the way in that WARDEN expects. Behind the inner barricades, a turret by the doors, drones over the fountain
  s('m5.plaza', 'trooper', 33.2, L, -95.2, 90); s('m5.plaza', 'trooper', 33.0, L, -84.8, 90);
  s('m5.plaza', 'trooper', 29.5, L, -101, 90, [[18, L, -101], [30, L, -101]]); s('m5.plaza', 'turret', 38.6, L, -93.6, 90);
  s('m5.plaza', 'drone', 24, FLY, -99, 90, [[24, FLY, -80], [24, FLY, -99]]); s('m5.plaza', 'drone', 34, FLY, -78, 90, [[18, FLY, -78], [34, FLY, -78]]);
  // the service yard: fewer of them, spread out
  s('m5.yard', 'trooper', 66.2, L, -57.6, 180, [[52, L, -57], [66.2, L, -57.6]]); s('m5.yard', 'trooper', 80, L, -57, 90, [[92, L, -57], [76, L, -57]]); s('m5.yard', 'hound', 52.6, L, -55.4, 180);
  // ground floor
  s('m5.lobby', 'trooper', 57.4, L, -93.8, 90); s('m5.lobby', 'trooper', 57.0, L, -86.4, 90, [[47, L, -84], [57, L, -86.4]]); s('m5.lobby', 'drone', 50, L + 2.4, -95, 90, [[50, L + 2.4, -84], [50, L + 2.4, -95]]);
  s('m5.concourse', 'trooper', 63.4, L, -104, 0, [[63.4, L, -84], [63.4, L, -106]]); s('m5.concourse', 'hound', 64, L, -79.6, 180);
  // operations floor
  s('m5.ops', 'trooper', 58.8, F1, -86, 0); s('m5.ops', 'trooper', 47.4, F1, -86.6, -90, [[59, F1, -84.6], [47.4, F1, -86.6]]); s('m5.ops', 'drone', 63.8, F1 + 2.0, -91, 0, [[63.8, F1 + 2.0, -84], [63.8, F1 + 2.0, -96]]);
  // level B
  s('m5.plant', 'hound', 56, B, -80, 0, [[51.6, B, -80], [58.6, B, -80]]); s('m5.plant', 'hound', 60, B, -68, 0); s('m5.plant', 'drone', 55, B + 2.6, -89.8, 0, [[47, B + 2.6, -89.8], [64, B + 2.6, -89.8]]);
  // the core hall: the stand-in for the guardian, used only when G.boss is missing
  const at = (d, r) => ring((d * Math.PI) / 180, r, B);
  s('m5.guardian', 'aegis', ...at(110, 5.4), 90); s('m5.guardian', 'aegis', ...at(70, 5.4), 90);
  // free roam
  const a = 'ambient.control';
  s(a, 'trooper', 20, L, -100, 0, [[36, L, -100], [20, L, -100]]); s(a, 'hound', 30, L, -79, 0, [[14, L, -79], [30, L, -79]]); s(a, 'drone', 24, FLY, -84, 0, [[24, FLY, -98], [24, FLY, -84]]);
  s(a, 'trooper', 74, L, -57, 90, [[92, L, -57], [74, L, -57]]); s(a, 'drone', 58, FLY, -54, 90, [[96, FLY, -54], [58, FLY, -54]]); s(a, 'hound', 48, L, -55, 0, [[60, L, -57], [48, L, -55]]);
  s(a, 'trooper', 56, L, -96, 90, [[46, L, -84], [56, L, -96]]); s(a, 'trooper', 63.6, L, -106, 180, [[63.6, L, -70], [63.6, L, -106]]); s(a, 'drone', 52, F1 + 2, -86, 0, [[62, F1 + 2, -86], [46, F1 + 2, -86]]);
  s(a, 'hound', 55, B, -80, 0, [[51.6, B, -80], [58.6, B, -80]]); s(a, 'drone', 55, B + 2.6, -89.8, 0, [[47, B + 2.6, -89.8], [64, B + 2.6, -89.8]]);
  void CX; void CZ;
}
