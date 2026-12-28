"""
Extra modelled detail of the high-poly master ("ultra" graphics mode).

Everything here is added on top of the same builders that produce the lighter files. The bake step
(`bake_master.py`) then projects this geometry onto LOD0/LOD1 as normal and occlusion maps.
"""

import math

import bmesh
from mathutils import Matrix, Vector

from .mesh_utils import (
    apply_box_uv,
    apply_dual_side_uv,
    bevel_box,
    cyl_mesh,
    finalize_mesh,
    link_obj,
    tube_mesh,
)
from .passenger_doors import get_passenger_doors
from .wheelsets import HALF_GAUGE, RAIL_TOP_Z, WHEEL_R

FLUTED_BODIES = {"K1_SS18", "K3_PREM", "K1_EXEC", "K3_NEWGEN", "M1_SSNG", "P_SSNG", "K1_LUXURY"}
LOWER_RIBBED_BODIES = {"KRL_205_TC", "KRL_205_M", "KRL_203_TC", "KRL_203_M"}
FULLY_RIBBED_BODIES = {"KRL_T8500_TC", "KRL_T8500_M"}


def domes_mesh(name, points, radius, height, axis, mat, segs=8):
    """Many bolt or rivet heads in one mesh; `axis` is the outward direction of all of them."""
    bm = bmesh.new()
    rot = Vector((0, 0, 1)).rotation_difference(Vector(axis)).to_matrix().to_4x4()
    for p in points:
        bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=segs, radius1=radius, radius2=radius * 0.55, depth=height,
            matrix=Matrix.Translation(p) @ rot,
        )
    apply_box_uv(bm)
    return finalize_mesh(name, bm, mat, auto_smooth_deg=60.0)


def helix_points(center, radius, height, turns, steps=14):
    n = int(turns * steps)
    return [
        (
            center[0] + radius * math.cos(2 * math.pi * i / steps),
            center[1] + radius * math.sin(2 * math.pi * i / steps),
            center[2] - height / 2 + height * i / n,
        )
        for i in range(n + 1)
    ]


def fan_guard(prefix, x, y, z, radius, mats, bucket):
    """Wire guard, hub and blades of a rooftop fan."""
    for i, share in enumerate((0.42, 0.62, 0.82, 0.98)):
        r = radius * share
        ring = [(x + r * math.cos(t), y + r * math.sin(t), z + 0.035) for t in (2 * math.pi * k / 40 for k in range(40))]
        link_obj(f"{prefix}_Wire_{i}", tube_mesh(f"{prefix}_WireM_{i}", ring, 0.007, mats["mech_steel"], 6, closed=True), static_list=bucket)
    for k in range(8):
        t = math.pi * k / 8
        a = (x + radius * math.cos(t), y + radius * math.sin(t), z + 0.035)
        b = (x - radius * math.cos(t), y - radius * math.sin(t), z + 0.035)
        link_obj(f"{prefix}_Spoke_{k}", tube_mesh(f"{prefix}_SpokeM_{k}", [a, b], 0.006, mats["mech_steel"], 6), static_list=bucket)
    link_obj(f"{prefix}_Hub", cyl_mesh(f"{prefix}_HubM", radius * 0.17, 0.05, mats["mech_steel"], 20, "Z"), (x, y, z + 0.03), static_list=bucket)
    blade = bevel_box(f"{prefix}_BladeM", radius * 0.62, radius * 0.24, 0.012, mats["mech_steel"], 0.004)
    for k in range(7):
        t = 2 * math.pi * k / 7
        link_obj(
            f"{prefix}_Blade_{k}", blade,
            (x + math.cos(t) * radius * 0.48, y + math.sin(t) * radius * 0.48, z + 0.012),
            rot=(0.34, 0.0, t), static_list=bucket,
        )


def _wall_spans(doors, y0, y1):
    """Stretches of side wall between the door openings."""
    spans, cursor = [], y0
    for d in sorted(doors, key=lambda d: d["y"]):
        spans.append((cursor, d["y"] - d["width"] / 2 - 0.05))
        cursor = d["y"] + d["width"] / 2 + 0.05
    spans.append((cursor, y1))
    return [(a, b) for a, b in spans if b - a > 0.15]


