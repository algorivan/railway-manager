"""Convenience Blender entrypoint for rendering sprites only (wraps build_assets.py --render-only)."""

import os
import sys

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

if "--" not in sys.argv:
    sys.argv.extend(["--", "--all", "--render-only"])
elif "--render-only" not in sys.argv:
    sys.argv.append("--render-only")

import build_assets  # noqa: E402

if __name__ == "__main__":
    build_assets.main()
