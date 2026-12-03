#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC_DIR="$ROOT_DIR/src"
DIST_DIR="$ROOT_DIR/dist"
TWINE_LIBRARY="$HOME/Documents/Twine/Stories"
TWEEGO_BIN="${TWEEGO_BIN:-$HOME/.local/bin/tweego}"

mkdir -p "$DIST_DIR" "$TWINE_LIBRARY"

build_one() {
  local src_file="$1"
  local out_name="$2"
  "$TWEEGO_BIN" -f harlowe-3 -o "$DIST_DIR/$out_name" "$src_file"
  cp "$DIST_DIR/$out_name" "$TWINE_LIBRARY/$out_name"
  echo "Compiled & synced: $out_name"
}

pull_one() {
  local out_name="$1"
  local src_file="$2"
  if [[ -f "$TWINE_LIBRARY/$out_name" ]]; then
    "$TWEEGO_BIN" -d -o "$src_file" "$TWINE_LIBRARY/$out_name"
    echo "Pulled from Twine Library -> $(basename "$src_file")"
  else
    echo "Skip (not found in $TWINE_LIBRARY): $out_name"
  fi
}

cmd="${1:-build}"
case "$cmd" in
  build)
    build_one "$SRC_DIR/sepur-tutorial-flow.twee" "Sepur Simulator - Tutorial & Narrative Flow.html"
    build_one "$SRC_DIR/sepur-gamedev-roadmap-flow.twee" "Sepur Simulator - Game Dev & Career Flowchart.html"
    build_one "$SRC_DIR/sepur-new-player-tutorial-dialogue.twee" "Sepur Simulator - New Player Multi-Dialogue Tutorial.html"
    build_one "$SRC_DIR/sepur-scenarios-ops-finance.twee" "Sepur Simulator - Skenario 11-25 (Operasional & Keuangan).html"
    build_one "$SRC_DIR/sepur-scenarios-hr-network.twee" "Sepur Simulator - Skenario 26-37 (SDM & Ekspansi Jaringan).html"
    build_one "$SRC_DIR/sepur-scenarios-events-endgame.twee" "Sepur Simulator - Skenario 38-44 (Event Musiman & Endgame).html"
    ;;
  pull)
    pull_one "Sepur Simulator - Tutorial & Narrative Flow.html" "$SRC_DIR/sepur-tutorial-flow.twee"
    pull_one "Sepur Simulator - Game Dev & Career Flowchart.html" "$SRC_DIR/sepur-gamedev-roadmap-flow.twee"
    pull_one "Sepur Simulator - New Player Multi-Dialogue Tutorial.html" "$SRC_DIR/sepur-new-player-tutorial-dialogue.twee"
    pull_one "Sepur Simulator - Skenario 11-25 (Operasional & Keuangan).html" "$SRC_DIR/sepur-scenarios-ops-finance.twee"
    pull_one "Sepur Simulator - Skenario 26-37 (SDM & Ekspansi Jaringan).html" "$SRC_DIR/sepur-scenarios-hr-network.twee"
    pull_one "Sepur Simulator - Skenario 38-44 (Event Musiman & Endgame).html" "$SRC_DIR/sepur-scenarios-events-endgame.twee"
    ;;
  *)
    echo "Usage: $0 [build|pull]" >&2
    exit 1
    ;;
esac
