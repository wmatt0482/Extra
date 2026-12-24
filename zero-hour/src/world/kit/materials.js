// Material resolution for the kit. Names come from G.mats (graphics stream) when it has them; anything
// missing falls back to a procedural stand-in so the district always renders. Also owns the handful of
// materials that only the kit uses: road paint, window panes, zone emissives, signs, puddles, skyline.
import * as THREE from 'three';
import { fallbackMaterial, paintTexture, puddleTexture, windowAtlas, skylineTexture, makeCanvas, makeTexture } from './textures.js';

export const POWER_ZONES = ['oldtown', 'streets', 'comms', 'warehouse', 'waterfront', 'garage', 'substation', 'control'];

export function installMaterials(core) {
  const G = core.G, cache = new Map(), fallbacks = new Map(), disposables = [];
  let nextId = 1;
  const wrap = (mat, tile, surface, name, extra) => ({ id: nextId++, mat, tile: tile || 2, surface: surface || 'concrete', name, ...extra });
  const base = (name) => { let f = fallbacks.get(name); if (!f) { f = fallbackMaterial(name); fallbacks.set(name, f); disposables.push(f.mat); } return f; };
  /** The fourth vertex colour component scales roughness, so one material serves matt and glossy paint alike. */
  function vertexRoughness(m) {
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey?.() || '';
    m.onBeforeCompile = (s, r) => { prev?.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\t#ifdef USE_COLOR_ALPHA\n\t\troughnessFactor = clamp( roughnessFactor * vColor.a, 0.03, 1.0 );\n\t#endif'); };
    m.customProgramCacheKey = () => key + '.vr';
  }
  /** Would this metalness change the material at all? With a packed map it multiplies the material's own value, so on a non-metal it does nothing. */
  const idleMetalness = (name, v) => { const m = G.mats?.has?.(name) ? G.mats.get(name) : null; return !!m && (m.metalness === v || (m.metalness === 0 && !!m.metalnessMap)); };
  const VAR_KEYS = ['color', 'emissive', 'emissiveIntensity', 'roughness', 'metalness', 'opacity'];

  /**
   * Resolve a material spec to the kit's internal record { mat, tile, surface }.
   * spec: 'name' | { name, color, emissive, emissiveIntensity, roughness, metalness, opacity, tile, surface } | THREE.Material
   */
  core.mat = (spec) => {
    if (!spec) spec = 'concrete';
    if (spec.id && spec.mat) return spec;
    if (spec.isMaterial) { let r = cache.get(spec.uuid); if (!r) cache.set(spec.uuid, (r = wrap(spec, 2, 'concrete', spec.name || 'custom'))); return r; }
    const name = typeof spec === 'string' ? spec : spec.name;
    const key = typeof spec === 'string' ? name : name + JSON.stringify(spec);
    let r = cache.get(key); if (r) return r;
    // roughness snaps to 0.2 steps and metalness to 0.5 steps: nobody sees the difference, and it keeps the material count down
    let opts = typeof spec === 'string' ? null : spec;
    if (opts && (opts.roughness !== undefined || opts.metalness !== undefined)) { opts = { ...opts }; if (opts.roughness !== undefined) opts.roughness = Math.max(0.2, Math.round(opts.roughness * 5) / 5); if (opts.metalness !== undefined) opts.metalness = Math.round(opts.metalness * 2) / 2; }
    // A colour on an opaque PBR material becomes a vertex tint on one shared material, so that fifty car and pole
    // colours do not become fifty draw calls. Pass noTint:true to force a separate material.
    if (opts && opts.color !== undefined && !opts.noTint && !name.startsWith('decal_')) {
      const rest = { ...opts }; delete rest.color; delete rest.roughness; delete rest.tile;      // roughness travels with the vertices too, tile with the UVs
      if (rest.metalness !== undefined && idleMetalness(name, rest.metalness)) delete rest.metalness;
      const skey = name + '#tint' + JSON.stringify(rest);
      let shared = cache.get(skey);
      if (shared === undefined) {
        const v = {}; for (const k of VAR_KEYS) if (k !== 'color' && k !== 'roughness' && rest[k] !== undefined) v[k] = rest[k];
        let m, tile, surface;
        if (G.mats?.has?.(name)) { m = G.mats.variant(name, { ...v, kitTint: 1 }); tile = G.mats.tile?.(name); surface = G.mats.surface?.(name); }
        else {
          const f = base(name); m = f.mat.clone(); disposables.push(m); tile = f.tile; surface = f.surface; if (m.color) m.color.set(0xffffff);
          for (const k of ['emissiveIntensity', 'roughness', 'metalness']) if (v[k] !== undefined && k in m) m[k] = v[k];
        }
        if (m.isMeshStandardMaterial && !m.transparent && !m.alphaTest && v.opacity === undefined && v.emissive === undefined) {
          m.vertexColors = true; vertexRoughness(m); m.needsUpdate = true;
          shared = wrap(m, rest.tile || tile, rest.surface || surface, name, { vertexColors: true });
        } else shared = null;
        cache.set(skey, shared);
      }
      if (shared) {
        const c = new THREE.Color(opts.color), q = opts.roughness; r = { ...shared, tint: [c.r, c.g, c.b], tile: opts.tile || shared.tile };
        if (q !== undefined) r.rough = shared.mat.roughnessMap ? q : q / Math.max(0.02, shared.mat.roughness);
        if (Object.keys(rest).length === 1) for (const o of cache.values()) if (o?.mat && !o.tint && o.name === name && o.plain) o.twin = shared;
        cache.set(key, r); return r;
      }
    }
    const vopts = {}; let hasVar = false;
    if (opts) for (const k of VAR_KEYS) if (opts[k] !== undefined) { vopts[k] = opts[k]; hasVar = true; }
    let mat, tile, surface;
    const mats = G.mats;
    if (mats?.has?.(name)) {
      mat = hasVar ? mats.variant(name, vopts) : mats.get(name);
      tile = mats.tile?.(name); surface = mats.surface?.(name);
    } else {
      const f = base(name); mat = f.mat; tile = f.tile; surface = f.surface;
      if (hasVar) {
        mat = f.mat.clone(); disposables.push(mat);
        if (vopts.color !== undefined) mat.color.set(vopts.color);
        if (vopts.emissive !== undefined && mat.emissive) mat.emissive.set(vopts.emissive);
        for (const k of ['emissiveIntensity', 'roughness', 'metalness']) if (vopts[k] !== undefined && k in mat) mat[k] = vopts[k];
        if (vopts.opacity !== undefined) { mat.opacity = vopts.opacity; mat.transparent = vopts.opacity < 1; mat.depthWrite = vopts.opacity >= 1; }
      }
    }
    r = wrap(mat, opts?.tile || tile, opts?.surface || surface, name, { noShadow: !!(mat.transparent && !mat.alphaTest), detail: name.startsWith('decal_') });
    if (name.startsWith('decal_')) { r.noShadow = true; r.order = 2; }
    if (!hasVar && mat.isMeshStandardMaterial && !mat.transparent && !mat.alphaTest && !mat.emissiveMap) { r.plain = true; r.twin = cache.get(name + '#tint' + JSON.stringify({ name })) || null; }
    cache.set(key, r); return r;
  };
  /** Metres per texture repeat for a material spec. */
  core.tileOf = (spec) => core.mat(spec).tile;
  /** Physics surface type for a material spec. */
  core.surfaceOf = (spec) => core.mat(spec).surface;

  // ---- zone-driven materials --------------------------------------------------------------------
  const zoneMats = new Map();   // zone -> [{ mat, prop:'emissive'|'color', base }]
  const level = new Map();      // zone -> current 0..1
  const track = (zone, mat, prop, baseV) => {
    if (!zoneMats.has(zone)) zoneMats.set(zone, []);
    zoneMats.get(zone).push({ mat, prop, base: baseV }); apply(mat, prop, baseV, core.zoneLevel(zone));
  };
  const apply = (mat, prop, b, k) => { if (prop === 'emissive') mat.emissiveIntensity = b * k; else mat.color.setScalar(b * k); };
  /** Current light level of a power zone, 0..1 ('always' is 1, null is 0). */
  core.zoneLevel = (zone) => (zone === 'always' ? 1 : zone ? level.get(zone) ?? 0 : 0);
  /** Set a zone's light level (district power code animates this for the flicker-on sequence). */
  core.setZoneLevel = (zone, k) => { level.set(zone, k); for (const e of zoneMats.get(zone) || []) apply(e.mat, e.prop, e.base, k); };

  const own = {}; core.own = own;
  let atlas = null; const getAtlas = () => (atlas ||= windowAtlas());
  const windowMats = new Map();
  /** Window-pane material for a power zone (atlas of dark and lit panes; emissive follows the zone). */
  own.windows = (zone) => {
    const z = zone || 'none'; let r = windowMats.get(z); if (r) return r;
    const a = getAtlas();
    const mat = new THREE.MeshStandardMaterial({ map: a.map, emissiveMap: a.emissiveMap, roughnessMap: a.roughnessMap, emissive: 0xffffff, emissiveIntensity: 0, roughness: 1, metalness: 0 });
    mat.name = 'kit:windows:' + z; disposables.push(mat); if (z !== 'none') track(z, mat, 'emissive', 1.5);
    r = wrap(mat, 1, 'glass', 'windows:' + z, { noShadow: true }); windowMats.set(z, r); return r;
  };
  const emisMats = new Map();
  /** Unlit glow material for bulbs, lenses and LEDs of a power zone. Tint with core.color(hex) before emitting. */
  own.emissive = (zone) => {
    const z = zone || 'always'; let r = emisMats.get(z); if (r) return r;
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xffffff }); mat.name = 'kit:emissive:' + z; disposables.push(mat);
    track(z, mat, 'color', 2.2);
    r = wrap(mat, 1, 'glass', 'emissive:' + z, { vertexColors: true, noShadow: true, noReceive: true }); emisMats.set(z, r); return r;
  };
  /** Worn road paint (vertex-coloured). */
  own.paint = () => {
    if (own._paint) return own._paint;
    const mat = new THREE.MeshStandardMaterial({ map: paintTexture(), vertexColors: true, alphaTest: 0.5, roughness: 0.7, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    mat.name = 'kit:paint'; disposables.push(mat);
    return (own._paint = wrap(mat, 1.6, 'asphalt', 'paint', { vertexColors: true, noShadow: true, order: 1 }));
  };
  const puddles = [];
  /** Puddle material: a mirror-smooth dark film with an irregular edge. Three shapes. */
  own.puddle = (i = 0) => {
    const k = i % 3; if (puddles[k]) return puddles[k];
    const mat = new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.04, metalness: 0.0, alphaMap: puddleTexture(k + 1), transparent: true, depthWrite: false, envMapIntensity: 1.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });
    mat.name = 'kit:puddle'; disposables.push(mat);
    return (puddles[k] = wrap(mat, 1, 'water', 'puddle' + k, { noShadow: true, order: 3 }));
  };
  /** Distant skyline wall (always lit: the rest of Port Calder still has power). */
  own.skyline = (variant = 0) => {
    own._sky ||= []; if (own._sky[variant]) return own._sky[variant];
    const t = skylineTexture(5 + variant * 13);
    const mat = new THREE.MeshStandardMaterial({ map: t.map, emissiveMap: t.emissiveMap, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.7, metalness: 0.1 });
    mat.name = 'kit:skyline'; disposables.push(mat);
    return (own._sky[variant] = wrap(mat, 16, 'concrete', 'skyline' + variant, { noShadow: true, global: true }));
  };

  // ---- sign atlas ---------------------------------------------------------------------------------
  // Signs share 2048 px pages (drawn at half size on the low preset). A sign goes on the shelf that fits it most closely,
  // on any page, and two signs with the same key are one drawing.
  const PAGE = 2048, pages = [], drawn = new Map();
  function page() {
    const k = G.gfx?.quality === 'low' ? 0.5 : 1, c = makeCanvas(PAGE * k), ctx = c.getContext('2d'); ctx.scale(k, k);
    const p = { c, ctx, y: 0, shelves: [], tex: makeTexture(c, { repeat: false }), mats: new Map() }; pages.push(p); return p;
  }
  function place(w, h) {
    let best = null; for (const p of pages) for (const s of p.shelves) if (s.h >= h && s.h <= h * 1.3 + 6 && s.x + w <= PAGE && (!best || s.h < best.s.h)) best = { p, s };
    if (!best) { let p = pages.find((q) => q.y + h <= PAGE); if (!p) p = page(); const s = { y: p.y, h, x: 0 }; p.y += h; p.shelves.push(s); best = { p, s }; }
    const at = { p: best.p, x: best.s.x, y: best.s.y }; best.s.x += w; return at;
  }
  /**
   * Reserve w x h pixels in the sign atlas, draw with draw(ctx, x, y, w, h) and get back { uv, page }.
   * uv = [u0, v0, u1, v1] with v up. `key` names the drawing: the same key again returns the same rectangle.
   */
  own.signRect = (w, h, draw, key = null) => {
    if (key && drawn.has(key)) return drawn.get(key);
    w = Math.min(PAGE - 4, Math.ceil(w)); h = Math.min(PAGE - 4, Math.ceil(h));
    const { p, x: px, y: py } = place(w + 4, h + 4), x = px + 2, y = py + 2;
    p.ctx.save(); p.ctx.beginPath(); p.ctx.rect(x, y, w, h); p.ctx.clip(); draw(p.ctx, x, y, w, h); p.ctx.restore(); p.tex.needsUpdate = true;
    const r = { page: pages.indexOf(p), uv: [x / PAGE, 1 - (y + h) / PAGE, (x + w) / PAGE, 1 - y / PAGE] }; if (key) drawn.set(key, r); return r;
  };
  /** Material for a sign atlas page: lit (zone null) or self-illuminated and following a power zone. */
  own.signMat = (pageIndex, zone = null) => {
    const p = pages[pageIndex], key = zone || 'lit'; let r = p.mats.get(key); if (r) return r;
    let mat;
    if (zone) { mat = new THREE.MeshBasicMaterial({ map: p.tex, alphaTest: 0.35, side: THREE.DoubleSide }); track(zone, mat, 'color', 1.7); }
    else mat = new THREE.MeshStandardMaterial({ map: p.tex, alphaTest: 0.35, roughness: 0.75, metalness: 0.05, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    mat.name = 'kit:sign:' + key; disposables.push(mat);
    r = wrap(mat, 1, 'metal', 'sign' + pageIndex + key, { noShadow: true, order: 1 }); p.mats.set(key, r); return r;
  };

  core.disposeMaterials = () => { for (const m of disposables) { for (const k of ['map', 'bumpMap', 'emissiveMap', 'roughnessMap', 'alphaMap']) m[k]?.dispose?.(); m.dispose(); } for (const p of pages) p.tex.dispose(); };
  return core;
}
