"""
Blender CLI Production Pipeline: Indonesian Locomotives & Carriages (.glb)
==========================================================================
Exports high-detail, beveled, lightweight glTF 2.0 Binary (.glb) models for ALL 4 locomotives
(CC201, CC203, CC206, BB304) and ALL 10 carriages (K3_STD .. P_POWER) into:
    public/models/rolling_stock/<SPEC_ID>.glb

Coordinate alignment (Blender Z-up -> Three.js Y-up with export_yup=True):
  - Front of locomotive/carriage = -Y in Blender (+Z in Three.js)
  - Vertical height = +Z in Blender (+Y in Three.js), rail head top = 0.31m
  - Wheel sets named `WheelSet_*` so Three.js rotates them live at 60 FPS!

Usage:
    blender --background --python scripts/blender/build_rolling_stock.py
"""

import math
import os
import bmesh
import bpy
from mathutils import Matrix

RAIL_TOP_Z = 0.31
WHEEL_R = 0.44
CAR_W = 2.94


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, metallic=0.1, roughness=0.5, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if emission is not None and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = emission
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def mesh_from_bm(name, bm, mat):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    return mesh


def link(name, mesh, loc=(0.0, 0.0, 0.0), rot=(0.0, 0.0, 0.0), parent=None):
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if parent is not None:
        obj.parent = parent
    bpy.context.scene.collection.objects.link(obj)
    return obj


def box_mesh(name, sx, sy, sz, mat, bevel=0.04):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((sx, sy, sz, 1.0)))
    if bevel > 0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=min(bevel, sx * 0.22, sy * 0.22, sz * 0.22),
            segments=1,
            affect="EDGES",
            clamp_overlap=True,
        )
    return mesh_from_bm(name, bm, mat)


def cyl_mesh(name, r, depth, mat, segs=12, axis="Z"):
    bm = bmesh.new()
    rot_m = Matrix.Identity(4)
    if axis == "X":
        rot_m = Matrix.Rotation(math.pi / 2.0, 4, "Y")
    elif axis == "Y":
        rot_m = Matrix.Rotation(math.pi / 2.0, 4, "X")
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=r,
        radius2=r,
        depth=depth,
        matrix=rot_m,
    )
    return mesh_from_bm(name, bm, mat)


def curved_roof_mesh(name, width_x, length_y, height_z, mat):
    """Smooth 6-segment arched Indonesian carriage roof profile."""
    bm = bmesh.new()
    segs = 6
    hx = width_x / 2.0
    hy = length_y / 2.0
    front, back = [], []
    for i in range(segs + 1):
        t = i / segs
        x = -hx + width_x * t
        u = (t - 0.5) * 2.0
        z = height_z * (1.0 - u * u)
        front.append(bm.verts.new((x, -hy, z)))
        back.append(bm.verts.new((x, hy, z)))
    bf_l = bm.verts.new((-hx, -hy, 0.0))
    bf_r = bm.verts.new((hx, -hy, 0.0))
    bb_l = bm.verts.new((-hx, hy, 0.0))
    bb_r = bm.verts.new((hx, hy, 0.0))
    for i in range(segs):
        bm.faces.new((front[i], front[i + 1], back[i + 1], back[i]))
    bm.faces.new(front + [bf_r, bf_l])
    bm.faces.new(back[::-1] + [bb_l, bb_r])
    return mesh_from_bm(name, bm, mat)


def add_bogie(name_prefix, y_center, axle_count, mats):
    bogie_len = 3.55 if axle_count == 3 else 2.35
    link(
        f"{name_prefix}_Frame",
        box_mesh(f"{name_prefix}_FrameM", 1.92, bogie_len, 0.34, mats["bogie"], 0.04),
        (0.0, y_center, RAIL_TOP_Z + WHEEL_R + 0.08),
    )
    spring_m = cyl_mesh(f"{name_prefix}_SpringM", 0.14, 0.36, mats["spring"], 8, "Z")
    beam_m = box_mesh(f"{name_prefix}_BeamM", 0.18, bogie_len + 0.16, 0.38, mats["bogie"], 0.03)
    for side in (-1.0, 1.0):
        link(f"{name_prefix}_Beam_{int(side)}", beam_m, (side * 1.02, y_center, RAIL_TOP_Z + WHEEL_R + 0.02))
        for sy in (-0.32, 0.32):
            link(f"{name_prefix}_Spr_{int(side)}_{int(sy * 10)}", spring_m, (side * 1.04, y_center + sy, RAIL_TOP_Z + WHEEL_R + 0.22))

    wheel_m = cyl_mesh(f"{name_prefix}_WheelM", WHEEL_R, 0.15, mats["wheel"], 14, "X")
    axle_m = cyl_mesh(f"{name_prefix}_AxleM", 0.08, 1.56, mats["bogie"], 8, "X")
    offsets = (-1.22, 0.0, 1.22) if axle_count == 3 else (-0.78, 0.78)
    for i, oy in enumerate(offsets):
        ws = bpy.data.objects.new(f"WheelSet_{name_prefix}_{i}", None)
        ws.location = (0.0, y_center + oy, RAIL_TOP_Z + WHEEL_R)
        bpy.context.scene.collection.objects.link(ws)
        link(f"{name_prefix}_Ax_{i}", axle_m, (0.0, 0.0, 0.0), parent=ws)
        link(f"{name_prefix}_WL_{i}", wheel_m, (-0.62, 0.0, 0.0), parent=ws)
        link(f"{name_prefix}_WR_{i}", wheel_m, (0.62, 0.0, 0.0), parent=ws)


