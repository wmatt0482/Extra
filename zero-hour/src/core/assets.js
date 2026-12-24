// Manifest-driven asset loading with progress and streaming textures.
// A texture handle is returned immediately (1x1 average colour) and the real image streams in behind it,
// so materials can be built before anything has downloaded.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/** Transmissive glass makes the renderer draw every opaque object a second time. Plain alpha blending looks close enough here. */
function flattenGlass(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m.transmission > 0) { m.transmission = 0; m.thickness = 0; m.transparent = true; m.depthWrite = false; m.opacity = Math.min(m.opacity, 0.35); m.needsUpdate = true; }
  });
}

export function createAssets(base, bus) {
  let manifest = { textures: {}, materials: {}, models: {}, hdri: {}, audio: {}, fonts: {} };
  const textures = new Map();   // key -> THREE.Texture
  const texLoads = new Map();   // key -> Promise
  const models = new Map();     // key -> Promise<gltf>
  const modelsReady = new Map();
  const hdrs = new Map();
  const buffers = new Map();
  const progress = { loaded: 0, total: 0 };
  const gltf = new GLTFLoader(); gltf.setMeshoptDecoder(MeshoptDecoder);
  const rgbe = new RGBELoader();
  let maxAniso = 4, capColor = Infinity, capData = Infinity;
  const url = (src) => (/^(https?:|data:|blob:|\/)/.test(src) ? src : base + src);
  const tick = () => bus.emit('assets:progress', { ...progress });
  const track = (p) => { progress.total++; tick(); return p.finally(() => { progress.loaded++; tick(); }); };

  function placeholder(avg = '#808080') {
    const c = document.createElement('canvas'); c.width = c.height = 2;
    const x = c.getContext('2d'); x.fillStyle = avg; x.fillRect(0, 0, 2, 2);
    return c;
  }
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('image failed: ' + src));
      img.src = url(src);
    });
  }

  /** A copy of an image with its longer side at most `max` pixels, or the image itself. Alpha and colour stay unmixed, as in the file. */
  async function shrink(img, max, flipY) {
    const w = img.naturalWidth, h = img.naturalHeight, k = max / Math.max(w, h);
    if (!(k < 1) || typeof createImageBitmap !== 'function') return img;
    try {
      const b = await createImageBitmap(img, { resizeWidth: Math.round(w * k), resizeHeight: Math.round(h * k), resizeQuality: 'medium', premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: flipY ? 'flipY' : 'none' });
      return b.width < w ? b : img;            // WebGL ignores flipY for bitmaps, so the flip happens here
    } catch { return img; }
  }

  const api = {
    get manifest() { return manifest; },
    progress,
    setMaxAnisotropy(n) { maxAniso = n; for (const t of textures.values()) { if (t.userData.aniso !== false) { t.anisotropy = n; t.needsUpdate = true; } } },
    /**
     * Largest size in pixels for tiling textures loaded from now on: colour maps, and normal / roughness maps. A cap keeps
     * the full set inside the memory of a small laptop. Decals and signs keep their size, and so does what is loaded already.
     */
    setTextureCap(color, data = color) { capColor = color; capData = data; },
    /** Load manifest.json plus any fragments it lists (missing fragments are skipped). */
    async init() {
      try {
        const res = await fetch(url('manifest.json'), { cache: 'no-cache' });
        if (res.ok) merge(await res.json());
      } catch (e) { console.warn('[assets] no manifest.json', e); }
      const frags = manifest.fragments || [];
      await Promise.all(frags.map(async (f) => {
        try { const r = await fetch(url(f), { cache: 'no-cache' }); if (r.ok) merge(await r.json()); } catch { /* optional */ }
      }));
      return manifest;
    },
    has(kind, key) { return !!manifest[kind]?.[key]; },
    /**
     * Texture by manifest key. Returns at once; the image arrives later. Options in the manifest entry:
     * { src, srgb?, repeat?=true, avg?='#rrggbb', flipY?, aniso?, filter?:'nearest', group? }
     */
    texture(key) {
      let tex = textures.get(key);
      if (tex) return tex;
      const def = manifest.textures[key];
      tex = new THREE.Texture(placeholder(def?.avg));
      tex.name = key;
      tex.colorSpace = def?.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      if (def?.repeat !== false) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      if (def?.flipY === false) tex.flipY = false;
      if (def?.filter === 'nearest') { tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; }
      tex.userData.aniso = def?.aniso;
      tex.anisotropy = def?.aniso === false ? 1 : maxAniso;
      tex.needsUpdate = true;
      textures.set(key, tex);
      if (!def) { console.warn('[assets] unknown texture', key); return tex; }
      texLoads.set(key, track(loadImage(def.src).then((img) => (def.repeat === false ? img : shrink(img, def.srgb ? capColor : capData, tex.flipY))).then((img) => {
        tex.dispose();            // storage is immutable in WebGL2: drop the 2x2 before swapping sizes
        tex.image = img; tex.needsUpdate = true; tex.userData.loaded = true;
      }).catch((e) => console.warn('[assets]', e.message))));
      return tex;
    },
    textureLoaded(key) { api.texture(key); return texLoads.get(key) || Promise.resolve(); },
    /** GLB by manifest key -> Promise<{ scene, animations }>. Clone scene before adding it more than once. */
    model(key) {
      let p = models.get(key);
      if (p) return p;
      const def = manifest.models[key];
      if (!def) return Promise.reject(new Error('unknown model ' + key));
      p = track(gltf.loadAsync(url(def.src)).then((g) => { g.def = def; flattenGlass(g.scene); modelsReady.set(key, g); return g; }));
      models.set(key, p);
      return p;
    },
    /** Already-loaded model or null (no loading). */
    modelSync: (key) => modelsReady.get(key) || null,
    /** Equirectangular HDR (lighting) by manifest key -> Promise<DataTexture>. */
    hdr(key) {
      let p = hdrs.get(key);
      if (p) return p;
      const def = manifest.hdri[key];
      if (!def) return Promise.reject(new Error('unknown hdri ' + key));
      p = track(rgbe.loadAsync(url(def.src)).then((t) => { t.mapping = THREE.EquirectangularReflectionMapping; return t; }));
      hdrs.set(key, p);
      return p;
    },
    /** Decoded audio by manifest key -> Promise<AudioBuffer>. */
    audioBuffer(key, ctx) {
      let p = buffers.get(key);
      if (p) return p;
      const def = manifest.audio[key];
      if (!def) return Promise.reject(new Error('unknown audio ' + key));
      p = track(fetch(url(def.src)).then((r) => r.arrayBuffer()).then((ab) => ctx.decodeAudioData(ab)));
      buffers.set(key, p);
      return p;
    },
    url,
    /** Load every texture and model in a group ('core' by default) and resolve when all have settled. */
    async preload(group = 'core') {
      const jobs = [];
      for (const [k, d] of Object.entries(manifest.textures)) if ((d.group || 'core') === group) jobs.push(api.textureLoaded(k));
      for (const [k, d] of Object.entries(manifest.models)) if ((d.group || 'core') === group) jobs.push(api.model(k).catch((e) => console.warn('[assets]', e.message)));
      for (const [k, d] of Object.entries(manifest.hdri)) if ((d.group || 'core') === group) jobs.push(api.hdr(k).catch((e) => console.warn('[assets]', e.message)));
      await Promise.all(jobs);
    },
  };
  function merge(m) {
    for (const kind of ['textures', 'materials', 'models', 'hdri', 'audio', 'fonts']) if (m[kind]) manifest[kind] = { ...manifest[kind], ...m[kind] };
    if (m.fragments) manifest.fragments = [...(manifest.fragments || []), ...m.fragments];
    for (const k of Object.keys(m)) if (!(k in manifest)) manifest[k] = m[k];
  }
  return api;
}
