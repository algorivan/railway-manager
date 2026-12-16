"""
Sepur Simulator — Indonesian Non-KRL Rolling Stock Multi-View Studio & Batch Exporter
=====================================================================================
For each selected vehicle (or `--batch <group>` / `--vol02` / `--vehicle <ID>`):
  1. Generates editable unbranded SVG vector livery + PBR BaseColor/ORM/Normal maps.
  2. Builds editable Blender scene with clean collections (`01_Carbody`..`11_WorkEquipment`),
     studio lighting, and all 11 pre-configured technical cameras, and saves:
       `assets/rolling-stock/catalog/<slug>/<slug>.blend`
  3. Exports multi-LOD runtime GLB files with toggleable semantic mesh names on LOD0/LOD1:
       `public/models/rolling_stock/<ID>.glb` (< 512 KB)
       `public/models/rolling_stock/lod1/<ID>.glb` (< 300 KB)
       `public/models/rolling_stock/lod2/<ID>.glb` (< 200 KB)
  4. Renders ALL 11 multi-view PNGs (transparent RGBA) at uniform physical scale:
       A: samping_kiri, samping_kanan (also synced to runtime game side sprites!)
       B: ujung_a, ujung_b
       C: atas
       D: bawah
       E: perspektif_34_atas (also synced to runtime 3/4 preview!), perspektif_34_bawah
       F: closeup_bogie, closeup_pintu, closeup_jendela_interior
  5. Runs inline GLB validation and writes per-variant `metadata.json`!

Usage:
    blender --background --python tools/rolling-stock/render_multiview.py -- --vehicle K3_STD
    blender --background --python tools/rolling-stock/render_multiview.py -- --group penumpang_lama
    blender --background --python tools/rolling-stock/render_multiview.py -- --vol02
"""

import json
import math
import os
import sys
import bpy
from mathutils import Vector

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from components.couplers import COUPLER_HEIGHT_Z
from components.materials import build_vehicle_materials, load_material_presets
from components.mesh_utils import clear_scene
from components.studio import setup_studio_environment
from components.wheelsets import RAIL_TOP_Z, WHEEL_R
from livery_generator import generate_vehicle_livery_assets
from vehicles import build_vehicle


def _export_glb(out_path, image_quality=76):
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
    return round(os.path.getsize(out_path) / 1024.0, 1)


def _add_cam(col, name, cam_type, loc, target=None, rot=None, ortho_scale=None, lens=60.0):
    cam_d = bpy.data.cameras.new(name)
    cam_d.type = cam_type
    if cam_type == "ORTHO":
        cam_d.sensor_fit = "HORIZONTAL"
        cam_d.ortho_scale = ortho_scale
    else:
        cam_d.lens = lens
    cam_d.clip_start = 0.05
    cam_d.clip_end = 250.0
    cam_o = bpy.data.objects.new(name, cam_d)
    cam_o.location = loc
    if target is not None:
        cam_o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    elif rot is not None:
        cam_o.rotation_euler = rot
    col.objects.link(cam_o)
    return cam_o


