// WARDEN PRIME: where it can stand. A small grid of the arena floor sampled from the collision world once per
// spawn (the machine is far too wide for the shared navigation grid), with shortest paths over it.
import * as THREE from 'three';

const CELL = 0.75, BODY = 1.05, NEAR = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.42], [1, -1, 1.42], [-1, 1, 1.42], [-1, -1, 1.42]];
const _c = new THREE.Vector3();

/**
 * @param {object} G game context
 * @param {THREE.Vector3} center middle of the arena, at floor level
 * @param {number} radius metres to the wall
 */
export function createGround(G, center, radius) {
  const phys = G.physics, reach = Math.max(3, radius - 1.6), half = Math.ceil(reach / CELL), n = half * 2 + 1;
  const free = new Uint8Array(n * n), dist = new Float32Array(n * n), queue = new Int32Array(n * n);
  let floor = center.y;
  { const g = phys?.groundAt?.(center.x, center.z, center.y + 0.8, 3); if (g && Math.abs(g.y - center.y) < 0.6) floor = g.y; }
  const wx = (i) => center.x + (i - half) * CELL, wz = (j) => center.z + (j - half) * CELL;
  const idx = (x, z) => { const i = Math.round((x - center.x) / CELL) + half, j = Math.round((z - center.z) / CELL) + half; return i < 0 || j < 0 || i >= n || j >= n ? -1 : j * n + i; };
  let count = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = wx(i), z = wz(j);
    if (Math.hypot(x - center.x, z - center.z) > reach) continue;
    if (phys?.ready) {
      const g = phys.groundAt(x, z, floor + 0.9, 2.5);
      if (!g || Math.abs(g.y - floor) > 0.22) continue;
      if (phys.overlapSphere(_c.set(x, floor + BODY + 0.3, z), BODY) || phys.overlapSphere(_c.set(x, floor + 3.2, z), 1.15)) continue;
    }
    free[j * n + i] = 1; count++;
  }
  /** Closest standable cell to a point, as an index (or -1 when the arena has none). */
  function nearestCell(x, z) {
    const k = idx(x, z); if (k >= 0 && free[k]) return k;
    let best = -1, bd = Infinity;
    for (let c = 0; c < n * n; c++) { if (!free[c]) continue; const d = (wx(c % n) - x) ** 2 + (wz((c / n) | 0) - z) ** 2; if (d < bd) { bd = d; best = c; } }
    return best;
  }
  /** Straight walk between two points without leaving standable ground. */
  function clear(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), m = Math.ceil(d / (CELL * 0.5));
    for (let s = 0; s <= m; s++) { const t = m ? s / m : 0, k = idx(ax + (bx - ax) * t, az + (bz - az) * t); if (k < 0 || !free[k]) return false; }
    return true;
  }
  const g = {
    floor, count, cell: CELL,
    /** True when the machine can stand at (x, z). */
    free: (x, z) => { const k = idx(x, z); return k >= 0 && !!free[k]; },
    clear,
    /** Closest standable point. Writes x and z (y = floor). */
    nearest(x, z, out) { const k = nearestCell(x, z); return k < 0 ? out.set(center.x, floor, center.z) : out.set(wx(k % n), floor, wz((k / n) | 0)); },
    /**
     * The next point to walk to on the way from one place to another (a corner of the path, or the goal itself).
     * @returns {boolean} false when there is no way
     */
    step(from, to, out) {
      if (clear(from.x, from.z, to.x, to.z)) { out.set(to.x, floor, to.z); return true; }
      const a = nearestCell(from.x, from.z), b = nearestCell(to.x, to.z);
      if (a < 0 || b < 0) return false;
      if (a === b) { out.set(wx(a % n), floor, wz((a / n) | 0)); return true; }
      dist.fill(Infinity); dist[b] = 0; queue[0] = b;                         // flood from the goal; label-correcting, the grid is tiny
      let open = [b], next = [];
      while (open.length) {
        for (const c of open) {
          const ci = c % n, cj = (c / n) | 0;
          for (const [di, dj, w] of NEAR) {
            const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= n || j >= n) continue;
            const k = j * n + i; if (!free[k]) continue;
            if (di && dj && (!free[cj * n + i] || !free[j * n + ci])) continue;
            const d = dist[c] + w; if (d < dist[k] - 1e-4) { dist[k] = d; next.push(k); }
          }
        }
        open = next; next = [];
      }
      if (!Number.isFinite(dist[a])) return false;
      let c = a, last = a;                                                       // follow it downhill while the walk stays straight
      for (let guard = 0; guard < n * n && c !== b; guard++) {
        const ci = c % n, cj = (c / n) | 0; let best = c, bd = dist[c];
        for (const [di, dj] of NEAR) { const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= n || j >= n) continue; const k = j * n + i; if (dist[k] < bd && !(di && dj && (!free[cj * n + i] || !free[j * n + ci]))) { bd = dist[k]; best = k; } }
        if (best === c) break;
        if (!clear(from.x, from.z, wx(best % n), wz((best / n) | 0)) && last !== a) break;
        last = c = best;
      }
      out.set(wx(last % n), floor, wz((last / n) | 0));
      return true;
    },
  };
  return g;
}
