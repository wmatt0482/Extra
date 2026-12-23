// Download CC0 PBR sets (ambientCG, Poly Haven) and convert them to game-ready WebP:
//   <name>_color.webp  sRGB colour (RGBA when the set has opacity)
//   <name>_normal.webp tangent-space normal, OpenGL convention (+Y up)
//   <name>_arm.webp    packed AO (R), roughness (G), metalness (B)
//   <name>_emissive.webp (facades / ceiling lights)
// Driven by config/materials.json; writes data/textures.materials.json (merged by build-manifest.mjs).
// Usage: ZH_ASSET_TOOLS=<dir> node tools/assets/build-textures.mjs [--force] [--only a,b]
import fs from 'node:fs';
import path from 'node:path';
import { tool, ASSETS, DATA, CONFIG, readJSON, writeJSON, acgSet, phMap, phInfo, avgColor, kb } from './lib.mjs';

const sharp = tool('sharp');
const args = process.argv.slice(2);
const FORCE = args.includes('--force');
const ONLY = args.includes('--only') ? new Set(args[args.indexOf('--only') + 1].split(',')) : null;
const OUT = path.join(ASSETS, 'textures');
fs.mkdirSync(OUT, { recursive: true });

const Q = { color: 80, normal: 82, arm: 78, emissive: 80 };

/** Resolve the source file for one logical map ('color' | 'normal' | 'rough' | 'ao' | 'metal' | 'opacity' | 'emission' | 'arm' | 'disp'). */
export function sourceMap(src, map, res) {
  const [lib, id] = src.split(':');
  if (lib === 'acg') {
    const set = acgSet(id, res >= 2048 ? '2K' : '1K');
    const n = { color: 'Color', normal: 'NormalGL', rough: 'Roughness', ao: 'AmbientOcclusion', metal: 'Metalness', opacity: 'Opacity', emission: 'Emission', disp: 'Displacement' }[map];
    return n ? set.file(n) : null;
  }
  if (lib === 'ph') {
    const r = res >= 2048 ? '2k' : '1k';
    const n = { color: ['Diffuse', 'diff', 'col', 'Color'], normal: ['nor_gl'], arm: ['arm'], rough: ['Rough'], ao: ['AO'], metal: ['Metal'], opacity: ['opacity', 'Opacity', 'alpha', 'mask'], disp: ['Displacement'] }[map] || [];
    for (const k of n) { const f = phMap(id, k, r); if (f) return f; }
    return null;
  }
  throw new Error('unknown source ' + src);
}

export function sourceMeta(src) {
  const [lib, id] = src.split(':');
  if (lib === 'acg') return { title: id.replace(/([a-z])(\d)/i, '$1 $2'), author: 'Lennart Demes (ambientCG)', source: 'ambientCG', url: `https://ambientcg.com/a/${id}`, license: 'CC0-1.0' };
  const info = phInfo(id);
  return { title: info.name, author: Object.keys(info.authors || {}).join(', '), source: 'Poly Haven', url: `https://polyhaven.com/a/${id}`, license: 'CC0-1.0' };
}

const grey = async (file, size) => (file ? sharp(file).resize(size, size, { kernel: 'lanczos3' }).greyscale().raw().toBuffer() : null);

/** Apply colour grading so a set can be tinted in the engine: { desaturate: 0..1, normalize: targetMeanLuma 0..1, gain, gamma }. */
export function grade(rgb, channels, p = {}) {
  const n = rgb.length / channels;
  if (p.desaturate) {
    const d = p.desaturate;
    for (let i = 0; i < n; i++) {
      const o = i * channels, l = 0.2126 * rgb[o] + 0.7152 * rgb[o + 1] + 0.0722 * rgb[o + 2];
      rgb[o] += (l - rgb[o]) * d; rgb[o + 1] += (l - rgb[o + 1]) * d; rgb[o + 2] += (l - rgb[o + 2]) * d;
    }
  }
  let gain = p.gain || 1;
  if (p.normalize) {
    let s = 0;
    for (let i = 0; i < n; i++) { const o = i * channels; s += 0.2126 * rgb[o] + 0.7152 * rgb[o + 1] + 0.0722 * rgb[o + 2]; }
    gain *= (p.normalize * 255) / (s / n);
  }
  const contrast = p.contrast || 1;
  if (gain !== 1 || contrast !== 1 || p.tint) {
    const t = p.tint ? [1, 3, 5].map((k) => parseInt(p.tint.slice(k, k + 2), 16) / 255) : [1, 1, 1];
    const mid = (p.normalize || 0.5) * 255;
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) {
      const o = i * channels + c;
      rgb[o] = Math.max(0, Math.min(255, ((rgb[o] * gain - mid) * contrast + mid) * t[c]));
    }
  }
  return rgb;
}

