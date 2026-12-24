// Procedural canvas textures. Two jobs:
//  1. stand-ins for every canonical material name, used only while G.mats or a texture set is missing;
//  2. textures the kit always owns: road paint, the window atlas, decals fallbacks, glow, puddle masks.
import * as THREE from 'three';
import { mulberry32 } from '../../core/util.js';

const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const tex = (c, { srgb = true, repeat = true, aniso = 8 } = {}) => {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t;
};
const hex2rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgb = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

/** Tileable value noise, size n, returns Float32Array in [0, 1]. */
function noise(n, cells, seed, octaves = 4) {
  const out = new Float32Array(n * n); let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const c = cells << o, rnd = mulberry32(seed + o * 101), grid = new Float32Array(c * c);
    for (let i = 0; i < grid.length; i++) grid[i] = rnd();
    const s = c / n;
    for (let y = 0; y < n; y++) {
      const fy = y * s, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), ya = (y0 % c) * c, yb = ((y0 + 1) % c) * c;
      for (let x = 0; x < n; x++) {
        const fx = x * s, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), xa = x0 % c, xb = (x0 + 1) % c;
        out[y * n + x] += amp * ((grid[ya + xa] * (1 - sx) + grid[ya + xb] * sx) * (1 - sy) + (grid[yb + xa] * (1 - sx) + grid[yb + xb] * sx) * sy);
      }
    }
    total += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}
/** Fill a canvas with a base colour modulated by noise (contrast c) plus fine grain. */
function mottle(ctx, n, base, seed, c = 0.25, grain = 0.06, cells = 4) {
  const [r, g, b] = hex2rgb(base), nz = noise(n, cells, seed), img = ctx.createImageData(n, n), d = img.data, rnd = mulberry32(seed * 7 + 1);
  for (let i = 0; i < n * n; i++) { const k = 1 + (nz[i] - 0.5) * 2 * c + (rnd() - 0.5) * 2 * grain; d[i * 4] = r * k; d[i * 4 + 1] = g * k; d[i * 4 + 2] = b * k; d[i * 4 + 3] = 255; }
  ctx.putImageData(img, 0, 0);
}

