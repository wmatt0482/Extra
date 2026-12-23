// ROBOTS generated textures: the overlay atlas (stencilled numbers, hazard stripes, Castellan marks, panel
// seams, vents, weathering and the small FX cards), its normal and emissive companions, a tileable paint
// micro-detail set used when G.mats has no real texture for the robot materials, and the cipher glyph sheet
// for the Aegis shield. Everything is drawn once on 2D canvases; no downloads.
import * as THREE from 'three';

const S = 1024;
/** Atlas regions by name: [u0, v0, u1, v1]. */
export const REG = {};
const PX = {};
function def(name, x, y, w, h, inset = 1.5) { PX[name] = [x, y, w, h]; REG[name] = [(x + inset) / S, 1 - (y + h - inset) / S, (x + w - inset) / S, 1 - (y + inset) / S]; }
for (let i = 0; i < 10; i++) { def('d' + i, i * 64, 0, 64, 96); def('w' + i, i * 64, 96, 64, 96); }
def('logo', 640, 0, 384, 96); def('logoW', 640, 96, 384, 96);
def('hazard', 0, 192, 1024, 64, 0.5);
['warn', 'volt', 'code', 'mark', 'vent', 'port', 'arrow', 'caution'].forEach((n, i) => def(n, i * 128, 256, 128, 128));
['scuff1', 'scuff2', 'chips', 'drip'].forEach((n, i) => def(n, i * 128, 384, 128, 128));
['seam', 'seam2', 'rivets', 'red', 'black', 'micro', 'white', 'amber'].forEach((n, i) => def(n, 512, 384 + i * 16, 512, 16, 2.5));
['lblW', 'lblH', 'lblC', 'lblT'].forEach((n, i) => def(n, i * 256, 512, 256, 64));
def('lblA', 0, 576, 256, 64); def('step', 256, 576, 256, 64); def('lift', 512, 576, 256, 64); def('serv', 768, 576, 256, 64);
['rotor', 'flash', 'arcA', 'arcB'].forEach((n, i) => def(n, i * 256, 640, 256, 256, 2));
def('glow', 0, 896, 128, 128, 2); def('cyan', 128, 896, 256, 64, 3); def('spark', 384, 896, 128, 128, 2); def('ember', 128, 960, 256, 64, 3);
def('lens', 512, 896, 128, 128, 2);

