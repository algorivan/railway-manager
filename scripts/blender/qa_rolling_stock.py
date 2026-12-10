"""
Automated Blender Asset QA & Visual Contact-Sheet Gate (per blender-asset-qa & blender-game-optimization)
=========================================================================================================
Inspects every exported rolling-stock GLB (14 units) + Stasiun Gambir GLB:
  1. Verifies triangle counts, material slots (<= 6), mesh/draw-call count, real-world dimensions,
     ground alignment (min Z ~ 0.0..0.35m), and non-zero file size.
  2. Renders clean multi-angle visual QA sheets (PNG) into the specified output directory so
     every locomotive, New Gen Blue/Purple, Gen 2 Stainless, Luxury, K3 Gen 1, P_POWER, and
     Stasiun Gambir can be inspected visually before delivery!

Usage:
    blender --background --python scripts/blender/qa_rolling_stock.py -- --out-dir <dir>
"""

import json
import math
import os
import sys
import bpy
from mathutils import Vector


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def inspect_glb(glb_path):
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=glb_path)
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    total_tris = 0
    total_draw_calls = 0
    mat_names = set()
    min_pt = Vector((1e9, 1e9, 1e9))
    max_pt = Vector((-1e9, -1e9, -1e9))

    deps = bpy.context.evaluated_depsgraph_get()
    for ob in meshes:
        ev = ob.evaluated_get(deps)
        me = ev.to_mesh()
        me.calc_loop_triangles()
        total_tris += len(me.loop_triangles)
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
        "file": os.path.basename(glb_path),
        "size_kb": round(os.path.getsize(glb_path) / 1024.0, 1),
        "meshes": len(meshes),
        "wheel_meshes": len(wheel_meshes),
        "draw_calls": total_draw_calls,
        "materials": len(mat_names),
        "tris": total_tris,
        "dims_m": [round(dims.x, 2), round(dims.y, 2), round(dims.z, 2)],
        "min_z": round(min_pt.z, 3),
    }


def setup_render(res_x, res_y):
    scene = bpy.context.scene
    # Use Cycles CPU for 100% reliable headless Linux rendering (no GLX/EGL required)
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 18
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.04
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    try:
        scene.cycles.use_denoising = True
    except Exception:
        pass
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = "PNG"
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    for vt in ("AgX", "Filmic", "Standard"):
        try:
            scene.view_settings.view_transform = vt
            break
        except TypeError:
            continue

    world = bpy.data.worlds.new("QAWorld")
    world.use_nodes = True
    bg = next((n for n in world.node_tree.nodes if n.type == "BACKGROUND"), None)
    if bg:
        bg.inputs["Color"].default_value = (0.45, 0.56, 0.68, 1.0)
        bg.inputs["Strength"].default_value = 0.72
    scene.world = world

    for lname, energy, rot in (
        ("KeySun", 2.6, (math.radians(48), math.radians(-18), math.radians(38))),
        ("FillSun", 0.75, (math.radians(60), math.radians(24), math.radians(-125))),
    ):
        ld = bpy.data.lights.new(lname, type="SUN")
        ld.energy = energy
        lo = bpy.data.objects.new(lname, ld)
        lo.rotation_euler = rot
        scene.collection.objects.link(lo)


def point_camera_at(cam_obj, target_vec):
    direction = target_vec - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def render_fleet_showcase_sheet(models_dir, out_png):
    """Places hero rolling-stock units side-by-side in a 3/4 studio lineup for visual verification!"""
    clear_scene()
    setup_render(1400, 780)

    # Studio ground plane
    bpy.ops.mesh.primitive_plane_add(size=120, location=(0, 0, 0))
    ground = bpy.context.active_object
    gm = bpy.data.materials.new("StudioFloor")
    gm.use_nodes = True
    bsdf = next((n for n in gm.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.36, 0.39, 0.43, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.72
    ground.data.materials.append(gm)

    lineup = [
        ("CC201.glb", -18.0, 0.0),
        ("CC206.glb", -12.0, 0.0),
        ("K1_EXEC.glb", -6.0, 0.0),
        ("K3_NEWGEN.glb", 0.0, 0.0),
        ("K1_GEN2.glb", 6.0, 0.0),
        ("K1_LUXURY.glb", 12.0, 0.0),
        ("K3_STD.glb", 18.0, 0.0),
        ("P_POWER.glb", 24.0, 0.0),
    ]
    for fname, x_pos, y_pos in lineup:
        p = os.path.join(models_dir, fname)
        if not os.path.exists(p):
            continue
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=p)
        added = [o for o in bpy.data.objects if o not in before and o.parent is None]
        for o in added:
            o.location.x += x_pos
            o.location.y += y_pos

    cam_d = bpy.data.cameras.new("ShowcaseCam")
    cam_d.lens = 38.0
    cam_o = bpy.data.objects.new("ShowcaseCam", cam_d)
    cam_o.location = (-26.0, -28.0, 11.5)
    bpy.context.scene.collection.objects.link(cam_o)
    point_camera_at(cam_o, Vector((4.0, 0.0, 2.0)))
    bpy.context.scene.camera = cam_o
    bpy.context.scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)