const PATTERNS = {
  mottle(ctx, n, o) { mottle(ctx, n, o.color, o.seed, o.contrast ?? 0.22, o.grain ?? 0.06, o.cells ?? 4); },
  speckle(ctx, n, o) {
    mottle(ctx, n, o.color, o.seed, 0.16, 0.16, 6); const rnd = mulberry32(o.seed);
    for (let i = 0; i < n * 3; i++) { const v = rnd(); ctx.fillStyle = v > 0.5 ? 'rgba(210,210,215,0.22)' : 'rgba(0,0,0,0.3)'; ctx.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 1.5, 1 + rnd() * 1.5); }
  },
  pavers(ctx, n, o, h) {
    mottle(ctx, n, o.color, o.seed, 0.14, 0.07, 8); const k = o.count || 4, s = n / k, rnd = mulberry32(o.seed);
    for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) { ctx.fillStyle = rgb(0, 0, 0, rnd() * 0.12); ctx.fillRect(x * s, y * s, s, s); }
    ctx.strokeStyle = 'rgba(20,20,22,0.75)'; ctx.lineWidth = Math.max(1.5, n / 256); h.fillStyle = '#fff'; h.fillRect(0, 0, n, n); h.strokeStyle = '#000'; h.lineWidth = ctx.lineWidth * 1.5;
    for (let i = 0; i <= k; i++) for (const c of [ctx, h]) { c.beginPath(); c.moveTo(i * s, 0); c.lineTo(i * s, n); c.moveTo(0, i * s); c.lineTo(n, i * s); c.stroke(); }
  },
  brick(ctx, n, o, h) {
    const rows = o.rows || 16, cols = o.cols || 6, bh = n / rows, bw = n / cols, m = Math.max(1.5, n / 220), rnd = mulberry32(o.seed), [r, g, b] = hex2rgb(o.color);
    mottle(ctx, n, o.mortar || '#77736c', o.seed, 0.1, 0.08, 16); h.fillStyle = '#000'; h.fillRect(0, 0, n, n);
    for (let y = 0; y < rows; y++) for (let x = -1; x < cols; x++) {
      const k = 0.78 + rnd() * 0.44, ox = (y % 2) * bw * 0.5, px = x * bw + ox + m / 2, py = y * bh + m / 2;
      ctx.fillStyle = rgb(r * k, g * k * (0.94 + rnd() * 0.12), b * k); ctx.fillRect(px, py, bw - m, bh - m);
      if (rnd() < 0.18) { ctx.fillStyle = rgb(0, 0, 0, 0.18); ctx.fillRect(px, py, bw - m, bh - m); }
      h.fillStyle = rgb(200 + rnd() * 55, 200, 200); h.fillRect(px, py, bw - m, bh - m);
    }
    const nz = noise(n, 8, o.seed + 5), img = ctx.getImageData(0, 0, n, n), d = img.data;
    for (let i = 0; i < n * n; i++) { const k = 0.86 + nz[i] * 0.28; d[i * 4] *= k; d[i * 4 + 1] *= k; d[i * 4 + 2] *= k; }
    ctx.putImageData(img, 0, 0);
  },
  panel(ctx, n, o, h) {
    mottle(ctx, n, o.color, o.seed, 0.16, 0.05, 4); const k = o.count || 2, s = n / k;
    h.fillStyle = '#fff'; h.fillRect(0, 0, n, n);
    for (const c of [ctx, h]) { c.strokeStyle = c === ctx ? 'rgba(15,15,18,0.7)' : '#000'; c.lineWidth = Math.max(2, n / 128); for (let i = 0; i <= k; i++) { c.beginPath(); c.moveTo(i * s, 0); c.lineTo(i * s, n); c.moveTo(0, i * s * (o.wide ? 0.5 : 1)); c.lineTo(n, i * s * (o.wide ? 0.5 : 1)); c.stroke(); } }
    const rnd = mulberry32(o.seed); // streaks
    for (let i = 0; i < 14; i++) { const x = rnd() * n, w = 2 + rnd() * 10, g = ctx.createLinearGradient(0, 0, 0, n * (0.3 + rnd() * 0.6)); g.addColorStop(0, 'rgba(10,10,10,0.22)'); g.addColorStop(1, 'rgba(10,10,10,0)'); ctx.fillStyle = g; ctx.fillRect(x, 0, w, n); }
  },
  ribs(ctx, n, o, h) {
    mottle(ctx, n, o.color, o.seed, o.rust ? 0.4 : 0.12, 0.05, 4); const k = o.count || 8, s = n / k;
    for (let i = 0; i < k; i++) {
      const g = ctx.createLinearGradient(i * s, 0, (i + 1) * s, 0); g.addColorStop(0, 'rgba(0,0,0,0.38)'); g.addColorStop(0.5, 'rgba(255,255,255,0.14)'); g.addColorStop(1, 'rgba(0,0,0,0.38)'); ctx.fillStyle = g; ctx.fillRect(i * s, 0, s, n);
      const g2 = h.createLinearGradient(i * s, 0, (i + 1) * s, 0); g2.addColorStop(0, '#000'); g2.addColorStop(0.5, '#fff'); g2.addColorStop(1, '#000'); h.fillStyle = g2; h.fillRect(i * s, 0, s, n);
    }
    if (o.rust) { const nz = noise(n, 4, o.seed + 9), img = ctx.getImageData(0, 0, n, n), d = img.data; for (let i = 0; i < n * n; i++) if (nz[i] > 0.52) { const k2 = Math.min(1, (nz[i] - 0.52) * 6); d[i * 4] = d[i * 4] * (1 - k2) + 120 * k2; d[i * 4 + 1] = d[i * 4 + 1] * (1 - k2) + 62 * k2; d[i * 4 + 2] = d[i * 4 + 2] * (1 - k2) + 30 * k2; } ctx.putImageData(img, 0, 0); }
  },
  planks(ctx, n, o, h) {
    const k = o.count || 6, s = n / k, rnd = mulberry32(o.seed), [r, g, b] = hex2rgb(o.color); h.fillStyle = '#fff'; h.fillRect(0, 0, n, n);
    for (let i = 0; i < k; i++) {
      const t = 0.8 + rnd() * 0.4; ctx.fillStyle = rgb(r * t, g * t, b * t); ctx.fillRect(i * s, 0, s, n);
      for (let j = 0; j < 40; j++) { ctx.fillStyle = rgb(0, 0, 0, 0.05 + rnd() * 0.08); ctx.fillRect(i * s + rnd() * s, 0, 1, n); }
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(i * s, 0, Math.max(1.5, n / 200), n); h.fillStyle = '#000'; h.fillRect(i * s, 0, Math.max(2, n / 128), n);
      const cut = rnd() * n; ctx.fillRect(i * s, cut, s, Math.max(1.5, n / 256));
    }
  },
  grid(ctx, n, o, h) {
    mottle(ctx, n, o.color, o.seed, 0.06, 0.03, 4); const k = o.count || 4, s = n / k; h.fillStyle = '#fff'; h.fillRect(0, 0, n, n);
    for (const c of [ctx, h]) { c.strokeStyle = c === ctx ? (o.line || 'rgba(60,60,62,0.8)') : '#000'; c.lineWidth = Math.max(1.5, n / 200); for (let i = 0; i <= k; i++) { c.beginPath(); c.moveTo(i * s, 0); c.lineTo(i * s, n); c.moveTo(0, i * s); c.lineTo(n, i * s); c.stroke(); } }
  },
  diamond(ctx, n, o, h) {
    mottle(ctx, n, o.color, o.seed, 0.1, 0.05, 4); h.fillStyle = '#000'; h.fillRect(0, 0, n, n); const k = 8, s = n / k;
    for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) for (const c of [ctx, h]) {
      c.save(); c.translate((x + 0.5) * s, (y + 0.5) * s); c.rotate(((x + y) % 2 ? 1 : -1) * Math.PI / 4); c.fillStyle = c === ctx ? 'rgba(255,255,255,0.16)' : '#fff'; c.fillRect(-s * 0.36, -s * 0.07, s * 0.72, s * 0.14); c.restore();
    }
  },
  stripes(ctx, n) {
    ctx.fillStyle = '#d9a514'; ctx.fillRect(0, 0, n, n); ctx.fillStyle = '#15151a'; const s = n / 4;
    for (let i = -4; i < 8; i++) { ctx.beginPath(); ctx.moveTo(i * s, 0); ctx.lineTo(i * s + s / 2, 0); ctx.lineTo(i * s + s / 2 + n, n); ctx.lineTo(i * s + n, n); ctx.fill(); }
    const g = ctx.getImageData(0, 0, n, n), d = g.data, nz = noise(n, 8, 77); for (let i = 0; i < n * n; i++) { const k = 0.75 + nz[i] * 0.4; d[i * 4] *= k; d[i * 4 + 1] *= k; d[i * 4 + 2] *= k; } ctx.putImageData(g, 0, 0);
  },
  chainlink(ctx, n) {
    ctx.clearRect(0, 0, n, n); ctx.strokeStyle = '#9aa0a6'; ctx.lineWidth = n / 42; const k = 6, s = n / k;
    for (let i = -k; i <= k * 2; i++) { ctx.beginPath(); ctx.moveTo(i * s, 0); ctx.lineTo(i * s + n, n); ctx.moveTo(i * s, 0); ctx.lineTo(i * s - n, n); ctx.stroke(); }
  },
  grate(ctx, n) {
    ctx.clearRect(0, 0, n, n); ctx.fillStyle = '#4b5057'; const k = 8, s = n / k;
    for (let i = 0; i < k; i++) { ctx.fillRect(i * s, 0, s * 0.22, n); } for (let i = 0; i < 2; i++) ctx.fillRect(0, i * n / 2, n, s * 0.3);
  },
  facade(ctx, n, o, h, e) {
    // two bays by two storeys of wall with windows; emissive canvas `e` holds the lit panes
    mottle(ctx, n, o.color, o.seed, 0.14, 0.05, 6); e.fillStyle = '#000'; e.fillRect(0, 0, n, n); const rnd = mulberry32(o.seed);
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
      const wx = (x + 0.5) * n / 2, wy = (y + 0.5) * n / 2, ww = n * (o.glass ? 0.42 : 0.2), wh = n * (o.glass ? 0.36 : 0.24);
      ctx.fillStyle = '#1b2026'; ctx.fillRect(wx - ww / 2 - 3, wy - wh / 2 - 3, ww + 6, wh + 6); ctx.fillStyle = '#0d1218'; ctx.fillRect(wx - ww / 2, wy - wh / 2, ww, wh);
      ctx.fillStyle = 'rgba(160,160,160,0.5)'; ctx.fillRect(wx - ww / 2 - 6, wy + wh / 2 + 3, ww + 12, 5);
      if (rnd() < 0.55) { e.fillStyle = rnd() < 0.7 ? '#ffd9a0' : '#cfe4ff'; e.globalAlpha = 0.5 + rnd() * 0.5; e.fillRect(wx - ww / 2, wy - wh / 2, ww, wh); e.globalAlpha = 1; }
    }
  },
};

