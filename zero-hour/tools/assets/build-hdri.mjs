// Poly Haven HDRIs (CC0): a 1K Radiance .hdr for image-based lighting plus a tonemapped 4096 x 2048 WebP
// background per time of day. Also records the brightest direction (sun / moon) and sky colours so the
// renderer can line up its directional light and fog. Driven by config/hdri.json; writes data/hdri.json.
// Usage: ZH_ASSET_TOOLS=<dir> node tools/assets/build-hdri.mjs [--force]
import fs from 'node:fs';
import path from 'node:path';
import { tool, ASSETS, DATA, CONFIG, readJSON, writeJSON, fetchCached, phInfo, kb } from './lib.mjs';

const sharp = tool('sharp');
const FORCE = process.argv.includes('--force');
const OUT = path.join(ASSETS, 'hdri');
fs.mkdirSync(OUT, { recursive: true });

/** Minimal Radiance RGBE (.hdr) reader -> { width, height, data: Float32Array RGB (linear) }. */
export function readHDR(file) {
  const buf = fs.readFileSync(file);
  let pos = 0;
  const line = () => { let s = ''; while (buf[pos] !== 10) s += String.fromCharCode(buf[pos++]); pos++; return s; };
  let l = line();
  if (!/^#\?(RADIANCE|RGBE)/.test(l)) throw new Error('not an HDR file');
  while ((l = line()) !== '') { /* header */ }
  const m = /-Y (\d+) \+X (\d+)/.exec(line());
  const height = +m[1], width = +m[2];
  const data = new Float32Array(width * height * 3);
  const scan = new Uint8Array(width * 4);
  for (let y = 0; y < height; y++) {
    if (buf[pos] === 2 && buf[pos + 1] === 2 && ((buf[pos + 2] << 8) | buf[pos + 3]) === width) {
      pos += 4;
      for (let c = 0; c < 4; c++) {
        let x = 0;
        while (x < width) {
          let n = buf[pos++];
          if (n > 128) { n -= 128; const v = buf[pos++]; while (n--) scan[x++ * 4 + c] = v; }
          else while (n--) scan[x++ * 4 + c] = buf[pos++];
        }
      }
    } else { for (let i = 0; i < width * 4; i++) scan[i] = buf[pos++]; }
    for (let x = 0; x < width; x++) {
      const e = scan[x * 4 + 3], f = e ? Math.pow(2, e - 136) : 0, o = (y * width + x) * 3;
      data[o] = scan[x * 4] * f; data[o + 1] = scan[x * 4 + 1] * f; data[o + 2] = scan[x * 4 + 2] * f;
    }
  }
  return { width, height, data };
}

/** Radiance RGBE writer (new-style RLE scanlines). data: Float32Array RGB linear. */
export function writeHDR(file, width, height, data) {
  const chunks = [Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${height} +X ${width}\n`, 'ascii')];
  const scan = [new Uint8Array(width), new Uint8Array(width), new Uint8Array(width), new Uint8Array(width)];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 3, r = data[o], g = data[o + 1], b = data[o + 2], m = Math.max(r, g, b);
      if (m < 1e-32) { scan[0][x] = scan[1][x] = scan[2][x] = scan[3][x] = 0; continue; }
      let e = Math.ceil(Math.log2(m)); if (m / Math.pow(2, e) >= 1) e++;
      const f = 256 / Math.pow(2, e);
      scan[0][x] = Math.min(255, r * f); scan[1][x] = Math.min(255, g * f); scan[2][x] = Math.min(255, b * f); scan[3][x] = e + 128;
    }
    const out = [2, 2, width >> 8, width & 255];
    for (let c = 0; c < 4; c++) {
      const s = scan[c]; let x = 0;
      while (x < width) {
        let run = 1; while (x + run < width && run < 127 && s[x + run] === s[x]) run++;
        if (run >= 3) { out.push(128 + run, s[x]); x += run; continue; }
        const start = x; let n = 0;
        while (x < width && n < 128) {
          let r2 = 1; while (x + r2 < width && r2 < 3 && s[x + r2] === s[x]) r2++;
          if (r2 >= 3) break;
          x++; n++;
        }
        out.push(n); for (let i = 0; i < n; i++) out.push(s[start + i]);
      }
    }
    chunks.push(Buffer.from(out));
  }
  fs.writeFileSync(file, Buffer.concat(chunks));
}
/** Rotate an equirectangular float image about the vertical axis by shifting columns (in place copy). */
function roll(img, shiftPx) {
  const { width: w, height: h, data } = img, out = new Float32Array(data.length);
  const sh = ((Math.round(shiftPx) % w) + w) % w;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = (y * w + x) * 3, t = (y * w + ((x + sh) % w)) * 3; out[t] = data[s]; out[t + 1] = data[s + 1]; out[t + 2] = data[s + 2]; }
  return { width: w, height: h, data: out };
}
function brightest(img) {
  const { width: w, height: h, data: d } = img; let best = -1, bi = 0;
  for (let y = 0; y < h / 2; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const yy = Math.max(0, Math.min(h - 1, y + dy)), xx = (x + dx + w) % w; s += lum(d, (yy * w + xx) * 3); }
    if (s > best) { best = s; bi = y * w + x; }
  }
  return bi;
}

const lum = (d, o) => 0.2126 * d[o] + 0.7152 * d[o + 1] + 0.0722 * d[o + 2];
const aces = (x) => Math.min(1, Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)));
const toSRGB = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
const hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');

const cfg = readJSON(path.join(CONFIG, 'hdri.json'));
const result = { hdri: {}, attribution: [] };
for (const [name, def] of Object.entries(cfg)) {
  if (name.startsWith('_')) continue;
  const id = def.id;
  const hdr1k = fetchCached(`https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/${id}_1k.hdr`, `ph-hdri/${id}_1k.hdr`);
  const dst = path.join(OUT, `${name}_1k.hdr`);

  // ---- analysis on the 1K map: sun / moon direction, median luminance; then rotate and clamp
  let small = readHDR(hdr1k);
  const w = small.width, h = small.height;
  const lums = [];
  for (let y = 0; y < h / 2; y += 4) for (let x = 0; x < w; x += 4) lums.push(lum(small.data, (y * w + x) * 3));
  lums.sort((a, b) => a - b);
  const median = lums[lums.length >> 1];
  let bi = brightest(small);
  // rotate so the sun / moon sits at the configured azimuth (degrees; 0 = +X east, 90 = +Z south)
  let shiftU = 0;
  if (def.sunAzimuth !== undefined) {
    const cur = ((bi % w) + 0.5) / w, want = def.sunAzimuth / 360 + 0.5;
    shiftU = want - cur;
    small = roll(small, shiftU * w);
    bi = brightest(small);
  }
  // clamp very hot texels: the sun is a real light in the engine, and this keeps the prefiltered IBL free of fireflies
  const cap = median * (def.clamp || 48);
  let clamped = 0;
  for (let i = 0; i < small.data.length; i += 3) { const m = Math.max(small.data[i], small.data[i + 1], small.data[i + 2]); if (m > cap) { const f = cap / m; small.data[i] *= f; small.data[i + 1] *= f; small.data[i + 2] *= f; clamped++; } }
  if (FORCE || !fs.existsSync(dst)) writeHDR(dst, w, h, small.data);
  const d = small.data;
  const sx = bi % w, sy = (bi / w) | 0;
  const u = (sx + 0.5) / w, v = 1 - (sy + 0.5) / h, phi = (u - 0.5) * Math.PI * 2, el = (v - 0.5) * Math.PI;
  const sunDir = [Math.cos(el) * Math.cos(phi), Math.sin(el), Math.cos(el) * Math.sin(phi)].map((n) => +n.toFixed(4));
  const band = (y0, y1) => { let r = 0, g = 0, b = 0, n = 0; for (let y = Math.floor(y0 * h); y < Math.floor(y1 * h); y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 3; r += d[o]; g += d[o + 1]; b += d[o + 2]; n++; } return [r / n, g / n, b / n]; };
  const exposure = def.key / median;
  const tm = (c) => toSRGB(aces(c * exposure));
  const zen = band(0.02, 0.2), hor = band(0.44, 0.5);
  const so = bi * 3, sm = Math.max(d[so], d[so + 1], d[so + 2]) || 1;

  // ---- background: tonemap the 4K map
  const bg = path.join(OUT, `${name}_bg.webp`);
  const bw = def.bgWidth || 4096;
  if (FORCE || !fs.existsSync(bg)) {
    let big = readHDR(fetchCached(`https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/${id}_4k.hdr`, `ph-hdri/${id}_4k.hdr`));
    if (shiftU) big = roll(big, shiftU * big.width);
    const out = Buffer.alloc(big.width * big.height * 3);
    const sat = def.saturation ?? 1, tint = def.tint || [1, 1, 1];
    let seed = 12345;
    for (let i = 0; i < big.width * big.height; i++) {
      let r = big.data[i * 3] * exposure * tint[0], g = big.data[i * 3 + 1] * exposure * tint[1], b = big.data[i * 3 + 2] * exposure * tint[2];
      if (sat !== 1) { const l = 0.2126 * r + 0.7152 * g + 0.0722 * b; r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat; }
      // triangular dither hides banding in smooth gradients
      seed = (seed * 1664525 + 1013904223) >>> 0; const n1 = seed / 4294967296; seed = (seed * 1664525 + 1013904223) >>> 0;
      const n = (n1 - seed / 4294967296) / 255;
      out[i * 3] = Math.max(0, Math.min(255, Math.round((toSRGB(aces(r)) + n) * 255)));
      out[i * 3 + 1] = Math.max(0, Math.min(255, Math.round((toSRGB(aces(g)) + n) * 255)));
      out[i * 3 + 2] = Math.max(0, Math.min(255, Math.round((toSRGB(aces(b)) + n) * 255)));
    }
    await sharp(out, { raw: { width: big.width, height: big.height, channels: 3 } }).resize(bw, bw / 2, { kernel: 'lanczos3' }).webp({ quality: def.bgQuality || 84, effort: 6, smartSubsample: true }).toFile(bg);
  }
  const info = phInfo(id);
  result.hdri[name] = {
    src: `hdri/${name}_1k.hdr`, bg: `hdri/${name}_bg.webp`, group: def.group || 'late',
    sunDir, sunColor: hex(d[so] / sm, d[so + 1] / sm, d[so + 2] / sm), medianLuminance: +median.toPrecision(3), bgExposure: +exposure.toPrecision(3),
    zenith: hex(tm(zen[0]), tm(zen[1]), tm(zen[2])), horizon: hex(tm(hor[0]), tm(hor[1]), tm(hor[2])), source: id, rotatedDeg: Math.round(shiftU * 360), clampedTo: +cap.toPrecision(3),
  };
  result.attribution.push({ file: `hdri/${name}_1k.hdr, hdri/${name}_bg.webp`, title: info.name, author: Object.keys(info.authors || {}).join(', '), source: 'Poly Haven', url: `https://polyhaven.com/a/${id}`, license: 'CC0-1.0' });
  console.log(name.padEnd(6), id.padEnd(32), `hdr ${kb(dst)} KB, bg ${kb(bg)} KB, median ${median.toPrecision(3)}, exposure x${exposure.toPrecision(3)}, sun ${sunDir.join(',')}`);
}
writeJSON(path.join(DATA, 'hdri.json'), result);
