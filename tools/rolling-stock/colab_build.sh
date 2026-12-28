#!/usr/bin/env bash
# Builds rolling stock on a Google Colab GPU runtime: high-poly master, bake, LOD0 to LOD2, zip.
# Usage in a notebook cell, from the repository root:
#   !bash tools/rolling-stock/colab_build.sh K1_EXEC CC206     (no ids = every vehicle)
set -euo pipefail
cd "$(dirname "$0")/../.."
PY=/content/blender/bin/python
if ! "$PY" -c 'import bpy' 2>/dev/null; then
  apt-get -qq update >/dev/null
  apt-get -qq install -y libxrender1 libxi6 libxkbcommon0 libsm6 libxfixes3 libxxf86vm1 libgl1 libegl1 >/dev/null
  pip install -q uv
  uv venv -q --python 3.13 /content/blender
  uv pip install -q --python "$PY" bpy==5.3.1
fi
run() {
  "$PY" -c 'import bpy, runpy, sys; s = sys.argv[1]; sys.argv = [s, "--", *sys.argv[2:]]; runpy.run_path(s, run_name="__main__")' "$@"
}
ARGS=()
for id in "$@"; do ARGS+=(--vehicle "$id"); done
[ ${#ARGS[@]} -eq 0 ] && ARGS=(--all)
run tools/rolling-stock/build_assets.py "${ARGS[@]}" --export-only --bake | grep '^\[V2'
# Pictures in /content/preview: of the named vehicles, or of PREVIEW="ID ID" when that is set
for id in ${PREVIEW-$@}; do
  run tools/rolling-stock/preview_modes.py "$id" /content/preview >/dev/null 2>&1
done
bash tools/rolling-stock/compress_ultra.sh "$@"

OUT=/content/rolling_stock.zip
rm -f "$OUT"
cd public/models/rolling_stock
if [ $# -eq 0 ]; then
  zip -q -r "$OUT" .
else
  for id in "$@"; do zip -q "$OUT" "$id.glb" "lod1/$id.glb" "lod2/$id.glb" "ultra/$id.glb"; done
fi
ls -l "$OUT"
