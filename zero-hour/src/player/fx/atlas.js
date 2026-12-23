// Procedural sprite sheets for the VFX batches. Everything is painted on canvases at load, so the effects
// need no downloads: a 4x4 particle atlas (white shapes, alpha = coverage) and a 2x2 decal atlas.
import * as THREE from 'three';
import { mulberry32 } from '../../core/util.js';

export const FRAME = { glow: 0, core: 1, streak: 2, smokeA: 3, smokeB: 4, ring: 5, star: 6, chunk: 7, shard: 8, burst: 9, wisp: 10, dot: 11, cross: 12, hex: 13, flare: 14, puff: 15 };
export const DECAL = { scorch: 0, burn: 1, crack: 2, chip: 3 };
const CELL = 128;

function radial(x, cx, cy, r, stops) {
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
  for (const [t, a] of stops) g.addColorStop(t, `rgba(255,255,255,${a})`);
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
}
function cell(x, i, fn) {
  const cx = (i % 4) * CELL, cy = Math.floor(i / 4) * CELL;
  x.save(); x.beginPath(); x.rect(cx, cy, CELL, CELL); x.clip(); x.translate(cx + CELL / 2, cy + CELL / 2);
  fn(x, CELL * 0.46); x.restore();
}

/** 512x512 particle atlas. Frames are indexed by FRAME. */
export function makeParticleAtlas() {
  const c = document.createElement('canvas'); c.width = c.height = CELL * 4;
  const x = c.getContext('2d'), rnd = mulberry32(7741);
  cell(x, FRAME.glow, (x, r) => radial(x, 0, 0, r, [[0, 1], [0.2, 0.62], [0.45, 0.24], [0.72, 0.06], [1, 0]]));
  cell(x, FRAME.core, (x, r) => radial(x, 0, 0, r, [[0, 1], [0.1, 1], [0.22, 0.5], [0.45, 0.14], [0.75, 0.03], [1, 0]]));
  cell(x, FRAME.streak, (x, r) => { x.scale(1, 0.13); radial(x, 0, 0, r, [[0, 1], [0.35, 0.8], [0.7, 0.3], [1, 0]]); });
  const smoke = (seed) => (x, r) => {
    const q = mulberry32(seed);
    for (let i = 0; i < 26; i++) { const a = q() * 6.283, d = q() * r * 0.5, s = r * (0.22 + q() * 0.3); radial(x, Math.cos(a) * d, Math.sin(a) * d, s, [[0, 0.2], [0.5, 0.1], [1, 0]]); }
    x.globalCompositeOperation = 'destination-in'; radial(x, 0, 0, r, [[0, 1], [0.6, 0.95], [1, 0]]); x.globalCompositeOperation = 'source-over';
  };
  cell(x, FRAME.smokeA, smoke(11)); cell(x, FRAME.smokeB, smoke(29));
  cell(x, FRAME.ring, (x, r) => {
    x.shadowColor = '#fff'; x.shadowBlur = 9; x.strokeStyle = 'rgba(255,255,255,0.95)'; x.lineWidth = r * 0.07;
    x.beginPath(); x.arc(0, 0, r * 0.8, 0, Math.PI * 2); x.stroke(); x.shadowBlur = 0;
    x.strokeStyle = 'rgba(255,255,255,0.22)'; x.lineWidth = r * 0.2; x.beginPath(); x.arc(0, 0, r * 0.7, 0, Math.PI * 2); x.stroke();
  });
  const spikes = (n, jitter, core) => (x, r) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (rnd() - 0.5) * jitter, len = r * (0.55 + rnd() * 0.45 * (jitter > 0 ? 1 : 0) + (jitter > 0 ? 0 : 0.45)), w = r * (jitter > 0 ? 0.1 + rnd() * 0.08 : 0.045);
      x.save(); x.rotate(a);
      const g = x.createLinearGradient(0, 0, len, 0); g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.5, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.beginPath(); x.moveTo(0, -w); x.quadraticCurveTo(len * 0.4, -w * 0.5, len, 0); x.quadraticCurveTo(len * 0.4, w * 0.5, 0, w); x.fill(); x.restore();
    }
    radial(x, 0, 0, r * core, [[0, 1], [0.35, 0.75], [1, 0]]);
  };
  cell(x, FRAME.star, spikes(4, 0, 0.34));
  cell(x, FRAME.burst, spikes(9, 0.5, 0.42));
  cell(x, FRAME.chunk, (x, r) => {
    const n = 7, pts = []; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, d = r * (0.5 + rnd() * 0.4); pts.push([Math.cos(a) * d, Math.sin(a) * d]); }
    x.fillStyle = '#d9d9d9'; x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); x.fill();
    x.fillStyle = 'rgba(70,70,70,0.75)'; x.beginPath(); x.moveTo(pts[2][0], pts[2][1]); x.lineTo(pts[3][0], pts[3][1]); x.lineTo(pts[4][0], pts[4][1]); x.lineTo(0, r * 0.1); x.closePath(); x.fill();
    x.fillStyle = 'rgba(255,255,255,0.55)'; x.beginPath(); x.moveTo(pts[5][0], pts[5][1]); x.lineTo(pts[6][0], pts[6][1]); x.lineTo(0, -r * 0.05); x.closePath(); x.fill();
  });
  cell(x, FRAME.shard, (x, r) => {
    x.fillStyle = 'rgba(255,255,255,0.9)'; x.beginPath(); x.moveTo(-r * 0.7, r * 0.25); x.lineTo(r * 0.8, -r * 0.05); x.lineTo(-r * 0.2, -r * 0.4); x.closePath(); x.fill();
    x.fillStyle = 'rgba(150,170,180,0.6)'; x.beginPath(); x.moveTo(-r * 0.7, r * 0.25); x.lineTo(r * 0.8, -r * 0.05); x.lineTo(0, r * 0.02); x.closePath(); x.fill();
  });
  cell(x, FRAME.wisp, (x, r) => { x.scale(1, 0.45); smoke(53)(x, r); });
  cell(x, FRAME.dot, (x, r) => radial(x, 0, 0, r * 0.6, [[0, 1], [0.7, 1], [1, 0]]));
  cell(x, FRAME.cross, (x, r) => {
    for (let i = 0; i < 4; i++) { x.save(); x.rotate((i * Math.PI) / 4); x.scale(1, i % 2 ? 0.035 : 0.06); radial(x, 0, 0, r * (i % 2 ? 0.7 : 1), [[0, 1], [0.5, 0.6], [1, 0]]); x.restore(); }
    radial(x, 0, 0, r * 0.2, [[0, 1], [1, 0]]);
  });
  cell(x, FRAME.hex, (x, r) => {
    x.strokeStyle = 'rgba(255,255,255,0.9)'; x.lineWidth = 2.2; const s = r * 0.21;
    for (let q = -3; q <= 3; q++) for (let p = -3; p <= 3; p++) {
      const hx = s * 1.5 * q, hy = s * Math.sqrt(3) * (p + q / 2), d = Math.hypot(hx, hy);
      if (d > r * 0.78) continue;
      x.globalAlpha = Math.max(0, 1 - d / (r * 0.8)); x.beginPath();
      for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283; const vx = hx + Math.cos(a) * s * 0.92, vy = hy + Math.sin(a) * s * 0.92; k ? x.lineTo(vx, vy) : x.moveTo(vx, vy); }
      x.closePath(); x.stroke();
    }
    x.globalAlpha = 1; radial(x, 0, 0, r * 0.5, [[0, 0.5], [1, 0]]);
  });
  cell(x, FRAME.flare, (x, r) => { x.save(); x.scale(1, 0.07); radial(x, 0, 0, r, [[0, 1], [0.3, 0.7], [1, 0]]); x.restore(); radial(x, 0, 0, r * 0.3, [[0, 1], [0.4, 0.5], [1, 0]]); });
  cell(x, FRAME.puff, (x, r) => radial(x, 0, 0, r, [[0, 0.75], [0.5, 0.5], [0.8, 0.18], [1, 0]]));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace; t.anisotropy = 2; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

