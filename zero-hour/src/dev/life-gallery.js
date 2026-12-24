// LIFE dev gallery (?lifegallery=1): every vehicle kind and a row of residents on Marrow Street / the open
// lot south of it, lamps on, so screenshots can judge them next to the scanned street props.
// Loaded by src/life/life.js only when the URL asks for it. Never part of a normal session.
import * as THREE from 'three';

/** @param {object} G @param {object} L LIFE context ({ vehicles, people, root }) */
export default function gallery(G, L) {
  const out = { vehicles: [], people: [] }, kinds = ['sedan', 'hatchback', 'suv', 'pickup', 'van', 'truck', 'utility', 'shuttle', 'bus'];
  const y = (x, z) => G.physics?.groundAt?.(x, z, 6, 12)?.y ?? 0;
  const mode = new URLSearchParams(location.search).get('lifegallery') || '1', only = mode === 'people', at = only ? [-9, 34] : [-72, -14];
  let x = -100;
  if (!only) kinds.forEach((kind, i) => {
    const v = L.vehicles.build(kind, { seed: i, livery: kind === 'van' ? 'HARBOR LINEN' : undefined });
    const len = v.dims.L, z = -22 - (i % 2) * 0.0;
    x += len / 2 + 1.2;
    v.place(x, y(x, z), z, -Math.PI / 2 + 0.0);       // nose to the east, side on to a camera south of the row
    v.steer = 0.3; v.lights.head = true; v.lights.tail = true; v.lights.beacon = kind === 'utility'; v.lights.left = kind === 'shuttle';
    L.root.add(v.group); out.vehicles.push(v);
    x += len / 2 + 1.2;
  });
  if (L.people?.build) {
    // [action, options, build options]: every action, and every special role
    const cast = [['idle'], ['talk', { speaking: true }], ['wave'], ['walk'], ['lean'], ['sit'], ['sweep', {}, { role: 'sweeper' }], ['carry', {}, { role: 'porter' }], ['hurry'], ['idle', { idle: 'crossed' }], ['idle', { idle: 'pockets' }], ['idle', { idle: 'phone' }, { prop: 'phone' }],
      ['idle', { idle: 'clipboard' }, { role: 'dock', prop: 'clipboard' }], ['idle', { idle: 'mug' }, { role: 'dock', prop: 'mug', vest: '#c9c21f', hat: null }], ['counter', {}, { role: 'tess' }], ['glass', {}, { role: 'venn' }], ['duck'], ['knock']];
    cast.forEach(([name, opt, who], i) => {
      const p = L.people.build({ seed: 100 + i * 7, ...who }), px = at[0] + i * 1.35, pz = at[1];
      p.place(px, y(px, pz), pz, Math.PI); p.setAnim(name, opt || {}); L.root.add(p.group); out.people.push(p);   // facing south, towards the camera
    });
  }
  /** Per frame from life.update. */
  out.update = (dt, now) => {
    for (const v of out.vehicles) v.update(L.glow, now, true);
    for (const p of out.people) p.update(dt, now);
  };
  out.cams = { row: [-60, 4, -4, 0, -10] };
  return out;
}
