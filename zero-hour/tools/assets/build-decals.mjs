// Decal materials (docs/CONTRACTS.md 5.4, "Decals"): alpha lives in the colour map (RGBA WebP).
//  - photographic decals from ambientCG (CC0): manhole covers, wall leaks, grime bands, asphalt damage, leaves
//  - generated decals (original to this project): cracks, stains, oil, scorch marks, tyre marks
// Every type gets numbered variations decal_<type>_1.. and an alias decal_<type> (= variation 1).
// Usage: ZH_ASSET_TOOLS=<dir> node tools/assets/build-decals.mjs
import fs from 'node:fs';
import path from 'node:path';
import { tool, ASSETS, DATA, writeJSON, acgSet, avgColor, kb } from './lib.mjs';
import { sourceMeta } from './build-textures.mjs';
import { rng, clamp, smooth, lerp, fbm, heightToNormal, blur } from './noise.mjs';

const sharp = tool('sharp');
const OUT = path.join(ASSETS, 'textures');
const result = { textures: {}, materials: {}, attribution: [] };

async function saveTex(key, suffix, raw, w, h, channels, q, group) {
  const rel = `textures/${key}_${suffix}.webp`;
  await sharp(raw, { raw: { width: w, height: h, channels } }).webp({ quality: q, alphaQuality: 90, effort: 6, smartSubsample: true }).toFile(path.join(ASSETS, rel));
  const rec = { src: rel, group, repeat: false };
  if (suffix === 'color') { rec.srgb = true; rec.alpha = true; rec.avg = avgColorA(raw); } else rec.avg = suffix === 'normal' ? '#8080ff' : avgColor(raw, channels);
  result.textures[`${key}.${suffix}`] = rec;
  return rel;
}
/** Alpha-weighted average colour of an RGBA buffer (what the decal looks like where it is visible). */
function avgColorA(d) {
  let r = 0, g = 0, b = 0, a = 0;
  for (let i = 0; i < d.length; i += 4) { const w = d[i + 3]; r += d[i] * w; g += d[i + 1] * w; b += d[i + 2] * w; a += w; }
  if (!a) return '#000000';
  return '#' + [r / a, g / a, b / a].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}
function material(key, o) {
  return { color: `${key}.color`, normal: o.normal ? `${key}.normal` : null, arm: o.arm ? `${key}.arm` : null, emissive: null, alpha: null,
    tile: o.size[0], size: o.size, roughness: o.arm ? 1 : o.roughness ?? 0.9, metalness: o.metal ? 1 : 0, normalScale: o.normalScale ?? 1, surface: o.surface || 'concrete',
    tint: '#ffffff', transparent: true, alphaTest: 0, alphaInColor: true, depthWrite: false, ...(o.note ? { note: o.note } : {}) };
}
const edgeFade = (u, v, f) => (f > 0 ? smooth(0, f, Math.min(u, 1 - u)) * smooth(0, f, Math.min(v, 1 - v)) : 1);

