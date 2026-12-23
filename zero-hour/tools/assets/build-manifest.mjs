// Assemble assets/manifest.json, assets/attribution.json and assets/ATTRIBUTION.md from the records the
// build-* scripts leave in tools/assets/data/. Keeps the manifest's "fragments" list. Fails if a file is missing.
// Usage: node tools/assets/build-manifest.mjs
import fs from 'node:fs';
import path from 'node:path';
import { ASSETS, DATA, readJSON, writeJSON, dirSize } from './lib.mjs';

const manifestFile = path.join(ASSETS, 'manifest.json');
const old = readJSON(manifestFile, {});
const out = {
  version: 1,
  conventions: {
    textures: 'WebP. *_color: sRGB (RGBA when alpha:true). *_normal: tangent space, OpenGL (+Y). *_arm: AO in R, roughness in G, metalness in B (linear). *_emissive: sRGB.',
    materials: 'tile = metres per texture repeat. roughness / metalness multiply the ARM channels (use them directly when arm is null). alphaInColor: opacity lives in the colour map alpha channel (alpha stays null). tint multiplies the colour map. Facades: floors x bays windows per repeat, windowPhase = [u, v] offset in cells that puts each window inside one cell of floor(uv * [bays, floors] + windowPhase), litFraction = share of windows lit in the emissive map. Decals: decal_<type>_<n> are the variations, decal_<type> is variation 1 and carries variations = count; size = [width, height] in metres, tile = width. Extra keys (opacity, side, unlit, meanRoughness, emissiveColor, emissiveIntensity, depthWrite, envMapIntensity, note) are hints.',
    models: 'GLB, metres, Y up, origin at the centre of the footprint on the ground (y = 0), meshopt-compressed (EXT_meshopt_compression), WebP textures (EXT_texture_webp). Every node has an identity transform and positions and UVs are float32, so a mesh can be instanced as it is. size = [x, y, z] bounding box in metres, bounds = its min and max corners. origin: ground = as above; source = the origin of the source model is kept (wall and ceiling mounts: place with bounds); parts = a kit, each named child node is one part sitting at its own origin, sizes under parts (take one with getObjectByName, do not place the whole scene); trunk = a generated tree with its trunk base at the origin and a trunk { radius, height } hint for the collider. collide: box | cylinder | hull | mesh | none. source: the Poly Haven asset id, or generated = built by tools/assets/build-generated-models.mjs from the CC0 textures of this project.',
    hdri: 'src: 1K Radiance .hdr (equirectangular, hot texels clamped). bg: tonemapped sRGB WebP. sunDir: unit vector towards the sun / moon in world space with no environment rotation (+X east, +Y up, +Z south).',
  },
  textures: {}, materials: {}, models: {}, hdri: {}, audio: old.audio || {}, fonts: {},
  fragments: old.fragments || ['manifest.d/audio.json', 'manifest.d/world.json', 'manifest.d/characters.json', 'manifest.d/ui.json'],
};
const attribution = [];
const parts = fs.existsSync(DATA) ? fs.readdirSync(DATA).filter((f) => f.endsWith('.json')).sort() : [];
for (const f of parts) {
  const d = readJSON(path.join(DATA, f));
  for (const kind of ['textures', 'materials', 'models', 'hdri', 'fonts']) if (d[kind]) Object.assign(out[kind], d[kind]);
  if (d.attribution) attribution.push(...d.attribution);
}

// ---- order materials canonically where possible, validate references and files
const missing = [];
const need = (rel, why) => { if (!fs.existsSync(path.join(ASSETS, rel))) missing.push(`${rel} (${why})`); };
for (const [k, t] of Object.entries(out.textures)) need(t.src, `texture ${k}`);
for (const [k, m] of Object.entries(out.materials)) for (const slot of ['color', 'normal', 'arm', 'emissive', 'alpha']) if (m[slot] && !out.textures[m[slot]]) missing.push(`material ${k}.${slot} -> unknown texture ${m[slot]}`);
for (const [k, m] of Object.entries(out.models)) need(m.src, `model ${k}`);
for (const [k, h] of Object.entries(out.hdri)) { need(h.src, `hdri ${k}`); if (h.bg) need(h.bg, `hdri ${k} bg`); }
for (const [k, f] of Object.entries(out.fonts)) need(f.src, `font ${k}`);
if (missing.length) { console.error('MISSING:\n  ' + missing.join('\n  ')); process.exitCode = 1; }

