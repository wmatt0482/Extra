// Building-front materials with an emissive window map (docs/CONTRACTS.md 5.4, "Facades").
//  - ambientCG procedural facades (CC0): daytime colour set + the lit-window emission of its night variant
//  - composed facades: a CC0 wall material with windows drawn on top (SVG -> colour / height / ARM / emission)
// Each facade tiles in whole floors and bays; `floors`, `bays` and `tile` (metres) are recorded per material.
// Usage: ZH_ASSET_TOOLS=<dir> node tools/assets/build-facades.mjs [--only name,name]
import fs from 'node:fs';
import path from 'node:path';
import { tool, ASSETS, DATA, writeJSON, readJSON, acgSet, avgColor, kb } from './lib.mjs';
import { sourceMap, sourceMeta } from './build-textures.mjs';

const sharp = tool('sharp');
const OUT = path.join(ASSETS, 'textures');
const N = 1024;
const args = process.argv.slice(2);
const ONLY = args.includes('--only') ? new Set(args[args.indexOf('--only') + 1].split(',')) : null;

const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
const svgRaw = async (svg, channels = 4, size = N) => {
  let img = sharp(Buffer.from(svg), { density: 72 }).resize(size, size, { fit: 'fill' });
  img = channels === 1 ? img.flatten({ background: '#000' }).greyscale() : channels === 3 ? img.flatten({ background: '#000' }).removeAlpha() : img.ensureAlpha();
  return img.raw().toBuffer();
};
const svg = (body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${N}" viewBox="0 0 ${N} ${N}"><defs>${defs}</defs>${body}</svg>`;
const R = (x, y, w, h, fill, extra = '') => `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" fill="${fill}" ${extra}/>`;

async function save(name, suffix, raw, channels, q, srgb, extra = {}, size = N) {
  const file = path.join(OUT, `${name}_${suffix}.webp`);
  await sharp(raw, { raw: { width: size, height: size, channels } }).webp({ quality: q, effort: 6, smartSubsample: true }).toFile(file);
  return { src: `textures/${name}_${suffix}.webp`, group: extra.group || 'core', ...(srgb ? { srgb: true, avg: avgColor(raw, channels) } : { avg: extra.avg || '#8080ff' }) };
}
const armAvg = (buf) => { let a = 0, r = 0, m = 0; const n = buf.length / 3; for (let i = 0; i < buf.length; i += 3) { a += buf[i]; r += buf[i + 1]; m += buf[i + 2]; } return { hex: hex(a / n, r / n, m / n), rough: r / n / 255 }; };
const matDef = (name, o) => ({ color: `${name}.color`, normal: `${name}.normal`, arm: `${name}.arm`, emissive: `${name}.emissive`, alpha: null, tile: o.tile, roughness: 1, metalness: 1,
  normalScale: o.normalScale ?? 1, surface: o.surface || 'brick', tint: '#ffffff', transparent: false, alphaTest: 0, floors: o.floors, bays: o.bays, windowPhase: o.windowPhase ?? (o.kind === 'acg' ? [0.5, 0.5] : [0, 0]), emissiveColor: '#ffffff', emissiveIntensity: o.emissiveIntensity ?? 1.6, litFraction: o.lit, note: o.note });

// ---------------------------------------------------------------------------------------------------------------
// 1. ambientCG facades: colour / normal / ARM from the unlit "A" variant, emission from the lit "B" variant
// ---------------------------------------------------------------------------------------------------------------
async function acgFacade(name, o) {
  const textures = {};
  const col = await sharp(sourceMap(o.day, 'color', N)).resize(N, N).removeAlpha().raw().toBuffer();
  textures[`${name}.color`] = await save(name, 'color', col, 3, 80, true, o);
  const nor = await sharp(sourceMap(o.day, 'normal', N)).resize(N, N).removeAlpha().raw().toBuffer();
  textures[`${name}.normal`] = await save(name, 'normal', nor, 3, 82, false, o);
  const g = async (m) => { const f = sourceMap(o.day, m, N); return f ? sharp(f).resize(N, N).greyscale().raw().toBuffer() : null; };
  const [ao, ro, me] = [await g('ao'), await g('rough'), await g('metal')];
  const arm = Buffer.alloc(N * N * 3);
  for (let i = 0; i < N * N; i++) { arm[i * 3] = ao ? ao[i] : 255; arm[i * 3 + 1] = ro[i]; arm[i * 3 + 2] = me ? me[i] : 0; }
  textures[`${name}.arm`] = await save(name, 'arm', arm, 3, 78, false, { ...o, avg: armAvg(arm).hex });
  const em = await sharp(sourceMap(o.night, 'emission', N)).resize(N, N).removeAlpha().raw().toBuffer();
  textures[`${name}.emissive`] = await save(name, 'emissive', em, 3, 80, true, o);
  let lit = 0; for (let i = 0; i < em.length; i += 3) if (em[i] + em[i + 1] + em[i + 2] > 90) lit++;
  const files = Object.values(textures).map((t) => t.src).join(', ');
  const attribution = [...new Set([o.day, o.night])].map((s) => ({ file: files, material: name, ...sourceMeta(s) }));
  return { textures, material: matDef(name, { ...o, lit: +(lit / (N * N)).toFixed(3) }), attribution };
}

// ---------------------------------------------------------------------------------------------------------------
// 2. glass curtain wall: ambientCG Facade006 (no emission in the set) cropped to 8 panes x 4 floors,
//    with a generated emission map (runs of lit offices, blinds, colour temperature variation)
// ---------------------------------------------------------------------------------------------------------------
async function glassFacade(name, o) {
  const set = acgSet('Facade006', '2K');
  const crop = (map, ch) => { let s = sharp(set.file(map)).extract({ left: 0, top: 0, width: N, height: N }); s = ch === 1 ? s.greyscale() : s.removeAlpha(); return s.raw().toBuffer(); };
  const col = await crop('Color', 3);
  // find the glass bands (rows) and mullions (columns) from the colour map
  const rowL = new Float32Array(N), colL = new Float32Array(N);
  for (let y = 0; y < N; y++) { let s = 0; for (let x = 0; x < N; x++) s += col[(y * N + x) * 3 + 1]; rowL[y] = s / N; }
  const rowMid = (Math.max(...rowL) + Math.min(...rowL)) / 2;
  const bands = []; let start = -1;
  for (let y = 0; y <= N; y++) { const glass = y < N && rowL[y] < rowMid; if (glass && start < 0) start = y; if (!glass && start >= 0) { if (y - start > 20) bands.push([start, y]); start = -1; } }
  const b0 = bands[0];
  for (let x = 0; x < N; x++) { let s = 0; for (let y = b0[0] + 8; y < b0[1] - 8; y++) s += col[(y * N + x) * 3 + 1]; colL[x] = s / (b0[1] - b0[0] - 16); }
  const colMid = (Math.max(...colL) + Math.min(...colL)) / 2;
  const panes = []; start = -1;
  for (let x = 0; x <= N; x++) { const glass = x < N && colL[x] < colMid; if (glass && start < 0) start = x; if (!glass && start >= 0) { if (x - start > 30) panes.push([start, x]); start = -1; } }
  const rand = rng(o.seed || 7);
  let body = '', defs = '<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.45"/></linearGradient>';
  let litPanes = 0;
  for (const [y0, y1] of bands) {
    let i = 0;
    while (i < panes.length) {
      const run = 1 + Math.floor(rand() * 4), on = rand() < o.litChance;
      const tone = rand() < 0.75 ? [222, 236, 255] : rand() < 0.5 ? [255, 214, 160] : [205, 255, 236];
      const blinds = rand() < 0.3, level = 0.55 + rand() * 0.45;
      for (let k = 0; k < run && i < panes.length; k++, i++) {
        if (!on) continue;
        const [x0, x1] = panes[i], v = level * (0.85 + rand() * 0.15);
        body += R(x0 + 1, y0 + 2, x1 - x0 - 2, y1 - y0 - 3, hex(tone[0] * v, tone[1] * v, tone[2] * v));
        body += R(x0 + 1, y0 + 2, x1 - x0 - 2, y1 - y0 - 3, 'url(#g)');
        if (blinds) { const hgt = (y1 - y0) * (0.35 + rand() * 0.5); for (let yy = y0 + 2; yy < y0 + hgt; yy += 5) body += R(x0 + 1, yy, x1 - x0 - 2, 2, '#000', 'opacity="0.45"'); }
        else if (rand() < 0.5) body += R(x0 + 1, y1 - (y1 - y0) * 0.28, x1 - x0 - 2, (y1 - y0) * 0.28 - 1, '#000', 'opacity="0.35"');   // desks and furniture below the sill line
        litPanes++;
      }
    }
  }
  const em = await svgRaw(svg(R(0, 0, N, N, '#000') + body), 3);
  const textures = {};
  textures[`${name}.color`] = await save(name, 'color', col, 3, 82, true, o);
  textures[`${name}.normal`] = await save(name, 'normal', await crop('NormalGL', 3), 3, 84, false, o);
  const [ro, me] = [await crop('Roughness', 1), await crop('Metalness', 1)];
  const arm = Buffer.alloc(N * N * 3);
  for (let i = 0; i < N * N; i++) { arm[i * 3] = 255; arm[i * 3 + 1] = ro[i]; arm[i * 3 + 2] = me[i]; }
  textures[`${name}.arm`] = await save(name, 'arm', arm, 3, 80, false, { ...o, avg: armAvg(arm).hex });
  textures[`${name}.emissive`] = await save(name, 'emissive', em, 3, 82, true, o);
  const files = Object.values(textures).map((t) => t.src).join(', ');
  console.log(`   glass grid: ${panes.length} panes x ${bands.length} floors, ${litPanes} lit`);
  return { textures, material: matDef(name, { ...o, floors: bands.length, bays: panes.length, lit: +(litPanes / (panes.length * bands.length)).toFixed(2) }),
    attribution: [{ file: files, material: name, ...sourceMeta('acg:Facade006'), note: 'cropped to 7 x 4 panes; emission map generated by tools/assets/build-facades.mjs' }] };
}

// ---------------------------------------------------------------------------------------------------------------
// 3. composed facades: wall material + drawn windows
// ---------------------------------------------------------------------------------------------------------------
async function tiled(file, rep, channels, gradeFn) {
  const s = Math.round(N / rep);
  let img = sharp(file).resize(s, s, { kernel: 'lanczos3' });
  img = channels === 1 ? img.greyscale() : img.removeAlpha();
  let { data } = await img.raw().toBuffer({ resolveWithObject: true });
  if (gradeFn) data = gradeFn(data);
  const out = Buffer.alloc(N * N * channels);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const sx = x % s, sy = y % s; for (let c = 0; c < channels; c++) out[(y * N + x) * channels + c] = data[(sy * s + sx) * channels + c]; }
  return out;
}
/** Height (0..255 grey) -> tangent-space normal (OpenGL), strength in texels. */
function heightToNormal(h, strength) {
  const out = Buffer.alloc(N * N * 3);
  const at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) / 255 * strength, dy = (at(x, y + 1) - at(x, y - 1)) / 255 * strength;
    const l = Math.hypot(dx, dy, 1), o = (y * N + x) * 3;
    out[o] = Math.round((-dx / l * 0.5 + 0.5) * 255); out[o + 1] = Math.round((dy / l * 0.5 + 0.5) * 255); out[o + 2] = Math.round((1 / l * 0.5 + 0.5) * 255);
  }
  return out;
}

