// LIFE outfits: who a resident is (build, face, hair, clothes, all from a seed and a role) and how that is dressed
// on the body from body.js. Everyday clothes for an autumn night; nobody carries a brand.
import { mulberry32 } from '../core/util.js';
import { lock } from './headform.js';

const SKIN = ['#eac9b6', '#dcb195', '#c69a7e', '#ab7d62', '#8a614a', '#6d4a38', '#54392c'];
const HAIR = { black: '#2f2825', dark: '#4a352a', brown: '#79543a', auburn: '#96542f', sand: '#c9a673', grey: '#a5a19c', white: '#ddd9d2' };
const TOPS = ['#7a2f2b', '#2e4a63', '#c08a2e', '#4d6144', '#8b8f94', '#e2ded4', '#5b3f5e', '#28566a', '#b1583a', '#39404a', '#6d5b48', '#1f3a3a'];
const COATS = ['#2a3442', '#3d4a3a', '#54402f', '#23272e', '#7c3b2c', '#a3772f', '#4b5563', '#6b2e39', '#2e5057', '#8a7a63'];
const LEGS = ['#3b4d6b', '#2b3a52', '#1f2632', '#4a5a72', '#54493c', '#2c2d31', '#6a604f', '#3d4338'];
const SHOES = ['#22201f', '#5a3b28', '#d8d3c8', '#3a4350', '#7b2f2a', '#8b8272'];
const pick = (r, a) => a[Math.floor(r() * a.length)];

