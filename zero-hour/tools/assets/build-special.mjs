// Special materials that have no off-the-shelf PBR set: hazard_stripes, water, glass_dirty.
//  - hazard_stripes: generated (worn yellow / black paint over steel), tileable
//  - water: generated tileable ripple normal map (two copies scrolled against each other read as harbour water)
//  - glass_dirty: glass with a dust and smear layer taken from ambientCG SurfaceImperfections015 (CC0)
// Usage: ZH_ASSET_TOOLS=<dir> node tools/assets/build-special.mjs
import path from 'node:path';
import { tool, ASSETS, DATA, writeJSON, acgSet, avgColor, kb } from './lib.mjs';
import { sourceMeta } from './build-textures.mjs';
import { clamp, smooth, lerp, fbm, heightToNormal, blur, rng } from './noise.mjs';

const sharp = tool('sharp');
const result = { textures: {}, materials: {}, attribution: [] };
const N = 512;

async function save(name, suffix, raw, channels, q, group, extra = {}) {
  const rel = `textures/${name}_${suffix}.webp`;
  await sharp(raw, { raw: { width: N, height: N, channels } }).webp({ quality: q, alphaQuality: 90, effort: 6, smartSubsample: true }).toFile(path.join(ASSETS, rel));
  result.textures[`${name}.${suffix}`] = { src: rel, group, ...(suffix === 'color' ? { srgb: true } : {}), avg: suffix === 'normal' ? '#8080ff' : avgColor(raw, channels), ...extra };
  return rel;
}
const own = (name, files) => result.attribution.push({ file: files.join(', '), material: name, title: `${name} (generated)`, author: 'ZERO HOUR project', source: 'generated', url: 'tools/assets/build-special.mjs', license: 'CC0-1.0' });

// ---- hazard stripes: 2 yellow/black pairs per repeat at 45 degrees ------------------------------------------
{
  const name = 'hazard_stripes', wear = fbm(7, 6, 5), fine = fbm(21, 48, 3), dirt = fbm(33, 3, 4), r = rng(5);
  const col = Buffer.alloc(N * N * 3), arm = Buffer.alloc(N * N * 3), hgt = new Float32Array(N * N);
  // scratches: short random strokes that cut through the paint
  const scratch = new Float32Array(N * N);
  for (let s = 0; s < 70; s++) { let x = r() * N, y = r() * N; const a = r() * 6.28, len = 10 + r() * 60; for (let t = 0; t < len; t++) { const xi = ((Math.round(x) % N) + N) % N, yi = ((Math.round(y) % N) + N) % N; scratch[yi * N + xi] = 1; x += Math.cos(a); y += Math.sin(a); } }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, u = x / N, v = y / N;
    const ph = (((x + y) % 256) + 256) % 256 / 256;                 // 0..1 across one yellow+black pair
    const yellow = smooth(0.0, 0.012, ph) * (1 - smooth(0.5, 0.512, ph));
    const chip = Math.max(smooth(0.66, 0.72, wear(u, v) * 0.75 + fine(u, v) * 0.25), scratch[i] * 0.9);     // paint gone, steel showing
    const grime = 0.78 + 0.22 * dirt(u, v), f = 0.94 + 0.12 * fine(u, v);
    const paint = yellow ? [214 * f, 158 * f, 14 * f] : [22 * f, 22 * f, 23 * f];
    const steel = [92 * f, 90 * f, 88 * f];
    for (let c = 0; c < 3; c++) col[i * 3 + c] = clamp(lerp(paint[c], steel[c], chip) * grime, 0, 255);
    arm[i * 3] = 255; arm[i * 3 + 1] = Math.round(lerp(lerp(150, 120, yellow), 95, chip) + 30 * (fine(u, v) - 0.5)); arm[i * 3 + 2] = Math.round(chip * 255);
    hgt[i] = -chip * 0.6 + yellow * 0.08 + fine(u, v) * 0.1;
  }
  const files = [await save(name, 'color', col, 3, 84, 'core'), await save(name, 'normal', heightToNormal(hgt, N, N, 2.0, true), 3, 82, 'core'), await save(name, 'arm', arm, 3, 80, 'core')];
  result.materials[name] = { color: `${name}.color`, normal: `${name}.normal`, arm: `${name}.arm`, emissive: null, alpha: null, tile: 0.6, roughness: 1, metalness: 1, normalScale: 1, surface: 'metal',
    tint: '#ffffff', transparent: false, alphaTest: 0, note: 'generated: worn yellow / black paint on steel; two stripe pairs per repeat at 45 degrees (10.6 cm stripes at tile 0.6)' };
  own(name, files);
  console.log(name.padEnd(16), files.map((f) => kb(path.join(ASSETS, f))).join(' + '), 'KB');
}

