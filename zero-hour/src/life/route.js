// LIFE driving route: a closed loop on the right-hand side of the road, bent around whatever is parked, broken down
// or fenced off. The collision world is sampled once across the carriageway at every station; a shortest path over
// the free offsets, smoothed, becomes the line the wheels follow. Pure geometry: no scene, no game state.
import * as THREE from 'three';

const DS = 0.8, LAT = 6.6, STEP = 0.2, _c = new THREE.Vector3();

/**
 * Centre line of a loop of straight lanes joined by arcs. legs: [{ from:[x,z], to:[x,z], r }], r = radius of the turn
 * after the leg. @returns {{x:number,z:number,hx:number,hz:number,turn:number,leg:number}[]} stations every 0.8 m
 */
export function loopLine(legs) {
  const raw = [], n = legs.length, dir = (l) => { const dx = l.to[0] - l.from[0], dz = l.to[1] - l.from[1], d = Math.hypot(dx, dz); return [dx / d, dz / d, d]; };
  for (let i = 0; i < n; i++) {
    const l = legs[i], m = legs[(i + 1) % n], p = legs[(i + n - 1) % n], [hx, hz, d] = dir(l), [kx, kz] = dir(m), a = p.r, b = d - l.r;
    for (let s = a; s < b; s += 0.1) raw.push([l.from[0] + hx * s, l.from[1] + hz * s, 0, i]);
    // quarter arc from this heading to the next, tangent to both lanes
    const x0 = l.to[0] - hx * l.r, z0 = l.to[1] - hz * l.r, cx = x0 + kx * l.r, cz = z0 + kz * l.r, steps = Math.round((l.r * Math.PI) / 2 / 0.1);
    for (let k = 0; k < steps; k++) { const t = (k / steps) * Math.PI / 2; raw.push([cx - kx * Math.cos(t) * l.r + hx * Math.sin(t) * l.r, cz - kz * Math.cos(t) * l.r + hz * Math.sin(t) * l.r, 1, i]); }
  }
  const out = [], count = Math.round((raw.length * 0.1) / DS);
  for (let i = 0; i < count; i++) { const k = Math.floor((i / count) * raw.length), a = raw[k], b = raw[(k + 5) % raw.length], c = raw[(k - 5 + raw.length) % raw.length], dx = b[0] - c[0], dz = b[1] - c[1], d = Math.hypot(dx, dz) || 1; out.push({ x: a[0], z: a[1], hx: dx / d, hz: dz / d, turn: a[2], leg: a[3] }); }
  return out;
}

/** Which lateral samples are blocked at each station: Uint8Array per station, index 0 = LAT metres to the left. */
export function survey(phys, line, y = 0) {
  const m = Math.round((LAT * 2) / STEP) + 1, rows = [];
  for (const s of line) {
    const row = new Uint8Array(m), rx = -s.hz, rz = s.hx;          // right of the heading
    for (let j = 0; j < m; j++) { const o = -LAT + j * STEP; for (const h of [0.5, 1.5, 2.6]) { _c.set(s.x + rx * o, y + h, s.z + rz * o); if (phys.overlapSphere(_c, 0.34)) { row[j] = 1; break; } } }
    rows.push(row);
  }
  return rows;
}

/** Lateral offset at which the right-hand kerb starts, per station (LAT when there is none). */
export function kerbs(phys, line) {
  return Float32Array.from(line, (s) => { for (let o = 0; o < LAT; o += 0.25) { const g = phys.groundAt(s.x - s.hz * o, s.z + s.hx * o, 0.6, 1.5); if (g && g.y > 0.07) return o; } return LAT; });
}

/**
 * Offsets (metres to the right of the line, one per station) for a vehicle of half width `half`, or null when some
 * stretch cannot be passed. @returns {{ off: Float32Array, room: Float32Array, blockedAt?: number }}
 */