def _flutes(spec, bucket, doors, body_half_l, side_x, base_z, body_h, mats):
    """Pressed corrugation of stainless bodies. UVs continue the livery, so stripes stay in place."""
    vid = spec["id"]
    if vid in FULLY_RIBBED_BODIES:
        zones = ((0.26, 0.72), (1.95, 2.10))
    elif vid in LOWER_RIBBED_BODIES:
        zones = ((0.26, 0.60),)
    elif vid in FLUTED_BODIES:
        zones = ((0.26, 0.76),)
    else:
        return
    front = body_half_l - (1.6 if spec.get("emuStyle", "").endswith("_cab") else 0.12)
    for side in (-1.0, 1.0):
        bm = bmesh.new()
        for a, b in _wall_spans(doors, -front, body_half_l - 0.12):
            for z0, z1 in zones:
                z = z0
                while z < z1:
                    profile = [(-0.002, -0.017), (0.007, -0.011), (0.010, 0.0), (0.007, 0.011), (-0.002, 0.017)]
                    rows = [[bm.verts.new((side * (side_x + dx), y, z + dz)) for dx, dz in profile] for y in (a, b)]
                    for k in range(4):
                        quad = (rows[0][k], rows[1][k], rows[1][k + 1], rows[0][k + 1])
                        bm.faces.new(quad if side > 0 else quad[::-1])
                    z += 0.055
        # finalize_mesh would guess the winding of these open strips, so UVs come first
        apply_dual_side_uv(bm, -body_half_l, body_half_l, 0.0, body_h)
        mesh = finalize_mesh(f"FluteM_{int(side)}", bm, mats["livery"], auto_smooth_deg=60.0)
        link_obj(f"Flute_{int(side)}", mesh, (0.0, 0.0, base_z), static_list=bucket)


def _rivets(bucket, doors, body_half_l, side_x, base_z, mats, key="livery"):
    for side in (-1.0, 1.0):
        pts = []
        for a, b in _wall_spans(doors, -body_half_l + 0.2, body_half_l - 0.2):
            n = max(2, int((b - a) / 0.16))
            for i in range(n + 1):
                y = a + (b - a) * i / n
                pts += [(side * (side_x + 0.002), y, base_z + z) for z in (0.30, 2.08)]
        mesh = domes_mesh(f"RivetM_{int(side)}", pts, 0.010, 0.008, (side, 0, 0), mats[key], segs=6)
        # Keep the paint colour of the neutral strip between both sides of the livery atlas
        for uv in mesh.uv_layers.active.data:
            uv.uv = (0.5, 0.5)
        link_obj(f"Rivet_{int(side)}", mesh, static_list=bucket)


def add_ultra_bogies(asm, bogie_y, mats, axle_offsets, half_width=1.03):
    """Coil springs, brake gear, bolts and pipes; hung on the bogie buckets so they yaw with it."""
    z_ax = RAIL_TOP_Z + WHEEL_R
    span = max(axle_offsets) + 0.62
    for key, y0 in (("bogie_front", -bogie_y), ("bogie_rear", bogie_y)):
        b = asm.bucket(key)
        for side in (-1.0, 1.0):
            tag = f"{key}_{int(side)}"
            for i, oy in enumerate(axle_offsets):
                for k, dy in enumerate((-0.235, 0.235)):
                    pts = helix_points((side * half_width, y0 + oy + dy, z_ax + 0.13), 0.062, 0.24, 5)
                    link_obj(f"UCoil_{tag}_{i}_{k}", tube_mesh(f"UCoilM_{tag}_{i}_{k}", pts, 0.013, mats["mech_steel"], 7), static_list=b)
                bolts = [
                    (side * (half_width + 0.165), y0 + oy + 0.075 * math.cos(t), z_ax + 0.075 * math.sin(t))
                    for t in (math.pi / 3 * k for k in range(6))
                ]
                link_obj(f"UBolt_{tag}_{i}", domes_mesh(f"UBoltM_{tag}_{i}", bolts, 0.014, 0.018, (side, 0, 0), mats["underframe"], 6), static_list=b)
                for sgn in (-1.0, 1.0):
                    shoe = bevel_box(f"UShoeM_{tag}_{i}_{int(sgn)}", 0.10, 0.055, 0.30, mats["underframe"], 0.012)
                    link_obj(f"UShoe_{tag}_{i}_{int(sgn)}", shoe, (side * (HALF_GAUGE + 0.055), y0 + oy + sgn * (WHEEL_R + 0.055), z_ax), static_list=b)
            rod_z = z_ax - 0.19
            pipe = [(side * (half_width - 0.10), y0 - span, rod_z), (side * (half_width - 0.10), y0 + span, rod_z)]
            link_obj(f"URod_{tag}", tube_mesh(f"URodM_{tag}", pipe, 0.020, mats["mech_steel"], 10), static_list=b)
            hose = [
                (side * (half_width - 0.04), y0 - span + 0.30, z_ax + 0.24),
                (side * (half_width + 0.06), y0 - 0.45, z_ax + 0.30),
                (side * (half_width + 0.07), y0, z_ax + 0.33),
                (side * (half_width + 0.06), y0 + 0.45, z_ax + 0.30),
                (side * (half_width - 0.04), y0 + span - 0.30, z_ax + 0.24),
            ]
            link_obj(f"UBrakePipe_{tag}", tube_mesh(f"UBrakePipeM_{tag}", hose, 0.014, mats["rubber"], 8), static_list=b)
        for sgn in (-1.0, 1.0):
            beam = cyl_mesh(f"UEndBeamM_{key}_{int(sgn)}", 0.055, 1.90, mats["underframe"], 16, "X")
            link_obj(f"UEndBeam_{key}_{int(sgn)}", beam, (0.0, y0 + sgn * span, z_ax + 0.06), static_list=b)