async function composed(name, o) {
  const rand = rng(o.seed || 1);
  const px = N / o.tile;                       // pixels per metre
  const cw = N / o.bays, ch = N / o.floors;    // cell size
  const L = { col: '', mul: '', hgt: '', rough: '', metal: '', em: '', mask: '' };
  const defs = `<linearGradient id="gl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.10"/><stop offset="0.5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.25"/></linearGradient>
    <linearGradient id="eg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.12"/><stop offset="0.35" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.5"/></linearGradient>
    <linearGradient id="streak" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0.42"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
    <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0.55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
    <filter id="b2"><feGaussianBlur stdDeviation="2"/></filter><filter id="b5"><feGaussianBlur stdDeviation="5"/></filter><filter id="b1"><feGaussianBlur stdDeviation="0.8"/></filter>`;
  let lit = 0, total = 0;
  for (let fy = 0; fy < o.floors; fy++) {
    // belt course / floor band
    if (o.band) {
      const by = (fy + 1) * ch - o.band.h * px;
      L.col += R(0, by, N, o.band.h * px, o.band.color);
      L.hgt += R(0, by, N, o.band.h * px, '#b4b4b4');
      L.mul += R(0, by + o.band.h * px, N, 14, 'url(#shade)', 'opacity="0.7"');         // shadow cast below the band (wraps to next cell top)
      L.mul += R(0, by - 2, N, 3, '#000', 'opacity="0.25"');
      L.rough += R(0, by, N, o.band.h * px, '#c8c8c8');
      L.mask += R(0, by, N, o.band.h * px, '#fff');
    }
    for (let bx = 0; bx < o.bays; bx++) {
      total++;
      const W = o.window, ww = W.w * px, wh = W.h * px;
      const x0 = bx * cw + (cw - ww) / 2, y1 = (fy + 1) * ch - W.sill * px, y0 = y1 - wh;
      if (o.pilaster && bx === 0) { /* drawn once per column below */ }
      // recess: soft contact shadow around the opening, hard shadow under the head
      L.mul += R(x0 - 5, y0 - 5, ww + 10, wh + 10, '#000', 'opacity="0.5" filter="url(#b5)"');
      // lintel and sill
      if (W.lintel) { const lh = W.lintel.h * px, e = (W.lintel.over || 0.12) * px; L.col += R(x0 - e, y0 - lh, ww + 2 * e, lh, W.lintel.color); L.hgt += R(x0 - e, y0 - lh, ww + 2 * e, lh, '#a8a8a8'); L.rough += R(x0 - e, y0 - lh, ww + 2 * e, lh, W.lintel.rough || '#b0b0b0'); L.mask += R(x0 - e, y0 - lh, ww + 2 * e, lh, '#fff'); if (W.lintel.metal) L.metal += R(x0 - e, y0 - lh, ww + 2 * e, lh, '#fff'); L.mul += R(x0 - e, y0 - lh + lh * 0.75, ww + 2 * e, lh * 0.25, '#000', 'opacity="0.35"'); }
      const sh = W.sillH * px, se = 0.08 * px;
      L.col += R(x0 - se, y1, ww + 2 * se, sh, W.sillColor); L.hgt += R(x0 - se, y1, ww + 2 * se, sh, '#c0c0c0'); L.rough += R(x0 - se, y1, ww + 2 * se, sh, '#b8b8b8'); L.mask += R(x0 - se, y1, ww + 2 * se, sh, '#fff');
      L.mul += R(x0 - se, y1 + sh, ww + 2 * se, 9, 'url(#shade)');
      // dirt streaks running down from the sill ends and a few random points
      for (const sx of [x0 - se + 2, x0 + ww + se - 8, x0 + ww * (0.2 + rand() * 0.6)]) { const sl = (0.5 + rand() * 1.1) * px, sw = 4 + rand() * 7; L.mul += R(sx, y1 + sh, sw, sl, 'url(#streak)', `opacity="${(0.35 + rand() * 0.5).toFixed(2)}" filter="url(#b1)"`); }
      // frame
      L.col += R(x0, y0, ww, wh, W.frame); L.hgt += R(x0, y0, ww, wh, '#606060'); L.mask += R(x0, y0, ww, wh, '#fff');
      L.rough += R(x0, y0, ww, wh, W.frameRough || '#909090'); if (W.frameMetal) L.metal += R(x0, y0, ww, wh, '#fff');
      L.mul += R(x0, y0, ww, 10, 'url(#shade)');                                           // head shadow on frame and glass
      // panes
      const on = rand() < o.litChance; if (on) lit++;
      const lights = o.lights, tone = rgb(lights[Math.floor(rand() * lights.length)]), level = 0.6 + rand() * 0.4;
      const fo = W.frameW * px, mu = W.muntin * px, pw = (ww - 2 * fo - (W.cols - 1) * mu) / W.cols, ph = (wh - 2 * fo - (W.rows - 1) * mu) / W.rows;
      const curtain = W.curtains && rand() < W.curtains, curtainTone = curtain ? mix([150, 140, 125], [205, 198, 185], rand()) : null, drop = curtain ? 0.3 + rand() * 0.7 : 0;
      for (let r = 0; r < W.rows; r++) for (let c = 0; c < W.cols; c++) {
        const gx = x0 + fo + c * (pw + mu), gy = y0 + fo + r * (ph + mu);
        const broken = rand() < (W.broken || 0), frosted = rand() < (W.frosted || 0), v = rand();
        let g = mix(rgb(W.glass[0]), rgb(W.glass[1]), v);
        if (frosted) g = mix(g, [120, 128, 126], 0.55);
        if (broken) g = [8, 9, 10];
        L.col += R(gx, gy, pw, ph, hex(...g)) + R(gx, gy, pw, ph, 'url(#gl)');
        L.hgt += R(gx, gy, pw, ph, '#2c2c2c');
        L.rough += R(gx, gy, pw, ph, broken ? '#e0e0e0' : frosted ? '#787878' : hex(...Array(3).fill(26 + v * 50)));
        L.metal += R(gx, gy, pw, ph, '#000');
        if (curtain && !broken) {
          const cy = Math.min(1, Math.max(0, (drop * wh - (gy - y0)) / ph));
          if (cy > 0) { L.col += R(gx, gy, pw, ph * cy, hex(...curtainTone), 'opacity="0.8"'); L.rough += R(gx, gy, pw, ph * cy, '#5a5a5a'); }
        }
        if (on) {
          const k = level * (frosted ? 0.9 : broken ? 1 : 0.72 + rand() * 0.28) * (curtain ? 0.8 : 1);
          const t = curtain ? mix(tone, [255, 190, 120], 0.35) : tone;
          L.em += R(gx, gy, pw, ph, hex(t[0] * k, t[1] * k, t[2] * k));
          if (!curtain && W.interior && rand() < 0.6) L.em += R(gx, gy + ph * (0.55 + rand() * 0.3), pw, ph, '#000', 'opacity="0.4"');
        }
      }
      if (on) L.em += R(x0 + fo, y0 + fo, ww - 2 * fo, wh - 2 * fo, 'url(#eg)');
      // operable vent section with a heavier frame (factory windows)
      if (W.vent) { const vc = Math.floor((W.cols - W.vent[0]) / 2), vr = Math.floor((W.rows - W.vent[1]) / 2); const vx = x0 + fo + vc * (pw + mu) - mu, vy = y0 + fo + vr * (ph + mu) - mu, vw = W.vent[0] * (pw + mu) + mu, vh = W.vent[1] * (ph + mu) + mu;
        L.col += R(vx, vy, vw, vh, 'none', `stroke="${W.frame}" stroke-width="${(mu * 1.6).toFixed(1)}"`); L.hgt += R(vx, vy, vw, vh, 'none', `stroke="#707070" stroke-width="${(mu * 1.6).toFixed(1)}"`); }
    }
  }
  if (o.pilaster) for (let bx = 0; bx < o.bays; bx++) {
    const pwid = o.pilaster.w * px, x = bx * cw - pwid / 2;
    for (const xx of [x, x + N]) {
      L.hgt = R(xx, 0, pwid, N, '#989898') + L.hgt;
      L.mul += R(xx - 5, 0, 5, N, '#000', 'opacity="0.38"') + R(xx + pwid, 0, 9, N, '#000', 'opacity="0.3" filter="url(#b2)"') + R(xx, 0, pwid, N, '#fff', 'opacity="0.0"');
    }
  }
  // ---- rasterise the layers
  const colL = await svgRaw(svg(L.col, defs), 4), mulL = await svgRaw(svg(L.mul, defs), 4), maskL = await svgRaw(svg(R(0, 0, N, N, '#000') + L.mask), 1);
  const hgtL = await svgRaw(svg(R(0, 0, N, N, '#808080') + L.hgt, defs), 1), roughL = await svgRaw(svg(L.rough, defs), 4), metalL = await svgRaw(svg(L.metal, defs), 4);
  const emL = await svgRaw(svg(R(0, 0, N, N, '#000') + L.em, defs), 3);
  // ---- base wall
  const tint = o.base.tint ? rgb(o.base.tint).map((v) => v / 255) : [1, 1, 1], gain = o.base.gain || 1, desat = o.base.desaturate || 0;
  const col = await tiled(sourceMap(o.base.src, 'color', N), o.base.rep, 3, (d) => { for (let i = 0; i < d.length; i += 3) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; for (let c = 0; c < 3; c++) d[i + c] = Math.max(0, Math.min(255, (d[i + c] + (l - d[i + c]) * desat) * gain * tint[c])); } return d; });
  const baseN = await tiled(sourceMap(o.base.src, 'normal', N), o.base.rep, 3);
  let baseArm;
  const packed = o.base.src.startsWith('ph:') ? sourceMap(o.base.src, 'arm', N) : null;
  if (packed) baseArm = await tiled(packed, o.base.rep, 3);
  else { const r = await tiled(sourceMap(o.base.src, 'rough', N), o.base.rep, 1); const aoF = sourceMap(o.base.src, 'ao', N); const a = aoF ? await tiled(aoF, o.base.rep, 1) : null; baseArm = Buffer.alloc(N * N * 3); for (let i = 0; i < N * N; i++) { baseArm[i * 3] = a ? a[i] : 255; baseArm[i * 3 + 1] = r[i]; baseArm[i * 3 + 2] = 0; } }
  // large-scale weathering so the base wall does not read as a small repeat: low-frequency darkening, tileable
  const wr = rng((o.seed || 1) * 31 + 5), waves = Array.from({ length: 10 }, () => [1 + Math.floor(wr() * 3), 1 + Math.floor(wr() * 3), wr() * 6.283, wr() * 6.283, wr()]);
  const weather = (x, y) => { let s = 0; for (const [fx, fy, p1, p2, a] of waves) s += a * Math.sin(fx * x / N * 6.283 + p1) * Math.sin(fy * y / N * 6.283 + p2); return s / 4; };
  const hN = heightToNormal(hgtL, o.relief || 2.2);
  const arm = Buffer.alloc(N * N * 3), nor = Buffer.alloc(N * N * 3);
  for (let i = 0; i < N * N; i++) {
    const x = i % N, y = (i / N) | 0, o3 = i * 3, o4 = i * 4;
    const w = 1 + (o.weathering ?? 0.1) * weather(x, y);
    const a = colL[o4 + 3] / 255, m = mulL[o4 + 3] / 255, k = 1 - m * (1 - mulL[o4] / 255);
    for (let c = 0; c < 3; c++) col[o3 + c] = Math.max(0, Math.min(255, ((col[o3 + c] * w) * (1 - a) + colL[o4 + c] * a) * k));
    // normal: wall detail outside drawn elements, height-derived relief everywhere
    const mk = Math.max(a, maskL[i] / 255), bxn = (baseN[o3] / 255 * 2 - 1) * (1 - mk), byn = (baseN[o3 + 1] / 255 * 2 - 1) * (1 - mk);
    let nx = bxn + (hN[o3] / 255 * 2 - 1), ny = byn + (hN[o3 + 1] / 255 * 2 - 1), nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    nor[o3] = Math.round((nx * 0.5 + 0.5) * 255); nor[o3 + 1] = Math.round((ny * 0.5 + 0.5) * 255); nor[o3 + 2] = Math.round((nz * 0.5 + 0.5) * 255);
    const ra = roughL[o4 + 3] / 255, ma = metalL[o4 + 3] / 255;
    arm[o3] = Math.round((baseArm[o3] * (1 - mk) + 255 * mk) * (0.45 + 0.55 * k));
    arm[o3 + 1] = Math.round(baseArm[o3 + 1] * (1 - ra) + roughL[o4] * ra);
    arm[o3 + 2] = Math.round(0 * (1 - ma) + metalL[o4] * ma);
  }
  const textures = {};
  textures[`${name}.color`] = await save(name, 'color', col, 3, 82, true, o);
  textures[`${name}.normal`] = await save(name, 'normal', nor, 3, 84, false, o);
  textures[`${name}.arm`] = await save(name, 'arm', arm, 3, 80, false, { ...o, avg: armAvg(arm).hex });
  textures[`${name}.emissive`] = await save(name, 'emissive', emL, 3, 84, true, o);
  const files = Object.values(textures).map((t) => t.src).join(', ');
  return { textures, material: matDef(name, { ...o, lit: +(lit / total).toFixed(2) }),
    attribution: [{ file: files, material: name, ...sourceMeta(o.base.src), note: 'wall material only; windows, trim and emission map generated by tools/assets/build-facades.mjs' }] };
}