export function thread(line, rows, half, { max = 4.4, turnMax = 2.6, kerb = null } = {}) {
  const n = line.length, K = Math.round((max * 2) / STEP) + 1, mid = Math.round(LAT / STEP), pad = Math.round((half - 0.12) / STEP);
  const col = (k) => mid + Math.round(-max / STEP) + k, near = new Float32Array(n * K);
  for (let i = 0; i < n; i++) for (let k = 0; k < K; k++) { const c = col(k), row = rows[i]; let d = 0; while (d < 14 && !row[c - d] && !row[c + d]) d++; near[i * K + k] = d; }   // clear samples to each side
  const INF = 1e9, L2 = n * 2, cost = new Float32Array(L2 * K).fill(INF), from = new Int16Array(L2 * K);
  for (let i = 0; i < L2; i++) {
    const q = i % n, s = line[q]; let any = false;
    for (let k = 0; k < K; k++) {
      const o = -max + k * STEP, r = near[q * K + k]; if (r <= pad || (s.turn && Math.abs(o) > turnMax)) continue;
      const here = o * o * (s.turn ? 0.5 : 0.16) + (r - pad < 3 ? (3 - (r - pad)) * 0.6 : 0) + (o < -1.7 ? 0.7 : 0) + (kerb && o + half > kerb[q] ? 2.5 + 7 * (o + half - kerb[q]) : 0);
      if (!i) { cost[k] = here; any = true; continue; }
      let best = INF, bk = -1; for (let d = -1; d <= 1; d++) { const p = k + d; if (p < 0 || p >= K) continue; const c = cost[(i - 1) * K + p] + d * d * 0.9; if (c < best) { best = c; bk = p; } }
      if (best < INF) { cost[i * K + k] = best + here; from[i * K + k] = bk; any = true; }
    }
    if (!any) return { off: null, room: null, blockedAt: q };
  }
  let k = 0; for (let j = 1; j < K; j++) if (cost[(L2 - 1) * K + j] < cost[(L2 - 1) * K + k]) k = j;
  const path = new Float32Array(L2); for (let i = L2 - 1; i >= 0; i--) { path[i] = -max + k * STEP; k = from[i * K + k]; }
  let off = new Float32Array(n); const h = n >> 1; for (let i = 0; i < n; i++) off[(h + i) % n] = path[h + i];
  // smooth, keeping every station passable
  const ok = (i, o) => { const c = mid + Math.round(o / STEP), row = rows[i]; for (let d = -pad; d <= pad; d++) if (row[c + d]) return false; return true; };
  for (let pass = 0; pass < 26; pass++) { const nx = off.slice(); for (let i = 0; i < n; i++) { let v = 0, w = 0; for (let d = -3; d <= 3; d++) { const g = 4 - Math.abs(d); v += off[(i + d + n) % n] * g; w += g; } v /= w; if (ok(i, v)) nx[i] = v; } off = nx; }
  const room = new Float32Array(n); for (let i = 0; i < n; i++) { const c = mid + Math.round(off[i] / STEP), row = rows[i]; let d = pad; while (d < 14 + pad && !row[c - d] && !row[c + d]) d++; room[i] = d * STEP - half; }
  return { off, room };
}

/** A drivable loop: position, heading and speed limit by distance. */
export class Route {
  constructor(line, off, room, { cruise = 7.6, side = 1.7, brake = 1.7, kerb = null, half = 1.2 } = {}) {
    const n = (this.n = line.length); this.x = new Float32Array(n + 1); this.z = new Float32Array(n + 1); this.s = new Float32Array(n + 1); this.turn = new Uint8Array(n); this.v = new Float32Array(n);
    for (let i = 0; i < n; i++) { this.x[i] = line[i].x - line[i].hz * off[i]; this.z[i] = line[i].z + line[i].hx * off[i]; this.turn[i] = line[i].turn; }
    this.x[n] = this.x[0]; this.z[n] = this.z[0]; for (let i = 0; i < n; i++) this.s[i + 1] = this.s[i] + Math.hypot(this.x[i + 1] - this.x[i], this.z[i + 1] - this.z[i]);
    this.length = this.s[n];
    for (let i = 0; i < n; i++) {                              // speed: gentle in bends, slow where it is tight
      const a = (i - 4 + n) % n, b = (i + 4) % n, h0 = Math.atan2(this.x[i] - this.x[a], this.z[i] - this.z[a]), h1 = Math.atan2(this.x[b] - this.x[i], this.z[b] - this.z[i]); let d = Math.abs(h1 - h0); if (d > Math.PI) d = Math.PI * 2 - d;
      const R = d < 1e-3 ? 1e4 : (4 * DS) / d; this.v[i] = Math.min(cruise, Math.max(1.8, Math.sqrt(side * R)), room[i] < 0.45 ? 3 : room[i] < 0.9 ? 5 : cruise); if (kerb && off[i] + half > kerb[i] + 0.15) this.v[i] = Math.min(this.v[i], 2.2);
    }
    // ground under the left and right wheels (a kerb to creep over), eased over two metres
    this.yl = new Float32Array(n); this.yr = new Float32Array(n);
    for (let k = 0; k < 2; k++) for (let i = n - 1; i >= 0; i--) { const j = (i + 1) % n; this.v[i] = Math.min(this.v[i], Math.sqrt(this.v[j] * this.v[j] + 2 * brake * (this.s[i + 1] - this.s[i]))); }
  }
  wrap(s) { const L = this.length; return ((s % L) + L) % L; }
  _i(s) { let i = Math.min(this.n - 1, Math.floor((s / this.length) * this.n)); while (i > 0 && this.s[i] > s) i--; while (i < this.n - 1 && this.s[i + 1] < s) i++; return i; }
  /** Point at distance s (writes out.x, out.z). */
  at(s, out) { s = this.wrap(s); const i = this._i(s), t = (s - this.s[i]) / (this.s[i + 1] - this.s[i] || 1); out.x = this.x[i] + (this.x[i + 1] - this.x[i]) * t; out.z = this.z[i] + (this.z[i + 1] - this.z[i]) * t; return out; }
  /** Read the ground under both wheel tracks once, so that driving needs no ray casts. */
  ground(phys, track = 1.0) {
    const L = new Float32Array(this.n), R = new Float32Array(this.n); for (let i = 0; i < this.n; i++) { const j = (i + 1) % this.n, dx = this.x[j] - this.x[i], dz = this.z[j] - this.z[i], d = Math.hypot(dx, dz) || 1, rx = -dz / d * track, rz = dx / d * track, a = phys.groundAt(this.x[i] - rx, this.z[i] - rz, 0.6, 1.5), b = phys.groundAt(this.x[i] + rx, this.z[i] + rz, 0.6, 1.5); L[i] = a ? Math.max(0, Math.min(0.2, a.y)) : 0; R[i] = b ? Math.max(0, Math.min(0.2, b.y)) : 0; }
    for (let i = 0; i < this.n; i++) { let l = 0, r = 0; for (let d = -1; d <= 1; d++) { const k = (i + d + this.n) % this.n; l += L[k]; r += R[k]; } this.yl[i] = l / 3; this.yr[i] = r / 3; }
    return this;
  }
  /** Height of the left (writes out.l) and right (out.r) wheel track at distance s. */
  heights(s, out) { s = this.wrap(s); const i = this._i(s), j = (i + 1) % this.n, t = (s - this.s[i]) / (this.s[i + 1] - this.s[i] || 1); out.l = this.yl[i] + (this.yl[j] - this.yl[i]) * t; out.r = this.yr[i] + (this.yr[j] - this.yr[i]) * t; return out; }
  limit(s) { return this.v[this._i(this.wrap(s))]; }
  turning(s) { return this.turn[this._i(this.wrap(s))] === 1; }
  /** Distance along the loop nearest to a point. */
  nearest(x, z) { let b = 0, bd = 1e18; for (let i = 0; i < this.n; i++) { const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (d < bd) { bd = d; b = i; } } return this.s[b]; }
  /** How far ahead of s (up to `range`) something at (x, z) with radius r comes within `half` metres of the line, or Infinity. */
  ahead(s, range, x, z, half) { const h2 = half * half, k = Math.ceil(range / DS), i0 = this._i(this.wrap(s)); for (let j = 0; j <= k; j++) { const i = (i0 + j) % this.n; if ((this.x[i] - x) ** 2 + (this.z[i] - z) ** 2 < h2) return Math.max(0, j * DS); } return Infinity; }
}

