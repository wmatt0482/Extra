// The far city: mid-rise rows behind the edge blocks, towers to the north and the shore across the water.
// One mesh, one draw. Walls that can never face the district are not built. The window grid is drawn in the
// fragment shader from (bay, storey) coordinates and box-filtered over the pixel, so it settles to its average
// instead of crawling when a storey gets smaller than a pixel. Most windows are dark (the blackout); a few
// glow with candle and generator light, a few office floors run cold emergency light, and whole buildings come
// back as the district's power zones are restored.
import * as THREE from 'three';
import { mulberry32 } from '../../core/util.js';
import { POWER_ZONES } from './materials.js';

/** Where a camera can be, metres: x0, x1, z0, z1. Faces that look away from all of it are skipped. */
const VIEW = [-141, 141, -151, 130];
/**
 * Facade types. bay, storey in metres; win: glazed share of a bay and of a storey; lit: share of windows lit in the
 * blackout; cold: share of floors on emergency light; glass: 0 punched windows .. 1 curtain wall; walls: colours.
 */
const FACADE = {
  flats: { bay: 3.0, storey: 3.1, win: [0.4, 0.5], lit: 0.075, cold: 0, glass: 0, walls: ['#6d4a3b', '#5b4238', '#7c6a58', '#74503c', '#8a7d6c'] },
  stone: { bay: 3.4, storey: 3.5, win: [0.46, 0.6], lit: 0.05, cold: 0.012, glass: 0.1, walls: ['#8d8474', '#7d7568', '#6e6a63'] },
  ribbon: { bay: 4.2, storey: 3.6, win: [0.93, 0.5], lit: 0.022, cold: 0.05, glass: 0.4, walls: ['#7b7a75', '#66645f', '#8b857a', '#54524f'] },
  piers: { bay: 2.6, storey: 3.7, win: [0.56, 0.84], lit: 0.02, cold: 0.045, glass: 0.55, walls: ['#6b6258', '#5a5550', '#86796a', '#4a4643'] },
  curtain: { bay: 2.4, storey: 3.8, win: [0.9, 0.8], lit: 0.014, cold: 0.05, glass: 1, walls: ['#2f363d', '#3a4148', '#2b2e33', '#423c36'] },
};
const PLAIN = { bay: 4, storey: 4, win: [0, 0], lit: 0, cold: 0, glass: 0, walls: ['#4d4b49', '#5c5954', '#3f4042'] };