// name -> [pattern, colour, roughness, metalness, tile (m), surface, extra]
const DEFS = {
  asphalt: ['speckle', '#26282c', 0.62, 0, 4, 'asphalt'], asphalt_worn: ['speckle', '#34353a', 0.8, 0, 4, 'asphalt'],
  sidewalk: ['pavers', '#7b7c80', 0.85, 0, 2.4, 'concrete', { count: 4 }], concrete: ['mottle', '#888884', 0.88, 0, 4, 'concrete'],
  concrete_dirty: ['mottle', '#6c6a64', 0.9, 0, 4, 'concrete', { contrast: 0.4 }], concrete_floor: ['mottle', '#77787a', 0.6, 0, 4, 'concrete', { contrast: 0.12 }],
  gravel: ['speckle', '#6f6a62', 1, 0, 3, 'gravel'], dirt: ['mottle', '#4a3f33', 1, 0, 4, 'dirt', { contrast: 0.35 }], grass: ['mottle', '#3a5230', 1, 0, 3, 'grass', { contrast: 0.4, grain: 0.2 }],
  cobble: ['pavers', '#5c5a58', 0.8, 0, 1.2, 'concrete', { count: 6 }], roof_tar: ['mottle', '#232427', 0.9, 0, 4, 'concrete'], roof_gravel: ['speckle', '#5a5853', 1, 0, 3, 'gravel'],
  brick_red: ['brick', '#8a4636', 0.9, 0, 1.4, 'brick'], brick_dark: ['brick', '#4f3a33', 0.9, 0, 1.4, 'brick'], brick_painted: ['brick', '#b9b4a6', 0.8, 0, 1.4, 'brick', { mortar: '#a9a498' }],
  plaster: ['mottle', '#b5ad9c', 0.9, 0, 4, 'concrete', { contrast: 0.1 }], plaster_worn: ['mottle', '#9d9484', 0.92, 0, 4, 'concrete', { contrast: 0.3 }],
  concrete_panel: ['panel', '#8d8d8a', 0.85, 0, 3, 'concrete', { count: 2 }], concrete_block: ['brick', '#8c8b86', 0.9, 0, 1.6, 'concrete', { rows: 8, cols: 4, mortar: '#6f6e6a' }],
  corrugated_steel: ['ribs', '#7d868c', 0.5, 0.7, 1.2, 'metal', { count: 8 }], corrugated_rust: ['ribs', '#6c6e6c', 0.75, 0.5, 1.2, 'metal', { count: 8, rust: 1 }],
  metal_painted: ['mottle', '#c9cbcc', 0.5, 0.4, 2, 'metal', { contrast: 0.06, grain: 0.03 }], metal_plate: ['panel', '#6d7379', 0.45, 0.8, 2, 'metal', { count: 2 }],
  metal_rust: ['mottle', '#6e4a31', 0.85, 0.4, 2, 'metal', { contrast: 0.5 }], diamond_plate: ['diamond', '#70767c', 0.45, 0.85, 1, 'metal'], steel_brushed: ['mottle', '#9aa0a6', 0.35, 0.9, 2, 'metal', { contrast: 0.05, grain: 0.05 }],
  wood_planks: ['planks', '#7a5a3c', 0.8, 0, 1.6, 'wood'], wood_crate: ['planks', '#8f7148', 0.8, 0, 1, 'wood', { count: 5 }], plywood: ['mottle', '#a8885a', 0.8, 0, 2.4, 'wood', { contrast: 0.2 }],
  tiles_white: ['grid', '#d8d9d6', 0.3, 0, 0.6, 'tile', { count: 4 }], tiles_floor: ['grid', '#6b675f', 0.5, 0, 1.2, 'tile', { count: 4 }], carpet: ['mottle', '#3f4a58', 1, 0, 2, 'carpet', { grain: 0.2 }],
  drywall: ['mottle', '#c4c2ba', 0.92, 0, 4, 'concrete', { contrast: 0.06 }], ceiling_tiles: ['grid', '#bfbfb8', 0.95, 0, 1.2, 'concrete', { count: 2, line: 'rgba(90,90,90,0.8)' }],
  facade_brick_apartments: ['facade', '#7d4435', 0.85, 0, 6.4, 'brick'], facade_brick_old: ['facade', '#5d4037', 0.9, 0, 6.4, 'brick'], facade_office_glass: ['facade', '#39424c', 0.3, 0.3, 6.4, 'glass', { glass: 1 }],
  facade_office_concrete: ['facade', '#85857f', 0.85, 0, 6.4, 'concrete'], facade_industrial: ['facade', '#6a7074', 0.7, 0.3, 6.4, 'metal'], facade_stucco: ['facade', '#a89e8a', 0.9, 0, 6.4, 'concrete'],
  glass: [null, '#8fb0c0', 0.06, 0, 2, 'glass', { opacity: 0.28 }], glass_dirty: ['mottle', '#8a9a98', 0.3, 0, 2, 'glass', { opacity: 0.5, contrast: 0.4 }],
  chainlink: ['chainlink', '#ffffff', 0.5, 0.8, 0.5, 'metal', { alpha: 1 }], metal_grate: ['grate', '#ffffff', 0.5, 0.8, 0.5, 'grate', { alpha: 1 }],
  water: [null, '#0c1820', 0.08, 0.2, 8, 'water'], rubber: [null, '#141416', 0.9, 0, 1, 'plastic'], plastic: [null, '#d0d0d0', 0.5, 0, 1, 'plastic'], fabric: ['mottle', '#b0b0b0', 1, 0, 1, 'carpet', { grain: 0.15 }],
  cardboard: ['mottle', '#9a7a52', 0.9, 0, 1, 'wood', { contrast: 0.12 }], tarp: ['mottle', '#2f4f7a', 0.7, 0, 2, 'plastic', { contrast: 0.2 }], screen: [null, '#07090b', 0.12, 0.2, 1, 'glass'],
  chrome: [null, '#e8eaec', 0.08, 1, 1, 'metal'], copper: [null, '#b87333', 0.3, 1, 1, 'metal'], ceramic: [null, '#e4e2dc', 0.2, 0, 1, 'tile'],
  hazard_stripes: ['stripes', '#ffffff', 0.6, 0.1, 0.8, 'metal'], emissive: [null, '#ffffff', 1, 0, 1, 'glass', { basic: 1 }],
  robot_armor: [null, '#d8d6cf', 0.4, 0.3, 1, 'metal'], robot_dark: [null, '#1d1f23', 0.5, 0.6, 1, 'metal'], robot_joint: [null, '#30343a', 0.4, 0.8, 1, 'metal'],
  gun_polymer: [null, '#202226', 0.6, 0, 1, 'plastic'], gun_metal: [null, '#3a3d42', 0.35, 0.9, 1, 'metal'],
};