const FONT = '"Arial Narrow", "Roboto Condensed", "Helvetica Neue", Arial, "Liberation Sans", Inter, sans-serif';
const INK = '#1b1d20', PAPER = '#ecebe6', YELLOW = '#e7b11c', RED = '#b3261e';

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function canvas(size) { const c = document.createElement('canvas'); c.width = c.height = size; return c; }
function inReg(ctx, name, fn) { const [x, y, w, h] = PX[name]; ctx.save(); ctx.translate(x, y); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip(); fn(ctx, w, h); ctx.restore(); }
function text(ctx, str, x, y, px, { color = INK, weight = 800, align = 'center', squeeze = 0.82, spacing = 0 } = {}) {
  ctx.save(); ctx.translate(x, y); ctx.scale(squeeze, 1);
  ctx.font = `${weight} ${px}px ${FONT}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  if (spacing && 'letterSpacing' in ctx) ctx.letterSpacing = spacing + 'px';
  ctx.fillText(str, 0, 0); ctx.restore();
}
function cut(ctx, x, y, w, h) { ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000'; ctx.fillRect(x, y, w, h); ctx.restore(); }

function paintDecals(ctx) {
  for (let i = 0; i < 10; i++) for (const [p, col] of [['d', INK], ['w', PAPER]]) inReg(ctx, p + i, (c, w, h) => {
    text(c, String(i), w / 2, h / 2 + 4, 92, { color: col, weight: 900, squeeze: 0.78 });
    cut(c, w / 2 - 2.5, 0, 5, h);                                  // stencil bridge
  });
  for (const [name, col] of [['logo', INK], ['logoW', PAPER]]) inReg(ctx, name, (c, w, h) => {
    c.fillStyle = col;                                               // the mark: a battlement over a bar
    c.fillRect(14, 58, 60, 10); for (let k = 0; k < 3; k++) c.fillRect(14 + k * 24, 30, 12, 24);
    text(c, 'CASTELLAN', 86, 40, 46, { color: col, align: 'left', weight: 900, squeeze: 0.8, spacing: 3 });
    text(c, 'AUTOMATION  ·  PORT CALDER', 88, 74, 17, { color: col, align: 'left', weight: 700, squeeze: 0.9, spacing: 3 });
  });
  inReg(ctx, 'hazard', (c, w, h) => {
    c.fillStyle = YELLOW; c.fillRect(0, 0, w, h); c.fillStyle = '#16171a';
    for (let x = -128; x < w + 64; x += 64) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 32, h); c.lineTo(x + 32 + h, 0); c.lineTo(x + h, 0); c.fill(); }
  });
  inReg(ctx, 'warn', (c, w, h) => {
    c.fillStyle = '#16171a'; c.beginPath(); c.moveTo(w / 2, 8); c.lineTo(w - 8, h - 14); c.lineTo(8, h - 14); c.closePath(); c.fill();
    c.fillStyle = YELLOW; c.beginPath(); c.moveTo(w / 2, 24); c.lineTo(w - 24, h - 23); c.lineTo(24, h - 23); c.closePath(); c.fill();
    c.fillStyle = '#16171a'; c.beginPath(); c.moveTo(70, 44); c.lineTo(52, 78); c.lineTo(64, 78); c.lineTo(56, 104); c.lineTo(80, 68); c.lineTo(67, 68); c.lineTo(78, 44); c.fill();
  });
  inReg(ctx, 'volt', (c, w, h) => {
    c.fillStyle = PAPER; c.fillRect(6, 22, w - 12, h - 44); c.fillStyle = RED; c.fillRect(10, 26, w - 20, 34);
    text(c, 'DANGER', w / 2, 44, 28, { color: PAPER, weight: 900 });
    text(c, 'ARC EMITTER', w / 2, 72, 15, { weight: 800 }); text(c, 'KEEP 2 m CLEAR', w / 2, 90, 13, { weight: 700 });
  });
  inReg(ctx, 'code', (c, w, h) => {
    const r = rng(77); c.fillStyle = PAPER; c.fillRect(14, 14, 100, 100); c.fillStyle = INK;
    for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) if (x === 0 || y === 10 || r() > 0.52) c.fillRect(20 + x * 8, 20 + y * 8, 8, 8);
  });
  inReg(ctx, 'mark', (c, w, h) => {
    c.strokeStyle = INK; c.lineWidth = 7; c.beginPath();
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + Math.PI / 6; c[k ? 'lineTo' : 'moveTo'](64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50); }
    c.closePath(); c.stroke(); c.fillStyle = INK; c.fillRect(36, 74, 56, 10); for (let k = 0; k < 3; k++) c.fillRect(36 + k * 22, 44, 12, 26);
  });
  inReg(ctx, 'vent', (c, w, h) => {
    c.fillStyle = '#0b0c0e'; rr(c, 8, 12, w - 16, h - 24, 10); c.fill();
    for (let y = 22; y < h - 22; y += 14) { c.fillStyle = '#34373c'; c.fillRect(16, y, w - 32, 5); c.fillStyle = '#5b5f66'; c.fillRect(16, y, w - 32, 1.5); }
  });
  inReg(ctx, 'port', (c, w, h) => {
    c.fillStyle = '#101114'; c.beginPath(); c.arc(64, 64, 46, 0, 7); c.fill();
    c.strokeStyle = '#8d9299'; c.lineWidth = 5; c.beginPath(); c.arc(64, 64, 40, 0, 7); c.stroke();
    c.fillStyle = '#2b2e33'; c.beginPath(); c.arc(64, 64, 30, 0, 7); c.fill();
    c.fillStyle = '#0b0c0e'; c.fillRect(40, 60, 48, 8); c.fillRect(60, 40, 8, 48);
    c.fillStyle = YELLOW; for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.785; c.beginPath(); c.arc(64 + Math.cos(a) * 40, 64 + Math.sin(a) * 40, 3.5, 0, 7); c.fill(); }
  });
  inReg(ctx, 'arrow', (c, w, h) => {
    c.fillStyle = RED; for (let k = 0; k < 3; k++) { const x = 14 + k * 34; c.beginPath(); c.moveTo(x, 34); c.lineTo(x + 16, 34); c.lineTo(x + 36, 64); c.lineTo(x + 16, 94); c.lineTo(x, 94); c.lineTo(x + 20, 64); c.fill(); }
  });
  inReg(ctx, 'caution', (c, w, h) => {
    c.fillStyle = YELLOW; c.fillRect(6, 30, w - 12, 68); c.fillStyle = '#16171a'; c.fillRect(6, 30, w - 12, 5); c.fillRect(6, 93, w - 12, 5);
    text(c, 'CAUTION', w / 2, 54, 24, { weight: 900 }); text(c, 'AUTONOMOUS UNIT', w / 2, 78, 13, { weight: 800 });
  });
  const labels = { lblW: ['CA-W2', 'WASP  AERIAL SCOUT'], lblH: ['CA-H4', 'HOUND  PURSUIT UNIT'], lblC: ['CA-C7', 'CUSTODIAN  PATROL'], lblT: ['CA-T3', 'SENTRY  FIXED MOUNT'], lblA: ['CA-A9', 'AEGIS  HEAVY CORDON'] };
  for (const name in labels) inReg(ctx, name, (c, w, h) => {
    text(c, labels[name][0], 10, 24, 34, { align: 'left', weight: 900, spacing: 2 });
    text(c, labels[name][1], 12, 50, 14, { align: 'left', weight: 700, spacing: 2, squeeze: 0.9 });
    c.fillStyle = INK; c.fillRect(150, 10, 4, 28); c.fillRect(160, 10, 2, 28); c.fillRect(166, 10, 6, 28); c.fillRect(176, 10, 2, 28); c.fillRect(182, 10, 4, 28); c.fillRect(192, 10, 2, 28); c.fillRect(198, 10, 7, 28);
  });
  inReg(ctx, 'step', (c, w, h) => { c.strokeStyle = RED; c.lineWidth = 4; c.strokeRect(10, 12, w - 20, h - 24); text(c, 'NO STEP', w / 2, h / 2 + 1, 30, { color: RED, weight: 900, spacing: 3 }); });
  inReg(ctx, 'lift', (c, w, h) => { text(c, 'LIFT POINT', w / 2 + 14, h / 2, 24, { weight: 900, spacing: 2 }); c.fillStyle = INK; c.beginPath(); c.moveTo(22, 46); c.lineTo(40, 16); c.lineTo(58, 46); c.fill(); });
  inReg(ctx, 'serv', (c, w, h) => { c.fillStyle = INK; c.fillRect(8, 14, w - 16, h - 28); text(c, 'SERVICE  24 V  ISOLATE FIRST', w / 2, h / 2 + 1, 15, { color: PAPER, weight: 800, spacing: 1, squeeze: 0.9 }); });
  // seam strips: colour is a dark groove with a light lower lip
  inReg(ctx, 'seam', (c, w, h) => { c.fillStyle = 'rgba(8,9,10,0.92)'; c.fillRect(0, 6, w, 4); c.fillStyle = 'rgba(255,255,255,0.22)'; c.fillRect(0, 10, w, 1.5); });
  inReg(ctx, 'seam2', (c, w, h) => { c.fillStyle = 'rgba(8,9,10,0.9)'; c.fillRect(0, 3, w, 3); c.fillRect(0, 10, w, 3); c.fillStyle = 'rgba(255,255,255,0.2)'; c.fillRect(0, 6, w, 1); c.fillRect(0, 13, w, 1); });
  inReg(ctx, 'rivets', (c, w, h) => { for (let x = 16; x < w; x += 32) { c.fillStyle = 'rgba(10,11,12,0.75)'; c.beginPath(); c.arc(x, 8, 5.5, 0, 7); c.fill(); c.fillStyle = 'rgba(190,194,200,0.95)'; c.beginPath(); c.arc(x - 0.6, 7.4, 3.6, 0, 7); c.fill(); } });
  inReg(ctx, 'red', (c, w, h) => { c.fillStyle = RED; c.fillRect(0, 0, w, h); });
  inReg(ctx, 'black', (c, w, h) => { c.fillStyle = '#141518'; c.fillRect(0, 0, w, h); });
  inReg(ctx, 'white', (c, w, h) => { c.fillStyle = PAPER; c.fillRect(0, 0, w, h); });
  inReg(ctx, 'amber', (c, w, h) => { c.fillStyle = YELLOW; c.fillRect(0, 0, w, h); });
  inReg(ctx, 'micro', (c, w, h) => { text(c, 'TORQUE 40 N·m   ·   DO NOT PAINT   ·   HYD 210 BAR   ·   CASTELLAN AUTOMATION   ·   SN 0x7F3A-C', 4, 8, 11, { align: 'left', weight: 700, squeeze: 0.95, spacing: 1 }); });
}

function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

function paintWeather(ctx) {
  const r = rng(4242);
  // wear: knock small holes out of the painted decals so they look stencilled and aged
  ctx.save(); ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 2600; i++) { const x = r() * S, y = r() * 640; ctx.globalAlpha = 0.25 + r() * 0.6; ctx.fillRect(x, y, 1 + r() * 2.2, 1 + r() * 1.6); }
  for (let i = 0; i < 90; i++) { const x = r() * S, y = r() * 640, l = 8 + r() * 40, a = r() * 6.28; ctx.globalAlpha = 0.35; ctx.lineWidth = 0.8 + r(); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke(); }
  ctx.restore();
  for (const [name, n, a] of [['scuff1', 26, 0.16], ['scuff2', 14, 0.24]]) inReg(ctx, name, (c, w, h) => {
    for (let i = 0; i < n; i++) {
      const x = 24 + r() * (w - 48), y = 24 + r() * (h - 48), l = 12 + r() * 46, ang = -0.5 + r();
      const g = c.createLinearGradient(x, y, x + Math.cos(ang) * l, y + Math.sin(ang) * l);
      g.addColorStop(0, 'rgba(20,20,22,0)'); g.addColorStop(0.5, `rgba(20,20,22,${a + r() * 0.14})`); g.addColorStop(1, 'rgba(20,20,22,0)');
      c.strokeStyle = g; c.lineWidth = 1 + r() * 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(ang) * l, y + Math.sin(ang) * l); c.stroke();
    }
  });
  inReg(ctx, 'chips', (c, w, h) => {
    for (let i = 0; i < 70; i++) {
      const x = 14 + r() * (w - 28), y = 14 + r() * (h - 28), s = 1.5 + r() * r() * 9;
      c.fillStyle = r() > 0.4 ? 'rgba(52,54,58,0.95)' : 'rgba(140,144,150,0.95)';
      c.beginPath(); for (let k = 0; k < 6; k++) { const an = (k / 6) * 6.28, rad = s * (0.5 + r() * 0.6); c[k ? 'lineTo' : 'moveTo'](x + Math.cos(an) * rad, y + Math.sin(an) * rad * 0.7); } c.fill();
    }
  });
  inReg(ctx, 'drip', (c, w, h) => {
    for (let i = 0; i < 16; i++) {
      const x = 12 + r() * (w - 24), l = 30 + r() * 84, g = c.createLinearGradient(0, 6, 0, 6 + l);
      g.addColorStop(0, `rgba(22,20,17,${0.3 + r() * 0.3})`); g.addColorStop(1, 'rgba(22,20,17,0)');
      c.fillStyle = g; c.fillRect(x, 6, 1.5 + r() * 5, l);
    }
  });
}

function paintFx(ctx) {
  const r = rng(909);
  inReg(ctx, 'rotor', (c, w, h) => {
    const cx = w / 2, R = w / 2 - 6;
    for (let i = 0; i < 180; i++) {
      const a0 = (i / 180) * Math.PI * 2, lobe = Math.abs(Math.cos(a0)) ** 5;
      const g = c.createRadialGradient(cx, cx, R * 0.14, cx, cx, R);
      const al = 0.1 + 0.26 * lobe;
      g.addColorStop(0, 'rgba(10,11,12,0)'); g.addColorStop(0.12, `rgba(10,11,12,${al})`); g.addColorStop(0.86, `rgba(14,15,16,${al * 0.9})`);
      g.addColorStop(0.9, `rgba(215,160,30,${al * 1.2})`); g.addColorStop(0.955, `rgba(215,160,30,${al * 1.1})`); g.addColorStop(1, 'rgba(14,15,16,0)');
      c.fillStyle = g; c.beginPath(); c.moveTo(cx, cx); c.arc(cx, cx, R, a0, a0 + 0.045); c.fill();
    }
  });
  inReg(ctx, 'flash', (c, w, h) => {
    const cx = w / 2; c.globalCompositeOperation = 'lighter';
    let g = c.createRadialGradient(cx, cx, 0, cx, cx, cx * 0.92);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.16, 'rgba(255,236,170,0.95)'); g.addColorStop(0.42, 'rgba(255,140,40,0.42)'); g.addColorStop(1, 'rgba(255,90,20,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * 6.28 + r() * 0.5, len = cx * (0.6 + r() * 0.38);
      c.save(); c.translate(cx, cx); c.rotate(a);
      g = c.createLinearGradient(0, 0, len, 0); g.addColorStop(0, 'rgba(255,250,220,0.95)'); g.addColorStop(1, 'rgba(255,130,30,0)');
      c.fillStyle = g; c.beginPath(); c.moveTo(0, -7 - r() * 6); c.lineTo(len, 0); c.lineTo(0, 7 + r() * 6); c.fill(); c.restore();
    }
  });
  for (const name of ['arcA', 'arcB']) inReg(ctx, name, (c, w, h) => {
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (let k = 0; k < 3; k++) {
      const pts = []; let x = 20 + r() * 30, y = h / 2 + (r() - 0.5) * 120;
      while (x < w - 20) { pts.push([x, y]); x += 10 + r() * 26; y = Math.max(20, Math.min(h - 20, y + (r() - 0.5) * 80)); }
      for (const [lw, col, blur] of [[9, 'rgba(90,170,255,0.35)', 14], [4, 'rgba(150,215,255,0.9)', 6], [1.6, 'rgba(255,255,255,1)', 0]]) {
        c.shadowColor = 'rgba(120,190,255,0.9)'; c.shadowBlur = blur; c.strokeStyle = col; c.lineWidth = lw * (k ? 0.6 : 1);
        c.beginPath(); pts.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p[0], p[1])); c.stroke();
      }
    }
    c.shadowBlur = 0;
  });
  inReg(ctx, 'glow', (c, w, h) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 60); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
  inReg(ctx, 'spark', (c, w, h) => {
    c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 30); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(160,215,255,0.7)'); g.addColorStop(1, 'rgba(90,160,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let k = 0; k < 12; k++) { const a = r() * 6.28, l = 24 + r() * 36; c.strokeStyle = `rgba(220,240,255,${0.5 + r() * 0.5})`; c.lineWidth = 1 + r() * 1.6; c.beginPath(); c.moveTo(64 + Math.cos(a) * 8, 64 + Math.sin(a) * 8); c.lineTo(64 + Math.cos(a) * l, 64 + Math.sin(a) * l); c.stroke(); }
  });
  for (const [name, a, b] of [['cyan', 'rgba(210,255,255,1)', 'rgba(40,220,255,0)'], ['ember', 'rgba(255,240,210,1)', 'rgba(255,120,30,0)']]) inReg(ctx, name, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, b); g.addColorStop(0.5, a); g.addColorStop(1, b);
    c.fillStyle = g; rr(c, 10, 8, w - 20, h - 16, 20); c.fill();
  });
  inReg(ctx, 'lens', (c, w, h) => {
    let g = c.createRadialGradient(64, 64, 4, 64, 64, 58); g.addColorStop(0, 'rgba(5,6,8,1)'); g.addColorStop(0.55, 'rgba(14,18,26,1)'); g.addColorStop(0.8, 'rgba(34,40,52,1)'); g.addColorStop(0.86, 'rgba(8,9,11,1)'); g.addColorStop(1, 'rgba(8,9,11,1)');
    c.fillStyle = g; c.beginPath(); c.arc(64, 64, 58, 0, 7); c.fill();
    g = c.createRadialGradient(46, 44, 0, 46, 44, 20); g.addColorStop(0, 'rgba(190,215,255,0.75)'); g.addColorStop(1, 'rgba(190,215,255,0)'); c.fillStyle = g; c.beginPath(); c.arc(46, 44, 20, 0, 7); c.fill();
    c.strokeStyle = 'rgba(120,70,160,0.35)'; c.lineWidth = 3; c.beginPath(); c.arc(64, 64, 30, 0.4, 2.2); c.stroke();
  });
}

function paintHeight(ctx) {       // 128 = flat, darker = recessed, lighter = raised
  ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, S, S);
  inReg(ctx, 'seam', (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 6, w, 4); });
  inReg(ctx, 'seam2', (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 3, w, 3); c.fillRect(0, 10, w, 3); });
  inReg(ctx, 'rivets', (c, w, h) => { for (let x = 16; x < w; x += 32) { const g = c.createRadialGradient(x, 8, 0, x, 8, 5); g.addColorStop(0, '#fff'); g.addColorStop(1, '#808080'); c.fillStyle = g; c.beginPath(); c.arc(x, 8, 5, 0, 7); c.fill(); } });
  inReg(ctx, 'vent', (c, w, h) => { c.fillStyle = '#202020'; rr(c, 8, 12, w - 16, h - 24, 10); c.fill(); for (let y = 22; y < h - 22; y += 14) { const g = c.createLinearGradient(0, y, 0, y + 6); g.addColorStop(0, '#b0b0b0'); g.addColorStop(1, '#303030'); c.fillStyle = g; c.fillRect(16, y, w - 32, 6); } });
  inReg(ctx, 'port', (c, w, h) => { c.fillStyle = '#303030'; c.beginPath(); c.arc(64, 64, 46, 0, 7); c.fill(); c.strokeStyle = '#c0c0c0'; c.lineWidth = 6; c.beginPath(); c.arc(64, 64, 40, 0, 7); c.stroke(); c.fillStyle = '#000'; c.fillRect(40, 60, 48, 8); c.fillRect(60, 40, 8, 48); });
  inReg(ctx, 'chips', (c, w, h) => { c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(0, 0, w, h); });
}

/** Height canvas -> tangent-space normal map canvas (same size). */
function normalFromHeight(src, strength = 2) {
  const n = src.width, sctx = src.getContext('2d', { willReadFrequently: true }), hd = sctx.getImageData(0, 0, n, n).data;
  const out = canvas(n), octx = out.getContext('2d'), img = octx.createImageData(n, n), d = img.data;
  const H = (x, y) => hd[(((y + n) % n) * n + ((x + n) % n)) * 4] / 255;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
    const l = 1 / Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
    d[i] = (-dx * l * 0.5 + 0.5) * 255; d[i + 1] = (dy * l * 0.5 + 0.5) * 255; d[i + 2] = (l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  octx.putImageData(img, 0, 0);
  return out;
}

function tex(c, { srgb = false, repeat = false, aniso = 4 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso; t.needsUpdate = true;
  return t;
}

/** Build the overlay atlas: { color, normal, emissive } textures. Regions are in REG. */
export function makeAtlas() {
  const col = canvas(S), cx = col.getContext('2d');
  paintDecals(cx); paintWeather(cx); paintFx(cx);
  const hc = canvas(512), hx = hc.getContext('2d'); hx.scale(0.5, 0.5); paintHeight(hx);
  const em = canvas(512), ex = em.getContext('2d'); ex.fillStyle = '#000'; ex.fillRect(0, 0, 512, 512);
  ex.drawImage(col, 0, 640, S, 384, 0, 320, 512, 192);            // only the FX rows glow
  ex.fillStyle = '#000'; ex.fillRect(0, 320, 128, 128); ex.fillRect(256, 448, 64, 64);   // rotor blur and lens are not emissive
  return { color: tex(col, { srgb: true, aniso: 8 }), normal: tex(normalFromHeight(hc, 3)), emissive: tex(em, { srgb: true }) };
}

/** Tileable value noise, period `p` cells across the texture. */
function noiseField(n, p, seed) {
  const r = rng(seed), lat = new Float32Array(p * p); for (let i = 0; i < lat.length; i++) lat[i] = r();
  const out = new Float32Array(n * n), f = p / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const fx = x * f, fy = y * f, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), x1 = (x0 + 1) % p, y1 = (y0 + 1) % p;
    const a = lat[y0 * p + x0], b = lat[y0 * p + x1], c = lat[y1 * p + x0], d = lat[y1 * p + x1];
    out[y * n + x] = a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }
  return out;
}

/**
 * Tileable industrial paint micro-detail: { color, normal, orm } (512 px, about 0.5 m per repeat).
 * color is near-white mottling so the livery tint comes from the material and vertex colours.
 */
export function makeDetail() {
  const n = 512, big = noiseField(n, 4, 11), mid = noiseField(n, 16, 23), fine = noiseField(n, 128, 37), grit = noiseField(n, 256, 51);
  const r = rng(1701);
  const hc = canvas(n), hx = hc.getContext('2d'), himg = hx.createImageData(n, n);
  const cc = canvas(n), cx = cc.getContext('2d'), cimg = cx.createImageData(n, n);
  const oc = canvas(n), ox = oc.getContext('2d'), oimg = ox.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const h = 0.5 + (fine[i] - 0.5) * 0.22 + (grit[i] - 0.5) * 0.12, j = i * 4;
    himg.data[j] = himg.data[j + 1] = himg.data[j + 2] = h * 255; himg.data[j + 3] = 255;
    const m = 0.94 + (big[i] - 0.5) * 0.045 + (mid[i] - 0.5) * 0.04;
    cimg.data[j] = m * 255; cimg.data[j + 1] = m * 253; cimg.data[j + 2] = m * 249; cimg.data[j + 3] = 255;
    const rough = 0.8 + (mid[i] - 0.5) * 0.22 + (big[i] - 0.5) * 0.14 + (grit[i] - 0.5) * 0.08;
    oimg.data[j] = 255; oimg.data[j + 1] = Math.max(0, Math.min(1, rough)) * 255; oimg.data[j + 2] = 255; oimg.data[j + 3] = 255;
  }
  hx.putImageData(himg, 0, 0); cx.putImageData(cimg, 0, 0); ox.putImageData(oimg, 0, 0);
  // hairline scratches: lighter, rougher, slightly proud of the paint; drawn wrapped so the tile stays seamless
  for (let i = 0; i < 46; i++) {
    const x = r() * n, y = r() * n, l = 20 + r() * 110, a = r() * Math.PI, dx = Math.cos(a) * l, dy = Math.sin(a) * l, wdt = 0.5 + r() * 0.8, al = 0.08 + r() * 0.2;
    for (const ox2 of [-n, 0, n]) for (const oy2 of [-n, 0, n]) for (const [c, style] of [[hx, `rgba(20,20,20,${al * 1.6})`], [cx, `rgba(120,118,112,${al})`], [ox, `rgba(255,255,255,${al * 2})`]]) {
      c.strokeStyle = style; c.lineWidth = wdt; c.beginPath(); c.moveTo(x + ox2, y + oy2); c.lineTo(x + dx + ox2, y + dy + oy2); c.stroke();
    }
  }
  return { color: tex(cc, { srgb: true, repeat: true, aniso: 8 }), normal: tex(normalFromHeight(hc, 1.4), { repeat: true, aniso: 8 }), orm: tex(oc, { repeat: true }) };
}

/** 8 x 8 sheet of cipher glyphs (digits, operators, hex) in white on black, for the Aegis shield shader. */
export function makeGlyphs() {
  const n = 512, c = canvas(n), x = c.getContext('2d'), set = '0123456789ABCDEF+−×÷=%<>#/01234567π√∑Δ∞≠≈±7391048265ACE0F1B3D579';
  x.fillStyle = '#000'; x.fillRect(0, 0, n, n);
  for (let i = 0; i < 64; i++) text(x, set[i % set.length], (i % 8) * 64 + 32, Math.floor(i / 8) * 64 + 34, 46, { color: '#fff', weight: 700, squeeze: 0.9 });
  const t = tex(c, { aniso: 4 }); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Soft radial sprite for the sensor glow. */
export function makeGlow() {
  const c = canvas(64), x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,0.5)'); g.addColorStop(0.5, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return tex(c, { srgb: true });
}