def _setup_multiview_cameras(spec, sprite_cfg):
    """Creates all 11 labeled technical cameras inside a dedicated `Studio_Cameras` collection."""
    cam_col = bpy.data.collections.new("Studio_Cameras")
    bpy.context.scene.collection.children.link(cam_col)

    len_m = float(spec["lengthMeters"])
    half_l = len_m / 2.0
    car_w = float(spec["widthMeters"])
    car_h = float(spec["heightMeters"])
    bogie_y = float(spec["bogiePivotOffsetMeters"])
    center_z = float(sprite_cfg["orthoCenterZ"])
    margin_m = float(sprite_cfg["marginMetersEachEnd"])
    span_y = len_m + 2.0 * margin_m

    cams = {}
    # A. Samping Kiri (-X faces camera at -X looking +X -> vehicle front -Y is on image RIGHT;
    #    wait: keep consistent with existing studio.py convention:
    #    side-left camera at +X looking -X -> front (-Y) is on LEFT; side-right camera at -X looking +X -> front (-Y) is on RIGHT!)
    cams["samping_kiri"] = _add_cam(
        cam_col, "Cam_Samping_Kiri", "ORTHO",
        (24.0, 0.0, center_z),
        rot=(math.radians(90.0), 0.0, math.radians(90.0)),
        ortho_scale=span_y,
    )
    cams["samping_kanan"] = _add_cam(
        cam_col, "Cam_Samping_Kanan", "ORTHO",
        (-24.0, 0.0, center_z),
        rot=(math.radians(90.0), 0.0, math.radians(-90.0)),
        ortho_scale=span_y,
    )

    # B. Ujung A (Front -Y) & Ujung B (Rear +Y)
    end_scale = max(4.6, car_w + 1.8)
    cams["ujung_a"] = _add_cam(
        cam_col, "Cam_Ujung_A", "ORTHO",
        (0.0, -24.0, center_z - 0.1),
        rot=(math.radians(90.0), 0.0, 0.0),
        ortho_scale=end_scale,
    )
    cams["ujung_b"] = _add_cam(
        cam_col, "Cam_Ujung_B", "ORTHO",
        (0.0, 24.0, center_z - 0.1),
        rot=(math.radians(90.0), 0.0, math.radians(180.0)),
        ortho_scale=end_scale,
    )

    # C. Atas Ortografis (Top-down, front -Y on image LEFT/RIGHT consistently)
    cams["atas"] = _add_cam(
        cam_col, "Cam_Atas", "ORTHO",
        (0.0, 0.0, 24.0),
        rot=(0.0, 0.0, math.radians(-90.0)),
        ortho_scale=span_y,
    )

    # D. Bawah Ortografis (Bottom-up showing bogies, wheelsets & underframe!)
    cams["bawah"] = _add_cam(
        cam_col, "Cam_Bawah", "ORTHO",
        (0.0, 0.0, -20.0),
        rot=(math.radians(180.0), 0.0, math.radians(-90.0)),
        ortho_scale=span_y,
    )

    # E. Perspektif 3/4 Atas & 3/4 Bawah (crisp architectural framing ~82% fill!)
    dist_top = len_m * 1.32 + 6.4
    azim = math.radians(31.0)
    elev_top = math.radians(11.5)
    cams["perspektif_34_atas"] = _add_cam(
        cam_col, "Cam_34_Atas", "PERSP",
        (dist_top * math.cos(elev_top) * math.cos(azim), -dist_top * math.cos(elev_top) * math.sin(azim), 2.0 + dist_top * math.sin(elev_top)),
        target=(0.0, 0.0, 2.0),
        lens=62.0,
    )
    dist_low = len_m * 1.26 + 5.8
    elev_low = math.radians(-6.0)
    cams["perspektif_34_bawah"] = _add_cam(
        cam_col, "Cam_34_Bawah", "PERSP",
        (-dist_low * math.cos(elev_low) * math.cos(azim), -dist_low * math.cos(elev_low) * math.sin(azim), 1.55 + dist_low * math.sin(elev_low)),
        target=(0.0, 0.0, 1.75),
        lens=58.0,
    )

    # F. Close-up Bogie, Close-up Pintu, Close-up Jendela & Interior di Balik Kaca
    cams["closeup_bogie"] = _add_cam(
        cam_col, "Cam_Closeup_Bogie", "PERSP",
        (-4.9, -bogie_y - 1.35, RAIL_TOP_Z + 1.05),
        target=(0.0, -bogie_y, RAIL_TOP_Z + WHEEL_R + 0.15),
        lens=65.0,
    )

    # Door close-up target adjusted per vehicle type
    door_y = -half_l + 1.15
    if spec["id"] in ("NR_RESCUE", "KRD_PENOLONG"):
        door_y = 0.2 if spec["id"] == "NR_RESCUE" else -1.9
    elif spec["id"] == "M1_SSNG":
        door_y = 2.0
    elif spec["kind"] == "loco":
        door_y = 1.95 if spec["id"] == "BB303" else (-1.15 if spec["id"] == "BB304" else -(half_l - 3.65))
    elif spec["id"] == "MTT_TAMPER":
        door_y = -half_l + 3.0
    elif spec["id"] == "PBR_BALLAST":
        door_y = -1.6
    cams["closeup_pintu"] = _add_cam(
        cam_col, "Cam_Closeup_Pintu", "PERSP",
        (-4.6, door_y - 0.85, RAIL_TOP_Z + 2.25),
        target=(-car_w * 0.42, door_y, RAIL_TOP_Z + 2.05),
        lens=62.0,
    )

    # Window & Interior Seats behind glass (or tamping tines / plow work closeup for MTT/PBR)
    win_y = -1.8
    win_z = RAIL_TOP_Z + 2.55
    if spec["id"] == "P_POWER" or spec["id"] == "P_SSNG":
        win_y = -1.5
    elif spec["id"] == "MP_DINING_POWER":
        win_y = -4.6
    elif spec["id"] == "M1_DINING" or spec["id"] == "M1_SSNG":
        win_y = -3.8
    elif spec["id"] == "NR_RESCUE":
        win_y = -5.2
    elif spec["id"] == "KRD_PENOLONG":
        win_y = 4.3
    elif spec["id"] == "MTT_TAMPER":
        win_y = 0.0
        win_z = RAIL_TOP_Z + 1.65
    elif spec["id"] == "PBR_BALLAST":
        win_y = -half_l + 1.4
        win_z = RAIL_TOP_Z + 1.45
    elif spec["kind"] == "loco":
        win_y = door_y
        win_z = RAIL_TOP_Z + 2.75

    cams["closeup_jendela_interior"] = _add_cam(
        cam_col, "Cam_Closeup_Jendela_Interior", "PERSP",
        (-4.35, win_y - 1.45, win_z + 0.32),
        target=(0.0, win_y + 0.25, win_z - 0.12),
        lens=68.0,
    )
    return cams


