"""
Sepur Simulator V2 — Deterministic Blender Rolling Stock Pipeline CLI
=====================================================================
Generates SVG vector liveries, 2x-SSAA PBR BaseColor + ORM + Normal textures,
multi-LOD GLB runtime binaries (LOD0 / LOD1 / LOD2), uniform pixels-per-meter
orthographic side sprites (left + right), 3/4 catalog perspective previews, and
programmatic sprite alignment metadata!

Usage:
    blender --background --python tools/rolling-stock/build_assets.py -- --all
    blender --background --python tools/rolling-stock/build_assets.py -- --vehicle CC201 --vehicle K3_STD --vehicle K1_EXEC
    blender --background --python tools/rolling-stock/build_assets.py -- --all --export-only
    blender --background --python tools/rolling-stock/build_assets.py -- --all --quality production
"""

import json
import os
import sys
import bpy

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from components.materials import build_vehicle_materials, load_material_presets
from components.mesh_utils import clear_scene
from components.studio import (
    render_three_quarter_preview,
    render_top_down_sprite,
    render_uniform_ortho_side,
    setup_studio_environment,
)
from livery_generator import generate_vehicle_livery_assets
from vehicles import build_vehicle


def export_glb(out_path, image_quality=84):
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    kwargs = dict(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_materials="EXPORT",
        export_normals=True,
        export_tangents=False,
        export_cameras=False,
        export_lights=False,
        export_image_format="WEBP",
    )
    if "export_image_quality" in bpy.ops.export_scene.gltf.get_rna_type().properties:
        kwargs["export_image_quality"] = image_quality
    bpy.ops.export_scene.gltf(**kwargs)
    return os.path.getsize(out_path) / 1024.0


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    selected = []
    i = 0
    quality = "production"
    export_only = False
    render_only = False
    while i < len(argv):
        tok = argv[i]
        if tok == "--vehicle" and i + 1 < len(argv):
            selected.append(argv[i + 1])
            i += 2
        elif tok == "--quality" and i + 1 < len(argv):
            quality = argv[i + 1]
            i += 2
        elif tok == "--export-only":
            export_only = True
            i += 1
        elif tok == "--render-only":
            render_only = True
            i += 1
        elif tok == "--all":
            i += 1
        else:
            i += 1
    return {
        "vehicles": selected,
        "quality": quality,
        "export_only": export_only,
        "render_only": render_only,
    }