def _couplers(asm, half_len, mats):
    z = RAIL_TOP_Z + 0.78
    for end, key in ((-1.0, "coupler_front"), (1.0, "coupler_rear")):
        b = asm.bucket(key)
        y = end * (half_len + 0.18)
        jaw = cyl_mesh(f"UJawM_{key}", 0.085, 0.27, mats["mech_steel"], 24, "Z")
        link_obj(f"UJaw_{key}", jaw, (0.09, y + end * 0.13, z), static_list=b)
        guard = bevel_box(f"UGuardM_{key}", 0.10, 0.26, 0.26, mats["underframe"], 0.03)
        link_obj(f"UGuard_{key}", guard, (-0.13, y + end * 0.10, z), rot=(0, 0, end * 0.3), static_list=b)
        for hx in (-0.52, 0.52):
            pts = [(hx, end * (half_len - 0.10) + end * 0.30 * math.sin(math.pi * t) , z - 0.02 - 0.36 * math.sin(math.pi * t * 0.62)) for t in (i / 12 for i in range(13))]
            link_obj(f"UHose_{key}_{int(hx * 100)}", tube_mesh(f"UHoseM_{key}_{int(hx * 100)}", pts, 0.024, mats["rubber"], 10), static_list=b)


def _underframe(asm, body_half_l, bogie_y, mats):
    b = asm.bucket("underframe")
    limit = bogie_y - 1.75
    z = RAIL_TOP_Z + 0.80
    for i, x in enumerate((-1.16, -1.06, 1.06, 1.16)):
        pts = [(x, -limit, z + 0.02 * i), (x, limit, z + 0.02 * i)]
        link_obj(f"UPipe_{i}", tube_mesh(f"UPipeM_{i}", pts, 0.022, mats["mech_steel" if i % 2 else "rubber"], 10), static_list=b)
    n = int(limit * 2 / 0.9)
    clamp = bevel_box("UClampM", 0.20, 0.04, 0.10, mats["underframe"], 0.008)
    for i in range(n + 1):
        y = -limit + 2 * limit * i / n
        for side in (-1.0, 1.0):
            link_obj(f"UClamp_{i}_{int(side)}", clamp, (side * 1.11, y, z + 0.03), static_list=b)
    # Service panels with vents and latches along the equipment boxes
    panel = bevel_box("UPanelM", 0.022, 0.62, 0.34, mats["underframe"], 0.010)
    slat = bevel_box("USlatM", 0.018, 0.48, 0.018, mats["mech_steel"], 0.004)
    latch = bevel_box("ULatchM", 0.022, 0.07, 0.035, mats["mech_steel"], 0.006)
    y = -2.4
    while y <= 3.6:
        for side in (-1.0, 1.0):
            x = side * 0.985
            link_obj(f"UPanel_{int(y * 100)}_{int(side)}", panel, (x, y, RAIL_TOP_Z + 0.62), static_list=b)
            for k in range(6):
                link_obj(f"USlat_{int(y * 100)}_{int(side)}_{k}", slat, (x + side * 0.014, y, RAIL_TOP_Z + 0.52 + k * 0.034), static_list=b)
            link_obj(f"ULatch_{int(y * 100)}_{int(side)}", latch, (x + side * 0.016, y + 0.20, RAIL_TOP_Z + 0.75), static_list=b)
        y += 0.74