/** Piecewise-linear edge from [[degrees from the face, height], ...]. */
const edge = (pts) => (d) => { if (d <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (d <= pts[i][0]) { const a = pts[i - 1], b = pts[i], t = (d - a[0]) / (b[0] - a[0]), s = t * t * (3 - 2 * t); return a[1] + (b[1] - a[1]) * s; } return pts[pts.length - 1][1]; };
const EDGE = {
  crop: edge([[0, 1.7205], [16, 1.7195], [32, 1.7215], [46, 1.7130], [57, 1.6840], [67, 1.6540], [76, 1.6380], [84, 1.6400], [94, 1.672], [112, 1.668], [130, 1.612], [150, 1.588], [180, 1.580]]),
  high: edge([[0, 1.7265], [18, 1.7255], [34, 1.7280], [48, 1.7140], [60, 1.6760], [76, 1.648], [92, 1.674], [112, 1.668], [132, 1.612], [180, 1.584]]),
  bob: edge([[0, 1.712], [30, 1.706], [50, 1.680], [62, 1.600], [72, 1.548], [100, 1.532], [180, 1.522]]),
  long: edge([[0, 1.716], [28, 1.708], [50, 1.676], [64, 1.560], [76, 1.460], [100, 1.420], [140, 1.395], [180, 1.385]]),
  tied: edge([[0, 1.718], [30, 1.711], [52, 1.690], [70, 1.655], [82, 1.645], [94, 1.672], [112, 1.664], [132, 1.612], [180, 1.590]]),
  beanie: edge([[0, 1.694], [40, 1.688], [75, 1.668], [95, 1.662], [140, 1.640], [180, 1.628]]),
  cap: edge([[0, 1.698], [60, 1.692], [100, 1.684], [180, 1.662]]),
};

/**
 * Describe a resident. role: undefined (anyone) | 'dock' | 'tess' | 'venn' | 'sweeper' | 'porter' | 'worker'.
 * extra overrides any field, e.g. { vest, hat, skin }.
 */
export function makeDesign(seed, role, extra = {}) {
  const r = mulberry32((seed * 2654435761) >>> 0 || 1); for (let i = 0; i < 3; i++) r();
  const soft = r() < 0.5, old = r() < 0.24, big = r(), d = { seed, role, soft, old };
  d.height = (soft ? 0.915 : 0.965) + r() * 0.085 - (old ? 0.015 : 0);
  d.shape = soft
    ? { shoulder: 0.90 + big * 0.05, chest: 0.93 + big * 0.12, waist: 0.88 + big * 0.24, hip: 1.02 + big * 0.12, belly: big > 0.75 ? 0.02 : 0, bust: 0.018 + r() * 0.016, limb: 0.82 + big * 0.24, jaw: 0.93, nose: 0.86 }
    : { shoulder: 0.99 + big * 0.07, chest: 0.98 + big * 0.14, waist: 0.98 + big * 0.24, hip: 0.96 + big * 0.1, belly: big > 0.62 ? (big - 0.55) * 0.13 : 0, bust: 0, limb: 0.95 + big * 0.22, jaw: 1.02 + r() * 0.05, nose: 0.98 + r() * 0.24 };
  d.skin = pick(r, SKIN); const deep = SKIN.indexOf(d.skin) >= 4;
  d.hair = old ? pick(r, [HAIR.grey, HAIR.white, HAIR.grey]) : deep ? pick(r, [HAIR.black, HAIR.black, HAIR.dark]) : pick(r, [HAIR.black, HAIR.dark, HAIR.dark, HAIR.brown, HAIR.auburn, HAIR.sand]);
  d.style = soft ? pick(r, deep ? ['curls', 'afro', 'bun', 'tied', 'bob'] : ['bob', 'long', 'bun', 'tied', 'long', 'curls']) : pick(r, deep ? ['buzz', 'curlcrop', 'crop', 'buzz'] : old ? ['ring', 'crop', 'side'] : ['crop', 'side', 'curlcrop', 'side', 'buzz']);
  d.face = old ? 'face3' : soft ? 'face2' : r() < 0.42 ? 'face1' : 'face0';
  d.glasses = r() < (old ? 0.5 : 0.18);
  d.hat = r() < 0.2 ? pick(r, ['beanie', 'beanie', 'cap']) : null; d.hatColor = pick(r, TOPS);
  d.top = pick(r, ['hoodie', 'jacket', 'puffer', 'coat', 'shirt', 'plaid', 'knit', 'open', 'open']);
  d.topColor = d.top === 'jacket' || d.top === 'puffer' || d.top === 'coat' || d.top === 'open' ? pick(r, COATS) : pick(r, TOPS); d.under = pick(r, ['#d9d5cb', '#3a3f46', '#8a3a33', '#5c7a86', '#c5a45a']);
  d.scarf = r() < 0.2 ? pick(r, TOPS) : null;
  d.legs = soft && r() < 0.24 ? 'skirt' : pick(r, ['jeans', 'jeans', 'chino']); d.legsColor = d.legs === 'chino' ? pick(r, LEGS.slice(4)) : pick(r, LEGS.slice(0, 4)); if (d.legs === 'skirt') d.legsColor = pick(r, COATS);
  d.wide = r(); d.shoe = pick(r, SHOES); d.sole = d.shoe === '#22201f' || d.shoe === '#5a3b28' ? '#1a1917' : '#d9d5cc'; d.boot = d.sole === '#1a1917' ? 1 : 0;
  d.bag = r() < 0.16 ? pick(r, ['backpack', 'satchel']) : null; d.bagColor = pick(r, COATS); d.prop = null; d.apron = null; d.gloves = false;

  if (role === 'dock') Object.assign(d, { top: 'jacket', topColor: '#2c3540', vest: '#e06a14', hat: 'hard', hatColor: '#e8e3d4', legs: 'chino', legsColor: '#2f3844', shoe: '#2a211b', sole: '#15130f', boot: 1, bag: null, scarf: null, gloves: true, wide: 0.7 });
  if (role === 'worker') Object.assign(d, { top: 'jacket', topColor: '#24404a', vest: '#c8d01e', hat: 'hard', hatColor: '#e8e3d4', legs: 'chino', legsColor: '#24404a', shoe: '#2a211b', sole: '#15130f', boot: 1, bag: null, scarf: null, gloves: true, wide: 0.7 });
  if (role === 'sweeper') { d.prop = 'broom'; d.bag = null; d.top = pick(r, ['shirt', 'plaid', 'knit']); d.topColor = pick(r, TOPS); d.apron = pick(r, ['#2f4438', '#3d3a36', '#5a2e28']); if (d.legs === 'skirt') { d.legs = 'jeans'; d.legsColor = LEGS[1]; } }
  if (role === 'porter') { d.prop = 'box'; d.bag = null; if (d.top === 'coat') d.top = 'hoodie'; if (d.legs === 'skirt') { d.legs = 'jeans'; d.legsColor = LEGS[1]; } }
  if (role === 'tess') Object.assign(d, { soft: true, old: false, height: 0.965, shape: { shoulder: 0.95, chest: 1.0, waist: 1.02, hip: 1.1, belly: 0.008, bust: 0.026, limb: 0.98, jaw: 0.97, nose: 0.92 }, skin: '#6f4b39', hair: '#2f2825', style: 'curlcrop', face: 'face2', glasses: false, hat: 'kerchief', hatColor: '#b33a2a', top: 'shirt', topColor: '#d9a424', rolled: true, overalls: '#3f5b82', legs: 'jeans', legsColor: '#3f5b82', shoe: '#5a3b28', sole: '#1a1917', boot: 1, scarf: null, bag: null, vest: null, wide: 0.5 });
  if (role === 'venn') Object.assign(d, { soft: true, old: false, height: 0.985, shape: { shoulder: 0.93, chest: 0.95, waist: 0.92, hip: 1.03, belly: 0, bust: 0.02, limb: 0.86, jaw: 0.94, nose: 0.95 }, skin: '#8c634c', hair: '#2f2825', style: 'bun', face: 'face2', glasses: true, hat: null, top: 'labcoat', topColor: '#eef0ef', under: '#1f8a87', legs: 'chino', legsColor: '#27303a', shoe: '#22201f', sole: '#1a1917', boot: 0, scarf: null, bag: null, wide: 0.2 });
  // small differences between faces and builds, drawn last so that everything above stays as it was
  const m = () => r() * 2 - 1, own = { lips: (soft ? 1.12 : 0.92) + m() * 0.22 + (deep ? 0.2 : 0), brow: (soft ? 0.45 : 1.05) + m() * 0.25, cheek: 1 + m() * 0.4, noseW: (soft ? 0.94 : 1.04) + m() * 0.1 + (deep ? 0.12 : 0), eye: 0.96 + m() * 0.1 - (old ? 0.1 : 0) };
  Object.assign(d, extra); d.fine = extra.fine ?? (role === 'tess' || role === 'venn'); d.shape = { ...own, ...d.shape, fine: d.fine };
  if (d.hat === 'hard' && (d.style === 'afro' || d.style === 'curls')) d.style = 'curlcrop';
  if (d.hat && (d.style === 'afro' || d.style === 'bun')) d.style = d.soft ? 'bob' : 'crop';
  return d;
}

/** Locks that break the edge of the hair and give the top some life. r: this person's own random numbers. */
function locks(b, d, r) {
  if (b.lod) return; const f = b.fine ? 1 : 0.5, m = () => r() * 2 - 1, col = d.hair, hat = !!d.hat, o = (x = {}) => ({ color: col, k: 0.86 + r() * 0.26, seg: b.fine ? 3 : 2, ...x }), many = (n, fn) => { n = Math.round(n * f); for (let i = 0; i < n; i++) fn((i + 0.5) / n); }, L = (...a) => lock(b, ...a);
  const nape = (E, y0) => many(11, (t) => { const u = ((t - 0.5) * 0.46 + 1) % 1; const a = Math.abs(u - 0.5) * 360; L(u, y0, u + m() * 0.008, E(a) - 0.007 - r() * 0.007, 0.022, 0.006, 0.0095, o({ tip: 0.001 })); });
  const sides = (E) => { for (const s of [-1, 1]) many(5, (t) => { const a = 54 + t * 34, u = 0.5 + (s * a) / 360; L(u, 1.694 - t * 0.006, u + s * 0.012, E(a) - 0.003 - r() * 0.006, 0.017, 0.007, 0.0105, o({ tip: 0.001 })); }); };
  switch (d.style) {
    case 'crop': case 'side': {
      const S = d.style === 'side', way = d.seed % 2 ? 1 : -1; nape(EDGE.crop, 1.622); sides(EDGE.crop); if (hat) break;
      many(13, (t) => { const u = 0.5 + (t - 0.5) * 0.34; S ? L(u - way * 0.035, 1.752, u + way * 0.055 + m() * 0.012, 1.7170 - 0.014 * r() - Math.abs(t - 0.5) * 0.03, 0.026, 0.016, 0.034, o({ bend: way * 0.006 })) : L(u, 1.7185 + r() * 0.004, u + way * 0.03 + m() * 0.02, 1.7435 + r() * 0.012, 0.019, 0.004, 0.024 + r() * 0.007, o({ bend: way * 0.004, tip: 0.018 })); });
      many(12, () => { const u = r(); L(u, 1.7555, u + m() * 0.05, 1.727 - r() * 0.012, 0.026, 0.014, (S ? 0.032 : 0.022) + r() * 0.004, o({ bend: m() * 0.006, tip: 0.012 })); }); break;
    }
    case 'curlcrop': nape(EDGE.crop, 1.62); sides(EDGE.crop); if (hat) { many(5, (t) => { const u = 0.5 + (t - 0.5) * 0.30; L(u, 1.718, u + (r() < 0.5 ? -1 : 1) * 0.045, 1.700 - r() * 0.008, 0.020, 0.014, 0.024, o({ cell: 'curl', bend: m() * 0.008 })); }); break; }
      many(34, () => { const u = r(), y = 1.70 + r() * 0.05; L(u, y, u + m() * 0.03, y - 0.016 - r() * 0.012, 0.019, 0.016, 0.029 + r() * 0.006, o({ cell: 'curl', bend: m() * 0.012, tip: 0.012 })); }); break;
    case 'curls': many(46, () => { const u = r(), a = Math.abs(u - 0.5) * 360, y = Math.max(EDGE.bob(a) + 0.012, 1.55 + r() * (hat ? 0.13 : 0.2)); L(u, y, u + m() * 0.03, y - 0.03 - r() * 0.022, 0.025, 0.024, 0.042 + r() * 0.01, o({ cell: 'curl', bend: m() * 0.016, tip: 0.016, drape: true })); }); break;
    case 'afro': many(44, () => { const u = r(), a = Math.abs(u - 0.5) * 360, y = Math.max(EDGE.tied(a) + 0.02, 1.60 + r() * 0.155); L(u, y, u + m() * 0.04, y - 0.012 - r() * 0.02, 0.026, 0.046, 0.062 + r() * 0.012, o({ cell: 'curl', tip: 0.045, bend: m() * 0.01 })); }); break;
    case 'bob': case 'long': {
      const E = EDGE[d.style], len = d.style === 'long' ? 0.10 : 0.055, way = d.seed % 2 ? 1 : -1;
      many(26, (t) => { const u = (0.5 + 0.175 + t * 0.65) % 1, a = Math.abs(u - 0.5) * 360, y = E(a); L(u, y + len, u + m() * 0.012, y - 0.008 - r() * 0.018, 0.030, 0.016, 0.022 + r() * 0.004, o({ drape: true, bend: m() * 0.004 })); });
      if (!hat) { many(12, (t) => { const u = 0.5 + (t - 0.5) * 0.30; L(0.5 + way * 0.03, 1.757, u + Math.sign(u - 0.5 - way * 0.03) * 0.05, 1.700 - r() * 0.03, 0.026, 0.013, 0.020 + r() * 0.005, o({ bend: 0.006 * Math.sign(u - 0.5) })); }); } break;
    }
    case 'bun': case 'tied': {                                // combed back in strands, two loose ones at the temples
      if (!hat) many(20, (t) => { const u = 0.5 + (t - 0.5) * 0.52, q = Math.abs(t - 0.5) * 2, y = EDGE.tied(Math.abs(u - 0.5) * 360) + 0.001; L(u, y, u + (u - 0.5) * 0.10 + m() * 0.012, Math.min(1.757, y + 0.046 + 0.030 * q), 0.017, 0.0035, 0.0125 + 0.007 * (1 - q) + r() * 0.003, o({ tip: 0.012, bend: m() * 0.004 })); });
      many(6, (t) => { const s = t < 0.5 ? -1 : 1, q = Math.abs(t - 0.5) * 2, u = 0.5 + s * (0.115 + 0.055 * q); L(u, 1.700 - 0.024 * q, u + s * 0.014, 1.640 - r() * 0.018, 0.0075, 0.006, 0.011, o({ bend: s * 0.006, tip: 0.004 })); }); nape(EDGE.tied, 1.62);
      if (d.style === 'bun') many(8, (t) => { const a = t * TAU; b.lump([Math.sin(a) * 0.024, BUN[0] + 0.002 + Math.cos(a) * 0.019, BUN[1] + 0.004 * Math.sin(a * 3)], [0.0165, 0.0155, 0.030], { cell: 'hair', color: col, k: 0.82 + 0.24 * r(), nu: 5, nv: 4 }); }); break;
    }
    case 'ring': nape(EDGE.crop, 1.63); break;
  }
}
const TAU = Math.PI * 2;
/** Height and distance back of a bun. */
const BUN = [1.772, 0.066];
function hair(b, d) {
  const c = d.hair, S = d.seed % 17, hatOn = !!d.hat, slim = hatOn ? 0.55 : 1, top = (y) => { const t = Math.min(1, Math.max(0, (y - 1.692) / 0.058)); return t * t * (3 - 2 * t); };
  switch (d.style) {
    case 'buzz': b.shell(EDGE.high, () => 0.0035, { cell: 'curl', color: c, rise: 0.3, ragged: 0.0015 }); break;
    case 'crop': b.shell(EDGE.crop, (a, y) => (0.0055 + 0.0205 * top(y)) * slim, { color: c, seed: S, noise: 0.003, rise: 0.34, ragged: 0.0026 }); break;
    case 'side': b.shell(EDGE.crop, (a, y) => (0.0065 + 0.030 * top(y) * (a < 70 ? 1.12 : 0.85)) * slim, { color: c, seed: S, noise: 0.005, rise: 0.4, ragged: 0.0026 }); break;
    case 'curlcrop': b.shell(EDGE.crop, (a, y) => (0.013 + 0.012 * Math.max(0, (y - 1.68) / 0.08)) * slim, { cell: 'curl', color: c, seed: S, noise: 0.0045, rise: 0.3, ragged: 0.0024 }); break;
    case 'curls': b.shell(EDGE.bob, (a, y) => (0.022 + 0.014 * (a / 180)) * slim, { cell: 'curl', color: c, seed: S, noise: 0.008, drape: true, repeat: 1 }); break;
    case 'afro': b.shell(EDGE.tied, (a, y) => 0.040 + 0.022 * Math.max(0, (y - 1.62) / 0.13), { cell: 'curl', color: c, seed: S, noise: 0.006, nv: b.n(13, 6) }); break;
    case 'bob': b.shell(EDGE.bob, (a, y) => (0.013 + 0.008 * (a > 60 ? 1 : 0.4)) * (hatOn && y > 1.67 ? 0.5 : 1), { color: c, seed: S, noise: 0.002, drape: true, nv: b.n(13, 7) }); break;
    case 'long': b.shell(EDGE.long, (a, y) => (0.013 + 0.006 * (a > 60 ? 1 : 0.3)) * (hatOn && y > 1.67 ? 0.5 : 1), { color: c, seed: S, noise: 0.003, drape: true, nv: b.n(16, 8) }); break;
    case 'bun': b.shell(EDGE.tied, (a, y) => 0.0055 + 0.012 * top(y), { color: c, seed: S, rise: 0.30, ragged: 0.0020, noise: 0.0022 }); b.lump([0, BUN[0], BUN[1]], [0.036, 0.031, 0.034], { cell: 'hair', color: c, noise: 0.05 }); break;
    case 'tied': b.shell(EDGE.tied, (a, y) => 0.0060 + 0.013 * top(y), { color: c, seed: S, rise: 0.30, ragged: 0.0020, noise: 0.0016 }); b.lump([0, 1.672, 0.118], [0.021, 0.02, 0.022], { cell: 'hair', color: c }); b.lump([0, 1.585, 0.133], [0.025, 0.088, 0.024], { cell: 'hair', color: c, rot: 0.12, w: [4, 0.7, 2, 0.3] }); break;
    case 'ring': b.shell(EDGE.crop, (a, y) => (a > 66 && y < 1.695 ? 0.008 : -0.004), { cell: 'hair', color: c, noise: 0.002, seed: S }); break;
  }
}
function hat(b, d) {
  const c = d.hatColor;
  if (d.hat === 'beanie') {
    b.shell(EDGE.beanie, (a, y) => 0.013 + 0.010 * Math.max(0, (y - 1.70) / 0.06), { cell: 'knit', color: c, noise: 0.0015 });
    b.shell((a) => EDGE.beanie(a) - 0.002, () => 0.0185, { cell: 'knit', color: c, nv: b.n(3, 2), top: 1.714 });
  } else if (d.hat === 'cap') {
    b.shell(EDGE.cap, (a, y) => 0.0125 + 0.007 * Math.max(0, (y - 1.70) / 0.06), { cell: 'chino', color: c }); b.lump([0, 1.776, 0.004], [0.006, 0.004, 0.006], { cell: 'chino', color: c });
    for (const fl of [false, true]) b.grid(b.n(12, 6), 2, (u, v, o) => { const a = (u - 0.5) * 2.0, e = Math.cos(a * 0.78); o.x = -Math.sin(a) * (0.086 + 0.012 * v); o.z = -Math.cos(a) * 0.098 - v * 0.068 * e; o.y = 1.7 - v * 0.014 - Math.pow(Math.abs(a), 2) * 0.012 - (fl ? 0.003 : 0); b._w(4, 1); o.k = fl ? 0.45 : 1; }, { cell: 'chino', color: c, flip: fl });
  } else if (d.hat === 'hard') {
    b.shell(edge([[0, 1.7015], [180, 1.690]]), (a, y) => 0.0215 + 0.010 * Math.max(0, (y - 1.7) / 0.06), { cell: 'plain', color: c, rootIn: 0, rise: -0.01 }); b.shell(edge([[0, 1.700], [180, 1.688]]), () => 0.012, { cell: 'plain', color: '#26282c', rootIn: 0, rise: -0.01, nv: b.n(3, 2), top: 1.735 });
    for (const fl of [false, true]) b.grid(b.n(24, 12), 1, (u, v, o) => { b.skull(u, 1.70, 0.0207 + v * (0.009 + 0.034 * Math.pow(Math.max(0, -Math.cos(u * Math.PI * 2)), 2)), o); o.y = 1.7035 - 0.004 * v - (Math.abs(u - 0.5) * 0.026) - (fl ? 0.004 : 0); b._w(4, 1); o.k = fl ? 0.5 : 1; }, { cell: 'plain', color: c, closed: true, flip: !fl });
    for (const x of [-0.026, 0, 0.026]) b.lump([x, 1.7735 - Math.abs(x) * 0.12, 0.004], [0.006, 0.02, 0.092], { cell: 'plain', color: c, e: 2.4 });
  } else if (d.hat === 'kerchief') {
    b.shell(edge([[0, 1.708], [40, 1.703], [80, 1.672], [110, 1.655], [180, 1.612]]), (a, y) => 0.021 + 0.007 * Math.max(0, (y - 1.68) / 0.08), { cell: 'tee', color: c, noise: 0.0022, seed: 3, rootIn: 0.002 });
    b.shell(edge([[0, 1.706], [40, 1.701], [80, 1.669], [110, 1.652], [180, 1.609]]), () => 0.0245, { cell: 'tee', color: c, nv: b.n(3, 2), top: 1.728, rootIn: 0.003 });
    b.lump([0.012, 1.655, 0.122], [0.024, 0.019, 0.016], { cell: 'tee', color: c }); b.lump([0.036, 1.612, 0.128], [0.017, 0.044, 0.007], { cell: 'tee', color: c, rot: 0.2 }); b.lump([-0.018, 1.606, 0.126], [0.015, 0.048, 0.007], { cell: 'tee', color: c, rot: 0.1 });
  }
}

/** Dress a body: adds every piece of a design to a Body. */
export function dress(b, d) {
  const S = d.seed % 23, near = !b.lod, sk = d.skin;
  b.neck(sk); b.head(sk, d.face); hair(b, d); locks(b, d, mulberry32(d.seed * 31 + 7)); if (d.hat) hat(b, d);
  // ---- legs
  const slim = d.wide < 0.35, thigh = slim ? 0.006 : 0.010 + d.wide * 0.008, hem = slim ? 0.010 : 0.020 + d.wide * 0.018, hemY = d.boot ? 0.062 : 0.05 + (slim ? 0.018 : 0);
  if (d.legs === 'skirt') {
    b.legs('#2a2a30', 0.06, 'tee'); b.grid(b.n(20, 10), b.n(9, 4), (u, v, o) => { const y = 0.53 + (1.04 - 0.53) * v; b.torso(u, y, 0.012 + 0.03 * Math.pow(1 - v, 1.4) + 0.006 * Math.sin(u * Math.PI * 24) * (1 - v), o); }, { cell: 'pleat', color: d.legsColor, closed: true });
  } else b.trousers({ cell: d.legs === 'chino' ? 'chino' : 'jeans', color: d.legsColor, thigh, hem, y0: hemY, seed: S, stack: slim ? 0.004 : 0.008, top: d.overalls ? 1.12 : 1.03 });
  b.shoes(d.shoe, d.sole, { boot: d.boot, cell: d.boot ? 'leather' : 'shoe' });
  // ---- upper body
  const c = d.topColor, both = (fn) => { fn(-1); fn(1); }; let glove = false;
  const collar = (color, cell = 'tee', off = 0.013) => { b.wrap(1.452, 1.506, { u0: 0.54, u1: 1.46, cell, color, off, drape: 0.010, wob: 0, rows: 2, nu: b.n(14, 7), lift: (u) => 0.012 * Math.abs(Math.cos((u - 0.5) * Math.PI)) }); };
  const shirtUnder = (color) => { b.wrap(1.02, 1.482, { u0: 0.36, u1: 0.64, cell: 'tee', color, off: 0.008, wob: 0.002, nu: b.n(9, 5) }); };
  const halves = (y0, off, cell, color, o = {}) => { const g = o.gap ?? 0.045; for (const [u0, u1] of [[0, 0.5 - g], [0.5 + g, 1]]) b.wrap(y0, o.y1 ?? 1.466, { u0, u1, cell, color, off, uvAbs: true, seed: S, drape: 0.016, wob: 0.004, nu: b.n(11, 5), ...o }); };
  switch (d.top) {
    case 'hoodie':
      b.wrap(0.925, 1.478, { cell: 'hoodie', color: c, off: 0.020, drape: -0.004, seed: S, wob: 0.006, inner: 1 }); both((s) => b.sleeve(s, 0.525, { color: c, off: 0.018, cuff: -0.007, seed: S + s, bunch: 0.007 }));
      b.roll(1.476, [0.066, 0.048, 0.070], 0.036, { cell: 'tee', color: c, gap: 0.05, lift: 0.004, back: 0.7 }); break;
    case 'jacket':
      b.wrap(0.915, 1.47, { cell: 'jacket', color: c, off: 0.024, drape: 0.004, seed: S, wob: 0.005, inner: 1 }); both((s) => b.sleeve(s, 0.530, { color: c, off: 0.019, cuff: 0.002, seed: S + s, bunch: 0.006 })); b.wrap(1.45, 1.525, { u0: 0.53, u1: 1.47, cell: 'tee', color: c, off: 0.020, drape: -0.002, wob: 0, rows: 3 }); break;
    case 'puffer':
      b.wrap(0.92, 1.475, { cell: 'puffer', color: c, off: 0.040, drape: -0.008, seed: S, wob: 0.003, inner: 1, rows: b.n(20, 7) }); both((s) => b.sleeve(s, 0.522, { cell: 'puffer', color: c, off: 0.028, cuff: -0.013, seed: S + s, bunch: 0.004 })); b.roll(1.482, [0.083, 0.070, 0.086], 0.024, { cell: 'tee', color: c, lift: 0.006 }); if (near) b.roll(1.508, [0.071, 0.060, 0.074], 0.017, { cell: 'tee', color: c, lift: 0.008 }); break;
    case 'coat': case 'labcoat': {
      const lab = d.top === 'labcoat';
      if (lab) { shirtUnder(d.under); halves(0.60, 0.022, 'coat', c, { gap: 0.052, drape: 0.03 }); collar(c, 'tee', 0.024); }
      else { b.wrap(0.60, 1.466, { cell: 'coat', color: c, off: 0.027, drape: 0.024, seed: S, wob: 0.004, inner: 1 }); b.wrap(1.446, 1.522, { u0: 0.56, u1: 1.44, cell: 'tee', color: c, off: 0.022, drape: 0.012, wob: 0, rows: 3 }); shirtUnder(d.under); }
      both((s) => b.sleeve(s, 0.530, { color: c, off: lab ? 0.015 : 0.020, cuff: 0.003, seed: S + s, bunch: 0.005 })); break;
    }
    case 'open':
      b.wrap(0.955, 1.482, { cell: 'tee', color: d.under, off: 0.010, seed: S, wob: 0.003 }); halves(0.92, 0.024, 'jacket', c, { gap: 0.055 }); collar(c, 'tee', 0.026); both((s) => b.sleeve(s, 0.528, { color: c, off: 0.019, seed: S + s, bunch: 0.006 })); break;
    case 'knit':
      b.wrap(0.94, 1.482, { cell: 'knit', color: c, off: 0.017, seed: S, wob: 0.005, inner: 1 }); both((s) => b.sleeve(s, 0.524, { cell: 'knit', color: c, off: 0.016, cuff: -0.005, seed: S + s, bunch: 0.006 })); b.roll(1.489, [0.060, 0.048, 0.060], 0.011, { cell: 'tee', color: c, lift: 0.004 }); break;
    default: {                                              // shirts, plain or plaid
      const cell = d.top === 'plaid' ? 'plaid' : 'shirt', cut = d.rolled ? 0.275 : 0.526;
      b.wrap(d.overalls ? 1.03 : 0.93, 1.478, { cell, color: c, off: 0.013, drape: d.overalls ? 0 : 0.012, seed: S, wob: 0.005, inner: d.overalls ? 0 : 1 }); collar(c, 'tee', 0.012);
      both((s) => { b.sleeve(s, cut, { cell: d.top === 'plaid' ? 'plaid' : 'sleeve', color: c, off: 0.013, cuff: d.rolled ? 0.007 : -0.001, seed: S + s, bunch: 0.005 }); if (d.rolled) b.skinArm(s, 0.255, sk); });
    }
  }
  if (['hoodie', 'jacket', 'puffer', 'coat'].includes(d.top)) b.wrap(1.415, 1.478, { u0: 0.36, u1: 0.64, cell: 'tee', color: d.under, off: 0.006, wob: 0, rows: 2, nu: b.n(9, 4) });
  // ---- layers over the top
  if (d.overalls) {
    b.wrap(1.035, 1.315, { u0: 0.36, u1: 0.64, cell: 'denimbib', color: d.overalls, off: 0.022, wob: 0.002, nu: b.n(8, 4) }); b.wrap(0.985, 1.125, { cell: 'chino', color: d.overalls, off: 0.018, wob: 0.002 });
    for (const m of [-1, 1]) b.strap([[0.5 - m * 0.092, 1.30], [0.5 - m * 0.098, 1.38], [0.5 - m * 0.13, 1.442], [0.5 - m * 0.25, 1.462], [0.5 - m * 0.40, 1.435], [0.5 - m * 0.45, 1.34], [0.5 - m * 0.48, 1.22], [0.5 - m * 0.495, 1.11]], 0.034, { off: 0.0285, cell: 'chino', color: d.overalls, n: b.n(20, 8) });
  }
  if (d.vest) {
    b.wrap(0.94, 1.466, { cell: 'vest', color: d.vest, off: 0.034, drape: 0.006, seed: S, wob: 0.005, inner: 1, shade: 1 });
    for (const y of [1.035, 1.17]) b.wrap(y, y + 0.05, { cell: 'stripe', color: '#f4f6ee', off: 0.0375 + (1.45 - y) * 0.005, seed: S, wob: 0.005, rows: 1, nu: b.n(22, 10) });
    for (const m of [-1, 1]) b.strap([[0.5 - m * 0.11, 1.2], [0.5 - m * 0.115, 1.32], [0.5 - m * 0.13, 1.41], [0.5 - m * 0.19, 1.448], [0.5 - m * 0.30, 1.452], [0.5 - m * 0.38, 1.41], [0.5 - m * 0.40, 1.3], [0.5 - m * 0.40, 1.2]], 0.045, { off: 0.0445, cell: 'stripe', color: '#f4f6ee', n: b.n(18, 8) });
  }
  if (d.apron) {
    b.wrap(0.62, 1.06, { u0: 0.27, u1: 0.73, cell: 'chino', color: d.apron, off: 0.030, drape: 0.012, wob: 0.004, nu: b.n(12, 6) }); b.wrap(1.05, 1.30, { u0: 0.385, u1: 0.615, cell: 'chino', color: d.apron, off: 0.024, wob: 0.002, nu: b.n(8, 4) });
    b.wrap(1.045, 1.07, { cell: 'chino', color: d.apron, off: 0.031, wob: 0.003, rows: 1 }); for (const m of [-1, 1]) b.strap([[0.5 - m * 0.085, 1.29], [0.5 - m * 0.09, 1.38], [0.5 - m * 0.11, 1.45], [0.5 - m * 0.25, 1.486], [0.5 - m * 0.48, 1.47]], 0.02, { off: 0.026, cell: 'chino', color: d.apron });
  }
  if (d.scarf) { b.roll(1.492, [0.056, 0.050, 0.058], 0.026, { cell: 'knit', color: d.scarf, lift: 0.012 }); b.wrap(1.18, 1.455, { u0: 0.53, u1: 0.585, cell: 'knit', color: d.scarf, off: d.top === 'puffer' ? 0.052 : 0.036, wob: 0.003, nu: 3 }); }
  if (d.bag === 'backpack') {
    b.lump([0, 1.215, 0.205], [0.135, 0.205, 0.075], { e: 4.2, cell: 'chino', color: d.bagColor, bone: 2, nu: b.n(16, 8), nv: b.n(10, 5) }); b.lump([0, 1.13, 0.275], [0.10, 0.095, 0.03], { e: 4, cell: 'jacket', color: d.bagColor, bone: 2, k: 0.9 });
    for (const m of [-1, 1]) b.strap([[0.5 - m * 0.44, 1.36], [0.5 - m * 0.40, 1.43], [0.5 - m * 0.25, 1.458], [0.5 - m * 0.135, 1.40], [0.5 - m * 0.13, 1.28], [0.5 - m * 0.18, 1.14], [0.5 - m * 0.30, 1.05]], 0.042, { off: d.top === 'puffer' ? 0.047 : 0.031, cell: 'chino', color: '#26282c' });
  } else if (d.bag === 'satchel') {
    b.strap([[0.33, 0.98], [0.40, 1.12], [0.47, 1.26], [0.56, 1.38], [0.66, 1.448], [0.78, 1.46], [0.88, 1.42], [0.98, 1.28], [1.08, 1.14], [1.18, 0.99]], 0.032, { off: d.top === 'puffer' ? 0.046 : 0.032, cell: 'leather', color: d.bagColor });
    b.lump([0.235, 0.90, 0.015], [0.045, 0.105, 0.14], { e: 4.5, cell: 'leather', color: d.bagColor, bone: 0 });
  }
  if (d.gloves) glove = true;
  b.hands(glove ? '#4a4238' : sk, glove ? 1 : 0);
  if (d.glasses) {
    const g = '#1b1c20', w = [4, 1], z = -0.0945;
    for (const s of [-1, 1]) {
      const n = b.n(12, 6), cx = s * 0.0315, cy = 1.6555; b.grid(n, b.n(3, 2), (u, v, o) => { const a = u * Math.PI * 2, q = v * Math.PI * 2, R = 1 + Math.cos(q) * 0.09; o.x = cx - Math.sin(a) * 0.0215 * R; o.y = cy - Math.cos(a) * 0.0165 * R; o.z = z + Math.sin(q) * 0.0016 + Math.abs(o.x) * 0.10; b._w(4, 1); }, { color: g, closed: true });
      b.bar([s * 0.053, 1.659, z + 0.006], [s * 0.081, 1.655, 0.012], 0.0016, 0.0016, { color: g, w, seg: 4 });
    }
    b.bar([-0.011, 1.6585, z - 0.0005], [0.011, 1.6585, z - 0.0005], 0.0015, 0.0015, { color: g, w, seg: 4 });
  }
  prop(b, d, near);
}

/** Things people hold, on the 'prop' bone (hidden unless the pose uses them). Coordinates are prop space. */
function prop(b, d) {
  const P = 20;
  if (d.prop === 'box') { b.lump([0, 0, 0], [0.20, 0.145, 0.15], { e: 14, cell: 'carton', color: '#b98b5b', bone: P, nu: b.n(16, 8), nv: b.n(8, 4) }); }
  else if (d.prop === 'broom') {                            // origin at the floor end, handle along +Y
    b.bar([0, 0.15, 0], [0, 1.42, 0], 0.012, 0.012, { cell: 'plain', color: '#a77b4a' }); b.lump([0, 0.17, 0], [0.13, 0.024, 0.028], { e: 4, color: '#8a5a32', bone: P });
    b.grid(b.n(12, 6), 2, (u, v, o) => { const a = u * Math.PI * 2, f = 1 + 0.18 * (1 - v); o.x = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.35) * 0.125 * f; o.z = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.35) * 0.026 * f; o.y = v * 0.16; b._w(P, 1); o.k = 0.6 + 0.4 * v; }, { cell: 'straw', color: '#d2ae62', closed: true });
  } else if (d.prop === 'phone') { b.lump([0, 0, 0], [0.036, 0.0745, 0.0048], { e: 7, color: '#15171b', bone: P }); b.grid(1, 1, (u, v, o) => { o.x = (0.5 - u) * -0.064; o.y = (v - 0.5) * 0.138; o.z = 0.0054; b._w(P, 1); }, { cell: 'plain', color: '#cfe4ff' }); }
  else if (d.prop === 'mug') { b.lump([0, 0, 0], [0.041, 0.047, 0.041], { e: 5, color: '#c9c2ae', bone: P }); b.grid(b.n(8, 5), 4, (u, v, o) => { const a = v * Math.PI, q = u * Math.PI * 2; o.x = 0.041 + Math.sin(a) * (0.024 + 0.005 * Math.cos(q)); o.y = Math.cos(a) * (0.024 + 0.005 * Math.cos(q)); o.z = Math.sin(q) * 0.005; b._w(P, 1); }, { color: '#c9c2ae', closed: true }); }
  else if (d.prop === 'clipboard') { b.lump([0, 0, 0], [0.11, 0.155, 0.006], { e: 9, color: '#5a4630', bone: P }); b.grid(1, 1, (u, v, o) => { o.x = (u - 0.5) * 0.19; o.y = (v - 0.55) * 0.27; o.z = 0.0068; b._w(P, 1); }, { cell: 'stripe', color: '#f2efe6' }); }
}
