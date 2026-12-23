// Street patrol routes for free roam (integrator). The campaign's ambient rules (src/game/ambient.js) pick from
// the spawn group `ambient.streets`: a small patrol appears out of sight and walks its beat until the streets
// power zone is restored. Points sit on the roadway; each route is an out-and-back along one block.
const Y_DRONE = 3.2;
/** [type, start [x, z], end [x, z]] */
const ROUTES = [
  ['trooper', [-95, -42], [-25, -42]], ['hound', [-90, -38], [-30, -38]], ['drone', [-70, -40], [-20, -40]],
  ['trooper', [25, -42], [95, -42]], ['drone', [30, -40], [100, -40]],
  ['hound', [-75, 38], [-25, 38]], ['drone', [-80, 40], [-15, 40]],
  ['trooper', [25, 42], [95, 42]], ['hound', [30, 38], [100, 38]],
  ['trooper', [-2, -112], [-2, -56]], ['drone', [0, -100], [0, -52]],
  ['hound', [2, -26], [2, 26]], ['drone', [0, -22], [0, 22]],
  ['trooper', [-2, 56], [-2, 94]], ['drone', [-60, 100], [60, 100]], ['hound', [40, 100], [100, 100]],
  ['hound', [118, -26], [118, 26]], ['drone', [118, -100], [118, -45]],
  ['trooper', [-118, -100], [-118, -45]], ['drone', [-118, -26], [-118, 14]],
];

/** Register the street patrol spawn points with the kit. Call once, after the world is built. */
export default function addStreetPatrols(G) {
  if (!G.kit?.spawn || G.world?.spawns?.('ambient.streets')?.length) return 0;
  for (const [type, a, b] of ROUTES) {
    const y = type === 'drone' ? Y_DRONE : 0;
    G.kit.spawn('ambient.streets', type, [a[0], y, a[1]], { patrol: [[b[0], y, b[1]], [a[0], y, a[1]]], yawDeg: 0 });
  }
  G.ambient?.refresh?.();
  return ROUTES.length;
}