/** Build the stand-in material for a canonical name (or a neutral grey for unknown names). */
export function fallbackMaterial(name) {
  if (name.startsWith('decal_')) return { mat: decalMaterial(name), tile: 1, surface: 'concrete' };
  const d = DEFS[name] || ['mottle', '#8a8a8a', 0.8, 0, 2, 'concrete'];
  const [pattern, color, roughness, metalness, tile, surface, o = {}] = d, seed = [...name].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0;
  if (o.basic) return { mat: new THREE.MeshBasicMaterial({ color }), tile, surface };
  const p = { roughness, metalness };
  if (pattern) {
    const n = 512, c = canvas(n), hc = canvas(n), ec = canvas(n), hx = hc.getContext('2d'); let usedH = false;
    const hProxy = new Proxy(hx, { get(t, k) { usedH = true; const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; }, set(t, k, v) { usedH = true; t[k] = v; return true; } });
    PATTERNS[pattern](c.getContext('2d', { willReadFrequently: true }), n, { color, seed, ...o }, hProxy, ec.getContext('2d'));
    p.map = tex(c);
    if (usedH && pattern !== 'facade') { p.bumpMap = tex(hc, { srgb: false }); p.bumpScale = pattern === 'ribs' ? 3 : 1.5; }
    if (pattern === 'facade') { p.emissiveMap = tex(ec); p.emissive = new THREE.Color(0xffffff); p.emissiveIntensity = 0; }
    if (o.alpha) { p.alphaTest = 0.4; p.side = THREE.DoubleSide; }
  } else p.color = new THREE.Color(color);
  if (o.opacity) { p.transparent = true; p.opacity = o.opacity; p.depthWrite = false; if (!pattern) p.color = new THREE.Color(color); }
  const mat = new THREE.MeshStandardMaterial(p); mat.name = 'kit-fallback:' + name;
  return { mat, tile, surface };
}

