#!/usr/bin/env bash
# Builds station models on a Google Colab GPU runtime and zips them for download.
# Usage in a notebook cell, from the repository root:
#   !bash scripts/blender/stations/colab_build.sh malang     (several names are fine)
# SAMPLES and SIZE set the quality of the baked shading.
set -euo pipefail
cd "$(dirname "$0")/../../.."
PY=/content/blender/bin/python
if ! "$PY" -c 'import bpy' 2>/dev/null; then
  apt-get -qq update >/dev/null
  apt-get -qq install -y libxrender1 libxi6 libxkbcommon0 libsm6 libxfixes3 libxxf86vm1 libgl1 libegl1 >/dev/null
  pip install -q uv
  uv venv -q --python 3.13 /content/blender
  uv pip install -q --python "$PY" bpy==5.3.1 numpy
fi
OUT=/content/stations.zip
rm -f "$OUT"
for name in "$@"; do
  "$PY" -c 'import bpy, runpy, sys; sys.argv = sys.argv[1:]; runpy.run_path(sys.argv[0], run_name="__main__")' \
    "scripts/blender/stations/$name.py" -- --samples "${SAMPLES:-256}" --size "${SIZE:-2048}" | grep '^\[STATION'
  zip -q -j "$OUT" "public/models/stations/$name.glb"
done
ls -l "$OUT"
