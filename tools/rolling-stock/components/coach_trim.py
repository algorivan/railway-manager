"""
Body-coloured trim of passenger and service coaches: door jambs, side skirts, rounded window
frames, accordion gangway bellows and small wall fittings.

Panel edges are modelled as real steps and narrow gaps. The occlusion bake (`bake_master.py`)
turns them into soft contact shadows, so no black outlines are needed.
"""

import math

import bmesh

from .mesh_utils import (
    apply_box_uv,
    apply_dual_side_uv,
    bevel_box,
    finalize_mesh,
    glass_quad_mesh,
    hollow_rect_window_frame,
    is_ultra,
    link_obj,
    rounded_rect_frame_mesh,
)

FRAME_RADIUS = 0.11


def paint_neutral(mesh):
    """Points the UVs at the plain strip of the livery atlas, which holds the bare body colour."""
    layer = mesh.uv_layers.active.data
    for loop, uv in zip(mesh.loops, layer):
        co = mesh.vertices[loop.vertex_index].co
        # Not a single point: a face without UV area has no tangent for the normal map
        uv.uv = (0.5 + (co.y + co.x) * 0.002, 0.5 + (co.z + co.x) * 0.002)
    return mesh


def add_door_jamb(prefix, side, side_x, y, z, width, height, mats, bucket):
    """Flush return around a doorway, in the colour of the body."""
    mesh = paint_neutral(hollow_rect_window_frame(f"{prefix}M", 0.060, width + 0.034, height + 0.034, 0.020, mats["livery"]))
    link_obj(prefix, mesh, (side * (side_x - 0.028), y, z), static_list=bucket)


def _corner_loop(half_w, half_h, radius, segs):
    pts = []
    for cy, cz, start in ((1, 1, 0.0), (-1, 1, 0.5), (-1, -1, 1.0), (1, -1, 1.5)):
        for i in range(segs + 1):
            a = math.pi * (start + 0.5 * i / segs)
            pts.append((cy * (half_w - radius) + radius * math.cos(a), cz * (half_h - radius) + radius * math.sin(a)))
    return pts


def rounded_window_frame(name, side, depth, width, height, border, mat):
    """Window bezel with rounded corners around an open aperture; the wall hides its back."""
    segs = 6 if is_ultra() else 2
    outer = _corner_loop(width / 2, height / 2, FRAME_RADIUS, segs)
    inner = _corner_loop(width / 2 - border, height / 2 - border, FRAME_RADIUS - 0.02, segs)
    bm = bmesh.new()
    rings = [
        [bm.verts.new((x, y, z)) for y, z in loop]
        for x, loop in ((-side * depth / 2, outer), (side * depth / 2, outer), (side * depth / 2, inner), (-side * depth / 2, inner))
    ]
    if not is_ultra():
        rings = rings[1:]  # The outer rim stands out by one centimetre only
    n = len(outer)
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(n):
            quad = (r0[k], r0[(k + 1) % n], r1[(k + 1) % n], r1[k])
            bm.faces.new(quad if side > 0 else quad[::-1])
    apply_box_uv(bm, uv_scale=0.5)
    return finalize_mesh(name, bm, mat)


# --------------------------------------------------------------------------- skirts


def _skirt_profile(half_l, bogie_y):
    """(y, depth below the floor line) from one end to the other, cut up above both bogies."""
    half = [(half_l - 0.02, 0.24), (bogie_y + 1.48, 0.24), (bogie_y + 1.30, 0.05), (bogie_y - 1.30, 0.05), (bogie_y - 1.62, 0.28)]
    return [(-y, d) for y, d in half] + [(y, d) for y, d in reversed(half)]