const VERT_PARS = /* glsl */`
attribute vec4 aSky; attribute vec3 aFac; varying vec2 vCell; varying vec4 vSky; varying vec3 vFac;`;
const FRAG_PARS = /* glsl */`
varying vec2 vCell; varying vec4 vSky; varying vec3 vFac; uniform float uPower;
float zhGlass = 0.0; vec3 zhGlow = vec3( 0.0 );
float zhHash( ivec3 p ) { uvec3 q = uvec3( p + 8192 ) * uvec3( 1597334673u, 3812015801u, 2798796415u ); uint n = ( q.x ^ q.y ^ q.z ) * 1597334673u; n ^= n >> 15; n *= 2246822519u; return float( n >> 8 ) / 16777216.0; }
// share of the pixel's footprint w around x that falls inside [a, b] of a unit cell
float zhBand( float x, float w, float a, float b ) { w = max( w, 1e-3 ); vec2 p = vec2( x - 0.5 * w, x + 0.5 * w ), i = floor( p ) * ( b - a ) + clamp( fract( p ) - a, 0.0, b - a ); return ( i.y - i.x ) / w; }
float zhNoise( vec2 p, int s ) { ivec2 i = ivec2( floor( p ) ); vec2 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( zhHash( ivec3( i, s ) ), zhHash( ivec3( i + ivec2( 1, 0 ), s ) ), f.x ), mix( zhHash( ivec3( i + ivec2( 0, 1 ), s ) ), zhHash( ivec3( i + ivec2( 1, 1 ), s ) ), f.x ), f.y ); }`;
const FRAG_WALL = /* glsl */`#include <color_fragment>
{
  int seed = int( vSky.x + 0.5 ); vec2 fw = fwidth( vCell ), q = fract( vCell ); ivec2 c = ivec2( floor( vCell ) );
  float far1 = smoothstep( 0.4, 1.0, max( fw.x, fw.y ) ), farF = smoothstep( 0.4, 1.0, fw.y ), near = 1.0 - smoothstep( 0.05, 0.16, max( fw.x, fw.y ) );
  // weathering, storey lines and a foot lost in the murk
  float grime = zhNoise( vec2( vCell.x * 0.31, vCell.y * 0.11 ), seed ) * 0.6 + zhNoise( vCell * vec2( 0.9, 0.24 ), seed + 3 ) * 0.4;
  diffuseColor.rgb *= ( 0.8 + 0.36 * grime ) * ( 1.0 - 0.2 * zhBand( vCell.y, fw.y, 0.0, 0.07 ) ) * mix( 0.7, 1.0, smoothstep( 0.0, 4.0, vCell.y ) );
  if ( vSky.y > 0.0 ) {
    float mx = 0.5 * ( 1.0 - vSky.y ), y0 = 0.62 * ( 1.0 - vSky.z ), y1 = y0 + vSky.z;
    float pane = zhBand( vCell.x, fw.x, mx, 1.0 - mx ) * zhBand( vCell.y, fw.y, y0, y1 );
    vec2 w = vec2( ( q.x - mx ) / vSky.y, ( q.y - y0 ) / vSky.z );                                  // 0..1 inside the window
    float bars = near * max( zhBand( w.x * 2.0, fw.x * 2.0 / vSky.y, 0.96, 1.0 ) + zhBand( w.x * 2.0, fw.x * 2.0 / vSky.y, 0.0, 0.04 ), 0.0 );
    float h1 = zhHash( ivec3( c, seed ) ), h2 = zhHash( ivec3( c.y, c.x, seed + 11 ) ), h3 = zhHash( ivec3( c.x + 57, c.y, seed + 23 ) ), hf = zhHash( ivec3( c.y, 7, seed + 31 ) );
    float reveal = 1.0 - near * 0.45 * smoothstep( 0.8, 1.0, w.y ), blind = near * ( 1.0 - vFac.y * 0.8 ) * step( h3, 0.42 ) * step( 1.0 - h2 * 0.75, w.y );
    float dim = mix( mix( 0.55, 1.35, h3 ), 0.95, far1 );
    vec3 glass = mix( vec3( 0.022, 0.026, 0.032 ), vec3( 0.30, 0.35, 0.40 ), vFac.y ) * dim * reveal;
    glass = mix( glass, vec3( 0.23, 0.21, 0.18 ) * ( 0.6 + 0.5 * h2 ), blind * 0.8 );
    diffuseColor.rgb = mix( diffuseColor.rgb, glass, pane * ( 1.0 - 0.7 * bars ) );
    zhGlass = pane * ( 1.0 - bars ) * ( 1.0 - blind );
    // light: candles and lamps, cold emergency floors, then mains light once this building's turn has come
    float back = smoothstep( vFac.z, vFac.z + 0.1, uPower ), mains = back * mix( 0.26, 0.17, vFac.y ), all = vSky.w + mains;
    float on = step( h1, all ), wasOn = step( h1, vSky.w ), cold = mix( step( hf, vFac.x ), vFac.x, farF ), room = mix( step( h2, 0.86 ), 0.86, far1 );
    vec3 candle = mix( vec3( 1.0, 0.46, 0.15 ), vec3( 1.0, 0.68, 0.36 ), h2 ) * ( 0.32 + 0.95 * h3 * h3 ), main = mix( vec3( 1.0, 0.76, 0.48 ), vec3( 0.80, 0.90, 1.0 ), step( 0.72, h2 ) ) * ( 0.45 + 0.8 * h3 );
    vec3 lit = mix( on * mix( main, candle, wasOn ), vSky.w * vec3( 0.64, 0.37, 0.16 ) + mains * vec3( 0.80, 0.68, 0.54 ), far1 );
    lit = max( lit, cold * room * vec3( 0.34, 0.50, 0.62 ) * mix( 0.7 + 0.5 * h3, 0.95, far1 ) );
    float fall = mix( 1.0, mix( 0.55 + 0.75 * w.y, 0.7 + 0.45 * ( 1.0 - abs( w.x - 0.5 ) * 2.0 ), 0.5 ), near );
    zhGlow = lit * pane * fall * ( 1.0 - 0.85 * bars ) * ( 1.0 - 0.45 * blind );
  }
}`;