// ---------------------------------------------------------------------------------------------------------------
// photographic decals
// ---------------------------------------------------------------------------------------------------------------
async function acgDecal(key, v, group) {
  const set = acgSet(v.acg, '1K');
  const meta = await sharp(set.file('Color')).metadata();
  const c = v.crop || [0, 0, 1, 1];
  const ex = { left: Math.round(c[0] * meta.width), top: Math.round(c[1] * meta.height), width: Math.round(c[2] * meta.width), height: Math.round(c[3] * meta.height) };
  const [w, h] = v.res;
  const load = async (map, ch) => { const f = set.file(map); if (!fs.existsSync(f)) return null; let s = sharp(f).extract(ex).resize(w, h, { fit: 'fill' }); s = ch === 1 ? s.greyscale() : s.removeAlpha(); return s.raw().toBuffer(); };
  const col = await load('Color', 3), op = await load('Opacity', 1);
  if (!op) throw new Error(`${v.acg}: no opacity map`);
  const rgba = Buffer.alloc(w * h * 4), gain = v.gain ?? 1, aGain = v.alphaGain ?? 1, alpha = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, u = (x + 0.5) / w, vv = (y + 0.5) / h;
    let a = (op[i] / 255) * aGain * edgeFade(u, vv, v.fade ?? 0);
    if (v.radial) a *= 1 - smooth(v.radial[0], v.radial[1], Math.hypot(u - 0.5, vv - 0.5) * 2);
    a = clamp(a); alpha[i] = a;
    rgba[i * 4] = clamp(col[i * 3] * gain, 0, 255); rgba[i * 4 + 1] = clamp(col[i * 3 + 1] * gain, 0, 255); rgba[i * 4 + 2] = clamp(col[i * 3 + 2] * gain, 0, 255); rgba[i * 4 + 3] = Math.round(a * 255);
  }
  const files = [await saveTex(key, 'color', rgba, w, h, 4, v.q ?? 80, group)];
  if (v.normal) {
    const n = await load('NormalGL', 3);
    for (let i = 0; i < w * h; i++) { const k = Math.sqrt(alpha[i]); n[i * 3] = Math.round(lerp(128, n[i * 3], k)); n[i * 3 + 1] = Math.round(lerp(128, n[i * 3 + 1], k)); n[i * 3 + 2] = Math.round(lerp(255, n[i * 3 + 2], k)); }
    files.push(await saveTex(key, 'normal', n, w, h, 3, 80, group));
  }
  let meanRough = null;
  const ro = await load('Roughness', 1);
  if (ro) { let s = 0, n = 0; for (let i = 0; i < w * h; i++) if (alpha[i] > 0.5) { s += ro[i]; n++; } meanRough = n ? +(s / n / 255).toFixed(2) : null; }
  if (v.arm) {
    const ao = await load('AmbientOcclusion', 1), me = await load('Metalness', 1), arm = Buffer.alloc(w * h * 3);
    for (let i = 0; i < w * h; i++) { arm[i * 3] = ao ? ao[i] : 255; arm[i * 3 + 1] = ro ? ro[i] : 200; arm[i * 3 + 2] = me ? me[i] : 0; }
    files.push(await saveTex(key, 'arm', arm, w, h, 3, 78, group));
  }
  result.materials[key] = material(key, { ...v, metal: v.arm && v.metal, roughness: v.roughness ?? meanRough ?? 0.9 });
  result.attribution.push({ file: files.join(', '), material: key, ...sourceMeta('acg:' + v.acg), ...(v.crop ? { note: 'cropped' } : {}) });
  return files;
}

// ---------------------------------------------------------------------------------------------------------------
// generated decals
// ---------------------------------------------------------------------------------------------------------------
async function svgMask(svg, w, h) { return sharp(Buffer.from(svg)).resize(w, h, { fit: 'fill' }).flatten({ background: '#000' }).greyscale().raw().toBuffer(); }

async function crack(seed, kind, W, H) {
  const r = rng(seed), paths = [];
  const walk = (x, y, ang, len, w, depth) => {
    const pts = [[x, y]], n = Math.max(3, Math.floor(len / 9));
    for (let i = 0; i < n; i++) {
      ang += (r() - 0.5) * (kind === 'line' ? 0.7 : 0.95);
      const step = 6 + r() * 8;
      x += Math.cos(ang) * step; y += Math.sin(ang) * step; pts.push([x, y]);
      if (depth < 2 && r() < (kind === 'line' ? 0.07 : 0.1)) walk(x, y, ang + (r() < 0.5 ? -1 : 1) * (0.45 + r() * 0.8), len * (0.25 + r() * 0.35) * (1 - (i / n) * 0.6), w * 0.6, depth + 1);
    }
    // taper: three chunks of decreasing width
    const a = Math.floor(pts.length * 0.4), b = Math.floor(pts.length * 0.75);
    paths.push({ pts: pts.slice(0, a + 1), w }, { pts: pts.slice(a, b + 1), w: w * 0.68 }, { pts: pts.slice(b), w: w * 0.38 });
  };
  if (kind === 'spider') { const n = 5 + Math.floor(r() * 3), a0 = r() * 6.28; for (let i = 0; i < n; i++) walk(W / 2 + (r() - 0.5) * 12, H / 2 + (r() - 0.5) * 12, a0 + (i / n) * 6.283 + (r() - 0.5) * 0.5, W * (0.3 + r() * 0.14), 3.4, 0); }
  else if (kind === 'line') { walk(W * 0.07, H * (0.4 + r() * 0.2), (r() - 0.5) * 0.3, W * 0.86, 3.6, 0); }
  else { walk(W * (0.45 + r() * 0.1), H * 0.93, -Math.PI / 2 + (r() - 0.5) * 0.3, H * 0.5, 3.8, 0); walk(W * 0.5, H * 0.52, -Math.PI / 2 - 0.7, H * 0.42, 2.6, 1); walk(W * 0.5, H * 0.52, -Math.PI / 2 + 0.75, H * 0.4, 2.6, 1); }
  let body = '';
  for (const p of paths) if (p.pts.length > 1) body += `<polyline points="${p.pts.map(([x, y]) => x.toFixed(1) + ',' + y.toFixed(1)).join(' ')}" fill="none" stroke="#fff" stroke-width="${p.w.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const core8 = await svgMask(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${body}</svg>`, W, H);
  const core = Float32Array.from(core8, (v) => v / 255), halo = blur(core, W, H, 5, 2), soft = blur(core, W, H, 1, 1), grit = fbm(seed + 3, 32, 3);
  const rgba = Buffer.alloc(W * H * 4), hgt = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, u = (x + 0.5) / W, v = (y + 0.5) / H, f = edgeFade(u, v, 0.06);
    const c = clamp(soft[i] * 1.6), hl = clamp(halo[i] * 3.2) * (0.5 + 0.7 * grit(u, v));
    const a = clamp(c * 0.96 + hl * 0.42) * f;
    rgba[i * 4] = lerp(52, 12, c); rgba[i * 4 + 1] = lerp(48, 11, c); rgba[i * 4 + 2] = lerp(44, 10, c); rgba[i * 4 + 3] = Math.round(a * 255);
    hgt[i] = -(c * 1.0 + hl * 0.25) * f;
  }
  return { w: W, h: H, rgba, normal: heightToNormal(hgt, W, H, 3.2, false), roughness: 0.92 };
}

