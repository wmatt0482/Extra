// LIFE cloth atlas: one procedural texture set shared by every resident, so a person is one draw call.
// Each cell is painted twice, as a light-grey detail map (multiplied by the garment's vertex colour) and as a
// height map that becomes the normal map: folds, seams, zips, buttons, knit, denim, hair strands, faces.
// 2048 x 1024, cells of 256 px; faces are 512 x 256.
import * as THREE from 'three';
import { mulberry32 } from '../core/util.js';

const W = 2048, H = 1024, C = 256, TAU = Math.PI * 2;
/** Cell name -> [column, row, width in cells]. */
const LAYOUT = {
  face0: [0, 0, 2], face1: [2, 0, 2], face2: [4, 0, 2], face3: [6, 0, 2],
  skin: [0, 1, 1], hair: [1, 1, 1], curl: [2, 1, 1], knit: [3, 1, 1], tee: [4, 1, 1], shirt: [5, 1, 1], hoodie: [6, 1, 1], jacket: [7, 1, 1],
  puffer: [0, 2, 1], coat: [1, 2, 1], sleeve: [2, 2, 1], jeans: [3, 2, 1], chino: [4, 2, 1], shoe: [5, 2, 1], leather: [6, 2, 1], vest: [7, 2, 1],
  plain: [0, 3, 1], eye: [1, 3, 1], plaid: [2, 3, 1], carton: [3, 3, 1], straw: [4, 3, 1], denimbib: [5, 3, 1], pleat: [6, 3, 1], stripe: [7, 3, 1],
};
const ROUGH = { face0: 0.62, face1: 0.62, face2: 0.62, face3: 0.62, skin: 0.62, hair: 0.55, curl: 0.8, eye: 0.18, shoe: 0.55, leather: 0.5, puffer: 0.6, plain: 0.5, vest: 0.7, carton: 0.9 };

/**
 * Head columns are packed towards the face. warpU maps texture position s (0..1, 0.5 = nose) to the turn around
 * the head (0..1); unwarpU is its inverse.
 */
export const warpU = (s) => { const t = 2 * s - 1, a = Math.abs(t); return 0.5 + (Math.sign(t) * (0.4 * a + 0.6 * a * a * a)) / 2; };
export const unwarpU = (u) => { let lo = 0, hi = 1; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (warpU(m) < u) lo = m; else hi = m; } return (lo + hi) / 2; };
/** Heights the face texture spans, metres above the feet of the 1.75 m base figure. */
export const FACE_Y = [1.52, 1.76];

const g = (v) => { const k = Math.max(0, Math.min(255, Math.round(v * 255))); return `rgb(${k},${k},${k})`; };
const ga = (v, a) => { const k = Math.max(0, Math.min(255, Math.round(v * 255))); return `rgba(${k},${k},${k},${a})`; };