def add_side_skirts(spec, body_l, car_w, base_z, mats, bucket):
    """Lower edge of the side walls: deep between the bogies and under the doors."""
    half_l = body_l / 2.0
    x_out = car_w / 2.0 - 0.045
    profile = _skirt_profile(half_l, float(spec["bogiePivotOffsetMeters"]))
    for side in (-1.0, 1.0):
        bm = bmesh.new()
        layers = []
        for x in (side * x_out, side * (x_out - 0.03)):
            top = [bm.verts.new((x, y, 0.0)) for y, _ in profile]
            low = [bm.verts.new((x, y, -d)) for y, d in profile]
            layers.append((top, low))
        (t0, l0), (t1, l1) = layers
        for k in range(len(profile) - 1):
            for quad in ((t0[k], t0[k + 1], l0[k + 1], l0[k]), (t1[k + 1], t1[k], l1[k], l1[k + 1]), (l0[k], l0[k + 1], l1[k + 1], l1[k])):
                bm.faces.new(quad if side < 0 else quad[::-1])
        # The whole depth samples the lowest painted row of the wall. V still has to change a
        # little: triangles without UV area get no tangent and render white
        apply_dual_side_uv(bm, -half_l, half_l, -0.30, 24.0)
        link_obj(f"Skirt_{int(side)}", finalize_mesh(f"SkirtM_{int(side)}", bm, mats["livery"]), (0.0, 0.0, base_z), static_list=bucket)
        for end in (-1.0, 1.0):
            apron = paint_neutral(bevel_box(f"ApronM_{int(side)}_{int(end)}", 0.49, 0.05, 0.24, mats["livery"], 0.0))
            link_obj(f"Apron_{int(side)}_{int(end)}", apron, (side * (x_out - 0.276), end * (half_l - 0.045), base_z - 0.12), static_list=bucket)


def add_door_steps(doors, car_w, base_z, mats, bucket):
    """Small recessed foothold below each door."""
    x = car_w / 2.0 - 0.045
    for side in (-1.0, 1.0):
        for i, door in enumerate(doors):
            frame = bevel_box(f"StepSlotM_{int(side)}_{i}", 0.02, 0.36, 0.13, mats["mech_steel"], 0.0)
            hole = bevel_box(f"StepHoleM_{int(side)}_{i}", 0.024, 0.28, 0.07, mats["underframe"], 0.0)
            link_obj(f"StepSlot_{int(side)}_{i}", frame, (side * x, door["y"], base_z - 0.12), static_list=bucket)
            link_obj(f"StepHole_{int(side)}_{i}", hole, (side * x, door["y"], base_z - 0.12), static_list=bucket)


def add_side_lamps(ys, z, car_w, base_z, mats, bucket):
    """Brake and door indicator boxes near both ends of the side walls."""
    x = car_w / 2.0
    for side in (-1.0, 1.0):
        for y in ys:
            box = bevel_box(f"SideLampM_{int(side)}_{int(y)}", 0.10, 0.15, 0.24, mats["mech_steel"], 0.02 if is_ultra() else 0.0)
            link_obj(f"SideLamp_{int(side)}_{int(y)}", box, (side * (x + 0.04), y, base_z + z), static_list=bucket)
            for dz, mat in ((0.055, "marker_green"), (-0.055, "marker_red")):
                name = f"SideLensM_{int(side)}_{int(y)}_{mat}"
                if is_ultra():
                    lens = rounded_rect_frame_mesh(name, 0.012, 0.07, 0.07, 0.03, mats[mat])
                else:
                    lens = glass_quad_mesh(name, 0.07, 0.07, side, mats[mat])
                link_obj(f"SideLens_{int(side)}_{int(y)}_{mat}", lens, (side * (x + 0.094), y, base_z + z + dz), static_list=bucket)


# --------------------------------------------------------------------------- gangway

BELLOWS_DEPTH = 0.36
BELLOWS_HALF_W = 0.80
BELLOWS_BOTTOM = 0.02
BELLOWS_TOP = 2.10
BELLOWS_WALL = 0.13