def make_common_mats():
    return {
        "body": make_mat("KaiBodyWhite", (0.96, 0.97, 0.99, 1.0), 0.22, 0.40),
        "stainless": make_mat("KaiStainless", (0.82, 0.85, 0.89, 1.0), 0.68, 0.26),
        "luxury": make_mat("KaiTitaniumLuxury", (0.12, 0.16, 0.24, 1.0), 0.65, 0.26),
        "power_steel": make_mat("GalvanizedSteel", (0.76, 0.80, 0.85, 1.0), 0.45, 0.42),
        "roof": make_mat("RoofSlate", (0.28, 0.33, 0.41, 1.0), 0.28, 0.56),
        "blue": make_mat("KaiOceanBlue", (0.0, 0.35, 0.61, 1.0), 0.20, 0.38),
        "orange": make_mat("KaiOrange", (0.93, 0.49, 0.0, 1.0), 0.16, 0.36),
        "gold": make_mat("LuxuryGold", (0.88, 0.68, 0.26, 1.0), 0.72, 0.24),
        "chassis": make_mat("ChassisDark", (0.11, 0.15, 0.21, 1.0), 0.38, 0.74),
        "bogie": make_mat("BogieIron", (0.13, 0.16, 0.21, 1.0), 0.40, 0.76),
        "wheel": make_mat("WheelSteel", (0.30, 0.35, 0.42, 1.0), 0.80, 0.34),
        "spring": make_mat("CoilSpring", (0.42, 0.47, 0.54, 1.0), 0.66, 0.48),
        "grille": make_mat("LouverGrille", (0.21, 0.25, 0.31, 1.0), 0.42, 0.70),
        "glass": make_mat("CabinGlass", (0.05, 0.09, 0.16, 1.0), 0.72, 0.12, (0.99, 0.94, 0.60, 1.0), 0.08),
        "headlight": make_mat("HeadlightLED", (1.0, 0.98, 0.88, 1.0), 0.0, 0.1, (1.0, 0.96, 0.75, 1.0), 1.8),
        "handrail": make_mat("YellowHandrail", (0.96, 0.64, 0.04, 1.0), 0.35, 0.38),
        "gangway": make_mat("RubberBordes", (0.08, 0.09, 0.12, 1.0), 0.08, 0.90),
    }


def export_glb(out_path):
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_materials="EXPORT",
        export_normals=True,
    )


