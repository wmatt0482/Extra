// PLACEHOLDER (v4.3 core agent): the art agent's real src/game/mooArt.js replaces this file at merge. It only has the exports the build
// contract (docs/V4.3-MOO.md section 2-3) names: a brown blob for the cow + rider, and simple boxes for the props.
//   drawMooRide(ctx, g, lw, t, nitroOn, opts)   same arguments as drawChassis in car.js (g = carGeometry); chassis-local coordinates, +y up
//   paintMooRide(ctx, car, lw, t)               the Garage card (car-local data coordinates, +y up)
//   MOO_PROPS                                   { hay, milkcan, cheese, moonmilk, fence } each { w, h, draw(ctx, kind, def, w, h, seg, segs, lw, role) }
function blob(ctx, g, lw, t, nitroOn) {
  const [ex, ey] = g.exhaust;
  if (nitroOn) {
    ctx.fillStyle = '#ff7a2a';
    ctx.beginPath(); ctx.moveTo(ex, ey + 0.2); ctx.lineTo(ex - 1.2 - 0.3 * Math.sin(t * 40), ey); ctx.lineTo(ex, ey - 0.2); ctx.closePath(); ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(g.body[0][0], g.body[0][1]);
  for (let i = 1; i < g.body.length; i++) ctx.lineTo(g.body[i][0], g.body[i][1]);
  ctx.closePath();
  ctx.fillStyle = '#9a6a3c'; ctx.fill();
  ctx.lineWidth = lw; ctx.strokeStyle = '#2a1a0c'; ctx.lineJoin = 'round'; ctx.stroke();
  // skis under the "wheels" and a round rider head on top
  ctx.fillStyle = '#3a6ad8';
  for (const w of g.wheels) ctx.fillRect(w.x - 0.7, w.y - 0.12, 1.4, 0.18);
  ctx.beginPath(); ctx.arc((g.minX + g.maxX) / 2, g.maxY + 0.3, 0.28, 0, Math.PI * 2); ctx.fillStyle = '#ffd23f'; ctx.fill(); ctx.stroke();
}
export function drawMooRide(ctx, g, lw, t, nitroOn, opts = {}) { blob(ctx, g, lw, t, nitroOn); }
export function paintMooRide(ctx, car, lw, t = 0) {   // builds its own geometry; no car.js import
  const body = car.body;
  const xs = body.map((p) => p[0]), ys = body.map((p) => p[1]);
  blob(ctx, { body, wheels: car.wheels, exhaust: [Math.min(...xs), Math.min(...ys) + 0.4], minX: Math.min(...xs), maxX: Math.max(...xs), maxY: Math.max(...ys) }, lw, t, false);
}
export const MOO_SPLAT = { hay: ['#e3c25a', '#c9a23a'], milkcan: ['#ffffff', '#cfd6e4'], cheese: ['#ffd24a', '#f2b51c'], moonmilk: ['#ffffff', '#dfe8ff'], fence: ['#d9b27a', '#b98a52'] };
const box = (colour) => (ctx, kind, def, w, h, seg, segs, lw) => { ctx.fillStyle = colour; ctx.fillRect(-w / 2, -h / 2, w, h); ctx.lineWidth = lw; ctx.strokeStyle = '#2a1a0c'; ctx.strokeRect(-w / 2, -h / 2, w, h); };
export const MOO_PROPS = {
  hay: { w: 1.3, h: 1.3, mass: 0.1, cash: 30, color: '#e3c25a', label: 'Hay bale', splat: false, draw: box('#e3c25a') },
  milkcan: { w: 0.7, h: 1.2, mass: 0.15, cash: 40, color: '#cfd6e4', label: 'Milk can', splat: true, draw: box('#cfd6e4') },
  cheese: { w: 1.3, h: 1.0, mass: 0.12, cash: 55, color: '#ffd24a', label: 'Cheese wedge', splat: false, draw: box('#ffd24a') },
  moonmilk: { w: 0.8, h: 1.5, mass: 0.1, cash: 70, color: '#f4f8ff', label: 'Milk bottle', splat: true, draw: box('#f4f8ff') },
  fence: { w: 1.6, h: 0.9, mass: 0.05, cash: 20, color: '#d9b27a', label: 'Fence', splat: false, draw: box('#d9b27a') },
};
