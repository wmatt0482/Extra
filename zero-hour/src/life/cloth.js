// LIFE cloth atlas: one procedural texture set shared by every resident, so a person is one draw call.
// Each cell is painted twice, as a light-grey detail map (multiplied by the garment's vertex colour) and as a
// height map that becomes the normal map: folds, seams, zips, buttons, knit, denim, hair strands, faces.
// 2048 x 1280, cells of 256 px; faces are 512 x 512. A third, smaller canvas holds the roughness.
import * as THREE from 'three';
import { mulberry32 } from '../core/util.js';
import { turnAt, MOUTH_Y, NOSE_Y, EYE } from './headform.js';

const W = 2048, H = 1280, QS = 4, C = 256, TAU = Math.PI * 2;
/** Cell name -> [column, row, width, height in cells]. */
const LAYOUT = {
  face0: [0, 0, 2, 2], face1: [2, 0, 2, 2], face2: [4, 0, 2, 2], face3: [6, 0, 2, 2],
  skin: [0, 2, 1, 1], hair: [1, 2, 1, 1], curl: [2, 2, 1, 1], knit: [3, 2, 1, 1], tee: [4, 2, 1, 1], shirt: [5, 2, 1, 1], hoodie: [6, 2, 1, 1], jacket: [7, 2, 1, 1],
  puffer: [0, 3, 1, 1], coat: [1, 3, 1, 1], sleeve: [2, 3, 1, 1], jeans: [3, 3, 1, 1], chino: [4, 3, 1, 1], shoe: [5, 3, 1, 1], leather: [6, 3, 1, 1], vest: [7, 3, 1, 1],
  plain: [0, 4, 1, 1], eye: [1, 4, 1, 1], plaid: [2, 4, 1, 1], carton: [3, 4, 1, 1], straw: [4, 4, 1, 1], denimbib: [5, 4, 1, 1], pleat: [6, 4, 1, 1], stripe: [7, 4, 1, 1],
};
const ROUGH = { face0: 0.56, face1: 0.56, face2: 0.54, face3: 0.6, skin: 0.58, hair: 0.64, curl: 0.8, eye: 0.12, shoe: 0.55, leather: 0.5, puffer: 0.6, plain: 0.5, vest: 0.7, carton: 0.9 };

/**
 * Head columns are packed towards the face. warpU maps texture position s (0..1, 0.5 = nose) to the turn around
 * the head (0..1); unwarpU is its inverse.
 */
