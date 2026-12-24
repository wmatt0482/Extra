// Layered navigation grid, sampled from the collision BVH. Pure data + search: no game state in here.
//
// The world is cut into 0.5 m columns. Each column is sampled with one vertical ray that returns every
// surface it crosses; every upward-facing surface with head room becomes a node ("layer"), so a column can
// hold the street, a floor above it and a tunnel below it. Nodes link to the nearest layer of the four
// axis neighbours when the height change is a step or a walkable slope; diagonal moves are derived from
// the axis links, so nothing ever cuts a corner. Columns live in 8 m chunks that are built on demand, which
// keeps the cost of a 260 m district off the loading screen.
import * as THREE from 'three';

export const CELL = 0.5;
export const CH = 16;                               // cells per chunk side
export const F_LOW = 1, F_WIDE = 2, F_OPEN = 4;     // node flags: crouch height only / room for a big unit / all 8 neighbours walkable
/** Axis directions: 0 east (+x), 1 south (+z), 2 west, 3 north. */
export const DIRX = [1, 0, -1, 0], DIRZ = [0, 1, 0, -1];

const OFFX = 0.013, OFFZ = 0.017;                   // columns never run exactly along grid-aligned faces
const HALF = CELL / 2 - 0.004;
const MIN_NY = 0.72;                                // walkable face normal (about 44 degrees)
const CLEAR = 1.75, CLEAR_LOW = 1.05;               // head room: standing units / low units (hounds)
const R_BODY = 0.3, R_WIDE = 0.8, PROBE = 0.45;     // body clearance radius, big-unit radius, height the body test starts at
const MAX_DY = 0.56, MAX_HALF = 0.33, FLAT_DY = 0.21;
const KEY = (cx, cz) => (cx + 4096) * 8192 + (cz + 4096);
const SQRT1_2 = Math.SQRT1_2;

/**
 * Create an empty grid over a BVH.
 * @param {import('three-mesh-bvh').MeshBVH} bvh world-space collision BVH
 * @param {{ top:number, bottom:number, bounds:{x0:number,z0:number,x1:number,z1:number}, surfAt?:(vertex:number)=>number, skipSurf?:number }} cfg
 */
