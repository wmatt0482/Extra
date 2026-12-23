#!/usr/bin/env bash
# Publishes zero-hour/dist to the Cloudflare Worker in this folder.
#   CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... bash tools/deploy/deploy.sh [https://<worker>.<subdomain>.workers.dev]
# Needs: node, npx (wrangler is fetched on demand), curl. The token needs "Workers Scripts: Edit".
# On any ordinary static host you do not need this script at all: upload the contents of dist/ as they are.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; root="$(cd "$here/../.." && pwd)"
[ -n "${SKIP_BUILD:-}" ] || node "$root/tools/build.mjs" --check
key="$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')"
ver="v$(date -u +%Y%m%d%H%M%S)"
echo "== deploying the worker"
out="$(cd "$here" && npx --yes wrangler@4 deploy --var "DEPLOY_KEY:$key" 2>&1)" || { echo "$out"; exit 1; }
base="${1:-$(echo "$out" | grep -o 'https://[a-z0-9.-]*workers\.dev' | head -1)}"
[ -n "$base" ] || { echo "$out"; echo "could not find the worker URL; pass it as the first argument"; exit 1; }
echo "== uploading dist as $ver to $base"
mime() { case "${1##*.}" in
  html) echo 'text/html; charset=utf-8';; js|mjs) echo 'text/javascript; charset=utf-8';; css) echo 'text/css; charset=utf-8';;
  json) echo 'application/json; charset=utf-8';; svg) echo 'image/svg+xml';; webp) echo 'image/webp';; png) echo 'image/png';;
  jpg|jpeg) echo 'image/jpeg';; glb) echo 'model/gltf-binary';; hdr) echo 'application/octet-stream';; woff2) echo 'font/woff2';;
  ogg) echo 'audio/ogg';; mp3) echo 'audio/mpeg';; wav) echo 'audio/wav';; wasm) echo 'application/wasm';; txt|md) echo 'text/plain; charset=utf-8';;
  *) echo 'application/octet-stream';; esac; }
export -f mime; export base key ver
put() {
  local f="$1" rel="/${1#./}" etag type
  etag="$(sha1sum "$f" | cut -c1-20)"; type="$(mime "$f")"
  for try in 1 2 3 4; do
    code="$(curl -s -o /dev/null -w '%{http_code}' -m 180 -X PUT -H "x-deploy-key: $key" -H 'content-type: application/octet-stream' --data-binary "@$f" \
      --url-query "ver=$ver" --url-query "path=$rel" --url-query "type=$type" --url-query "etag=$etag" "$base/__deploy/file")" || code=000
    [ "$code" = 200 ] && return 0; sleep $((try * 2))
  done
  echo "FAILED $rel ($code)" >&2; return 1
}
export -f put
sleep 3
(cd "$root/dist" && find . -type f -print0 | xargs -0 -P 6 -I{} bash -c 'put "$@"' _ {})
echo "== committing"
curl -s -m 60 -X POST -H "x-deploy-key: $key" "$base/__deploy/commit?ver=$ver"; echo
curl -s -m 60 -H "x-deploy-key: $key" "$base/__deploy/status"; echo
echo "== live checks"
for p in / /play.html /src/main.js /assets/manifest.json; do printf '%s %s\n' "$(curl -s -o /dev/null -w '%{http_code} %{size_download}' -m 60 "$base$p")" "$p"; done
# byte-for-byte check of the five largest files and five picked at random
bad=0
for f in $( (cd "$root/dist" && find . -type f -printf '%s %p\n' | sort -rn | head -5 | cut -d' ' -f2-; find . -type f | shuf -n 5) ); do
  want="$(sha1sum "$root/dist/$f" | cut -d' ' -f1)"; got="$(curl -s -m 180 "$base/${f#./}?v=$ver" | sha1sum | cut -d' ' -f1)"
  [ "$want" = "$got" ] || { echo "MISMATCH ${f#.}"; bad=1; }
done
[ "$bad" = 0 ] && echo "content check: 10 files identical to the build" || { echo "content check FAILED"; exit 1; }
echo "Live: $base/"
