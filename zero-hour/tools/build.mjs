#!/usr/bin/env node
// Assembles the deployable site in zero-hour/dist (ignored by git): the two pages, css, src, assets and
// only the vendor modules the game actually imports. No bundling or minifying: the game ships as plain ES modules.
//   node tools/build.mjs            -> dist/
//   node tools/build.mjs --check    -> also fail if a manifest path or an import is missing
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, cpSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist');
const check = process.argv.includes('--check');
const problems = [];

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// 1. pages, styles, source, assets
for (const f of ['index.html', 'play.html']) if (existsSync(join(root, f))) cpSync(join(root, f), join(out, f));
for (const d of ['css', 'src', 'assets']) if (existsSync(join(root, d))) cpSync(join(root, d), join(out, d), { recursive: true });
// source-only material never ships
for (const junk of ['assets/_src', 'assets/src', 'assets/raw']) rmSync(join(out, junk), { recursive: true, force: true });

// 2. vendor: trace the import graph from play.html's entry and copy only what is reachable
const importMap = { three: 'vendor/three/three.module.js', 'three/addons/': 'vendor/three/addons/', 'three-mesh-bvh': 'vendor/three-mesh-bvh.module.js' };
const seen = new Set();
const RE = /(?:import|export)\s[^'"`]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\(\s*['"`]([^'"`]+)['"`]\s*\)/g;
function resolveSpec(spec, from) {
  if (spec.startsWith('.')) return relative(root, resolve(dirname(join(root, from)), spec));
  if (importMap[spec]) return importMap[spec];
  for (const [k, v] of Object.entries(importMap)) if (k.endsWith('/') && spec.startsWith(k)) return v + spec.slice(k.length);
  return null;
}
function walk(file) {
  file = file.replace(/\\/g, '/');
  if (seen.has(file)) return;
  if (!existsSync(join(root, file))) { if (!/\$\{/.test(file) && !/(^|\/)dev\//.test(file)) problems.push('missing import: ' + file); return; }   // dev helpers resolve page-relative paths
  seen.add(file);
  const src = readFileSync(join(root, file), 'utf8');
  for (const m of src.matchAll(RE)) {
    const spec = m[1] || m[2] || m[3];
    if (!spec || /\$\{/.test(spec)) continue;
    const target = resolveSpec(spec, file);
    if (target && /\.(m?js)$/.test(target)) walk(target);
  }
}
walk('src/main.js');
// modules loaded by path at run time (systems list, sectors, missions, dev helpers) are all under src/: walk every file there
(function all(dir) { for (const n of readdirSync(join(root, dir))) { const p = join(dir, n); if (statSync(join(root, p)).isDirectory()) all(p); else if (/\.m?js$/.test(n)) walk(p); } })('src');
let vendorCount = 0;
for (const f of seen) if (f.startsWith('vendor/')) { mkdirSync(dirname(join(out, f)), { recursive: true }); cpSync(join(root, f), join(out, f)); vendorCount++; }
for (const lic of ['vendor/three/LICENSE', 'vendor/three-mesh-bvh.LICENSE']) if (existsSync(join(root, lic))) cpSync(join(root, lic), join(out, lic));
// wasm / worker side files next to vendor modules that load them by URL
for (const f of Array.from(seen)) if (f.startsWith('vendor/')) for (const m of readFileSync(join(root, f), 'utf8').matchAll(/['"`]([^'"`\s]+\.(?:wasm|worker\.js))['"`]/g)) {
  const side = relative(root, resolve(dirname(join(root, f)), m[1]));
  if (existsSync(join(root, side))) { mkdirSync(dirname(join(out, side)), { recursive: true }); cpSync(join(root, side), join(out, side)); }
}

// 3. manifest check
if (existsSync(join(root, 'assets/manifest.json'))) {
  const files = ['assets/manifest.json'];
  const main = JSON.parse(readFileSync(join(root, 'assets/manifest.json'), 'utf8'));
  for (const f of main.fragments || []) if (existsSync(join(root, 'assets', f))) files.push('assets/' + f);
  for (const mf of files) {
    const m = JSON.parse(readFileSync(join(root, mf), 'utf8'));
    for (const kind of ['textures', 'models', 'hdri', 'audio']) for (const [k, d] of Object.entries(m[kind] || {})) {
      for (const key of ['src', 'bg']) if (d[key] && !existsSync(join(root, 'assets', d[key]))) problems.push(`${mf}: ${kind}.${k}.${key} -> ${d[key]} is missing`);
    }
  }
}

// 4. summary
let bytes = 0, count = 0; const byExt = {};
(function size(dir) { for (const n of readdirSync(dir)) { const p = join(dir, n); const s = statSync(p); if (s.isDirectory()) size(p); else { bytes += s.size; count++; const e = extname(n) || n; byExt[e] = (byExt[e] || 0) + s.size; } } })(out);
writeFileSync(join(out, 'build.json'), JSON.stringify({ name: 'zero-hour', built: new Date().toISOString(), files: count, bytes }, null, 1));
const mb = (b) => (b / 1048576).toFixed(1) + ' MB';
console.log(`dist: ${count} files, ${mb(bytes)} (vendor modules: ${vendorCount})`);
console.log(Object.entries(byExt).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([e, b]) => `${e} ${mb(b)}`).join('  '));
if (problems.length) { console.log('\nPROBLEMS:\n' + problems.join('\n')); if (check) process.exit(1); }