export const warpU = (s) => { const t = 2 * s - 1, a = Math.abs(t); return 0.5 + (Math.sign(t) * (0.34 * a + 0.66 * a * a * a)) / 2; };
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
  P.skin = (c, h, r) => { base(c, h, 0.95); for (let i = 0; i < 26; i++) { const x = r() * C, y = r() * C, q = 14 + r() * 34, e = c.createRadialGradient(x, y, 0, x, y, q); e.addColorStop(0, r() < 0.5 ? 'rgba(196,96,70,0.10)' : 'rgba(255,236,206,0.10)'); e.addColorStop(1, 'rgba(200,120,90,0)'); c.fillStyle = e; c.fillRect(0, 0, C, C); } speck(c, C, C, 900, r, 0.4, 0.9, 0.05); speck(h, C, C, 5200, r, 0.36, 0.62, 0.28); };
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
    for (const sx of [-1, 1]) { const Lp = [[128 + sx * 27, 0], [128 + sx * 33, 26], [128 + sx * 24, 31], [128 + sx * 35, 37], [128 + sx * 30, 58], [128 + sx * 11, 100]]; c.fillStyle = ga(1, 0.16); c.beginPath(); c.moveTo(128, 0); Lp.forEach((q) => c.lineTo(q[0], q[1])); c.fill(); line(c, Lp.slice(1).map((q) => [q[0] + sx * 2.5, q[1] + 2.5]), 5, ga(0, 0.13)); h.fillStyle = ga(1, 0.4); h.beginPath(); h.moveTo(128, 0); Lp.forEach((p) => h.lineTo(p[0], p[1])); h.fill(); seam(c, h, Lp, { a: 0.34 }); seam(c, h, [[128 + sx * 40, 176], [128 + sx * 70, 170]], { a: 0.6 }); }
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
  P.eye = (c, h, r) => {                                  // looking straight at -Z: white, iris with fibres, pupil
    h.fillStyle = g(0.5); h.fillRect(0, 0, C, C); c.fillStyle = '#c4bab1'; c.fillRect(0, 0, C, C);
    const e = c.createRadialGradient(128, 128, 44, 128, 128, 128); e.addColorStop(0, 'rgba(120,70,60,0)'); e.addColorStop(0.6, 'rgba(120,60,50,0.16)'); e.addColorStop(1, 'rgba(60,24,20,0.6)'); c.fillStyle = e; c.fillRect(0, 0, C, C);
    const I = c.createRadialGradient(128, 128, 20, 128, 128, 64); I.addColorStop(0, '#2a170c'); I.addColorStop(0.45, '#6d4526'); I.addColorStop(0.78, '#55341d'); I.addColorStop(0.92, '#24150d'); I.addColorStop(1, 'rgba(36,21,13,0)'); c.fillStyle = I; c.beginPath(); c.arc(128, 128, 64, 0, TAU); c.fill();
    for (let i = 0; i < 70; i++) { const a = r() * TAU, q = 28 + r() * 8, z = 44 + r() * 12; line(c, [[128 + Math.cos(a) * q, 128 + Math.sin(a) * q], [128 + Math.cos(a) * z, 128 + Math.sin(a) * z]], 1.4, r() < 0.5 ? 'rgba(170,120,70,0.35)' : 'rgba(24,12,6,0.4)'); }
    c.fillStyle = '#070505'; c.beginPath(); c.arc(128, 128, 25, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.arc(146, 104, 8, 0, TAU); c.fill();
  };
  P.plaid = (c, h, r) => { P.shirt(c, h, r); for (let i = 0; i < C; i += 32) { c.fillStyle = ga(0, 0.42); c.fillRect(i, 0, 13, C); c.fillRect(0, i, C, 13); c.fillStyle = ga(1, 0.3); c.fillRect(i + 21, 0, 2, C); c.fillRect(0, i + 21, C, 2); } };
  P.carton = (c, h, r) => { base(c, h, 0.86); for (let x = 0; x < C; x += 3) { h.fillStyle = ga(1, 0.12); h.fillRect(x, 0, 1, C); } speck(c, C, C, 900, r, 0, 1, 0.09); c.fillStyle = 'rgba(214,196,160,0.95)'; c.fillRect(112, 0, 32, C); line(c, [[112, 0], [112, C]], 1, ga(0, 0.3)); line(c, [[144, 0], [144, C]], 1, ga(0, 0.3)); line(c, [[0, 2], [C, 2]], 3, ga(0, 0.4)); line(c, [[0, 254], [C, 254]], 3, ga(0, 0.4)); };
  P.straw = (c, h, r) => { base(c, h, 0.6); for (let i = 0; i < 420; i++) { const x = r() * C; line(c, [[x, 0], [x + (r() - 0.5) * 14, C]], 1.6, ga(r(), 0.5)); line(h, [[x, 0], [x + (r() - 0.5) * 14, C]], 2, ga(r(), 0.6)); } };
  P.denimbib = (c, h, r) => { base(c, h, 0.8); for (let i = 0; i < 2600; i++) { c.fillStyle = ga(r() < 0.55 ? 1 : 0, 0.07 + r() * 0.07); c.fillRect(r() * C, r() * C, 1, 3 + r() * 5); } patchPocket(c, h, 76, 60, 104, 92); seam(c, h, [[128, 60], [128, 152]], { a: 0.3 }); seam(c, h, [[8, 8], [248, 8], [248, 250], [8, 250], [8, 8]], { a: 0.4, stitch: 0.95 }); for (const x of [40, 216]) button(c, h, x, 26, 9, 0.85); };
  P.pleat = (c, h, r) => { base(c, h, 0.84); for (let x = 0; x < C; x += 16) { const q = h.createLinearGradient(x, 0, x + 16, 0); q.addColorStop(0, '#000'); q.addColorStop(0.3, '#ddd'); q.addColorStop(1, '#777'); h.fillStyle = q; h.fillRect(x, 0, 16, C); c.fillStyle = ga(0, 0.22); c.fillRect(x, 0, 3, C); } speck(c, C, C, 600, r, 0, 1, 0.05); hem(c, h, C - 2, 6); };
  return P;
}