// ---- decals ---------------------------------------------------------------------------------------
const DECALS = {
  crack(x, n, r) { x.strokeStyle = 'rgba(8,8,10,0.9)'; for (let k = 0; k < 3; k++) { let px = n * (0.2 + r() * 0.6), py = n * 0.05, a = Math.PI / 2 + (r() - 0.5); x.lineWidth = 1.5 + r() * 2; x.beginPath(); x.moveTo(px, py); for (let i = 0; i < 40; i++) { a += (r() - 0.5) * 0.9; px += Math.cos(a) * n * 0.03; py += Math.sin(a) * n * 0.03; x.lineTo(px, py); if (r() < 0.12) { x.stroke(); x.lineWidth *= 0.7; x.beginPath(); x.moveTo(px, py); } } x.stroke(); } },
  stain(x, n, r) { blobs(x, n, r, 'rgba(18,16,14,', 26, 0.35); },
  leak(x, n, r) { for (let i = 0; i < 9; i++) { const px = n * (0.15 + r() * 0.7), w = n * (0.02 + r() * 0.06), g = x.createLinearGradient(0, 0, 0, n * (0.5 + r() * 0.5)); g.addColorStop(0, 'rgba(20,16,10,0.75)'); g.addColorStop(1, 'rgba(20,16,10,0)'); x.fillStyle = g; x.fillRect(px, 0, w, n); } },
  oil(x, n, r) { blobs(x, n, r, 'rgba(4,4,6,', 12, 0.8); },
  manhole(x, n) { x.fillStyle = '#2c2e31'; x.beginPath(); x.arc(n / 2, n / 2, n * 0.48, 0, 7); x.fill(); x.strokeStyle = '#17181a'; x.lineWidth = n * 0.03; x.beginPath(); x.arc(n / 2, n / 2, n * 0.44, 0, 7); x.stroke(); x.lineWidth = n * 0.012; for (let i = 1; i < 5; i++) { x.beginPath(); x.arc(n / 2, n / 2, n * 0.085 * i, 0, 7); x.stroke(); } for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; x.beginPath(); x.moveTo(n / 2 + Math.cos(a) * n * 0.1, n / 2 + Math.sin(a) * n * 0.1); x.lineTo(n / 2 + Math.cos(a) * n * 0.4, n / 2 + Math.sin(a) * n * 0.4); x.stroke(); } },
  tiremarks(x, n, r) { for (const ox of [0.3, 0.62]) { x.strokeStyle = 'rgba(6,6,8,0.7)'; x.lineWidth = n * 0.07; x.beginPath(); x.moveTo(n * ox, 0); x.bezierCurveTo(n * (ox + 0.1), n * 0.3, n * (ox - 0.12), n * 0.7, n * (ox + 0.05), n); x.stroke(); } fade(x, n, r); },
  damage(x, n, r) { blobs(x, n, r, 'rgba(30,28,26,', 18, 0.7); x.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(${90 + r() * 60},${80 + r() * 50},${70 + r() * 40},0.5)`; x.fillRect(r() * n, r() * n, 3 + r() * 9, 3 + r() * 9); } x.globalCompositeOperation = 'source-over'; },
  grime(x, n, r) { const g = x.createLinearGradient(0, n, 0, 0); g.addColorStop(0, 'rgba(12,11,10,0.8)'); g.addColorStop(1, 'rgba(12,11,10,0)'); x.fillStyle = g; x.fillRect(0, 0, n, n); x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(0,0,0,${r() * 0.5})`; x.fillRect(r() * n, 0, 4 + r() * 20, n); } x.globalCompositeOperation = 'source-over'; },
  leaves(x, n, r) { for (let i = 0; i < 90; i++) { x.save(); x.translate(n * (0.1 + r() * 0.8), n * (0.1 + r() * 0.8)); x.rotate(r() * 7); x.fillStyle = `rgb(${90 + r() * 70},${55 + r() * 50},${20 + r() * 20})`; x.beginPath(); x.ellipse(0, 0, n * 0.022, n * 0.011, 0, 0, 7); x.fill(); x.restore(); } },
  scorch(x, n) { const g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); g.addColorStop(0, 'rgba(0,0,0,0.92)'); g.addColorStop(0.5, 'rgba(8,6,4,0.6)'); g.addColorStop(1, 'rgba(8,6,4,0)'); x.fillStyle = g; x.fillRect(0, 0, n, n); },
};
function blobs(x, n, r, col, count, alpha) { for (let i = 0; i < count; i++) { const px = n * (0.25 + r() * 0.5), py = n * (0.25 + r() * 0.5), rad = n * (0.06 + r() * 0.2), g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, col + alpha + ')'); g.addColorStop(1, col + '0)'); x.fillStyle = g; x.fillRect(0, 0, n, n); } }
function fade(x, n) { x.globalCompositeOperation = 'destination-in'; const g = x.createLinearGradient(0, 0, 0, n); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.3, 'rgba(0,0,0,1)'); g.addColorStop(0.7, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, n, n); x.globalCompositeOperation = 'source-over'; }
function decalMaterial(name) {
  const m = /^decal_([a-z]+)(?:_(\d+))?$/.exec(name), type = m?.[1] || 'stain', v = +(m?.[2] || 1);
  const n = 256, c = canvas(n), x = c.getContext('2d'); (DECALS[type] || DECALS.stain)(x, n, mulberry32(type.length * 977 + v * 131));
  const mat = new THREE.MeshStandardMaterial({ map: tex(c, { repeat: false }), transparent: true, depthWrite: false, roughness: type === 'oil' ? 0.25 : 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  mat.name = 'kit-fallback:' + name; return mat;
}

// ---- textures the kit always owns ---------------------------------------------------------------
/** Worn road paint: white base (tinted by vertex colour) with chipped alpha. */
export function paintTexture() {
  const n = 256, c = canvas(n), x = c.getContext('2d'), nz = noise(n, 16, 4242, 3), img = x.createImageData(n, n), d = img.data, r = mulberry32(99);
  for (let i = 0; i < n * n; i++) { const v = 215 + r() * 40; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = nz[i] < 0.36 ? 0 : nz[i] < 0.44 ? 130 : 255; }
  x.putImageData(img, 0, 0); return tex(c);
}
/** Irregular puddle mask (alpha) used by kit.puddle. */
export function puddleTexture(seed = 1) {
  const n = 256, c = canvas(n), x = c.getContext('2d'), nz = noise(n, 3, 600 + seed, 3), img = x.createImageData(n, n), d = img.data;
  for (let y = 0; y < n; y++) for (let xx = 0; xx < n; xx++) {
    const i = y * n + xx, dx = (xx / n - 0.5) * 2, dy = (y / n - 0.5) * 2, k = 1 - Math.hypot(dx, dy) + (nz[i] - 0.5) * 0.9;
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; d[i * 4 + 3] = Math.max(0, Math.min(1, (k - 0.22) * 9)) * 255;
  }
  x.putImageData(img, 0, 0); return tex(c, { repeat: false });
}
/** Soft radial falloff (white, alpha) for light pools. */
export function radialTexture() {
  const n = 128, c = canvas(n), x = c.getContext('2d'), g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.62)'); g.addColorStop(0.6, 'rgba(255,255,255,0.16)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, n, n); return tex(c, { repeat: false });
}