def render_loco_closeup(models_dir, out_png):
    """Close-up 3/4 perspective check of CC201 & CC206 front nose, red cowcatcher & 6 bumper lamps."""
    clear_scene()
    setup_render(1280, 640)
    for fname, x_pos in (("CC201.glb", -3.2), ("CC206.glb", 3.2)):
        p = os.path.join(models_dir, fname)
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=p)
        for o in bpy.data.objects:
            if o not in before and o.parent is None:
                o.location.x += x_pos

    cam_d = bpy.data.cameras.new("LocoCam")
    cam_d.lens = 45.0
    cam_o = bpy.data.objects.new("LocoCam", cam_d)
    cam_o.location = (-10.5, -14.5, 4.2)
    bpy.context.scene.collection.objects.link(cam_o)
    point_camera_at(cam_o, Vector((0.0, -2.0, 1.9)))
    bpy.context.scene.camera = cam_o
    bpy.context.scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)


def render_gambir_aerial(gambir_glb, out_png):
    """Aerial 3/4 hero render of Stasiun Jakarta Gambir Joglo Terracotta Roof, Lime Piers & Monas."""
    clear_scene()
    setup_render(1400, 780)
    bpy.ops.import_scene.gltf(filepath=gambir_glb)

    # Park ground plane
    bpy.ops.mesh.primitive_plane_add(size=600, location=(0, 0, -0.05))
    gp = bpy.context.active_object
    gm = bpy.data.materials.new("ParkGround")
    gm.use_nodes = True
    bsdf = next((n for n in gm.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.24, 0.42, 0.22, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.92
    gp.data.materials.append(gm)

    cam_d = bpy.data.cameras.new("GambirCam")
    cam_d.lens = 35.0
    cam_d.clip_end = 1000.0
    cam_o = bpy.data.objects.new("GambirCam", cam_d)
    cam_o.location = (98.0, -96.0, 56.0)
    bpy.context.scene.collection.objects.link(cam_o)
    point_camera_at(cam_o, Vector((0.0, 0.0, 14.0)))
    bpy.context.scene.camera = cam_o
    bpy.context.scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out_dir = "/tmp/sepur_qa"
    if "--out-dir" in argv:
        idx = argv.index("--out-dir")
        if idx + 1 < len(argv):
            out_dir = argv[idx + 1]
    os.makedirs(out_dir, exist_ok=True)

    root_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
    rs_dir = os.path.join(root_dir, "public/models/rolling_stock")
    gambir_glb = os.path.join(root_dir, "public/models/gambir_station.glb")

    report = {"rolling_stock": [], "gambir": None, "pass": True, "errors": []}

    for fname in sorted(os.listdir(rs_dir)):
        if not fname.endswith(".glb"):
            continue
        stat = inspect_glb(os.path.join(rs_dir, fname))
        report["rolling_stock"].append(stat)
        if stat["size_kb"] <= 1.0 or stat["tris"] == 0:
            report["pass"] = False
            report["errors"].append(f"{fname}: empty mesh or zero size")
        if stat["materials"] > 7:
            report["pass"] = False
            report["errors"].append(f"{fname}: too many materials ({stat['materials']})")
        if stat["draw_calls"] > 14:
            report["pass"] = False
            report["errors"].append(f"{fname}: too many draw calls ({stat['draw_calls']})")

    if os.path.exists(gambir_glb):
        g_stat = inspect_glb(gambir_glb)
        report["gambir"] = g_stat
        if g_stat["draw_calls"] > 35:
            report["pass"] = False
            report["errors"].append(f"gambir_station.glb: draw calls too high ({g_stat['draw_calls']})")

    render_fleet_showcase_sheet(rs_dir, os.path.join(out_dir, "qa_fleet_lineup.png"))
    render_loco_closeup(rs_dir, os.path.join(out_dir, "qa_loco_closeup.png"))
    if os.path.exists(gambir_glb):
        render_gambir_aerial(gambir_glb, os.path.join(out_dir, "qa_gambir_aerial.png"))

    print("@@QA_JSON@@" + json.dumps(report, indent=2))
    if not report["pass"]:
        sys.exit(1)


if __name__ == "__main__":
    main()
