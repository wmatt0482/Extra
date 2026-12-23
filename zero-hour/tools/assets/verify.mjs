// Check everything the ASSETS stream ships:
//   - every path in assets/manifest.json exists; every material's texture keys resolve
//   - every canonical material name of docs/CONTRACTS.md 5.4 is present
//   - every texture decodes (sharp), is power-of-two, and has the channels its record claims
//   - every GLB loads (gltf-transform + meshopt decoder), has geometry, and matches its manifest size
//   - every HDR is a Radiance file of the expected size
//   - every file under assets/{textures,models,hdri,fonts} is listed in the manifest (or is a licence / css file)
//     and is covered by a row of assets/attribution.json
// Exit code 1 on any failure. Usage: ZH_ASSET_TOOLS=<dir> node tools/assets/verify.mjs
import fs from 'node:fs';
import path from 'node:path';
import { tool, ASSETS, readJSON, dirSize } from './lib.mjs';

const { NodeIO, getBounds } = tool('@gltf-transform/core');
const { ALL_EXTENSIONS } = tool('@gltf-transform/extensions');
const { MeshoptDecoder, MeshoptEncoder } = tool('meshoptimizer');
const sharp = tool('sharp');
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const CANON = `asphalt asphalt_worn sidewalk concrete concrete_dirty concrete_floor gravel dirt grass cobble roof_tar roof_gravel
brick_red brick_dark brick_painted plaster plaster_worn concrete_panel concrete_block corrugated_steel corrugated_rust metal_painted
metal_plate metal_rust diamond_plate steel_brushed wood_planks wood_crate plywood tiles_white tiles_floor carpet drywall ceiling_tiles
facade_brick_apartments facade_brick_old facade_office_glass facade_office_concrete facade_industrial facade_stucco
glass glass_dirty chainlink metal_grate water rubber plastic fabric cardboard tarp screen chrome copper ceramic hazard_stripes emissive
robot_armor robot_dark robot_joint gun_polymer gun_metal
decal_crack decal_stain decal_leak decal_oil decal_manhole decal_tiremarks decal_damage decal_grime decal_leaves decal_scorch`.split(/\s+/);
const SURFACES = new Set('concrete asphalt metal wood dirt grass glass tile grate gravel water brick plastic carpet'.split(' '));

const m = readJSON(path.join(ASSETS, 'manifest.json'));
const att = readJSON(path.join(ASSETS, 'attribution.json'));
const fail = [], warn = [];
const exists = (rel) => fs.existsSync(path.join(ASSETS, rel));
const pot = (n) => (n & (n - 1)) === 0;
const listed = new Set();

if (!Array.isArray(m.fragments) || !m.fragments.length) fail.push('manifest.fragments is missing');