/**
 * Window atlas: 8 columns by 4 rows. Rows: 0 sash (homes), 1 office, 2 industrial multi-pane, 3 shopfront.
 * Columns 0-3 stay dark; 4-7 glow when their power zone is on. Returns { map, emissiveMap, roughnessMap }.
 */
export function windowAtlas() {
  const W = 1024, H = 1024, cw = W / 8, ch = H / 4, c = canvas(W, H), e = canvas(W, H), rc = canvas(W, H);
  const x = c.getContext('2d'), ex = e.getContext('2d'), rx = rc.getContext('2d'), r = mulberry32(20481);
  ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H); rx.fillStyle = '#b0b0b0'; rx.fillRect(0, 0, W, H);
  for (let row = 0; row < 4; row++) for (let col = 0; col < 8; col++) {
    const ox = col * cw, oy = row * ch, lit = col >= 4, f = row === 2 ? 5 : 7;       // frame px
    const frame = row === 0 ? ['#cfc8b8', '#8f8a7e', '#3b3f44', '#d9d4c6'][col % 4] : row === 1 ? '#2b3036' : row === 2 ? '#3a3d3b' : '#1f2328';
    x.fillStyle = frame; x.fillRect(ox, oy, cw, ch);
    const gx = ox + f, gy = oy + f, gw = cw - f * 2, gh = ch - f * 2;
    const g = x.createLinearGradient(0, gy, 0, gy + gh); g.addColorStop(0, '#18222c'); g.addColorStop(1, '#0a0f14'); x.fillStyle = g; x.fillRect(gx, gy, gw, gh);
    rx.fillStyle = '#101010'; rx.fillRect(gx, gy, gw, gh);
    const warm = ['#ffd79a', '#ffc27a', '#ffe6bd', '#bcd8ff'][col % 4];
    if (row === 0) {                                             // sash window with curtains or blinds
      const style = (col + (lit ? 1 : 0)) % 4;
      if (lit) { const lg = ex.createLinearGradient(0, gy, 0, gy + gh); lg.addColorStop(0, warm); lg.addColorStop(1, '#7a5a35'); ex.fillStyle = lg; ex.fillRect(gx, gy, gw, gh); }
      for (const [k, cx2] of [[x, 'rgba(60,66,74,0.55)'], [ex, 'rgba(0,0,0,0.45)']]) {
        k.fillStyle = cx2;
        if (style === 0) { k.fillRect(gx, gy, gw * 0.3, gh); k.fillRect(gx + gw * 0.7, gy, gw * 0.3, gh); }
        else if (style === 1) { k.fillRect(gx, gy, gw, gh * (0.3 + 0.3 * r())); }
        else if (style === 2) { for (let i = 0; i < 14; i++) k.fillRect(gx, gy + i * gh / 14, gw, gh / 34); }
      }
      if (lit && col === 7) { ex.fillStyle = 'rgba(40,60,110,0.5)'; ex.fillRect(gx, gy, gw, gh); }
      x.fillStyle = frame; x.fillRect(ox, oy + ch / 2 - 3, cw, 6); x.fillRect(ox + cw / 2 - 2, oy + ch / 2, 4, ch / 2);
      rx.fillStyle = '#b0b0b0'; rx.fillRect(ox, oy + ch / 2 - 3, cw, 6);
      if (lit) { ex.fillStyle = '#000'; ex.fillRect(ox, oy + ch / 2 - 3, cw, 6); ex.fillRect(ox + cw / 2 - 2, oy + ch / 2, 4, ch / 2); }
    } else if (row === 1) {                                      // office: ceiling strip lights, desks
      if (lit) {
        ex.fillStyle = col === 7 ? '#5d7fa8' : '#c9d9e8'; ex.globalAlpha = 0.55; ex.fillRect(gx, gy, gw, gh); ex.globalAlpha = 1;
        ex.fillStyle = '#f4faff'; for (let i = 0; i < 3; i++) ex.fillRect(gx + gw * 0.1, gy + gh * (0.08 + i * 0.07), gw * 0.8, gh * 0.02);
        ex.fillStyle = 'rgba(0,0,0,0.55)'; ex.fillRect(gx, gy + gh * 0.72, gw, gh * 0.28); for (let i = 0; i < 3; i++) ex.fillRect(gx + gw * (0.1 + i * 0.3), gy + gh * (0.5 + r() * 0.12), gw * 0.16, gh * 0.25);
      }
      if (col % 2) { x.fillStyle = 'rgba(70,78,88,0.5)'; x.fillRect(gx, gy, gw, gh * (0.2 + r() * 0.4)); if (lit) { ex.fillStyle = 'rgba(0,0,0,0.4)'; ex.fillRect(gx, gy, gw, gh * 0.3); } }
      x.fillStyle = frame; x.fillRect(ox + cw / 2 - 2, oy, 4, ch); if (lit) { ex.fillStyle = '#000'; ex.fillRect(ox + cw / 2 - 2, oy, 4, ch); }
    } else if (row === 2) {                                      // industrial steel window, small panes
      const nx = 4, ny = 6, pw = gw / nx, ph = gh / ny;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const v = r(); x.fillStyle = v < 0.12 ? '#06080a' : v < 0.25 ? '#2a3238' : `rgba(${30 + v * 30},${40 + v * 34},${46 + v * 30},1)`; x.fillRect(gx + i * pw, gy + j * ph, pw, ph);
        if (lit && v >= 0.12) { ex.fillStyle = col === 7 ? '#e9c98a' : '#cfe0c4'; ex.globalAlpha = 0.35 + v * 0.5; ex.fillRect(gx + i * pw, gy + j * ph, pw, ph); ex.globalAlpha = 1; }
      }
      x.fillStyle = frame; ex.fillStyle = '#000';
      for (let i = 1; i < nx; i++) { x.fillRect(gx + i * pw - 1.5, gy, 3, gh); if (lit) ex.fillRect(gx + i * pw - 1.5, gy, 3, gh); }
      for (let j = 1; j < ny; j++) { x.fillRect(gx, gy + j * ph - 1.5, gw, 3); if (lit) ex.fillRect(gx, gy + j * ph - 1.5, gw, 3); }
    } else {                                                     // shopfront: shelves, counter, posters
      if (lit) { const lg = ex.createLinearGradient(0, gy, 0, gy + gh); lg.addColorStop(0, warm); lg.addColorStop(1, '#5e4526'); ex.fillStyle = lg; ex.globalAlpha = 0.85; ex.fillRect(gx, gy, gw, gh); ex.globalAlpha = 1; }
      for (const k of [x, ex]) {
        for (let s = 0; s < 3; s++) {
          k.fillStyle = k === x ? 'rgba(30,34,40,0.9)' : 'rgba(0,0,0,0.75)'; const sy = gy + gh * (0.28 + s * 0.2); k.fillRect(gx + gw * 0.06, sy, gw * 0.88, gh * 0.02);
          for (let i = 0; i < 7; i++) { const bw = gw * (0.05 + r() * 0.06), bh = gh * (0.05 + r() * 0.1); k.fillStyle = k === x ? `rgba(${40 + r() * 50},${40 + r() * 50},${46 + r() * 50},0.9)` : `rgba(${r() * 120},${r() * 90},${r() * 70},0.7)`; k.fillRect(gx + gw * (0.08 + i * 0.12), sy - bh, bw, bh); }
        }
        k.fillStyle = k === x ? 'rgba(20,22,26,0.95)' : 'rgba(0,0,0,0.85)'; k.fillRect(gx, gy + gh * 0.84, gw, gh * 0.16);
      }
      if (col % 4 === 1) { x.fillStyle = '#b9b4a8'; x.fillRect(gx + gw * 0.3, gy + gh * 0.06, gw * 0.4, gh * 0.14); x.fillStyle = '#7a2a22'; x.font = `bold ${gh * 0.09}px sans-serif`; x.textAlign = 'center'; x.fillText('CLOSED', gx + gw / 2, gy + gh * 0.165); }
    }
    // glass streak highlight (reflection cue) on every pane
    x.save(); x.beginPath(); x.rect(gx, gy, gw, gh); x.clip(); x.fillStyle = 'rgba(190,215,235,0.07)'; x.beginPath(); x.moveTo(gx + gw * 0.1, gy + gh); x.lineTo(gx + gw * 0.55, gy); x.lineTo(gx + gw * 0.8, gy); x.lineTo(gx + gw * 0.35, gy + gh); x.fill(); x.restore();
  }
  return { map: tex(c, { repeat: false }), emissiveMap: tex(e, { repeat: false }), roughnessMap: tex(rc, { repeat: false, srgb: false }) };
}