class Mass {
  constructor() { this.p = []; this.n = []; this.c = []; this.s = []; this.f = []; this.uv = []; this.i = []; this.k = 0; }
  quad(a, b, c, d, n, col, sky, fac, uv) {
    const k = this.k; for (const [j, v] of [a, b, c, d].entries()) { this.p.push(...v); this.n.push(...n); this.c.push(col.r, col.g, col.b); this.s.push(...sky); this.f.push(...fac); this.uv.push(uv[j * 2], uv[j * 2 + 1]); }
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); this.k += 4;
  }
  /** Wall from (xa, za) to (xb, zb) (outside on the left when walking a to b), y0..y1, storeys counted from g. */
  wall(xa, za, xb, zb, y0, y1, g, t, side) {
    const L = Math.hypot(xb - xa, zb - za), nx = (zb - za) / L, nz = -(xb - xa) / L; if (L < 0.05) return;
    // the far corner of the view box along the normal decides whether anyone can see this wall
    if ((nx > 0 ? VIEW[1] : VIEW[0]) * nx + (nz > 0 ? VIEW[3] : VIEW[2]) * nz <= xa * nx + za * nz) return;
    const nb = Math.max(1, Math.round(L / t.bay)), u = side * 64, v0 = (y0 - g) / t.storey, v1 = (y1 - g) / t.storey;
    this.quad([xb, y0, zb], [xa, y0, za], [xa, y1, za], [xb, y1, zb], [nx, 0, nz], t.col, [t.seed, t.win[0], t.win[1], t.lit], [t.cold, t.glass, t.turn], [u, v0, u + nb, v0, u + nb, v1, u, v1]);
  }
  /** Upright prism over a footprint (corner list, clockwise seen from above as [x, z]). */
  prism(pts, y0, y1, g, t, roof = true) {
    for (let j = 0; j < pts.length; j++) { const a = pts[j], b = pts[(j + 1) % pts.length]; this.wall(a[0], a[1], b[0], b[1], y0, y1, g, t, j); }
    if (roof) for (let j = 1; j + 2 < pts.length + 1; j += 2) { const a = pts[0], b = pts[j], c = pts[j + 1], d = pts[(j + 2) % pts.length]; this.quad([a[0], y1, a[1]], [d[0], y1, d[1]], [c[0], y1, c[1]], [b[0], y1, b[1]], [0, 1, 0], ROOF, [0, 0, 0, 0], [0, 0, 2], [0, 9, 0, 9, 0, 9, 0, 9]); }
  }
  box(x, z, w, d, y0, y1, g, t, roof) { this.prism([[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]], y0, y1, g, t, roof); }
  /** Box with its corners cut by k metres. */
  cut(x, z, w, d, k, y0, y1, g, t, roof) { const a = w / 2, b = d / 2; this.prism([[x - a + k, z - b], [x + a - k, z - b], [x + a, z - b + k], [x + a, z + b - k], [x + a - k, z + b], [x - a + k, z + b], [x - a, z + b - k], [x - a, z - b + k]], y0, y1, g, t, roof); }
  /** Round tank with a cone lid. */
  tank(x, z, r, y0, h, t) {
    const n = 8, P = (j, q, y) => [x + Math.cos(j / n * 6.2832) * q, y, z + Math.sin(j / n * 6.2832) * q];
    for (let j = 0; j < n; j++) { const m = (j + 0.5) / n * 6.2832, N = [Math.cos(m), 0, Math.sin(m)]; this.quad(P(j + 1, r, y0), P(j, r, y0), P(j, r, y0 + h), P(j + 1, r, y0 + h), N, t.col, [t.seed, 0, 0, 0], [0, 0, 2], [0, 5, 0, 5, 0, 5, 0, 5]); this.quad(P(j + 1, r * 1.08, y0 + h), P(j, r * 1.08, y0 + h), [x, y0 + h * 1.38, z], [x, y0 + h * 1.38, z], [N[0] * 0.6, 0.8, N[2] * 0.6], ROOF, [0, 0, 0, 0], [0, 0, 2], [0, 9, 0, 9, 0, 9, 0, 9]); }
  }
}
const ROOF = new THREE.Color('#33312f');

