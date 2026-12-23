// ROBOTS material library: one shared set of materials for every Castellan machine.
// robot_armor / robot_dark / robot_joint come from G.mats when the GFX stream has them (cloned once, never
// mutated), otherwise from the generated paint-detail fallback. Vertex colours carry the per-panel tint,
// grime and baked occlusion, so a whole robot draws with one material per surface class.
import * as THREE from 'three';
import { makeAtlas, makeDetail, makeGlyphs, makeGlow } from './textures.js';

/** Sensor palette. Tune here: hostile runs calm -> search -> hot with alert, friendly is amber, stunned is arc blue. */
export const SENSOR = {
  calm: new THREE.Color(0xd0121c), search: new THREE.Color(0xff3a12), hot: new THREE.Color(0xff1a0a),
  friendly: new THREE.Color(0xffa41c), stunned: new THREE.Color(0x8cc8ff), boot: new THREE.Color(0xfff2d8),
};
/** Shield colour (encrypted) and the colour it flashes when it breaks. */
export const SHIELD = { color: new THREE.Color(0x35d6ff), crack: new THREE.Color(0xffffff) };

const FALLBACK = {
  robot_armor: { color: 0xd3cfc3, roughness: 0.6, metalness: 0.08, normalScale: 0.35, tile: 0.55, env: 1 },
  robot_dark: { color: 0x41454b, roughness: 0.7, metalness: 0.5, normalScale: 0.7, tile: 0.3, env: 1 },
  robot_joint: { color: 0xb9bdc4, roughness: 0.42, metalness: 1, normalScale: 0.25, tile: 0.22, env: 1 },
};
let lib = null;

function surface(G, name, detail) {
  const f = FALLBACK[name];
  let m = null, tile = f.tile;
  try {
    const mats = G?.mats;
    const have = mats?.get && (mats.has ? mats.has(name) : true);
    const src = have ? mats.get(name) : null;
    if (src && src.isMeshStandardMaterial) { m = src.clone(); tile = mats.tile?.(name) || f.tile; }
  } catch { m = null; }
  if (!m) m = new THREE.MeshStandardMaterial({ color: f.color, roughness: f.roughness, metalness: f.metalness });
  if (!m.map && !m.normalMap && !m.roughnessMap) {                 // flat material: add the generated paint detail
    m.map = name === 'robot_armor' ? detail.color : null;
    m.normalMap = detail.normal; m.normalScale = new THREE.Vector2(f.normalScale, f.normalScale);
    m.roughnessMap = detail.orm;
  }
  m.vertexColors = true; m.side = THREE.FrontSide; m.transparent = false; m.name = 'zh_' + name;
  return { material: m, tile, color: m.color.clone() };
}

/**
 * The shared library (built on first use). { armor, dark, joint, overlay, wreck, glow, atlas, glyphs, tiles, colors, emissive(G) }
 * @param {object} G game context (G.mats is optional)
 */
export function library(G) {
  if (lib) return lib;
  const detail = makeDetail(), atlas = makeAtlas();
  const armor = surface(G, 'robot_armor', detail), dark = surface(G, 'robot_dark', detail), joint = surface(G, 'robot_joint', detail);
  const overlay = new THREE.MeshStandardMaterial({
    map: atlas.color, normalMap: atlas.normal, emissiveMap: atlas.emissive, emissive: 0xffffff, emissiveIntensity: 3.2,
    roughness: 0.58, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, alphaTest: 0.012, vertexColors: true, name: 'zh_robot_overlay',
  });
  overlay.normalScale.set(1.2, 1.2);
  const wreck = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.35, name: 'zh_robot_wreck' });
  const glowTex = makeGlow();
  const glow = new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: true, name: 'zh_robot_glow' });
  lib = {
    armor: armor.material, dark: dark.material, joint: joint.material, overlay, wreck, glow,
    atlas, detail, glyphs: null, glowTex,
    tiles: { armor: armor.tile, dark: dark.tile, joint: joint.tile },
    colors: { armor: armor.color, dark: dark.color, joint: joint.color },
    /** Lazily built glyph sheet for shields. */
    glyphSheet() { return (this.glyphs ||= makeGlyphs()); },
    /** A per-instance unlit sensor material (the caller owns and disposes it). */
    sensor() {
      let m = null;
      try { const src = G?.mats?.get && (!G.mats.has || G.mats.has('emissive')) ? G.mats.get('emissive') : null; if (src?.isMeshBasicMaterial) { m = src.clone(); m.map = null; } } catch { m = null; }
      m ||= new THREE.MeshBasicMaterial({ color: 0xff2010 });
      m.vertexColors = false; m.name = 'zh_robot_sensor';
      return m;
    },
    /** Free every shared resource (only when the game is being torn down). */
    dispose() {
      for (const m of [this.armor, this.dark, this.joint, overlay, wreck, glow]) m.dispose();
      for (const t of [atlas.color, atlas.normal, atlas.emissive, detail.color, detail.normal, detail.orm, glowTex, this.glyphs]) t?.dispose();
      lib = null;
    },
  };
  return lib;
}