// ---- textures
let texBytes = { core: 0, late: 0 };
for (const [k, t] of Object.entries(m.textures)) {
  listed.add(t.src);
  if (!exists(t.src)) { fail.push(`texture ${k}: missing ${t.src}`); continue; }
  try {
    const meta = await sharp(path.join(ASSETS, t.src)).metadata();
    if (meta.format !== 'webp') fail.push(`texture ${k}: ${meta.format}, expected webp`);
    if (!pot(meta.width) || !pot(meta.height)) fail.push(`texture ${k}: ${meta.width}x${meta.height} is not power-of-two`);
    if (t.alpha && !meta.hasAlpha) fail.push(`texture ${k}: record says alpha but the file has none`);
    if (!/^#[0-9a-f]{6}$/.test(t.avg || '')) fail.push(`texture ${k}: bad avg colour`);
    if (!['core', 'late'].includes(t.group)) fail.push(`texture ${k}: bad group`);
    if (Math.max(meta.width, meta.height) > 2048) fail.push(`texture ${k}: larger than 2K`);
    texBytes[t.group] += fs.statSync(path.join(ASSETS, t.src)).size;
  } catch (e) { fail.push(`texture ${k}: does not decode (${e.message})`); }
}
// ---- materials
for (const name of CANON) if (!m.materials[name]) fail.push(`canonical material missing: ${name}`);
for (const [k, d] of Object.entries(m.materials)) {
  for (const slot of ['color', 'normal', 'arm', 'emissive', 'alpha']) if (d[slot] && !m.textures[d[slot]]) fail.push(`material ${k}.${slot}: unknown texture ${d[slot]}`);
  if (!SURFACES.has(d.surface)) fail.push(`material ${k}: surface "${d.surface}" is not in the contract list`);
  if (!(d.tile > 0)) fail.push(`material ${k}: bad tile`);
  if (k.startsWith('facade_') && !d.emissive) fail.push(`material ${k}: facade without an emissive map`);
  if (k.startsWith('decal_') && !(d.color && m.textures[d.color]?.alpha)) fail.push(`material ${k}: decal without alpha in its colour map`);
}
// ---- models
let tris = 0, modelBytes = { core: 0, late: 0 };
for (const [k, d] of Object.entries(m.models)) {
  listed.add(d.src);
  if (!exists(d.src)) { fail.push(`model ${k}: missing ${d.src}`); continue; }
  try {
    const doc = await io.read(path.join(ASSETS, d.src)), root = doc.getRoot();
    const scene = root.getDefaultScene() || root.listScenes()[0];
    if (!root.listMeshes().length) fail.push(`model ${k}: no meshes`);
    let n = 0; for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) { n += (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3; const mat = p.getMaterial(), textured = mat && (mat.getBaseColorTexture() || mat.getNormalTexture() || mat.getMetallicRoughnessTexture()); if (!p.getAttribute('NORMAL')) fail.push(`model ${k}: primitive without normals`); if (textured && !p.getAttribute('TEXCOORD_0')) fail.push(`model ${k}: textured primitive without UVs`); if (p.getAttribute('POSITION').getComponentType() !== 5126) fail.push(`model ${k}: positions are not float32`); }
    tris += n;
    const b = getBounds(scene), size = [0, 1, 2].map((i) => b.max[i] - b.min[i]);
    if (size.some((v, i) => Math.abs(v - d.size[i]) > 0.01)) fail.push(`model ${k}: manifest size ${d.size} but file is ${size.map((v) => v.toFixed(3))}`);
    if (d.origin === 'ground' && (Math.abs(b.min[1]) > 0.01 || Math.abs((b.min[0] + b.max[0]) / 2) > 0.01 || Math.abs((b.min[2] + b.max[2]) / 2) > 0.01)) fail.push(`model ${k}: origin is not at the centre of the footprint on the ground`);
    for (const node of root.listNodes()) { const t = node.getTranslation(), r = node.getRotation(), s = node.getScale(); if (Math.hypot(...t) > 1e-6 || Math.abs(r[3] - 1) > 1e-6 || s.some((v) => Math.abs(v - 1) > 1e-6)) { fail.push(`model ${k}: node "${node.getName()}" has a transform`); break; } }
    for (const t of root.listTextures()) if (t.getMimeType() !== 'image/webp') fail.push(`model ${k}: texture ${t.getName()} is ${t.getMimeType()}`);
    if (!['box', 'cylinder', 'hull', 'mesh', 'none'].includes(d.collide)) fail.push(`model ${k}: bad collide mode`);
    if (!Array.isArray(d.tags) || !d.tags.length) fail.push(`model ${k}: no tags`);
    if (d.parts) for (const part of Object.keys(d.parts)) if (!root.listNodes().some((nd) => nd.getName() === part)) fail.push(`model ${k}: part ${part} not found`);
    modelBytes[d.group] += fs.statSync(path.join(ASSETS, d.src)).size;
  } catch (e) { fail.push(`model ${k}: does not load (${e.message})`); }
}
// ---- hdri
for (const [k, d] of Object.entries(m.hdri)) {
  for (const f of [d.src, d.bg]) { listed.add(f); if (!exists(f)) fail.push(`hdri ${k}: missing ${f}`); }
  if (exists(d.src)) { const head = fs.readFileSync(path.join(ASSETS, d.src)).subarray(0, 120).toString('latin1'); if (!head.startsWith('#?RADIANCE') || !/-Y 512 \+X 1024/.test(head)) fail.push(`hdri ${k}: not a 1024x512 Radiance file`); }
  if (exists(d.bg)) { const meta = await sharp(path.join(ASSETS, d.bg)).metadata(); if (meta.width < 2048) fail.push(`hdri ${k}: background is only ${meta.width} px wide`); }
}
for (const name of ['dusk', 'night', 'dawn']) if (!m.hdri[name]) fail.push(`hdri ${name} missing`);
// ---- fonts
for (const [k, d] of Object.entries(m.fonts)) { listed.add(d.src); if (!exists(d.src)) fail.push(`font ${k}: missing ${d.src}`); }
if (exists('fonts/fonts.css')) { const css = fs.readFileSync(path.join(ASSETS, 'fonts/fonts.css'), 'utf8'); for (const u of css.matchAll(/url\('\.\/([^']+)'\)/g)) { listed.add('fonts/' + u[1]); if (!exists('fonts/' + u[1])) fail.push(`fonts.css: missing ${u[1]}`); } if (!/font-display: swap/.test(css)) fail.push('fonts.css: no font-display: swap'); }

// ---- files on disk: listed in the manifest and attributed
const attributed = new Set(att.flatMap((a) => a.file.split(', ')));
for (const dir of ['textures', 'models', 'hdri', 'fonts']) for (const f of fs.readdirSync(path.join(ASSETS, dir))) {
  const rel = `${dir}/${f}`;
  if (/^LICENSE-|\.css$/.test(f)) continue;
  if (!listed.has(rel)) fail.push(`${rel}: on disk but not in the manifest`);
  if (!attributed.has(rel)) fail.push(`${rel}: no attribution row`);
}
for (const a of att) { for (const k of ['file', 'title', 'author', 'source', 'url', 'license']) if (!a[k]) fail.push(`attribution row for ${a.file}: no ${k}`); if (!['CC0-1.0', 'OFL-1.1', 'CC-BY-4.0'].includes(a.license)) fail.push(`attribution row for ${a.file}: licence ${a.license}`); }

const mb = (n) => (n / 1048576).toFixed(1);
const total = ['textures', 'models', 'hdri', 'fonts'].reduce((s, d) => s + dirSize(path.join(ASSETS, d)), 0);
console.log(`textures ${Object.keys(m.textures).length} (${mb(dirSize(path.join(ASSETS, 'textures')))} MB), materials ${Object.keys(m.materials).length}, models ${Object.keys(m.models).length} (${mb(dirSize(path.join(ASSETS, 'models')))} MB, ${Math.round(tris)} triangles), hdri ${Object.keys(m.hdri).length} (${mb(dirSize(path.join(ASSETS, 'hdri')))} MB), fonts ${Object.keys(m.fonts).length} (${mb(dirSize(path.join(ASSETS, 'fonts')))} MB)`);
console.log(`total ${mb(total)} MB in textures + models + hdri + fonts; core group ${mb(texBytes.core + modelBytes.core)} MB textures and models, late ${mb(texBytes.late + modelBytes.late)} MB; attribution rows ${att.length}`);
if (total > 60 * 1048576) fail.push(`assets are ${mb(total)} MB, over the 60 MB budget`);
for (const w of warn) console.log('warning: ' + w);
if (fail.length) { console.log(`\n${fail.length} FAILURES:\n  ` + fail.join('\n  ')); process.exit(1); }
console.log('all checks passed');