/**
 * Start a skyline. Add buildings with block(), then finish() builds the single mesh.
 * @param {object} kit G.kit
 */
export function createSkyline(kit) {
  const core = kit.core, G = core.G, m = new Mass(); let n = 0;
  const type = (name, r, seed) => { const f = FACADE[name] || PLAIN, col = new THREE.Color(f.walls[Math.floor(r() * f.walls.length)]); col.multiplyScalar(0.88 + r() * 0.24); return { ...f, col, seed, lit: f.lit * (0.35 + r() * 1.3), cold: r() < 0.55 ? f.cold * 2 * r() : 0, turn: 0.06 + r() * 0.8 }; };
  const plain = (r, seed, c) => { const t = type('plain', r, seed); if (c) t.col = new THREE.Color(c); return t; };
  const beacon = (x, y, z, glow) => kit.light({ kind: 'beacon', pos: [x, y, z], always: true, color: 0xff2a1a, pool: false, virtual: false, glow });

  /** Plant room, tanks, stair heads, ducts and masts that break the roof line. */
  function roofline(r, x, z, w, d, y, seed, tall, light) {
    const p = plain(r, seed), pw = w * (0.32 + r() * 0.26), pd = d * (0.4 + r() * 0.25), ph = 2.6 + r() * 2.4 + (tall ? 2.5 : 0), px = x + (r() - 0.5) * (w - pw) * 0.7, pz = z + (r() - 0.5) * (d - pd) * 0.6;
    m.box(px, pz, pw, pd, y, y + ph, y, p);
    const spot = () => [x + (r() < 0.5 ? -1 : 1) * w * (0.24 + r() * 0.16), z + (r() - 0.5) * d * 0.7];
    if (!tall && r() < 0.5) { const [tx, tz] = spot(), q = 1.5 + r() * 0.7, leg = plain(r, seed, '#2b2a29'); m.box(tx, tz, q * 1.3, q * 1.3, y, y + 2.4, y, leg, false); m.tank(tx, tz, q, y + 2.4, 3 + r(), plain(r, seed, r() < 0.6 ? '#57463a' : '#5b5d5e')); }
    if (r() < 0.75) { const [ax, az] = spot(); m.box(ax, az, 2.2 + r() * 3, 2 + r() * 2, y, y + 1.4 + r() * 1.6, y, plain(r, seed, '#77766f')); }
    if (light || r() < 0.28) { const h = tall ? 9 + r() * 14 : 4 + r() * 5, t = plain(r, seed, '#3a3634'), q = tall ? 0.95 : 0.5; m.box(px, pz, q, q, y + ph, y + ph + h * 0.55, y, t, false); m.box(px, pz, q * 0.5, q * 0.5, y + ph + h * 0.55, y + ph + h, y, t, false); if (light) beacon(px, y + ph + h + 0.4, pz, 3); }
  }
  const parapet = (x, z, w, d, y, t, k = 0.35) => { const p = { ...t, win: [0, 0], col: t.col.clone().multiplyScalar(0.82) }; m.box(x, z, w + k, d + k, y - 0.5, y + 1.1, y, p); };

  /**
   * One building. rect centre x, z; size w, d; height h. o: { y0, form, face, shade (darkens walls that sit deep in the fog,
   * so they stay whole silhouettes), light:false for no warning light }.
   */
  function block(x, z, w, d, h, o = {}) {
    const seed = 40 + n * 13, r = mulberry32(9000 + n * 101), g = o.y0 ?? 0; n++;
    core.mapRect('backdrop', x - w / 2, z - d / 2, x + w / 2, z + d / 2);
    const tall = h > 66, low = h < 36, v = r(), kind = o.face || (low ? (v < 0.5 ? 'flats' : v < 0.75 ? 'stone' : 'ribbon') : tall ? (v < 0.3 ? 'curtain' : v < 0.58 ? 'piers' : v < 0.82 ? 'ribbon' : 'stone') : v < 0.3 ? 'flats' : v < 0.52 ? 'stone' : v < 0.72 ? 'ribbon' : v < 0.88 ? 'piers' : 'curtain');
    const t = type(kind, r, seed); if (o.shade) { t.col.multiplyScalar(o.shade); t.cold = 0; } const storeys = Math.max(3, Math.round(h / t.storey)); t.storey = h / storeys; const at = (k) => g + Math.round(storeys * k) * t.storey, top = g + h, light = h > 92 && o.light !== false && r() < 0.62, f = o.form ?? r();
    if (low || f < 0.2) { m.box(x, z, w, d, g, top, g, t); parapet(x, z, w, d, top, t); roofline(r, x, z, w, d, top + (low ? 0.2 : 0.6), seed + 1, tall, light); return; }
    if (f < 0.46) {                                   // podium, shaft and a set-back crown
      const a = at(0.22 + r() * 0.12), b = at(0.78 + r() * 0.1), w1 = w * (0.74 + r() * 0.1), d1 = d * (0.76 + r() * 0.1), ox = (r() - 0.5) * (w - w1) * 0.6; m.box(x, z, w, d, g, a, g, t); parapet(x, z, w, d, a, t);
      m.box(x + ox, z, w1, d1, a, b, g, t); parapet(x + ox, z, w1, d1, b, t); m.box(x + ox, z, w1 * 0.72, d1 * 0.72, b, top, g, t); roofline(r, x + ox, z, w1 * 0.72, d1 * 0.72, top, seed + 1, tall, light); return;
    }
    if (f < 0.64) {                                   // two slabs of different height sharing a core
      const k = 0.52 + r() * 0.12, b = at(0.74 + r() * 0.14), s = r() < 0.5 ? -1 : 1, t2 = { ...t, seed: seed + 5 }, core1 = plain(r, seed, '#4a4745');
      m.box(x - s * w * (1 - k) / 2, z, w * k - 1.6, d, g, top, g, t); m.box(x + s * w * k / 2, z + d * 0.04, w * (1 - k), d * 0.88, g, b, g, t2); m.box(x + s * w * (k - 0.5), z, 3.4, d * 0.6, g, top + 3, g, core1);
      parapet(x + s * w * k / 2, z + d * 0.04, w * (1 - k), d * 0.88, b, t); roofline(r, x - s * w * (1 - k) / 2, z, w * k, d, top, seed + 1, tall, light); return;
    }
    if (f < 0.84) {                                   // cut-corner tower on a base
      const a = at(0.12 + r() * 0.08), c = Math.min(w, d) * (0.14 + r() * 0.08), w1 = w * 0.86, d1 = d * 0.86; m.box(x, z, w, d, g, a, g, t); m.cut(x, z, w1, d1, c, a, top, g, t); const p = plain(r, seed); m.cut(x, z, w1 * 0.8, d1 * 0.8, c * 0.8, top, top + 3.6, g, p); roofline(r, x, z, w1 * 0.5, d1 * 0.5, top + 3.6, seed + 1, tall, light); return;
    }
    // three set-backs, pre-war style
    let y = g, ww = w, dd = d; for (const [k, s] of [[0.42, 0.78], [0.7, 0.74], [0.9, 0.7], [1, 1]]) { const yy = k === 1 ? top : at(k); m.box(x, z, ww, dd, y, yy, g, t); if (k < 1) { ww *= s; dd *= s; } y = yy; }
    roofline(r, x, z, ww, dd, top, seed + 1, tall, light);
  }

  /** Castellan's tower at the head of Kessler Avenue: finned shaft, a crown that never went dark, four warning lights. */
  function castellan(x, z, w, h) {
    const t = { ...FACADE.curtain, bay: 2.25, win: [0.8, 0.9], col: new THREE.Color('#25292e'), seed: 7, lit: 0.008, cold: 0.07, turn: 0.02 }, storeys = Math.round(h / 3.9); t.storey = h / storeys; n++;
    const y1 = t.storey * 6, y2 = t.storey * (storeys - 7), fin = { ...PLAIN, col: new THREE.Color('#4c4741'), seed: 7, turn: 2 }; core.mapRect('backdrop', x - w / 2, z - w / 2, x + w / 2, z + w / 2);
    m.box(x, z, w, w, 0, y1, 0, t); parapet(x, z, w, w, y1, t); m.cut(x, z, w * 0.84, w * 0.84, 4.5, y1, y2, 0, t);
    for (let i = -2; i <= 2; i++) for (const [fx, fz, a, b] of [[i * 5.6, w * 0.42, 0.7, 1.5], [w * 0.42, i * 5.6, 1.5, 0.7], [-w * 0.42, i * 5.6, 1.5, 0.7]]) m.box(x + fx, z + fz, a, b, y1, y2 + 5, 0, fin, false);
    m.cut(x, z, w * 0.74, w * 0.74, 4, y2, h, 0, { ...t, cold: 0.6 }); m.cut(x, z, w * 0.78, w * 0.78, 4.2, h, h + 5, 0, fin); m.box(x, z, 9, 9, h + 5, h + 12, 0, fin); m.box(x, z, 1.3, 1.3, h + 12, h + 30, 0, fin, false); m.box(x, z, 0.6, 0.6, h + 30, h + 42, 0, fin, false);
    beacon(x, h + 42.6, z, 3.6); beacon(x - w * 0.34, h + 6, z + w * 0.34, 2.4); beacon(x + w * 0.34, h + 6, z + w * 0.34, 2.4);
  }

  /** Build the mesh, add it to the district and follow the power zones. */
  function finish() {
    const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', m.p, 3], ['normal', m.n, 3], ['color', m.c, 3], ['aSky', m.s, 4], ['aFac', m.f, 3], ['aCell', m.uv, 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), s));
    g.setIndex(m.i); g.computeBoundingSphere();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 }), power = { value: 0 }; mat.name = 'kit:skyline';
    mat.onBeforeCompile = (s) => {
      s.uniforms.uPower = power;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;' + VERT_PARS).replace('#include <begin_vertex>', '#include <begin_vertex>\nvCell = aCell; vSky = aSky; vFac = aFac;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + FRAG_PARS).replace('#include <color_fragment>', FRAG_WALL)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, 0.34, zhGlass );')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = zhGlass * 0.55 * vFac.y;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += zhGlow;');
    };
    mat.customProgramCacheKey = () => 'zh.skyline';
    const mesh = new THREE.Mesh(g, mat); mesh.name = 'kit:skyline'; mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; core.root.add(mesh);
    kit.onUpdate(() => { let k = 0; for (let i = 0; i < POWER_ZONES.length; i++) k += core.zoneLevel(POWER_ZONES[i]); power.value = k / POWER_ZONES.length; });
    const prev = core.disposeMaterials; core.disposeMaterials = () => { prev(); mat.dispose(); };
    return mesh;
  }
  return { block, castellan, finish };
}
