"""
Second layer of the high-poly master: cabin furniture, roof units, bogie frames, brake gear and the
fittings on locomotive noses. Generic passes read the parts that the shared builders already placed,
so every vehicle gets them without its own list.
"""

import math

import bmesh
from mathutils import Vector

from .mesh_utils import apply_box_uv, bevel_box, cyl_mesh, finalize_mesh, link_obj, tube_mesh
from .ultra_detail import domes_mesh
from .wheelsets import RAIL_TOP_Z, WHEEL_R


def _plain(name, sx, sy, sz, mat):
    """Sharp box for small parts, where bevels would cost more triangles than they show."""
    return bevel_box(name, sx, sy, sz, mat, 0.0)


# --------------------------------------------------------------------------- cabin


def add_ultra_seat_pair(prefix, x, y, z_floor, width_x, seat_mat, headrest_mat, mats, bucket, facing_sign):
    """Separate reclining seats with side bolsters, armrests, legs, foot bar and folded table."""
    count = 3 if width_x > 1.0 else (1 if width_x < 0.7 else 2)
    pitch = width_x / count
    w = pitch - 0.07
    back_y = y - facing_sign * 0.21
    tilt = facing_sign * 0.16
    for i in range(count):
        sx = x + (i - (count - 1) / 2.0) * pitch
        tag = f"{prefix}_{i}"
        link_obj(f"{tag}_Cush", bevel_box(f"{tag}_CushM", w, 0.48, 0.13, seat_mat, 0.045, segments=2), (sx, y + facing_sign * 0.02, z_floor + 0.44), static_list=bucket)
        link_obj(f"{tag}_Back", bevel_box(f"{tag}_BackM", w, 0.11, 0.66, seat_mat, 0.04, segments=2), (sx, back_y, z_floor + 0.80), rot=(tilt, 0, 0), static_list=bucket)
        for b in (-1.0, 1.0):
            link_obj(f"{tag}_Bol_{int(b)}", _plain(f"{tag}_BolM_{int(b)}", 0.045, 0.07, 0.50, seat_mat), (sx + b * (w / 2 - 0.03), back_y + facing_sign * 0.07, z_floor + 0.78), rot=(tilt, 0, 0), static_list=bucket)
        link_obj(f"{tag}_Head", bevel_box(f"{tag}_HeadM", w * 0.86, 0.12, 0.20, headrest_mat or seat_mat, 0.04, segments=2), (sx, back_y - facing_sign * 0.07, z_floor + 1.20), rot=(tilt, 0, 0), static_list=bucket)
        link_obj(f"{tag}_Tray", _plain(f"{tag}_TrayM", w * 0.82, 0.018, 0.26, mats["work_gray"]), (sx, back_y - facing_sign * 0.095, z_floor + 0.86), rot=(tilt, 0, 0), static_list=bucket)
    for i in range(count + 1):
        ax = x + (i - count / 2.0) * pitch
        link_obj(f"{prefix}_Arm_{i}", _plain(f"{prefix}_ArmM_{i}", 0.045, 0.40, 0.045, mats["int_wood"]), (ax, y, z_floor + 0.66), static_list=bucket)
    for lx in (-0.32, 0.32):
        link_obj(f"{prefix}_Leg_{int(lx * 100)}", _plain(f"{prefix}_LegM_{int(lx * 100)}", 0.05, 0.34, 0.36, mats["work_gray"]), (x + lx * width_x, y, z_floor + 0.20), static_list=bucket)
    link_obj(f"{prefix}_Foot", _plain(f"{prefix}_FootM", width_x * 0.8, 0.035, 0.035, mats["mech_steel"]), (x, y - facing_sign * 0.36, z_floor + 0.16), static_list=bucket)


