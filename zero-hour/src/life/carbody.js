// LIFE vehicle body shell: one lofted skin from a side-view top line, a beltline, a plan-view outline and
// wheel-arch cut-outs. Cells of the skin are sorted into parts (paint, glass, dark, ...) by where they sit, so
// the windscreen, side glazing, pillars and an open load bed all come out of the same surface.
// Frame: front faces -Z, +X is the vehicle's right, Y up, origin on the ground under the middle.
import { shell, evalLine } from './geo.js';

/**
 * @param {object} d
 * @param {number} d.z0 front end, d.z1 rear end (z0 < z1)
 * @param {number} d.W overall width
 * @param {number[][]} d.top side-view top line [[z, y], ...] front to rear
 * @param {number[][]|number} d.belt beltline height (constant or [[z, y], ...])
 * @param {number} d.clear sill height above the ground
 * @param {{z:number, r:number, y:number}[]} [d.arches] wheel-arch cut-outs (centre z, radius, axle height)
 * @param {number} [d.tumble] inward lean of the cabin sides (metres per metre of height)
 * @param {number} [d.crown] rise of the roof and bonnet towards the centre line
 * @param {number} [d.bulge] outward swell of the doors
 * @param {number} [d.bandLo] [d.bandHi] bottom and top of the glazing band as a share of the cabin height
 * @param {number[]} [d.nose] [corner radius, taper share, taper length] in plan at the front; d.tail the same at the rear
 * @param {number[]} [d.lift] [front, rear] rise of the underside towards the ends
 * @param {Array} [d.band] zones of the glazing band: [zA, zB, key, side?] (side +1 right only, -1 left only)
 * @param {Array} [d.topz] zones of the top surface: [zA, zB, key] (key 'open' leaves a hole)
 * @param {Array} [d.low] zones of the lower body sides: [zA, zB, key]
 * @param {string} [d.capA] [d.capB] part keys of the flat front and rear faces
 * @param {number} [d.step] spacing of filler stations
 * @returns {{ parts: Map<string, THREE.BufferGeometry>, halfW:(z:number)=>number, topAt:(z:number)=>number, beltAt:(z:number)=>number, botAt:(z:number)=>number, roofX:(z:number)=>number }}
 */
export function bodyShell(d) {
  const { z0, z1, W } = d, clear = d.clear ?? 0.2, tumble = d.tumble ?? 0.25, crown = d.crown ?? 0.03, bulge = d.bulge ?? 0.012;
  const bandLo = d.bandLo ?? 0.07, bandHi = d.bandHi ?? 0.86, nose = d.nose || [0.22, 0.08, 0.9], tail = d.tail || [0.16, 0.05, 0.6], lift = d.lift || [0.1, 0.1];
  const arches = d.arches || [], belt = typeof d.belt === 'number' ? [[z0, d.belt], [z1, d.belt]] : d.belt;
  const topAt = (z) => evalLine(d.top, z), beltAt = (z) => Math.min(evalLine(belt, z), topAt(z) - 0.03);
  const corner = (r, dd) => (dd >= r ? 0 : r - Math.sqrt(Math.max(0, r * r - (r - dd) * (r - dd))));
  const halfW = (z) => {
    const uf = Math.min(1, Math.max(0, (z0 + nose[2] - z) / nose[2])), ur = Math.min(1, Math.max(0, (z - (z1 - tail[2])) / tail[2]));
    return (W / 2) * (1 - nose[1] * uf ** 2.4 - tail[1] * ur ** 2.4) - corner(nose[0], z - z0) - corner(tail[0], z1 - z);
  };
  const botAt = (z) => {
    const uf = Math.min(1, Math.max(0, 1 - (z - z0) / 0.5)), ur = Math.min(1, Math.max(0, 1 - (z1 - z) / 0.5));
    let y = clear + lift[0] * uf * uf + lift[1] * ur * ur;
    for (const a of arches) { const dz = z - a.z; if (Math.abs(dz) < a.r) y = Math.max(y, a.y + Math.sqrt(a.r * a.r - dz * dz)); }
    return Math.min(y, beltAt(z) - 0.07);
  };
  const xu = (hw, hu, t) => hw - 0.035 - tumble * t * hu;
  const roofX = (z) => { const b = beltAt(z), hu = topAt(z) - b; return xu(halfW(z), hu, 0.97) - 0.025 * Math.min(1, hu / 0.3); };

  // stations: hard ones first (ends, corners, zone edges, arches), then the profile points and fillers where there is room
  const zs = [];
  const hard = (z) => { if (z < z0 - 1e-6 || z > z1 + 1e-6) return; for (const q of zs) if (Math.abs(q - z) < 0.012) return; zs.push(z); };
  const soft = (z, gap = 0.05) => { if (z <= z0 || z >= z1) return; for (const q of zs) if (Math.abs(q - z) < gap) return; zs.push(z); };
  hard(z0); hard(z1);
  for (const [r, s, e] of [[nose[0], 1, z0], [tail[0], -1, z1]]) for (const k of [0.14, 0.42, 1]) hard(e + s * r * k);
  for (const zone of [...(d.band || []), ...(d.topz || []), ...(d.low || [])]) { hard(zone[0]); hard(zone[1]); }
  for (const a of arches) {
    const lim = Math.asin(Math.max(-1, Math.min(1, (clear - a.y) / a.r))), n = d.archSeg ?? 8;
    for (let k = 0; k <= n; k++) { const th = Math.PI - lim + ((2 * lim - Math.PI) * k) / n; hard(a.z + a.r * Math.cos(th)); }
  }
  for (const p of d.top) soft(p[0], 0.03);
  for (const p of belt) soft(p[0]);
  const step = d.step ?? 0.4; for (let z = z0 + step; z < z1; z += step) soft(z, step * 0.45);
  zs.sort((a, b) => a - b);

  const rows = zs.map((z) => {
    const T = topAt(z), B = beltAt(z), hu = T - B, hw = halfW(z), y0 = botAt(z), s = Math.max(0.015, B - 0.045 - y0), xr = xu(hw, hu, 0.97) - 0.025 * Math.min(1, hu / 0.3);
    const R = [
      [hw - 0.035, y0], [hw, y0 + Math.min(0.07, s * 0.3)], [hw + bulge * Math.min(1, s / 0.3), y0 + s * 0.6], [hw - 0.004, y0 + s], [hw - 0.03, B],
      [xu(hw, hu, bandLo), B + bandLo * hu], [xu(hw, hu, bandHi), B + bandHi * hu], [xr, B + 0.97 * hu], [xr * 0.6, T + crown * 0.7], [0, T + crown],
    ];
    const row = R.map((p) => [p[0], p[1], z]);
    for (let k = 8; k >= 0; k--) row.push([-R[k][0], R[k][1], z]);
    return row;
  });
  const zoneKey = (zones, z, side) => { if (zones) for (const q of zones) if (z > q[0] && z < q[1] && (!q[3] || q[3] === side)) return q[2]; return 'paint'; };
  const parts = shell(rows, (i, j) => {
    const z = (zs[i] + zs[i + 1]) / 2, c = j < 9 ? j : 17 - j, side = j < 9 ? 1 : -1;
    if (c <= 3) return zoneKey(d.low, z, side);
    if (c === 5) return zoneKey(d.band, z, side);
    if (c >= 7) { const k = zoneKey(d.topz, z, side); return k === 'open' ? null : k; }
    return 'paint';
  }, { capA: d.capA || 'paint', capB: d.capB || 'paint' });
  return { parts, halfW, topAt, beltAt, botAt, roofX, zs };
}