def _coach_roof(asm, spec, body_half_l, car_w, base_z, body_h, mats, front_inset):
    b = asm.bucket("roof")
    arch = 0.40 if spec.get("roofStyle") == "classic_twinfan_ac" else 0.35
    z0 = base_z + body_h - 0.02
    hx = (car_w - 0.04) / 2 + 0.03
    n = 14
    for i in range(1, n):
        y = -body_half_l + front_inset + (2 * body_half_l - front_inset) * i / n
        pts = []
        for k in range(25):
            u = -0.97 + 1.94 * k / 24
            pts.append((u * hx, y, z0 + arch * max(0.0, 1 - u * u) ** 0.62 + 0.002))
        link_obj(f"URoofSeam_{i}", tube_mesh(f"URoofSeamM_{i}", pts, 0.011, mats["roof"], 6), static_list=b)
    for side in (-1.0, 1.0):
        x = side * 1.12
        zc = z0 + arch * max(0.0, 1 - (1.12 / hx) ** 2) ** 0.62 + 0.03
        pts = [(x, -body_half_l + front_inset + 0.4, zc), (x, body_half_l - 0.4, zc)]
        link_obj(f"UConduit_{int(side)}", tube_mesh(f"UConduitM_{int(side)}", pts, 0.018, mats["mech_steel"], 10), static_list=b)


def _end_wall(asm, body_half_l, base_z, mats, ends):
    """Vertical grab rails, a ladder and jumper sockets on the gangway ends."""
    for end in ends:
        key = "coupler_front" if end < 0 else "coupler_rear"
        b = asm.bucket(key)
        y = end * (body_half_l + 0.05)
        for x in (-1.30, 1.30):
            pts = [(x, end * body_half_l, base_z + 0.35), (x, y, base_z + 0.40), (x, y, base_z + 1.75), (x, end * body_half_l, base_z + 1.80)]
            link_obj(f"UEndRail_{key}_{int(x * 10)}", tube_mesh(f"UEndRailM_{key}_{int(x * 10)}", pts, 0.014, mats["mech_steel"], 10), static_list=b)
        for k in range(6):
            zr = base_z + 0.45 + k * 0.26
            link_obj(f"URung_{key}_{k}", tube_mesh(f"URungM_{key}_{k}", [(0.98, y, zr), (1.30, y, zr)], 0.012, mats["mech_steel"], 8), static_list=b)
        for x in (-1.12, -0.98):
            link_obj(f"USocket_{key}_{int(x * 100)}", cyl_mesh(f"USocketM_{key}_{int(x * 100)}", 0.055, 0.09, mats["rubber"], 20, "Y"), (x, y, base_z + 0.62), static_list=b)


def add_ultra_coach_detail(spec, asm, body_l, car_w, base_z, body_h, mats):
    body_half_l = body_l / 2.0
    side_x = car_w / 2.0
    bogie_y = float(spec["bogiePivotOffsetMeters"])
    is_cab = spec.get("emuStyle", "").endswith("_cab")
    doors = get_passenger_doors(spec, body_half_l)
    _flutes(spec, asm.bucket("body"), doors, body_half_l, side_x, base_z, body_h, mats)
    if not spec.get("materialPreset", "").endswith("stainless_steel"):
        _rivets(asm.bucket("body"), doors, body_half_l, side_x, base_z, mats)
    add_ultra_bogies(asm, bogie_y, mats, (-0.82, 0.82))
    add_windshield_gaskets(asm, mats)
    _couplers(asm, float(spec["lengthMeters"]) / 2.0, mats)
    _underframe(asm, body_half_l, bogie_y, mats)
    _coach_roof(asm, spec, body_half_l, car_w, base_z, body_h, mats, 0.6 if is_cab else 0.0)
    _end_wall(asm, body_half_l, base_z, mats, (1.0,) if is_cab else (-1.0, 1.0))