def add_ultra_bench(prefix, x, y, z_floor, width, mats, bucket, facing_sign):
    """One-piece upright bench: tall straight back, dark end panels and steel tube legs."""
    seat = mats["int_seat"]
    back_y = y - facing_sign * 0.22
    link_obj(f"{prefix}_Cush", bevel_box(f"{prefix}_CushM", width, 0.46, 0.14, seat, 0.045, segments=2), (x, y + facing_sign * 0.02, z_floor + 0.43), static_list=bucket)
    link_obj(f"{prefix}_Back", bevel_box(f"{prefix}_BackM", width, 0.11, 0.84, seat, 0.045, segments=2), (x, back_y, z_floor + 0.90), rot=(facing_sign * 0.06, 0, 0), static_list=bucket)
    for s in (-1.0, 1.0):
        ex = x + s * (width / 2 + 0.012)
        link_obj(f"{prefix}_End_{int(s)}", _plain(f"{prefix}_EndM_{int(s)}", 0.024, 0.16, 0.86, mats["rubber"]), (ex, back_y, z_floor + 0.88), rot=(facing_sign * 0.06, 0, 0), static_list=bucket)
        leg = [(ex, back_y, z_floor + 0.02), (ex, back_y, z_floor + 0.34), (ex, y + facing_sign * 0.24, z_floor + 0.34), (ex, y + facing_sign * 0.24, z_floor + 0.02)]
        link_obj(f"{prefix}_Leg_{int(s)}", tube_mesh(f"{prefix}_LegM_{int(s)}", leg, 0.016, mats["mech_steel"], 6), static_list=bucket)


def _curtain_mesh(name, width, height, mat):
    """Cloth panel with soft vertical folds, facing X."""
    bm = bmesh.new()
    n = 14
    rows = []
    for z in (-height / 2, height / 2):
        rows.append([bm.verts.new((0.022 * math.sin(k / n * math.pi * 7), -width / 2 + width * k / n, z)) for k in range(n + 1)])
    for k in range(n):
        bm.faces.new((rows[0][k], rows[0][k + 1], rows[1][k + 1], rows[1][k]))
    # Cloth is seen from both sides of the window
    geom = bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=0.012)
    del geom
    apply_box_uv(bm)
    return finalize_mesh(name, bm, mat, auto_smooth_deg=80.0)


def add_ultra_cabin(body_l, car_w, base_z, mats, bucket, rows, curtain_mat):
    """Luggage racks with bags, reading lights and curtains along both walls."""
    z_fl = base_z + 0.10
    inner = (car_w - 0.28) / 2.0
    salon = body_l - 3.6
    bag_mats = (mats["int_seat"], mats["work_gray"], mats["int_wood"], mats["rubber"])
    for side in (-1.0, 1.0):
        t = int(side)
        for dx in (0.10, 0.22, 0.34, 0.46):
            x = side * (inner - dx)
            pts = [(x, -salon / 2 + 0.1, z_fl + 1.78), (x, salon / 2 - 0.1, z_fl + 1.78)]
            link_obj(f"Int_Rack_{t}_{int(dx * 100)}", tube_mesh(f"IntRackM_{t}_{int(dx * 100)}", pts, 0.011, mats["mech_steel"], 6), static_list=bucket)
        link_obj(f"Int_Lamp_{t}", _plain(f"IntLampM_{t}", 0.07, salon - 0.4, 0.03, mats["int_cabin_light"]), (side * (inner - 0.52), 0.0, z_fl + 1.76), static_list=bucket)
        step = salon / rows
        for i in range(rows):
            y = -salon / 2 + step * (i + 0.5)
            bracket = [(side * (inner - 0.02), y - step / 2, z_fl + 1.70), (side * (inner - 0.46), y - step / 2, z_fl + 1.78)]
            link_obj(f"Int_Brk_{t}_{i}", tube_mesh(f"IntBrkM_{t}_{i}", bracket, 0.012, mats["mech_steel"], 6), static_list=bucket)
            if (i * 7 + (3 if side > 0 else 0)) % 4 != 0:
                w = 0.36 + 0.05 * (i % 3)
                bag = bevel_box(f"IntBagM_{t}_{i}", 0.30, w, 0.20 + 0.02 * (i % 2), bag_mats[(i + (1 if side > 0 else 0)) % 4], 0.05, segments=2)
                link_obj(f"Int_Bag_{t}_{i}", bag, (side * (inner - 0.27), y + 0.12 * ((i % 3) - 1), z_fl + 1.90), static_list=bucket)
            if curtain_mat is None:
                continue
            curtain = _curtain_mesh(f"IntCurtM_{t}_{i}", 0.26, 0.80, curtain_mat)
            link_obj(f"Int_Curt_{t}_{i}", curtain, (side * (inner - 0.015), y - step / 2, z_fl + 1.34), static_list=bucket)


