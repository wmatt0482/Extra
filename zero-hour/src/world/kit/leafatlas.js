// The one texture sheet every plant in the district shares (kit/trees.js): bark, leaf sprays, bare twigs, leaf
// litter, a cast-iron tree grate and pavement weeds. Drawn once at load.
//   - colour is painted on an opaque ground and the cut-out kept apart, so the colour under a leaf edge is leaf
//     colour and never black: no dark halos;
//   - the mip chain is built here: colour is weighted by coverage and the alpha of every level is rescaled to
//     keep the share of the sheet that passes the alpha test, so a crown does not go bald with distance.
// Leaves are painted near white; the tree's tint colours them.
import * as THREE from 'three';
import { mulberry32 } from '../../core/util.js';

const N = 1024, TAU = Math.PI * 2;
/** Sheet regions in pixels [x, y, w, h], y down (the texture is not flipped: v = y / N). */
export const REGION = {
  bark: [16, 0, 224, 1024], sprayA: [258, 2, 380, 380], sprayB: [642, 2, 380, 380], sprayC: [258, 386, 380, 380], twigs: [642, 386, 380, 380],
  litter: [258, 770, 252, 252], grate: [514, 770, 252, 252], weeds: [770, 770, 252, 252],
};
/** UV rectangle [u0, vTop, u1, vBottom] of a region. */
export const uvOf = (k) => { const [x, y, w, h] = REGION[k]; return [x / N, y / N, (x + w) / N, (y + h) / N]; };

const canvas = (fill) => { const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = fill; x.fillRect(0, 0, N, N); return x; };

/** Tileable value-noise lattice: f(x, y) with x, y in cells, periodic over (px, py). */
function lattice(seed, px, py) {
  const r = mulberry32(seed), g = new Float32Array(px * py); for (let i = 0; i < g.length; i++) g[i] = r();
  return (x, y) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), tx = x - x0, ty = y - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const a = ((x0 % px) + px) % px, b = (a + 1) % px, c = (((y0 % py) + py) % py) * px, d = ((((y0 + 1) % py) + py) % py) * px;
    return (g[c + a] * (1 - sx) + g[c + b] * sx) * (1 - sy) + (g[d + a] * (1 - sx) + g[d + b] * sx) * sy;
  };
}

/** Bark: long plates split by furrows. Writes colour and a height field for the normal map. */
function paintBark(col, nor) {
  const W = REGION.bark[2], ox = REGION.bark[0], full = 256, h = new Float32Array(full * N);
  const warp = lattice(11, 4, 10), ridge = lattice(12, 9, 14), ridge2 = lattice(13, 18, 40), fine = lattice(14, 56, 200), patch = lattice(15, 3, 7), crack = lattice(16, 7, 64);
  const img = col.getImageData(0, 0, full, N), d = img.data, nimg = nor.getImageData(0, 0, full, N), nd = nimg.data;
  for (let y = 0; y < N; y++) for (let x = 0; x < full; x++) {
    const u = (((x - ox) / W) % 1 + 1) % 1, v = y / N, wx = (warp(u * 4, v * 10) - 0.5) * 0.9;
    const a = 1 - Math.abs(ridge(u * 9 + wx, v * 14) * 2 - 1), b = 1 - Math.abs(ridge2(u * 18 + wx * 2, v * 40) * 2 - 1), cr = Math.abs(crack(u * 7 + wx, v * 64) * 2 - 1);
    h[y * full + x] = Math.min(1, Math.pow(1 - a, 0.7) * 0.72 + (1 - b) * 0.3) * (0.62 + 0.38 * Math.min(1, cr * 3.2)) + fine(u * 56, v * 200) * 0.13;
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < full; x++) {
    const i = y * full + x, u = (((x - ox) / W) % 1 + 1) % 1, v = y / N, k = Math.min(1, h[i]), p = patch(u * 3, v * 7), f = fine(u * 56, v * 200);
    const l = 0.2 + 0.8 * Math.pow(k, 1.15) + (f - 0.5) * 0.12, moss = Math.max(0, Math.min(1, (p - 0.62) * 4)) * k;
    d[i * 4] = Math.min(255, 146 * l * (1 - moss * 0.18)); d[i * 4 + 1] = Math.min(255, 130 * l * (1 + moss * 0.03)); d[i * 4 + 2] = Math.min(255, 114 * l * (1 - moss * 0.2)); d[i * 4 + 3] = 255;
    const xl = (x + full - 1) % full, xr = (x + 1) % full, yu = (y + N - 1) % N, yd = (y + 1) % N, s = 3.4;
    const nx = (h[y * full + xl] - h[y * full + xr]) * s, ny = (h[yu * full + x] - h[yd * full + x]) * s, m = 1 / Math.hypot(nx, ny, 1);
    nd[i * 4] = (nx * m * 0.5 + 0.5) * 255; nd[i * 4 + 1] = (ny * m * 0.5 + 0.5) * 255; nd[i * 4 + 2] = (m * 0.5 + 0.5) * 255; nd[i * 4 + 3] = 255;
  }
  col.putImageData(img, 0, 0); nor.putImageData(nimg, 0, 0);
}

