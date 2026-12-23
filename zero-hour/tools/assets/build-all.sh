#!/usr/bin/env bash
# Rebuild everything the ASSETS stream ships under assets/{textures,models,hdri,fonts}, assets/manifest.json,
# assets/attribution.json and assets/ATTRIBUTION.md. Sources are downloaded once into the cache.
#
# One-time setup, outside the repository (node 20+, unzip):
#   mkdir -p /tmp/zh-asset-tools && cd /tmp/zh-asset-tools && npm init -y >/dev/null && npm install \
#     sharp@0.35 @gltf-transform/core@4.5 @gltf-transform/extensions@4.5 @gltf-transform/functions@4.5 meshoptimizer@1.3 \
#     @fontsource/saira-condensed @fontsource/barlow @fontsource/jetbrains-mono
#
# Environment:
#   ZH_ASSET_TOOLS   directory of that npm install            (default /tmp/zh-asset-tools)
#   ZH_ASSET_CACHE   download cache, about 1.5 GB when full   (default /tmp/zh-asset-cache)
#   ZH_PLAYWRIGHT    a playwright package directory, only for the optional contact sheets at the end
#
# Each step can be run alone; most take --only a,b and --force. Steps keep what is already built.
#   config/materials.json   ground, wall and special materials: source set, tile size, surface, grading
#   config/models.json      Poly Haven props: source id, node filter, triangle budget, texture size, collide, tags
#   config/hdri.json        the three skies
# Sources: ambientCG and Poly Haven (CC0), Fontsource (OFL-1.1). Nothing else is downloaded.
set -euo pipefail
cd "$(dirname "$0")"

node build-textures.mjs "$@"          # PBR sets -> assets/textures/<name>_{color,normal,arm}.webp
node build-facades.mjs                # six facade sheets with emission maps
node build-decals.mjs                 # decals with alpha (photo sets and generated ones)
node build-special.mjs                # hazard stripes, water normal, dirty glass
node build-hdri.mjs                   # dusk / night / dawn: 1K .hdr and 4K WebP background
node build-models.mjs                 # Poly Haven props -> assets/models/*.glb
node build-generated-models.mjs       # pallet, cone, lockers, cable spool, trees (needs the textures above)
node build-fonts.mjs                  # woff2 + fonts.css
node build-manifest.mjs               # assets/manifest.json, attribution.json, ATTRIBUTION.md
node verify.mjs                       # every path exists, every texture decodes, every GLB loads

if [ -n "${ZH_PLAYWRIGHT:-}" ]; then
  out="${ZH_ASSET_CACHE:-/tmp/zh-asset-cache}/preview"; mkdir -p "$out"
  node render-preview.mjs "$out/models.jpg" "kind=models&cols=10&tile=150"
  node render-preview.mjs "$out/materials.jpg" "kind=materials&cols=11&tile=136"
fi
