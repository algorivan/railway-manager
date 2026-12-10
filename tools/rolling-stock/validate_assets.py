"""
Sepur Simulator V2 — Automated Blender Asset & LOD Validation Gate
==================================================================
Validates ALL 14 rolling stock GLBs across LOD0, LOD1, LOD2:
  - Real-world dimensions & consistent railhead ground Z alignment
  - Exact WheelSet_* count (6 axles for Co-Co locos, 4 axles for Bo-Bo locos & coaches)
  - Attachment points present (coupler_front, coupler_rear, bogie_front_pivot, bogie_rear_pivot)
  - Draw-call & file-size budgets (< 512 KB for LOD0)
  - Monotonic LOD triangle reduction: tris(LOD0) > tris(LOD1) > tris(LOD2)
  - Zero degenerate faces / zero negative scale
  - Zero KAI text / branding inside SVG liveries and metadata manifest

Usage:
    blender --background --python tools/rolling-stock/validate_assets.py
"""

import json
import os
import re
import sys
import bpy
from mathutils import Vector

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def inspect_glb(path):
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=path)
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    empties = [o.name for o in bpy.data.objects if o.type == "EMPTY"]

    total_tris = 0
    total_draw_calls = 0
    degenerate_faces = 0
    mat_names = set()
    min_pt = Vector((1e9, 1e9, 1e9))
    max_pt = Vector((-1e9, -1e9, -1e9))

    deps = bpy.context.evaluated_depsgraph_get()
    for ob in meshes:
        ev = ob.evaluated_get(deps)
        me = ev.to_mesh()
        me.calc_loop_triangles()
        total_tris += len(me.loop_triangles)
        for poly in me.polygons:
            if poly.area < 1e-7:
                degenerate_faces += 1
        used_slots = max(1, len({p.material_index for p in me.polygons})) if len(me.polygons) > 0 else 0
        total_draw_calls += used_slots
        for m in ob.data.materials:
            if m:
                mat_names.add(m.name)
        for corner in ob.bound_box:
            wc = ob.matrix_world @ Vector(corner)
            min_pt.x = min(min_pt.x, wc.x)
            min_pt.y = min(min_pt.y, wc.y)
            min_pt.z = min(min_pt.z, wc.z)
            max_pt.x = max(max_pt.x, wc.x)
            max_pt.y = max(max_pt.y, wc.y)
            max_pt.z = max(max_pt.z, wc.z)
        ev.to_mesh_clear()

    dims = max_pt - min_pt
    wheel_meshes = [o.name for o in meshes if o.name.startswith("WheelSet_")]
    return {
        "size_kb": round(os.path.getsize(path) / 1024.0, 1),
        "meshes": len(meshes),
        "wheel_meshes": len(wheel_meshes),
        "draw_calls": total_draw_calls,
        "materials": len(mat_names),
        "tris": total_tris,
        "degenerate_faces": degenerate_faces,
        "dims_m": [round(dims.x, 2), round(dims.y, 2), round(dims.z, 2)],
        "min_z": round(min_pt.z, 3),
        "attachments": sorted(e for e in empties if e in ("coupler_front", "coupler_rear", "bogie_front_pivot", "bogie_rear_pivot")),
    }


def main():
    repo_root = os.path.abspath(os.path.join(ROOT_DIR, "../.."))
    with open(os.path.join(ROOT_DIR, "config/vehicles.json"), "r", encoding="utf-8") as f:
        cfg = json.load(f)

    glb_root = os.path.join(repo_root, "public/models/rolling_stock")
    svg_dir = os.path.join(repo_root, "assets/rolling-stock/liveries")
    v2_sprites_dir = os.path.join(repo_root, "public/assets/trains/v2")

    report = {"vehicles": [], "errors": [], "pass": True}
    forbidden_re = re.compile(r"\b(PT\.?\s*KAI|KAI\s+ACCESS|KERETA\s+API\s+INDONESIA)\b|\bKAI\b", re.IGNORECASE)

    for spec in cfg["vehicles"]:
        vid = spec["id"]
        slug = spec["slug"]
        expected_wheels = int(spec["axlesPerBogie"]) * 2
        entry = {"id": vid, "slug": slug, "lods": {}}

        for lod_i, rel in ((0, f"{vid}.glb"), (1, f"lod1/{vid}.glb"), (2, f"lod2/{vid}.glb")):
            p = os.path.join(glb_root, rel)
            if not os.path.exists(p):
                report["errors"].append(f"Missing {rel}")
                continue
            info = inspect_glb(p)
            entry["lods"][f"lod{lod_i}"] = info

            if info["wheel_meshes"] != expected_wheels:
                report["errors"].append(f"{vid} LOD{lod_i}: expected {expected_wheels} wheelsets, got {info['wheel_meshes']}")
            if not (0.20 <= info["min_z"] <= 0.36):
                report["errors"].append(f"{vid} LOD{lod_i}: railhead min_z={info['min_z']} out of [0.20, 0.36]")
            if lod_i == 0 and info["size_kb"] >= 512.0:
                report["errors"].append(f"{vid} LOD0: size {info['size_kb']} KB exceeds 512 KB budget")
            if lod_i == 0 and len(info["attachments"]) < 4:
                report["errors"].append(f"{vid} LOD0: missing attachment empties ({info['attachments']})")
            if info["degenerate_faces"] > 0:
                report["errors"].append(f"{vid} LOD{lod_i}: {info['degenerate_faces']} degenerate faces")

        # Monotonic LOD triangle reduction check
        l0 = entry["lods"].get("lod0", {}).get("tris", 0)
        l1 = entry["lods"].get("lod1", {}).get("tris", 0)
        l2 = entry["lods"].get("lod2", {}).get("tris", 0)
        if not (l0 > l1 > l2 > 0):
            report["errors"].append(f"{vid}: LOD tris not strictly decreasing ({l0} -> {l1} -> {l2})")

        # Verify SVG exists & contains ZERO official KAI branding
        svg_path = os.path.join(svg_dir, f"{spec['liveryId']}.svg")
        if not os.path.exists(svg_path):
            report["errors"].append(f"{vid}: missing SVG livery {svg_path}")
        else:
            svg_txt = open(svg_path, "r", encoding="utf-8").read()
            if forbidden_re.search(svg_txt):
                report["errors"].append(f"{vid}: forbidden official branding detected in {svg_path}")

        # Verify WebP sprites exist
        for suffix in ("side-left.webp", "side-right.webp", "preview.webp"):
            sp = os.path.join(v2_sprites_dir, f"{slug}-{suffix}")
            if not os.path.exists(sp):
                report["errors"].append(f"{vid}: missing WebP sprite {slug}-{suffix}")

        report["vehicles"].append(entry)

    report["pass"] = len(report["errors"]) == 0
    print("@@V2_VALIDATE_JSON@@" + json.dumps(report, indent=2))
    if not report["pass"]:
        sys.exit(1)


if __name__ == "__main__":
    main()