function blotchField(seed, W, H, o) {
  const n = fbm(seed, o.period || 3, 5), d = new Float32Array(W * H), sq = o.squash || [1, 1], off = o.offset || [0, 0];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = (x + 0.5) / W, v = (y + 0.5) / H, cx = (u - 0.5 - off[0]) / sq[0], cy = (v - 0.5 - off[1]) / sq[1];
    d[y * W + x] = o.radius + (n(u, v) - 0.5) * o.rough - Math.hypot(cx, cy);          // > 0 inside
  }
  return d;
}
function stain(seed, W, H, o) {
  const d = blotchField(seed, W, H, o), n2 = fbm(seed + 11, 10, 4), rgba = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, u = (x + 0.5) / W, v = (y + 0.5) / H;
    const m = smooth(0, 0.035, d[i]), ring = smooth(0, 0.012, d[i]) * (1 - smooth(0.012, 0.05, d[i]));
    const a = clamp(m * (0.3 + 0.28 * n2(u, v)) + ring * 0.3) * edgeFade(u, v, 0.05);
    rgba[i * 4] = lerp(30, 20, ring); rgba[i * 4 + 1] = lerp(26, 16, ring); rgba[i * 4 + 2] = lerp(22, 12, ring); rgba[i * 4 + 3] = Math.round(a * 255);
  }
  return { w: W, h: H, rgba, roughness: 0.3 };
}
function oil(seed, W, H, o) {
  const d = blotchField(seed, W, H, o), n2 = fbm(seed + 5, 6, 3), rgba = Buffer.alloc(W * H * 4);
  const hue = (t) => [0.5 + 0.5 * Math.cos(6.283 * t), 0.5 + 0.5 * Math.cos(6.283 * (t + 0.33)), 0.5 + 0.5 * Math.cos(6.283 * (t + 0.67))];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, u = (x + 0.5) / W, v = (y + 0.5) / H;
    const m = smooth(0, 0.02, d[i]), film = m * (1 - smooth(0.015, 0.11, d[i])), c = hue(d[i] * 14 + n2(u, v) * 1.5);
    const a = clamp(m * (0.72 + 0.16 * n2(u, v))) * edgeFade(u, v, 0.04);
    rgba[i * 4] = 7 + c[0] * 46 * film; rgba[i * 4 + 1] = 8 + c[1] * 46 * film; rgba[i * 4 + 2] = 10 + c[2] * 52 * film; rgba[i * 4 + 3] = Math.round(a * 255);
  }
  return { w: W, h: H, rgba, roughness: 0.07 };
}
function scorch(seed, W, H, o) {
  const rays = fbm(seed, 16, 3), n2 = fbm(seed + 9, 12, 4), rgba = Buffer.alloc(W * H * 4), sq = o.squash || [1, 1], off = o.offset || [0, 0];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, u = (x + 0.5) / W, v = (y + 0.5) / H, cx = (u - 0.5 - off[0]) / sq[0], cy = (v - 0.5 - off[1]) / sq[1];
    const r = Math.hypot(cx, cy) * 2, ang = Math.atan2(cy, cx) / 6.283 + 0.5;
    const reach = 0.5 + 0.5 * rays(ang, 0.37) + 0.12 * (n2(u, v) - 0.5);
    const core = 1 - smooth(0.08, 0.96 * reach, r);
    const a = clamp(Math.pow(core, 1.25) * (0.72 + 0.28 * n2(u, v)) * 0.94) * edgeFade(u, v, 0.05);
    const k = Math.pow(core, 0.6);
    rgba[i * 4] = lerp(58, 6, k); rgba[i * 4 + 1] = lerp(44, 6, k); rgba[i * 4 + 2] = lerp(32, 6, k); rgba[i * 4 + 3] = Math.round(a * 255);
  }
  return { w: W, h: H, rgba, roughness: 0.96 };
}
function tiremarks(seed, W, H, o) {
  const n = fbm(seed, 4, 4), n2 = fbm(seed + 2, 24, 3), rgba = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, u = (x + 0.5) / W, v = (y + 0.5) / H;
    const centre = o.curve ? o.curve[0] + o.curve[1] * v * v : 0.5;
    let a = 0;
    for (const side of [-1, 1]) {
      const t = (u - (centre + side * o.gauge / 2)) / (o.width / 2);              // -1..1 across one track
      if (Math.abs(t) > 1.15) continue;
      const band = 1 - smooth(0.72, 1.1, Math.abs(t));
      const ribs = 0.7 + 0.3 * Math.cos(t * Math.PI * 4);
      const along = smooth(0.03, 0.3 + 0.1 * side * (o.curve ? 1 : 0), v) * (1 - smooth(0.62, 0.97, v)) * (0.55 + 0.75 * n(u * 0.3 + side, v));
      a = Math.max(a, band * ribs * clamp(along) * (0.75 + 0.25 * n2(u, v)));
    }
    rgba[i * 4] = 12; rgba[i * 4 + 1] = 12; rgba[i * 4 + 2] = 13; rgba[i * 4 + 3] = Math.round(clamp(a * 0.78) * 255);
  }
  return { w: W, h: H, rgba, roughness: 0.6 };
}