writeJSON(manifestFile, out);

// ---- attribution
const rows = attribution.map((a) => ({ file: a.file, title: a.title, author: a.author, source: a.source, url: a.url, license: a.license, ...(a.note ? { note: a.note } : {}) }));
rows.sort((a, b) => a.file.localeCompare(b.file));
writeJSON(path.join(ASSETS, 'attribution.json'), rows);
const bySource = {};
for (const r of rows) (bySource[r.source] ||= []).push(r);
let md = '# ZERO HOUR: third-party assets\n\nEvery third-party file shipped under `assets/` (textures, models, HDRIs, fonts) is listed here with its\nsource and licence. Machine-readable copy: `assets/attribution.json`. Audio and UI assets are listed by their\nown streams in `assets/attribution.d/`.\n\n';
md += 'Licences used: **CC0-1.0** (public domain dedication; no attribution required, given anyway) and **OFL-1.1**\n(SIL Open Font License, fonts only). Textures and models marked "generated" were made by the scripts in `tools/assets/`\nand are original to this project; where a generated model reuses third-party CC0 textures, its row names them.\nPoly Haven models were simplified, re-pivoted and repacked; the fire extinguisher also had its labels repainted.\n\n';
const blurb = {
  'ambientCG': 'https://ambientcg.com (all assets CC0 1.0 Universal, see https://docs.ambientcg.com/license/)',
  'Poly Haven': 'https://polyhaven.com (all assets CC0 1.0 Universal, see https://polyhaven.com/license)',
  'Fontsource': 'https://fontsource.org (npm packages of open-source fonts; each font under SIL OFL 1.1)',
};
for (const [src, list] of Object.entries(bySource)) {
  md += `## ${src}\n\n${blurb[src] ? blurb[src] + '\n\n' : ''}| File(s) | Title | Author | Licence | Link |\n| --- | --- | --- | --- | --- |\n`;
  for (const r of list) md += `| ${r.file.split(', ').map((f) => '`' + f + '`').join('<br>')} | ${r.title} | ${r.author} | ${r.license} | ${r.url} |\n`;
  md += '\n';
}
fs.writeFileSync(path.join(ASSETS, 'ATTRIBUTION.md'), md);

const count = (o) => Object.keys(o).length;
const mb = (d) => (fs.existsSync(path.join(ASSETS, d)) ? (dirSize(path.join(ASSETS, d)) / 1048576).toFixed(1) : '0');
const groupBytes = { core: 0, late: 0 };
for (const t of Object.values(out.textures)) { try { groupBytes[t.group || 'core'] += fs.statSync(path.join(ASSETS, t.src)).size; } catch { /* reported above */ } }
for (const m of Object.values(out.models)) { try { groupBytes[m.group || 'core'] += fs.statSync(path.join(ASSETS, m.src)).size; } catch { /* reported above */ } }
for (const h of Object.values(out.hdri)) { try { groupBytes[h.group || 'core'] += fs.statSync(path.join(ASSETS, h.src)).size; } catch { /* reported above */ } }
console.log(`manifest: ${count(out.textures)} textures, ${count(out.materials)} materials, ${count(out.models)} models, ${count(out.hdri)} hdri, ${count(out.fonts)} fonts; ${rows.length} attribution rows`);
console.log(`sizes: textures ${mb('textures')} MB, models ${mb('models')} MB, hdri ${mb('hdri')} MB, fonts ${mb('fonts')} MB; preload core ${(groupBytes.core / 1048576).toFixed(1)} MB, late ${(groupBytes.late / 1048576).toFixed(1)} MB`);
