"""
Articulated passenger doors for LOD0 and LOD1.

The carbody wall is really cut open behind each leaf, and every group of leaves that moves the
same way is one glTF node. Node extras describe the motion to `rollingStockMotion.ts`:
  - doorSide   : -1 for the Blender -X wall, +1 for the +X wall
  - doorSlideM : signed travel along Blender Y when fully open (sliding leaves)
  - doorSwing  : signed opening angle in radians around the vertical hinge (manual doors)
  - doorVestibule : lit recess behind the doors, only drawn while they are open
LOD2 keeps the doors that are painted on the livery texture.
"""

import math

import bmesh
import bpy

from .coach_trim import add_door_jamb, paint_neutral
from .mesh_utils import (
    apply_dual_side_uv,
    bevel_box,
    cut_doorway,
    cyl_mesh,
    finalize_mesh,
    hollow_rect_window_frame,
    is_ultra,
    link_obj,
    rounded_rect_frame_mesh,
)

LEAF_THICKNESS = 0.030
LEAF_RECESS = 0.030  # Outer leaf face behind the wall face, so sliding leaves pass inside the wall
SWING_ANGLE = 1.35

KRL_DOOR_YS = {
    "commuter_3door_modern": ((-5.80, 0.00, 5.80), (-5.15, 0.35, 5.85)),
    "commuter_2door_airport": ((-7.45, 7.45), (-5.70, 7.35)),
    "commuter_4door_classic": ((-6.90, -2.30, 2.30, 6.90), (-5.75, -1.65, 2.45, 6.55)),
    "commuter_4door_modern": ((-6.90, -2.30, 2.30, 6.90), (-5.75, -1.65, 2.45, 6.55)),
}


def krl_door_ys(spec):
    motor_ys, cab_ys = KRL_DOOR_YS[spec["doorStyle"]]
    return cab_ys if spec["emuStyle"].endswith("_cab") else motor_ys


def get_passenger_doors(spec, body_half_l):
    """Door openings that passengers board through; empty for service, dining and power cars."""
    style = spec.get("doorStyle", "")
    if style in KRL_DOOR_YS:
        airport = style == "commuter_2door_airport"
        return [
            dict(y=y, width=1.32 if airport else 1.38, height=1.88, z=1.05, kind="pair",
                 modern=style != "commuter_4door_classic", window_dy=0.30 if airport else 0.32)
            for y in krl_door_ys(spec)
        ]
    if not spec["id"].startswith(("K1_", "K3_")):
        return []
    end_y = body_half_l - 0.98
    return [_end_door(style, y) for y in (-end_y, end_y)]


def _end_door(style, y):
    if style.startswith("modern_sliding"):
        return dict(y=y, width=1.12, height=1.84, z=1.06, kind="slide")
    return dict(y=y, width=1.04, height=1.80, z=1.04, kind="swing")


def get_service_doors(spec, body_half_l):
    """End doors of dining and power cars. They are modelled, but passengers never use them."""
    if not spec["id"].startswith(("M1_", "MP_", "P_")):
        return []
    end_y = body_half_l - 0.98
    # The power car has a single crew door; the hybrid keeps its engines behind the other end
    ends = {"P_POWER": (-end_y,), "MP_DINING_POWER": (-end_y,)}.get(spec["id"], (-end_y, end_y))
    return [_end_door(spec.get("doorStyle", ""), y) for y in ends]


