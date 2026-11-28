// Spell Jump v4.3 "the Moo Era": backdrops and props for the four cow tracks, all drawn in code.
//
//   createMooBackdrop(track, seed)                     -> bd (plain data, no DOM: the headless sims can build it)
//   drawMooBackground(ctx, view, cam, bd, t, prog)     screen-space parallax, same roles as skyRender.js createSkyBackdrop /
//                                                      drawSkyBackground. view = {W, H}, cam = {x, y, z}, prog 0..1 along the run.
//   MOO_PROPS                                          { hay, milkcan, cheese, moonmilk, fence }, each { w, h, draw, ... } where draw
//                                                      has render.js drawPropPiece's arguments: (ctx, kind, def, w, h, seg, segs, lw, role)
//                                                      centred at the origin, y up. Extra fields: mass, cash, color, label, splat.
//   MOO_SPLAT                                          { kind: [colors] } for the smash-particle hook (hay puff, milk splash, cheese crumbs)
//
// The kind of backdrop comes from track.theme.moo ('pasture' | 'farm' | 'cheese' | 'space') or the track id (moo-1 .. moo-4).
// Cheap: hills are sampled every 12 px, objects are skipped when off screen, the galaxy band and glows are sprites made once.

import { TAU, mulberry32, clamp, lerp, mix, shade, withAlpha, smoothstep } from './util.js';

const OUT = '#1d1b26';
const KIND_BY_ID = { 'moo-1': 'pasture', 'moo-2': 'farm', 'moo-3': 'cheese', 'moo-4': 'space' };
const P = 2400; // parallax period (px at scale 1)

const PAL = {
  pasture: { sky: ['#6fc8ff', '#c9efff', '#f4fbff'], far: '#9bdc8e', mid: '#66c45a', near: '#4aa84a', line: '#2f7a3a' },
  farm: { sky: ['#7fd0ff', '#d6f1ff', '#fff3d2'], far: '#b5de8c', mid: '#82c95d', near: '#5fb04a', line: '#3c7d35' },
  cheese: { sky: ['#ffcf6e', '#ffe9a6', '#fff6d2'], far: '#ffd75a', mid: '#f4b82c', near: '#e0a020', line: '#9a6a10' },
  space: { sky: ['#04051a', '#14185a', '#3d2a78'], far: '#b9bfdc', mid: '#8e97c4', near: '#6e78a8', line: '#2c3166' },
};