def _add_under_bounce_light(light_col):
    """Adds a gentle upward fill sun light ONLY when rendering `bawah` so underframe/bogies are crisp!"""
    ld = bpy.data.lights.new("Studio_UnderFill", type="SUN")
    ld.energy = 1.6
    ld.angle = math.radians(32.0)
    ld.color = (0.96, 0.98, 1.0)
    lo = bpy.data.objects.new("Studio_UnderFill", ld)
    lo.rotation_euler = (math.radians(158.0), math.radians(12.0), math.radians(-25.0))
    light_col.objects.link(lo)
    return lo


def _render_view(cam_obj, res_x, res_y, out_path):
    scene = bpy.context.scene
    scene.render.resolution_x = res_x + (res_x % 2)
    scene.render.resolution_y = res_y + (res_y % 2)
    scene.camera = cam_obj
    scene.render.filepath = out_path
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    bpy.ops.render.render(write_still=True)


def _validate_glb(path, spec):
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=path)
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    empties = [o.name for o in bpy.data.objects if o.type == "EMPTY"]

    total_tris = 0
    total_draw_calls = 0
    degenerate_faces = 0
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
    wheel_meshes = sorted(o.name for o in meshes if o.name.startswith("WheelSet_"))
    expected_wheels = int(spec["axlesPerBogie"]) * 2
    size_kb = round(os.path.getsize(path) / 1024.0, 1)
    attachments = sorted(e for e in empties if e in ("coupler_front", "coupler_rear", "bogie_front_pivot", "bogie_rear_pivot"))
    mesh_names = sorted(o.name for o in meshes)

    errors = []
    if len(wheel_meshes) != expected_wheels:
        errors.append(f"Expected {expected_wheels} wheelsets, got {len(wheel_meshes)}")
    if not (0.20 <= min_pt.z <= 0.36):
        errors.append(f"min_z={min_pt.z:.3f} outside railhead range [0.20, 0.36]")
    if size_kb >= 512.0:
        errors.append(f"LOD0 GLB {size_kb} KB exceeds 512 KB budget")
    if len(attachments) < 4:
        errors.append(f"Missing attachment empties: {attachments}")
    if degenerate_faces > 0:
        errors.append(f"{degenerate_faces} degenerate faces")

    return {
        "pass": len(errors) == 0,
        "errors": errors,
        "sizeKb": size_kb,
        "triangles": total_tris,
        "drawCalls": total_draw_calls,
        "meshCount": len(meshes),
        "wheelsetCount": len(wheel_meshes),
        "degenerateFaces": degenerate_faces,
        "measuredDimsM": [round(dims.x, 2), round(dims.y, 2), round(dims.z, 2)],
        "minZ": round(min_pt.z, 3),
        "attachments": attachments,
        "meshNames": mesh_names,
    }


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    vehicles = []
    groups = []
    vol02 = False
    quality = "production"
    skip_multiview = False
    i = 0
    while i < len(argv):
        tok = argv[i]
        if tok == "--vehicle" and i + 1 < len(argv):
            vehicles.append(argv[i + 1])
            i += 2
        elif tok == "--group" and i + 1 < len(argv):
            groups.append(argv[i + 1])
            i += 2
        elif tok == "--vol02":
            vol02 = True
            i += 1
        elif tok == "--quality" and i + 1 < len(argv):
            quality = argv[i + 1]
            i += 2
        elif tok == "--skip-multiview":
            skip_multiview = True
            i += 1
        else:
            i += 1
    return {
        "vehicles": vehicles,
        "groups": groups,
        "vol02": vol02,
        "quality": quality,
        "skip_multiview": skip_multiview,
    }


