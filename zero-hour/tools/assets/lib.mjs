// Shared helpers for the ZERO HOUR asset pipeline (tools/assets/*).
// Node tools (sharp, @gltf-transform/*) are NOT installed in the repo. Install them in a scratch folder:
//   mkdir -p /tmp/zh-asset-tools && cd /tmp/zh-asset-tools && npm init -y && \
//   npm i sharp @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions meshoptimizer \
//         @fontsource/saira-condensed @fontsource/barlow @fontsource/jetbrains-mono
// then run the scripts with ZH_ASSET_TOOLS=/tmp/zh-asset-tools (and optionally ZH_ASSET_CACHE=<dir>).
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '../..');
export const ASSETS = path.join(ROOT, 'assets');
export const DATA = path.join(HERE, 'data');
export const CONFIG = path.join(HERE, 'config');
export const TOOLS = process.env.ZH_ASSET_TOOLS || path.join(os.tmpdir(), 'zh-asset-tools');
export const CACHE = process.env.ZH_ASSET_CACHE || path.join(os.tmpdir(), 'zh-asset-cache');

const req = createRequire(path.join(TOOLS, 'package.json'));
/** require() a CommonJS tool from the scratch tools folder. */
export const tool = (name) => req(name);
/** import() an ES module tool from the scratch tools folder. */
export const toolImport = (name) => import(pathToFileURL(req.resolve(name)).href);
export const toolPath = (name) => req.resolve(name);

export const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (d !== undefined) return d; throw e; } };
export const writeJSON = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 2) + '\n'); };

/** Download a URL to the cache (curl honours the proxy environment) and return the local path. */
export function fetchCached(url, rel) {
  const out = path.join(CACHE, rel);
  if (fs.existsSync(out) && fs.statSync(out).size > 0) return out;
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const tmp = out + '.part';
  execFileSync('curl', ['-sS', '-f', '-L', '--retry', '3', '--retry-delay', '2', '-m', '600', '-o', tmp, url], { stdio: ['ignore', 'inherit', 'inherit'] });
  fs.renameSync(tmp, out);
  return out;
}
export function fetchJSON(url, rel) { return readJSON(fetchCached(url, rel)); }

/** ambientCG: download and unpack `<id>_<res>-JPG.zip`; returns { dir, file(map) } where map is e.g. 'Color', 'NormalGL'. */
export function acgSet(id, res = '1K', fmt = 'JPG') {
  const name = `${id}_${res}-${fmt}`;
  const dir = path.join(CACHE, 'acg', name);
  if (!fs.existsSync(path.join(dir, '.done'))) {
    const zip = fetchCached(`https://ambientcg.com/get?file=${name}.zip`, `acg/${name}.zip`);
    fs.mkdirSync(dir, { recursive: true });
    execFileSync('unzip', ['-o', '-q', zip, '-x', '*.blend', '*.usdc', '*.tres', '*.mtlx', '-d', dir]);
    fs.writeFileSync(path.join(dir, '.done'), '');
    fs.rmSync(zip);
  }
  const ext = fmt.toLowerCase();
  return { dir, file: (map) => { const f = path.join(dir, `${name}_${map}.${ext}`); return fs.existsSync(f) ? f : null; } };
}

/** Poly Haven: file table for an asset (cached). */
export const phFiles = (id) => fetchJSON(`https://api.polyhaven.com/files/${id}`, `ph/${id}/files.json`);
export const phInfo = (id) => fetchJSON(`https://api.polyhaven.com/info/${id}`, `ph/${id}/info.json`);
/** Poly Haven texture map (e.g. 'Diffuse', 'nor_gl', 'arm') at '1k' | '2k' as a local jpg path, or null. */
export function phMap(id, map, res = '1k', fmt = 'jpg') {
  const files = phFiles(id);
  const key = Object.keys(files).find((k) => k.toLowerCase() === map.toLowerCase());
  const e = key && files[key]?.[res]?.[fmt];
  if (!e) return null;
  return fetchCached(e.url, `ph/${id}/${path.basename(e.url)}`);
}

const s2l = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
const l2s = (c) => Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055));
const S2L = Float32Array.from({ length: 256 }, (_, i) => s2l(i));
/** Average colour of raw sRGB pixels (3 or 4 channels), averaged in linear light, alpha-weighted; '#rrggbb'. */
export function avgColor(data, channels) {
  let r = 0, g = 0, b = 0, w = 0;
  for (let i = 0; i < data.length; i += channels) {
    const a = channels === 4 ? data[i + 3] / 255 : 1;
    r += S2L[data[i]] * a; g += S2L[data[i + 1]] * a; b += S2L[data[i + 2]] * a; w += a;
  }
  if (w === 0) return '#000000';
  return '#' + [r, g, b].map((v) => l2s(v / w).toString(16).padStart(2, '0')).join('');
}
export const kb = (f) => Math.round(fs.statSync(f).size / 1024);
export function dirSize(dir) {
  let n = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    n += e.isDirectory() ? dirSize(p) : fs.statSync(p).size;
  }
  return n;
}
