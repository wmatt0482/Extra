// Props that no reachable CC0 model library offers at a usable weight: pallet, traffic cone, lockers, cable spool, trees.
// Geometry is built here; the surfaces reuse this project's CC0 PBR textures (embedded as 512 px WebP) or small
// generated atlases. Output matches build-models.mjs: metres, Y up, origin at the centre of the footprint on the
// ground, identity node transforms, float positions and UVs, meshopt compression.
// Run after build-textures.mjs (it reads assets/textures/*). Writes assets/models/<key>.glb and
// tools/assets/data/models.generated.json.
// Usage: ZH_ASSET_TOOLS=<dir> node tools/assets/build-generated-models.mjs
import fs from 'node:fs';
import path from 'node:path';
import { tool, ASSETS, DATA, writeJSON, readJSON, kb, acgSet, phFiles, phInfo, fetchCached } from './lib.mjs';
import { rng, clamp, smooth, lerp, fbm, heightToNormal } from './noise.mjs';

const { Document, NodeIO, getBounds } = tool('@gltf-transform/core');
const { EXTMeshoptCompression, EXTTextureWebP } = tool('@gltf-transform/extensions');
const fns = tool('@gltf-transform/functions');
const { MeshoptEncoder } = tool('meshoptimizer');
const sharp = tool('sharp');
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, EXTTextureWebP]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const OUT = path.join(ASSETS, 'models');
const matData = readJSON(path.join(DATA, 'textures.materials.json'));

// ---- geometry builder ---------------------------------------------------------------------------------------
class Geo {
  constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; }
  vert(p, n, uv) { this.p.push(...p); this.n.push(...n); this.uv.push(...uv); return this.p.length / 3 - 1; }
  quad(a, b, c, d, n, uvs) { const k = [a, b, c, d].map((p, j) => this.vert(p, n, uvs[j])); this.i.push(k[0], k[1], k[2], k[0], k[2], k[3]); }
  /** Axis-aligned box rotated by yaw about its centre. uv(face, s, t) maps face coordinates in metres to UV. */
  box(c, s, uv, yaw = 0) {
    const [hx, hy, hz] = s.map((v) => v / 2), cs = Math.cos(yaw), sn = Math.sin(yaw);
    const P = (x, y, z) => [c[0] + x * cs + z * sn, c[1] + y, c[2] - x * sn + z * cs], N = (x, y, z) => [x * cs + z * sn, y, -x * sn + z * cs];
    const face = (name, n, a, b, cc, d, w, h) => this.quad(P(...a), P(...b), P(...cc), P(...d), N(...n), [uv(name, 0, h, w, h), uv(name, w, h, w, h), uv(name, w, 0, w, h), uv(name, 0, 0, w, h)]);
    face('front', [0, 0, 1], [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz], s[0], s[1]);
    face('back', [0, 0, -1], [hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz], s[0], s[1]);
    face('right', [1, 0, 0], [hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz], s[2], s[1]);
    face('left', [-1, 0, 0], [-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz], s[2], s[1]);
    face('top', [0, 1, 0], [-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz], s[0], s[2]);
    face('bottom', [0, -1, 0], [-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz], s[0], s[2]);
  }
  /** Surface of revolution. profile: [[radius, axial, v], ...] in order; axis 'y' or 'x'. uv = (u around * uRep, v). */
  lathe(profile, seg, axis = 'y', uRep = 1, uvMap = (u, v) => [u, v]) {
    const rows = [];
    for (let j = 0; j < profile.length; j++) {
      const [r, a, v] = profile[j], prev = profile[Math.max(0, j - 1)], next = profile[Math.min(profile.length - 1, j + 1)];
      let dr = next[0] - prev[0], da = next[1] - prev[1]; const l = Math.hypot(dr, da) || 1; dr /= l; da /= l;       // tangent; outward normal = (da, -dr)
      const row = [];
      for (let k = 0; k <= seg; k++) {
        const t = (k / seg) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
        const pos = axis === 'y' ? [r * c, a, r * s] : [a, r * c, r * s], nor = axis === 'y' ? [da * c, -dr, da * s] : [-dr, da * c, da * s];
        row.push(this.vert(pos, nor, uvMap((k / seg) * uRep, v)));
      }
      rows.push(row);
    }
    const flip = axis === 'x';
    for (let j = 0; j < rows.length - 1; j++) for (let k = 0; k < seg; k++) {
      const a = rows[j][k], b = rows[j][k + 1], c = rows[j + 1][k + 1], d = rows[j + 1][k];
      if (flip) this.i.push(a, b, c, a, c, d); else this.i.push(a, c, b, a, d, c);
    }
  }
  /** Flat disc (or ring) facing +/- axis. uv planar in metres * scale. */
  disc(centre, r, axis, dir, seg, uvScale, r0 = 0, uvOff = [0, 0]) {
    const n = axis === 'y' ? [0, dir, 0] : [dir, 0, 0], pt = (rad, t) => (axis === 'y' ? [centre[0] + rad * Math.cos(t), centre[1], centre[2] + rad * Math.sin(t)] : [centre[0], centre[1] + rad * Math.cos(t), centre[2] + rad * Math.sin(t)]);
    const uvOf = (rad, t) => [uvOff[0] + rad * Math.cos(t) * uvScale, uvOff[1] + rad * Math.sin(t) * uvScale];
    const inner = [], outer = [];
    for (let k = 0; k <= seg; k++) { const t = (k / seg) * Math.PI * 2; outer.push(this.vert(pt(r, t), n, uvOf(r, t))); inner.push(this.vert(pt(r0, t), n, uvOf(r0, t))); }
    const ccw = (axis === 'y') === (dir < 0);
    for (let k = 0; k < seg; k++) { const a = inner[k], b = outer[k], c = outer[k + 1], d = inner[k + 1]; if (ccw) this.i.push(a, b, c, a, c, d); else this.i.push(a, c, b, a, d, c); }
  }
}