def add_ultra_loco_detail(spec, asm, length_m, car_w, base_z, body_h, mats):
    vid = spec["id"]
    half_l = length_m / 2.0
    side_x = car_w / 2.0
    bogie_y = float(spec["bogiePivotOffsetMeters"])
    style = spec["bogieStyle"]
    axles = (-1.32, 0.0, 1.32) if style == "loco_cc_emd" else ((-1.26, 0.0, 1.26) if style == "loco_cc_ge" else (-0.82, 0.82))
    add_ultra_bogies(asm, bogie_y, mats, axles)
    _couplers(asm, half_l, mats)
    add_windshield_gaskets(asm, mats)
    body, uf, decal = asm.bucket("body"), asm.bucket("underframe"), asm.bucket("decals")

    # Fuel tank straps, filler, sight glass and bolts
    tank_l = max(3.0, length_m * 0.34)
    for i in range(5):
        y = -tank_l / 2 + 0.25 + (tank_l - 0.5) * i / 4
        link_obj(f"UStrap_{i}", bevel_box(f"UStrapM_{i}", 2.215, 0.07, 0.59, mats["mech_steel"], 0.012), (0, y, RAIL_TOP_Z + 0.57), static_list=uf)
    for side in (-1.0, 1.0):
        link_obj(f"UFiller_{int(side)}", cyl_mesh(f"UFillerM_{int(side)}", 0.075, 0.07, mats["mech_steel"], 24, "X"), (side * 1.12, -tank_l * 0.30, RAIL_TOP_Z + 0.70), static_list=uf)
        # Side sill bolts, steps and piping under the walkway
        n = int(length_m / 0.22)
        pts = [(side * (side_x + 0.002), -half_l + 0.3 + (length_m - 0.6) * i / n, RAIL_TOP_Z + 1.09) for i in range(n + 1)]
        link_obj(f"USillBolt_{int(side)}", domes_mesh(f"USillBoltM_{int(side)}", pts, 0.013, 0.012, (side, 0, 0), mats["mech_steel"], 6), static_list=uf)
        for k in range(2):
            pts = [(side * (1.24 + 0.06 * k), -tank_l / 2 - 0.1, RAIL_TOP_Z + 0.80), (side * (1.24 + 0.06 * k), tank_l / 2 + 0.1, RAIL_TOP_Z + 0.80)]
            link_obj(f"USillPipe_{int(side)}_{k}", tube_mesh(f"USillPipeM_{int(side)}_{k}", pts, 0.021, mats["mech_steel"], 10), static_list=uf)
        for end in (-1.0, 1.0):
            for k in range(3):
                step = bevel_box(f"UStepM_{int(side)}_{int(end)}_{k}", 0.30, 0.34, 0.025, mats["mech_steel"], 0.006)
                link_obj(f"UStep_{int(side)}_{int(end)}_{k}", step, (side * (side_x - 0.13), end * (half_l - 0.55), RAIL_TOP_Z + 0.28 + k * 0.26), static_list=uf)
            # Cab access grab rails
            for off in (0.32, 0.78):
                y = end * (half_l - off)
                pts = [(side * (side_x - 0.03), y, RAIL_TOP_Z + 1.10), (side * (side_x + 0.05), y, RAIL_TOP_Z + 1.18), (side * (side_x + 0.05), y, base_z + 0.92), (side * (side_x - 0.05), y, base_z + 1.0)]
                link_obj(f"UGrab_{int(side)}_{int(end)}_{int(off * 100)}", tube_mesh(f"UGrabM_{int(side)}_{int(end)}_{int(off * 100)}", pts, 0.016, mats["mech_steel"], 10), static_list=body)

    # Engine-room doors: raised panels with hinges and latches, on the full-width body or the long hood
    if vid == "CC206":
        x_wall, y_from, y_to = side_x - 0.02, -half_l + 3.0, half_l - 3.0
    else:
        x_wall = 1.09 if vid == "CC205" else (1.03 if vid == "CC203" else 1.01)
        y_from, y_to = (-half_l + 6.0, half_l - 0.9) if vid not in ("BB303", "BB304") else (half_l * 0.42, half_l - 0.9)
    count = max(2, int((y_to - y_from) / 0.92))
    pitch = (y_to - y_from) / count
    for side in (-1.0, 1.0):
        bolts = []
        for i in range(count):
            y = y_from + pitch * (i + 0.5)
            ring = [(side * (x_wall + 0.002), y + dy, base_z + z) for dy, z in ((-pitch * 0.46, 0.30), (pitch * 0.46, 0.30), (pitch * 0.46, 1.06), (-pitch * 0.46, 1.06))]
            seam = tube_mesh(f"UPanelSeamM_{int(side)}_{i}", ring, 0.007, mats["livery"], 6, closed=True)
            apply_painted_uv(seam, half_l, body_h, base_z)
            link_obj(f"UPanelSeam_{int(side)}_{i}", seam, static_list=body)
            latch = bevel_box(f"UDoorLatchM_{int(side)}_{i}", 0.026, 0.035, 0.12, mats["mech_steel"], 0.006)
            link_obj(f"UDoorLatch_{int(side)}_{i}", latch, (side * (x_wall + 0.010), y + pitch * 0.36, base_z + 0.68), static_list=body)
            for z in (0.44, 0.92):
                hinge = cyl_mesh(f"UHingeM_{int(side)}_{i}_{int(z * 100)}", 0.014, 0.10, mats["mech_steel"], 12, "Z")
                link_obj(f"UHinge_{int(side)}_{i}_{int(z * 100)}", hinge, (side * (x_wall + 0.008), y - pitch * 0.45, base_z + z), static_list=body)
            bolts += [(side * (x_wall + 0.003), y + pitch * 0.49, base_z + 0.22 + 0.17 * k) for k in range(6)]
        link_obj(f"UBodyBolt_{int(side)}", domes_mesh(f"UBodyBoltM_{int(side)}", bolts, 0.010, 0.008, (side, 0, 0), mats["mech_steel"], 6), static_list=body)

    # Lens rings around the lamps of the buffer beams
    for end in (-1.0, 1.0):
        for hx in (-1.18, 1.18):
            y, z = end * (half_l + 0.115), base_z - 0.18
            ring = [(hx + 0.105 * math.cos(t), y, z + 0.105 * math.sin(t)) for t in (2 * math.pi * k / 28 for k in range(28))]
            link_obj(f"ULens_{int(end)}_{int(hx * 100)}", tube_mesh(f"ULensM_{int(end)}_{int(hx * 100)}", ring, 0.014, mats["mech_steel"], 8, closed=True), static_list=decal)


