// Props: Poly Haven models (CC0) -> game-ready GLB.
//   download the 1K glTF + its .bin and textures, keep the wanted root nodes, bake transforms, merge by material,
//   simplify to the triangle budget, move the origin, convert textures to WebP, meshopt-compress, write .glb.
// Positions and UVs stay float32 (only normals / tangents are quantized) so geometry can be reused for instancing
// without the node transforms and texture transforms that full quantization introduces.
// Output: assets/models/<key>.glb and tools/assets/data/models.json (manifest "models" records + attribution).
// Usage: ZH_ASSET_TOOLS=<dir> node tools/assets/build-models.mjs [--only key,key] [--force]
import fs from 'node:fs';
import path from 'node:path';
import { tool, ASSETS, DATA, CONFIG, CACHE, readJSON, writeJSON, fetchCached, phFiles, phInfo, kb } from './lib.mjs';

const { NodeIO, getBounds } = tool('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = tool('@gltf-transform/extensions');
const fns = tool('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } = tool('meshoptimizer');
const sharp = tool('sharp');

const args = process.argv.slice(2);
const ONLY = args.includes('--only') ? new Set(args[args.indexOf('--only') + 1].split(',')) : null;
const FORCE = args.includes('--force');
const OUT = path.join(ASSETS, 'models');
fs.mkdirSync(OUT, { recursive: true });

await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

/** Download the 1K glTF of a Poly Haven model with everything it references; returns the local .gltf path. */
export function fetchModel(id) {
  const g = phFiles(id).gltf['1k'].gltf, dir = `ph-models/${id}`;
  const file = fetchCached(g.url, `${dir}/${path.basename(g.url)}`);
  for (const [rel, inc] of Object.entries(g.include)) fetchCached(inc.url, `${dir}/${rel}`);
  return file;
}
const triCount = (doc) => { let n = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) n += (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3; return Math.round(n); };
const r3 = (v) => v.map((n) => +n.toFixed(3));

// ---- per-model texture repaints (config: "patch": "<name>") ---------------------------------------------------
const svg = (w, h, body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 1024 1024">${body}</svg>`);
const FONT = 'font-family="Inter, DejaVu Sans, sans-serif"';
const PATCHES = {
  /** The source extinguisher is labelled in Korean and its inspection card carries handwritten names. The district is
   *  American, so the stand lettering, the cylinder label and the card are repainted in English (coordinates are in
   *  1024ths of the texture). */
  async extinguisher_en(doc) {
    for (const t of doc.getRoot().listTextures()) {
      const uri = t.getURI() || t.getName();
      if (!/(body|paper)_diff/.test(uri)) continue;
      const { data, info } = await sharp(Buffer.from(t.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const W = info.width, H = info.height, k = W / 1024;
      let body = '';
      if (/body_diff/.test(uri)) {
        // stand panel: paint the white lettering out with the red around it
        const x0 = Math.round(12 * k), x1 = Math.round(326 * k), y0 = Math.round(16 * k), y1 = Math.round(132 * k), w = x1 - x0, h = y1 - y0;
        const light = new Uint8Array(w * h), sum = [0, 0, 0]; let n = 0;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((y + y0) * W + x + x0) * 3; if (data[i + 1] > 70) light[y * w + x] = 1; else { sum[0] += data[i]; sum[1] += data[i + 1]; sum[2] += data[i + 2]; n++; } }
        const R = Math.max(2, Math.round(3 * k));
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          let hit = 0;
          for (let dy = -R; dy <= R && !hit; dy++) for (let dx = -R; dx <= R; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h && light[yy * w + xx]) { hit = 1; break; } }
          if (!hit) continue;
          const i = ((y + y0) * W + x + x0) * 3, f = 0.94 + 0.12 * (((x * 73856093) ^ (y * 19349663)) >>> 0) % 1000 / 1000;
          for (let c = 0; c < 3; c++) data[i + c] = Math.min(255, (sum[c] / n) * f);
        }
        body += `<g fill="#d8d2c8" opacity="0.88"><rect x="22" y="28" width="292" height="3.5"/><rect x="22" y="112" width="292" height="3.5"/>
          <text x="168" y="85" ${FONT} font-weight="800" font-size="35" letter-spacing="2.5" text-anchor="middle">EXTINGUISHER</text></g>`;
        // cylinder label
        body += `<rect x="196" y="600" width="238" height="89" rx="3" fill="#e8e6e0"/><rect x="196" y="600" width="238" height="21" fill="#b3261e"/>
          <text x="315" y="616" ${FONT} font-weight="800" font-size="13" letter-spacing="1" text-anchor="middle" fill="#fff">FIRE EXTINGUISHER</text>
          <text x="203" y="635" ${FONT} font-weight="700" font-size="10.5" fill="#22272c">ABC DRY CHEMICAL  3.3 kg</text>
          <rect x="378" y="627" width="14" height="14" fill="#2c6e3f"/><rect x="395" y="627" width="14" height="14" fill="#b3261e"/><rect x="412" y="627" width="14" height="14" fill="#2a4f8f"/>
          <g fill="#6f7377">${[0, 1, 2, 3, 4, 5].map((r) => `<rect x="203" y="${645 + r * 6.5}" width="${[150, 168, 120, 160, 140, 96][r]}" height="2"/>`).join('')}
          ${[0, 1, 2, 3].map((r) => `<rect x="378" y="${650 + r * 8}" width="${[48, 40, 48, 30][r]}" height="2.5"/>`).join('')}</g>`;
      } else {
        // inspection card: fresh paper, an English form, scribbled initials and ticks (no names)
        let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
        const rows = [];
        for (let r = 0; r < 9; r++) {
          const y = 176 + r * 50, filled = r < 6;
          rows.push(`<line x1="60" y1="${y + 32}" x2="442" y2="${y + 32}" stroke="#3a3d40" stroke-width="1.6"/>`);
          if (!filled) continue;
          const ink = r % 2 ? '#1d2b55' : '#23262a', pts = [];
          for (let j = 0; j < 9; j++) pts.push(`${(178 + j * 11 + rnd() * 6).toFixed(1)},${(y + 8 + rnd() * 20).toFixed(1)}`);
          rows.push(`<text x="72" y="${y + 24}" font-family="FreeMono, DejaVu Sans Mono, monospace" font-style="italic" font-weight="700" font-size="21" fill="${ink}" transform="rotate(${(rnd() * 5 - 2.5).toFixed(1)} 100 ${y + 16})">${String(r + 3).padStart(2, '0')}/${String(4 + Math.floor(rnd() * 22)).padStart(2, '0')}</text>
            <polyline points="${pts.join(' ')}" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
            <polyline points="${388 + rnd() * 6},${y + 16} ${397 + rnd() * 4},${y + 26} ${416 + rnd() * 8},${y + 4}" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`);
        }
        body += `<rect x="46" y="50" width="410" height="590" rx="6" fill="#e7e4dd" opacity="0.97"/>
          <rect x="57" y="61" width="388" height="566" fill="none" stroke="#b3261e" stroke-width="7"/><rect x="57" y="61" width="388" height="52" fill="#b3261e"/>
          <text x="251" y="97" ${FONT} font-weight="800" font-size="27" letter-spacing="1.5" text-anchor="middle" fill="#f3efe8">INSPECTION RECORD</text>
          <g ${FONT} font-weight="700" font-size="15" fill="#2a2d30"><text x="72" y="146">DATE</text><text x="178" y="146">CHECKED BY</text><text x="386" y="146">OK</text></g>
          <line x1="60" y1="158" x2="442" y2="158" stroke="#3a3d40" stroke-width="2.4"/>
          <g stroke="#3a3d40" stroke-width="1.6"><line x1="166" y1="122" x2="166" y2="622"/><line x1="374" y1="122" x2="374" y2="622"/></g>${rows.join('')}`;
      }
      t.setImage(await sharp(data, { raw: { width: W, height: H, channels: 3 } }).composite([{ input: await sharp(svg(W, H, body)).png().toBuffer(), top: 0, left: 0 }]).png().toBuffer()).setMimeType('image/png');
      if (t.getURI()) t.setURI(t.getURI().replace(/\.jpe?g$/i, '.png'));
    }
  },
};

async function build(key, def) {
  const out = path.join(OUT, `${key}.glb`);
  const doc = await io.read(fetchModel(def.id));
  if (def.patch) await PATCHES[def.patch](doc);
  const root = doc.getRoot(), scene = root.getDefaultScene() || root.listScenes()[0];
  // ---- keep the wanted root nodes
  const inc = def.nodes ? new RegExp(def.nodes) : null, exc = def.exclude ? new RegExp(def.exclude) : null;
  for (const n of scene.listChildren()) { const name = n.getName(); if ((inc && !inc.test(name)) || (exc && exc.test(name))) n.dispose(); }
  const kept = scene.listChildren();
  if (!kept.length) throw new Error(`${key}: no nodes left after filtering`);
  if (def.pivot === 'keep') {
    // variants sit side by side in the source file: move the kept group back so its main node is at the origin
    let main = kept[0], best = -1;
    for (const n of kept) { const m = n.getMesh(); if (!m) continue; let t = 0; for (const p of m.listPrimitives()) t += p.getAttribute('POSITION').getCount(); if (t > best) { best = t; main = n; } }
    const [ox, , oz] = main.getTranslation();
    for (const n of kept) { const t = n.getTranslation(); n.setTranslation([t[0] - ox, t[1], t[2] - oz]); }
  }
  for (const a of root.listAnimations()) a.dispose();
  const parts = {};
  if (def.kit) {
    // a kit of loose parts: every part keeps its own node, moved to its own origin, so one file serves them all
    await doc.transform(fns.prune(), fns.dedup(), fns.flatten());
    const prefix = new RegExp(def.strip || '^$');
    for (const n of scene.listChildren()) { n.setTranslation([0, 0, 0]); fns.clearNodeTransform(n); n.setName(n.getName().replace(prefix, '')); if (n.getMesh()) n.getMesh().setName(n.getName()); }
    await doc.transform(fns.weld());
    for (const n of scene.listChildren()) { const pb = getBounds(n); parts[n.getName()] = { size: r3([pb.max[0] - pb.min[0], pb.max[1] - pb.min[1], pb.max[2] - pb.min[2]]), min: r3(pb.min), max: r3(pb.max) }; }
  } else {
    await doc.transform(fns.prune(), fns.dedup(), fns.flatten(), fns.join({ keepNamed: false }));
    for (const n of scene.listChildren()) fns.clearNodeTransform(n);        // bake: every node ends up with an identity transform
    await doc.transform(fns.weld());
  }
  // some source files are authored at 10x or in other units: compare with the dimensions Poly Haven publishes
  if (!def.nodes && !def.exclude && !def.kit) {
    const dims = (phInfo(def.id).dimensions || []).map((d) => d / 1000), b0 = getBounds(scene);
    const got = Math.max(b0.max[0] - b0.min[0], b0.max[1] - b0.min[1], b0.max[2] - b0.min[2]), want = Math.max(...dims);
    if (want > 0 && (got / want > 1.3 || got / want < 0.77)) {
      const k = want / got;
      for (const m of root.listMeshes()) fns.transformMesh(m, [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, 0, 0, 0, 1]);
      console.log(`   ${key}: rescaled x${k.toFixed(3)} to match the published size (${want.toFixed(2)} m)`);
    }
  }
  if (def.scale) for (const m of root.listMeshes()) fns.transformMesh(m, [def.scale, 0, 0, 0, 0, def.scale, 0, 0, 0, 0, def.scale, 0, 0, 0, 0, 1]);     // a smaller or larger variant of the source
  const before = triCount(doc);
  if (before > def.tris * 1.08) {
    const ratio = def.tris / before;
    await doc.transform(fns.simplify({ simplifier: MeshoptSimplifier, ratio, error: def.error ?? (ratio < 0.2 ? 0.02 : 0.008), lockBorder: false }));
  }
  if (def.pivot !== 'keep' && !def.kit) { await doc.transform(fns.center({ pivot: 'below' })); for (const n of scene.listChildren()) fns.clearNodeTransform(n); }
  const size = def.tex || 1024;
  await doc.transform(
    fns.textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [size, size], quality: def.q || 80, effort: 6 }),
    fns.prune(),
    fns.reorder({ encoder: MeshoptEncoder, level: 'medium' }),
    fns.quantize({ pattern: /^(NORMAL|TANGENT)$/, quantizeNormal: 10 }),
  );
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  for (const m of root.listMaterials()) if (m.getAlphaMode() === 'BLEND' && /lea(f|ves)|twig|shrub|plant/i.test(m.getName())) { m.setAlphaMode('MASK'); m.setAlphaCutoff(0.5); }
  fs.writeFileSync(out, await io.writeBinary(doc));
  const b = getBounds(scene), info = phInfo(def.id), tris = triCount(doc);
  const rec = { src: `models/${key}.glb`, group: def.group || 'late', size: r3([b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]]), collide: def.collide || 'box', tags: def.tags || [],
    bounds: { min: r3(b.min), max: r3(b.max) }, origin: def.kit ? 'parts' : def.pivot === 'keep' ? 'source' : 'ground', ...(def.kit ? { parts } : {}), tris, materials: root.listMaterials().length, title: info.name, source: def.id, ...(def.note ? { note: def.note } : {}) };
  const att = { file: rec.src, model: key, title: info.name + (def.nodes && !def.kit ? ' (one variant)' : ''), author: Object.keys(info.authors || {}).join(', '), source: 'Poly Haven', url: `https://polyhaven.com/a/${def.id}`, license: 'CC0-1.0' };
  console.log(key.padEnd(22), `${before} -> ${tris} tris`.padEnd(24), `${kb(out)} KB`.padEnd(9), rec.size.join(' x '), root.listMaterials().map((m) => m.getAlphaMode()).filter((a) => a !== 'OPAQUE').join(','));
  return { rec, att };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const config = readJSON(path.join(CONFIG, 'models.json'));
  const dataFile = path.join(DATA, 'models.json');
  const prev = readJSON(dataFile, { models: {}, attribution: [] });
  // start from what is already built (and still configured), then rebuild what was asked for
  const result = { models: {}, attribution: [] };
  for (const [key, def] of Object.entries(config)) {
    if (key.startsWith('_') || !prev.models[key] || !fs.existsSync(path.join(OUT, `${key}.glb`))) continue;
    result.models[key] = { ...prev.models[key], group: def.group || 'late', collide: def.collide || 'box', tags: def.tags || [] };
    result.attribution.push(...prev.attribution.filter((a) => a.model === key));
  }
  let failed = 0;
  for (const [key, def] of Object.entries(config)) {
    if (key.startsWith('_')) continue;
    if (ONLY ? !ONLY.has(key) : !FORCE && result.models[key]) continue;
    try {
      const { rec, att } = await build(key, def);
      result.models[key] = rec; result.attribution = result.attribution.filter((a) => a.model !== key); result.attribution.push(att);
    } catch (e) { failed++; console.error(`FAILED ${key}: ${e.message}`); }
    writeJSON(dataFile, result);
  }
  writeJSON(dataFile, result);
  let total = 0; for (const m of Object.values(result.models)) total += fs.statSync(path.join(ASSETS, m.src)).size;
  console.log(`${Object.keys(result.models).length} models, ${(total / 1048576).toFixed(1)} MB${failed ? `, ${failed} FAILED` : ''}`);
}