// ---------- sprites (DOM only at draw time) ----------
const SPR = new Map();
function sprite(key, w, h, paint) {
  let c = SPR.get(key);
  if (c) return c;
  if (typeof document === 'undefined') return null;
  if (SPR.size > 40) SPR.clear();
  c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  SPR.set(key, c);
  return c;
}
function glow(color) {
  return sprite('glow|' + color, 96, 96, (g, w) => {
    const rg = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    rg.addColorStop(0, withAlpha(color, 0.95)); rg.addColorStop(0.3, withAlpha(color, 0.35)); rg.addColorStop(1, withAlpha(color, 0));
    g.fillStyle = rg; g.fillRect(0, 0, w, w);
  });
}
// a milky galaxy band: soft white blobs and tiny stars along a diagonal
function galaxySpr() {
  return sprite('galaxy', 640, 160, (g, w, h) => {
    const r = mulberry32(77);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 70; i++) {
      const x = r() * w, y = h / 2 + (r() - 0.5) * h * 0.5 * (1 - Math.abs(x / w - 0.5));
      const rad = 12 + r() * 26;
      const rg = g.createRadialGradient(x, y, 0, x, y, rad);
      const c = r() < 0.3 ? '255,200,230' : r() < 0.5 ? '190,215,255' : '255,255,255';
      rg.addColorStop(0, `rgba(${c},${0.025 + r() * 0.035})`); rg.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = rg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(255,255,255,${0.35 + r() * 0.6})`;
      g.fillRect(r() * w, h / 2 + (r() - 0.5) * h * 0.55, 1.5, 1.5);
    }
  });
}

// ---------- backdrop data ----------
const periodic = (u, waves) => {
  let h = 0;
  for (const w of waves) h += w.a * Math.sin((u / P) * TAU * w.n + w.p);
  return h;
};

export function createMooBackdrop(track, seed) {
  const rand = mulberry32((seed * 37 + 5) >>> 0);
  const th = (track && track.theme) || {};
  const kind = th.moo || KIND_BY_ID[track && track.id] || 'pasture';
  const pal = { ...PAL[kind] };
  if (th.sky && th.sky.length >= 2 && !th.moo) pal.sky = th.sky.length >= 3 ? th.sky : [th.sky[0], th.sky[1], th.sky[1]];
  const waves = (n, damp = 1) => Array.from({ length: n }, (_, i) => ({ n: 1 + i + Math.floor(rand() * 2), a: (0.5 + rand() * 0.5) / (1 + i * 0.9) * damp, p: rand() * TAU }));
  const farW = waves(3), midW = waves(3, 0.8), nearW = waves(2, 0.6);
  const place = (n, f) => Array.from({ length: n }, (_, i) => ({ x: ((i + 0.15 + rand() * 0.7) / n) * P, ...f(i) }));
  const bd = {
    kind, pal, P, theme: { ...th, ...{ sky: pal.sky.slice(0, 2), far: pal.far, mid: pal.mid } }, // `theme` for any code that reads bd.theme
    baseY: 0, night: kind === 'space', starK: kind === 'space' ? 1 : 0,
    farW, midW, nearW,
    stars: Array.from({ length: kind === 'space' ? 150 : 0 }, () => ({ x: rand(), y: rand() * 0.85, s: 0.8 + rand() * 1.9, p: rand() * TAU })),
    clouds: Array.from({ length: kind === 'space' ? 0 : 9 }, () => ({ x: rand() * (P / 2), y: 0.07 + rand() * 0.3, s: 24 + rand() * 40, k: 0.015 + rand() * 0.03, w: rand() })),
    far: [], mid: [], near: [], bottles: [],
  };
  if (kind === 'pasture') {
    bd.far = place(1, () => ({ t: 'barn', s: 1 }));
    bd.far.push(...place(5, () => ({ t: 'tree', s: 0.8 + rand() * 0.6 })));
    bd.mid = place(16, () => ({ t: rand() < 0.5 ? 'fence' : 'flowers', n: 3 + Math.floor(rand() * 4), s: 0.8 + rand() * 0.5 }));
    bd.mid.push(...place(2, () => ({ t: 'haybale', s: 1 })));
  } else if (kind === 'farm') {
    bd.far = place(3, (i) => ({ t: 'silo', s: 0.9 + rand() * 0.4 }));
    bd.far.push(...place(2, () => ({ t: 'farmhouse', s: 1 })), ...place(2, () => ({ t: 'windmill', s: 1, ph: rand() * TAU })));
    bd.mid = place(2, () => ({ t: 'tractor', s: 1 }));
    bd.mid.push(...place(10, () => ({ t: 'fence', n: 3 + Math.floor(rand() * 4), s: 1 })), ...place(4, () => ({ t: 'milkcans', s: 1 })));
  } else if (kind === 'cheese') {
    bd.far = place(8, () => ({ t: 'cheesehill', w: 220 + rand() * 260, h: 60 + rand() * 70, holes: Array.from({ length: 4 }, () => [rand(), rand(), 0.05 + rand() * 0.07]) }));
    bd.mid = place(10, () => ({ t: 'wedge', w: 70 + rand() * 70, h: 40 + rand() * 40, holes: [[0.3 + rand() * 0.2, 0.4, 0.11], [0.55 + rand() * 0.15, 0.62, 0.08]] }));
    bd.mid.push(...place(3, () => ({ t: 'mouse', s: 1 })));
  } else {
    bd.far = place(8, () => ({ t: 'crater', w: 240 + rand() * 260, h: 40 + rand() * 50 }));
    bd.bottles = place(5, () => ({ y: 0.08 + rand() * 0.3, s: 0.7 + rand() * 0.8, p: rand() * TAU, k: 0.02 + rand() * 0.05 }));
    bd.mid = place(9, () => ({ t: 'rock', w: 50 + rand() * 70, h: 20 + rand() * 30 }));
  }
  return bd;
}

// ---------- drawing helpers ----------
function hillPath(ctx, W, H, baseY, scale, off, amp, waves, bottom) {
  const per = P * scale, start = -(((off % per) + per) % per);
  ctx.beginPath();
  ctx.moveTo(0, bottom);
  for (let x = 0; x <= W + 12; x += 12) {
    const u = (x - start) / scale;
    ctx.lineTo(x, baseY - amp * (1.1 + periodic(u, waves)));
  }
  ctx.lineTo(W + 12, bottom);
  ctx.closePath();
}
// y of a hill layer at screen x (matches hillPath)
function hillY(x, baseY, scale, off, amp, waves) {
  const per = P * scale, start = -(((off % per) + per) % per);
  return baseY - amp * (1.1 + periodic((x - start) / scale, waves));
}
function eachX(W, scale, off, items, pad, fn) {
  const per = P * scale, start = -(((off % per) + per) % per);
  for (let k = start - per; k < W + pad; k += per) {
    for (let i = 0; i < items.length; i++) {
      const it = items[i], x = k + it.x * scale;
      if (x > W + pad || x < -pad * 2) continue;
      fn(it, x);
    }
  }
}
function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}
function disc(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); }
function puff(ctx, x, y, s) {
  ctx.beginPath();
  for (const [dx, dy, r] of [[0, 0, 0.55], [0.55, 0.12, 0.42], [-0.55, 0.15, 0.38], [0.12, -0.28, 0.42]]) { ctx.moveTo(x + s * (dx + r), y + s * dy); ctx.arc(x + s * dx, y + s * dy, s * r, 0, TAU); }
}

// ---------- the scenery pieces (baseline at y, drawn upward) ----------
function drawBarn(ctx, x, y, s) {
  const w = 70 * s, h = 46 * s;
  ctx.lineWidth = 2; ctx.strokeStyle = OUT; ctx.lineJoin = 'round';
  ctx.fillStyle = '#d9382f';
  ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.lineTo(x - w / 2, y - h * 0.65); ctx.lineTo(x - w * 0.3, y - h); ctx.lineTo(x + w * 0.3, y - h);
  ctx.lineTo(x + w / 2, y - h * 0.65); ctx.lineTo(x + w / 2, y); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff'; // door with a white X
  rrect(ctx, x - w * 0.17, y - h * 0.6, w * 0.34, h * 0.6, 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - w * 0.17, y - h * 0.6); ctx.lineTo(x + w * 0.17, y); ctx.moveTo(x + w * 0.17, y - h * 0.6); ctx.lineTo(x - w * 0.17, y); ctx.stroke();
  ctx.fillStyle = '#fff'; disc(ctx, x, y - h * 0.82, 4 * s); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#b52a24'; // roof edge
  ctx.beginPath(); ctx.moveTo(x - w * 0.55, y - h * 0.62); ctx.lineTo(x - w * 0.3, y - h * 1.06); ctx.lineTo(x + w * 0.3, y - h * 1.06); ctx.lineTo(x + w * 0.55, y - h * 0.62);
  ctx.lineTo(x + w * 0.5, y - h * 0.6); ctx.lineTo(x + w * 0.28, y - h * 0.97); ctx.lineTo(x - w * 0.28, y - h * 0.97); ctx.lineTo(x - w * 0.5, y - h * 0.6); ctx.closePath(); ctx.fill(); ctx.stroke();
}
function drawTree(ctx, x, y, s) {
  ctx.lineWidth = 2; ctx.strokeStyle = OUT;
  ctx.fillStyle = '#7a5230'; ctx.fillRect(x - 3 * s, y - 22 * s, 6 * s, 24 * s); ctx.strokeRect(x - 3 * s, y - 22 * s, 6 * s, 24 * s);
  ctx.fillStyle = '#4fae52'; disc(ctx, x, y - 34 * s, 17 * s); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; disc(ctx, x - 5 * s, y - 40 * s, 7 * s); ctx.fill();
}
function drawFence(ctx, x, y, n, s, col = '#fff7e8') {
  const gap = 18 * s, h = 17 * s;
  ctx.lineWidth = 2; ctx.strokeStyle = OUT; ctx.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const px = x + i * gap;
    if (i < n - 1) {
      ctx.fillRect(px, y - h * 0.85, gap, 3 * s); ctx.fillRect(px, y - h * 0.4, gap, 3 * s);
      ctx.strokeRect(px, y - h * 0.85, gap, 3 * s); ctx.strokeRect(px, y - h * 0.4, gap, 3 * s);
    }
  }
  for (let i = 0; i < n; i++) {
    const px = x + i * gap;
    ctx.fillRect(px - 2.5 * s, y - h, 5 * s, h + 2); ctx.strokeRect(px - 2.5 * s, y - h, 5 * s, h + 2);
  }
}
function drawFlowers(ctx, x, y, n, s) {
  for (let i = 0; i < n; i++) {
    const px = x + i * 12 * s, py = y - (2 + (i % 2) * 5) * s;
    ctx.strokeStyle = '#2f7a3a'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(px, y + 2); ctx.lineTo(px, py); ctx.stroke();
    ctx.fillStyle = '#fff';
    for (let a = 0; a < 5; a++) { disc(ctx, px + Math.cos((a * TAU) / 5) * 3.2 * s, py + Math.sin((a * TAU) / 5) * 3.2 * s, 2.3 * s); ctx.fill(); }
    ctx.fillStyle = '#ffc928'; disc(ctx, px, py, 2.1 * s); ctx.fill();
  }
}
function drawHayBale(ctx, x, y, s) {
  ctx.lineWidth = 2; ctx.strokeStyle = OUT; ctx.fillStyle = '#e8c660';
  disc(ctx, x, y - 12 * s, 12 * s); ctx.fill(); ctx.stroke();
  ctx.lineWidth = 1; ctx.strokeStyle = '#a8842c';
  for (const r of [4, 8]) { disc(ctx, x, y - 12 * s, r * s); ctx.stroke(); }
}
function drawSilo(ctx, x, y, s) {
  const w = 26 * s, h = 90 * s;
  ctx.lineWidth = 2; ctx.strokeStyle = OUT;
  ctx.fillStyle = '#d7dde8'; ctx.fillRect(x - w / 2, y - h, w, h + 2); ctx.strokeRect(x - w / 2, y - h, w, h + 2);
  ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(x + w * 0.1, y - h, w * 0.4, h + 2);
  ctx.strokeStyle = 'rgba(80,90,120,0.5)'; ctx.lineWidth = 1;
  for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(x - w / 2, y - (h * i) / 6); ctx.lineTo(x + w / 2, y - (h * i) / 6); ctx.stroke(); }
  ctx.fillStyle = '#d9382f'; ctx.strokeStyle = OUT; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y - h, w / 2 + 2, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
}
function drawFarmhouse(ctx, x, y, s) {
  const w = 62 * s, h = 34 * s;
  ctx.lineWidth = 2; ctx.strokeStyle = OUT; ctx.lineJoin = 'round';
  ctx.fillStyle = '#fff3d6'; ctx.fillRect(x - w / 2, y - h, w, h + 2); ctx.strokeRect(x - w / 2, y - h, w, h + 2);
  ctx.fillStyle = '#c9553a';
  ctx.beginPath(); ctx.moveTo(x - w * 0.6, y - h); ctx.lineTo(x, y - h - 28 * s); ctx.lineTo(x + w * 0.6, y - h); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#7ac0ff';
  for (const dx of [-0.3, 0.3]) { ctx.fillRect(x + w * dx - 5 * s, y - h * 0.75, 10 * s, 10 * s); ctx.strokeRect(x + w * dx - 5 * s, y - h * 0.75, 10 * s, 10 * s); }
  ctx.fillStyle = '#8a5a34'; ctx.fillRect(x - 5 * s, y - 17 * s, 10 * s, 17 * s); ctx.strokeRect(x - 5 * s, y - 17 * s, 10 * s, 17 * s);
  ctx.fillStyle = '#9b6a4a'; ctx.fillRect(x + w * 0.28, y - h - 30 * s, 8 * s, 22 * s); ctx.strokeRect(x + w * 0.28, y - h - 30 * s, 8 * s, 22 * s);
}
function drawWindmill(ctx, x, y, s, t, ph) {
  ctx.lineWidth = 2; ctx.strokeStyle = OUT;
  ctx.fillStyle = '#f4f0e6';
  ctx.beginPath(); ctx.moveTo(x - 10 * s, y); ctx.lineTo(x - 5 * s, y - 54 * s); ctx.lineTo(x + 5 * s, y - 54 * s); ctx.lineTo(x + 10 * s, y); ctx.closePath(); ctx.fill(); ctx.stroke();
  const hy = y - 56 * s;
  ctx.save(); ctx.translate(x, hy); ctx.rotate(t * 0.6 + ph);
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 4; i++) { ctx.save(); ctx.rotate((i * TAU) / 4); ctx.beginPath(); ctx.rect(2, -4 * s, 30 * s, 8 * s); ctx.fill(); ctx.stroke(); ctx.restore(); }
  ctx.restore();
  ctx.fillStyle = '#d9382f'; disc(ctx, x, hy, 4 * s); ctx.fill(); ctx.stroke();
}
function drawTractor(ctx, x, y, s, t) {
  ctx.lineWidth = 2; ctx.strokeStyle = OUT; ctx.lineJoin = 'round';
  ctx.fillStyle = '#e24b3b'; // body
  rrect(ctx, x - 24 * s, y - 24 * s, 34 * s, 14 * s, 4); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#c93a2c'; rrect(ctx, x + 2 * s, y - 32 * s, 18 * s, 20 * s, 3); ctx.fill(); ctx.stroke(); // hood
  ctx.fillStyle = '#bfe9ff'; ctx.fillRect(x - 20 * s, y - 40 * s, 18 * s, 16 * s); ctx.strokeRect(x - 20 * s, y - 40 * s, 18 * s, 16 * s); // cab
  ctx.fillStyle = '#6f6a76'; ctx.fillRect(x + 12 * s, y - 40 * s, 3 * s, 10 * s); // pipe
  const wob = Math.sin(t * 14) * 0.6;
  for (const [wx, r] of [[-14, 14], [17, 9]]) {
    ctx.fillStyle = '#2a2833'; disc(ctx, x + wx * s, y - r * s + wob, r * s); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd23f'; disc(ctx, x + wx * s, y - r * s + wob, r * 0.45 * s); ctx.fill();
  }
}
function drawMilkCans(ctx, x, y, s) {
  for (let i = 0; i < 2; i++) {
    const cx = x + i * 18 * s, h = (22 - i * 3) * s;
    ctx.lineWidth = 2; ctx.strokeStyle = OUT; ctx.fillStyle = '#d9dde6';
    rrect(ctx, cx - 7 * s, y - h, 14 * s, h, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.fillRect(cx - 7 * s, y - h * 0.62, 14 * s, 5 * s);
    ctx.fillStyle = '#b8bfcc'; rrect(ctx, cx - 5 * s, y - h - 4 * s, 10 * s, 5 * s, 2); ctx.fill(); ctx.stroke();
  }
}
function holes(ctx, x, y, w, h, list, fill) {
  ctx.fillStyle = fill;
  for (const [hx, hy, hr] of list) { disc(ctx, x + hx * w, y - hy * h, hr * Math.min(w, h * 1.6)); ctx.fill(); }
}
function drawMouse(ctx, x, y, s) {
  ctx.lineWidth = 1.5; ctx.strokeStyle = OUT; ctx.fillStyle = '#c9c4d6';
  ctx.beginPath(); ctx.ellipse(x, y - 5 * s, 8 * s, 5 * s, 0, 0, TAU); ctx.fill(); ctx.stroke();
  disc(ctx, x + 7 * s, y - 8 * s, 3.4 * s); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffb3c4'; disc(ctx, x + 5 * s, y - 12 * s, 2.5 * s); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#d98aa0'; ctx.beginPath(); ctx.moveTo(x - 8 * s, y - 5 * s); ctx.quadraticCurveTo(x - 16 * s, y - 2 * s, x - 14 * s, y - 10 * s); ctx.stroke();
}
function drawBottle(ctx, x, y, s, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
  ctx.lineWidth = 2 / s; ctx.strokeStyle = OUT; ctx.lineJoin = 'round';
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(-6, 18); ctx.lineTo(-6, -2); ctx.quadraticCurveTo(-6, -6, -3, -10); ctx.lineTo(-3, -17); ctx.lineTo(3, -17); ctx.lineTo(3, -10);
  ctx.quadraticCurveTo(6, -6, 6, -2); ctx.lineTo(6, 18); ctx.quadraticCurveTo(0, 21, -6, 18); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#6fb4ff'; ctx.fillRect(-5.2, 4, 10.4, 7);
  ctx.fillStyle = '#e63946'; ctx.fillRect(-3.4, -21, 6.8, 4.5); ctx.strokeRect(-3.4, -21, 6.8, 4.5);
  ctx.restore();
}

// ---------- the background ----------
export function drawMooBackground(ctx, view, cam, bd, t, prog = 0) {
  const { W, H } = view;
  const kind = bd.kind, pal = bd.pal;
  const su = Math.min(W, H);
  // sky
  const sk = ctx.createLinearGradient(0, 0, 0, H);
  sk.addColorStop(0, pal.sky[0]); sk.addColorStop(0.55, pal.sky[1]); sk.addColorStop(1, pal.sky[2]);
  ctx.fillStyle = sk;
  ctx.fillRect(0, 0, W, H);
  const cz = cam.z || 16;
  const cxp = cam.x * cz;
  const baseScreen = H / 2 + (cam.y - (bd.baseY || 0)) * cz;
  const horizon = clamp(Math.max(H * 0.6 + clamp((cam.y - (bd.baseY || 0)) * cz * 0.1, -H * 0.2, H * 0.42), baseScreen - H * 0.22), H * 0.3, H * 1.02);
  const zs = clamp(Math.pow(cz / 16, 0.35), 0.7, 1.25);
  ctx.lineJoin = 'round';

  if (kind === 'space') {
    // stars
    for (let i = 0; i < bd.stars.length; i++) {
      const s = bd.stars[i];
      const x = (((s.x * W * 1.3 - cxp * 0.01) % (W * 1.3)) + W * 1.3) % (W * 1.3);
      ctx.fillStyle = `rgba(255,255,255,${(0.5 + 0.5 * Math.sin(t * 2 + s.p)).toFixed(2)})`;
      ctx.fillRect(x, s.y * H, s.s, s.s);
    }
    // milky galaxy band, slowly drifting
    const gs = galaxySpr();
    if (gs) {
      const gw = Math.max(W, H) * 1.5, gh = gw * 0.25;
      ctx.save();
      ctx.translate(W * 0.5 - ((cxp * 0.015) % 60), H * 0.3);
      ctx.rotate(-0.38);
      ctx.globalAlpha = 0.9;
      ctx.drawImage(gs, -gw / 2, -gh / 2, gw, gh);
      ctx.restore();
    }
    // the Moon (the cow jumps over it): cream with craters and a smile of light
    const mr = su * 0.17, mx = W * 0.72 - ((cxp * 0.01) % 40), my = H * 0.26;
    const gl = glow('#fff2c4');
    if (gl) ctx.drawImage(gl, mx - mr * 2.4, my - mr * 2.4, mr * 4.8, mr * 4.8);
    ctx.fillStyle = '#f7f0d0'; disc(ctx, mx, my, mr); ctx.fill();
    ctx.fillStyle = 'rgba(120,110,150,0.22)';
    for (const [dx, dy, r] of [[-0.35, -0.25, 0.25], [0.3, 0.1, 0.18], [-0.1, 0.45, 0.14], [0.2, -0.5, 0.1], [-0.55, 0.2, 0.1]]) { disc(ctx, mx + dx * mr, my + dy * mr, r * mr); ctx.fill(); }
    ctx.lineWidth = 3; ctx.strokeStyle = OUT; disc(ctx, mx, my, mr); ctx.stroke();
    // floating milk bottles (bob and slowly turn)
    for (const b of bd.bottles) {
      const per = P * 0.5, off = cxp * b.k;
      const start = -(((off % per) + per) % per);
      for (let k = start - per; k < W + 60; k += per) {
        const x = k + (b.x % per) * 1;
        if (x < -40 || x > W + 40) continue;
        drawBottle(ctx, x, b.y * H + Math.sin(t * 0.9 + b.p) * 8, (0.45 + 0.3 * b.s) * clamp(su / 420, 0.8, 1.3), Math.sin(t * 0.5 + b.p) * 0.7 + b.p);
      }
    }
  } else {
    // sun with a smile
    const sx = W * 0.78, sy = H * 0.2, sr = su * 0.075;
    if (kind === 'cheese') {
      // the cheese-moon: a pale yellow disc with holes, big, in a warm sky
      const mr = su * 0.17, mx = W * 0.74 - ((cxp * 0.006) % 30), my = H * 0.24;
      const gl = glow('#fff1a0');
      if (gl) ctx.drawImage(gl, mx - mr * 2.2, my - mr * 2.2, mr * 4.4, mr * 4.4);
      ctx.fillStyle = '#ffe56a'; disc(ctx, mx, my, mr); ctx.fill();
      ctx.save(); disc(ctx, mx, my, mr); ctx.clip();
      ctx.fillStyle = '#f0c63a';
      for (const [dx, dy, r] of [[-0.4, -0.2, 0.26], [0.35, 0.15, 0.2], [-0.05, 0.5, 0.16], [0.25, -0.5, 0.12], [-0.6, 0.35, 0.1], [0.65, -0.3, 0.1]]) { disc(ctx, mx + dx * mr, my + dy * mr, r * mr); ctx.fill(); }
      ctx.restore();
      ctx.lineWidth = 3; ctx.strokeStyle = OUT; disc(ctx, mx, my, mr); ctx.stroke();
    } else {
      const gl = glow('#fff6c0');
      if (gl) ctx.drawImage(gl, sx - sr * 4, sy - sr * 4, sr * 8, sr * 8);
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(t * 0.1);
      ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = OUT; ctx.lineWidth = 2.5;
      for (let i = 0; i < 10; i++) { ctx.save(); ctx.rotate((i * TAU) / 10); ctx.beginPath(); ctx.moveTo(sr * 1.15, -sr * 0.18); ctx.lineTo(sr * 1.6, 0); ctx.lineTo(sr * 1.15, sr * 0.18); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
      ctx.restore();
      ctx.fillStyle = '#ffe566'; disc(ctx, sx, sy, sr); ctx.fill(); ctx.stroke();
      ctx.fillStyle = OUT; disc(ctx, sx - sr * 0.3, sy - sr * 0.12, sr * 0.1); ctx.fill(); disc(ctx, sx + sr * 0.3, sy - sr * 0.12, sr * 0.1); ctx.fill();
      ctx.beginPath(); ctx.arc(sx, sy + sr * 0.05, sr * 0.5, 0.2, Math.PI - 0.2); ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = 'rgba(255,120,120,0.45)'; disc(ctx, sx - sr * 0.58, sy + sr * 0.22, sr * 0.14); ctx.fill(); disc(ctx, sx + sr * 0.58, sy + sr * 0.22, sr * 0.14); ctx.fill();
    }
    // clouds (cheerful, white, drifting)
    ctx.lineWidth = 3;
    const span = W + 300;
    for (const c of bd.clouds) {
      const x = ((((c.x * 2 - cxp * c.k - t * 6 * (0.5 + c.w)) % span) + span) % span) - 150;
      const y = c.y * H + clamp((cam.y - (bd.baseY || 0)) * cz * 0.03, -40, 80);
      puff(ctx, x, y, c.s * zs * (kind === 'farm' ? 1.15 : 1));
      ctx.strokeStyle = '#a9bcd8'; ctx.stroke();
      ctx.fillStyle = kind === 'cheese' ? '#fffbe8' : '#ffffff'; ctx.fill();
    }
  }

  // ---- far layer ----
  const farBase = horizon, farScale = zs, farOff = cxp * 0.05;
  const farAmp = 58 * zs;
  const midBase = horizon + 34 * zs, midScale = zs * 1.15, midOff = cxp * 0.16, midAmp = 36 * zs * 1.15;
  ctx.lineWidth = 2.5;
  if (kind === 'cheese') {
    // yellow cheese hills with holes, each its own blob
    ctx.fillStyle = pal.far; ctx.strokeStyle = shade(pal.far, -0.4);
    ctx.fillRect(0, farBase, W, midBase - farBase + 6);
    eachX(W, farScale, farOff, bd.far, 300, (h, x) => {
      const w = h.w * farScale, hh = h.h * farScale;
      ctx.fillStyle = pal.far; ctx.beginPath(); ctx.moveTo(x - w / 2, farBase + 2); ctx.quadraticCurveTo(x - w * 0.3, farBase - hh * 1.5, x, farBase - hh); ctx.quadraticCurveTo(x + w * 0.3, farBase - hh * 1.5, x + w / 2, farBase + 2); ctx.closePath(); ctx.fill(); ctx.stroke();
      holes(ctx, x - w / 2, farBase, w, hh, h.holes.map(([a, b, r]) => [0.2 + a * 0.6, 0.1 + b * 0.55, r * 0.8]), shade(pal.far, -0.18));
    });
  } else if (kind === 'space') {
    ctx.fillStyle = pal.far; ctx.strokeStyle = pal.line;
    ctx.fillRect(0, farBase + 8, W, midBase - farBase + 6);
    eachX(W, farScale, farOff, bd.far, 300, (h, x) => {
      const w = h.w * farScale, hh = h.h * farScale;
      ctx.beginPath(); ctx.ellipse(x, farBase + 8, w / 2, hh, 0, Math.PI, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = shade(pal.far, -0.18); ctx.beginPath(); ctx.ellipse(x, farBase - hh * 0.35, w * 0.12, hh * 0.18, 0, 0, TAU); ctx.fill(); ctx.fillStyle = pal.far;
    });
  } else {
    hillPath(ctx, W, H, farBase, farScale, farOff, farAmp, bd.farW, midBase + 6);
    ctx.fillStyle = pal.far; ctx.fill(); ctx.strokeStyle = pal.line; ctx.stroke();
    // buildings sit on the far hills
    eachX(W, farScale, farOff, bd.far, 120, (it, x) => {
      const y = hillY(x, farBase, farScale, farOff, farAmp, bd.farW) + 3, s = it.s * zs * 0.75;
      if (it.t === 'barn') drawBarn(ctx, x, y, s * 1.1);
      else if (it.t === 'tree') drawTree(ctx, x, y, s);
      else if (it.t === 'silo') drawSilo(ctx, x, y, s);
      else if (it.t === 'farmhouse') drawFarmhouse(ctx, x, y, s);
      else if (it.t === 'windmill') drawWindmill(ctx, x, y, s, t, it.ph);
    });
  }
  // light haze between layers
  if (kind !== 'space') { ctx.fillStyle = withAlpha(pal.sky[1], 0.22); ctx.fillRect(0, horizon - 40, W, H); }

  // ---- mid layer ----
  if (kind === 'cheese') {
    ctx.fillStyle = pal.mid; ctx.strokeStyle = shade(pal.mid, -0.45);
    ctx.fillRect(0, midBase, W, H);
    eachX(W, midScale, midOff, bd.mid, 160, (it, x) => {
      if (it.t === 'mouse') { drawMouse(ctx, x, midBase + 2, zs * 1.1); return; }
      const w = it.w * midScale, hh = it.h * midScale;
      ctx.fillStyle = pal.mid; ctx.beginPath(); ctx.moveTo(x - w / 2, midBase + 2); ctx.lineTo(x + w * 0.45, midBase - hh); ctx.lineTo(x + w / 2, midBase + 2); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = shade(pal.mid, 0.2); ctx.beginPath(); ctx.moveTo(x + w * 0.45, midBase - hh); ctx.lineTo(x + w / 2, midBase + 2); ctx.lineTo(x + w * 0.38, midBase + 2); ctx.closePath(); ctx.fill();
      holes(ctx, x - w / 2, midBase, w, hh, it.holes, shade(pal.mid, -0.22));
    });
  } else if (kind === 'space') {
    ctx.fillStyle = pal.mid; ctx.strokeStyle = pal.line;
    ctx.fillRect(0, midBase, W, H);
    eachX(W, midScale, midOff, bd.mid, 160, (it, x) => {
      const w = it.w * midScale, hh = it.h * midScale;
      ctx.beginPath(); ctx.ellipse(x, midBase + 2, w / 2, hh, 0, Math.PI, TAU); ctx.fill(); ctx.stroke();
    });
    // glowing earthrise streaks? no: a few shooting milk drops
    for (let i = 0; i < 2; i++) {
      const ph = ((t * 0.12 + i * 0.5) % 1), x = W * (1.1 - ph * 1.4), y = H * (0.05 + ph * 0.4 + i * 0.1);
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 40, y - 14); ctx.stroke();
    }
  } else {
    hillPath(ctx, W, H, midBase, midScale, midOff, midAmp, bd.midW, H + 2);
    ctx.fillStyle = pal.mid; ctx.fill(); ctx.strokeStyle = pal.line; ctx.lineWidth = 3; ctx.stroke();
    eachX(W, midScale, midOff, bd.mid, 160, (it, x) => {
      const y = hillY(x, midBase, midScale, midOff, midAmp, bd.midW) + 3, s = (it.s || 1) * zs * 0.9;
      if (it.t === 'fence') drawFence(ctx, x, y, it.n, s);
      else if (it.t === 'flowers') drawFlowers(ctx, x, y, it.n, s);
      else if (it.t === 'haybale') drawHayBale(ctx, x, y, s);
      else if (it.t === 'tractor') drawTractor(ctx, x, y, s * 1.1, t);
      else if (it.t === 'milkcans') drawMilkCans(ctx, x, y, s);
    });
  }
}

// ---------- props ----------
function rr(ctx, x, y, w, h, r) { rrect(ctx, x, y, w, h, r); }
function inkOn(ctx, lw) { ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = OUT; }

function drawHay(ctx, kind, def, w, h, seg, segs, lw) {
  inkOn(ctx, lw);
  // a round bale seen from the side: a fat straw disc with rings and a red ribbon
  const r = Math.min(w, h) / 2;
  ctx.beginPath(); ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, TAU);
  ctx.fillStyle = '#ebc95f'; ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#b08a2e'; ctx.lineWidth = lw * 0.55;
  for (const f of [0.72, 0.46, 0.2]) { ctx.beginPath(); ctx.ellipse(0, 0, (w / 2) * f, (h / 2) * f, 0, 0, TAU); ctx.stroke(); }
  ctx.beginPath(); ctx.arc(0, 0, r * 0.06, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#f7e08a'; ctx.beginPath(); ctx.ellipse(-w * 0.2, h * 0.22, w * 0.12, h * 0.05, -0.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = lw; ctx.beginPath(); ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, TAU); ctx.stroke();
  // a tuft of straw on top
  ctx.strokeStyle = '#ebc95f'; ctx.lineWidth = lw * 0.8;
  for (const a of [-0.4, 0, 0.4]) { ctx.beginPath(); ctx.moveTo(a * r * 0.4, h / 2 - 0.02); ctx.lineTo(a * r * 0.8, h / 2 + 0.16); ctx.stroke(); }
}
function drawMilkcan(ctx, kind, def, w, h, seg, segs, lw) {
  inkOn(ctx, lw);
  // tall silver can, rounded shoulder, white milk band with a drip, a lid and a handle ring
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, -h / 2 + 0.1); ctx.lineTo(-w * 0.5, h * 0.12); ctx.quadraticCurveTo(-w * 0.5, h * 0.26, -w * 0.28, h * 0.32);
  ctx.lineTo(-w * 0.22, h * 0.42); ctx.lineTo(w * 0.22, h * 0.42); ctx.lineTo(w * 0.28, h * 0.32); ctx.quadraticCurveTo(w * 0.5, h * 0.26, w * 0.5, h * 0.12);
  ctx.lineTo(w * 0.5, -h / 2 + 0.1); ctx.quadraticCurveTo(w * 0.5, -h / 2, w * 0.4, -h / 2); ctx.lineTo(-w * 0.4, -h / 2); ctx.quadraticCurveTo(-w * 0.5, -h / 2, -w * 0.5, -h / 2 + 0.1);
  ctx.closePath(); ctx.fillStyle = '#d3d9e4'; ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.fillRect(-w * 0.46, -h * 0.12, w * 0.92, h * 0.26);
  ctx.beginPath(); ctx.moveTo(-w * 0.14, -h * 0.12); ctx.quadraticCurveTo(-w * 0.14, -h * 0.26, -w * 0.06, -h * 0.26); ctx.quadraticCurveTo(w * 0.02, -h * 0.26, 0.02, -h * 0.12); ctx.fill();
  ctx.strokeStyle = '#8f98ab'; ctx.lineWidth = lw * 0.5; ctx.strokeRect(-w * 0.46, -h * 0.12, w * 0.92, h * 0.26);
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(-w * 0.36, h * 0.16, w * 0.1, h * 0.14);
  inkOn(ctx, lw);
  rr(ctx, -w * 0.3, h * 0.4, w * 0.6, h * 0.1, 0.05); ctx.fillStyle = '#9aa3b6'; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(-w * 0.5, h * 0.2, w * 0.12, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(w * 0.5, h * 0.2, w * 0.12, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();
}
function drawCheese(ctx, kind, def, w, h, seg, segs, lw) {
  inkOn(ctx, lw);
  // a chunky wedge, front face with holes, a darker top, a little rind
  ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(w / 2, -h / 2); ctx.lineTo(w / 2, -h * 0.05); ctx.quadraticCurveTo(w * 0.1, h * 0.5, -w / 2, h * 0.14); ctx.closePath();
  ctx.fillStyle = '#ffd23f'; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle = '#f0b81f';
  for (const [x, y, r] of [[-0.18, -0.18, 0.16], [0.16, -0.28, 0.1], [0.28, 0.0, 0.08], [-0.34, 0.04, 0.07], [0.0, 0.1, 0.07]]) { ctx.beginPath(); ctx.arc(x * w, y * h, r * Math.min(w, h * 1.3), 0, TAU); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(-w / 2, -h / 2, w, h * 0.12);
  ctx.fillStyle = '#e8a516'; ctx.fillRect(-w / 2, -h / 2, w, h * 0.12);
  ctx.restore();
  inkOn(ctx, lw);
  ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(w / 2, -h / 2); ctx.lineTo(w / 2, -h * 0.05); ctx.quadraticCurveTo(w * 0.1, h * 0.5, -w / 2, h * 0.14); ctx.closePath(); ctx.stroke();
}
function drawMoonmilk(ctx, kind, def, w, h, seg, segs, lw) {
  inkOn(ctx, lw);
  // a milk bottle with a cream-yellow crescent moon on a blue label and a star
  const nw = w * 0.38;
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h / 2 + 0.12); ctx.lineTo(-w / 2, h * 0.08); ctx.quadraticCurveTo(-w / 2, h * 0.22, -nw / 2, h * 0.3); ctx.lineTo(-nw / 2, h / 2 - 0.1);
  ctx.lineTo(nw / 2, h / 2 - 0.1); ctx.lineTo(nw / 2, h * 0.3); ctx.quadraticCurveTo(w / 2, h * 0.22, w / 2, h * 0.08); ctx.lineTo(w / 2, -h / 2 + 0.12);
  ctx.quadraticCurveTo(w / 2, -h / 2, w * 0.35, -h / 2); ctx.lineTo(-w * 0.35, -h / 2); ctx.quadraticCurveTo(-w / 2, -h / 2, -w / 2, -h / 2 + 0.12);
  ctx.closePath(); ctx.fillStyle = '#fdfdff'; ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#3b57b8'; rr(ctx, -w * 0.4, -h * 0.28, w * 0.8, h * 0.34, 0.06); ctx.fill();
  ctx.fillStyle = '#ffe36a'; ctx.beginPath(); ctx.arc(-w * 0.04, -h * 0.11, w * 0.2, 0, TAU); ctx.fill();
  ctx.fillStyle = '#3b57b8'; ctx.beginPath(); ctx.arc(w * 0.06, -h * 0.14, w * 0.17, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillRect(w * 0.22, -h * 0.2, w * 0.05, w * 0.05);
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = lw * 0.7; ctx.beginPath(); ctx.moveTo(-w * 0.36, h * 0.1); ctx.lineTo(-w * 0.36, -h * 0.3 + h * 0.4); ctx.stroke();
  inkOn(ctx, lw);
  rr(ctx, -nw * 0.62, h / 2 - 0.16, nw * 1.24, 0.16, 0.05); ctx.fillStyle = '#e63946'; ctx.fill(); ctx.stroke();
}
function drawFenceProp(ctx, kind, def, w, h, seg, segs, lw) {
  inkOn(ctx, lw);
  // a little white fence: two posts and two rails
  ctx.fillStyle = '#fff7e8';
  ctx.fillRect(-w / 2, h * 0.02, w, h * 0.14); ctx.strokeRect(-w / 2, h * 0.02, w, h * 0.14);
  ctx.fillRect(-w / 2, -h * 0.3, w, h * 0.14); ctx.strokeRect(-w / 2, -h * 0.3, w, h * 0.14);
  for (const px of [-w / 2 + w * 0.08, w / 2 - w * 0.08]) {
    ctx.beginPath(); ctx.moveTo(px - w * 0.06, -h / 2); ctx.lineTo(px + w * 0.06, -h / 2); ctx.lineTo(px + w * 0.06, h / 2 - 0.1); ctx.lineTo(px - w * 0.06, h / 2 - 0.1);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(-w * 0.1, -h / 2 + 0.01); ctx.lineTo(w * 0.1, -h / 2 + 0.01); ctx.lineTo(w * 0.06, -h * 0.28); ctx.lineTo(-w * 0.06, -h * 0.28); ctx.closePath();
  ctx.fillStyle = '#fff7e8'; ctx.fill(); ctx.stroke();
}

export const MOO_SPLAT = {
  hay: ['#ebc95f', '#f7e08a', '#b08a2e'],
  milkcan: ['#ffffff', '#e8f3ff', '#bcd8ff'],
  cheese: ['#ffd23f', '#f0b81f', '#fff0a0'],
  moonmilk: ['#ffffff', '#fff2a8', '#9fb7ff'],
  fence: ['#fff7e8', '#e6d3b0', '#c9a97a'],
};

// Same draw arguments as render.js drawPropPiece: (ctx, kind, def, w, h, seg, segs, lw, role), centred at the origin, y up.
export const MOO_PROPS = {
  hay: { w: 1.4, h: 1.3, mass: 0.2, cash: 30, color: '#ebc95f', label: 'Hay bale', splat: MOO_SPLAT.hay, draw: drawHay },
  milkcan: { w: 0.8, h: 1.3, mass: 0.2, cash: 45, color: '#d3d9e4', label: 'Milk can', splat: MOO_SPLAT.milkcan, draw: drawMilkcan },
  cheese: { w: 1.5, h: 1.0, mass: 0.15, cash: 40, color: '#ffd23f', label: 'Cheese wedge', splat: MOO_SPLAT.cheese, draw: drawCheese },
  moonmilk: { w: 0.75, h: 1.6, mass: 0.12, cash: 70, color: '#ffffff', label: 'Moon milk', splat: MOO_SPLAT.moonmilk, draw: drawMoonmilk },
  fence: { w: 2.0, h: 1.0, mass: 0.15, cash: 35, color: '#fff7e8', label: 'Fence', splat: MOO_SPLAT.fence, draw: drawFenceProp },
};