// ---- document helpers ---------------------------------------------------------------------------------------
const webp = async (file, size) => sharp(file).resize(size, size).webp({ quality: 80, effort: 6 }).toBuffer();
async function pbrFromSet(doc, name, size = 512, tint) {
  const t = (suffix) => path.join(ASSETS, 'textures', `${name}_${suffix}.webp`);
  const m = doc.createMaterial(name).setRoughnessFactor(1).setMetallicFactor(matData.materials[name]?.metalness ?? 0);
  m.setBaseColorTexture(doc.createTexture(`${name}_color`).setImage(await webp(t('color'), size)).setMimeType('image/webp'));
  m.setNormalTexture(doc.createTexture(`${name}_normal`).setImage(await webp(t('normal'), size)).setMimeType('image/webp'));
  const arm = doc.createTexture(`${name}_arm`).setImage(await webp(t('arm'), size)).setMimeType('image/webp');
  m.setOcclusionTexture(arm).setMetallicRoughnessTexture(arm);
  if (tint) m.setBaseColorFactor([...tint, 1]);
  return m;
}
async function atlasMaterial(doc, name, w, h, { rgb, normal, arm, metallic = 0 }) {
  const enc = (raw) => sharp(raw, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 84, effort: 6 }).toBuffer();
  const m = doc.createMaterial(name).setRoughnessFactor(1).setMetallicFactor(metallic);
  m.setBaseColorTexture(doc.createTexture(`${name}_color`).setImage(await enc(rgb)).setMimeType('image/webp'));
  if (normal) m.setNormalTexture(doc.createTexture(`${name}_normal`).setImage(await enc(normal)).setMimeType('image/webp'));
  if (arm) { const t = doc.createTexture(`${name}_arm`).setImage(await enc(arm)).setMimeType('image/webp'); m.setOcclusionTexture(t).setMetallicRoughnessTexture(t); }
  return m;
}
function addMesh(doc, scene, name, parts) {
  const buf = doc.getRoot().listBuffers()[0] || doc.createBuffer();
  const mesh = doc.createMesh(name);
  for (const [geo, material] of parts) {
    const acc = (arr, type, T) => doc.createAccessor().setArray(new T(arr)).setType(type).setBuffer(buf);
    mesh.addPrimitive(doc.createPrimitive().setAttribute('POSITION', acc(geo.p, 'VEC3', Float32Array)).setAttribute('NORMAL', acc(geo.n, 'VEC3', Float32Array)).setAttribute('TEXCOORD_0', acc(geo.uv, 'VEC2', Float32Array))
      .setIndices(acc(geo.i, 'SCALAR', geo.p.length / 3 > 65535 ? Uint32Array : Uint16Array)).setMaterial(material));
  }
  scene.addChild(doc.createNode(name).setMesh(mesh));
}
const result = { models: {}, attribution: [] };
async function finish(doc, key, rec, credit) {
  const scene = doc.getRoot().listScenes()[0];
  doc.createExtension(EXTTextureWebP).setRequired(true);
  await doc.transform(fns.weld(), fns.reorder({ encoder: MeshoptEncoder, level: 'medium' }), fns.quantize({ pattern: /^(NORMAL|TANGENT)$/, quantizeNormal: 10 }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const out = path.join(OUT, `${key}.glb`);
  fs.writeFileSync(out, await io.writeBinary(doc));
  const b = getBounds(scene), r3 = (v) => v.map((n) => +n.toFixed(3));
  let tris = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) tris += p.getIndices().getCount() / 3;
  result.models[key] = { src: `models/${key}.glb`, group: rec.group, size: r3([b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]]), collide: rec.collide, tags: rec.tags, bounds: { min: r3(b.min), max: r3(b.max) }, origin: 'ground',
    tris, materials: doc.getRoot().listMaterials().length, title: rec.title, source: 'generated', ...(rec.extra || {}), ...(rec.note ? { note: rec.note } : {}) };
  result.attribution.push({ file: `models/${key}.glb`, model: key, title: `${rec.title} (generated model)`, author: 'ZERO HOUR project' + (credit ? `; textures: ${credit}` : ''), source: 'generated', url: 'tools/assets/build-generated-models.mjs', license: 'CC0-1.0' });
  console.log(key.padEnd(18), `${tris} tris`.padEnd(11), `${kb(out)} KB`.padEnd(8), result.models[key].size.join(' x '));
}
const newDoc = () => { const doc = new Document(); doc.createBuffer(); const scene = doc.createScene('scene'); doc.getRoot().setDefaultScene(scene); return { doc, scene }; };
const creditOf = (name) => { const a = (matData.attribution || []).find((x) => x.material === name); return a ? `${a.title} by ${a.author} (${a.source}, CC0)` : ''; };