def _leaf_mesh(name, width, height, y_center, z_center, body_half_l, body_h, mat):
    """Flat leaf whose UVs continue the livery painted on the wall it closes."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= LEAF_THICKNESS
        v.co.y *= width
        v.co.z *= height
    if is_ultra():
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.008, segments=2, affect="EDGES", clamp_overlap=True)
    apply_dual_side_uv(bm, -body_half_l, body_half_l, -z_center, body_h - z_center, y_offset=y_center)
    return finalize_mesh(name, bm, mat)


def _vestibule_mesh(name, y0, y1, z0, z1, x_out, x_in, mat_wall, mat_floor):
    """Open box seen through the doorway: floor, side walls, ceiling and back wall face inward."""
    bm = bmesh.new()
    c = {
        (a, b, d): bm.verts.new((x, y, z))
        for a, x in enumerate((x_out, x_in))
        for b, y in enumerate((y0, y1))
        for d, z in enumerate((z0, z1))
    }
    quads = {
        "floor": ((0, 0, 0), (0, 1, 0), (1, 1, 0), (1, 0, 0)),
        "ceiling": ((0, 0, 1), (0, 1, 1), (1, 1, 1), (1, 0, 1)),
        "front": ((0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)),
        "rear": ((0, 1, 0), (1, 1, 0), (1, 1, 1), (0, 1, 1)),
        "back": ((1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1)),
    }
    from mathutils import Vector

    center = Vector(((x_out + x_in) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    for key, corners in quads.items():
        face = bm.faces.new([c[k] for k in corners])
        face.normal_update()
        if face.normal.dot(center - face.calc_center_median()) < 0:
            face.normal_flip()
        face.material_index = 1 if key == "floor" else 0
    uv = bm.loops.layers.uv.verify()
    for face in bm.faces:
        for loop in face.loops:
            loop[uv].uv = (0.5, 0.5)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat_wall)
    mesh.materials.append(mat_floor)
    return mesh


def _add_leaf_furniture(prefix, side, x_face, y, base_z, door, leaf_sign, mats, objs, lod_level):
    """Window, seal and handle that travel with a leaf."""
    kind = door["kind"]
    if kind == "pair":
        modern = door["modern"]
        win_w, win_h, win_z = (0.42, 0.86, 1.44) if modern else (0.40, 0.78, 1.44)
        win_y = y - leaf_sign * (door["width"] / 4.0) + leaf_sign * door["window_dy"]
    elif kind == "slide":
        win_w, win_h, win_z, win_y = 0.46, 0.72, 1.40, y
    else:
        win_w, win_h, win_z, win_y = 0.46, 0.64, 1.42, y
    glass = mats["glass_opaque"]
    radius = 0.06 if kind != "swing" else 0.035
    corner = 2 if lod_level == 0 else 1
    if lod_level == 0:
        seal = rounded_rect_frame_mesh(f"{prefix}_SealM", 0.010, win_w + 0.036, win_h + 0.036, radius + 0.012, mats["mech_steel"], segs_corner=corner)
        link_obj(f"{prefix}_Seal", seal, (x_face + side * 0.003, win_y, base_z + win_z), static_list=objs)
    pane = rounded_rect_frame_mesh(f"{prefix}_PaneM", 0.010, win_w, win_h, radius, glass, segs_corner=corner)
    link_obj(f"{prefix}_Pane", pane, (x_face + side * 0.006, win_y, base_z + win_z), static_list=objs)
    if lod_level != 0:
        return
    if kind == "pair":
        # Rubber nose where the two leaves meet
        nose = bevel_box(f"{prefix}_NoseM", 0.034, 0.024, door["height"] - 0.03, mats["rubber"], 0.0)
        link_obj(f"{prefix}_Nose", nose, (x_face - side * 0.013, y - leaf_sign * (door["width"] / 4.0 - 0.012), base_z + door["z"]), static_list=objs)
    elif kind == "swing":
        lever = cyl_mesh(f"{prefix}_LeverM", 0.012, 0.12, mats["mech_steel"], 6, "Z")
        link_obj(f"{prefix}_Lever", lever, (x_face + side * 0.018, y - leaf_sign * (door["width"] / 2.0 - 0.16), base_z + 0.92), static_list=objs)


def add_articulated_doors(spec, asm, shell_obj, body_half_l, car_w, base_z, body_h, mats, lod_level=0):
    """Cuts the doorways into `shell_obj` and adds the moving leaves. Returns False when it has none."""
    doors = get_passenger_doors(spec, body_half_l)
    if not doors or lod_level >= 2:
        return False
    side_x = car_w / 2.0
    is_krl = doors[0]["kind"] == "pair"
    vestibule = asm.add_mover("Vestibule", (0.0, 0.0, base_z), {"doorVestibule": 1})
    for side in (-1.0, 1.0):
        tag = "L" if side < 0 else "R"
        x_face = side * (side_x - LEAF_RECESS)
        slide_groups = {}
        for idx, door in enumerate(doors):
            half_w, half_h = door["width"] / 2.0, door["height"] / 2.0
            y, zc = door["y"], door["z"]
            cut_doorway(shell_obj.data, side, side_x, y - half_w + 0.02, y + half_w - 0.02, zc - half_h + 0.02, zc + half_h - 0.02)
            link_obj(
                f"Vest_{tag}_{idx}",
                _vestibule_mesh(
                    f"VestM_{tag}_{idx}", y - half_w - 0.01, y + half_w + 0.01, base_z + zc - half_h, base_z + zc + half_h,
                    side * (side_x - LEAF_RECESS - LEAF_THICKNESS - 0.006), side * (0.05 if is_krl else 0.10),
                    mats["int_vestibule"], mats["int_floor"],
                ),
                static_list=vestibule,
            )
            if door["kind"] == "pair":
                leaves = [(-1.0, y - half_w / 2.0, half_w), (1.0, y + half_w / 2.0, half_w)]
            else:
                # Single leaves retract towards mid-car; manual ones hinge on that edge
                leaves = [(-math.copysign(1.0, y), y, door["width"])]
            for sign, leaf_y, leaf_w in leaves:
                prefix = f"Leaf_{tag}_{idx}_{int(sign)}"
                if door["kind"] == "swing":
                    hinge = (x_face - side * LEAF_THICKNESS / 2.0, leaf_y + sign * leaf_w / 2.0, base_z + zc)
                    objs = asm.add_mover(
                        f"Door_{tag}_{idx}", hinge, {"doorSide": side, "doorSwing": side * sign * SWING_ANGLE}
                    )
                else:
                    travel = sign * (leaf_w - 0.06)
                    objs = slide_groups.get(sign)
                    if objs is None:
                        objs = slide_groups[sign] = asm.add_mover(
                            f"Door_{tag}_{'F' if sign < 0 else 'A'}", (0.0, 0.0, base_z), {"doorSide": side, "doorSlideM": travel}
                        )
                mesh = _leaf_mesh(f"{prefix}M", leaf_w, door["height"], leaf_y, zc, body_half_l, body_h, mats["livery"])
                link_obj(prefix, mesh, (x_face - side * LEAF_THICKNESS / 2.0, leaf_y, base_z + zc), static_list=objs)
                _add_leaf_furniture(prefix, side, x_face, leaf_y, base_z, door, sign, mats, objs, lod_level)
            add_door_jamb(f"Jamb_{tag}_{idx}", side, side_x, y, base_z + zc, door["width"], door["height"], mats, asm.bucket("doors"))
    return True


def add_service_doors(spec, asm, shell_obj, body_half_l, car_w, base_z, body_h, mats, lod_level=0):
    """Recessed doors that stay closed."""
    if lod_level >= 2:
        return
    side_x, bucket = car_w / 2.0, asm.bucket("doors")
    for side in (-1.0, 1.0):
        x_face = side * (side_x - LEAF_RECESS)
        for idx, door in enumerate(get_service_doors(spec, body_half_l)):
            half_w, half_h, y, zc = door["width"] / 2.0, door["height"] / 2.0, door["y"], door["z"]
            cut_doorway(shell_obj.data, side, side_x, y - half_w + 0.02, y + half_w - 0.02, zc - half_h + 0.02, zc + half_h - 0.02)
            prefix = f"Service_{'L' if side < 0 else 'R'}_{idx}"
            mesh = _leaf_mesh(f"{prefix}M", door["width"], door["height"], y, zc, body_half_l, body_h, mats["livery"])
            link_obj(prefix, mesh, (x_face - side * LEAF_THICKNESS / 2.0, y, base_z + zc), static_list=bucket)
            _add_leaf_furniture(prefix, side, x_face, y, base_z, door, 1.0, mats, bucket, lod_level)
            add_door_jamb(f"{prefix}_Jamb", side, side_x, y, base_z + zc, door["width"], door["height"], mats, bucket)


def add_loco_cab_door(name, side, x, y, z, body_half_l, base_z, body_h, mats, bucket, lod_level=0):
    """Cab side door in the body livery with a window, seal and handle. It does not open."""
    width, height = 0.66, 1.62
    leaf = _leaf_mesh(f"{name}M", width, height, y, z - base_z, body_half_l, body_h, mats["livery"])
    link_obj(name, leaf, (side * x, y, z), static_list=bucket)
    x_face = side * (x + LEAF_THICKNESS / 2.0)
    if lod_level >= 2:
        return
    corner = 2 if lod_level == 0 else 1
    pane = rounded_rect_frame_mesh(f"{name}_PaneM", 0.012, 0.42, 0.52, 0.05, mats["glass_opaque"], segs_corner=corner)
    link_obj(f"{name}_Pane", pane, (x_face + side * 0.004, y, z + 0.46), static_list=bucket)
    add_door_jamb(f"{name}_Jamb", side, x + LEAF_THICKNESS / 2.0 + 0.012, y, z, width, height, mats, bucket)
    frames = []
    if is_ultra():
        frames.append(("Seal", 0.456, 0.556, z + 0.46, mats["mech_steel"]))
    for frame_name, w, h, zc, mat in frames:
        frame = hollow_rect_window_frame(f"{name}_{frame_name}M", 0.022, w, h, 0.032, mat)
        link_obj(f"{name}_{frame_name}", frame, (x_face + side * 0.006, y, zc), static_list=bucket)
    if is_ultra():
        lever = bevel_box(f"{name}_LeverM", 0.03, 0.14, 0.03, mats["mech_steel"], 0.004)
        link_obj(f"{name}_Lever", lever, (x_face + side * 0.015, y + 0.20, z - 0.02), static_list=bucket)
        for dz in (-0.62, 0.0, 0.62):
            hinge = cyl_mesh(f"{name}_HingeM", 0.018, 0.12, mats["mech_steel"], 12, "Z")
            link_obj(f"{name}_Hinge_{int(dz * 100)}", hinge, (x_face + side * 0.012, y - width / 2.0, z + dz), static_list=bucket)