def main():
    args = parse_args()
    repo_root = os.path.abspath(os.path.join(ROOT_DIR, "../.."))
    config_dir = os.path.join(ROOT_DIR, "config")
    with open(os.path.join(config_dir, "vehicles.json"), "r", encoding="utf-8") as f:
        cfg = json.load(f)
    presets = load_material_presets(config_dir)

    svg_dir = os.path.join(repo_root, "assets/rolling-stock/liveries")
    glb_root = os.path.join(repo_root, "public/models/rolling_stock")
    raw_render_dir = os.path.join(repo_root, "assets/rolling-stock/renders")
    legacy_sprite_dir = os.path.join(repo_root, "public/assets/trains")
    os.makedirs(svg_dir, exist_ok=True)
    os.makedirs(glb_root, exist_ok=True)
    os.makedirs(raw_render_dir, exist_ok=True)
    os.makedirs(legacy_sprite_dir, exist_ok=True)

    vehicles = cfg["vehicles"]
    if args["vehicles"]:
        want = {v.lower() for v in args["vehicles"]}
        vehicles = [v for v in vehicles if v["id"].lower() in want or v["slug"].lower() in want]

    sprite_cfg = cfg["spriteConfig"]
    meta_records = {}

    for spec in vehicles:
        vid = spec["id"]
        slug = spec["slug"]

        # Generate deterministic SVG vector livery + 3 PBR maps (BaseColor, ORM, Normal)
        # Runtime LOD0 texture: 1024x512 (crisp dual-side + under 512KB GLB budget!)
        livery_lod0 = generate_vehicle_livery_assets(spec, svg_dir, tex_width=1024, tex_height=512)
        livery_lod2 = generate_vehicle_livery_assets(spec, svg_dir, tex_width=512, tex_height=256)

        # 1. Build & Export LOD0 (Master Runtime GLB), LOD1 (Mid), LOD2 (Distant)
        lod_sizes = {}
        if not args["render_only"]:
            for lod_level, out_sub, liv, q in (
                (0, f"{vid}.glb", livery_lod0, 78),
                (1, os.path.join("lod1", f"{vid}.glb"), livery_lod0, 74),
                (2, os.path.join("lod2", f"{vid}.glb"), livery_lod2, 70),
            ):
                clear_scene()
                mats = build_vehicle_materials(spec, liv, presets, lod_level=lod_level)
                build_vehicle(spec, mats, lod_level=lod_level)
                kb = export_glb(os.path.join(glb_root, out_sub), image_quality=q)
                lod_sizes[f"lod{lod_level}_kb"] = round(kb, 1)
            print(
                f"[V2 GLB] {vid:15s} -> LOD0:{lod_sizes['lod0_kb']:5.1f}KB  "
                f"LOD1:{lod_sizes['lod1_kb']:5.1f}KB  LOD2:{lod_sizes['lod2_kb']:5.1f}KB"
            )

        # 2. Render Studio Sprites from LOD0 Master Scene (side-left, side-right, 3/4 preview)
        if not args["export_only"]:
            clear_scene()
            mats = build_vehicle_materials(spec, livery_lod0, presets, lod_level=0)
            build_vehicle(spec, mats, lod_level=0)
            setup_studio_environment(quality=args["quality"])

            v_render_dir = os.path.join(raw_render_dir, slug)
            os.makedirs(v_render_dir, exist_ok=True)
            left_png = os.path.join(v_render_dir, "side-left.png")
            right_png = os.path.join(v_render_dir, "side-right.png")
            prev_png = os.path.join(v_render_dir, "preview-front.png")

            meta_left = render_uniform_ortho_side(spec, sprite_cfg, "left", left_png)
            meta_right = render_uniform_ortho_side(spec, sprite_cfg, "right", right_png)
            render_three_quarter_preview(spec, sprite_cfg, prev_png)
            if spec.get("topSpritePng"):
                top_png = os.path.join(v_render_dir, "top.png")
                render_top_down_sprite(spec, top_png)

            record = {
                "vehicleId": vid,
                "slug": slug,
                "kind": spec["kind"],
                "code": spec["code"],
                "assetVersion": 2,
                "modelPaths": {
                    "lod0": f"models/rolling_stock/{vid}.glb",
                    "lod1": f"models/rolling_stock/lod1/{vid}.glb",
                    "lod2": f"models/rolling_stock/lod2/{vid}.glb",
                },
                "sprites": {
                    "left": f"/assets/trains/v2/{slug}-side-left.webp",
                    "right": f"/assets/trains/v2/{slug}-side-right.webp",
                    "preview": f"/assets/trains/v2/{slug}-preview.webp",
                    "legacyPng": f"/assets/trains/{spec['legacySpritePng']}",
                },
                "dimensions": {
                    "lengthMeters": spec["lengthMeters"],
                    "carbodyLengthMeters": spec["carbodyLengthMeters"],
                    "widthMeters": spec["widthMeters"],
                    "heightMeters": spec["heightMeters"],
                    "bogiePivotOffsetMeters": spec["bogiePivotOffsetMeters"],
                },
                "spriteMetadata": {
                    "left": meta_left,
                    "right": meta_right,
                },
                "sizesKb": lod_sizes,
            }
            with open(os.path.join(v_render_dir, "metadata.json"), "w", encoding="utf-8") as mf:
                json.dump(record, mf, indent=2)
            meta_records[vid] = record
            print(
                f"[V2 RENDER] {vid:15s} -> left/right {meta_left['widthPx']}x{meta_left['heightPx']}px "
                f"(rail={meta_left['railBaselinePx']}px) + 3/4 preview"
            )

    print(f"[V2 PIPELINE] Processed {len(vehicles)} vehicle(s) cleanly.")


if __name__ == "__main__":
    main()
