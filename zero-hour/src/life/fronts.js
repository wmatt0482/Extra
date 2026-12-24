// LIFE street fronts: remembers where the doors, shop windows and upstairs windows of every kit building are, so that
// residents can stand at real doors and look out of real windows. It listens in on kit.building while the world is
// built and repeats the layout arithmetic of kit/buildings.js (bays, margins, storeys); nothing is drawn here.
import { FACADES } from '../world/kit/buildings.js';

const STOREY = 3.2, DOOR_H = 2.3;
const styleOf = (f) => (typeof f === 'object' && f && f.wall ? { ...FACADES.facade_brick_apartments, ...f } : FACADES[f] || FACADES.facade_stucco);

/** @returns {{ doors: object[], shops: object[], windows: object[], count: number }} filled as buildings are built */
export function recordFronts(kit) {
  const out = { doors: [], shops: [], windows: [], count: 0 }, plain = kit.building, core = kit.core;
  kit.building = (o) => { try { note(o); } catch (e) { console.warn('[life] a building front could not be read', e?.message || e); } return plain(o); };
  function note(o) {
    const [x0, z0, x1, z1] = o.rect, y0 = o.y0 ?? kit.LOT, st = styleOf(o.facade), ground = o.ground || {}, g = ground.height ?? ((ground.storefronts || []).length ? 3.9 : STOREY), H = o.height ?? g + ((o.storeys ?? 3) - 1) * STOREY;
    const zone = o.zone === undefined ? core.zoneDefault() : o.zone, sides = o.sides || {}, id = out.count++;
    const S = { n: [[x0, z0], [x1, z0], (a) => a], e: [[x1, z0], [x1, z1], (a) => a], s: [[x1, z1], [x0, z1], (a) => x1 - x0 - a], w: [[x0, z1], [x0, z0], (a) => z1 - z0 - a] };
    for (const k of 'nesw') {
      if (sides[k] === false || sides[k] === 'blank') continue;
      const [a, b, conv] = S[k], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
      // along the wall by s, out of it by d (outside is on the left of the direction of travel)
      const P = (s, y, d) => core.P([a[0] + ux * s + uz * d, y, a[1] + uz * s - ux * d]), o0 = P(0, 0, 0), o1 = P(0, 0, 1), nx = o1[0] - o0[0], nz = o1[2] - o0[2], yaw = Math.atan2(-nx, -nz);
      const taken = [], common = { zone, yaw, nx, nz, building: id, side: k };
      for (const f of ground.storefronts || []) if ((f.side || 's') === k) {
        const w = f.width ?? Math.min(L - 1, 6), at = conv(f.at ?? L / 2), xa = Math.max(0.15, at - w / 2), xb = Math.min(L - 0.15, at + w / 2); taken.push([xa, xb]); out.shops.push({ ...common, pos: P((xa + xb) / 2, y0, 0), width: xb - xa, name: f.name || null });
        if (f.door !== false) out.doors.push({ ...common, kind: 'shop', pos: P(xa + (f.door?.at ?? (xb - xa) / 2), y0, 0), width: f.door?.width ?? 1, height: 2.2, step: 0, depth: 0.05 });
      }
      for (const f of ground.doors || []) if ((f.side || 's') === k) { const w = f.width ?? 1.1, at = conv(f.at ?? L / 2); taken.push([at - w / 2, at + w / 2]); out.doors.push({ ...common, kind: 'door', pos: P(at, y0, 0), width: w, height: DOOR_H, step: 0.15, depth: 0.22 }); }
      const m = Math.min(0.9, L * 0.12), n = Math.max(1, Math.floor((L - m * 2) / st.bay)), bw = (L - m * 2) / n, ww = Math.min(st.win[0], bw - 0.35), up = Math.max(0, Math.round((H - g) / STOREY)), sh = up ? (H - g) / up : 0, depth = st.depth ?? 0.13;
      if (st.row !== 0) continue;                              // people live behind flat windows, not office or factory ones
      for (let s = 0; s < Math.min(up, 3); s++) for (let i = 0; i < n; i++) { const y = y0 + g + s * sh + st.sill, h = Math.min(st.win[1], sh - st.sill - 0.35); out.windows.push({ ...common, pos: P(m + (i + 0.5) * bw, y, -depth + 0.012), w: ww, h, storey: s + 1 }); }
    }
  }
  return out;
}
