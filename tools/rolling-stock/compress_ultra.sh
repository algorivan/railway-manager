#!/usr/bin/env bash
# Meshopt-compresses the ultra GLBs in place (about 4 MB to 0.6 MB). Files already compressed are skipped.
# Positions and UVs stay floating point, so node pivots and the livery atlas are untouched.
set -euo pipefail
cd "$(dirname "$0")/../../public/models/rolling_stock/ultra"
[ $# -eq 0 ] && set -- $(ls -- *.glb | sed 's/\.glb$//')
for id in "$@"; do
  [ -f "$id.glb" ] || continue
  grep -aq meshopt_compression "$id.glb" && continue
  npx --yes gltfpack@1.3.0 -i "$id.glb" -o "$id.tmp.glb" -cc -ce ext -vpf -vtf -kn -ke -km >/dev/null
  mv "$id.tmp.glb" "$id.glb"
  echo "[ULTRA] $id $(( $(stat -c %s "$id.glb") / 1024 )) KB"
done