def main():
    args = parse_args()
    repo_root = os.path.abspath(os.path.join(ROOT_DIR, "../.."))
    config_dir = os.path.join(ROOT_DIR, "config")
    with open(os.path.join(config_dir, "vehicles.json"), "r", encoding="utf-8") as f:
        cfg = json.load(f)
    presets = load_material_presets(config_dir)
    sprite_cfg = cfg["spriteConfig"]

    svg_dir = os.path.join(repo_root, "assets/rolling-stock/liveries")
    glb_root = os.path.join(repo_root, "public/models/rolling_stock")
    raw_render_dir = os.path.join(repo_root, "assets/rolling-stock/renders")
    catalog_root = os.path.join(repo_root, "assets/rolling-stock/catalog")

    targets = cfg["vehicles"]
    if args["vehicles"]:
        want = {v.lower() for v in args["vehicles"]}
        targets = [v for v in targets if v["id"].lower() in want or v["slug"].lower() in want]
    elif args["groups"]:
        gset = {g.lower() for g in args["groups"]}
        targets = [v for v in targets if (v.get("catalogGroup") or "").lower() in gset]
    elif args["vol02"]:
        targets = [v for v in targets if v.get("plateNo")]

    targets = sorted(targets, key=lambda v: (v.get("plateNo", 999), v["id"]))
    print(f"[VOL02 PIPELINE] Processing {len(targets)} variant(s): {[v['id'] for v in targets]}")

    for spec in targets:
        vid = spec["id"]
        slug = spec["slug"]
        cat_dir = os.path.join(catalog_root, slug)
        views_dir = os.path.join(cat_dir, "views")
        v_render_dir = os.path.join(raw_render_dir, slug)
        os.makedirs(views_dir, exist_ok=True)
        os.makedirs(v_render_dir, exist_ok=True)

        # 1. Deterministic unbranded SVG livery + PBR maps
        livery_lod0 = generate_vehicle_livery_assets(spec, svg_dir, tex_width=1024, tex_height=512)
        livery_lod2 = generate_vehicle_livery_assets(spec, svg_dir, tex_width=512, tex_height=256)

        # 2. Export LOD0 (semantic toggleable meshes), LOD1, LOD2 GLBs
        lod_sizes = {}
        for lod_level, out_sub, liv, q in (
            (0, f"{vid}.glb", livery_lod0, 74),
            (1, os.path.join("lod1", f"{vid}.glb"), livery_lod2, 68),
            (2, os.path.join("lod2", f"{vid}.glb"), livery_lod2, 64),
        ):
            clear_scene()
            mats = build_vehicle_materials(spec, liv, presets, lod_level=lod_level)
            build_vehicle(spec, mats, lod_level=lod_level, keep_editable=False)
            lod_sizes[f"lod{lod_level}_kb"] = _export_glb(os.path.join(glb_root, out_sub), image_quality=q)

        # 3. Build editable master `.blend` scene (organized collections + studio lights + 11 technical cameras!)
        clear_scene()
        mats = build_vehicle_materials(spec, livery_lod0, presets, lod_level=0)
        asm = build_vehicle(spec, mats, lod_level=0, keep_editable=True)

        light_col = bpy.data.collections.new("Studio_Lights")
        bpy.context.scene.collection.children.link(light_col)
        studio_lights = setup_studio_environment(quality=args["quality"])
        bpy.context.scene.cycles.transparent_max_bounces = 3
        bpy.context.scene.cycles.diffuse_bounces = 1
        bpy.context.scene.cycles.glossy_bounces = 1
        if hasattr(bpy.context.scene.cycles, "use_light_tree"):
            bpy.context.scene.cycles.use_light_tree = False
        if bpy.context.scene.world and hasattr(bpy.context.scene.world, "cycles"):
            bpy.context.scene.world.cycles.sampling_method = "NONE"
        bpy.context.scene.cycles.samples = 12 if args["quality"] == "production" else 8
        for lo in studio_lights:
            light_col.objects.link(lo)
            if lo.name in bpy.context.scene.collection.objects:
                bpy.context.scene.collection.objects.unlink(lo)

        cams = _setup_multiview_cameras(spec, sprite_cfg)
        bpy.context.scene.camera = cams["perspektif_34_atas"]

        blend_path = os.path.join(cat_dir, f"{slug}.blend")
        bpy.ops.wm.save_as_mainfile(filepath=blend_path)

        # Join by semantic category AFTER saving editable .blend -> ~4x faster Cycles BVH sync!
        if hasattr(asm, "join_by_category"):
            joined = asm.join_by_category(lod_level=0)
            if isinstance(joined, dict) and "glass" in joined:
                joined["glass"].visible_shadow = False

        # 4. Render Multi-View Technical Set + Sync Runtime Uniform-Scale Sprites
        ppm = float(sprite_cfg["runtimePixelsPerMeter"])
        ortho_h_m = float(sprite_cfg["orthoHeightMeters"])
        center_z = float(sprite_cfg["orthoCenterZ"])
        margin_m = float(sprite_cfg["marginMetersEachEnd"])
        len_m = float(spec["lengthMeters"])
        span_y_m = len_m + 2.0 * margin_m
        side_w = int(round(span_y_m * ppm))
        side_h = int(round(ortho_h_m * ppm))
        side_w += side_w % 2
        side_h += side_h % 2

        # Always render exact runtime sprites (samping_kiri, samping_kanan, perspektif_34_atas)
        _render_view(cams["samping_kiri"], side_w, side_h, os.path.join(v_render_dir, "side-left.png"))
        _render_view(cams["samping_kanan"], side_w, side_h, os.path.join(v_render_dir, "side-right.png"))
        _render_view(
            cams["perspektif_34_atas"],
            int(sprite_cfg["previewWidthPx"]),
            int(sprite_cfg["previewHeightPx"]),
            os.path.join(v_render_dir, "preview-front.png"),
        )

        view_files = {
            "samping_kiri": os.path.join(v_render_dir, "side-left.png"),
            "samping_kanan": os.path.join(v_render_dir, "side-right.png"),
            "perspektif_34_atas": os.path.join(v_render_dir, "preview-front.png"),
        }

        if not args["skip_multiview"]:
            # Fast crisp technical angles for contact sheet & per-angle PNG deliverables
            bpy.context.scene.cycles.samples = 8 if args["quality"] == "production" else 6
            # Copy side & 3/4 top into views/ too (so views/ has all 11 PNGs cleanly)
            import shutil
            shutil.copyfile(os.path.join(v_render_dir, "side-left.png"), os.path.join(views_dir, "samping_kiri.png"))
            shutil.copyfile(os.path.join(v_render_dir, "side-right.png"), os.path.join(views_dir, "samping_kanan.png"))
            shutil.copyfile(os.path.join(v_render_dir, "preview-front.png"), os.path.join(views_dir, "perspektif_34_atas.png"))

            _render_view(cams["ujung_a"], 420, 420, os.path.join(views_dir, "ujung_a.png"))
            _render_view(cams["ujung_b"], 420, 420, os.path.join(views_dir, "ujung_b.png"))
            top_h = max(140, int(round((float(spec["widthMeters"]) + 1.2) * ppm * 0.9)))
            _render_view(cams["atas"], side_w, top_h, os.path.join(views_dir, "atas.png"))

            # Enable bottom fill light cleanly for Bawah & 3/4 Bawah
            under_l = _add_under_bounce_light(light_col)
            _render_view(cams["bawah"], side_w, top_h, os.path.join(views_dir, "bawah.png"))
            _render_view(cams["perspektif_34_bawah"], 640, 400, os.path.join(views_dir, "perspektif_34_bawah.png"))
            bpy.data.objects.remove(under_l, do_unlink=True)

            # Close-ups (Bogie, Pintu, Jendela & Interior!)
            _render_view(cams["closeup_bogie"], 520, 360, os.path.join(views_dir, "closeup_bogie.png"))
            _render_view(cams["closeup_pintu"], 520, 360, os.path.join(views_dir, "closeup_pintu.png"))
            _render_view(cams["closeup_jendela_interior"], 520, 360, os.path.join(views_dir, "closeup_jendela_interior.png"))

            for k in ("samping_kiri", "samping_kanan", "ujung_a", "ujung_b", "atas", "bawah", "perspektif_34_atas", "perspektif_34_bawah", "closeup_bogie", "closeup_pintu", "closeup_jendela_interior"):
                view_files[k] = f"assets/rolling-stock/catalog/{slug}/views/{k}.png"

        # 5. Programmatic sprite metadata for runtime consist builder
        top_z = center_z + (ortho_h_m / 2.0)
        rail_baseline_px = round((top_z - RAIL_TOP_Z) * ppm, 1)
        coupler_y_px = round((top_z - COUPLER_HEIGHT_Z) * ppm, 1)
        front_world_y = -(len_m / 2.0 + 0.18)
        rear_world_y = +(len_m / 2.0 + 0.18)
        meta_left = {
            "widthPx": side_w,
            "heightPx": side_h,
            "pixelsPerMeter": ppm,
            "railBaselinePx": rail_baseline_px,
            "couplerBaselinePx": coupler_y_px,
            "frontCouplerPx": round((front_world_y + span_y_m / 2.0) * ppm, 1),
            "rearCouplerPx": round((rear_world_y + span_y_m / 2.0) * ppm, 1),
        }
        meta_right = {
            "widthPx": side_w,
            "heightPx": side_h,
            "pixelsPerMeter": ppm,
            "railBaselinePx": rail_baseline_px,
            "couplerBaselinePx": coupler_y_px,
            "frontCouplerPx": round((span_y_m / 2.0 - front_world_y) * ppm, 1),
            "rearCouplerPx": round((span_y_m / 2.0 - rear_world_y) * ppm, 1),
        }

        # 6. Automated GLB QA Validation
        qa = _validate_glb(os.path.join(glb_root, f"{vid}.glb"), spec)

        # Write runtime render metadata (consumed by optimize_assets.py)
        runtime_meta = {
            "vehicleId": vid,
            "slug": slug,
            "kind": spec["kind"],
            "code": spec["code"],
            "assetVersion": 2,
            "plateNo": spec.get("plateNo"),
            "catalogGroup": spec.get("catalogGroup"),
            "era": spec.get("era"),
            "serialCode": spec.get("serialCode"),
            "rdNodeId": spec.get("rdNodeId"),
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
            "spriteMetadata": {"left": meta_left, "right": meta_right},
            "sizesKb": lod_sizes,
        }
        with open(os.path.join(v_render_dir, "metadata.json"), "w", encoding="utf-8") as mf:
            json.dump(runtime_meta, mf, indent=2)

        # Write full catalog per-variant metadata.json (type, unit code, era, livery, dimensions, couplers, refs, QA, estimated notes!)
        catalog_meta = {
            "vehicleId": vid,
            "slug": slug,
            "plateNo": spec.get("plateNo"),
            "catalogGroup": spec.get("catalogGroup"),
            "workingLabel": spec.get("workingLabel"),
            "code": spec["code"],
            "displayName": spec["displayName"],
            "referenceUnitCode": spec.get("serialCode"),
            "era": spec.get("era"),
            "liveryDescription": spec.get("liveryDesc"),
            "referencePlateFile": spec.get("referencePlate"),
            "rdNodeId": spec.get("rdNodeId"),
            "sourcedDimensionsMeters": spec.get("sourcedDimensions"),
            "gameDimensionsMeters": runtime_meta["dimensions"],
            "couplingAndPivots": {
                "trackGaugeMeters": 1.067,
                "railTopZMeters": RAIL_TOP_Z,
                "couplerHeightZMeters": COUPLER_HEIGHT_Z,
                "couplerFrontY": round(-(len_m / 2.0 + 0.18), 3),
                "couplerRearY": round(+(len_m / 2.0 + 0.18), 3),
                "bogieFrontPivotY": -float(spec["bogiePivotOffsetMeters"]),
                "bogieRearPivotY": float(spec["bogiePivotOffsetMeters"]),
            },
            "files": {
                "blend": f"assets/rolling-stock/catalog/{slug}/{slug}.blend",
                "glbLod0": f"public/models/rolling_stock/{vid}.glb",
                "glbLod1": f"public/models/rolling_stock/lod1/{vid}.glb",
                "glbLod2": f"public/models/rolling_stock/lod2/{vid}.glb",
                "liverySvg": f"assets/rolling-stock/liveries/{spec['liveryId']}.svg",
                "contactSheet": f"assets/rolling-stock/catalog/{slug}/contact_sheet.png",
                "views": view_files,
            },
            "estimatedPartsNotes": spec.get("estimatedParts", []),
            "glbValidation": qa,
            "lodSizesKb": lod_sizes,
        }
        with open(os.path.join(cat_dir, "metadata.json"), "w", encoding="utf-8") as cf:
            json.dump(catalog_meta, cf, indent=2)

        status = "PASS" if qa["pass"] else f"FAIL ({qa['errors']})"
        print(
            f"[VOL02 #{spec.get('plateNo', 0):02d}] {vid:14s} | GLB {lod_sizes['lod0_kb']:5.1f}/{lod_sizes['lod1_kb']:5.1f}/{lod_sizes['lod2_kb']:5.1f} KB "
            f"| tris={qa['triangles']:5d} | meshes={qa['meshCount']:2d} | {status}"
        )


if __name__ == "__main__":
    main()