/** One leaf into the three canvases. L length in pixels, k brightness, hue 0 neutral .. 1 brown. */
function leaf(cx, X, Y, a, L, wd, k, hue, r) {
  const w = L * wd, t = r() * TAU, tilt = 0.25 + r() * 0.35, cs = Math.cos(t) * tilt, sn = Math.sin(t) * tilt, bend = (r() - 0.5) * L * 0.18;
  const path = (c) => { c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(L * 0.18, -w * 0.72, L * 0.62, -w * 0.62 + bend, L, bend); c.bezierCurveTo(L * 0.62, w * 0.62 + bend, L * 0.18, w * 0.72, 0, 0); };
  const R = 238 * k, Gc = (236 - 62 * hue) * k, B = (206 - 92 * hue) * k;
  for (const [c, f] of [[cx.col, `rgb(${R | 0},${Gc | 0},${B | 0})`], [cx.mask, '#fff'], [cx.nor, `rgb(${(128 + cs * 127) | 0},${(128 + sn * 127) | 0},${(Math.sqrt(1 - tilt * tilt) * 127 + 128) | 0})`]]) {
    c.save(); c.translate(X, Y); c.rotate(a); c.fillStyle = f; path(c); c.fill();
    if (c === cx.col) {                                                  // one half in shade and a pale midrib
      c.fillStyle = 'rgba(20,18,8,0.2)'; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(L * 0.18, w * 0.72, L * 0.62, w * 0.62 + bend, L, bend); c.quadraticCurveTo(L * 0.5, bend * 0.4, 0, 0); c.fill();
      c.strokeStyle = `rgba(255,250,225,${0.22 * k})`; c.lineWidth = Math.max(0.8, L * 0.045); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(L * 0.5, bend * 0.4, L * 0.92, bend * 0.92); c.stroke();
    }
    c.restore();
  }
}
function twig(cx, pts, w0, w1, shade = 1) {
  for (const [c, f] of [[cx.col, `rgb(${(92 * shade) | 0},${(76 * shade) | 0},${(60 * shade) | 0})`], [cx.mask, '#fff']]) {
    c.strokeStyle = f; c.lineCap = 'round';
    for (let i = 1; i < pts.length; i++) { c.lineWidth = w0 + (w1 - w0) * (i / (pts.length - 1)); c.beginPath(); c.moveTo(pts[i - 1][0], pts[i - 1][1]); c.lineTo(pts[i][0], pts[i][1]); c.stroke(); }
  }
}
/** A curved shoot: points from (x, y) heading `a`, turning by `turn` over its length. */
function shoot(x, y, a, len, turn, r, n = 9) { const p = [[x, y]]; for (let i = 0; i < n; i++) { a += turn / n + (r() - 0.5) * 0.16; x += Math.cos(a) * len / n; y += Math.sin(a) * len / n; p.push([x, y]); } p.end = a; return p; }

