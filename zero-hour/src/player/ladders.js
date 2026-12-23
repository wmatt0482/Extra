// Ladder volumes. The kit registers climbable ladders in G.world.ladders; this turns whatever shape it uses
// into the motor's form: a vertical strip at (x, z) from y0 to y1 with an outward normal (the side you climb on).
const DIRS = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0], north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };
const num = (v) => typeof v === 'number' && isFinite(v);
const xyz = (p) => (!p ? null : Array.isArray(p) ? { x: +p[0], y: +p[1], z: +p[2] } : num(p.x) ? { x: p.x, y: p.y, z: p.z } : null);

/**
 * Normalise a ladder record.
 * Accepts { pos|base|bottom, height|top|y1, facing|yaw|normal|dir, width } where facing is a yaw in radians
 * (0 faces north, counter-clockwise; values above 2π are read as degrees), a compass letter, or a vector.
 * @returns {{ x:number, z:number, y0:number, y1:number, nx:number, nz:number, halfW:number } | null}
 */
export function normalizeLadder(raw) {
  if (!raw) return null;
  if (num(raw.nx) && num(raw.nz) && num(raw.y0) && num(raw.y1)) return { x: raw.x, z: raw.z, y0: raw.y0, y1: raw.y1, nx: raw.nx, nz: raw.nz, halfW: raw.halfW ?? 0.4 };
  const p = xyz(raw.pos) || xyz(raw.base) || xyz(raw.bottom) || xyz(raw.position);
  if (!p) return null;
  const y0 = num(raw.y0) ? raw.y0 : p.y;
  let y1 = num(raw.y1) ? raw.y1 : num(raw.top) ? raw.top : y0 + (num(raw.height) ? raw.height : 3);
  let nx = 0, nz = -1;
  const f = raw.normal ?? raw.facing ?? raw.dir ?? raw.yaw ?? raw.rotY ?? 0;
  if (num(f)) { const a = Math.abs(f) > Math.PI * 2 + 0.01 ? (f * Math.PI) / 180 : f; nx = -Math.sin(a); nz = -Math.cos(a); }
  else if (typeof f === 'string' && DIRS[f.toLowerCase()]) [nx, nz] = DIRS[f.toLowerCase()];
  else { const v = xyz(f); if (v) { const l = Math.hypot(v.x, v.z) || 1; nx = v.x / l; nz = v.z / l; } }
  return { x: p.x, z: p.z, y0, y1, nx, nz, halfW: (num(raw.width) ? raw.width : 0.6) / 2 + 0.1 };
}
