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

High-poly master ("ultra" graphics mode, `public/models/rolling_stock/ultra/`):
    ... build_assets.py -- --vehicle K1_EXEC --export-only --bake
Builds the master, bakes its relief and occlusion with Cycles (GPU when there is one, e.g. the
Colab notebook), and derives LOD0, LOD1 and LOD2 from the same builders plus the baked maps.
"""

import json
import os
import sys
import bmesh
import bpy

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from components.materials import build_vehicle_materials, load_material_presets
from bake_master import AO_SAMPLES, bake_side_maps, merge_bake, select_device
from components.mesh_utils import clear_scene, set_ultra
from components.studio import (
    render_three_quarter_preview,
    render_top_down_sprite,
    render_uniform_ortho_side,
    setup_studio_environment,
)
from components.wheelsets import RAIL_TOP_Z
from livery_generator import generate_vehicle_livery_assets
from vehicles import build_vehicle


def _drop_slivers():
    """Splits faces of more than four corners here, so that slivers along straight edges can be removed."""
    for mesh in {ob.data for ob in bpy.context.scene.objects if ob.type == "MESH"}:
        many = [face.index for face in mesh.polygons if len(face.vertices) > 4]
        if not many:
            continue
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bm.faces.ensure_lookup_table()
        bmesh.ops.triangulate(bm, faces=[bm.faces[i] for i in many])
        bmesh.ops.delete(bm, geom=[face for face in bm.faces if face.calc_area() < 1e-7], context="FACES_ONLY")
        bm.to_mesh(mesh)
        bm.free()


def export_glb(out_path, image_quality=84):
    _drop_slivers()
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
        export_extras=True,  # Door motion data for rollingStockMotion.ts
    )
    if "export_image_quality" in bpy.ops.export_scene.gltf.get_rna_type().properties:
        kwargs["export_image_quality"] = image_quality
    bpy.ops.export_scene.gltf(**kwargs)
    return os.path.getsize(out_path) / 1024.0


def build_master(spec, svg_dir, presets, out_path, ao_samples):
    """Exports the ultra GLB and returns its size with the maps that the lighter files need."""
    set_ultra(True)
    try:
        clear_scene()
        device = select_device()
        livery = generate_vehicle_livery_assets(spec, svg_dir, tex_width=2048, tex_height=1024)
        mats = build_vehicle_materials(spec, livery, presets, lod_level=0)
        build_vehicle(spec, mats, lod_level=0)
        vid = spec["id"]
        prefixes = ("Body_", "Door", "Glass_", "Decal_", "Vestibule_")
        sources = [o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith(prefixes)]
        half_l, side_x, base_z, body_h = livery_projection(spec)
        bake = bake_side_maps(sources, half_l, side_x, base_z, body_h, ao_samples)
        # Same model again, now with the baked occlusion on its own livery
        clear_scene()
        master_maps = merge_bake(livery, bake, with_normal=False)
        mats = build_vehicle_materials(spec, master_maps, presets, lod_level=0)
        build_vehicle(spec, mats, lod_level=0)
        kb = export_glb(out_path, image_quality=86)
        tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == "MESH" for p in o.data.polygons)
        print(f"[V2 MASTER] {vid:15s} -> {tris} tris, {kb:.1f}KB raw, baked on {device}")
        return kb, bake
    finally:
        set_ultra(False)


def livery_projection(spec):
    """Extent of the side elevation painted on the livery atlas, as used by the vehicle builders."""
    if spec["kind"] == "loco" and not spec.get("emuStyle"):
        return float(spec["lengthMeters"]) / 2.0, float(spec["widthMeters"]) / 2.0, RAIL_TOP_Z + 1.18, 2.34
    return float(spec["carbodyLengthMeters"]) / 2.0, float(spec["widthMeters"]) / 2.0, RAIL_TOP_Z + 1.15, 2.26


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    selected = []
    i = 0
    quality = "production"
    export_only = False
    render_only = False
    bake = False
    bake_samples = AO_SAMPLES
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
        elif tok == "--bake":
            bake = True
            i += 1
        elif tok == "--bake-samples" and i + 1 < len(argv):
            bake_samples = int(argv[i + 1])
            i += 2
        elif tok == "--all":
            i += 1
        else:
            i += 1
    return {
        "vehicles": selected,
        "quality": quality,
        "export_only": export_only,
        "render_only": render_only,
        "bake": bake,
        "bake_samples": bake_samples,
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
        # Freight wagons and maintenance vehicles have no master; ultra mode shows their LOD0
        if args["bake"] and not args["render_only"] and spec["kind"] in ("coach", "loco"):
            kb, bake = build_master(spec, svg_dir, presets, os.path.join(glb_root, "ultra", f"{vid}.glb"), args["bake_samples"])
            lod_sizes["ultra_kb"] = round(kb, 1)
            livery_lod0 = merge_bake(livery_lod0, bake)
            livery_lod2 = merge_bake(livery_lod2, bake)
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
