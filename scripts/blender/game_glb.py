"""Exports an embedded GLB and packs its geometry for Three.js."""

import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import bpy


def export_game_glb(out_path):
    output = Path(out_path)
    cli = Path(__file__).resolve().parents[2] / "node_modules" / "gltfpack" / "cli.js"
    if not cli.is_file():
        raise RuntimeError("Install the project's dependencies before exporting Blender assets.")

    with TemporaryDirectory(dir=output.parent) as directory:
        raw = Path(directory) / "raw.glb"
        packed = Path(directory) / output.name
        bpy.ops.export_scene.gltf(
            filepath=str(raw),
            export_format="GLB",
            export_yup=True,
            export_materials="EXPORT",
            export_normals=True,
            export_extras=True,
            export_image_format="WEBP",
            export_image_quality=85,
        )
        # Keeps the wheel pivots, runtime material names, and the Gambir shell dimensions.
        subprocess.run(
            ["node", str(cli), "-i", str(raw), "-o", str(packed), "-cc", "-kn", "-km", "-ke", "-noq"],
            check=True,
        )
        os.replace(packed, output)