// ---- water: ripple normal map ---------------------------------------------------------------------------------
{
  const name = 'water', hgt = new Float32Array(N * N), n1 = fbm(3, 5, 5, 0.55), n2 = fbm(17, 9, 4, 0.5), r = rng(9);
  // a handful of directional swells whose wave vectors are integer cycles per tile, so the map wraps
  const swells = Array.from({ length: 9 }, () => { const kx = Math.round((r() - 0.3) * 9), ky = Math.round((r() - 0.5) * 7) || 1; return [kx, ky, r() * 6.283, 1 / (1 + Math.hypot(kx, ky))]; });
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N; let h = 0;
    for (const [kx, ky, p, a] of swells) { const s = Math.sin((kx * u + ky * v) * 6.283 + p); h += a * (1 - Math.abs(s)) * 1.4; }     // sharpened crests
    hgt[y * N + x] = h * 0.7 + n1(u, v) * 1.5 + n2(u, v) * 0.35;
  }
  const files = [await save(name, 'normal', heightToNormal(blur(hgt, N, N, 3, 3, true), N, N, 9, true), 3, 86, 'late')];
  result.materials[name] = { color: null, normal: `${name}.normal`, arm: null, emissive: null, alpha: null, tile: 7, roughness: 0.06, metalness: 0, normalScale: 0.7, surface: 'water',
    tint: '#0b1c24', transparent: true, alphaTest: 0, opacity: 0.92, envMapIntensity: 1.6, note: 'generated tileable ripple normal map only; scroll two copies at different scales and directions. tint is the deep-water colour.' };
  own(name, files);
  console.log(name.padEnd(16), files.map((f) => kb(path.join(ASSETS, f))).join(' + '), 'KB');
}

// ---- glass_dirty: glass with a dust layer ---------------------------------------------------------------------
{
  const name = 'glass_dirty', set = acgSet('SurfaceImperfections015', '1K');
  const g = async (map) => sharp(set.file(map)).resize(N, N).greyscale().raw().toBuffer();
  const op = await g('Opacity'), ro = await g('Roughness'), streak = fbm(41, 3, 4);
  let lo = 255, hi = 0; for (const v of op) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const rgba = Buffer.alloc(N * N * 4), arm = Buffer.alloc(N * N * 3);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, u = x / N, v = y / N;
    // dust mask from the scan, plus soft vertical rain streaks
    const d = clamp(((op[i] - lo) / Math.max(1, hi - lo)) * 0.85 + 0.35 * smooth(0.45, 0.8, streak(u * 3, v * 0.25)));
    rgba[i * 4] = lerp(126, 150, d); rgba[i * 4 + 1] = lerp(146, 144, d); rgba[i * 4 + 2] = lerp(152, 130, d);
    rgba[i * 4 + 3] = Math.round(clamp(0.26 + 0.5 * d) * 255);
    arm[i * 3] = 255; arm[i * 3 + 1] = Math.round(clamp(0.06 + 0.62 * d + (ro[i] / 255 - 0.5) * 0.1) * 255); arm[i * 3 + 2] = 0;
  }
  const files = [await save(name, 'color', rgba, 4, 82, 'core', { alpha: true }), await save(name, 'arm', arm, 3, 80, 'core')];
  result.materials[name] = { color: `${name}.color`, normal: null, arm: `${name}.arm`, emissive: null, alpha: null, tile: 1.3, roughness: 1, metalness: 0, normalScale: 1, surface: 'glass',
    tint: '#ffffff', transparent: true, alphaTest: 0, alphaInColor: true, opacity: 1, depthWrite: false, envMapIntensity: 1.3, note: 'alpha in the colour map: 0.26 on clean glass rising to about 0.75 where dust sits; roughness follows the dust' };
  result.attribution.push({ file: files.join(', '), material: name, ...sourceMeta('acg:SurfaceImperfections015'), note: 'dust mask only; colour, alpha and roughness composed by tools/assets/build-special.mjs' });
  console.log(name.padEnd(16), files.map((f) => kb(path.join(ASSETS, f))).join(' + '), 'KB');
}

writeJSON(path.join(DATA, 'textures.special.json'), result);