/** 512x512 decal atlas (2x2), indexed by DECAL. RGB is the mark's colour, alpha its coverage. */
export function makeDecalAtlas() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S * 2;
  const x = c.getContext('2d'), rnd = mulberry32(90210);
  const at = (i, fn) => { x.save(); x.beginPath(); x.rect((i % 2) * S, Math.floor(i / 2) * S, S, S); x.clip(); x.translate((i % 2) * S + S / 2, Math.floor(i / 2) * S + S / 2); fn(S * 0.47); x.restore(); };
  const blob = (cx, cy, r, rgb, a) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.55, `rgba(${rgb},${a * 0.55})`); g.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 6.283); x.fill(); };
  at(DECAL.scorch, (r) => {
    for (let i = 0; i < 46; i++) { const a = rnd() * 6.283, d = Math.pow(rnd(), 0.8) * r * 0.5; blob(Math.cos(a) * d, Math.sin(a) * d, r * (0.14 + rnd() * 0.26), '12,11,10', 0.3); }
    for (let i = 0; i < 16; i++) { const a = rnd() * 6.283, len = r * (0.5 + rnd() * 0.45); x.save(); x.rotate(a); x.scale(1, 0.09 + rnd() * 0.08); blob(len * 0.5, 0, len * 0.55, '14,12,11', 0.5); x.restore(); }
    blob(0, 0, r * 0.3, '4,4,4', 0.85);
  });
  at(DECAL.burn, (r) => {
    blob(0, 0, r * 0.95, '60,52,46', 0.28);
    for (let i = 0; i < 20; i++) { const a = rnd() * 6.283, d = rnd() * r * 0.3; blob(Math.cos(a) * d, Math.sin(a) * d, r * (0.15 + rnd() * 0.2), '10,9,9', 0.42); }
    x.strokeStyle = 'rgba(6,6,6,0.9)'; x.lineWidth = r * 0.05; x.beginPath();
    for (let i = 0; i <= 24; i++) { const a = (i / 24) * 6.283, d = r * (0.2 + rnd() * 0.035); i ? x.lineTo(Math.cos(a) * d, Math.sin(a) * d) : x.moveTo(Math.cos(a) * d, Math.sin(a) * d); }
    x.closePath(); x.stroke(); blob(0, 0, r * 0.2, '2,2,2', 0.95);
  });
  at(DECAL.crack, (r) => {
    blob(0, 0, r * 0.5, '20,20,20', 0.2);
    x.strokeStyle = 'rgba(12,12,12,0.85)'; x.lineCap = 'round';
    for (let i = 0; i < 11; i++) {
      let a = (i / 11) * 6.283 + rnd() * 0.4, px = 0, py = 0; const segs = 4 + Math.floor(rnd() * 3), len = r * (0.5 + rnd() * 0.45) / segs;
      for (let k = 0; k < segs; k++) { x.lineWidth = Math.max(0.8, 3.2 * (1 - k / segs)); x.beginPath(); x.moveTo(px, py); a += (rnd() - 0.5) * 0.7; px += Math.cos(a) * len; py += Math.sin(a) * len; x.lineTo(px, py); x.stroke(); }
    }
    blob(0, 0, r * 0.1, '5,5,5', 0.95);
  });
  at(DECAL.chip, (r) => {
    x.fillStyle = 'rgba(165,160,152,0.85)'; x.beginPath();
    for (let i = 0; i <= 14; i++) { const a = (i / 14) * 6.283, d = r * (0.28 + rnd() * 0.22); i ? x.lineTo(Math.cos(a) * d, Math.sin(a) * d) : x.moveTo(Math.cos(a) * d, Math.sin(a) * d); }
    x.closePath(); x.fill(); x.strokeStyle = 'rgba(25,24,22,0.7)'; x.lineWidth = 3; x.stroke();
    blob(r * 0.05, r * 0.05, r * 0.22, '40,38,36', 0.7);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