const FACADES = {
  facade_brick_apartments: { kind: 'acg', day: 'acg:Facade018A', night: 'acg:Facade018B', tile: 18, floors: 6, bays: 6, surface: 'brick', group: 'core', note: '6 floors x 6 window bays per repeat (3 m floors at tile 18)' },
  facade_brick_old:        { kind: 'acg', day: 'acg:Facade020A', night: 'acg:Facade020B', tile: 18, floors: 6, bays: 6, surface: 'brick', group: 'core', note: '6 floors x 6 bays per repeat; brick piers with stone spandrels' },
  facade_office_concrete:  { kind: 'acg', day: 'acg:Facade019A', night: 'acg:Facade019B', tile: 19.2, floors: 6, bays: 6, surface: 'concrete', group: 'late', note: '6 floors x 6 bays per repeat (3.2 m floors at tile 19.2)' },
  facade_office_glass:     { kind: 'glass', tile: 12.6, surface: 'glass', group: 'late', litChance: 0.38, seed: 5, emissiveIntensity: 1.4, note: '4 floors x 7 panes per repeat (3.15 m floors, 1.8 m panes at tile 12.6)' },
  facade_industrial: {
    kind: 'composed', tile: 12, floors: 3, bays: 3, surface: 'brick', group: 'core', seed: 4, litChance: 0.5, relief: 2.4, weathering: 0.14,
    lights: ['#ffc37a', '#ffd9a0', '#d6ecff', '#e4f3d2'],
    base: { src: 'ph:red_bricks_04', rep: 5, gain: 0.82, desaturate: 0.15 },
    band: { h: 0.28, color: '#77736b' }, pilaster: { w: 0.75 },
    window: { w: 2.75, h: 2.45, sill: 0.95, sillH: 0.14, sillColor: '#8a867d', lintel: { h: 0.24, color: '#2b2d2c', metal: true, rough: '#8c8c8c' }, frame: '#1b2220', frameMetal: true, frameW: 0.05, muntin: 0.035, cols: 6, rows: 5,
      glass: ['#1d2529', '#39464a'], broken: 0.05, frosted: 0.3, vent: [2, 2] },
    note: '3 floors x 3 bays per repeat (4 m floors and bays at tile 12): brick piers, steel factory windows',
  },
  facade_stucco: {
    kind: 'composed', tile: 12, floors: 4, bays: 4, surface: 'concrete', group: 'core', seed: 9, litChance: 0.42, relief: 2.0, weathering: 0.16,
    lights: ['#ffc98a', '#ffd7a6', '#ffe2bd', '#a9c8ff'],
    base: { src: 'acg:Plaster003', rep: 4, tint: '#b9ab94', gain: 1.0 },
    band: { h: 0.14, color: '#9c917f' },
    window: { w: 1.25, h: 1.6, sill: 0.85, sillH: 0.09, sillColor: '#a59c8c', lintel: { h: 0.16, color: '#a69c8a', over: 0.1 }, frame: '#d8d3c8', frameRough: '#707070', frameW: 0.055, muntin: 0.045, cols: 2, rows: 2,
      glass: ['#171d24', '#2c3540'], curtains: 0.55, interior: true },
    note: '4 floors x 4 bays per repeat (3 m floors and bays at tile 12): painted stucco, sash windows',
  },
};

const dataFile = path.join(DATA, 'textures.facades.json');
const prev = readJSON(dataFile, { textures: {}, materials: {}, attribution: [] });
const result = { textures: {}, materials: {}, attribution: [] };
for (const [name, o] of Object.entries(FACADES)) {
  if (ONLY && !ONLY.has(name)) {
    if (prev.materials[name]) { result.materials[name] = prev.materials[name]; for (const [k, v] of Object.entries(prev.textures)) if (k.startsWith(name + '.')) result.textures[k] = v; result.attribution.push(...prev.attribution.filter((a) => a.material === name)); }
    continue;
  }
  const r = o.kind === 'acg' ? await acgFacade(name, o) : o.kind === 'glass' ? await glassFacade(name, o) : await composed(name, o);
  Object.assign(result.textures, r.textures); result.materials[name] = r.material; result.attribution.push(...r.attribution);
  console.log(name.padEnd(26), Object.values(r.textures).map((t) => kb(path.join(ASSETS, t.src))).join(' + '), 'KB  lit', r.material.litFraction);
}
writeJSON(dataFile, result);