def build_locomotive_glb(spec_id, length_m, out_dir):
    clear_scene()
    mats = make_common_mats()
    half_l = length_m / 2.0
    base_z = RAIL_TOP_Z + 1.26

    # Chassis, fuel tank, cowcatcher & sill stripe (Front is -Y in Blender -> +Z in Three.js)
    link("Chassis", box_mesh("ChassisM", CAR_W, length_m, 0.44, mats["chassis"], 0.05), (0.0, 0.0, RAIL_TOP_Z + 1.04))
    link("FuelTank", box_mesh("FuelTankM", 2.15, max(3.6, length_m * 0.34), 0.56, mats["chassis"], 0.06), (0.0, 0.0, RAIL_TOP_Z + 0.62))
    link("SillStripe", box_mesh("SillStripeM", CAR_W + 0.05, length_m - 0.12, 0.16, mats["orange"], 0.02), (0.0, 0.0, RAIL_TOP_Z + 1.28))

    for end in (-1.0, 1.0):
        link(f"Cowcatcher_{int(end)}", box_mesh(f"PlowM_{int(end)}", 2.58, 0.42, 0.58, mats["chassis"], 0.05), (0.0, end * (half_l - 0.10), RAIL_TOP_Z + 0.48), rot=(end * 0.22, 0.0, 0.0))
        link(f"WarnStripe_{int(end)}", box_mesh(f"WarnM_{int(end)}", 2.44, 0.46, 0.12, mats["handrail"], 0.02), (0.0, end * (half_l - 0.08), RAIL_TOP_Z + 0.52))
        link(f"Coupler_{int(end)}", box_mesh(f"CoupM_{int(end)}", 0.36, 0.52, 0.24, mats["chassis"], 0.03), (0.0, end * (half_l + 0.22), RAIL_TOP_Z + 0.86))

    axles = 2 if spec_id == "BB304" else 3
    bogie_y = length_m * 0.285
    add_bogie("FrontBogie", -bogie_y, axles, mats)
    add_bogie("RearBogie", bogie_y, axles, mats)

    if spec_id == "CC206":
        link("MainBody", box_mesh("CC206BodyM", CAR_W - 0.06, length_m - 2.2, 2.26, mats["body"], 0.10), (0.0, 0.0, base_z + 1.13))
        link("BlueBand", box_mesh("CC206BlueM", CAR_W - 0.01, length_m - 2.3, 0.56, mats["blue"], 0.02), (0.0, 0.0, base_z + 0.68))
        link("Roof", curved_roof_mesh("CC206RoofM", CAR_W - 0.20, length_m - 2.6, 0.34, mats["roof"]), (0.0, 0.0, base_z + 2.26))
        for fy in (-2.4, 2.4):
            link(f"CoolingFan_{int(fy)}", cyl_mesh(f"FanM_{int(fy)}", 0.78, 0.22, mats["grille"], 12, "Z"), (0.0, fy, base_z + 2.58))
        for end in (-1.0, 1.0):
            link(f"CabLow_{int(end)}", box_mesh(f"CabLowM_{int(end)}", CAR_W - 0.08, 1.48, 1.38, mats["body"], 0.12), (0.0, end * (half_l - 0.85), base_z + 0.69))
            link(f"CabUp_{int(end)}", box_mesh(f"CabUpM_{int(end)}", CAR_W - 0.14, 1.24, 0.94, mats["body"], 0.12), (0.0, end * (half_l - 1.05), base_z + 1.76), rot=(-end * 0.14, 0.0, 0.0))
            link(f"Windshield_{int(end)}", box_mesh(f"GlassM_{int(end)}", CAR_W - 0.36, 0.18, 0.68, mats["glass"], 0.02), (0.0, end * (half_l - 0.42), base_z + 1.74), rot=(-end * 0.20, 0.0, 0.0))
            for sx in (-0.72, 0.72):
                link(f"Headlight_{int(end)}_{int(sx * 10)}", box_mesh(f"HLM_{int(end)}_{int(sx * 10)}", 0.32, 0.10, 0.18, mats["headlight"], 0.02), (sx, end * (half_l - 0.06), base_z + 0.56))
    elif spec_id == "CC203":
        link("Cab", box_mesh("CC203CabM", CAR_W - 0.08, 2.85, 2.22, mats["body"], 0.10), (0.0, -(half_l - 3.6), base_z + 1.11))
        link("NoseBase", box_mesh("CC203NoseM", CAR_W - 0.18, 2.35, 1.32, mats["body"], 0.14), (0.0, -(half_l - 1.35), base_z + 0.66))
        link("NoseSlope", box_mesh("CC203SlopeM", CAR_W - 0.24, 1.90, 0.92, mats["blue"], 0.12), (0.0, -(half_l - 1.72), base_z + 1.36), rot=(-0.42, 0.0, 0.0))
        link("Windshield", box_mesh("CC203GlassM", CAR_W - 0.36, 0.18, 0.72, mats["glass"], 0.02), (0.0, -(half_l - 2.15), base_z + 1.76), rot=(-0.28, 0.0, 0.0))
        hood_l = length_m - 5.25
        link("LongHood", box_mesh("CC203HoodM", 2.04, hood_l, 1.96, mats["body"], 0.08), (0.0, half_l - hood_l / 2.0 - 0.55, base_z + 0.98))
        link("HoodBlue", box_mesh("CC203HBlueM", 2.08, hood_l - 0.2, 0.50, mats["blue"], 0.02), (0.0, half_l - hood_l / 2.0 - 0.55, base_z + 0.62))
        link("Roof", curved_roof_mesh("CC203RoofM", 2.02, hood_l + 2.6, 0.26, mats["roof"]), (0.0, 0.7, base_z + 2.04))
        for sx in (-0.58, 0.58):
            link(f"HL_{int(sx * 10)}", box_mesh(f"CC203HLM_{int(sx * 10)}", 0.28, 0.12, 0.20, mats["headlight"], 0.02), (sx, -(half_l - 0.16), base_z + 0.72))
    elif spec_id == "BB304":
        link("Cab", box_mesh("BB304CabM", CAR_W - 0.10, 2.65, 2.22, mats["body"], 0.10), (0.0, -1.35, base_z + 1.11))
        link("CabRoof", curved_roof_mesh("BB304RoofM", CAR_W - 0.14, 2.80, 0.26, mats["roof"]), (0.0, -1.35, base_z + 2.22))
        link("FrontHood", box_mesh("BB304FHM", 2.05, 3.60, 1.46, mats["body"], 0.08), (0.0, -(half_l - 2.15), base_z + 0.73))
        link("RearHood", box_mesh("BB304RHM", 2.05, 5.60, 1.56, mats["body"], 0.08), (0.0, half_l - 3.15, base_z + 0.78))
        link("BlueBand", box_mesh("BB304BlueM", 2.10, length_m - 1.2, 0.44, mats["blue"], 0.02), (0.0, 0.0, base_z + 0.54))
        link("FloodSnorkel", box_mesh("BB304SnorkM", 0.90, 1.10, 0.44, mats["grille"], 0.05), (0.0, 2.6, base_z + 1.76))
        for end in (-1.0, 1.0):
            link(f"CabGlass_{int(end)}", box_mesh(f"BBGlass_{int(end)}", CAR_W - 0.44, 0.14, 0.62, mats["glass"], 0.02), (0.0, -1.35 + end * 1.32, base_z + 1.74))
            link(f"HL_{int(end)}", box_mesh(f"BBHL_{int(end)}", 0.36, 0.12, 0.24, mats["headlight"], 0.02), (0.0, end * (half_l - 0.34), base_z + 0.92))
    else:
        # CC201 Classic U18C
        link("ShortHood", box_mesh("CC201SHM", 2.14, 2.20, 1.52, mats["body"], 0.08), (0.0, -(half_l - 1.45), base_z + 0.76))
        link("ShortBlue", box_mesh("CC201SBM", 2.18, 2.22, 0.46, mats["blue"], 0.02), (0.0, -(half_l - 1.45), base_z + 0.58))
        link("Cab", box_mesh("CC201CabM", CAR_W - 0.08, 2.60, 2.24, mats["body"], 0.10), (0.0, -(half_l - 3.7), base_z + 1.12))
        hood_l = length_m - 5.35
        link("LongHood", box_mesh("CC201LHM", 2.02, hood_l, 1.98, mats["body"], 0.08), (0.0, half_l - hood_l / 2.0 - 0.5, base_z + 0.99))
        link("LongBlue", box_mesh("CC201LBM", 2.06, hood_l, 0.48, mats["blue"], 0.02), (0.0, half_l - hood_l / 2.0 - 0.5, base_z + 0.58))
        link("Roof", curved_roof_mesh("CC201RoofM", 2.12, length_m - 3.0, 0.24, mats["roof"]), (0.0, 0.95, base_z + 2.18))
        link("Windshield", box_mesh("CC201GlassM", CAR_W - 0.36, 0.14, 0.62, mats["glass"], 0.02), (0.0, -(half_l - 2.38), base_z + 1.80))
        for sx in (-0.46, 0.46):
            link(f"HL_{int(sx * 10)}", box_mesh(f"CC201HLM_{int(sx * 10)}", 0.24, 0.12, 0.22, mats["headlight"], 0.02), (sx, -(half_l - 0.32), base_z + 0.92))

    # Rooftop twin horns & cab handrails
    horn_m = cyl_mesh("HornM", 0.06, 0.44, mats["stainless"], 8, "Y")
    for hx in (-0.26, 0.26):
        link(f"Horn_{int(hx * 10)}", horn_m, (hx, -(half_l - 3.0), base_z + 2.52))
    rail_m = box_mesh("HandrailM", 0.05, 0.05, 1.15, mats["handrail"], 0.01)
    for side in (-1.0, 1.0):
        link(f"Handrail_{int(side)}", rail_m, (side * (CAR_W / 2.0 + 0.03), -(half_l - 2.4), base_z + 0.95))

    out_path = os.path.join(out_dir, f"{spec_id}.glb")
    export_glb(out_path)
    return os.path.getsize(out_path) / 1024.0