export function createNavGrid(bvh, cfg) {
  const { top, bottom } = cfg;
  const surfAt = cfg.surfAt || null, skipSurf = cfg.skipSurf ?? -1;
  const ccx0 = Math.floor(Math.round((cfg.bounds.x0 - OFFX) / CELL) / CH), ccx1 = Math.floor(Math.round((cfg.bounds.x1 - OFFX) / CELL) / CH);
  const ccz0 = Math.floor(Math.round((cfg.bounds.z0 - OFFZ) / CELL) / CH), ccz1 = Math.floor(Math.round((cfg.bounds.z1 - OFFZ) / CELL) / CH);

  // ---- node storage (grows by doubling) -------------------------------------
  let cap = 8192, count = 0;
  let NX = new Float32Array(cap), NY = new Float32Array(cap), NZ = new Float32Array(cap);
  let LINK = new Int32Array(cap * 4).fill(-1), FLAG = new Uint8Array(cap), BLOCK = new Uint8Array(cap);
  let CHUNK = new Int32Array(cap), UF = new Int32Array(cap);
  let GCOST = new Float32Array(cap), PARENT = new Int32Array(cap), GSTAMP = new Uint32Array(cap), CSTAMP = new Uint32Array(cap);
  let stamp = 1;
  function grow() {
    const n = cap * 2;
    const f32 = (a) => { const b = new Float32Array(n); b.set(a); return b; };
    const i32 = (a, k = 1, fill = 0) => { const b = new Int32Array(n * k); if (fill) b.fill(fill); b.set(a); return b; };
    const u8 = (a) => { const b = new Uint8Array(n); b.set(a); return b; };
    const u32 = (a) => { const b = new Uint32Array(n); b.set(a); return b; };
    NX = f32(NX); NY = f32(NY); NZ = f32(NZ); LINK = i32(LINK, 4, -1); FLAG = u8(FLAG); BLOCK = u8(BLOCK);
    CHUNK = i32(CHUNK); UF = i32(UF); GCOST = f32(GCOST); PARENT = i32(PARENT); GSTAMP = u32(GSTAMP); CSTAMP = u32(CSTAMP);
    cap = n;
  }
  const find = (a) => { while (UF[a] !== a) { UF[a] = UF[UF[a]]; a = UF[a]; } return a; };
  const union = (a, b) => { a = find(a); b = find(b); if (a !== b) UF[b] = a; };

  // ---- chunks ---------------------------------------------------------------
  const chunks = [], chunkMap = new Map();
  let SEALED = new Uint8Array(256);
  let builtChunks = 0, buildMs = 0, blockedLinks = 0;
  const now = () => (typeof performance !== 'undefined' ? performance.now() : 0);     // build-time bookkeeping only, never gameplay
  const inBounds = (cx, cz) => cx >= ccx0 && cx <= ccx1 && cz >= ccz0 && cz <= ccz1;
  function chunkAt(cx, cz) {
    if (!inBounds(cx, cz)) return null;
    const key = KEY(cx, cz);
    let c = chunkMap.get(key);
    if (!c) {
      c = { index: chunks.length, cx, cz, built: false, first: new Int32Array(CH * CH).fill(-1), cnt: new Uint8Array(CH * CH), start: 0, end: 0 };
      chunks.push(c); chunkMap.set(key, c);
      if (chunks.length > SEALED.length) { const s = new Uint8Array(SEALED.length * 2); s.set(SEALED); SEALED = s; }
    }
    return c;
  }
  const cellX = (x) => Math.round((x - OFFX) / CELL), cellZ = (z) => Math.round((z - OFFZ) / CELL);

  // ---- sampling -------------------------------------------------------------
  const _ray = new THREE.Ray(), _seg = new THREE.Line3(), _box = new THREE.Box3(), _p1 = new THREE.Vector3(), _p2 = new THREE.Vector3();
  let _r = 0;
  const capsuleShape = { intersectsBounds: (b) => b.intersectsBox(_box), intersectsTriangle: (tri) => tri.closestPointToSegment(_seg, _p1, _p2) < _r };
  /** True when a vertical capsule (axis y0..y1, radius r) touches the collision mesh. */
  function capsuleHit(x, y0, y1, z, r) {
    _seg.start.set(x, y0, z); _seg.end.set(x, Math.max(y0, y1), z); _r = r;
    _box.min.set(x - r, y0 - r, z - r); _box.max.set(x + r, Math.max(y0, y1) + r, z + r);
    return bvh.shapecast(capsuleShape);
  }
  const MAXHIT = 96;
  const colY = new Float32Array(MAXHIT), colNy = new Float32Array(MAXHIT), colSkip = new Uint8Array(MAXHIT);
  /** Every surface a vertical line crosses, sorted top to bottom, into colY / colNy. Returns the count. */
  function sampleColumn(x, z) {
    _ray.origin.set(x, top, z); _ray.direction.set(0, -1, 0);
    const hits = bvh.raycast(_ray, THREE.DoubleSide, 0, top - bottom);
    let n = 0;
    for (let k = 0; k < hits.length && n < MAXHIT; k++) {
      const h = hits[k], y = h.point.y;
      let i = n++;
      while (i > 0 && colY[i - 1] < y) { colY[i] = colY[i - 1]; colNy[i] = colNy[i - 1]; colSkip[i] = colSkip[i - 1]; i--; }
      colY[i] = y; colNy[i] = h.face.normal.y; colSkip[i] = surfAt && surfAt(h.face.a) === skipSurf ? 1 : 0;
    }
    return n;
  }
  const HDIR = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1)];
  /** Vote with four horizontal rays: inside a closed solid, every way out shows a back face. */
  function insideSolid(x, y, z) {
    let back = 0, open = 0;
    for (let d = 0; d < 4; d++) {
      _ray.origin.set(x, y, z); _ray.direction.copy(HDIR[d]);
      const h = bvh.raycastFirst(_ray, THREE.DoubleSide, 0, 60);
      if (h && h.face.normal.dot(HDIR[d]) > 0) back++; else if (++open >= 2) return false;
    }
    return back >= 3;
  }
  const layY = new Float32Array(16), layFlag = new Uint8Array(16);
  /** Walkable layers of the column at (x, z), top to bottom, into layY / layFlag. Returns the count. */
  function columnLayers(x, z) {
    const n = sampleColumn(x, z);
    let m = 0;
    for (let i = 0; i < n && m < 16; i++) {
      if (colNy[i] < MIN_NY || colSkip[i]) continue;
      const y = colY[i];
      if (m && layY[m - 1] - y < 0.05) continue;                    // coincident duplicate of the layer above
      let j = i - 1, onTop = false;
      for (; j >= 0; j--) {
        if (colY[j] - y >= 0.03) break;
        if (colNy[j] < -0.3) { onTop = true; break; }               // underside of something resting right here
      }
      if (onTop) continue;
      const gap = j >= 0 ? colY[j] - y : Infinity;
      if (gap < CLEAR_LOW) continue;
      let k = j; while (k >= 0 && Math.abs(colNy[k]) < 0.3) k--;
      if (k >= 0 && colNy[k] > 0 && insideSolid(x, y + 1, z)) continue;   // under a top face with no underside between: probably inside a solid
      let flag = gap < CLEAR ? F_LOW : 0;
      if (!flag && capsuleHit(x, y + PROBE + R_BODY, y + CLEAR - R_BODY, z, R_BODY)) flag = F_LOW;
      if (flag && capsuleHit(x, y + PROBE + R_BODY, y + CLEAR_LOW - R_BODY, z, R_BODY)) continue;
      if (!flag && gap >= 2.4 && !capsuleHit(x, y + PROBE + R_WIDE, y + 2.4 - R_WIDE, z, R_WIDE)) flag = F_WIDE;
      layY[m] = y; layFlag[m] = flag; m++;
    }
    return m;
  }
  /** A link that changes height must have a surface halfway that splits the rise into two steps. */
  function midOk(a, b) {
    const ya = NY[a], yb = NY[b], lo = Math.min(ya, yb) - 0.08, hi = Math.max(ya, yb) + 0.08;
    const n = sampleColumn((NX[a] + NX[b]) / 2, (NZ[a] + NZ[b]) / 2);
    for (let i = 0; i < n; i++) {
      const y = colY[i];
      if (colNy[i] < 0.45 || y < lo || y > hi) continue;
      if (Math.abs(y - ya) <= MAX_HALF && Math.abs(y - yb) <= MAX_HALF) return true;
    }
    return false;
  }

  // ---- building -------------------------------------------------------------
  let _cc = 0;
  /** First node of the column (ix, iz), or -1; the layer count goes to _cc. -2 when that chunk is not built. */
  function column(ix, iz) {
    const cx = Math.floor(ix / CH), cz = Math.floor(iz / CH);
    const c = chunkMap.get(KEY(cx, cz));
    if (!c || !c.built) { _cc = 0; return inBounds(cx, cz) ? -2 : -1; }
    const i = (iz - cz * CH) * CH + (ix - cx * CH);
    _cc = c.cnt[i];
    return c.first[i];
  }
  function tryLink(a, dir) {
    if (LINK[a * 4 + dir] >= 0) return;
    const first = column(cellX(NX[a]) + DIRX[dir], cellZ(NZ[a]) + DIRZ[dir]);
    if (first < 0) return;
    let b = -1, best = MAX_DY;
    for (let k = 0, n = _cc; k < n; k++) { const d = Math.abs(NY[first + k] - NY[a]); if (d <= best) { best = d; b = first + k; } }
    if (b < 0) return;
    if (best > FLAT_DY && !midOk(a, b)) return;
    LINK[a * 4 + dir] = b; LINK[b * 4 + ((dir + 2) & 3)] = a;
    union(a, b);
  }
  /**
   * Sample a chunk's columns (nearly all of its cost) into a side buffer, stopping at `deadline`. Returns true when every
   * column is in; the next call goes on where this one stopped. Nodes appear only when buildChunk() commits the buffer.
   */
  function sampleChunk(c, deadline) {
    const p = (c.pend ||= { at: 0, n: new Uint8Array(CH * CH), y: [], flag: [] });
    while (p.at < CH * CH) {
      const i = p.at++, n = columnLayers((c.cx * CH + (i % CH)) * CELL + OFFX, (c.cz * CH + Math.floor(i / CH)) * CELL + OFFZ);
      p.n[i] = n; for (let k = 0; k < n; k++) { p.y.push(layY[k]); p.flag.push(layFlag[k]); }
      if ((i & 3) === 3 && now() > deadline) return p.at >= CH * CH;
    }
    return true;
  }
  function buildChunk(c) {
    if (c.built) return;
    const t0 = now();
    sampleChunk(c, Infinity);
    const p = c.pend; c.pend = null; c.start = count;
    for (let i = 0, s = 0; i < CH * CH; i++) {
      const x = (c.cx * CH + (i % CH)) * CELL + OFFX, z = (c.cz * CH + Math.floor(i / CH)) * CELL + OFFZ, n = p.n[i];
      c.first[i] = n ? count : -1; c.cnt[i] = n;
      for (let k = 0; k < n; k++, s++) {
        if (count === cap) grow();
        NX[count] = x; NY[count] = p.y[s]; NZ[count] = z; FLAG[count] = p.flag[s]; BLOCK[count] = 0; CHUNK[count] = c.index; UF[count] = count;
        count++;
      }
    }
    c.end = count; c.built = true;
    for (let a = c.start; a < c.end; a++) for (let d = 0; d < 4; d++) tryLink(a, d);
    builtChunks++; buildMs += now() - t0;
  }
  const stepTo = (n, d) => ((BLOCK[n] >> d) & 1 ? -1 : LINK[n * 4 + d]);
  /** Diagonal neighbour through directions d1 then d2; both corner cells must agree, so corners are never cut. */
  function diag(n, d1, d2) {
    const b = stepTo(n, d1); if (b < 0) return -1;
    const c = stepTo(n, d2); if (c < 0) return -1;
    const d = stepTo(b, d2);
    return d >= 0 && d === stepTo(c, d1) ? d : -1;
  }
  function computeOpen(n) {
    let open = stepTo(n, 0) >= 0 && stepTo(n, 1) >= 0 && stepTo(n, 2) >= 0 && stepTo(n, 3) >= 0
      && diag(n, 0, 1) >= 0 && diag(n, 1, 2) >= 0 && diag(n, 2, 3) >= 0 && diag(n, 3, 0) >= 0;
    if (open && !(FLAG[n] & F_LOW)) for (let d = 0; d < 4; d++) if (FLAG[LINK[n * 4 + d]] & F_LOW) { open = false; break; }
    if (open) FLAG[n] |= F_OPEN; else FLAG[n] &= ~F_OPEN;
  }
  /** Build a chunk and its eight neighbours, then mark which of its nodes are "open" (clear of every edge). */
  function seal(c) {
    if (SEALED[c.index]) return;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const n = chunkAt(c.cx + dx, c.cz + dz); if (n) buildChunk(n); }
    for (let a = c.start; a < c.end; a++) computeOpen(a);
    SEALED[c.index] = 1;
  }
  const sealNode = (n) => { if (!SEALED[CHUNK[n]]) seal(chunks[CHUNK[n]]); };
  function ensureCell(ix, iz) {
    const c = chunkAt(Math.floor(ix / CH), Math.floor(iz / CH));
    if (c && !c.built) buildChunk(c);
  }

  // ---- queries --------------------------------------------------------------
  const passable = (n, size) => size === 0 || (!(FLAG[n] & F_LOW) && (size < 2 || (FLAG[n] & F_WIDE) !== 0));
  /**
   * Nearest node to a point, or -1. Height counts double, and floors above the point are penalised.
   * @param {number} maxR search radius in metres  @param {number} size 0 small, 1 standard, 2 large
   */
  function nearest(x, y, z, maxR = 3, size = 1) {
    const ix = cellX(x), iz = cellZ(z), rings = Math.ceil(maxR / CELL);
    let best = -1, bestD = Infinity;
    for (let r = 0; r <= rings; r++) {
      if (best >= 0 && bestD < ((r - 1) * CELL) ** 2) break;
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        ensureCell(ix + dx, iz + dz);
        const first = column(ix + dx, iz + dz);
        if (first < 0) continue;
        for (let k = 0, n = _cc; k < n; k++) {
          const m = first + k;
          if (!passable(m, size)) continue;
          let dy = NY[m] - y; dy = dy > 0.6 ? dy * 3 : dy * 1.5;
          const d = (NX[m] - x) ** 2 + (NZ[m] - z) ** 2 + dy * dy;
          if (d < bestD) { bestD = d; best = m; }
        }
      }
    }
    return best >= 0 && bestD <= (maxR * 1.6) ** 2 ? best : -1;
  }

  // binary heap of (f, node) pairs; stale entries are skipped when popped
  let HF = new Float32Array(4096), HN = new Int32Array(4096), hn = 0;
  function push(f, n) {
    if (hn === HF.length) { const a = new Float32Array(hn * 2); a.set(HF); HF = a; const b = new Int32Array(hn * 2); b.set(HN); HN = b; }
    let i = hn++;
    while (i > 0) { const p = (i - 1) >> 1; if (HF[p] <= f) break; HF[i] = HF[p]; HN[i] = HN[p]; i = p; }
    HF[i] = f; HN[i] = n;
  }
  function pop() {
    const top = HN[0], f = HF[--hn], n = HN[hn];
    let i = 0;
    for (;;) {
      let c = i * 2 + 1; if (c >= hn) break;
      if (c + 1 < hn && HF[c + 1] < HF[c]) c++;
      if (HF[c] >= f) break;
      HF[i] = HF[c]; HN[i] = HN[c]; i = c;
    }
    HF[i] = f; HN[i] = n;
    return top;
  }
  let pathBuf = new Int32Array(1024), pathLen = 0, lastExpanded = 0;
  let W = 1.12;                                     // heuristic weight: a little greedy, a lot fewer expansions
  function heur(n, gx, gy, gz) {
    const dx = Math.abs(NX[n] - gx), dz = Math.abs(NZ[n] - gz);
    return (Math.max(dx, dz) + 0.4142 * Math.min(dx, dz) + Math.abs(NY[n] - gy) * 0.3) * W;
  }
  function relax(n, m, cost, gx, gy, gz) {
    if (CSTAMP[m] === stamp) return;
    sealNode(m);
    const g = GCOST[n] + cost * (FLAG[m] & F_OPEN ? 1 : 1.45);
    if (GSTAMP[m] === stamp && GCOST[m] <= g) return;
    GSTAMP[m] = stamp; GCOST[m] = g; PARENT[m] = n;
    push(g + heur(m, gx, gy, gz), m);
  }
  /**
   * A* between two nodes. The node chain lands in pathBuf (start first); returns its length, 0 when there is no route.
   * With `partial`, running out of budget returns the chain to the node that got closest instead.
   * `weight` scales the heuristic: 1 is optimal, larger is greedier and cheaper.
   */
  function search(start, goal, size = 1, maxExp = 60000, partial = false, weight = 1.12) {
    stamp++; hn = 0; pathLen = 0; W = weight;
    const gx = NX[goal], gy = NY[goal], gz = NZ[goal];
    sealNode(start);
    GSTAMP[start] = stamp; GCOST[start] = 0; PARENT[start] = -1;
    push(heur(start, gx, gy, gz), start);
    let exp = 0, bestN = start, bestH = Infinity, found = -1;
    while (hn > 0) {
      const n = pop();
      if (CSTAMP[n] === stamp) continue;
      CSTAMP[n] = stamp;
      if (n === goal) { found = n; break; }
      if (++exp > maxExp) break;
      const h = heur(n, gx, gy, gz); if (h < bestH) { bestH = h; bestN = n; }
      for (let d = 0; d < 4; d++) {
        const m = stepTo(n, d);
        if (m >= 0 && passable(m, size)) relax(n, m, CELL + Math.abs(NY[m] - NY[n]) * 0.5, gx, gy, gz);
        const d2 = (d + 1) & 3, q = diag(n, d, d2);
        if (q >= 0 && passable(q, size) && passable(LINK[n * 4 + d], size) && passable(LINK[n * 4 + d2], size)) relax(n, q, CELL * 1.4142 + Math.abs(NY[q] - NY[n]) * 0.5, gx, gy, gz);
      }
    }
    lastExpanded = exp;
    if (found < 0) { if (!partial || bestN === start) return 0; found = bestN; }
    let len = 0;
    for (let n = found; n >= 0; n = PARENT[n]) len++;
    if (len > pathBuf.length) pathBuf = new Int32Array(len * 2);
    let i = len;
    for (let n = found; n >= 0; n = PARENT[n]) pathBuf[--i] = n;
    pathLen = len;
    return len;
  }
  /**
   * Straight walk between two nodes across the grid. True when every cell the segment crosses is linked;
   * with `openOnly` the cells in between must also be clear of edges (used to shorten paths safely).
   */
  function line(a, b, size = 1, openOnly = true) {
    if (a === b) return true;
    const ax = Math.abs(cellX(NX[b]) - cellX(NX[a])), az = Math.abs(cellZ(NZ[b]) - cellZ(NZ[a]));
    const dx = NX[b] > NX[a] ? 0 : 2, dz = NZ[b] > NZ[a] ? 1 : 3;
    let n = a, x = 0, z = 0;
    while (x < ax || z < az) {
      const ex = (2 * x + 1) * az, ez = (2 * z + 1) * ax;
      let m;
      if (ex === ez) { m = diag(n, dx, dz); x++; z++; }
      else if (ex < ez) { m = stepTo(n, dx); x++; }
      else { m = stepTo(n, dz); z++; }
      if (m < 0 || !passable(m, size)) return false;
      n = m;
      if (n !== b && openOnly) { sealNode(n); if (!(FLAG[n] & F_OPEN)) return false; }
    }
    return n === b;
  }
  const walk = { node: -1, x: 0, z: 0 };
  /** One axis of a move: follow links toward the cell that holds `v`, stop at the last cell that can be entered. */
  function slide(n, v, axisX, size) {
    const c0 = axisX ? NX[n] : NZ[n];
    if (v - c0 <= HALF && v - c0 >= -HALF) return n;
    // past the inner band of this cell: cross into the neighbour (never back), as far as v reaches
    const fwd = v > c0, dir = fwd ? (axisX ? 0 : 1) : (axisX ? 2 : 3);
    for (let guard = 0; guard < 64; guard++) {
      const m = stepTo(n, dir);
      if (m < 0 || !passable(m, size)) return n;
      n = m;
      const d = v - (axisX ? NX[n] : NZ[n]);
      if (fwd ? d <= CELL / 2 : d >= -CELL / 2) return n;
    }
    return n;
  }
  /**
   * Move a unit that stands on node `n` toward (x, z), sliding along edges. The result is in `walk`
   * ({ node, x, z }): the unit never leaves the cells it can reach through links.
   */
  function move(n, x, z, size = 1) {
    n = slide(n, x, true, size);
    const cx = NX[n]; walk.x = x < cx - HALF ? cx - HALF : x > cx + HALF ? cx + HALF : x;
    n = slide(n, z, false, size);
    const cz = NZ[n]; walk.z = z < cz - HALF ? cz - HALF : z > cz + HALF ? cz + HALF : z;
    const cx2 = NX[n]; if (walk.x < cx2 - HALF) walk.x = cx2 - HALF; else if (walk.x > cx2 + HALF) walk.x = cx2 + HALF;
    walk.node = n;
    return walk;
  }
  /** Floor height under (x, z) for a unit on node n: the node height plus the local slope, so stairs read as ramps. */
  function heightAt(n, x, z) {
    const y = NY[n];
    const e = LINK[n * 4], w = LINK[n * 4 + 2], s = LINK[n * 4 + 1], nn = LINK[n * 4 + 3];
    const sx = e >= 0 && w >= 0 ? (NY[e] - NY[w]) / (2 * CELL) : e >= 0 ? (NY[e] - y) / CELL : w >= 0 ? (y - NY[w]) / CELL : 0;
    const sz = s >= 0 && nn >= 0 ? (NY[s] - NY[nn]) / (2 * CELL) : s >= 0 ? (NY[s] - y) / CELL : nn >= 0 ? (y - NY[nn]) / CELL : 0;
    return y + sx * (x - NX[n]) + sz * (z - NZ[n]);
  }
  let queue = new Int32Array(4096);
  /**
   * Breadth-first flood over links from `start`, out to `radius` metres (straight-line) and `limit` nodes.
   * Calls visit(node) for each reached node. Every visited node is reachable on foot.
   */
  function flood(start, radius, size, visit, limit = 6000) {
    stamp++;
    let head = 0, tail = 0;
    const sx = NX[start], sz = NZ[start], r2 = radius * radius;
    queue[tail++] = start; GSTAMP[start] = stamp;
    while (head < tail && head < limit) {
      const n = queue[head++];
      visit(n);
      sealNode(n);
      for (let d = 0; d < 4; d++) {
        const m = stepTo(n, d);
        if (m < 0 || GSTAMP[m] === stamp || !passable(m, size)) continue;
        if ((NX[m] - sx) ** 2 + (NZ[m] - sz) ** 2 > r2) continue;
        GSTAMP[m] = stamp;
        if (tail === queue.length) { const q = new Int32Array(tail * 2); q.set(queue); queue = q; }
        queue[tail++] = m;
      }
    }
    return head;
  }
  /**
   * Re-test the links around a point against a blocker test (dynamic doors). `blocked(ax, ay, az, bx, by, bz)`
   * says whether the hop between two node positions is shut. Returns how many link states changed.
   */
  function recheck(x, y, z, r, blocked) {
    const ix = cellX(x), iz = cellZ(z), rc = Math.ceil(r / CELL);
    let changed = 0;
    for (let pass = 0; pass < 2; pass++) for (let dz = -rc - pass; dz <= rc + pass; dz++) for (let dx = -rc - pass; dx <= rc + pass; dx++) {
      const first = column(ix + dx, iz + dz);
      if (first < 0) continue;
      for (let k = 0, n = _cc; k < n; k++) {
        const a = first + k;
        if (Math.abs(NY[a] - y) > 3.5) continue;
        if (pass) { if (SEALED[CHUNK[a]]) computeOpen(a); continue; }
        for (let d = 0; d < 2; d++) {
          const b = LINK[a * 4 + d]; if (b < 0) continue;
          const shut = blocked(NX[a], NY[a], NZ[a], NX[b], NY[b], NZ[b]) ? 1 : 0;
          if (((BLOCK[a] >> d) & 1) === shut) continue;
          changed++; blockedLinks += shut ? 1 : -1;
          if (shut) { BLOCK[a] |= 1 << d; BLOCK[b] |= 1 << (d + 2); } else { BLOCK[a] &= ~(1 << d); BLOCK[b] &= ~(1 << (d + 2)); }
        }
      }
    }
    return changed;
  }
  /** Build and seal every chunk that touches a rectangle. Returns false when the time budget ran out first. */
  function buildRect(x0, z0, x1, z1, budgetMs = Infinity) {
    const t0 = now();
    const c0x = Math.max(ccx0, Math.floor(cellX(x0) / CH)), c1x = Math.min(ccx1, Math.floor(cellX(x1) / CH));
    const c0z = Math.max(ccz0, Math.floor(cellZ(z0) / CH)), c1z = Math.min(ccz1, Math.floor(cellZ(z1) / CH));
    for (let cz = c0z; cz <= c1z; cz++) for (let cx = c0x; cx <= c1x; cx++) {
      const c = chunkAt(cx, cz);
      if (SEALED[c.index]) continue;
      // build the neighbourhood one chunk at a time, so a time-sliced caller never pays for nine chunks in one go
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const n = chunkAt(c.cx + dx, c.cz + dz);
        if (n && !n.built) { if (budgetMs !== Infinity && !sampleChunk(n, t0 + budgetMs)) return false; buildChunk(n); if (now() - t0 > budgetMs) return false; }
      }
      seal(c);
      if (now() - t0 > budgetMs) return false;
    }
    return true;
  }
  /** Build every chunk within `r` metres of a point. */
  const prebuild = (x, z, r, budgetMs) => buildRect(x - r, z - r, x + r, z + r, budgetMs);
  /** Build and seal everything inside the bounds. */
  const buildAll = (budgetMs) => buildRect(cfg.bounds.x0, cfg.bounds.z0, cfg.bounds.x1, cfg.bounds.z1, budgetMs);

  return {
    buildAll, buildRect, prebuild, nearest, search, line, move, heightAt, flood, recheck, capsuleHit, passable,
    /** Connected through built chunks (doors ignored). False can still mean "not built yet". */
    sameIsland: (a, b) => find(a) === find(b),
    step: stepTo, diag,
    x: (n) => NX[n], y: (n) => NY[n], z: (n) => NZ[n], flags: (n) => FLAG[n], blockedMask: (n) => BLOCK[n],
    link: (n, d) => LINK[n * 4 + d],
    pos: (n, out) => out.set(NX[n], NY[n], NZ[n]),
    get path() { return pathBuf; }, get pathLength() { return pathLen; }, get expanded() { return lastExpanded; },
    get count() { return count; },
    /** Links currently shut by dynamic blockers. */
    get blockedLinks() { return blockedLinks; },
    get stats() { return { nodes: count, chunks: builtChunks, chunksTotal: (ccx1 - ccx0 + 1) * (ccz1 - ccz0 + 1), buildMs: Math.round(buildMs * 10) / 10 }; },
    get complete() { return builtChunks >= (ccx1 - ccx0 + 1) * (ccz1 - ccz0 + 1); },
    walk,
  };
}