# --------------------------------------------------------------------------- roof


def add_roof_unit_detail(asm, mats):
    """Louvers, bolts, lifting eyes and a mounting frame on every roof-mounted air conditioner box."""
    roof = asm.bucket("roof")
    for ob in list(roof):
        mesh = ob.data
        if not mesh.materials or mesh.materials[0] != mats["roof"] or ob.rotation_euler.x or ob.rotation_euler.z:
            continue
        xs, ys, zs = ([v.co[i] for v in mesh.vertices] for i in range(3))
        hx, hy, hz = max(xs), max(ys), max(zs)
        if not (0.6 < hx < 1.0 and 0.6 < hy < 4.5 and 0.06 < hz < 0.20) or len(mesh.vertices) < 24:
            continue
        cx, cy, cz = ob.location
        tag = ob.name
        link_obj(f"U_{tag}_Frame", bevel_box(f"UM_{tag}_Frame", 2 * hx + 0.10, 2 * hy + 0.10, 0.05, mats["mech_steel"], 0.010, segments=2), (cx, cy, cz - hz + 0.05), static_list=roof)
        slat = _plain(f"UM_{tag}_Slat", 0.022, 0.52, 0.016, mats["grille"])
        n = max(1, int((2 * hy - 0.3) / 0.70))
        for side in (-1.0, 1.0):
            for i in range(n):
                y = cy - hy + 0.15 + (2 * hy - 0.3) * (i + 0.5) / n
                for k in range(4):
                    link_obj(f"U_{tag}_S_{int(side)}_{i}_{k}", slat, (cx + side * (hx + 0.004), y, cz - hz * 0.25 + k * 0.034), static_list=roof)
            eyes = [cy - hy + 0.25, cy + hy - 0.25]
            for i, y in enumerate(eyes):
                ring = [(cx + side * (hx - 0.12), y + 0.045 * math.cos(a), cz + hz + 0.03 + 0.045 * math.sin(a)) for a in (2 * math.pi * k / 14 for k in range(14))]
                link_obj(f"U_{tag}_Eye_{int(side)}_{i}", tube_mesh(f"UM_{tag}_Eye_{int(side)}_{i}", ring, 0.011, mats["mech_steel"], 6, closed=True), static_list=roof)
        count = max(3, int(2 * hy / 0.30))
        bolts = [(cx + side * (hx - 0.05), cy - hy + 0.06 + (2 * hy - 0.12) * i / count, cz + hz + 0.001) for side in (-1, 1) for i in range(count + 1)]
        link_obj(f"U_{tag}_Bolts", domes_mesh(f"UM_{tag}_Bolts", bolts, 0.013, 0.010, (0, 0, 1), mats["mech_steel"], 6), static_list=roof)
        for i in range(1, max(2, round(hy))):
            y = cy - hy + 2 * hy * i / max(2, round(hy))
            link_obj(f"U_{tag}_Seam_{i}", _plain(f"UM_{tag}_Seam_{i}", 2 * hx - 0.06, 0.018, 0.012, mats["mech_steel"]), (cx, y, cz + hz + 0.004), static_list=roof)


# --------------------------------------------------------------------------- bogies


