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
import * as THREE from 'three';
import { buildYard } from './warehouse/yard.js';
import { buildA } from './warehouse/a.js';
import { buildB } from './warehouse/b.js';

export const RECT = [-112, 49, -9, 96];
export const A = [-46, 50, -10, 84];
export const B = [-111, 50, -78, 82];
export const GATEHOUSE = [-55.2, 51.4, -51.2, 55.4];

const OFFICE_X = -19.5;   // west face of the office block in Warehouse A

export default {
  id: 'warehouse',
  bounds: RECT,
  build(kit, G) {
    kit.ground({ rect: RECT, mat: 'concrete_dirty', holes: [A, B, GATEHOUSE] });
    kit.zone('warehouse', RECT, { label: 'Pier 9 Warehouses', ambience: 'industrial' });
    buildYard(kit, G, { A, B, GATEHOUSE });
    buildA(kit, G, A);
    buildB(kit, G, B);
    // The side office door opens once its keypad is solved. From inside it has a push bar: walking up to it is enough.
    // Doors are separate meshes (three materials, drawn again for the sun shadow). The ones inside the buildings are drawn
    // only when the player is where they can be seen from, and under a roof they need no sun shadow.
    const near = (r) => (p, d) => p.y < 7.5 && p.distanceToSquared(d.pos) < r * r;      // never from the roof
    const SEEN = {
      'warehouse.a.office': near(30), 'warehouse.a.break': near(30), 'warehouse.a.crew': near(24), 'warehouse.b.cage': near(34), 'warehouse.gatehouse': near(40),
      'warehouse.side': (p) => p.x > OFFICE_X, 'warehouse.a.quay': (p) => p.z > A[3] - 1 || (p.x > A[0] && p.x < A[2] && p.z > A[1]),
    };
    for (const n of [1, 2, 3]) SEEN['warehouse.a.bay' + n] = (p) => p.y < 7.5 || p.x < A[0];      // under the eaves: not from the roof
    let seenT = 0, inside = null;
    kit.onUpdate((dt, g) => {
      if (!g.player || (seenT -= dt) > 0) return; seenT = 0.2;
      if (!inside) {
        inside = Object.keys(SEEN).map((id) => g.world.door(id)).filter(Boolean);
        for (const d of g.world.doors.values()) {
          if (!d.id.startsWith('warehouse.')) continue;
          const parts = []; d.group.traverse((m) => { if (m.isMesh) parts.push(m); });
          const size = (m) => { m.geometry.computeBoundingBox(); const q = m.geometry.boundingBox; return (q.max.x - q.min.x) * (q.max.y - q.min.y); };
          const main = inside.includes(d) && !/side|quay|bay\d/.test(d.id) ? null : parts.sort((x, y) => size(y) - size(x))[0];       // outside doors: the panel alone casts
          for (const m of parts) m.castShadow = m === main;
        }
      }
      for (const d of inside) { const v = SEEN[d.id](g.player.pos, d) || (d.t > 0 && d.t < 1); if (d.group.visible !== v) d.group.visible = v; }
    });
    let navVersion = -1; const at = new THREE.Vector3();
    kit.onUpdate((dt, g) => {
      const p = g.player?.pos;
      if (!g.flags.get('story.warehouse.side') && (g.flags.get('terminal.m3.side')
        || (p && p.x > -12 && p.x < -10.2 && p.y < 2 && Math.abs(p.z - 72) < 1.2))) g.flags.set('story.warehouse.side', true);
      // The navigation grid learns about a door when it first moves. Tell it about ours as soon as it is built, or
      // machines plan their routes through shut doors.
      if (g.nav?.ready && g.nav.version !== navVersion) {
        navVersion = g.nav.version;
        for (const d of g.world.doors.values()) {
          if (!d.id.startsWith('warehouse.')) continue;
          if (!d.isOpen) g.nav.blockAt(d.pos);
          // the grid re-tests 3 m around a door's centre: the yard gate is wider than that, so its ends are listed too
          if (d.w > 5) for (const s of [-1, 1]) g.nav.blockAt(at.copy(d.pos).addScaledVector(d.axisX, s * (d.w / 2 - 1)));
        }
      }
    });
  },
};