function painters() {
  const line = (x, pts, w, style, cap = 'round') => { x.strokeStyle = style; x.lineWidth = w; x.lineCap = cap; x.lineJoin = 'round'; x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.stroke(); };
  const speck = (x, w, h, n, r, lo, hi, a) => { for (let i = 0; i < n; i++) { x.fillStyle = ga(lo + r() * (hi - lo), a); x.fillRect(r() * w, r() * h, 1 + r() * 1.6, 1 + r() * 1.6); } };
  /** Soft drape folds: long curved ridges, drawn light and dark side by side in both maps. */
  const folds = (c, h, w, ht, r, n, o = {}) => {
    const { ang = Math.PI / 2, spread = 0.5, len = 0.5, wide = 14, amp = 0.22, y0 = 0, y1 = 1 } = o;
    for (let i = 0; i < n; i++) {
      const a = ang + (r() - 0.5) * spread, L = ht * len * (0.5 + r() * 0.8), x0 = r() * w, yy = (y0 + r() * (y1 - y0)) * ht, b = (r() - 0.5) * L * 0.4, k = wide * (0.5 + r());
      const P = []; for (let q = 0; q <= 8; q++) { const t = q / 8 - 0.5; P.push([x0 + Math.cos(a) * L * t + Math.sin(a) * b * (0.25 - t * t) * 4, yy + Math.sin(a) * L * t - Math.cos(a) * b * (0.25 - t * t) * 4]); }
      for (const wrap of [-w, 0, w]) {                      // tile around the body so the back seam does not show
        const Q = P.map((p) => [p[0] + wrap, p[1]]), S = Q.map((p) => [p[0] + k * 0.45, p[1] + k * 0.2]);
        for (let e = 3; e >= 1; e--) { line(h, Q, k * e * 0.4, ga(1, amp * 0.34)); line(h, S, k * e * 0.4, ga(0, amp * 0.34)); }
        line(c, S, k * 0.9, ga(0, amp * 0.16)); line(c, S, k * 0.4, ga(0, amp * 0.18)); line(c, Q, k * 0.4, ga(1, amp * 0.12));
      }
    }
  };
  const seam = (c, h, pts, o = {}) => { line(h, pts, 5, ga(1, 0.25)); line(h, pts, 2, ga(0, 0.8)); line(c, pts, 1.6, ga(0, o.a ?? 0.45)); if (o.stitch) { c.setLineDash([4, 3]); line(c, pts.map((p) => [p[0] + 4, p[1] + (o.dy || 0)]), 1.1, ga(o.stitch, 0.55), 'butt'); c.setLineDash([]); } };
  const weave = (c, h, w, ht, r, a = 0.05) => { for (let y = 0; y < ht; y += 2) { c.fillStyle = ga(r() < 0.5 ? 0 : 1, a * r()); c.fillRect(0, y, w, 1); } for (let x = 0; x < w; x += 2) { c.fillStyle = ga(r() < 0.5 ? 0 : 1, a * r()); c.fillRect(x, 0, 1, ht); } };
  const base = (c, h, v = 0.86) => { c.fillStyle = g(v); c.fillRect(0, 0, C, C); h.fillStyle = g(0.5); h.fillRect(0, 0, C, C); };
  const hem = (c, h, y, k = 7) => { h.fillStyle = ga(1, 0.28); h.fillRect(0, y - k, C, k); h.fillStyle = ga(0, 0.6); h.fillRect(0, y - k - 1.5, C, 1.5); c.fillStyle = ga(0, 0.28); c.fillRect(0, y - k - 1.5, C, 1.5); };
  const button = (c, h, x, y, r2 = 3.4, tone = 0.95) => { c.fillStyle = ga(0, 0.4); c.beginPath(); c.ellipse(x + 0.5, y + 1.2, (r2 + 0.8) * 0.52, r2 + 0.8, 0, 0, TAU); c.fill(); c.fillStyle = g(tone); c.beginPath(); c.ellipse(x, y, r2 * 0.52, r2, 0, 0, TAU); c.fill(); h.fillStyle = ga(1, 0.8); h.beginPath(); h.ellipse(x, y, r2 * 0.52, r2, 0, 0, TAU); h.fill(); c.fillStyle = ga(0, 0.5); c.fillRect(x - 1, y - 1, 1, 1); c.fillRect(x + 1, y + 0.4, 1, 1); };
  const patchPocket = (c, h, x, y, w, ht) => { h.fillStyle = ga(1, 0.35); h.fillRect(x, y, w, ht); const P = [[x, y], [x, y + ht], [x + w, y + ht], [x + w, y]]; seam(c, h, P, { a: 0.4 }); c.fillStyle = ga(0, 0.35); c.fillRect(x, y, w, 2); h.fillStyle = ga(0, 0.6); h.fillRect(x, y - 1, w, 2); };
  // garment cells: x runs around the body (0 and 256 = middle of the back, 128 = front), y runs from neck (0) to hem (256)
  const P = {};
  P.skin = (c, h, r) => { base(c, h, 0.95); speck(c, C, C, 900, r, 0.4, 0.9, 0.05); };
  P.plain = (c, h, r) => { base(c, h, 0.95); speck(c, C, C, 500, r, 0.2, 1, 0.06); };
  P.hair = (c, h, r) => {
    c.fillStyle = g(0.66); c.fillRect(0, 0, C, C); h.fillStyle = g(0.4); h.fillRect(0, 0, C, C);
    for (let i = 0; i < 620; i++) { const x0 = r() * C, d = (r() - 0.5) * 26, w = 0.8 + r() * 2.6, k = r(); for (const q of [-C, 0, C]) { const S = [[x0 + q, -4], [x0 + q + d * 0.4, C * 0.35], [x0 + q + d * 0.9, C * 0.7], [x0 + q + d, C + 4]]; line(c, S, w, ga(k < 0.5 ? k * 0.4 : 0.7 + k * 0.3, 0.55)); line(h, S, w, ga(k, 0.4)); } }
  };
  P.curl = (c, h, r) => {
    c.fillStyle = g(0.5); c.fillRect(0, 0, C, C); h.fillStyle = g(0.3); h.fillRect(0, 0, C, C);
    for (let i = 0; i < 900; i++) { const x = r() * C, y = r() * C, q = 3 + r() * 6, k = 0.35 + r() * 0.65; for (const w of [-C, 0, C]) { c.strokeStyle = ga(k, 0.5); c.lineWidth = 1.6; c.beginPath(); c.arc(x + w, y, q, r() * TAU, r() * TAU + 3); c.stroke(); h.strokeStyle = ga(k, 0.6); h.lineWidth = 2.4; h.beginPath(); h.arc(x + w, y, q, 0, TAU); h.stroke(); } }
  };
  P.knit = (c, h, r) => {
    base(c, h, 0.8);
    for (let x = 0; x < C; x += 8) for (let y = 0; y < C; y += 6) { const S = [[x + 1, y], [x + 4, y + 5], [x + 7, y]]; line(h, S, 2.6, ga(1, 0.35)); line(c, S, 1.8, ga(1, 0.16)); c.fillStyle = ga(0, 0.14); c.fillRect(x, y, 1.4, 6); h.fillStyle = ga(0, 0.4); h.fillRect(x - 0.5, y, 1.6, 6); }
    folds(c, h, C, C, r, 9, { amp: 0.3, wide: 20 });
    for (const y of [0, 236]) for (let x = 0; x < C; x += 5) { h.fillStyle = ga(0, 0.6); h.fillRect(x, y, 2, 20); c.fillStyle = ga(0, 0.2); c.fillRect(x, y, 2, 20); }
  };
  P.tee = (c, h, r) => { base(c, h, 0.88); weave(c, h, C, C, r, 0.04); folds(c, h, C, C, r, 16, { amp: 0.42, wide: 17 }); folds(c, h, C, C, r, 6, { ang: 0.3, amp: 0.36, y0: 0.55, y1: 0.95, len: 0.3 }); hem(c, h, C - 3); hem(c, h, 14, 9); };
  P.shirt = (c, h, r) => {
    base(c, h, 0.9); weave(c, h, C, C, r, 0.05); folds(c, h, C, C, r, 15, { amp: 0.4, wide: 14 });
    h.fillStyle = ga(1, 0.3); h.fillRect(120, 0, 16, C); seam(c, h, [[120, 0], [120, C]], { a: 0.3 }); line(c, [[136, 0], [136, C]], 1, ga(0, 0.3));
    for (let y = 26; y < C; y += 34) button(c, h, 128, y);
    patchPocket(c, h, 150, 62, 34, 38); seam(c, h, [[0, 34], [60, 26], [92, 8]], { a: 0.2 }); seam(c, h, [[C, 34], [196, 26], [164, 8]], { a: 0.2 }); hem(c, h, C - 3);
  };
  P.hoodie = (c, h, r) => {
    base(c, h, 0.86); speck(c, C, C, 1800, r, 0.2, 1, 0.07); folds(c, h, C, C, r, 15, { amp: 0.46, wide: 20 });
    const K = [[88, 236], [84, 196], [102, 160], [154, 160], [172, 196], [168, 236]]; h.fillStyle = ga(1, 0.34); h.beginPath(); K.forEach((p, i) => (i ? h.lineTo(p[0], p[1]) : h.moveTo(p[0], p[1]))); h.fill(); seam(c, h, K, { a: 0.42, stitch: 0.4 });
    for (const sx of [-1, 1]) { const S = [[128 + sx * 9, 0], [128 + sx * 11, 34], [128 + sx * 9, 58 + sx * 5]]; line(c, S.map((p) => [p[0] + 1.6, p[1] + 1]), 3.4, ga(0, 0.35)); line(c, S, 2.8, g(0.97)); line(h, S, 4, ga(1, 0.9)); }
    for (let x = 0; x < C; x += 5) { h.fillStyle = ga(0, 0.55); h.fillRect(x, 238, 2, 18); c.fillStyle = ga(0, 0.18); c.fillRect(x, 238, 2, 18); } c.fillStyle = ga(0, 0.4); c.fillRect(0, 236, C, 2);
  };
  P.jacket = (c, h, r) => {
    base(c, h, 0.84); weave(c, h, C, C, r, 0.06); folds(c, h, C, C, r, 14, { amp: 0.44, wide: 18 });
    seam(c, h, [[128, 0], [128, C]], { a: 0.75 }); for (let y = 2; y < C; y += 4) { c.fillStyle = ga(0.95, 0.75); c.fillRect(126, y, 4, 2); } h.fillStyle = ga(1, 0.5); h.fillRect(124, 0, 8, C);
    for (const sx of [-1, 1]) { seam(c, h, [[128 + sx * 26, 168], [128 + sx * 44, 208]], { a: 0.7 }); seam(c, h, [[128 + sx * 64, 40], [128 + sx * 64, C]], { a: 0.32 }); patchPocket(c, h, 128 + (sx < 0 ? -56 : 26), 74, 30, 32); }
    seam(c, h, [[0, 52], [56, 46], [100, 40]], { a: 0.35, stitch: 0.8 }); seam(c, h, [[C, 52], [200, 46], [156, 40]], { a: 0.35, stitch: 0.8 }); hem(c, h, C - 3, 14);
  };
  P.puffer = (c, h, r) => {
    base(c, h, 0.9);
    const n = 7, s = C / n;
    for (let i = 0; i < n; i++) { const gr = h.createLinearGradient(0, i * s, 0, (i + 1) * s); gr.addColorStop(0, '#000'); gr.addColorStop(0.28, '#d8d8d8'); gr.addColorStop(0.7, '#d0d0d0'); gr.addColorStop(1, '#000'); h.fillStyle = gr; h.fillRect(0, i * s, C, s); const gc = c.createLinearGradient(0, i * s, 0, (i + 1) * s); gc.addColorStop(0, ga(0, 0.5)); gc.addColorStop(0.2, ga(1, 0.12)); gc.addColorStop(0.75, ga(0, 0.03)); gc.addColorStop(1, ga(0, 0.5)); c.fillStyle = gc; c.fillRect(0, i * s, C, s); for (let k = 0; k < 46; k++) { const x = r() * C, d = (r() < 0.5 ? 0 : 1) * s; line(h, [[x, i * s + d], [x + (r() - 0.5) * 12, i * s + s * (0.3 + r() * 0.4)]], 3, ga(r() < 0.5 ? 0 : 1, 0.28)); line(c, [[x, i * s + d], [x + (r() - 0.5) * 10, i * s + s * (0.35 + r() * 0.3)]], 2, ga(0, 0.1)); } }
    seam(c, h, [[128, 0], [128, C]], { a: 0.8 }); for (let y = 2; y < C; y += 4) { c.fillStyle = ga(1, 0.6); c.fillRect(126, y, 4, 2); }
  };
  P.coat = (c, h, r) => {
    base(c, h, 0.82); speck(c, C, C, 2600, r, 0, 1, 0.08); folds(c, h, C, C, r, 12, { amp: 0.36, wide: 22, len: 0.8 });
    const f = [[134, 0], [142, 60], [138, C]]; seam(c, h, f, { a: 0.6 });
    for (const sx of [-1, 1]) { const Lp = [[128 + sx * 16, 0], [128 + sx * 48, 30], [128 + sx * 40, 42], [128 + sx * 46, 50], [134, 92]]; h.fillStyle = ga(1, 0.4); h.beginPath(); h.moveTo(128, 0); Lp.forEach((p) => h.lineTo(p[0], p[1])); h.fill(); seam(c, h, Lp, { a: 0.5 }); seam(c, h, [[128 + sx * 40, 176], [128 + sx * 70, 170]], { a: 0.6 }); }
    for (let y = 104; y < 200; y += 32) { button(c, h, 128, y, 4.2, 0.25); button(c, h, 150, y, 4.2, 0.25); }
  };
  P.sleeve = (c, h, r) => { base(c, h, 0.88); weave(c, h, C, C, r, 0.05); folds(c, h, C, C, r, 16, { ang: 0.15, spread: 0.9, amp: 0.5, wide: 13, len: 0.4, y0: 0.42, y1: 0.66 }); folds(c, h, C, C, r, 8, { ang: 0.1, amp: 0.45, wide: 11, len: 0.35, y0: 0.82, y1: 0.95 }); folds(c, h, C, C, r, 7, { ang: 1.2, amp: 0.35, wide: 15 }); seam(c, h, [[4, 0], [4, C]], { a: 0.25 }); hem(c, h, C - 2, 12); };
  P.jeans = (c, h, r) => {
    base(c, h, 0.78); for (let i = 0; i < 2600; i++) { c.fillStyle = ga(r() < 0.55 ? 1 : 0, 0.07 + r() * 0.07); const x = r() * C, y = r() * C; c.fillRect(x, y, 1, 3 + r() * 5); }
    const fd = c.createRadialGradient(128, 70, 6, 128, 70, 70); fd.addColorStop(0, ga(1, 0.24)); fd.addColorStop(1, ga(1, 0)); c.fillStyle = fd; c.fillRect(40, 0, 176, 170);
    folds(c, h, C, C, r, 11, { ang: 0.1, spread: 0.7, amp: 0.5, wide: 12, len: 0.4, y0: 0.46, y1: 0.62 }); folds(c, h, C, C, r, 13, { ang: 0, spread: 0.5, amp: 0.55, wide: 12, len: 0.42, y0: 0.86, y1: 0.99 });
    folds(c, h, C, C, r, 6, { ang: 1.3, amp: 0.36, wide: 16, y0: 0.05, y1: 0.4 });
    seam(c, h, [[64, 0], [64, C]], { a: 0.4, stitch: 0.95 }); seam(c, h, [[192, 0], [192, C]], { a: 0.4, stitch: 0.95 }); seam(c, h, [[84, 2], [112, 24], [116, 2]], { a: 0.4, stitch: 0.95 }); patchPocket(c, h, 6, 18, 40, 36); patchPocket(c, h, 210, 18, 40, 36); hem(c, h, C - 2, 9);
  };
  P.chino = (c, h, r) => { base(c, h, 0.88); weave(c, h, C, C, r, 0.05); folds(c, h, C, C, r, 10, { ang: 0.1, spread: 0.7, amp: 0.44, wide: 14, len: 0.4, y0: 0.44, y1: 0.62 }); folds(c, h, C, C, r, 10, { ang: 0.05, amp: 0.48, wide: 13, len: 0.4, y0: 0.88, y1: 0.99 }); folds(c, h, C, C, r, 5, { ang: 1.35, amp: 0.3, wide: 18, y0: 0, y1: 0.4 }); line(h, [[128, 10], [128, C]], 4, ga(1, 0.4)); line(c, [[129, 10], [129, C]], 1.6, ga(0, 0.18)); seam(c, h, [[84, 0], [100, 30]], { a: 0.45 }); hem(c, h, C - 2, 8); };
  P.shoe = (c, h, r) => {                                 // y: heel (0) to toe (256), x: around, 128 = top of the foot
    base(c, h, 0.86); speck(c, C, C, 700, r, 0, 1, 0.08);
    for (let i = 0; i < 6; i++) { const y = 96 + i * 17; for (const sx of [-1, 1]) line(c, [[128 - sx * 18, y], [128 + sx * 16, y + 13]], 4.4, g(0.99)); line(h, [[110, y], [146, y + 13]], 5, ga(1, 0.7)); line(h, [[146, y], [110, y + 13]], 5, ga(1, 0.7)); line(c, [[108, y + 6], [148, y + 6]], 1.4, ga(0, 0.45)); }
    seam(c, h, [[104, 70], [104, 200], [80, 216], [40, 208]], { a: 0.4, stitch: 0.9 }); seam(c, h, [[152, 70], [152, 200], [176, 216], [216, 208]], { a: 0.4, stitch: 0.9 }); line(c, [[100, 212], [156, 212]], 1.6, ga(0, 0.5));
  };
  P.leather = (c, h, r) => { base(c, h, 0.8); for (let i = 0; i < 1500; i++) { const x = r() * C, y = r() * C; h.strokeStyle = ga(r() < 0.5 ? 0 : 1, 0.2); h.lineWidth = 1; h.beginPath(); h.arc(x, y, 1 + r() * 3, r() * 6, r() * 6 + 2); h.stroke(); } folds(c, h, C, C, r, 7, { amp: 0.4 }); };
  P.vest = (c, h, r) => {                                 // colour is baked: lime or orange comes from the vertex tint, strips stay bright
    base(c, h, 0.94); for (let y = 0; y < C; y += 3) for (let x = (y % 2) * 1.5; x < C; x += 3) { c.fillStyle = ga(0, 0.06); c.fillRect(x, y, 1, 1); } folds(c, h, C, C, r, 9, { amp: 0.36, wide: 18 });
    seam(c, h, [[128, 0], [128, C]], { a: 0.6 });
  };
  P.stripe = (c, h, r) => { base(c, h, 0.98); for (let y = 0; y < C; y += 6) for (let x = 0; x < C; x += 6) { c.fillStyle = ga(0, 0.05); c.fillRect(x, y, 5, 1); h.fillStyle = ga(1, 0.2); h.fillRect(x, y, 5, 5); } speck(c, C, C, 200, r, 0.4, 0.8, 0.1); };
  P.eye = (c, h) => {                                     // looking straight at -Z: white, iris, pupil, one catch light
    h.fillStyle = g(0.5); h.fillRect(0, 0, C, C); c.fillStyle = '#cfcac4'; c.fillRect(0, 0, C, C);
    const e = c.createRadialGradient(128, 128, 40, 128, 128, 128); e.addColorStop(0, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(40,20,16,0.55)'); c.fillStyle = e; c.fillRect(0, 0, C, C);
    c.fillStyle = '#23150d'; c.beginPath(); c.arc(128, 128, 58, 0, TAU); c.fill(); c.fillStyle = '#4b3120'; c.beginPath(); c.arc(128, 128, 50, 0, TAU); c.fill(); c.fillStyle = '#0b0706'; c.beginPath(); c.arc(128, 128, 26, 0, TAU); c.fill(); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(148, 104, 11, 0, TAU); c.fill();
  };
  P.plaid = (c, h, r) => { P.shirt(c, h, r); for (let i = 0; i < C; i += 32) { c.fillStyle = ga(0, 0.42); c.fillRect(i, 0, 13, C); c.fillRect(0, i, C, 13); c.fillStyle = ga(1, 0.3); c.fillRect(i + 21, 0, 2, C); c.fillRect(0, i + 21, C, 2); } };
  P.carton = (c, h, r) => { base(c, h, 0.86); for (let x = 0; x < C; x += 3) { h.fillStyle = ga(1, 0.12); h.fillRect(x, 0, 1, C); } speck(c, C, C, 900, r, 0, 1, 0.09); c.fillStyle = 'rgba(214,196,160,0.95)'; c.fillRect(112, 0, 32, C); line(c, [[112, 0], [112, C]], 1, ga(0, 0.3)); line(c, [[144, 0], [144, C]], 1, ga(0, 0.3)); line(c, [[0, 2], [C, 2]], 3, ga(0, 0.4)); line(c, [[0, 254], [C, 254]], 3, ga(0, 0.4)); };
  P.straw = (c, h, r) => { base(c, h, 0.6); for (let i = 0; i < 420; i++) { const x = r() * C; line(c, [[x, 0], [x + (r() - 0.5) * 14, C]], 1.6, ga(r(), 0.5)); line(h, [[x, 0], [x + (r() - 0.5) * 14, C]], 2, ga(r(), 0.6)); } };
  P.denimbib = (c, h, r) => { base(c, h, 0.8); for (let i = 0; i < 2600; i++) { c.fillStyle = ga(r() < 0.55 ? 1 : 0, 0.07 + r() * 0.07); c.fillRect(r() * C, r() * C, 1, 3 + r() * 5); } patchPocket(c, h, 76, 60, 104, 92); seam(c, h, [[128, 60], [128, 152]], { a: 0.3 }); seam(c, h, [[8, 8], [248, 8], [248, 250], [8, 250], [8, 8]], { a: 0.4, stitch: 0.95 }); for (const x of [40, 216]) button(c, h, x, 26, 9, 0.85); };
  P.pleat = (c, h, r) => { base(c, h, 0.84); for (let x = 0; x < C; x += 16) { const q = h.createLinearGradient(x, 0, x + 16, 0); q.addColorStop(0, '#000'); q.addColorStop(0.3, '#ddd'); q.addColorStop(1, '#777'); h.fillStyle = q; h.fillRect(x, 0, 16, C); c.fillStyle = ga(0, 0.22); c.fillRect(x, 0, 3, C); } speck(c, C, C, 600, r, 0, 1, 0.05); hem(c, h, C - 2, 6); };
  return P;
}

/** Faces: features only (the cell is multiplied by the skin colour). kind 0 plain, 1 beard, 2 soft, 3 older. */
function face(c, h, kind, r) {
  const w = C * 2, px = (x, z = 0.086) => unwarpU(0.5 - Math.atan2(x, z) / TAU) * w, py = (y) => (1 - (y - FACE_Y[0]) / (FACE_Y[1] - FACE_Y[0])) * C;
  c.fillStyle = g(0.96); c.fillRect(0, 0, w, C); h.fillStyle = g(0.5); h.fillRect(0, 0, w, C);
  for (let i = 0; i < 1400; i++) { c.fillStyle = ga(r() < 0.6 ? 0.3 : 1, 0.05); c.fillRect(r() * w, r() * C, 1.5, 1.5); }
  const blob = (x, y, rx, ry, col) => { c.save(); c.translate(px(x), py(y)); c.scale(rx, ry); const q = c.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, col); q.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); c.fillStyle = q; c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill(); c.restore(); };
  for (const s of [-1, 1]) {
    blob(s * 0.04, 1.622, 34, 22, `rgba(196,84,66,${kind === 2 ? 0.3 : 0.2})`);          // cheeks
    blob(s * 0.031, 1.658, 34, 17, 'rgba(70,34,30,0.34)');                                   // eye sockets
    blob(s * 0.031, 1.645, 26, 8, `rgba(80,40,40,${kind === 3 ? 0.4 : 0.2})`);
    blob(s * 0.0085, 1.6175, 7, 4, 'rgba(50,16,12,0.75)');                                    // nostrils
    // eyebrow: a tapered arc of short strokes
    const n = 46; for (let i = 0; i < n; i++) { const t = i / (n - 1), x = 0.0145 + t * 0.034, y = 1.6745 + Math.sin(t * 2.4 + 0.25) * 0.0045 - t * 0.0035 + (kind === 2 ? 0.0015 : 0), k = (1 - t * 0.62) * (kind === 1 || kind === 3 ? 6.4 : kind === 2 ? 3.6 : 5); c.strokeStyle = `rgba(28,18,14,${0.34 + r() * 0.3})`; c.lineWidth = 1.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(px(s * x), py(y) + k * 0.6); c.lineTo(px(s * (x + 0.0025)), py(y) - k * 0.7 + (r() - 0.5) * 2); c.stroke(); }
    // lash line, then a soft crease above it
    c.strokeStyle = 'rgba(20,10,8,0.8)'; c.lineWidth = kind === 2 ? 3 : 2; c.beginPath(); for (let i = 0; i <= 10; i++) { const t = i / 10, x = 0.0185 + t * 0.026, y = 1.6585 + Math.sin(t * Math.PI) * 0.0058; if (i) c.lineTo(px(s * x), py(y)); else c.moveTo(px(s * x), py(y)); } c.stroke();
    c.strokeStyle = 'rgba(60,28,22,0.32)'; c.lineWidth = 2; c.beginPath(); c.moveTo(px(s * 0.0155), py(1.618)); c.quadraticCurveTo(px(s * 0.03), py(1.604), px(s * 0.031), py(1.592)); if (kind === 3 || kind === 1) c.stroke();
    if (kind === 3) for (let i = 0; i < 3; i++) { c.strokeStyle = 'rgba(60,28,22,0.3)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(px(s * 0.047), py(1.656 + (i - 1) * 0.004)); c.lineTo(px(s * 0.057), py(1.656 + (i - 1) * 0.0075)); c.stroke(); }
  }
  if (kind === 3) for (let i = 0; i < 2; i++) { c.strokeStyle = 'rgba(60,28,22,0.22)'; c.lineWidth = 2; c.beginPath(); c.moveTo(px(-0.035), py(1.692 + i * 0.008)); c.quadraticCurveTo(px(0), py(1.695 + i * 0.008), px(0.035), py(1.692 + i * 0.008)); c.stroke(); }
  // mouth: two lips and the line between them, corners a little up
  const lip = kind === 2 ? 'rgba(150,40,44,0.62)' : 'rgba(140,58,50,0.42)', mw = kind === 2 ? 0.0225 : 0.0235, my = 1.5905;
  c.fillStyle = lip; c.beginPath(); c.moveTo(px(-mw), py(my + 0.001)); c.quadraticCurveTo(px(-0.009), py(my + 0.0085), px(0), py(my + 0.0055)); c.quadraticCurveTo(px(0.009), py(my + 0.0085), px(mw), py(my + 0.001)); c.quadraticCurveTo(px(0), py(my - 0.017), px(-mw), py(my + 0.001)); c.fill();
  c.strokeStyle = 'rgba(48,14,12,0.85)'; c.lineWidth = 2.2; c.lineCap = 'round'; c.beginPath(); c.moveTo(px(-mw), py(my + 0.002)); c.quadraticCurveTo(px(0), py(my - 0.0035), px(mw), py(my + 0.002)); c.stroke();
  blob(0, 1.579, 20, 6, 'rgba(60,24,18,0.34)');
  if (kind === 1) {                                         // short beard and moustache
    for (let i = 0; i < 5200; i++) {
      const a = (r() - 0.5) * 2.7, x = Math.sin(a) * 0.075, z = Math.cos(a) * 0.09, y = 1.52 + r() * 0.125, ax = Math.abs(a);
      const top = ax > 0.95 ? 1.645 : 1.578 + ax * 0.045, mous = Math.abs(x) < 0.03 && y > 1.598 && y < 1.6115, mouth = Math.abs(x) < 0.0225 && y > 1.581 && y < 1.5985;
      if ((y > top && !mous) || mouth) continue;
      const X = unwarpU(0.5 - Math.atan2(x, z) / TAU) * w, Y = py(y); c.strokeStyle = `rgba(26,17,13,${0.2 + r() * 0.36})`; c.lineWidth = 1.2; c.beginPath(); c.moveTo(X, Y); c.lineTo(X + (r() - 0.5) * 3, Y + 3 + r() * 3); c.stroke();
    }
  }
}