/** Convert one material definition. Returns { textures, material, attribution }. */
export async function convert(name, def) {
  const size = def.res || 1024;
  const srcOf = (map) => (def.maps && def.maps[map]) || def.src;
  const textures = {}, files = [];
  const group = def.group || 'late';
  const mat = {
    color: null, normal: null, arm: null, emissive: null, alpha: null,
    tile: def.tile ?? 2, roughness: def.roughness ?? 1, metalness: def.metalness ?? 0, normalScale: def.normalScale ?? 1,
    surface: def.surface || 'concrete', tint: def.tint || '#ffffff', transparent: !!def.transparent, alphaTest: def.alphaTest || 0,
  };
  for (const k of ['opacity', 'side', 'unlit', 'emissiveColor', 'emissiveIntensity', 'floors', 'bays', 'variations', 'note', 'depthWrite', 'envMapIntensity']) if (def[k] !== undefined) mat[k] = def[k];
  const want = def.want || ['color', 'normal', 'arm'];
  const out = (suffix) => path.join(OUT, `${name}_${suffix}.webp`);
  const rel = (suffix) => `textures/${name}_${suffix}.webp`;
  const texDef = (suffix, extra) => ({ src: rel(suffix), group, ...(def.repeat === false ? { repeat: false } : {}), ...extra });

  // ---- colour (+ alpha)
  if (want.includes('color')) {
    const f = sourceMap(srcOf('color'), 'color', size);
    if (!f) throw new Error(`${name}: no colour map in ${srcOf('color')}`);
    let img = sharp(f).resize(size, size, { kernel: 'lanczos3' }).removeAlpha();
    let { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
    let ch = info.channels;
    if (def.grade) { const fl = Float32Array.from(data); grade(fl, ch, def.grade); data = Buffer.from(Uint8ClampedArray.from(fl)); }
    let hasAlpha = false;
    if (def.alpha) {
      const a = await grey(sourceMap(srcOf('opacity'), 'opacity', size), size);
      if (!a) throw new Error(`${name}: no opacity map`);
      const rgba = Buffer.alloc(size * size * 4);
      for (let i = 0; i < size * size; i++) { rgba[i * 4] = data[i * 3]; rgba[i * 4 + 1] = data[i * 3 + 1]; rgba[i * 4 + 2] = data[i * 3 + 2]; rgba[i * 4 + 3] = a[i]; }
      data = rgba; ch = 4; hasAlpha = true;
    }
    const avg = avgColor(data, ch);
    if (FORCE || !fs.existsSync(out('color'))) await sharp(data, { raw: { width: size, height: size, channels: ch } }).webp({ quality: def.q?.color || Q.color, alphaQuality: 90, effort: 6, smartSubsample: true }).toFile(out('color'));
    textures[`${name}.color`] = texDef('color', { srgb: true, avg, ...(hasAlpha ? { alpha: true } : {}) });
    mat.color = `${name}.color`; files.push(rel('color'));
    if (hasAlpha) mat.alphaInColor = true;
  }
  // ---- normal
  if (want.includes('normal')) {
    const f = sourceMap(srcOf('normal'), 'normal', size);
    if (f) {
      const ns = def.normalRes || size;
      if (FORCE || !fs.existsSync(out('normal'))) await sharp(f).resize(ns, ns, { kernel: 'lanczos3' }).removeAlpha().webp({ quality: def.q?.normal || Q.normal, effort: 6, smartSubsample: true }).toFile(out('normal'));
      textures[`${name}.normal`] = texDef('normal', { avg: '#8080ff' });
      mat.normal = `${name}.normal`; files.push(rel('normal'));
    }
  }
  // ---- ARM
  if (want.includes('arm')) {
    const as = def.armRes || size;
    const src = srcOf('arm');
    let buf = null, hasMetal = false, meanR = 0;
    const packed = src.startsWith('ph:') ? sourceMap(src, 'arm', as) : null;
    if (packed) {
      buf = await sharp(packed).resize(as, as, { kernel: 'lanczos3' }).removeAlpha().raw().toBuffer();
    } else {
      const r = await grey(sourceMap(src, 'rough', as), as);
      const ao = await grey(sourceMap(src, 'ao', as), as);
      const m = await grey(sourceMap(src, 'metal', as), as);
      if (r) {
        buf = Buffer.alloc(as * as * 3);
        for (let i = 0; i < as * as; i++) { buf[i * 3] = ao ? ao[i] : 255; buf[i * 3 + 1] = r[i]; buf[i * 3 + 2] = m ? m[i] : 0; }
      }
    }
    if (buf) {
      if (def.roughRemap) { const [lo, hi] = def.roughRemap; for (let i = 1; i < buf.length; i += 3) buf[i] = Math.max(0, Math.min(255, lo * 255 + (buf[i] / 255) * (hi - lo) * 255)); }
      let sa = 0, sr = 0, sm = 0; const n = buf.length / 3;
      for (let i = 0; i < buf.length; i += 3) { sa += buf[i]; sr += buf[i + 1]; sm += buf[i + 2]; }
      hasMetal = sm / n > 8; meanR = sr / n / 255;
      const hex = '#' + [sa / n, sr / n, sm / n].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
      if (FORCE || !fs.existsSync(out('arm'))) await sharp(buf, { raw: { width: as, height: as, channels: 3 } }).webp({ quality: def.q?.arm || Q.arm, effort: 6, smartSubsample: true }).toFile(out('arm'));
      textures[`${name}.arm`] = texDef('arm', { avg: hex });
      mat.arm = `${name}.arm`; files.push(rel('arm'));
      if (def.metalness === undefined) mat.metalness = hasMetal ? 1 : 0;
      mat.meanRoughness = +meanR.toFixed(2);
    }
  }
  // ---- emissive
  if (want.includes('emissive')) {
    const f = sourceMap(srcOf('emissive'), 'emission', size);
    if (f) {
      const es = def.emissiveRes || size;
      const { data } = await sharp(f).resize(es, es, { kernel: 'lanczos3' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      if (FORCE || !fs.existsSync(out('emissive'))) await sharp(data, { raw: { width: es, height: es, channels: 3 } }).webp({ quality: Q.emissive, effort: 6 }).toFile(out('emissive'));
      textures[`${name}.emissive`] = texDef('emissive', { srgb: true, avg: avgColor(data, 3) });
      mat.emissive = `${name}.emissive`; files.push(rel('emissive'));
    }
  }
  const sources = [...new Set([def.src, ...Object.values(def.maps || {})].filter(Boolean))];
  const attribution = sources.map((s) => ({ file: files.join(', '), material: name, ...sourceMeta(s) }));
  return { textures, material: mat, attribution };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const cfg = readJSON(path.join(CONFIG, 'materials.json'));
  const dataFile = path.join(DATA, 'textures.materials.json');
  const prev = readJSON(dataFile, { textures: {}, materials: {}, attribution: [] });
  const result = { textures: {}, materials: {}, attribution: [] };
  let total = 0;
  for (const [name, def] of Object.entries(cfg)) {
    if (name.startsWith('_')) continue;
    if (ONLY && !ONLY.has(name)) {       // keep the previous record
      if (prev.materials[name]) {
        result.materials[name] = prev.materials[name];
        for (const [k, v] of Object.entries(prev.textures)) if (k.startsWith(name + '.')) result.textures[k] = v;
        result.attribution.push(...prev.attribution.filter((a) => a.material === name));
      }
      continue;
    }
    try {
      if (!def.src && !def.maps) {        // parameter-only material or one that borrows another's maps
        const m = { color: null, normal: null, arm: null, emissive: null, alpha: null, tile: def.tile ?? 1, roughness: def.roughness ?? 0.5, metalness: def.metalness ?? 0,
          normalScale: def.normalScale ?? 1, surface: def.surface || 'metal', tint: def.tint || '#ffffff', transparent: !!def.transparent, alphaTest: def.alphaTest || 0 };
        for (const k of ['opacity', 'side', 'unlit', 'emissiveColor', 'emissiveIntensity', 'note', 'depthWrite', 'envMapIntensity']) if (def[k] !== undefined) m[k] = def[k];
        if (def.use) for (const [slot, key] of Object.entries(def.use)) m[slot] = key;
        result.materials[name] = m;
        console.log(`${name.padEnd(26)} (parameters only)`);
        continue;
      }
      const r = await convert(name, def);
      Object.assign(result.textures, r.textures);
      result.materials[name] = r.material;
      result.attribution.push(...r.attribution);
      const sizes = Object.values(r.textures).map((t) => kb(path.join(ASSETS, t.src)));
      total += sizes.reduce((a, b) => a + b, 0);
      console.log(`${name.padEnd(26)} ${String(def.res || 1024).padStart(4)}  ${sizes.join(' + ')} KB  avg ${r.textures[name + '.color']?.avg || '-'}  rough ${r.material.meanRoughness ?? '-'} metal ${r.material.metalness}`);
    } catch (e) { console.error(`FAILED ${name}: ${e.message}`); process.exitCode = 1; }
  }
  writeJSON(dataFile, result);
  console.log(`total ${Math.round(total / 1024 * 10) / 10} MB for this run`);
}