def apply_painted_uv(mesh, body_half_l, body_h, base_z):
    """Paints free-standing trim with the livery texel right behind it."""
    uv = mesh.uv_layers.active.data
    for loop in mesh.loops:
        co = mesh.vertices[loop.vertex_index].co
        u = max(0.004, min(0.996, (co.y + body_half_l) / (2 * body_half_l)))
        vn = max(0.0, min(1.0, (co.z - base_z) / body_h))
        uv[loop.index].uv = (u, (0.52 if co.x < 0 else 0.02) + vn * 0.46)


def add_windshield_gaskets(asm, mats):
    """Rubber surround on every end-facing cab window, following its rake."""
    done = set()
    for key in ("glass", "body"):
        for ob in list(asm.bucket(key)):
            mesh = ob.data
            if not mesh.materials or mesh.materials[0] != mats["glass"] or ob.name in done:
                continue
            lo = [min(v.co[i] for v in mesh.vertices) for i in range(3)]
            hi = [max(v.co[i] for v in mesh.vertices) for i in range(3)]
            if hi[1] - lo[1] > 0.16 or hi[0] - lo[0] < 0.30:
                continue
            done.add(ob.name)
            end = -1.0 if ob.location.y < 0 else 1.0
            cos_z = math.cos(ob.rotation_euler.z)
            y = (hi[1] if end * cos_z > 0 else lo[1])
            w, h, t = hi[0] - lo[0], hi[2] - lo[2], 0.045
            for i, (x, z, sx, sz) in enumerate((
                (0.0, h / 2, w + t, t), (0.0, -h / 2, w + t, t), (-w / 2, 0.0, t, h + t), (w / 2, 0.0, t, h + t),
            )):
                bar = bevel_box(f"UGasketM_{ob.name}_{i}", sx, 0.035, sz, mats["rubber"], 0.010)
                bar.transform(Matrix.Translation((x, y, z)))
                link_obj(f"UGasket_{ob.name}_{i}", bar, ob.location, rot=ob.rotation_euler, static_list=asm.bucket("body"))