/** Faces: features only (the cell is multiplied by the skin colour). kind 0 plain, 1 beard, 2 soft, 3 older. q: roughness canvas. */
function face(c, h, q, kind, r) {
  const w = C * 2, ht = C * 2, px = (x, y = 1.62) => unwarpU(turnAt(x, y)) * w, py = (y) => (1 - (y - FACE_Y[0]) / (FACE_Y[1] - FACE_Y[0])) * ht, U = ht / (FACE_Y[1] - FACE_Y[0]);
  c.fillStyle = g(0.95); c.fillRect(0, 0, w, ht); h.fillStyle = g(0.5); h.fillRect(0, 0, w, ht);
  // blob: soft spot at (x, y) with half sizes in metres
  const blob = (k, x, y, rx, ry, col) => { const X = px(x, y), sx = Math.abs(px(x + 0.002, y) - px(x - 0.002, y)) / 0.004; k.save(); k.translate(X, py(y)); k.scale(rx * sx, ry * U); const e = k.createRadialGradient(0, 0, 0, 0, 0, 1); e.addColorStop(0, col); e.addColorStop(0.5, col.replace(/([\d.]+)\)$/, (m, v) => (v * 0.55).toFixed(3) + ')')); e.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); k.fillStyle = e; k.beginPath(); k.arc(0, 0, 1, 0, TAU); k.fill(); k.restore(); };
  const stroke = (k, P, lw, col) => { k.strokeStyle = col; k.lineWidth = lw; k.lineCap = 'round'; k.lineJoin = 'round'; k.beginPath(); P.forEach((p, i) => (i ? k.lineTo(px(p[0], p[1]), py(p[1])) : k.moveTo(px(p[0], p[1]), py(p[1])))); k.stroke(); };
  // complexion: warmer in the middle of the face, cooler round the jaw, uneven everywhere
  for (let i = 0; i < 60; i++) blob(c, (r() - 0.5) * 0.13, 1.53 + r() * 0.2, 0.008 + r() * 0.02, 0.008 + r() * 0.018, r() < 0.5 ? 'rgba(190,92,70,0.07)' : 'rgba(255,238,210,0.08)');
  blob(c, 0, 1.615, 0.013, 0.012, 'rgba(188,70,54,0.20)'); blob(c, 0, 1.70, 0.05, 0.022, 'rgba(255,236,206,0.14)');
  for (let i = 0; i < 9000; i++) { const x = r() * w, y = r() * ht; h.fillStyle = ga(r() < 0.6 ? 0.30 : 0.72, 0.10 + r() * 0.12); h.fillRect(x, y, 1.6, 1.6); if (i % 4 === 0) { c.fillStyle = ga(r() < 0.6 ? 0.3 : 1, 0.05); c.fillRect(x, y, 1.6, 1.6); } }
  for (let i = 0; i < (kind === 3 ? 26 : 9); i++) blob(c, (r() - 0.5) * 0.11, 1.60 + r() * 0.1, 0.0011 + r() * 0.0009, 0.0011 + r() * 0.0009, 'rgba(90,44,30,0.5)');
  q.fillStyle = g(ROUGH['face' + kind]); q.fillRect(0, 0, w, ht); blob(q, 0, 1.70, 0.045, 0.02, 'rgba(96,96,96,0.55)'); blob(q, 0, 1.63, 0.009, 0.03, 'rgba(84,84,84,0.7)'); blob(q, 0, 1.546, 0.016, 0.009, 'rgba(100,100,100,0.5)');
  for (const s of [-1, 1]) {
    blob(c, s * 0.043, 1.619, 0.021, 0.016, `rgba(200,74,58,${kind === 2 ? 0.20 : 0.18})`); blob(q, s * 0.043, 1.632, 0.014, 0.008, 'rgba(100,100,100,0.5)');            // cheeks
    blob(c, s * EYE[0], EYE[1] + 0.004, 0.022, 0.014, 'rgba(84,40,36,0.34)'); blob(c, s * 0.0185, 1.659, 0.007, 0.011, 'rgba(60,26,24,0.36)');                     // sockets
    blob(c, s * 0.030, 1.6405, 0.016, 0.005, `rgba(90,44,48,${kind === 3 ? 0.42 : 0.2})`); if (kind === 3) { stroke(c, [[s * 0.018, 1.6425], [s * 0.028, 1.6375], [s * 0.041, 1.6400]], 2, 'rgba(70,32,28,0.30)'); stroke(h, [[s * 0.018, 1.6425], [s * 0.028, 1.6375], [s * 0.041, 1.6400]], 4, ga(0, 0.4)); }
    blob(c, s * 0.0068, NOSE_Y + 0.0012, 0.0048, 0.0028, 'rgba(38,10,8,0.95)'); blob(c, s * 0.0165, 1.611, 0.0035, 0.008, 'rgba(90,40,32,0.42)');                 // nostrils, crease of the wing
    blob(c, s * 0.060, 1.585, 0.018, 0.03, 'rgba(110,64,52,0.22)');
    // brow: short hairs, dense in the middle, fanning out towards the temple
    const n = kind === 2 ? 74 : 110, thick = kind === 2 ? 0.0030 : kind === 0 ? 0.0044 : 0.0052;
    for (let i = 0; i < n; i++) { const t = r(), x = 0.0135 + t * 0.036, arch = 1.6735 + 0.0062 * Math.sin(Math.min(1, t * 1.25) * 2.2) - 0.0040 * t * t + (kind === 2 ? 0.0018 : 0), y = arch + (r() - 0.5) * thick * (1 - t * 0.65), dx = 0.0022 + t * 0.0022, dy = 0.0030 * (1 - t * 1.25) * (0.6 + r() * 0.7), col = `rgba(30,19,15,${0.38 + r() * 0.34})`; stroke(c, [[s * x, y], [s * (x + dx), y + dy]], 1.7, col); stroke(h, [[s * x, y], [s * (x + dx), y + dy]], 1.6, ga(1, 0.35)); }
    // crease of the upper lid, fold from the nose to the mouth
    const fold = [[s * 0.0175, 1.6085], [s * 0.0235, 1.600], [s * 0.0285, 1.590], [s * 0.0300, 1.581]], fa = kind === 3 ? 0.42 : kind === 1 ? 0.24 : 0.13; stroke(c, fold, 5, `rgba(80,36,30,${fa * 0.5})`); stroke(c, fold, 2.4, `rgba(70,30,26,${fa})`); stroke(h, fold, 6, ga(0, fa * 0.9));
    if (kind === 3) for (let i = 0; i < 3; i++) { const l = [[s * 0.0465, 1.655 + (i - 1) * 0.0035], [s * 0.0555, 1.656 + (i - 1) * 0.0075]]; stroke(c, l, 1.6, 'rgba(70,32,28,0.32)'); stroke(h, l, 3, ga(0, 0.45)); }
  }
  if (kind === 3) for (let i = 0; i < 3; i++) { const y = 1.694 + i * 0.0075, l = [[-0.036, y - 0.002], [-0.015, y + 0.001], [0.004, y], [0.036, y - 0.002]]; stroke(c, l, 2.2, 'rgba(70,32,28,0.20)'); stroke(h, l, 4, ga(0, 0.36)); }
  // groove under the nose
  for (const s of [-1, 1]) stroke(h, [[s * 0.0042, 1.6025], [s * 0.0050, 1.5935]], 4, ga(1, 0.4)); blob(c, 0, 1.598, 0.0035, 0.005, 'rgba(90,40,34,0.2)');
  // lips: upper a little darker, the line between them, a shine on the lower one
  const my = MOUTH_Y, mw = kind === 2 ? 0.0238 : 0.0250, up = kind === 2 ? 'rgba(148,48,50,0.58)' : 'rgba(136,58,52,0.40)', lo = kind === 2 ? 'rgba(170,62,60,0.50)' : 'rgba(156,74,64,0.32)';
  const shape = (k, P, col) => { k.fillStyle = col; k.beginPath(); P.forEach((p, i) => (i ? k.lineTo(px(p[0], p[1]), py(p[1])) : k.moveTo(px(p[0], p[1]), py(p[1])))); k.fill(); }, N = 22, top = [], bot = [], mid = [];
  for (let i = 0; i <= N; i++) { const t = (i / N) * 2 - 1, a = Math.abs(t), m = my + 0.0011 * a * a * a + 0.0004 * Math.cos(t * 9) * (1 - a); mid.push([t * mw, m]); top.push([t * mw, m + 0.0082 * Math.pow(1 - a, 0.75) * (1 - 0.24 * gs2(t, 0.11))]); bot.push([t * mw, m - 0.0098 * Math.pow(1 - a * a, 0.8)]); }
  shape(c, [...mid, ...top.slice().reverse()], up); shape(c, [...mid, ...bot.slice().reverse()], lo); shape(q, [...bot, ...top.slice().reverse()], g(0.40)); for (let i = 0; i < 34; i++) { const x = (r() - 0.5) * mw * 1.7; stroke(h, [[x, my + 0.0055], [x * 1.04, my - 0.0075]], 1.3, ga(r() < 0.5 ? 0 : 1, 0.22)); }
  stroke(c, mid, 4.6, 'rgba(60,18,16,0.50)'); stroke(c, mid.slice(1, -1), 2.6, 'rgba(26,6,6,0.92)'); stroke(h, mid, 4, ga(0, 0.8)); for (const s of [-1, 1]) blob(c, s * mw, my + 0.001, 0.004, 0.0035, 'rgba(70,28,24,0.42)');
  blob(c, 0, 1.5668, 0.015, 0.0042, 'rgba(76,34,28,0.30)');
  if (kind === 1 || kind === 0) {                             // short beard and moustache; plain faces get a shadow of stubble
    const full = kind === 1; for (let i = 0; i < (full ? 15000 : 5200); i++) {
      const u = r() * w, a = Math.abs(warpU(u / w) - 0.5) * TAU, y = 1.522 + r() * 0.125, x = 0.068 * Math.sin(a), line0 = a > 1.0 ? 1.646 - Math.max(0, a - 1.55) * 0.2 : 1.572 + Math.pow(a, 2.2) * 0.058, mous = x < 0.030 && y > 1.5915 && y < 1.6035 - x * 0.12;
      if (a > 1.72 || (y > line0 + r() * 0.006 && !mous) || (x < mw + 0.002 && y > 1.5735 && y < 1.5905)) continue; const edge = ss2(1.72, 1.45, a);
      c.strokeStyle = `rgba(28,19,15,${(full ? 0.20 + r() * 0.34 : 0.05 + r() * 0.09) * edge})`; c.lineWidth = full ? 1.6 : 1.4; const X = u, Y = py(y), e = (r() - 0.5) * 3, l = full ? 4 + r() * 5 : 2; c.beginPath(); c.moveTo(X, Y); c.lineTo(X + e, Y + l); c.stroke(); if (full) { h.strokeStyle = ga(r(), 0.4); h.lineWidth = 1.6; h.beginPath(); h.moveTo(X, Y); h.lineTo(X + e, Y + l); h.stroke(); }
    }
    if (full) for (const s of [-1, 1]) { blob(q, s * 0.03, 1.555, 0.03, 0.03, 'rgba(210,210,210,0.6)'); }
  }
}
const gs2 = (x, s) => Math.exp(-(x * x) / (2 * s * s)), ss2 = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