/** A leafy shoot seen from the side: the stem enters at the bottom centre and side shoots carry alternate leaves. */
function paintSpray(cx, key, seed, { side = 9, gap = 9, L = 23, layers = 3, spread = 1, bare = 0 }) {
  const [X, Y, S] = REGION[key], r = mulberry32(seed), sc = S / 380;
  for (const c of [cx.col, cx.mask, cx.nor]) { c.save(); c.beginPath(); c.rect(X, Y, S, S); c.clip(); }
  const inside = (x, y, m) => x > X + m && x < X + S - m && y > Y + m && y < Y + S - m * 0.4;
  for (let ly = 0; ly < layers; ly++) {
    const depth = layers === 1 ? 1 : ly / (layers - 1), k0 = 0.42 + 0.5 * depth, lean = (r() - 0.5) * 0.5;
    const stem = shoot(X + S * 0.5, Y + S * 0.985, -Math.PI / 2 + lean * 0.6, S * (0.6 + r() * 0.12), -lean, r, 14), shoots = [];
    twig(cx, stem, 5 * sc, 1.6 * sc, k0 + 0.12);
    for (let i = 0; i < side; i++) {
      const t = 0.12 + 0.86 * (i + r() * 0.6) / side, q = stem[Math.min(stem.length - 1, Math.floor(t * stem.length))], sgn = (i + ly) % 2 ? 1 : -1;
      const len = S * (0.5 - 0.2 * t) * (0.72 + r() * 0.42) * spread, a = -Math.PI / 2 + sgn * (1.18 - 0.42 * t + (r() - 0.5) * 0.45), p = shoot(q[0], q[1], a, len, -sgn * (0.3 + r() * 0.4), r);
      twig(cx, p, 2.4 * sc, 1.1 * sc, k0 + 0.08); shoots.push(p);
    }
    shoots.push(stem.slice(3));
    for (const p of shoots) {
      if (r() < bare) continue;
      let acc = 0, flip = 1;
      for (let i = 1; i < p.length; i++) {
        const [x0, y0] = p[i - 1], [x1, y1] = p[i], seg = Math.hypot(x1 - x0, y1 - y0), dir = Math.atan2(y1 - y0, x1 - x0);
        for (acc += seg; acc > gap * sc; acc -= gap * sc) {
          const t = 1 - acc / (seg + 1e-6), px = x0 + (x1 - x0) * Math.max(0, t), py = y0 + (y1 - y0) * Math.max(0, t); flip = -flip;
          const len = L * sc * (0.72 + r() * 0.5), a = dir + flip * (0.85 + (r() - 0.5) * 0.7) + 0.12; if (!inside(px + Math.cos(a) * len, py + Math.sin(a) * len, 5)) continue;
          leaf(cx, px, py, a, len, 0.5 + r() * 0.12, k0 * (0.84 + r() * 0.3), r() < 0.16 ? 0.35 + r() * 0.5 : r() * 0.16, r);
        }
      }
      const e = p[p.length - 1], len = L * sc; if (inside(e[0] + Math.cos(p.end || -1.5) * len, e[1] + Math.sin(p.end || -1.5) * len, 5)) leaf(cx, e[0], e[1], p.end ?? -1.57, len, 0.5, k0, 0.1, r);
    }
  }
  for (const c of [cx.col, cx.mask, cx.nor]) c.restore();
}
/** Winter twigs, with a few leaves still hanging on. */
function paintTwigs(cx) {
  const [X, Y, S] = REGION.twigs, r = mulberry32(77);
  for (const c of [cx.col, cx.mask, cx.nor]) { c.save(); c.beginPath(); c.rect(X, Y, S, S); c.clip(); }
  const grow = (x, y, a, len, w, d) => {
    const p = shoot(x, y, a, len, (r() - 0.5) * 0.6, r, 8); twig(cx, p, Math.max(1.5, w), Math.max(1.3, w * 0.6), 0.95);
    if (d <= 0) { if (r() < 0.12) leaf(cx, p[8][0], p[8][1], p.end + (r() - 0.5), 17, 0.5, 0.75, 0.6, r); return; }
    for (let i = 1; i < 9; i += d > 1 ? 1 : 2) { const s = (d > 1 ? i : (i + 1) / 2) % 2 ? 1 : -1; grow(p[i][0], p[i][1], a + s * (0.6 + r() * 0.4), len * (0.66 - i * 0.035), w * 0.62, d - 1); }
  };
  grow(X + S * 0.5, Y + S * 0.985, -Math.PI / 2, S * 0.62, 7.5, 2);
  for (const c of [cx.col, cx.mask, cx.nor]) c.restore();
}
function paintLitter(cx) {
  const [X, Y, S] = REGION.litter, r = mulberry32(5150);
  for (let i = 0; i < 210; i++) { const a = r() * TAU, q = Math.pow(r(), 0.62) * S * 0.45, L = 10 + r() * 7; leaf(cx, X + S / 2 + Math.cos(a) * q, Y + S / 2 + Math.sin(a) * q, r() * TAU, Math.min(L, S * 0.49 - q + 4), 0.52, 0.55 + r() * 0.4, r() * 0.8, r); }
}
/** Two-piece cast-iron grate: rings of slots over dark soil, a round opening for the trunk. */
function paintGrate(cx) {
  const [X, Y, S] = REGION.grate, c = cx.col, n = cx.nor, r = mulberry32(3), mx = X + S / 2, my = Y + S / 2;
  cx.mask.fillStyle = '#fff'; cx.mask.fillRect(X, Y, S, S);
  c.fillStyle = '#5a514a'; c.fillRect(X, Y, S, S); for (let i = 0; i < 900; i++) { const v = r(); c.fillStyle = `rgba(${90 + v * 60},${58 + v * 34},${36 + v * 22},${0.05 + r() * 0.12})`; c.fillRect(X + r() * S, Y + r() * S, 1 + r() * 9, 1 + r() * 5); }
  c.save(); c.beginPath(); c.rect(X, Y, S, S); c.clip(); n.save(); n.beginPath(); n.rect(X, Y, S, S); n.clip();
  for (let ring = 0; ring < 5; ring++) {
    const q0 = S * (0.19 + ring * 0.078), q1 = q0 + S * 0.05, cnt = 16 + ring * 7;
    for (let i = 0; i < cnt; i++) {
      const a0 = (i + 0.14) / cnt * TAU, a1 = (i + 0.86) / cnt * TAU; if (Math.abs(Math.cos(a0 * 0.5 + a1 * 0.5)) < 0.04) continue;
      for (const [k, f, lw] of [[c, '#8c8074', 2.4], [c, '#0d0b09', 0]]) { k.beginPath(); k.arc(mx, my + (lw ? 0.8 : 0), q1, a0, a1); k.arc(mx, my + (lw ? 0.8 : 0), q0, a1, a0, true); k.closePath(); if (lw) { k.strokeStyle = f; k.lineWidth = lw; k.stroke(); } else { k.fillStyle = f; k.fill(); } }
      n.strokeStyle = 'rgb(128,70,215)'; n.lineWidth = 2; n.beginPath(); n.arc(mx, my, q1, a0, a1); n.stroke(); n.strokeStyle = 'rgb(128,186,215)'; n.beginPath(); n.arc(mx, my, q0, a0, a1); n.stroke();
    }
  }
  c.fillStyle = '#1a140f'; c.beginPath(); c.arc(mx, my, S * 0.165, 0, TAU); c.fill(); for (let i = 0; i < 160; i++) { const a = r() * TAU, q = r() * S * 0.15; c.fillStyle = `rgba(${70 + r() * 50},${52 + r() * 36},${34 + r() * 22},0.55)`; c.fillRect(mx + Math.cos(a) * q, my + Math.sin(a) * q, 2 + r() * 4, 1.5 + r() * 3); }
  c.strokeStyle = '#978a7c'; c.lineWidth = 3; c.beginPath(); c.arc(mx, my, S * 0.168, 0, TAU); c.stroke(); c.strokeStyle = '#26211d'; c.lineWidth = 2; c.beginPath(); c.moveTo(X, my); c.lineTo(mx - S * 0.17, my); c.moveTo(mx + S * 0.17, my); c.lineTo(X + S, my); c.stroke();
  c.strokeStyle = '#8a7e71'; c.lineWidth = 7; c.strokeRect(X + 3, Y + 3, S - 6, S - 6); c.strokeStyle = '#2a2420'; c.lineWidth = 1.6; c.strokeRect(X + 9, Y + 9, S - 18, S - 18);
  c.restore(); n.restore();
}
/** Pavement weeds: blades, dock leaves and dry seed stalks rising from the bottom centre. */
function paintWeeds(cx) {
  const [X, Y, S] = REGION.weeds, r = mulberry32(909), bx = X + S / 2, by = Y + S - 3;
  for (const c of [cx.col, cx.mask, cx.nor]) { c.save(); c.beginPath(); c.rect(X, Y, S, S); c.clip(); }
  const blade = (x, a, len, w, k, dry) => { const tx = x + Math.cos(a) * len, ty = by + Math.sin(a) * len, qx = x + Math.cos(a + (a > -1.57 ? -0.35 : 0.35)) * len * 0.55, qy = by + Math.sin(a) * len * 0.72;
    for (const [c, f] of [[cx.col, `rgb(${(dry ? 214 : 176) * k | 0},${(dry ? 186 : 200) * k | 0},${(dry ? 132 : 118) * k | 0})`], [cx.mask, '#fff']]) { c.fillStyle = f; c.beginPath(); c.moveTo(x - w, by + 3); c.quadraticCurveTo(qx - w * 0.6, qy, tx, ty); c.quadraticCurveTo(qx + w * 0.6, qy, x + w, by + 3); c.fill(); } };
  for (let i = 0; i < 84; i++) { const t = i / 84, x = bx + (r() - 0.5) * S * 0.36, a = -Math.PI / 2 + (r() - 0.5) * 1.9 + (x - bx) / S; blade(x, a, S * (0.34 + r() * 0.5), 2.6 + r() * 1.9, 0.42 + 0.5 * t, r() < 0.4); }
  for (let i = 0; i < 6; i++) { const p = shoot(bx + (r() - 0.5) * S * 0.24, by, -Math.PI / 2 + (r() - 0.5) * 0.7, S * (0.66 + r() * 0.24), (r() - 0.5) * 0.5, r, 10); twig(cx, p, 3, 1.6, 1.5); for (let j = 5; j < 11; j++) for (let q = 0; q < 3; q++) leaf(cx, p[j][0], p[j][1], p.end + (r() - 0.5) * 2.4, 9 + r() * 5, 0.5, 0.75, 0.75, r); }
  for (let i = 0; i < 16; i++) { const x = bx + (r() - 0.5) * S * 0.3; leaf(cx, x, by, -Math.PI / 2 + (r() - 0.5) * 2.1, S * (0.2 + r() * 0.16), 0.36, 0.55 + r() * 0.4, r() * 0.5, r); }
  for (const c of [cx.col, cx.mask, cx.nor]) c.restore();
}