/** Distant-skyline texture for kit.backdrop: storeys of 3.2 m, bays of 3.2 m, most windows dark. { map, emissiveMap }, tile 16 m. */
export function skylineTexture(seed = 5) {
  const n = 512, c = canvas(n), e = canvas(n), x = c.getContext('2d'), ex = e.getContext('2d'), r = mulberry32(seed), k = 5, s = n / k;
  const wall = ['#5b554d', '#4c463f', '#5d5148', '#474a4e'][Math.floor(r() * 4)];
  x.fillStyle = wall; x.fillRect(0, 0, n, n); ex.fillStyle = '#000'; ex.fillRect(0, 0, n, n);
  for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '200,190,170'},0.035)`; x.fillRect(r() * n, 0, 6 + r() * 30, n); }
  for (let j = 0; j < k; j++) {
    x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(0, j * s, n, 5);
    for (let i = 0; i < k; i++) {
      const wx = i * s + s * 0.26, wy = j * s + s * 0.22, ww = s * 0.48, wh = s * 0.54;
      x.fillStyle = r() < 0.3 ? '#2b2a28' : '#12161b'; x.fillRect(wx, wy, ww, wh); x.fillStyle = 'rgba(150,170,190,0.10)'; x.fillRect(wx, wy + wh * 0.45, ww, wh * 0.55); x.fillStyle = wall; x.fillRect(wx + ww / 2 - 2, wy, 4, wh);
      if (r() < 0.12) { ex.fillStyle = r() < 0.8 ? '#e8a860' : '#9fb8cc'; ex.globalAlpha = 0.4 + r() * 0.5; ex.fillRect(wx, wy, ww / 2 - 2, wh); ex.fillRect(wx + ww / 2 + 2, wy, ww / 2 - 2, wh); ex.globalAlpha = 1; }
    }
  }
  return { map: tex(c), emissiveMap: tex(e) };
}
export { canvas as makeCanvas, tex as makeTexture };