// ---- pallet --------------------------------------------------------------------------------------------------
{
  const { doc, scene } = newDoc(), g = new Geo(), r = rng(12), T = 1.2;       // wood_crate repeats every 1.2 m
  // grain runs along the longer side of each face
  const board = (c, s, yaw) => { const ou = r(), ov = r(); g.box(c, s, (face, a, b, w, h) => (w >= h ? [ou + a / T, ov + b / T] : [ou + b / T, ov + a / T]), yaw); };
  const j = (v) => (r() - 0.5) * v;
  for (const x of [-0.55, 0, 0.55]) board([x + j(0.006), 0.011, j(0.006)], [0.098, 0.022, 1.0 + j(0.008)], j(0.012));                      // bottom deck
  for (const z of [-0.455, 0, 0.455]) board([j(0.004), 0.022 + 0.045, z], [1.2, 0.09, 0.045], 0);                                          // stringers
  for (let k = 0; k < 7; k++) board([-0.551 + k * (1.102 / 6) + j(0.006), 0.112 + 0.011, j(0.008)], [0.098, 0.022, 1.0 + j(0.01)], j(0.014)); // top deck
  addMesh(doc, scene, 'pallet', [[g, await pbrFromSet(doc, 'wood_crate', 512, [0.86, 0.8, 0.7])]]);
  await finish(doc, 'pallet_01', { title: 'Wooden pallet', group: 'core', collide: 'box', tags: ['warehouse', 'street', 'waterfront', 'pallet', 'wood', 'stackable'], note: '1.2 x 1.0 m stringer pallet, 0.134 m high: stack with a 0.134 m step' }, creditOf('wood_crate'));
}

// ---- traffic cone --------------------------------------------------------------------------------------------
{
  const { doc, scene } = newDoc(), W = 256, H = 512, n1 = fbm(5, 6, 4), n2 = fbm(9, 40, 3), rr = rng(3);
  // atlas: v 0..0.86 = cone body from tip (top of image) to foot, v 0.88..1 = black rubber base
  const rgb = Buffer.alloc(W * H * 3), arm = Buffer.alloc(W * H * 3), hgt = new Float32Array(W * H), scuff = new Float32Array(W * H);
  for (let s = 0; s < 60; s++) { let x = rr() * W, y = rr() * H * 0.86; const a = (rr() - 0.5) * 0.8, len = 6 + rr() * 30; for (let t = 0; t < len; t++) { const xi = ((Math.round(x) % W) + W) % W, yi = clamp(Math.round(y), 0, H - 1); scuff[yi * W + xi] = 1; x += Math.cos(a); y += Math.sin(a); } }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, u = x / W, v = y / H, body = v < 0.87, t = v / 0.86;            // t: 0 tip .. 1 foot
    const band = body ? smooth(0.135, 0.145, t) * (1 - smooth(0.365, 0.375, t)) + smooth(0.445, 0.455, t) * (1 - smooth(0.595, 0.605, t)) : 0;
    const grime = clamp(0.25 * n1(u, v) + smooth(0.7, 1.0, t) * 0.45 * (0.5 + n1(u, v * 0.5)) + scuff[i] * 0.5), f = 0.92 + 0.14 * n2(u, v);
    let c = body ? [lerp(226, 222, band) * f, lerp(84, 222, band) * f, lerp(22, 214, band) * f] : [26 * f, 26 * f, 27 * f];
    c = c.map((ch, k) => lerp(ch, [52, 46, 40][k], grime * (body ? 0.75 : 0.35)));
    rgb[i * 3] = c[0]; rgb[i * 3 + 1] = c[1]; rgb[i * 3 + 2] = c[2];
    arm[i * 3] = 255; arm[i * 3 + 1] = Math.round(clamp((body ? lerp(0.5, 0.32, band) : 0.82) + grime * 0.3) * 255); arm[i * 3 + 2] = 0;
    hgt[i] = band * 0.25 + n2(u, v) * 0.25 - scuff[i] * 0.5;
  }
  const mat = await atlasMaterial(doc, 'traffic_cone', W, H, { rgb, normal: heightToNormal(hgt, W, H, 1.6, true), arm });
  const g = new Geo(), vOf = (y) => 0.86 * (1 - (y - 0.03) / 0.68);                       // body: y 0.03 .. 0.71
  g.lathe([[0.150, 0.030, 0.86], [0.150, 0.046, 0.845], [0.118, 0.058, vOf(0.058)], [0.076, 0.36, vOf(0.36)], [0.034, 0.70, vOf(0.70)], [0.031, 0.71, 0.004], [0.020, 0.71, 0.0]], 24, 'y', 2);
  g.disc([0, 0.706, 0], 0.021, 'y', 1, 12, 0, 0, [0.5, 0.93]);
  g.box([0, 0.015, 0], [0.37, 0.03, 0.37], (face, a, b, w, h) => [0.05 + (a / w) * 0.9, 0.9 + (b / h) * 0.09]);
  addMesh(doc, scene, 'traffic_cone', [[g, mat]]);
  await finish(doc, 'traffic_cone_01', { title: 'Traffic cone', group: 'core', collide: 'cylinder', tags: ['street', 'garage', 'construction', 'cone', 'physics'], note: '0.71 m cone, two reflective bands, black base' });
}