def _arch_loop(inset, radius, segs):
    """Open passage profile in XZ: flat floor, straight sides and rounded shoulders."""
    hw, top, bottom = BELLOWS_HALF_W - inset, BELLOWS_TOP - inset, BELLOWS_BOTTOM + inset
    r = max(0.05, radius - inset)
    pts = [(-hw, bottom), (hw, bottom)]
    for cx, start in ((hw - r, 0.0), (-hw + r, 0.5)):
        for i in range(segs + 1):
            a = math.pi * (start + 0.5 * i / segs)
            pts.append((cx + r * math.cos(a), top - r + r * math.sin(a)))
    return pts


def bellows_mesh(name, end, radius, pleats, segs, mat):
    """Accordion tube from the end wall (Y = 0) outwards, open in the middle."""
    rings = []
    count = pleats * 2 + 1
    for i in range(count):
        rings.append((end * BELLOWS_DEPTH * i / (count - 1), _arch_loop(0.0 if i % 2 == 0 else 0.055, radius, segs)))
    # Front lip, then straight back along the inner lining
    rings.append((end * BELLOWS_DEPTH, _arch_loop(BELLOWS_WALL, radius, segs)))
    rings.append((0.0, _arch_loop(BELLOWS_WALL, radius, segs)))
    bm = bmesh.new()
    verts = [[bm.verts.new((x, y, z)) for x, z in loop] for y, loop in rings]
    n = len(verts[0])
    for r0, r1 in zip(verts, verts[1:]):
        for k in range(n):
            quad = (r0[k], r0[(k + 1) % n], r1[(k + 1) % n], r1[k])
            bm.faces.new(quad if end > 0 else quad[::-1])
    apply_box_uv(bm)
    return finalize_mesh(name, bm, mat, auto_smooth_deg=30.0)


def add_gangway(prefix, end, body_half_l, base_z, style, mats, bucket, lod_level=0):
    """Accordion bellows around an open passage with the end door behind it."""
    radius = 0.20 if style == "modern_pleated" else 0.34
    pleats = 6 if is_ultra() else (3 if lod_level == 0 else 2)
    segs = 8 if is_ultra() else (3 if lod_level == 0 else 1)
    y = end * body_half_l
    bellows = bellows_mesh(f"{prefix}_BellowsM", end, radius, pleats, segs, mats["gangway"])
    link_obj(f"{prefix}_Bellows", bellows, (0.0, y, base_z), static_list=bucket)
    door_mat = mats.get("door_paint") or mats["mech_steel"]
    face = y + end * 0.02
    link_obj(f"{prefix}_EndDoor", bevel_box(f"{prefix}_EndDoorM", 1.40, 0.03, 1.96, door_mat, 0.0), (0.0, face, base_z + 1.06), static_list=bucket)
    if lod_level >= 2:
        return
    pane = bevel_box(f"{prefix}_EndPaneM", 0.46, 0.02, 0.74, mats["glass_opaque"], 0.0)
    link_obj(f"{prefix}_EndPane", pane, (0.0, face + end * 0.012, base_z + 1.36), static_list=bucket)
    plate = bevel_box(f"{prefix}_BridgeM", 1.16, BELLOWS_DEPTH + 0.10, 0.025, mats["mech_steel"], 0.0)
    link_obj(f"{prefix}_Bridge", plate, (0.0, y + end * (BELLOWS_DEPTH / 2 + 0.05), base_z + 0.17), static_list=bucket)
    if is_ultra():
        for i, x in enumerate((-0.36, 0.36)):
            jamb = bevel_box(f"{prefix}_EndJambM_{i}", 0.03, 0.03, 1.90, mats["mech_steel"], 0.006)
            link_obj(f"{prefix}_EndJamb_{i}", jamb, (x, face + end * 0.02, base_z + 1.08), static_list=bucket)
        lever = bevel_box(f"{prefix}_EndLeverM", 0.05, 0.05, 0.18, mats["mech_steel"], 0.012)
        link_obj(f"{prefix}_EndLever", lever, (0.29, face + end * 0.03, base_z + 1.02), static_list=bucket)
