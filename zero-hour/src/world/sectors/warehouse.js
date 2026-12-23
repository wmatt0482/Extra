// Pier 9 Warehouses (sector `warehouse`, Mission 3 "The Supply Run").
//
//   Harbor Street (north)                     gate (-60, 50), 8 m
//   +-------------------------------+   ||   +---------------------------------+
//   | WAREHOUSE B  (secured)        |  yard  | WAREHOUSE A  (open bays, racking) |  side office door
//   | cage + parts store, mezzanine |  lane  | docks on the yard side, office    |  (-10, 72) on Kessler,
//   | machine bay under the mezz.   |        | block and mezzanine at the east   |  keypad m3.side
//   +-------------------------------+        +---------------------------------+
//      container maze on the south apron        climb stack on the south wall -> roof -> open skylight
//   ------------------------------ open to the Breakwater Quay (south) ------------------------------
//
// Three ways in: the yard gate (sentry and custodians), the roof by the container stack and the open
// skylight over the mezzanine, and the side office door on Kessler. The quay side is open.
// Power zone `warehouse`: sodium yard lamps, high-bay lamps and office lights are dark until it returns;
// battery lanterns, the red emergency lamps and the moon through the skylights are always there.
import { buildYard } from './warehouse/yard.js';
import { buildA } from './warehouse/a.js';
import { buildB } from './warehouse/b.js';

export const RECT = [-112, 49, -9, 96];
export const A = [-46, 50, -10, 84];
export const B = [-111, 50, -78, 82];
export const GATEHOUSE = [-55.2, 51.4, -51.2, 55.4];

export default {
  id: 'warehouse',
  bounds: RECT,
  build(kit, G) {
    kit.ground({ rect: RECT, mat: 'concrete_dirty', holes: [A, B, GATEHOUSE] });
    kit.zone('warehouse', RECT, { label: 'Pier 9 Warehouses', ambience: 'industrial' });
    buildYard(kit, G, { A, B, GATEHOUSE });
    buildA(kit, G, A);
    buildB(kit, G, B);
    // The side office door opens once its keypad is solved, and stays open to people leaving from inside.
    kit.onUpdate((dt, g) => { if (g.flags.get('terminal.m3.side') && !g.flags.get('story.warehouse.side')) g.flags.set('story.warehouse.side', true); });
  },
};