/**
 * Where the body of a vehicle driven along the route touches the world: [{ s, x, z, side (+1 right, -1 left) }].
 * body: { L, W, front, rear } (axle distances from the middle).
 */
export function sweep(phys, route, body, y = 0) {
  const a = {}, b = {}, hits = [], k = body.rear / (body.front + body.rear);
  for (let s = 0; s < route.length; s += 0.5) {
    route.at(s + body.front, a); route.at(s - body.rear, b); const dx = a.x - b.x, dz = a.z - b.z, l = Math.hypot(dx, dz) || 1, S = -dx / l, C = -dz / l, x = b.x + dx * k, z = b.z + dz * k;
    for (const side of [-1, 1]) for (let lz = -body.L / 2 + 0.1; lz <= body.L / 2; lz += 0.75) {
      const px = x + (side * body.W / 2) * C + lz * S, pz = z - (side * body.W / 2) * S + lz * C; let hit = false;
      for (const h of [0.55, 1.5, 2.5]) { _c.set(px, y + h, pz); if (phys.overlapSphere(_c, 0.08)) { hit = true; break; } }
      if (hit) hits.push({ s: s - lz, x: px, z: pz, side });
    }
  }
  return hits;
}

/**
 * Plan a loop that every body can drive without touching anything: thread the line, sweep the bodies along it,
 * move away from whatever they clip and try again.
 * @returns {{ route: Route|null, half: number, hits: number, tries: number, blocked: object|null }}
 */
export function planLoop(phys, legs, bodies, opt = {}) {
  const line = loopLine(legs), rows = survey(phys, line), n = line.length; opt = { ...opt, kerb: kerbs(phys, line) }; let best = null, blocked = null;
  for (const half of [1.3, 1.2, 1.14]) {
    if (best && !best.hits) break;
    const work = rows.map((r) => r.slice());
    for (let tries = 1; tries <= 9; tries++) {
      const t = thread(line, work, half, opt); if (!t.off) { blocked = line[t.blockedAt]; break; }
      const route = new Route(line, t.off, t.room, { ...opt, half }), hits = bodies.flatMap((b) => sweep(phys, route, b)); if (!best || hits.length < best.hits) best = { route, half, hits: hits.length, tries, blocked: null }; if (!hits.length) break;
      for (const h of hits) {                                 // the thing that was clipped counts as 20 cm wider from here on
        const i0 = route._i(route.wrap(h.s)); for (let d = -3; d <= 3; d++) { const i = (i0 + d + n) % n, row = work[i], src = row.slice(), c = Math.round((LAT + t.off[i]) / STEP); if (h.side > 0) { for (let j = c + 1; j < row.length; j++) if (src[j]) { if (j - 1 > c) row[j - 1] = 1; break; } } else for (let j = c - 1; j >= 0; j--) if (src[j]) { if (j + 1 < c) row[j + 1] = 1; break; } }
      }
    }
  }
  best?.route.ground(phys); return best || { route: null, half: 0, hits: 0, tries: 0, blocked };
}