async function generated(key, g, o, group) {
  const files = [await saveTex(key, 'color', g.rgba, g.w, g.h, 4, 82, group)];
  if (g.normal) files.push(await saveTex(key, 'normal', g.normal, g.w, g.h, 3, 80, group));
  result.materials[key] = material(key, { ...o, normal: !!g.normal, roughness: g.roughness });
  result.attribution.push({ file: files.join(', '), material: key, title: `${key} (generated)`, author: 'ZERO HOUR project', source: 'generated', url: 'tools/assets/build-decals.mjs', license: 'CC0-1.0' });
  return files;
}

const SETS = {
  decal_manhole: { group: 'core', surface: 'metal', v: [
    { acg: 'ManholeCover003', res: [512, 512], size: [0.8, 0.8], normal: true, arm: true, metal: true, note: 'round cover with concrete infill; alpha is a clean disc, alphaTest 0.5 also works' },
    { acg: 'ManholeCover005', res: [512, 512], size: [0.8, 0.8], normal: true, arm: true, metal: true, note: 'perforated storm-drain cover' },
    { acg: 'ManholeCover006', res: [512, 512], size: [0.8, 0.8], normal: true, arm: true, metal: true, note: 'rusty cast-iron cover' } ] },
  decal_leak: { group: 'core', v: [
    { acg: 'Leaking010C', res: [256, 512], crop: [0.25, 0, 0.5, 1], size: [1.0, 2.0], fade: 0.03, note: 'wall decal: drain outlet at the top, dark run-off below (top of image = up)' },
    { acg: 'Leaking011C', res: [256, 512], crop: [0.25, 0, 0.5, 1], size: [1.0, 2.0], fade: 0.03, note: 'wall decal: narrow dark run-off' },
    { acg: 'Leaking006', res: [128, 512], size: [0.5, 2.0], fade: 0.02, note: 'wall decal: rust-coloured streak' } ] },
  decal_grime: { group: 'core', v: [
    { acg: 'Leaking003', res: [1024, 512], size: [4, 2], note: 'wall decal: mossy streaks hanging from a ledge; tiles left-right (set wrapS to repeat for long runs)' },
    { acg: 'Leaking005', res: [1024, 512], size: [4, 2], note: 'wall decal: grey streaks under a ledge; tiles left-right' },
    { acg: 'Leaking008', res: [1024, 256], size: [4, 1], note: 'wall decal: dark band of splash-back dirt, for the foot of a wall; tiles left-right' } ] },
  decal_damage: { group: 'core', surface: 'gravel', v: [
    { acg: 'AsphaltDamage001', res: [512, 512], size: [1.4, 1.4], normal: true, gain: 0.8, fade: 0.04, note: 'ground decal: broken-out patch of road surface' },
    { acg: 'AsphaltDamageSet001', res: [1024, 256], crop: [0, 0, 1, 0.25], size: [2.4, 0.6], normal: true, gain: 0.8, fade: 0.03, note: 'ground decal: long ragged pothole' },
    { acg: 'AsphaltDamageSet001', res: [512, 256], crop: [0.5, 0.71, 0.5, 0.29], size: [1.2, 0.75], normal: true, gain: 0.8, fade: 0.04, note: 'ground decal: small pothole' },
    { acg: 'AsphaltDamageSet001', res: [1024, 256], crop: [0, 0.47, 1, 0.21], size: [2.4, 0.5], normal: true, gain: 0.8, fade: 0.03, note: 'ground decal: crumbled seam' } ] },
  decal_leaves: { group: 'late', surface: 'grass', v: [
    { acg: 'ScatteredLeaves004', res: [512, 512], size: [1.8, 1.8], gain: 0.8, note: 'ground decal: pile of autumn leaves' },
    { acg: 'ScatteredLeaves006', res: [512, 512], size: [2.2, 2.2], gain: 0.75, radial: [0.55, 0.98], note: 'ground decal: loose scatter of leaves' } ] },
  decal_crack: { group: 'core', v: [
    { gen: () => crack(11, 'spider', 512, 512), size: [1.6, 1.6], note: 'generated: radial impact crack' },
    { gen: () => crack(23, 'line', 512, 512), size: [2.4, 2.4], note: 'generated: long wandering crack (runs left to right)' },
    { gen: () => crack(37, 'fork', 512, 512), size: [1.8, 1.8], note: 'generated: forked crack' } ] },
  decal_stain: { group: 'core', v: [
    { gen: () => stain(3, 512, 512, { radius: 0.36, rough: 0.3 }), size: [2.2, 2.2], note: 'generated: damp patch with a tide line; low roughness, reads as wet' },
    { gen: () => stain(8, 512, 512, { radius: 0.3, rough: 0.42, period: 4 }), size: [1.6, 1.6], note: 'generated: ragged damp patch' },
    { gen: () => stain(15, 256, 512, { radius: 0.4, rough: 0.3, squash: [0.6, 1.1] }), size: [1.0, 2.0], note: 'generated: elongated run-off stain' } ] },
  decal_oil: { group: 'core', v: [
    { gen: () => oil(5, 512, 512, { radius: 0.33, rough: 0.22 }), size: [1.1, 1.1], note: 'generated: oil spot with a faint iridescent rim; very low roughness' },
    { gen: () => oil(19, 512, 512, { radius: 0.3, rough: 0.34, period: 4 }), size: [0.8, 0.8], note: 'generated: irregular oil drip patch' } ] },
  decal_scorch: { group: 'late', v: [
    { gen: () => scorch(7, 512, 512, {}), size: [2.4, 2.4], note: 'generated: blast scorch, radial' },
    { gen: () => scorch(29, 512, 512, { squash: [0.7, 1.15], offset: [0, 0.12] }), size: [1.6, 2.2], note: 'generated: directional burn (heat source at the bottom)' } ] },
  decal_tiremarks: { group: 'core', surface: 'asphalt', v: [
    { gen: () => tiremarks(4, 256, 1024, { gauge: 0.72, width: 0.12 }), size: [2.0, 8.0], note: 'generated: straight skid marks, 1.44 m track; long axis is the image height' },
    { gen: () => tiremarks(13, 512, 1024, { gauge: 0.36, width: 0.06, curve: [0.3, 0.4] }), size: [4.0, 8.0], note: 'generated: skid marks curving right' } ] },
};

let total = 0;
for (const [type, set] of Object.entries(SETS)) {
  let n = 0;
  for (const v of set.v) {
    n++;
    const key = `${type}_${n}`, o = { surface: set.surface, ...v };
    const files = v.acg ? await acgDecal(key, o, set.group) : await generated(key, await v.gen(), o, set.group);
    const size = files.reduce((s, f) => s + fs.statSync(path.join(ASSETS, f)).size, 0); total += size;
    console.log(key.padEnd(20), `${(v.res || [0, 0]).join('x')}`.padEnd(10), files.map((f) => kb(path.join(ASSETS, f))).join(' + '), 'KB', result.textures[`${key}.color`].avg);
  }
  // alias: decal_<type> = variation 1
  result.materials[type] = { ...result.materials[`${type}_1`], variations: n };
}
writeJSON(path.join(DATA, 'textures.decals.json'), result);
console.log(`total ${(total / 1048576).toFixed(2)} MB, ${Object.keys(result.materials).length} decal materials`);