let shared = null;
/**
 * The atlas (built once): { map, normalMap, roughnessMap, uv(cell, u, v) -> [u, v], dispose }.
 * @param {number} [anisotropy]
 */
export function clothAtlas(anisotropy = 4) {
  if (shared) return shared;
  const mk = (k = 1) => { const c = document.createElement('canvas'); c.width = W / k; c.height = H / k; return c; };
  const A = mk(), B = mk(), Q = mk(QS), q = Q.getContext('2d'), c = A.getContext('2d', { willReadFrequently: true }), h = B.getContext('2d', { willReadFrequently: true }), P = painters();
  let i = 0;
  for (const [name, [cx, cy, cw, ch]] of Object.entries(LAYOUT)) {
    const r = mulberry32(977 + i++ * 131);
    for (const x of [c, h, q]) { x.save(); if (x === q) x.scale(1 / QS, 1 / QS); x.beginPath(); x.rect(cx * C, cy * C, cw * C, ch * C); x.clip(); x.translate(cx * C, cy * C); }
    q.fillStyle = g(ROUGH[name] ?? 0.86); q.fillRect(0, 0, cw * C, ch * C);
    if (cw === 2) face(c, h, q, +name.slice(4), r); else (P[name] || P.plain)(c, h, r);
    c.restore(); h.restore(); q.restore();
  }
  // height -> tangent space normals
  const src = h.getImageData(0, 0, W, H).data, N = new Uint8Array(W * H * 4), K = 2.1 / 255;
  for (const [cx, cy, cw, ch] of Object.values(LAYOUT)) {     // cell by cell, so that neighbours do not bleed into each other
    const X0 = cx * C, X1 = X0 + cw * C - 1, Y0 = cy * C, Y1 = Y0 + ch * C - 1;
    for (let y = Y0; y <= Y1; y++) {
      const yu = Math.max(Y0, y - 1) * W, yd = Math.min(Y1, y + 1) * W, row = y * W;
      for (let x = X0; x <= X1; x++) {
        const xl = Math.max(X0, x - 1), xr = Math.min(X1, x + 1), dx = (src[(row + xl) * 4] - src[(row + xr) * 4]) * K, dy = (src[(yd + x) * 4] - src[(yu + x) * 4]) * K, l = 1 / Math.sqrt(dx * dx + dy * dy + 1), o = ((H - 1 - y) * W + x) * 4;
        N[o] = (dx * l * 0.5 + 0.5) * 255; N[o + 1] = (dy * l * 0.5 + 0.5) * 255; N[o + 2] = (l * 0.5 + 0.5) * 255; N[o + 3] = 255;
      }
    }
  }
  const map = new THREE.CanvasTexture(A); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = anisotropy;
  const normalMap = new THREE.DataTexture(N, W, H, THREE.RGBAFormat); normalMap.magFilter = THREE.LinearFilter; normalMap.minFilter = THREE.LinearMipmapLinearFilter; normalMap.generateMipmaps = true; normalMap.anisotropy = anisotropy; normalMap.needsUpdate = true;
  const roughnessMap = new THREE.CanvasTexture(Q); roughnessMap.colorSpace = THREE.NoColorSpace;
  const PAD = 3 / C;
  shared = {
    map, normalMap, roughnessMap, canvas: A,
    /** Atlas coordinates of (u, v) inside a cell; v = 0 is the top of the cell (neck / crown end). */
    uv(cell, u, v, out) {
      const L = LAYOUT[cell] || LAYOUT.plain, pu = PAD / L[2], pv = PAD / L[3], a = pu + Math.min(1, Math.max(0, u)) * (1 - 2 * pu), b = pv + Math.min(1, Math.max(0, v)) * (1 - 2 * pv);
      out[0] = ((L[0] + a * L[2]) * C) / W; out[1] = 1 - ((L[1] + b * L[3]) * C) / H; return out;
    },
    dispose() { map.dispose(); normalMap.dispose(); roughnessMap.dispose(); shared = null; },
  };
  return shared;
}