def _side_frame_mesh(name, half_len, axle_offsets, thickness, mat):
    """Cast side frame: raised over each axle box and dropped between them, with a flat flange."""
    steps = 72
    top, bottom = [], []
    for i in range(steps + 1):
        y = -half_len + 2 * half_len * i / steps
        near = min(abs(y - a) for a in axle_offsets)
        lift = 0.5 + 0.5 * math.cos(math.pi * min(1.0, near / 0.42))
        top.append((y, 0.16 + 0.10 * lift))
        bottom.append((y, -0.10 + 0.22 * lift))
    bm = bmesh.new()
    rings = []
    for x in (-thickness / 2, thickness / 2):
        rings.append(([bm.verts.new((x, y, z)) for y, z in top], [bm.verts.new((x, y, z)) for y, z in bottom]))
    (t0, b0), (t1, b1) = rings
    for i in range(steps):
        bm.faces.new((t0[i], t0[i + 1], b0[i + 1], b0[i]))
        bm.faces.new((t1[i], b1[i], b1[i + 1], t1[i + 1]))
        bm.faces.new((t0[i], t1[i], t1[i + 1], t0[i + 1]))
        bm.faces.new((b0[i], b0[i + 1], b1[i + 1], b1[i]))
    for i in (0, steps):
        bm.faces.new((t0[i], b0[i], b1[i], t1[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    apply_box_uv(bm)
    return finalize_mesh(name, bm, mat, auto_smooth_deg=40.0)


def add_ultra_bogie_frames(asm, bogie_y, mats, axle_offsets, is_loco):
    z_ax = RAIL_TOP_Z + WHEEL_R
    half_len = max(axle_offsets) + 0.46
    for key, y0 in (("bogie_front", -bogie_y), ("bogie_rear", bogie_y)):
        b = asm.bucket(key)
        for side in (-1.0, 1.0):
            t = f"{key}_{int(side)}"
            x = side * 1.165
            link_obj(f"UFr_{t}", _side_frame_mesh(f"UFrM_{t}", half_len, axle_offsets, 0.05, mats["underframe"]), (x, y0, z_ax + 0.04), static_list=b)
            for edge in (0.0, 1.0):
                pts = []
                for i in range(49):
                    y = -half_len + 2 * half_len * i / 48
                    lift = 0.5 + 0.5 * math.cos(math.pi * min(1.0, min(abs(y - a) for a in axle_offsets) / 0.42))
                    pts.append((x + side * 0.02, y0 + y, z_ax + 0.04 + (0.16 + 0.10 * lift if edge else -0.10 + 0.22 * lift)))
                link_obj(f"UFl_{t}_{int(edge)}", tube_mesh(f"UFlM_{t}_{int(edge)}", pts, 0.022, mats["underframe"], 6), static_list=b)
            # Vertical dampers, brake cylinders and their rods
            for i, dy in enumerate((-0.36, 0.36) if len(axle_offsets) == 2 else (-0.63, 0.63)):
                link_obj(f"UDamp_{t}_{i}", cyl_mesh(f"UDampM_{t}_{i}", 0.042, 0.26, mats["mech_steel"], 14, "Z"), (x + side * 0.055, y0 + dy, z_ax + 0.24), static_list=b)
                link_obj(f"UDampB_{t}_{i}", cyl_mesh(f"UDampBM_{t}_{i}", 0.055, 0.12, mats["rubber"], 14, "Z"), (x + side * 0.055, y0 + dy, z_ax + 0.10), static_list=b)
                link_obj(f"UBrk_{t}_{i}", cyl_mesh(f"UBrkM_{t}_{i}", 0.085, 0.20, mats["underframe"], 20, "Y"), (side * 0.78, y0 + dy * 0.55, z_ax + 0.30), static_list=b)
            if is_loco:
                for end in (-1.0, 1.0):
                    # Sand pipe down to the rail in front of the outer wheel
                    y = y0 + end * half_len
                    pts = [(side * 0.92, y, z_ax + 0.34), (side * 0.90, y + end * 0.02, z_ax), (side * 0.74, y - end * 0.05, RAIL_TOP_Z + 0.09)]
                    link_obj(f"USand_{t}_{int(end)}", tube_mesh(f"USandM_{t}_{int(end)}", pts, 0.022, mats["mech_steel"], 8), static_list=b)
        for i, oy in enumerate(axle_offsets):
            for dx in (-0.30, 0.30):
                disc = cyl_mesh(f"UDiscM_{key}_{i}_{int(dx * 10)}", 0.27, 0.09, mats["mech_steel"], 32, "X")
                link_obj(f"UDisc_{key}_{i}_{int(dx * 10)}", disc, (dx, y0 + oy, z_ax), static_list=b)


# --------------------------------------------------------------------------- locomotive


def _tilted(x, y, z, slope, end):
    """Offsets Y so that parts follow the rake of a cab front (`slope` meters per meter)."""
    return (x, y - end * slope * z, z)


def _cab_front(asm, prefix, end, y_face, slope, base_z, width, mats, z_sill, z_lamp):
    """Nose door, lamp cluster, grab irons and bolts on one end face. Heights are above the deck."""
    b = asm.bucket("body")

    def put(name, mesh, x, dy, z, rot=(0.0, 0.0, 0.0)):
        px, py, pz = _tilted(x, y_face + end * dy, z, slope, end)
        link_obj(f"{prefix}_{name}", mesh, (px, py, base_z + pz), rot=rot, static_list=b)

    # Nose door outline with hinges and handle
    door_h = z_sill - 0.26
    zc = 0.16 + door_h / 2
    for i, (x, z, sx, sz) in enumerate(((-0.31, zc, 0.022, door_h), (0.31, zc, 0.022, door_h), (0, zc + door_h / 2, 0.64, 0.022), (0, zc - door_h / 2, 0.64, 0.022))):
        put(f"NDoor_{i}", _plain(f"{prefix}_NDoorM_{i}", sx, 0.02, sz, mats["rubber"]), x, 0.004, z, (end * slope, 0, 0))
    put("NHandle", _plain(f"{prefix}_NHandleM", 0.035, 0.05, 0.14, mats["mech_steel"]), 0.23, 0.025, zc)
    for z in (zc - door_h * 0.32, zc + door_h * 0.32):
        put(f"NHinge_{int(z * 100)}", cyl_mesh(f"{prefix}_NHingeM_{int(z * 100)}", 0.016, 0.11, mats["mech_steel"], 12, "Z"), -0.325, 0.012, z)

    # Twin lamp clusters: housing, chrome rings, lenses and hood
    for side in (-1.0, 1.0):
        t = int(side)
        x = side * (width / 2 - 0.42)
        put(f"LampBox_{t}", bevel_box(f"{prefix}_LampBoxM_{t}", 0.50, 0.09, 0.25, mats["underframe"], 0.03), x, 0.02, z_lamp, (end * slope, 0, 0))
        for k, dx in enumerate((-0.115, 0.115)):
            mat = mats["headlight"] if k == (0 if side > 0 else 1) else mats["marker_red"]
            put(f"Lens_{t}_{k}", cyl_mesh(f"{prefix}_LensM_{t}_{k}", 0.080, 0.05, mat, 32, "Y"), x + dx, 0.062, z_lamp)
            ring = [(0.092 * math.cos(a), 0.0, 0.092 * math.sin(a)) for a in (2 * math.pi * q / 32 for q in range(32))]
            put(f"Bezel_{t}_{k}", tube_mesh(f"{prefix}_BezelM_{t}_{k}", ring, 0.013, mats["mech_steel"], 8, closed=True), x + dx, 0.085, z_lamp)
        # Grab irons
        gx = side * (width / 2 - 0.16)
        pts = [Vector((0, 0, -0.24)), Vector((0, end * 0.07, -0.22)), Vector((0, end * 0.07, 0.22)), Vector((0, 0, 0.24))]
        put(f"Grab_{t}", tube_mesh(f"{prefix}_GrabM_{t}", pts, 0.015, mats["mech_steel"], 10), gx, 0.0, z_lamp + 0.42)
        # Footstep
        put(f"Foot_{t}", _plain(f"{prefix}_FootM_{t}", 0.34, 0.12, 0.022, mats["mech_steel"]), x, 0.06, z_lamp - 0.22)
    bolts = [_tilted(x * width / 2 * 0.94, y_face + end * 0.004, z, slope, end) for x in (-1, 1) for z in [0.18 + 0.12 * k for k in range(int((z_sill - 0.2) / 0.12))]]
    bolts = [(x, y, base_z + z) for x, y, z in bolts]
    link_obj(f"{prefix}_NBolt", domes_mesh(f"{prefix}_NBoltM", bolts, 0.010, 0.008, (0, end, 0), mats["mech_steel"], 6), static_list=b)


def _buffer_beam(asm, half_l, car_w, base_z, mats):
    """Air hoses with gladhands, multiple-unit sockets, lifting lugs and anti-climber ribs."""
    z = base_z - 0.18
    for end, key in ((-1.0, "coupler_front"), (1.0, "coupler_rear")):
        b = asm.bucket(key)
        y = end * (half_l + 0.08)
        for i, x in enumerate((-0.74, -0.62, -0.38, 0.38, 0.62, 0.74)):
            drop = 0.42 + 0.05 * (i % 2)
            pts = []
            for q in range(13):
                s = q / 12
                pts.append((x + 0.03 * math.sin(s * math.pi), y + end * (0.05 + 0.13 * math.sin(s * math.pi * 0.85)), z - 0.10 - drop * s))
            link_obj(f"UMu_{key}_{i}", tube_mesh(f"UMuM_{key}_{i}", pts, 0.019, mats["rubber"], 10), static_list=b)
            link_obj(f"UMuV_{key}_{i}", cyl_mesh(f"UMuVM_{key}_{i}", 0.030, 0.09, mats["mech_steel"], 14, "Y"), (x, y + end * 0.02, z - 0.10), static_list=b)
            link_obj(f"UMuG_{key}_{i}", _plain(f"UMuGM_{key}_{i}", 0.05, 0.07, 0.07, mats["mech_steel"]), (pts[-1][0], pts[-1][1], pts[-1][2] - 0.03), static_list=b)
        for k in range(3):
            link_obj(f"UClimb_{key}_{k}", bevel_box(f"UClimbM_{key}_{k}", car_w * 0.62, 0.05, 0.022, mats["underframe"], 0.006, segments=2), (0, end * (half_l + 0.10), z + 0.09 + 0.045 * k), static_list=b)
        for x in (-1.36, 1.36):
            link_obj(f"ULug_{key}_{int(x * 100)}", cyl_mesh(f"ULugM_{key}_{int(x * 100)}", 0.06, 0.05, mats["mech_steel"], 20, "Y"), (x, y + end * 0.03, z + 0.04), static_list=b)


def _cab_roof(asm, mats, y, end, z):
    """Air conditioner, two trumpet horns and a whip antenna."""
    b = asm.bucket("roof")
    t = f"{int(y * 10)}"
    link_obj(f"UCabAC_{t}", bevel_box(f"UCabACM_{t}", 1.22, 0.92, 0.20, mats["roof"], 0.05), (0, y, z + 0.12), static_list=b)
    grille = _plain(f"UCabACGM_{t}", 0.020, 0.74, 0.014, mats["grille"])
    for k in range(18):
        link_obj(f"UCabACG_{t}_{k}", grille, (-0.42 + 0.05 * k, y, z + 0.225), static_list=b)
    for k, (x, length) in enumerate(((-0.86, 0.42), (-0.72, 0.32))):
        horn = cyl_mesh(f"UHornM_{t}_{k}", 0.070, length, mats["mech_steel"], 24, "Y", r2=0.020)
        link_obj(f"UHorn_{t}_{k}", horn, (x, y + end * 0.15, z + 0.13), rot=(0, 0, 0 if end > 0 else math.pi), static_list=b)
        link_obj(f"UHornS_{t}_{k}", _plain(f"UHornSM_{t}_{k}", 0.04, 0.05, 0.10, mats["mech_steel"]), (x, y, z + 0.06), static_list=b)
    link_obj(f"UAnt_{t}", tube_mesh(f"UAntM_{t}", [(0.82, y, z + 0.02), (0.82, y, z + 0.40)], 0.010, mats["rubber"], 8), static_list=b)
    link_obj(f"UAntB_{t}", cyl_mesh(f"UAntBM_{t}", 0.05, 0.05, mats["mech_steel"], 18, "Z"), (0.82, y, z + 0.03), static_list=b)


def _louver_mesh_screens(asm, mats):
    """Vertical stiffeners in front of the radiator louvers."""
    body = asm.bucket("body")
    for ob in list(body):
        if "Rad" not in ob.name and "Eng" not in ob.name and "Vent" not in ob.name and "Lv" not in ob.name:
            continue
        ys = [v.co.y for v in ob.data.vertices]
        zs = [v.co.z for v in ob.data.vertices]
        if max(ys) - min(ys) < 1.2 or max(zs) - min(zs) < 0.5:
            continue
        side = 1.0 if ob.location.x > 0 else -1.0
        x = ob.location.x + side * 0.045
        n = max(2, int((max(ys) - min(ys)) / 0.42))
        bar = _plain(f"UM_{ob.name}_Bar", 0.014, 0.022, max(zs) - min(zs) - 0.08, mats["mech_steel"])
        for i in range(1, n):
            y = ob.location.y + min(ys) + (max(ys) - min(ys)) * i / n
            link_obj(f"U_{ob.name}_Bar_{i}", bar, (x, y, ob.location.z + (max(zs) + min(zs)) / 2), static_list=body)
        return_ring = [(x + side * 0.006, ob.location.y + (max(ys) - 0.04) * a, ob.location.z + (max(zs) - 0.04) * c) for a in (-1, 1) for c in (-1, 1)]
        link_obj(f"U_{ob.name}_Scr", domes_mesh(f"UM_{ob.name}_Scr", return_ring, 0.016, 0.014, (side, 0, 0), mats["mech_steel"], 8), static_list=body)


def _fuel_tank(asm, length_m, mats):
    b = asm.bucket("underframe")
    tank_l = max(3.0, length_m * 0.34)
    for side in (-1.0, 1.0):
        t = int(side)
        link_obj(f"UGaugeP_{t}", _plain(f"UGaugePM_{t}", 0.03, 0.10, 0.34, mats["mech_steel"]), (side * 1.10, tank_l * 0.22, RAIL_TOP_Z + 0.58), static_list=b)
        link_obj(f"UGauge_{t}", cyl_mesh(f"UGaugeM_{t}", 0.028, 0.26, mats["int_headrest_cream"], 12, "Z"), (side * 1.118, tank_l * 0.22, RAIL_TOP_Z + 0.58), static_list=b)
        n = 9
        seam = [(side * 1.093, -tank_l / 2 + 0.12 + (tank_l - 0.24) * i / n, RAIL_TOP_Z + z) for i in range(n + 1) for z in (0.36, 0.78)]
        link_obj(f"UTankBolt_{t}", domes_mesh(f"UTankBoltM_{t}", seam, 0.014, 0.012, (side, 0, 0), mats["mech_steel"], 6), static_list=b)
        for end in (-1.0, 1.0):
            y = end * (tank_l / 2 + 0.28)
            link_obj(f"UBatt_{t}_{int(end)}", bevel_box(f"UBattM_{t}_{int(end)}", 0.34, 0.46, 0.40, mats["underframe"], 0.02, segments=2), (side * 1.06, y, RAIL_TOP_Z + 0.64), static_list=b)
            for k in range(5):
                link_obj(f"UBattS_{t}_{int(end)}_{k}", _plain(f"UBattSM_{t}_{int(end)}_{k}", 0.016, 0.34, 0.016, mats["mech_steel"]), (side * 1.234, y, RAIL_TOP_Z + 0.54 + 0.05 * k), static_list=b)


def add_ultra_loco_fittings(spec, asm, length_m, car_w, base_z, body_h, mats):
    vid = spec["id"]
    half_l = length_m / 2.0
    _buffer_beam(asm, half_l, car_w, base_z, mats)
    _louver_mesh_screens(asm, mats)
    _fuel_tank(asm, length_m, mats)
    style = spec["bogieStyle"]
    axles = (-1.32, 0.0, 1.32) if style == "loco_cc_emd" else ((-1.26, 0.0, 1.26) if style == "loco_cc_ge" else (-0.82, 0.82))
    add_ultra_bogie_frames(asm, float(spec["bogiePivotOffsetMeters"]), mats, axles, is_loco=True)
    # (end, Y of the front face at deck height, rake, face width, window sill, lamp height, cab roof Y)
    fronts = {
        "CC203": [(-1.0, -(half_l - 0.20), 0.275, 2.30, 1.10, 0.52)],
        "CC205": [(-1.0, -(half_l - 0.375), 0.108, 2.44, 0.92, 0.44)],
        "CC201": [(-1.0, -(half_l - 0.425), 0.0, 1.80, 1.14, 0.52)],
        "BB303": [(e, e * (half_l - 0.35), 0.0, 1.78, 0.94, 0.42) for e in (-1.0, 1.0)],
        "BB304": [],
    }.get(vid, [])
    for end, y_face, slope, width, sill, lamp in fronts:
        _cab_front(asm, f"UF{int(end)}", end, y_face, slope, base_z, width, mats, sill, lamp)
    cab_roofs = {
        "CC203": [(-1.0, -(half_l - 3.75))],
        "CC205": [(-1.0, -(half_l - 3.95))],
        "CC201": [(-1.0, -(half_l - 3.65))],
        "BB303": [(-1.0, 1.95)],
        "BB304": [(-1.0, -1.15)],
    }.get(vid, [])
    top = base_z + body_h + (0.17 if vid == "CC205" else (0.02 if vid.startswith("BB") else 0.08))
    for end, y in cab_roofs:
        _cab_roof(asm, mats, y, end, top)
