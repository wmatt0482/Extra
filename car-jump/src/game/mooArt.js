// Spell Jump v4.3 "the Moo Era": the Rocket Cow, drawn in code (no image files).
//
// drawMooRide(ctx, g, lw, t, nitroOn, opts)  same frame and arguments as car.js drawChassis: car-local metres, +y up, +x forward,
//   lw = outline width in world units. `g` is a carGeometry result; only minX / maxX / minY / maxY, wheels [{x, y, r}], color, accent
//   and outline are read, so the cow scales itself to the car's body box (a body of about 3.4 x 1.2 m fits best). It draws the WHOLE
//   ride, skis included: the core must NOT also draw wheels for art === 'cow'.
//   opts (all optional): { speed (m/s, default derived from t), air (0..1, default 0), skis: [{x, y}] = live ski/wheel centres in the same
//   car-local frame (default g.wheels), still: true (no flutter) }.
// paintMooRide(ctx, car, lw, t)  the Garage card: whole ride in car-local data coordinates, like car.js paintRide.
//
// Mirrors the style of the other cars: round shapes, a dark outline of width lw, flat colour with one light and one shade.

import { TAU, clamp, shade } from './util.js';

const OUT = '#1d1b26';
const WHITE = '#fffdf6';
const SPOT = '#2a2833';
const PINK = '#ffb3c4';