def build_carriage_glb(spec_id, out_dir):
    clear_scene()
    mats = make_common_mats()
    length_m = 20.0
    half_l = length_m / 2.0
    base_z = RAIL_TOP_Z + 1.16
    body_h = 2.28

    is_luxury = spec_id == "K1_LUXURY"
    is_power = spec_id == "P_POWER"
    is_dining = spec_id == "M1_DINING"
    is_dining_power = spec_id == "MP_DINING_POWER"
    is_stainless = spec_id in ("K3_PREM", "K3_NEWGEN", "K1_GEN2", "K1_EXEC", "M1_DINING", "MP_DINING_POWER")

    body_mat = mats["luxury"] if is_luxury else mats["power_steel"] if is_power else mats["stainless"] if is_stainless else mats["body"]
    stripe1 = mats["gold"] if is_luxury else mats["orange"] if (is_dining or is_dining_power) else mats["blue"]
    stripe2 = mats["body"] if is_luxury else mats["blue"] if (is_dining or is_dining_power) else mats["orange"]

    # Underframe, equipment box, Bo-Bo bogies & end gangway bellows
    link("Underframe", box_mesh("UnderM", CAR_W - 0.14, length_m - 0.2, 0.42, mats["chassis"], 0.04), (0.0, 0.0, RAIL_TOP_Z + 0.96))
    link("UnderBox", box_mesh("UnderBoxM", 1.9, 5.4, 0.46, mats["chassis"], 0.05), (0.0, 0.0, RAIL_TOP_Z + 0.62))
    add_bogie("FrontBogie", -6.8, 2, mats)
    add_bogie("RearBogie", 6.8, 2, mats)

    # Main coach shell + smooth 6-segment arched roof + end bellows
    link("CoachBody", box_mesh("CoachBodyM", CAR_W, length_m - 0.45, body_h, body_mat, 0.09), (0.0, 0.0, base_z + body_h / 2.0))
    link("CoachRoof", curved_roof_mesh("CoachRoofM", CAR_W - 0.08, length_m - 0.48, 0.44, mats["roof"]), (0.0, 0.0, base_z + body_h))
    link("StripeMain", box_mesh("Stripe1M", CAR_W + 0.03, length_m - 0.50, 0.34, stripe1, 0.01), (0.0, 0.0, base_z + 0.38))
    link("StripeAccent", box_mesh("Stripe2M", CAR_W + 0.04, length_m - 0.50, 0.14, stripe2, 0.01), (0.0, 0.0, base_z + 0.66))

    bellows_m = box_mesh("BellowsM", 1.44, 0.58, 2.06, mats["gangway"], 0.06)
    for end in (-1.0, 1.0):
        link(f"Bellows_{int(end)}", bellows_m, (0.0, end * (half_l - 0.08), base_z + 1.08))

    # Distinct Window & Equipment Architecture per Carriage Class
    win_z = base_z + 1.46
    side_x = CAR_W / 2.0 + 0.02

    if is_power:
        louver_m = box_mesh("PowerLouverM", 0.07, 3.3, 1.12, mats["grille"], 0.02)
        for side in (-1.0, 1.0):
            for ly in (-4.6, 0.0, 4.6):
                link(f"Louver_{int(side)}_{int(ly)}", louver_m, (side * side_x, ly, base_z + 1.38))
        muffler_m = cyl_mesh("MufflerM", 0.30, 0.48, mats["grille"], 10, "Z")
        for ey in (-3.4, 3.4):
            link(f"Muffler_{int(ey)}", muffler_m, (0.0, ey, base_z + body_h + 0.56))
    elif is_dining_power:
        win_m = box_mesh("MPWinM", 0.06, 1.42, 0.86, mats["glass"], 0.01)
        louver_m = box_mesh("MPLouverM", 0.07, 2.8, 1.08, mats["grille"], 0.02)
        for side in (-1.0, 1.0):
            for i in range(4):
                link(f"Win_{int(side)}_{i}", win_m, (side * side_x, -(1.4 + i * 1.85), win_z))
            for ly in (2.4, 6.0):
                link(f"Louver_{int(side)}_{int(ly)}", louver_m, (side * side_x, ly, base_z + 1.38))
        link("Stack", cyl_mesh("MPStackM", 0.28, 0.44, mats["grille"], 10, "Z"), (0.0, 4.4, base_z + body_h + 0.54))
    elif is_dining:
        win_m = box_mesh("M1WinM", 0.06, 1.38, 0.88, mats["glass"], 0.01)
        for side in (-1.0, 1.0):
            for i in range(5):
                link(f"Win_{int(side)}_{i}", win_m, (side * side_x, -(0.2 + i * 1.75), win_z))
        link("KitchenHood", box_mesh("KitchenHoodM", 1.5, 3.6, 0.28, mats["grille"], 0.04), (0.0, 4.4, base_z + body_h + 0.48))
    elif spec_id in ("K3_NEWGEN", "K1_EXEC"):
        ribbon_m = box_mesh("RibbonWinM", 0.06, length_m - 4.2, 0.88, mats["glass"], 0.01)
        for side in (-1.0, 1.0):
            link(f"Ribbon_{int(side)}", ribbon_m, (side * side_x, 0.0, win_z))
    elif spec_id == "K1_GEN2":
        # Signature 10 individual airplane-style windows
        win_m = box_mesh("PlaneWinM", 0.06, 0.78, 0.62, mats["glass"], 0.06)
        for side in (-1.0, 1.0):
            for i in range(10):
                link(f"PlaneWin_{int(side)}_{i}", win_m, (side * side_x, -6.75 + i * 1.5, win_z))
    elif is_luxury:
        frame_m = box_mesh("LuxFrameM", 0.05, 1.92, 0.96, mats["gold"], 0.02)
        win_m = box_mesh("LuxWinM", 0.07, 1.78, 0.84, mats["glass"], 0.02)
        for side in (-1.0, 1.0):
            for i in range(6):
                wy = -6.25 + i * 2.5
                link(f"Frame_{int(side)}_{i}", frame_m, (side * (side_x - 0.006), wy, win_z))
                link(f"Win_{int(side)}_{i}", win_m, (side * side_x, wy, win_z))
    else:
        count = 9 if spec_id == "K3_STD" else 8
        span = length_m - 4.4
        step = span / count
        win_m = box_mesh("StdWinM", 0.06, step * 0.74, 0.84, mats["glass"], 0.02)
        for side in (-1.0, 1.0):
            for i in range(count):
                wy = -span / 2.0 + step * (i + 0.5)
                link(f"Win_{int(side)}_{i}", win_m, (side * side_x, wy, win_z))

    # Roof AC units for non-power carriages
    if not is_power:
        ac_m = box_mesh("ACPodM", 1.82, 2.45, 0.28, mats["stainless"], 0.06)
        for ay in (-4.6, 4.6):
            link(f"AC_{int(ay)}", ac_m, (0.0, ay, base_z + body_h + 0.46))

    # Vestibule boarding grab rails
    rail_m = box_mesh("DoorRailM", 0.05, 0.05, 1.05, mats["handrail"], 0.01)
    for side in (-1.0, 1.0):
        for dy in (-half_l + 1.25, half_l - 1.25):
            link(f"DoorRail_{int(side)}_{int(dy)}", rail_m, (side * (CAR_W / 2.0 + 0.04), dy, base_z + 0.92))

    out_path = os.path.join(out_dir, f"{spec_id}.glb")
    export_glb(out_path)
    return os.path.getsize(out_path) / 1024.0


def main():
    out_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../public/models/rolling_stock"))
    os.makedirs(out_dir, exist_ok=True)

    locos = [
        ("CC201", 14.2),
        ("CC203", 15.2),
        ("CC206", 15.8),
        ("BB304", 13.4),
    ]
    carriages = [
        "K3_STD",
        "K3_PREM",
        "K3_NEWGEN",
        "K1_GEN1",
        "K1_GEN2",
        "K1_EXEC",
        "K1_LUXURY",
        "M1_DINING",
        "MP_DINING_POWER",
        "P_POWER",
    ]

    total_kb = 0.0
    for spec_id, length_m in locos:
        kb = build_locomotive_glb(spec_id, length_m, out_dir)
        total_kb += kb
        print(f"[BLENDER CLI] Loco {spec_id}.glb -> {kb:.1f} KB")

    for spec_id in carriages:
        kb = build_carriage_glb(spec_id, out_dir)
        total_kb += kb
        print(f"[BLENDER CLI] Carriage {spec_id}.glb -> {kb:.1f} KB")

    print(f"[BLENDER CLI] Exported all {len(locos) + len(carriages)} rolling stock GLBs ({total_kb:.1f} KB total).")


if __name__ == "__main__":
    main()