/** Mip chain for a cut-out sheet: coverage-weighted colour, alpha rescaled per level (leaf area only, x >= 256). */
function mipChain(base, ref = 0.5) {
  const levels = [{ data: base, width: N, height: N }];
  const leafy = Object.entries(REGION).filter(([k]) => k !== 'bark' && k !== 'grate').map(([, v]) => v);
  // share of a region's texels that pass the alpha test at level size n when alpha is scaled by k
  const cover = (d, n, q, k) => { const f = n / N, x0 = Math.floor(q[0] * f), y0 = Math.floor(q[1] * f), x1 = Math.max(x0 + 1, Math.floor((q[0] + q[2]) * f)), y1 = Math.max(y0 + 1, Math.floor((q[1] + q[3]) * f)); let c = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (d[(y * n + x) * 4 + 3] * k >= ref * 255) c++; return c / ((x1 - x0) * (y1 - y0)); };
  const want = leafy.map((q) => cover(base, N, q, 1));
  for (let n = N >> 1, src = base; n >= 1; n >>= 1) {
    const m = n * 2, out = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let R = 0, Gc = 0, B = 0, A = 0, w = 0; const o = (y * n + x) * 4;
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const s = ((y * 2 + j) * m + x * 2 + i) * 4, a = src[s + 3] + 6; R += src[s] * a; Gc += src[s + 1] * a; B += src[s + 2] * a; A += src[s + 3]; w += a; }
      out[o] = R / w; out[o + 1] = Gc / w; out[o + 2] = B / w; out[o + 3] = A / 4;
    }
    levels.push({ data: out, width: n, height: n }); src = out;
  }
  // rescale after the chain is built, so each level starts from unscaled coverage
  for (const { data: d, width: n } of levels.slice(1)) {
    if (n < 16) continue;
    leafy.forEach((q, i) => {
      let lo = 0.5, hi = 6; for (let j = 0; j < 9; j++) { const k = (lo + hi) / 2; if (cover(d, n, q, k) < want[i]) lo = k; else hi = k; }
      const k = (lo + hi) / 2, f = n / N, x0 = Math.floor(q[0] * f), y0 = Math.floor(q[1] * f), x1 = Math.floor((q[0] + q[2]) * f), y1 = Math.floor((q[1] + q[3]) * f);
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const o = (y * n + x) * 4 + 3; d[o] = Math.min(255, d[o] * k); }
    });
  }
  return levels;
}