function ell(ctx, x, y, rx, ry, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.001, rx), Math.max(0.001, ry), rot, 0, TAU);
}
function fillStroke(ctx, fill, lw, stroke = OUT) {
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.stroke(); }
}
function sparkle(ctx, x, y, r, rot, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4, rr = i % 2 ? r * 0.28 : r;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

export function drawMooRide(ctx, g, lw, t, nitroOn, opts = {}) {
  const o = opts || {};
  const outline = g.outline || OUT;
  const minX = g.minX ?? -1.7, maxX = g.maxX ?? 1.7, minY = g.minY ?? -0.25, maxY = g.maxY ?? 1.0;
  const L = Math.max(1, maxX - minX), H = Math.max(0.4, maxY - minY);
  const s = L / 3.4;
  const cx = (minX + maxX) / 2, cy = minY + H * 0.5;
  const wheels = (o.skis && o.skis.length ? o.skis : g.wheels && g.wheels.length ? g.wheels : [{ x: minX + L * 0.28, y: minY - 0.4, r: 0.4 }, { x: maxX - L * 0.28, y: minY - 0.4, r: 0.4 }]);
  const wr = (g.wheels && g.wheels[0] && g.wheels[0].r) || 0.4;
  const air = clamp(o.air || 0, 0, 1);
  const speed = o.speed != null ? o.speed : 8 + 6 * Math.sin(t * 0.7);
  const k = clamp(speed / 26, 0, 1); // how hard the wind blows things back
  const still = !!o.still;
  const T = still ? 0.6 : t;
  const flap = still ? 0 : 1;
  const accent = g.accent || '#4aa8ff';
  const rocketCol = g.color || '#e8483c';
  const R = clamp(H * 0.5 / s, 0.5, 0.7); // torso half height (s-units)
  const lw1 = lw / s;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const ink = outline;
  const lwu = lw1; // outline in s-units

  const bob = Math.sin(T * 6.5) * 0.02 * flap * (0.4 + k);
  const torsoX = -0.1;

  // ---- rocket flame (behind everything) ----
  const ry0 = R + 0.17; // rocket axis height
  const nozX = -1.42;
  if (nitroOn) {
    const f = 0.85 + 0.3 * Math.sin(T * 61) + 0.18 * Math.sin(T * 37);
    const len = 2.1 * f + 0.4 * k;
    ctx.beginPath();
    ctx.moveTo(nozX + 0.05, ry0 + 0.24);
    ctx.quadraticCurveTo(nozX - len * 0.55, ry0 + 0.4, nozX - len, ry0);
    ctx.quadraticCurveTo(nozX - len * 0.55, ry0 - 0.4, nozX + 0.05, ry0 - 0.24);
    ctx.closePath();
    fillStroke(ctx, '#ff7a1c', lwu * 0.8, '#8a2200');
    ctx.beginPath();
    ctx.moveTo(nozX, ry0 + 0.14);
    ctx.quadraticCurveTo(nozX - len * 0.4, ry0 + 0.2, nozX - len * 0.66, ry0);
    ctx.quadraticCurveTo(nozX - len * 0.4, ry0 - 0.2, nozX, ry0 - 0.14);
    ctx.closePath();
    ctx.fillStyle = '#ffe14a';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(nozX, ry0 + 0.06);
    ctx.lineTo(nozX - len * 0.32, ry0);
    ctx.lineTo(nozX, ry0 - 0.06);
    ctx.fillStyle = '#fffbe0';
    ctx.fill();
    // sparkles and tiny stars trailing off the flame
    for (let i = 0; i < 6; i++) {
      const ph = (T * 2.2 + i * 0.173) % 1;
      const px = nozX - 0.4 - ph * (len + 0.9);
      const py = ry0 + Math.sin(i * 2.7 + T * 5) * (0.18 + ph * 0.5);
      sparkle(ctx, px, py, 0.16 * (1 - ph) + 0.03, T * 4 + i, i % 2 ? '#fff6a8' : '#ffd0e8');
    }
  } else {
    const fl = 0.16 + 0.06 * Math.sin(T * 24);
    ell(ctx, nozX - 0.08, ry0, fl * (0.6 + k * 0.6), fl * 0.8);
    ctx.fillStyle = 'rgba(255,170,60,0.75)';
    ctx.fill();
  }

  // ---- tail (streams back with speed, flicks up in the air) ----
  {
    const bx = -1.2, by = 0.18;
    const wag = Math.sin(T * 8.3) * 0.16 * flap * (0.4 + k);
    const lift = (1 - k) * -0.55 + air * 0.5 + 0.1;
    const tx = bx - 0.62 - k * 0.15, ty = by + lift + wag * 1.6;
    ctx.beginPath();
    ctx.moveTo(bx + 0.05, by);
    ctx.quadraticCurveTo(bx - 0.4, by + lift * 0.2 + wag, tx, ty);
    ctx.lineWidth = lwu * 2.6 + 0.14;
    ctx.strokeStyle = ink;
    ctx.stroke();
    ctx.lineWidth = 0.14;
    ctx.strokeStyle = WHITE;
    ctx.stroke();
    ell(ctx, tx - 0.06, ty - 0.02, 0.16, 0.12, wag * 2);
    fillStyle2(ctx, SPOT, lwu, ink);
  }

  // ---- skis and legs ----
  const groundRel = (w) => (w.y - (w.r || wr) - cy) / s;
  wheels.forEach((w, i) => {
    const wx = (w.x - cx) / s, bottom = groundRel(w);
    const tip = air * 0.16 + (i === wheels.length - 1 ? 0.04 : 0) + (still ? 0 : Math.sin(T * 9 + i) * 0.012 * k);
    // ski
    ctx.beginPath();
    ctx.moveTo(wx - 0.82, bottom);
    ctx.lineTo(wx + 0.52, bottom);
    ctx.quadraticCurveTo(wx + 0.98, bottom + 0.0, wx + 1.04, bottom + 0.2 + tip);
    ctx.quadraticCurveTo(wx + 0.9, bottom + 0.26 + tip, wx + 0.84, bottom + 0.16 + tip * 0.5);
    ctx.lineTo(wx + 0.5, bottom + 0.14);
    ctx.lineTo(wx - 0.84, bottom + 0.14);
    ctx.closePath();
    fillStroke(ctx, accent, lwu, ink);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(wx - 0.7, bottom + 0.075, 1.15, 0.035);
    // legs: far one slightly darker and a touch behind
    const top = bottom + 0.14;
    for (const [dx, sh] of [[0.2, -0.18], [-0.17, 0]]) {
      const lx = wx + dx;
      ctx.beginPath();
      ctx.moveTo(lx - 0.17, -0.1);
      ctx.lineTo(lx + 0.17, -0.1);
      ctx.lineTo(lx + 0.14, top + 0.1);
      ctx.lineTo(lx - 0.14, top + 0.1);
      ctx.closePath();
      fillStroke(ctx, sh ? shade(WHITE, -0.12) : WHITE, lwu, ink);
      ctx.fillStyle = SPOT;
      ctx.beginPath();
      ctx.rect(lx - 0.14, top, 0.28, 0.12);
      ctx.fill();
    }
    // bindings
    ctx.fillStyle = ink;
    ctx.fillRect(wx - 0.22, top - 0.02, 0.5, 0.05);
  });

  // ---- udder (a silly pink bump under the belly) ----
  ell(ctx, torsoX - 0.45, -R + 0.02, 0.2, 0.17);
  fillStroke(ctx, PINK, lwu * 0.9, ink);

  // ---- torso with spots ----
  ctx.save();
  ell(ctx, torsoX, 0, 1.15, R);
  ctx.clip();
  ell(ctx, torsoX, 0, 1.15, R);
  ctx.fillStyle = WHITE;
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.10)';
  ctx.fillRect(torsoX - 1.3, -R - 0.1, 2.6, R * 0.55);
  ctx.fillStyle = SPOT;
  for (const [sx, sy, rx, ry, rot] of [[-0.75, 0.12, 0.34, 0.26, 0.3], [-0.25, -0.18, 0.3, 0.22, -0.4], [0.2, 0.3, 0.4, 0.22, 0.6], [0.5, -0.28, 0.2, 0.17, 0], [-0.5, 0.46, 0.22, 0.14, 0.2], [-1.0, -0.2, 0.2, 0.22, 0]]) {
    ell(ctx, torsoX + sx, sy * (R / 0.62), rx, ry, rot);
    ctx.fill();
  }
  ctx.restore();
  ell(ctx, torsoX, 0, 1.15, R);
  ctx.lineWidth = lwu;
  ctx.strokeStyle = ink;
  ctx.stroke();

  // ---- rocket booster strapped on the back ----
  {
    const bx0 = nozX + 0.02, bx1 = -0.28, r = 0.2;
    // fins
    ctx.beginPath();
    ctx.moveTo(bx0 + 0.45, ry0 + r - 0.02);
    ctx.lineTo(bx0 + 0.05, ry0 + r + 0.32);
    ctx.lineTo(bx0 - 0.02, ry0 + r - 0.02);
    ctx.closePath();
    fillStroke(ctx, shade(rocketCol, -0.2), lwu * 0.9, ink);
    // nozzle
    ctx.beginPath();
    ctx.moveTo(bx0 + 0.12, ry0 + r * 0.7);
    ctx.lineTo(bx0 - 0.05, ry0 + r * 0.95);
    ctx.lineTo(bx0 - 0.05, ry0 - r * 0.95);
    ctx.lineTo(bx0 + 0.12, ry0 - r * 0.7);
    ctx.closePath();
    fillStroke(ctx, '#4a4752', lwu * 0.9, ink);
    // body
    ctx.beginPath();
    ctx.moveTo(bx0 + 0.1, ry0 - r);
    ctx.lineTo(bx1, ry0 - r);
    ctx.lineTo(bx1, ry0 + r);
    ctx.lineTo(bx0 + 0.1, ry0 + r);
    ctx.closePath();
    fillStroke(ctx, rocketCol, lwu, ink);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(bx0 + 0.12, ry0 + r * 0.35, bx1 - bx0 - 0.12, r * 0.28);
    // white bands
    ctx.fillStyle = WHITE;
    ctx.fillRect(bx0 + 0.3, ry0 - r, 0.14, r * 2);
    ctx.fillRect(bx1 - 0.42, ry0 - r, 0.14, r * 2);
    ctx.strokeStyle = ink;
    ctx.lineWidth = lwu * 0.5;
    ctx.strokeRect(bx0 + 0.3, ry0 - r, 0.14, r * 2);
    ctx.strokeRect(bx1 - 0.42, ry0 - r, 0.14, r * 2);
    // nose cone
    ctx.beginPath();
    ctx.moveTo(bx1, ry0 - r);
    ctx.quadraticCurveTo(bx1 + 0.3, ry0 - r * 0.7, bx1 + 0.38, ry0);
    ctx.quadraticCurveTo(bx1 + 0.3, ry0 + r * 0.7, bx1, ry0 + r);
    ctx.closePath();
    fillStroke(ctx, WHITE, lwu, ink);
    // porthole with a tiny star (it is a booster, not a window: a happy sticker)
    ctx.beginPath();
    ctx.arc((bx0 + bx1) / 2 + 0.02, ry0, 0.085, 0, TAU);
    fillStroke(ctx, '#bfe9ff', lwu * 0.7, ink);
    // straps over the back
    ctx.fillStyle = '#3a2f3f';
    for (const sx of [bx0 + 0.55, bx1 - 0.6]) {
      ctx.beginPath();
      ctx.moveTo(sx - 0.05, ry0 - r + 0.01);
      ctx.lineTo(sx + 0.05, ry0 - r + 0.01);
      ctx.lineTo(sx + 0.08, ry0 - r - 0.1);
      ctx.lineTo(sx - 0.08, ry0 - r - 0.1);
      ctx.closePath();
      ctx.fill();
    }
  }

  // ---- head (the happy bit) ----
  const hx = 1.15, hy = 0.3 + bob + air * 0.06;
  // far ear and horns first
  const earAng = (dir, extra) => Math.PI + 0.55 - k * 0.6 - air * 0.35 + (still ? 0 : Math.sin(T * 9.5 + extra) * (0.1 + 0.2 * k)) * flap + dir;
  const ear = (px, py, a, scale, fill) => {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(0.26 * scale, 0, 0.3 * scale, 0.14 * scale, 0, 0, TAU);
    fillStroke(ctx, fill, lwu * 0.9, ink);
    ctx.beginPath();
    ctx.ellipse(0.28 * scale, 0, 0.17 * scale, 0.065 * scale, 0, 0, TAU);
    ctx.fillStyle = PINK;
    ctx.fill();
    ctx.restore();
  };
  ear(hx - 0.1, hy + 0.34, earAng(0.35, 1.3), 0.95, '#3a3744');
  // horns
  for (const [dx, dy] of [[-0.02, 0.38], [0.25, 0.36]]) {
    ctx.beginPath();
    ctx.moveTo(hx + dx - 0.07, hy + dy - 0.04);
    ctx.quadraticCurveTo(hx + dx - 0.1, hy + dy + 0.22, hx + dx + 0.06, hy + dy + 0.25);
    ctx.quadraticCurveTo(hx + dx + 0.07, hy + dy + 0.1, hx + dx + 0.09, hy + dy - 0.04);
    ctx.closePath();
    fillStroke(ctx, '#f6e6b8', lwu * 0.9, ink);
  }
  // head
  ell(ctx, hx, hy, 0.5, 0.44, 0.05);
  fillStroke(ctx, WHITE, lwu, ink);
  // black patch over the eye
  ctx.save();
  ell(ctx, hx, hy, 0.5, 0.44, 0.05);
  ctx.clip();
  ell(ctx, hx + 0.13, hy + 0.12, 0.27, 0.25, 0.3);
  ctx.fillStyle = SPOT;
  ctx.fill();
  ctx.restore();
  ell(ctx, hx, hy, 0.5, 0.44, 0.05);
  ctx.lineWidth = lwu;
  ctx.strokeStyle = ink;
  ctx.stroke();
  // muzzle
  ell(ctx, hx + 0.37, hy - 0.16, 0.3, 0.22, -0.1);
  fillStroke(ctx, PINK, lwu * 0.9, ink);
  for (const nx of [0.3, 0.46]) {
    ell(ctx, hx + nx, hy - 0.1, 0.034, 0.05, 0.2);
    ctx.fillStyle = '#7a3347';
    ctx.fill();
  }
  // mouth: a wide smile, or an open whee! in the air / on nitro
  const open = air > 0.35 || nitroOn;
  ctx.beginPath();
  if (open) {
    ctx.moveTo(hx + 0.2, hy - 0.26);
    ctx.quadraticCurveTo(hx + 0.38, hy - 0.5, hx + 0.58, hy - 0.26);
    ctx.quadraticCurveTo(hx + 0.38, hy - 0.3, hx + 0.2, hy - 0.26);
    ctx.closePath();
    fillStroke(ctx, '#8a1f3c', lwu * 0.8, ink);
    ell(ctx, hx + 0.39, hy - 0.4, 0.09, 0.05);
    ctx.fillStyle = '#ff7a96';
    ctx.fill();
  } else {
    ctx.moveTo(hx + 0.18, hy - 0.27);
    ctx.quadraticCurveTo(hx + 0.38, hy - 0.4, hx + 0.58, hy - 0.25);
    ctx.lineWidth = lwu * 0.9;
    ctx.strokeStyle = ink;
    ctx.stroke();
  }
  // cheek
  ell(ctx, hx + 0.02, hy - 0.12, 0.1, 0.06);
  ctx.fillStyle = 'rgba(255,120,150,0.55)';
  ctx.fill();
  // eye: big, shiny, delighted (squints shut with joy at top speed)
  const ex = hx + 0.22, ey = hy + 0.1;
  const blink = still ? 0 : (Math.sin(T * 1.3 + 2) > 0.985 ? 1 : 0);
  if (blink) {
    ctx.beginPath();
    ctx.arc(ex, ey, 0.1, Math.PI * 0.1, Math.PI * 0.9);
    ctx.lineWidth = lwu * 1.2;
    ctx.strokeStyle = WHITE;
    ctx.stroke();
  } else {
    ell(ctx, ex, ey, 0.13, 0.16);
    fillStroke(ctx, WHITE, lwu * 0.8, ink);
    ell(ctx, ex + 0.03, ey - 0.01, 0.075, 0.095);
    ctx.fillStyle = '#17141f';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex + 0.055, ey + 0.04, 0.03, 0, TAU);
    ctx.fillStyle = '#fff';
    ctx.fill();
  }
  // brow, up high
  ctx.beginPath();
  ctx.moveTo(ex - 0.12, ey + 0.2);
  ctx.quadraticCurveTo(ex, ey + 0.28, ex + 0.14, ey + 0.2);
  ctx.lineWidth = lwu * 0.8;
  ctx.strokeStyle = ink;
  ctx.stroke();
  // near ear
  ear(hx - 0.2, hy + 0.3, earAng(0, 0), 1.05, SPOT);
  // a little black ear tip for the near ear
  // (cow ears: the near one is spotted)
  // collar + cowbell (swings with speed and bumps)
  ctx.beginPath();
  ctx.moveTo(0.78, 0.5 + bob);
  ctx.quadraticCurveTo(1.0, 0.0, 0.78, -0.5);
  ctx.lineWidth = lwu * 2 + 0.1;
  ctx.strokeStyle = ink;
  ctx.stroke();
  ctx.lineWidth = 0.1;
  ctx.strokeStyle = '#e63946';
  ctx.stroke();
  {
    const sw = (still ? 0.1 : Math.sin(T * 10.5) * (0.18 + 0.3 * k)) - k * 0.25 + air * 0.2;
    ctx.save();
    ctx.translate(0.93, -0.38);
    ctx.rotate(sw);
    ctx.beginPath();
    ctx.moveTo(-0.1, 0);
    ctx.lineTo(0.1, 0);
    ctx.lineTo(0.15, -0.22);
    ctx.lineTo(-0.15, -0.22);
    ctx.closePath();
    fillStroke(ctx, '#ffd23f', lwu * 0.9, ink);
    ctx.beginPath();
    ctx.arc(0, -0.24, 0.05, 0, TAU);
    ctx.fillStyle = '#b8860b';
    ctx.fill();
    ctx.restore();
  }

  // ---- the rider ----
  {
    const sit = [0.3, R * 0.9 - 0.02]; // hips
    const lean = 0.2 + k * 0.3;
    const sh = [sit[0] + 0.26 + lean * 0.3, sit[1] + 0.6]; // shoulders
    const flutter = (still ? 0 : Math.sin(T * 12) * 0.05) * (0.3 + k);
    // scarf streaming back
    ctx.beginPath();
    ctx.moveTo(sh[0] - 0.05, sh[1] + 0.02);
    const sl = 0.5 + k * 0.8;
    ctx.quadraticCurveTo(sh[0] - sl * 0.5, sh[1] + 0.12 + flutter * 3, sh[0] - sl, sh[1] + 0.02 + flutter * 5);
    ctx.lineTo(sh[0] - sl, sh[1] - 0.12 + flutter * 5);
    ctx.quadraticCurveTo(sh[0] - sl * 0.5, sh[1] - 0.04 + flutter * 3, sh[0] - 0.05, sh[1] - 0.12);
    ctx.closePath();
    fillStroke(ctx, accent, lwu * 0.8, ink);
    // leg: thigh to the knee and a boot dangling down the cow's flank
    ctx.beginPath();
    ctx.moveTo(sit[0], sit[1]);
    ctx.lineTo(sit[0] + 0.3, sit[1] - 0.08);
    ctx.lineTo(sit[0] + 0.24, sit[1] - 0.5);
    ctx.lineWidth = lwu * 2 + 0.2;
    ctx.strokeStyle = ink;
    ctx.stroke();
    ctx.lineWidth = 0.2;
    ctx.strokeStyle = '#3b3f66';
    ctx.stroke();
    ell(ctx, sit[0] + 0.3, sit[1] - 0.56, 0.17, 0.09, -0.2);
    fillStroke(ctx, '#20202a', lwu * 0.8, ink);
    // torso
    ctx.beginPath();
    ctx.moveTo(sit[0] - 0.22, sit[1] - 0.04);
    ctx.quadraticCurveTo(sit[0] - 0.3, sit[1] + 0.4, sh[0] - 0.2, sh[1]);
    ctx.lineTo(sh[0] + 0.14, sh[1] - 0.02);
    ctx.quadraticCurveTo(sit[0] + 0.4, sit[1] + 0.2, sit[0] + 0.28, sit[1] - 0.08);
    ctx.closePath();
    fillStroke(ctx, '#2b2d42', lwu, ink);
    ctx.fillStyle = accent;
    ctx.fillRect(sit[0] - 0.2, sit[1] + 0.12, 0.6, 0.06);
    // arm reaching forward to hold a horn
    const hand = [hx - 0.02, hy + 0.55];
    ctx.beginPath();
    ctx.moveTo(sh[0] + 0.02, sh[1] - 0.08);
    ctx.lineTo((sh[0] + hand[0]) / 2 + 0.04, (sh[1] + hand[1]) / 2 - 0.14);
    ctx.lineTo(hand[0], hand[1]);
    ctx.lineWidth = lwu * 2 + 0.16;
    ctx.strokeStyle = ink;
    ctx.stroke();
    ctx.lineWidth = 0.16;
    ctx.strokeStyle = '#2b2d42';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(hand[0], hand[1], 0.095, 0, TAU);
    fillStroke(ctx, accent, lwu * 0.8, ink);
    // helmet + goggles
    const hr = 0.3, hcx = sh[0] + 0.1, hcy = sh[1] + 0.32;
    ctx.beginPath();
    ctx.arc(hcx, hcy, hr, 0, TAU);
    fillStroke(ctx, accent, lwu, ink);
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath();
    ctx.ellipse(hcx - 0.1, hcy + 0.14, 0.11, 0.05, 0.5, 0, TAU);
    ctx.fill();
    // face patch under the goggles
    ctx.save();
    ctx.beginPath();
    ctx.arc(hcx, hcy, hr - 0.01, 0, TAU);
    ctx.clip();
    ctx.fillStyle = '#ffd9b3';
    ctx.fillRect(hcx + 0.02, hcy - 0.3, 0.4, 0.34);
    ctx.restore();
    // goggle strap and lens
    ctx.beginPath();
    ctx.moveTo(hcx - hr + 0.02, hcy + 0.04);
    ctx.lineTo(hcx + hr - 0.02, hcy + 0.04);
    ctx.lineWidth = 0.075;
    ctx.strokeStyle = '#20202a';
    ctx.stroke();
    ell(ctx, hcx + 0.15, hcy + 0.04, 0.14, 0.12);
    fillStroke(ctx, '#9fe8ff', lwu * 0.9, ink);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(hcx + 0.11, hcy + 0.08, 0.035, 0, TAU);
    ctx.fill();
    // big grin
    ctx.beginPath();
    ctx.moveTo(hcx + 0.1, hcy - 0.14);
    ctx.quadraticCurveTo(hcx + 0.2, hcy - 0.24, hcx + 0.3, hcy - 0.12);
    ctx.lineWidth = lwu * 0.8;
    ctx.strokeStyle = ink;
    ctx.stroke();
  }

  ctx.restore();
}

function fillStyle2(ctx, fill, lw, stroke) { fillStroke(ctx, fill, lw, stroke); }

// ---------- Garage: the whole ride in car-local data coordinates ----------
function miniGeom(car) {
  const body = car.body || [[-1.7, -0.25], [1.7, 1.0]];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of body) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  return { minX, maxX, minY, maxY, wheels: car.wheels || [], color: car.color, accent: car.accent, outline: OUT };
}
export function paintMooRide(ctx, car, lw, t = 0) {
  ctx.save();
  drawMooRide(ctx, miniGeom(car), lw, t, false, { speed: 10, air: 0 });
  ctx.restore();
}