let shared = null;
/**
 * The atlas (built once): { map, normalMap, roughnessMap, uv(cell, u, v) -> [u, v], dispose }.
 * @param {number} [anisotropy]
 */
export function clothAtlas(anisotropy = 4) {
  if (shared) return shared;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const A = mk(), B = mk(), c = A.getContext('2d', { willReadFrequently: true }), h = B.getContext('2d', { willReadFrequently: true }), P = painters();
  let i = 0;
  for (const [name, [cx, cy, cw]] of Object.entries(LAYOUT)) {
    const r = mulberry32(977 + i++ * 131);
    for (const x of [c, h]) { x.save(); x.beginPath(); x.rect(cx * C, cy * C, cw * C, C); x.clip(); x.translate(cx * C, cy * C); }
    if (cw === 2) face(c, h, +name.slice(4), r); else (P[name] || P.plain)(c, h, r);
    c.restore(); h.restore();
  }
  // height -> tangent space normals
  const src = h.getImageData(0, 0, W, H).data, N = new Uint8Array(W * H * 4), K = 2.1 / 255;
  for (let y = 0; y < H; y++) {
    const cy0 = (y / C | 0) * C, yu = Math.max(cy0, y - 1) * W, yd = Math.min(cy0 + C - 1, y + 1) * W, row = y * W;
    for (let x = 0; x < W; x++) {
      const cx0 = (x / C | 0) * C, xl = Math.max(cx0, x - 1), xr = Math.min(cx0 + C - 1, x + 1);
      const dx = (src[(row + xl) * 4] - src[(row + xr) * 4]) * K, dy = (src[(yd + x) * 4] - src[(yu + x) * 4]) * K, l = 1 / Math.sqrt(dx * dx + dy * dy + 1), o = ((H - 1 - y) * W + x) * 4;
      N[o] = (dx * l * 0.5 + 0.5) * 255; N[o + 1] = (dy * l * 0.5 + 0.5) * 255; N[o + 2] = (l * 0.5 + 0.5) * 255; N[o + 3] = 255;
    }
  }
  const map = new THREE.CanvasTexture(A); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = anisotropy;
  const normalMap = new THREE.DataTexture(N, W, H, THREE.RGBAFormat); normalMap.magFilter = THREE.LinearFilter; normalMap.minFilter = THREE.LinearMipmapLinearFilter; normalMap.generateMipmaps = true; normalMap.anisotropy = anisotropy; normalMap.needsUpdate = true;
  const R = new Uint8Array(8 * 4 * 4); for (const [name, [cx, cy, cw]] of Object.entries(LAYOUT)) for (let k = 0; k < cw; k++) { const o = ((3 - cy) * 8 + cx + k) * 4, v = (ROUGH[name] ?? 0.86) * 255; R[o] = R[o + 1] = R[o + 2] = v; R[o + 3] = 255; }
  const roughnessMap = new THREE.DataTexture(R, 8, 4, THREE.RGBAFormat); roughnessMap.needsUpdate = true;
  const PAD = 3 / C;
  shared = {
    map, normalMap, roughnessMap, canvas: A,
    /** Atlas coordinates of (u, v) inside a cell; v = 0 is the top of the cell (neck / crown end). */
    uv(cell, u, v, out) {
      const L = LAYOUT[cell] || LAYOUT.plain, pu = PAD / L[2], a = pu + Math.min(1, Math.max(0, u)) * (1 - 2 * pu), b = PAD + Math.min(1, Math.max(0, v)) * (1 - 2 * PAD);
      out[0] = ((L[0] + a * L[2]) * C) / W; out[1] = 1 - ((L[1] + b) * C) / H; return out;
    },
    dispose() { map.dispose(); normalMap.dispose(); roughnessMap.dispose(); shared = null; },
  };
  return shared;
}