// ---- lockers (bank of three) ---------------------------------------------------------------------------------
{
  const { doc, scene } = newDoc(), W = 512, H = 1024, n1 = fbm(21, 5, 5), n2 = fbm(8, 64, 3), rr = rng(17);
  // atlas: u 0..0.5 = one door front (0.3 x 1.7 m), u 0.5..1 = plain painted sheet for the carcass
  const R = (x, y, w, h, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
  let hs = R(0, 0, W, H, '#808080'), ms = R(0, 0, W, H, '#000');                         // height, mask (255 = bare metal, 128 = dark recess)
  hs += R(6, 6, 244, H - 12, '#909090', 'rx="6"');                                       // door leaf, slightly proud
  for (const y0 of [70, 820]) for (let k = 0; k < 6; k++) { hs += R(58, y0 + k * 22, 140, 9, '#5a5a5a', 'rx="3"') + R(58, y0 + k * 22 + 9, 140, 5, '#a8a8a8', 'rx="2"'); ms += R(58, y0 + k * 22, 140, 9, '#808080', 'rx="3"'); }   // louvres
  hs += R(96, 250, 64, 30, '#9c9c9c', 'rx="3"'); ms += R(99, 253, 58, 24, '#fff', 'rx="2"');                         // number plate
  hs += R(196, 470, 30, 84, '#a6a6a6', 'rx="6"') + R(203, 494, 16, 36, '#707070', 'rx="5"'); ms += R(196, 470, 30, 84, '#fff', 'rx="6"') + R(203, 494, 16, 36, '#808080', 'rx="5"');   // handle recess and pull
  hs += `<circle cx="211" cy="446" r="9" fill="#a2a2a2"/>`; ms += `<circle cx="211" cy="446" r="9" fill="#fff"/><rect x="209" y="440" width="4" height="12" fill="#808080"/>`;               // lock
  const ras = async (body) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${body}</svg>`)).greyscale().raw().toBuffer();
  const h8 = await ras(hs), m8 = await ras(ms);
  const rgb = Buffer.alloc(W * H * 3), arm = Buffer.alloc(W * H * 3), hgt = new Float32Array(W * H), scr = new Float32Array(W * H);
  for (let s = 0; s < 90; s++) { let x = rr() * W, y = rr() * H; const a = rr() * 6.28, len = 8 + rr() * 50; for (let t = 0; t < len; t++) { const xi = clamp(Math.round(x), 0, W - 1), yi = clamp(Math.round(y), 0, H - 1); scr[yi * W + xi] = 1; x += Math.cos(a); y += Math.sin(a); } }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, u = x / W, v = y / H, mk = m8[i] / 255, bare = smooth(0.75, 0.95, mk), dark = mk > 0.3 && mk < 0.7 ? 1 : 0;
    const rust = smooth(0.62, 0.8, n1(u, v) * 0.6 + smooth(0.86, 1, v) * 0.55 + n2(u, v) * 0.12), chip = Math.max(scr[i] * 0.8, smooth(0.7, 0.76, n1(u * 2 + 0.3, v * 2) * 0.8 + n2(u, v) * 0.2));
    const f = 0.93 + 0.14 * n2(u, v) - 0.1 * n1(u, v);
    let c = [72 * f, 96 * f, 110 * f];                                                   // steel-blue enamel
    c = c.map((ch, k) => lerp(ch, [150, 150, 148][k], Math.max(bare, chip * 0.7)));
    c = c.map((ch, k) => lerp(ch, [96, 52, 30][k], rust * 0.8));
    if (dark) c = [14, 15, 16];
    rgb[i * 3] = c[0]; rgb[i * 3 + 1] = c[1]; rgb[i * 3 + 2] = c[2];
    arm[i * 3] = dark ? 110 : 255; arm[i * 3 + 1] = Math.round(clamp(lerp(0.42, 0.3, Math.max(bare, chip)) + rust * 0.45 + n2(u, v) * 0.08) * 255); arm[i * 3 + 2] = Math.round(clamp(Math.max(bare, chip * 0.7) * (1 - rust)) * 255);
    hgt[i] = h8[i] / 255 * 3 - chip * 0.25 + rust * 0.2 * n2(u, v);
  }
  const mat = await atlasMaterial(doc, 'locker', W, H, { rgb, normal: heightToNormal(hgt, W, H, 2.2, false), arm, metallic: 1 });
  const g = new Geo(), plain = (face, a, b, w, h) => [0.53 + ((a * 0.5) % 0.44), 0.02 + ((b * 0.5) % 0.96)];
  g.box([0, 0.05, 0], [0.86, 0.1, 0.4], plain);                                           // plinth
  g.box([0, 0.1 + 0.86, -0.008], [0.9, 1.72, 0.444], plain);                              // carcass
  for (const x of [-0.3, 0, 0.3]) g.box([x, 0.1 + 0.86, 0.222], [0.288, 1.7, 0.016], (face, a, b, w, h) => (face === 'front' ? [(a / w) * 0.5, b / h] : plain(face, a, b, w, h)));
  g.box([0, 1.825, -0.03], [0.9, 0.012, 0.42], plain);
  addMesh(doc, scene, 'lockers', [[g, mat]]);
  await finish(doc, 'locker_01', { title: 'Steel lockers, bank of three', group: 'late', collide: 'box', tags: ['office', 'warehouse', 'substation', 'garage', 'locker', 'furniture'], note: 'three closed doors, 0.9 m wide; place rows side by side' });
}

// ---- cable spool ---------------------------------------------------------------------------------------------
{
  const { doc, scene } = newDoc(), wood = await pbrFromSet(doc, 'wood_crate', 512, [0.8, 0.74, 0.66]), rubber = await pbrFromSet(doc, 'rubber', 256), steel = await pbrFromSet(doc, 'metal_rust', 256);
  const gw = new Geo(), gr = new Geo(), gs = new Geo(), R0 = 0.62, half = 0.36, th = 0.045, T = 1.2;
  // lathes about X are built around the axis through the origin: lift their vertices so the spool stands on the ground
  const lifted = (geo, build) => { const from = geo.p.length / 3; build(); for (let v = from; v < geo.p.length / 3; v++) geo.p[v * 3 + 1] += R0; };
  for (const side of [-1, 1]) {
    const x0 = side * half, x1 = side * (half + th), x2 = x1 + side * 0.012;
    gw.disc([x1, R0, 0], R0, 'x', side, 40, 1 / T, 0.06, [side * 0.37, 0.21]);                                       // flange, outer face
    gw.disc([x0, R0, 0], R0, 'x', -side, 40, 1 / T, 0.3, [0.11 - side * 0.2, 0.63]);                                 // flange, inner face
    lifted(gw, () => gw.lathe([[R0, Math.min(x0, x1), 0], [R0, Math.max(x0, x1), th / T]], 40, 'x', (2 * Math.PI * R0) / T));   // flange rim
    lifted(gs, () => gs.lathe([[0.1, Math.min(x1, x2), 0], [0.1, Math.max(x1, x2), 0.05]], 20, 'x', 1));            // hub plate edge
    gs.disc([x2, R0, 0], 0.1, 'x', side, 20, 1.2, 0.035);                                                            // hub plate with arbor hole
    for (let k = 0; k < 4; k++) { const t = k * Math.PI / 2 + 0.4; gs.box([x2, R0 + Math.cos(t) * 0.42, Math.sin(t) * 0.42], [0.016, 0.04, 0.04], (f, a, b) => [a * 2, b * 2]); }   // tie-rod ends
  }
  // cable winding: ribbed surface, 18 turns across the drum
  const prof = [], turns = 18;
  for (let k = 0; k <= turns * 4; k++) { const t = k / (turns * 4); prof.push([0.47 + 0.018 * Math.sin(((k % 4) / 4) * Math.PI), -half + t * half * 2, t * turns * 0.25]); }
  lifted(gr, () => gr.lathe(prof, 32, 'x', 6));
  addMesh(doc, scene, 'cable_spool', [[gw, wood], [gr, rubber], [gs, steel]]);
  await finish(doc, 'cable_spool_01', { title: 'Cable spool', group: 'late', collide: 'cylinder', tags: ['industrial', 'substation', 'waterfront', 'construction', 'cable', 'spool', 'kit:cable_reel'], note: 'stands on its rims with the axle along X; 1.24 m diameter, 0.81 m wide' },
    [creditOf('wood_crate'), creditOf('rubber'), creditOf('metal_rust')].filter(Boolean).join('; '));
}

// ---- trees ---------------------------------------------------------------------------------------------------
// Poly Haven's trees are 0.3 to 17 million polygons, so these are generated: a branching trunk with CC0 bark, and a
// canopy of crossed cards that carry twig clusters composed from the photographed leaves of Poly Haven's Searsia
// lucida shrub (the same leaves as bush_01 / bush_02).
const V = { add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; } };
const perp = (d) => { const u = V.norm(V.cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])); return [u, V.cross(d, u)]; };

/** 1024 px RGBA atlas of four twig clusters (2 x 2 cells, stem at the bottom centre of each cell). */
async function leafAtlas() {
  const inc = phFiles('searsia_lucida').gltf['1k'].gltf.include['textures/searsia_lucida_diff_1k.jpg'];
  const { data, info } = await sharp(fetchCached(inc.url, 'ph-models/searsia_lucida/textures/searsia_lucida_diff_1k.jpg')).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, seen = new Uint8Array(W * H), leaves = [];
  const isLeaf = (i) => { const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2]; return g > 55 && g > r * 1.04 && g > b * 1.15; };
  for (let y0 = 0; y0 < H * 0.45; y0++) for (let x0 = 0; x0 < W * 0.62; x0++) {
    const i0 = y0 * W + x0; if (seen[i0] || !isLeaf(i0)) continue;
    const stack = [i0], px = []; seen[i0] = 1;
    while (stack.length) { const i = stack.pop(); px.push(i); const x = i % W, y = (i / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx; if (!seen[j] && isLeaf(j)) { seen[j] = 1; stack.push(j); } } }
    if (px.length < 1500) continue;
    let minX = W, maxX = 0, minY = H, maxY = 0, mx = 0, my = 0;
    for (const i of px) { const x = i % W, y = (i / W) | 0; minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); mx += x; my += y; }
    mx /= px.length; my /= px.length; let sxx = 0, syy = 0, sxy = 0;
    for (const i of px) { const dx = (i % W) - mx, dy = ((i / W) | 0) - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
    const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy), w = maxX - minX + 1, h = maxY - minY + 1, rgba = Buffer.alloc(w * h * 4);
    for (const i of px) { const x = (i % W) - minX, y = ((i / W) | 0) - minY, o = (y * w + x) * 4; rgba[o] = data[i * 3]; rgba[o + 1] = data[i * 3 + 1]; rgba[o + 2] = data[i * 3 + 2]; rgba[o + 3] = 255; }
    leaves.push({ rgba, w, h, angle, len: Math.sqrt(8 * Math.max(sxx, syy, (sxx + syy) / 2 + Math.hypot((sxx - syy) / 2, sxy)) / px.length) * 1.42 });
  }
  if (leaves.length < 4) throw new Error(`leaf atlas: only ${leaves.length} leaves found in the source texture`);
  const S = 1024, C = S / 2, r = rng(41), layers = [], twigs = [];
  const sprite = async (len, phi, bright) => {
    const L = leaves[Math.floor(r() * leaves.length)], k = len / L.len, flip = r() < 0.5;
    const small = await sharp(L.rgba, { raw: { width: L.w, height: L.h, channels: 4 } }).resize(Math.max(4, Math.round(L.w * k)), Math.max(4, Math.round(L.h * k))).modulate({ brightness: bright }).png().toBuffer();
    return sharp(small).rotate(((phi - L.angle) * 180) / Math.PI + (flip ? 180 : 0), { background: { r: 0, g: 0, b: 0, alpha: 0 } }).raw().toBuffer({ resolveWithObject: true });
  };
  for (let cell = 0; cell < 4; cell++) {
    const ox = (cell % 2) * C, oy = ((cell / 2) | 0) * C, paths = [];
    const lean = (r() - 0.5) * 60, main = []; for (let k = 0; k <= 8; k++) { const t = k / 8; main.push([C / 2 + lean * t * t + Math.sin(t * 3 + cell) * 10, C - 8 - t * (C - 120)]); }
    paths.push({ pts: main, w: 6 });
    const nSide = 6 + (cell % 2);
    for (let k = 0; k < nSide; k++) {
      const t = 0.14 + (k / nSide) * 0.72, i = Math.min(7, Math.floor(t * 8)), base = main[i], side = k % 2 ? 1 : -1, ang = -Math.PI / 2 + side * (0.55 + r() * 0.45), len = (150 + r() * 70) * (1 - t * 0.45), pts = [];
      for (let q = 0; q <= 5; q++) { const u = q / 5, a = ang - side * u * 0.35; pts.push([base[0] + Math.cos(ang) * len * u * 0.5 + Math.cos(a) * len * u * 0.5, base[1] + Math.sin(ang) * len * u * 0.5 + Math.sin(a) * len * u * 0.5]); }
      paths.push({ pts, w: 3.5 });
    }
    for (const p of paths) twigs.push(`<polyline points="${p.pts.map((q) => `${(q[0] + ox).toFixed(1)},${(q[1] + oy).toFixed(1)}`).join(' ')}" fill="none" stroke="#4d3b2c" stroke-width="${p.w}" stroke-linecap="round" stroke-linejoin="round"/>`);
    const spots = [];
    for (const p of paths) for (let q = 1; q < p.pts.length; q++) {
      const a = p.pts[q - 1], b = p.pts[q], dir = Math.atan2(b[1] - a[1], b[0] - a[0]), n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 15));
      for (let e = 0; e < n; e++) { const t = (e + r()) / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; if (p === paths[0] && y > C - 70) continue; for (const sd of [-1, 1]) spots.push([x, y, dir + sd * (0.6 + r() * 0.7)]); }
      if (q === p.pts.length - 1) for (const da of [-0.5, 0, 0.5]) spots.push([b[0], b[1], dir + da]);
    }
    for (const [x, y, phi] of spots.sort(() => r() - 0.5)) {
      const len = 50 + r() * 26, sp = await sprite(len, phi, 0.72 + r() * 0.42);
      const cx = x + Math.cos(phi) * len * 0.5, cy = y + Math.sin(phi) * len * 0.5, left = Math.round(cx - sp.info.width / 2), top = Math.round(cy - sp.info.height / 2);
      if (left < 6 || top < 6 || left + sp.info.width > C - 6 || top + sp.info.height > C - 6) continue;
      layers.push({ input: sp.data, raw: { width: sp.info.width, height: sp.info.height, channels: 4 }, left: left + ox, top: top + oy });
    }
  }
  const twigLayer = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">${twigs.join('')}</svg>`)).png().toBuffer();
  const out = await sharp({ create: { width: S, height: S, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: twigLayer, left: 0, top: 0 }, ...layers]).raw().toBuffer();
  // grade towards a deeper street-tree green, then give the transparent texels the mean leaf colour so mip levels do not darken the edges
  const mean = [0, 0, 0]; let n = 0;
  for (let i = 0; i < S * S; i++) { const o = i * 4; out[o] *= 0.6; out[o + 1] *= 0.74; out[o + 2] *= 0.46; if (out[o + 3] > 200) { mean[0] += out[o]; mean[1] += out[o + 1]; mean[2] += out[o + 2]; n++; } }
  for (let i = 0; i < S * S; i++) { const o = i * 4; if (out[o + 3] < 8) { out[o] = mean[0] / n; out[o + 1] = mean[1] / n; out[o + 2] = mean[2] / n; } }
  console.log(`   leaf atlas: ${leaves.length} source leaves, ${layers.length} placed, coverage ${(n / (S * S) * 100).toFixed(0)}%`);
  return sharp(out, { raw: { width: S, height: S, channels: 4 } }).webp({ quality: 82, alphaQuality: 90, effort: 6 }).toBuffer();
}
/** 512 px bark set from ambientCG (colour, normal, packed AO / roughness). */
async function barkTextures(id) {
  const set = acgSet(id, '1K', 'JPG'), N = 512, grey = async (map, fill) => (set.file(map) ? sharp(set.file(map)).resize(N, N).greyscale().raw().toBuffer() : Buffer.alloc(N * N, fill));
  const ao = await grey('AmbientOcclusion', 255), ro = await grey('Roughness', 220), arm = Buffer.alloc(N * N * 3);
  for (let i = 0; i < N * N; i++) { arm[i * 3] = ao[i]; arm[i * 3 + 1] = ro[i]; arm[i * 3 + 2] = 0; }
  const enc = (img) => img.webp({ quality: 80, effort: 6 }).toBuffer();
  return { color: await enc(sharp(set.file('Color')).resize(N, N).modulate({ brightness: 0.78, saturation: 0.8 })), normal: await enc(sharp(set.file('NormalGL')).resize(N, N)), arm: await enc(sharp(arm, { raw: { width: N, height: N, channels: 3 } })) };
}
function growTree(seed, P) {
  const r = rng(seed), wood = new Geo(), leaf = new Geo(), anchors = [];
  const tube = (pts, radii, sides) => {
    const rows = []; let v = 0, [u0, w0] = perp(V.norm(V.sub(pts[1], pts[0])));
    for (let j = 0; j < pts.length; j++) {
      const t = V.norm(V.sub(pts[Math.min(pts.length - 1, j + 1)], pts[Math.max(0, j - 1)]));
      u0 = V.norm(V.sub(u0, V.mul(t, V.dot(u0, t)))); w0 = V.cross(t, u0);            // carry the frame along the branch
      if (j) v += Math.hypot(...V.sub(pts[j], pts[j - 1])) / Math.max(0.3, 2 * Math.PI * radii[j]);
      const row = [];
      for (let k = 0; k <= sides; k++) { const a = (k / sides) * Math.PI * 2, n = V.add(V.mul(u0, Math.cos(a)), V.mul(w0, Math.sin(a))); row.push(wood.vert(V.add(pts[j], V.mul(n, radii[j])), n, [k / sides, v])); }
      rows.push(row);
    }
    for (let j = 0; j < rows.length - 1; j++) for (let k = 0; k < sides; k++) { const a = rows[j][k], b = rows[j][k + 1], c = rows[j + 1][k + 1], d = rows[j + 1][k]; wood.i.push(a, c, b, a, d, c); }
  };
  const grow = (pos, dir, len, rad, level) => {
    const steps = level === 0 ? 5 : 3, pts = [pos], radii = [rad * (level ? 1 : 1.25)]; let p = pos, d = dir;
    for (let s = 1; s <= steps; s++) {
      d = V.norm(V.add(V.add(d, V.mul([r() - 0.5, r() - 0.5, r() - 0.5], P.wobble[level])), [0, P.up[level], 0]));
      p = V.add(p, V.mul(d, len / steps)); pts.push(p); radii.push(rad * (1 - (s / steps) * (1 - P.taper)));
      if (level >= P.leafLevel || (level === P.leafLevel - 1 && s === steps)) anchors.push({ pos: p, dir: d, tip: s === steps && level === P.levels });
    }
    tube(pts, radii, P.sides[level]);
    if (level >= P.levels) return;
    const n = P.children[level], [u, w] = perp(d), spin = r() * 6.28;
    for (let c = 0; c < n; c++) {
      const az = spin + (c / n) * Math.PI * 2 + (r() - 0.5) * 0.7, tilt = P.tilt[level] * (0.75 + r() * 0.5);
      const cd = V.norm(V.add(V.mul(d, Math.cos(tilt)), V.mul(V.add(V.mul(u, Math.cos(az)), V.mul(w, Math.sin(az))), Math.sin(tilt))));
      const from = level === 0 ? pts[steps - (c % 2)] : pts[steps - (c === n - 1 && n > 2 ? 1 : 0)];
      grow(V.sub(from, V.mul(cd, rad * 0.5)), cd, P.len[level + 1] * (0.8 + r() * 0.4), radii[steps] * P.thin, level + 1);
    }
    if (level > 0 || P.leader) grow(p, d, P.len[level + 1] * 0.9, radii[steps] * P.thin, level + 1);      // the branch carries on
  };
  grow([0, 0, 0], [0, 1, 0], P.len[0], P.trunk, 0);
  // canopy: two crossed cards per anchor, both faces, with normals that point away from the middle of the crown
  let c = [0, 0, 0]; for (const a of anchors) c = V.add(c, a.pos); c = V.mul(c, 1 / anchors.length);
  for (const a of anchors) {
    const s = P.card * (0.8 + r() * 0.45), up = V.norm(V.add(V.add(a.dir, V.mul(V.norm(V.sub(a.pos, c)), 0.5)), [0, 0.25, 0])), [u, w] = perp(up), roll = r() * Math.PI;
    for (let q = 0; q < 3; q++) {
      const ang = roll + (q * Math.PI) / 3, right = V.add(V.mul(u, Math.cos(ang)), V.mul(w, Math.sin(ang))), base = V.sub(a.pos, V.mul(up, s * 0.12));
      const cell = Math.floor(r() * 4), cx = cell % 2, cy = (cell / 2) | 0, m = r() < 0.5, uv = (x, y) => [(cx + (m ? 1 - x : x) * 0.98 + 0.01) / 2, (cy + y * 0.98 + 0.01) / 2];
      const quad = [[-0.5, 0, 0, 1], [0.5, 0, 1, 1], [0.5, 1, 1, 0], [-0.5, 1, 0, 0]].map(([x, y, tu, tv]) => { const p = V.add(V.add(base, V.mul(right, x * s)), V.mul(up, y * s)); return leaf.vert(p, V.norm(V.add(V.sub(p, c), [0, 0.6, 0])), uv(tu, tv)); });
      leaf.i.push(quad[0], quad[1], quad[2], quad[0], quad[2], quad[3], quad[0], quad[2], quad[1], quad[0], quad[3], quad[2]);
    }
  }
  return { wood, leaf };
}
{
  const atlas = await leafAtlas(), bark = await barkTextures('Bark012');
  const sl = phInfo('searsia_lucida'), credit = `leaves from Searsia Lucida by ${Object.keys(sl.authors).join(', ')} (Poly Haven, CC0); Bark 012 by Lennart Demes (ambientCG, CC0)`;
  const TREES = {
    tree_street_01: { seed: 11, title: 'Street tree, broad crown', group: 'core', P: { len: [2.7, 2.5, 1.7, 1.1], trunk: 0.2, taper: 0.66, thin: 0.62, levels: 3, leafLevel: 2, children: [4, 3, 2], tilt: [0.72, 0.62, 0.7], wobble: [0.06, 0.3, 0.4, 0.5], up: [0, 0.22, 0.16, 0.1], sides: [9, 6, 5, 3], card: 1.3, leader: false } },
    tree_street_02: { seed: 23, title: 'Street tree, upright crown', group: 'late', P: { len: [3.1, 2.7, 1.8, 1.1], trunk: 0.17, taper: 0.7, thin: 0.6, levels: 3, leafLevel: 2, children: [3, 3, 2], tilt: [0.42, 0.52, 0.66], wobble: [0.05, 0.22, 0.35, 0.45], up: [0, 0.3, 0.2, 0.1], sides: [9, 6, 5, 3], card: 1.2, leader: true } },
    tree_young_01: { seed: 5, title: 'Young street tree', group: 'late', P: { len: [1.9, 1.15, 0.75], trunk: 0.05, taper: 0.75, thin: 0.6, levels: 2, leafLevel: 1, children: [5, 3], tilt: [0.7, 0.7], wobble: [0.04, 0.3, 0.45], up: [0, 0.25, 0.15], sides: [7, 4, 3], card: 0.68, leader: true } },
  };
  for (const [key, t] of Object.entries(TREES)) {
    const { doc, scene } = newDoc(), tex = (name, buf) => doc.createTexture(name).setImage(buf).setMimeType('image/webp');
    const arm = tex('bark_arm', bark.arm);
    const barkMat = doc.createMaterial('tree_bark').setRoughnessFactor(1).setMetallicFactor(0).setBaseColorTexture(tex('bark_color', bark.color)).setNormalTexture(tex('bark_normal', bark.normal)).setOcclusionTexture(arm).setMetallicRoughnessTexture(arm);
    const leafMat = doc.createMaterial('tree_leaves').setRoughnessFactor(0.88).setMetallicFactor(0).setBaseColorTexture(tex('leaves_color', atlas)).setAlphaMode('MASK').setAlphaCutoff(0.42);
    const { wood, leaf } = growTree(t.seed, t.P);
    addMesh(doc, scene, key, [[wood, barkMat], [leaf, leafMat]]);
    await finish(doc, key, { title: t.title, group: t.group, collide: 'none', tags: ['street', 'park', 'tree', 'vegetation'], extra: { origin: 'trunk', trunk: { radius: +(t.P.trunk * 1.25).toFixed(3), height: t.P.len[0] } },
      note: 'generated tree, trunk base at the origin: collide only with the trunk (trunk.radius, trunk.height in metres); leaf cards are alpha-tested and carry both faces, so the material stays single-sided' }, credit);
  }
}

writeJSON(path.join(DATA, 'models.generated.json'), result);
