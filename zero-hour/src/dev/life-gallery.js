// LIFE dev gallery (?lifegallery=1): every vehicle kind and a row of residents on Marrow Street / the open
// lot south of it, lamps on, so screenshots can judge them next to the scanned street props.
// Loaded by src/life/life.js only when the URL asks for it. Never part of a normal session.
import * as THREE from 'three';

/** @param {object} G @param {object} L LIFE context ({ vehicles, people, root }) */
export default function gallery(G, L) {
  const out = { vehicles: [], people: [] }, kinds = ['sedan', 'hatchback', 'suv', 'pickup', 'van', 'truck', 'utility', 'shuttle', 'bus'];
  const y = (x, z) => G.physics?.groundAt?.(x, z, 6, 12)?.y ?? 0;
  let x = -100;
  kinds.forEach((kind, i) => {
    const v = L.vehicles.build(kind, { seed: i, livery: kind === 'van' ? 'HARBOR LINEN' : undefined });
    const len = v.dims.L, z = -22 - (i % 2) * 0.0;
    x += len / 2 + 1.2;
    v.place(x, y(x, z), z, -Math.PI / 2 + 0.0);       // nose to the east, side on to a camera south of the row
    v.steer = 0.3; v.lights.head = true; v.lights.tail = true; v.lights.beacon = kind === 'utility'; v.lights.left = kind === 'shuttle';
    L.root.add(v.group); out.vehicles.push(v);
    x += len / 2 + 1.2;
  });
  if (L.people?.build) {
    for (let i = 0; i < 14; i++) {
      const p = L.people.build({ seed: 100 + i * 7, role: i === 12 ? 'dock' : i === 13 ? 'dock' : undefined });
      const px = -72 + i * 1.5, pz = -14;
      p.place(px, y(px, pz), pz, Math.PI);             // facing south, towards the camera
      p.setAnim(['idle', 'talk', 'wave', 'walk', 'lean', 'sit', 'sweep', 'carry', 'hurry', 'idle', 'talk', 'walk', 'idle', 'wave'][i]);
      L.root.add(p.group); out.people.push(p);
    }
  }
  /** Per frame from life.update. */
  out.update = (dt, now) => {
    for (const v of out.vehicles) v.update(L.glow, now, true);
    for (const p of out.people) p.update(dt, now);
  };
  out.cams = { row: [-60, 4, -4, 0, -10] };
  return out;
}