let sheet = null;
/** Build (once) and return { map, normalMap }. */
export function leafAtlas() {
  if (sheet) return sheet;
  const cx = { col: canvas('#8d8a72'), mask: canvas('#000'), nor: canvas('rgb(128,128,255)') };
  paintBark(cx.col, cx.nor);
  // the ground the leaves are painted on is the mean colour of the leaves themselves
  paintSpray(cx, 'sprayA', 21, { side: 10, gap: 7.5, L: 25, layers: 4 });
  paintSpray(cx, 'sprayB', 58, { side: 9, gap: 8.5, L: 27, layers: 3, spread: 1.08 });
  paintSpray(cx, 'sprayC', 93, { side: 8, gap: 12, L: 25, layers: 2, spread: 1.05, bare: 0.18 });
  paintTwigs(cx); paintLitter(cx); paintGrate(cx); paintWeeds(cx);
  const c = cx.col.getImageData(0, 0, N, N).data, m = cx.mask.getImageData(0, 0, N, N).data, base = new Uint8Array(N * N * 4);
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i += 4) { base[i] = c[i]; base[i + 1] = c[i + 1]; base[i + 2] = c[i + 2]; base[i + 3] = x < 256 ? 255 : m[i]; }
  const map = new THREE.DataTexture(base, N, N, THREE.RGBAFormat); map.mipmaps = mipChain(base); map.generateMipmaps = false; map.colorSpace = THREE.SRGBColorSpace; map.name = 'kit:leaf-sheet';
  const nd = cx.nor.getImageData(0, 0, N, N).data, normalMap = new THREE.DataTexture(new Uint8Array(nd.buffer.slice(0)), N, N, THREE.RGBAFormat); normalMap.generateMipmaps = true; normalMap.name = 'kit:leaf-normal';
  for (const t of [map, normalMap]) { t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true; }
  return (sheet = { map, normalMap });
}
