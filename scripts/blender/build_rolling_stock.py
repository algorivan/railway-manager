"""
Blender CLI Production Pipeline (v2 — el4cteo/blender-skills PBR & Hard-Surface Edition)
========================================================================================
Remodels ALL 4 Indonesian locomotives (CC201, CC203, CC206, BB304) and ALL 10 carriages
(K3_STD .. P_POWER) into high-detail, draw-call-merged glTF 2.0 Binary (.glb) assets:
  - Measured PBR materials (brushed gleaming INKA stainless steel w/ metallic=0.92 + clearcoat,
    glossy clearcoat KAI enamel paint, anodized titanium luxury, matte-black window gaskets)
  - Packed procedural numpy micro-grain brushed stainless & KAI wave/swoosh motif textures
  - Detailed 3D recessed window frames (bezel + gasket + recessed tinted glass + mullions)
  - Newest series (K3_NEWGEN, K1_EXEC, K1_LUXURY) feature dual LED Running-Text board housings
    (center-top above windows + center-mid side destination display) animated live in Three.js
  - Detailed locomotive cabs (brow visor, recessed windshields, 3D wipers, mirrors, number boards,
    walkway safety railings) + 3D side slatted engine louvers + rooftop recessed cooling fan shrouds
    with fan blades, dynamic-brake grilles & diesel exhaust stacks
  - Static parts joined into one multi-material mesh (UnitBody) for minimal GPU draw calls,
    while WheelSet_* empties remain separate for live 60 FPS wheel rotation!

Usage:
    blender --background --python scripts/blender/build_rolling_stock.py
"""

import math
import os
import bmesh
import bpy
import numpy as np
from mathutils import Matrix

RAIL_TOP_Z = 0.31
WHEEL_R = 0.44
CAR_W = 2.94


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_packed_steel_grain_image(name, width=512, height=128, base_rgb=(0.82, 0.85, 0.89), stripe_mode="kai"):
    """
    Generates a crisp procedural brushed stainless steel + KAI wave/motif livery texture
    using Blender's built-in numpy and packs it directly into the .glb!
    """
    arr = np.zeros((height, width, 4), dtype=np.float32)
    arr[:, :, 0] = base_rgb[0]
    arr[:, :, 1] = base_rgb[1]
    arr[:, :, 2] = base_rgb[2]
    arr[:, :, 3] = 1.0

    # Horizontal brushed metallic micro-grain (anisotropic steel sheen)
    rng = np.random.default_rng(42)
    row_var = rng.normal(0.0, 0.022, size=(height, 1, 1)).astype(np.float32)
    col_var = rng.normal(0.0, 0.008, size=(height, width, 1)).astype(np.float32)
    grain = row_var + col_var
    arr[:, :, :3] = np.clip(arr[:, :, :3] + grain, 0.04, 0.98)

    # Subtle vertical panel seam lines
    for sx in (36, width - 36, width // 2):
        arr[:, max(0, sx - 1):min(width, sx + 1), :3] *= 0.84

    # Livery motif bands along lower third of UV (y=0 is bottom in Blender image buffer)
    if stripe_mode == "kai":
        # KAI Ocean Blue + Orange dynamic ribbon & angled diagonal swoosh motif
        arr[18:36, :, :3] = (0.0, 0.28, 0.56)
        arr[10:18, :, :3] = (0.90, 0.42, 0.02)
        for y in range(10, 42):
            shift = int((y - 10) * 1.1)
            x1 = 44 + shift
            x2 = width - 70 - shift
            arr[y, x1:x1 + 22, :3] = (0.94, 0.46, 0.02)
            arr[y, x2:x2 + 22, :3] = (0.0, 0.34, 0.64)
    elif stripe_mode == "stainless_corrugated":
        # Gleaming stainless corrugated fluting bands + KAI ocean/orange lower accent
        for y in range(6, 52, 5):
            arr[y:y + 2, :, :3] *= 0.82
            arr[y + 2:y + 4, :, :3] = np.clip(arr[y + 2:y + 4, :, :3] * 1.09, 0.0, 0.99)
        arr[16:30, :, :3] = (0.0, 0.30, 0.58)
        arr[10:16, :, :3] = (0.92, 0.44, 0.02)
    elif stripe_mode == "luxury":
        # Dark anodized titanium + gleaming champagne gold double pinstripe
        arr[18:28, :, :3] = (0.86, 0.66, 0.24)
        arr[31:35, :, :3] = (0.96, 0.93, 0.84)
    elif stripe_mode == "dining":
        # KAI Restorasi energetic orange-blue culinary stripe motif
        arr[14:34, :, :3] = (0.92, 0.42, 0.02)
        arr[8:14, :, :3] = (0.0, 0.28, 0.56)
        arr[36:40, :, :3] = (0.96, 0.72, 0.22)
    elif stripe_mode == "power":
        # Industrial galvanized panels + yellow/black hazard diagonal accents at ends
        arr[14:26, :, :3] = (0.0, 0.30, 0.56)
        for y in range(6, 20):
            for x in list(range(8, 52)) + list(range(width - 52, width - 8)):
                if ((x + y) // 8) % 2 == 0:
                    arr[y, x, :3] = (0.94, 0.66, 0.04)
                else:
                    arr[y, x, :3] = (0.12, 0.14, 0.16)

    img = bpy.data.images.new(name=name, width=width, height=height, alpha=False)
    img.pixels.foreach_set(arr.ravel())
    img.pack()
    return img


def make_pbr_mat(
    name,
    rgba,
    metallic=0.0,
    roughness=0.5,
    coat=0.0,
    coat_roughness=0.06,
    emission=None,
    emission_strength=0.0,
    image=None,
):
    """Creates a calibrated Principled BSDF material matching el4cteo/blender-skills pbr-values.md."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf:
        if image is not None:
            tex = nt.nodes.new("ShaderNodeTexImage")
            tex.image = image
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        else:
            bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if "Coat Weight" in bsdf.inputs and coat > 0.0:
            bsdf.inputs["Coat Weight"].default_value = coat
            bsdf.inputs["Coat Roughness"].default_value = coat_roughness
        if emission is not None and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = emission
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def create_mesh_with_box_uv(name, bm, mat, uv_scale=0.18):
    """Generates clean box-projected UVs on bmesh faces before converting to Blender Mesh."""
    uv_layer = bm.loops.layers.uv.verify()
    bm.normal_update()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if ax >= ay and ax >= az:
                u, v = co.y * uv_scale + 0.5, co.z * uv_scale + 0.5
            elif ay >= ax and ay >= az:
                u, v = co.x * uv_scale + 0.5, co.z * uv_scale + 0.5
            else:
                u, v = co.x * uv_scale + 0.5, co.y * uv_scale + 0.5
            loop[uv_layer].uv = (u, v)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    return mesh


def link(name, mesh, loc=(0.0, 0.0, 0.0), rot=(0.0, 0.0, 0.0), parent=None, static_list=None):
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if parent is not None:
        obj.parent = parent
    bpy.context.scene.collection.objects.link(obj)
    if static_list is not None:
        static_list.append(obj)
    return obj


def box_mesh(name, sx, sy, sz, mat, bevel=0.035, uv_scale=0.16):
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
    return create_mesh_with_box_uv(name, bm, mat, uv_scale=uv_scale)


def coach_shell_mesh(name, sx, sy, sz, mat):
    """Beveled coach body shell with exact side-face UVs (0..1 along length & height) for crisp KAI motifs."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((sx, sy, sz, 1.0)))
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.08, segments=1, affect="EDGES", clamp_overlap=True)
    uv_layer = bm.loops.layers.uv.verify()
    bm.normal_update()
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            u = (co.y / max(0.01, sy)) + 0.5
            v = (co.z / max(0.01, sz)) + 0.5
            loop[uv_layer].uv = (max(0.0, min(1.0, u)), max(0.0, min(1.0, v)))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    return mesh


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
    return create_mesh_with_box_uv(name, bm, mat)


def curved_roof_mesh(name, width_x, length_y, height_z, mat):
    """Smooth 8-segment arched Indonesian railcar roof."""
    bm = bmesh.new()
    segs = 8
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
    return create_mesh_with_box_uv(name, bm, mat)


def join_static_meshes(objs, name="UnitBody"):
    """
    Draw-call optimization from el4cteo/blender-game-optimization:
    Merges all static body/frame/louver/trim objects into ONE clean multi-material mesh!
    """
    if len(objs) <= 1:
        return
    bpy.ops.object.select_all(action="DESELECT")
    for ob in objs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name


def make_common_mats():
    img_kai = make_packed_steel_grain_image("TexKaiEnamel", 512, 128, (0.90, 0.92, 0.95), "kai")
    img_ss_corr = make_packed_steel_grain_image("TexStainlessCorr", 512, 128, (0.78, 0.80, 0.83), "stainless_corrugated")
    img_ss_satin = make_packed_steel_grain_image("TexStainlessSatin", 512, 128, (0.82, 0.84, 0.87), "kai")
    img_lux = make_packed_steel_grain_image("TexTitaniumLux", 512, 128, (0.16, 0.20, 0.27), "luxury")
    img_dining = make_packed_steel_grain_image("TexDiningKAI", 512, 128, (0.80, 0.82, 0.86), "dining")
    img_power = make_packed_steel_grain_image("TexPowerSteel", 512, 128, (0.70, 0.74, 0.78), "power")

    return {
        # Calibrated PBR values per el4cteo/blender-pbr-materials/references/pbr-values.md
        "body_paint": make_pbr_mat("KaiBodyWhite", (0.88, 0.90, 0.93, 1.0), metallic=0.06, roughness=0.34, coat=1.0, coat_roughness=0.06, image=img_kai),
        "body_solid": make_pbr_mat("KaiBodySolid", (0.88, 0.90, 0.93, 1.0), metallic=0.06, roughness=0.34, coat=1.0, coat_roughness=0.06),
        "stainless_corr": make_pbr_mat("KaiStainlessCorr", (0.78, 0.80, 0.83, 1.0), metallic=0.90, roughness=0.25, coat=0.35, coat_roughness=0.08, image=img_ss_corr),
        "stainless_satin": make_pbr_mat("KaiStainlessSatin", (0.82, 0.84, 0.87, 1.0), metallic=0.92, roughness=0.22, coat=0.45, coat_roughness=0.06, image=img_ss_satin),
        "luxury": make_pbr_mat("KaiTitaniumLuxury", (0.17, 0.20, 0.27, 1.0), metallic=0.86, roughness=0.26, coat=0.65, coat_roughness=0.05, image=img_lux),
        "dining_ss": make_pbr_mat("KaiDiningSteel", (0.80, 0.82, 0.86, 1.0), metallic=0.88, roughness=0.24, coat=0.35, coat_roughness=0.07, image=img_dining),
        "power_steel": make_pbr_mat("GalvanizedSteel", (0.68, 0.72, 0.76, 1.0), metallic=0.72, roughness=0.40, image=img_power),
        "chrome": make_pbr_mat("BrushedChrome", (0.86, 0.87, 0.89, 1.0), metallic=0.96, roughness=0.16),
        "alu_frame": make_pbr_mat("WindowAluFrame", (0.74, 0.77, 0.80, 1.0), metallic=0.85, roughness=0.28),
        "rubber": make_pbr_mat("WindowRubberGasket", (0.09, 0.10, 0.11, 1.0), metallic=0.0, roughness=0.88),
        "roof": make_pbr_mat("RoofSlate", (0.28, 0.32, 0.38, 1.0), metallic=0.24, roughness=0.58),
        "blue": make_pbr_mat("KaiOceanBlue", (0.0, 0.28, 0.56, 1.0), metallic=0.10, roughness=0.34, coat=0.9, coat_roughness=0.06),
        "orange": make_pbr_mat("KaiOrange", (0.91, 0.42, 0.02, 1.0), metallic=0.08, roughness=0.32, coat=0.9, coat_roughness=0.06),
        "gold": make_pbr_mat("LuxuryGold", (0.94, 0.72, 0.26, 1.0), metallic=0.96, roughness=0.20),
        "chassis": make_pbr_mat("ChassisDark", (0.11, 0.14, 0.18, 1.0), metallic=0.42, roughness=0.76),
        "bogie": make_pbr_mat("BogieIron", (0.13, 0.15, 0.19, 1.0), metallic=0.48, roughness=0.72),
        "wheel": make_pbr_mat("WheelSteel", (0.48, 0.50, 0.54, 1.0), metallic=0.92, roughness=0.26),
        "spring": make_pbr_mat("CoilSpring", (0.38, 0.43, 0.49, 1.0), metallic=0.72, roughness=0.44),
        "louver_dark": make_pbr_mat("EngineVentDark", (0.06, 0.07, 0.09, 1.0), metallic=0.25, roughness=0.86),
        "louver_slat": make_pbr_mat("EngineVentSlat", (0.30, 0.35, 0.42, 1.0), metallic=0.72, roughness=0.42),
        "glass": make_pbr_mat("CabinGlass", (0.04, 0.08, 0.14, 1.0), metallic=0.18, roughness=0.05, coat=1.0, coat_roughness=0.02, emission=(0.99, 0.92, 0.60, 1.0), emission_strength=0.08),
        "headlight": make_pbr_mat("HeadlightLED", (1.0, 0.98, 0.88, 1.0), metallic=0.0, roughness=0.08, emission=(1.0, 0.96, 0.75, 1.0), emission_strength=2.2),
        "numboard": make_pbr_mat("NumberBoardLED", (0.96, 0.96, 0.98, 1.0), metallic=0.0, roughness=0.2, emission=(0.95, 0.97, 1.0, 1.0), emission_strength=0.75),
        "handrail": make_pbr_mat("YellowHandrail", (0.95, 0.64, 0.04, 1.0), metallic=0.28, roughness=0.34, coat=0.6),
        "gangway": make_pbr_mat("RubberBordes", (0.08, 0.09, 0.11, 1.0), metallic=0.0, roughness=0.92),
        "led_housing": make_pbr_mat("LedSignHousing", (0.06, 0.08, 0.11, 1.0), metallic=0.35, roughness=0.42),
    }


def add_bogie(name_prefix, y_center, axle_count, mats, static_objs):
    bogie_len = 3.60 if axle_count == 3 else 2.40
    link(
        f"{name_prefix}_Frame",
        box_mesh(f"{name_prefix}_FrameM", 1.92, bogie_len, 0.34, mats["bogie"], 0.04),
        (0.0, y_center, RAIL_TOP_Z + WHEEL_R + 0.08),
        static_list=static_objs,
    )
    spring_m = cyl_mesh(f"{name_prefix}_SpringM", 0.14, 0.36, mats["spring"], 8, "Z")
    beam_m = box_mesh(f"{name_prefix}_BeamM", 0.20, bogie_len + 0.18, 0.38, mats["bogie"], 0.035)
    brake_m = cyl_mesh(f"{name_prefix}_BrakeM", 0.12, 0.28, mats["chassis"], 8, "Y")

    for side in (-1.0, 1.0):
        link(f"{name_prefix}_Beam_{int(side)}", beam_m, (side * 1.02, y_center, RAIL_TOP_Z + WHEEL_R + 0.02), static_list=static_objs)
        for sy in (-0.34, 0.34):
            link(f"{name_prefix}_Spr_{int(side)}_{int(sy * 10)}", spring_m, (side * 1.04, y_center + sy, RAIL_TOP_Z + WHEEL_R + 0.22), static_list=static_objs)
        link(f"{name_prefix}_Brake_{int(side)}", brake_m, (side * 0.96, y_center + bogie_len * 0.34, RAIL_TOP_Z + WHEEL_R + 0.12), static_list=static_objs)

    # Keep WheelSet_* un-joined so Three.js rotates them live!
    wheel_m = cyl_mesh(f"{name_prefix}_WheelM", WHEEL_R, 0.15, mats["wheel"], 16, "X")
    flange_m = cyl_mesh(f"{name_prefix}_FlangeM", WHEEL_R + 0.045, 0.035, mats["wheel"], 16, "X")
    axle_m = cyl_mesh(f"{name_prefix}_AxleM", 0.085, 1.56, mats["bogie"], 8, "X")
    offsets = (-1.22, 0.0, 1.22) if axle_count == 3 else (-0.78, 0.78)
    for i, oy in enumerate(offsets):
        ws = bpy.data.objects.new(f"WheelSet_{name_prefix}_{i}", None)
        ws.location = (0.0, y_center + oy, RAIL_TOP_Z + WHEEL_R)
        bpy.context.scene.collection.objects.link(ws)
        link(f"{name_prefix}_Ax_{i}", axle_m, (0.0, 0.0, 0.0), parent=ws)
        for sx in (-1.0, 1.0):
            link(f"{name_prefix}_W_{i}_{int(sx)}", wheel_m, (sx * 0.60, 0.0, 0.0), parent=ws)
            link(f"{name_prefix}_F_{i}_{int(sx)}", flange_m, (sx * 0.51, 0.0, 0.0), parent=ws)


def add_detailed_louver_bay(prefix, x_pos, y_center, z_center, length_y, height_z, side_sign, mats, static_objs):
    """Recessed 3D engine ventilation bay with dark interior backing + horizontal slatted louver blades."""
    link(
        f"{prefix}_Back",
        box_mesh(f"{prefix}_BackM", 0.04, length_y, height_z, mats["louver_dark"], 0.005),
        (x_pos, y_center, z_center),
        static_list=static_objs,
    )
    # Top & bottom outer bezel frame
    frame_h = 0.045
    for fz in (-height_z / 2.0, height_z / 2.0):
        link(
            f"{prefix}_Frm_{int(fz * 100)}",
            box_mesh(f"{prefix}_FrmM", 0.08, length_y + 0.06, frame_h, mats["alu_frame"], 0.01),
            (x_pos + side_sign * 0.015, y_center, z_center + fz),
            static_list=static_objs,
        )
    # 3D angled louver slats
    slat_count = max(4, int(height_z / 0.13))
    slat_m = box_mesh(f"{prefix}_SlatM", 0.065, length_y - 0.08, 0.032, mats["louver_slat"], 0.004)
    for i in range(slat_count):
        sz = z_center - height_z * 0.42 + (height_z * 0.84) * (i / max(1, slat_count - 1))
        link(f"{prefix}_Slat_{i}", slat_m, (x_pos + side_sign * 0.02, y_center, sz), rot=(0.0, side_sign * 0.35, 0.0), static_list=static_objs)


def add_rooftop_radiator_fan(prefix, y_pos, z_top, radius, mats, static_objs):
    """Recessed rooftop radiator fan shroud with interior 4-blade rotor & protective ring."""
    link(f"{prefix}_Shroud", cyl_mesh(f"{prefix}_ShrM", radius, 0.18, mats["louver_slat"], 14, "Z"), (0.0, y_pos, z_top + 0.09), static_list=static_objs)
    link(f"{prefix}_Cavity", cyl_mesh(f"{prefix}_CavM", radius * 0.84, 0.19, mats["louver_dark"], 14, "Z"), (0.0, y_pos, z_top + 0.095), static_list=static_objs)
    link(f"{prefix}_Hub", cyl_mesh(f"{prefix}_HubM", radius * 0.22, 0.20, mats["chrome"], 8, "Z"), (0.0, y_pos, z_top + 0.11), static_list=static_objs)
    blade_m = box_mesh(f"{prefix}_BladeM", radius * 1.56, 0.14, 0.03, mats["alu_frame"], 0.005)
    for angle in (0.0, math.pi / 2.0):
        link(f"{prefix}_Blade_{int(angle * 10)}", blade_m, (0.0, y_pos, z_top + 0.15), rot=(0.0, 0.0, angle), static_list=static_objs)


def add_walkway_railings(y_start, y_end, x_edge, z_base, mats, static_objs):
    """Authentic hood-unit side walkway stanchion posts + top safety bar for CC201/CC203/BB304."""
    span = abs(y_end - y_start)
    y_mid = 0.5 * (y_start + y_end)
    post_m = box_mesh("WalkPostM", 0.04, 0.04, 0.96, mats["handrail"], 0.008)
    rail_m = box_mesh("WalkBarM", 0.04, span, 0.045, mats["handrail"], 0.008)
    for side in (-1.0, 1.0):
        rx = side * x_edge
        link(f"WalkTopBar_{int(side)}", rail_m, (rx, y_mid, z_base + 0.96), static_list=static_objs)
        link(f"WalkMidBar_{int(side)}", rail_m, (rx, y_mid, z_base + 0.52), static_list=static_objs)
        n_posts = max(3, int(span / 1.45) + 1)
        for i in range(n_posts):
            py = y_start + (y_end - y_start) * (i / max(1, n_posts - 1))
            link(f"WalkPost_{int(side)}_{i}", post_m, (rx, py, z_base + 0.48), static_list=static_objs)


def add_recessed_window_unit(prefix, side_sign, side_x, y_pos, z_pos, win_len, win_h, frame_mat, mats, static_objs):
    """Detailed 3D window assembly: outer aluminum/gold bezel + matte rubber gasket + recessed glass."""
    link(
        f"{prefix}_Bezel",
        box_mesh(f"{prefix}_BezM", 0.055, win_len + 0.11, win_h + 0.11, frame_mat, 0.015),
        (side_sign * (side_x - 0.01), y_pos, z_pos),
        static_list=static_objs,
    )
    link(
        f"{prefix}_Gasket",
        box_mesh(f"{prefix}_GaskM", 0.062, win_len + 0.05, win_h + 0.05, mats["rubber"], 0.01),
        (side_sign * (side_x - 0.002), y_pos, z_pos),
        static_list=static_objs,
    )
    link(
        f"{prefix}_Glass",
        box_mesh(f"{prefix}_GlsM", 0.068, win_len - 0.01, win_h - 0.01, mats["glass"], 0.006),
        (side_sign * (side_x + 0.004), y_pos, z_pos),
        static_list=static_objs,
    )


def export_glb(out_path):
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_materials="EXPORT",
        export_normals=True,
        export_image_format="WEBP",
        export_image_quality=85,
    )


def build_locomotive_glb(spec_id, length_m, out_dir):
    clear_scene()
    mats = make_common_mats()
    static_objs = []
    half_l = length_m / 2.0
    base_z = RAIL_TOP_Z + 1.26

    # Chassis, stepped side skirts, fuel tank, cowcatcher & couplers
    link("Chassis", box_mesh("ChassisM", CAR_W, length_m, 0.44, mats["chassis"], 0.05), (0.0, 0.0, RAIL_TOP_Z + 1.04), static_list=static_objs)
    link("FuelTank", box_mesh("FuelTankM", 2.15, max(3.8, length_m * 0.36), 0.58, mats["chassis"], 0.06), (0.0, 0.0, RAIL_TOP_Z + 0.62), static_list=static_objs)
    link("SillStripe", box_mesh("SillStripeM", CAR_W + 0.05, length_m - 0.12, 0.16, mats["orange"], 0.02), (0.0, 0.0, RAIL_TOP_Z + 1.28), static_list=static_objs)

    for end in (-1.0, 1.0):
        link(f"Cowcatcher_{int(end)}", box_mesh(f"PlowM_{int(end)}", 2.62, 0.44, 0.60, mats["chassis"], 0.05), (0.0, end * (half_l - 0.08), RAIL_TOP_Z + 0.48), rot=(end * 0.24, 0.0, 0.0), static_list=static_objs)
        link(f"WarnStripe_{int(end)}", box_mesh(f"WarnM_{int(end)}", 2.48, 0.48, 0.12, mats["handrail"], 0.02), (0.0, end * (half_l - 0.06), RAIL_TOP_Z + 0.52), static_list=static_objs)
        link(f"Coupler_{int(end)}", box_mesh(f"CoupM_{int(end)}", 0.36, 0.56, 0.24, mats["chassis"], 0.03), (0.0, end * (half_l + 0.24), RAIL_TOP_Z + 0.86), static_list=static_objs)
        for bx in (-0.82, 0.82):
            link(f"AirHose_{int(end)}_{int(bx * 10)}", cyl_mesh(f"HoseM_{int(end)}_{int(bx * 10)}", 0.045, 0.46, mats["rubber"], 6, "Z"), (bx, end * (half_l + 0.06), RAIL_TOP_Z + 0.66), static_list=static_objs)

    axles = 2 if spec_id == "BB304" else 3
    bogie_y = length_m * 0.285
    add_bogie("FrontBogie", -bogie_y, axles, mats, static_objs)
    add_bogie("RearBogie", bogie_y, axles, mats, static_objs)

    wiper_m = box_mesh("WiperM", 0.035, 0.04, 0.42, mats["rubber"], 0.005)
    mirror_m = box_mesh("SideMirrorM", 0.18, 0.08, 0.34, mats["chassis"], 0.01)

    if spec_id == "CC206":
        # GE CM20EMP Full-Width Dual-Cab Heavy Mainliner
        link("MainBody", box_mesh("CC206BodyM", CAR_W - 0.06, length_m - 2.3, 2.28, mats["body_solid"], 0.10), (0.0, 0.0, base_z + 1.14), static_list=static_objs)
        link("BlueBand", box_mesh("CC206BlueM", CAR_W - 0.01, length_m - 2.35, 0.58, mats["blue"], 0.02), (0.0, 0.0, base_z + 0.68), static_list=static_objs)
        link("OrangeSwoosh", box_mesh("CC206OrM", CAR_W + 0.01, length_m - 2.25, 0.20, mats["orange"], 0.01), (0.0, 0.0, base_z + 0.28), static_list=static_objs)
        link("Roof", curved_roof_mesh("CC206RoofM", CAR_W - 0.18, length_m - 2.6, 0.36, mats["roof"]), (0.0, 0.0, base_z + 2.28), static_list=static_objs)

        # Rooftop dynamic-brake radiator blister + 3 recessed cooling fans + exhaust stack
        link("RadBlister", box_mesh("CC206BlisterM", 2.18, 6.2, 0.28, mats["roof"], 0.06), (0.0, 0.0, base_z + 2.52), static_list=static_objs)
        for idx, fy in enumerate((-2.5, 0.0, 2.5)):
            add_rooftop_radiator_fan(f"CC206Fan_{idx}", fy, base_z + 2.58, 0.72, mats, static_objs)
        link("ExhaustStack", box_mesh("CC206ExhM", 0.72, 1.05, 0.30, mats["louver_dark"], 0.04), (0.0, -4.1, base_z + 2.58), static_list=static_objs)

        # Detailed side engine ventilation louver bays (both sides!)
        for side in (-1.0, 1.0):
            add_detailed_louver_bay(f"CC206VentA_{int(side)}", side * (CAR_W / 2.0 - 0.02), -1.8, base_z + 1.60, 3.2, 0.88, side, mats, static_objs)
            add_detailed_louver_bay(f"CC206VentB_{int(side)}", side * (CAR_W / 2.0 - 0.02), 2.0, base_z + 1.60, 3.4, 0.88, side, mats, static_objs)
            add_detailed_louver_bay(f"CC206Filter_{int(side)}", side * (CAR_W / 2.0 - 0.02), 0.1, base_z + 0.96, 1.8, 0.46, side, mats, static_objs)

        # Symmetric dual cabs with brow visors, recessed windshields, 3D wipers, mirrors, number boards & cab windows
        for end in (-1.0, 1.0):
            link(f"CabLow_{int(end)}", box_mesh(f"CabLowM_{int(end)}", CAR_W - 0.08, 1.52, 1.38, mats["body_solid"], 0.12), (0.0, end * (half_l - 0.85), base_z + 0.69), static_list=static_objs)
            link(f"CabUp_{int(end)}", box_mesh(f"CabUpM_{int(end)}", CAR_W - 0.14, 1.26, 0.94, mats["body_solid"], 0.12), (0.0, end * (half_l - 1.05), base_z + 1.76), rot=(-end * 0.14, 0.0, 0.0), static_list=static_objs)
            link(f"CabVisor_{int(end)}", box_mesh(f"VisorM_{int(end)}", CAR_W - 0.24, 0.42, 0.10, mats["roof"], 0.02), (0.0, end * (half_l - 0.62), base_z + 2.24), static_list=static_objs)
            link(f"CabGasket_{int(end)}", box_mesh(f"CGaskM_{int(end)}", CAR_W - 0.30, 0.18, 0.74, mats["rubber"], 0.02), (0.0, end * (half_l - 0.42), base_z + 1.74), rot=(-end * 0.20, 0.0, 0.0), static_list=static_objs)
            link(f"Windshield_{int(end)}", box_mesh(f"GlassM_{int(end)}", CAR_W - 0.42, 0.20, 0.64, mats["glass"], 0.015), (0.0, end * (half_l - 0.40), base_z + 1.74), rot=(-end * 0.20, 0.0, 0.0), static_list=static_objs)
            link(f"Mullion_{int(end)}", box_mesh(f"MulM_{int(end)}", 0.08, 0.22, 0.68, mats["rubber"], 0.01), (0.0, end * (half_l - 0.39), base_z + 1.74), rot=(-end * 0.20, 0.0, 0.0), static_list=static_objs)
            for wx in (-0.52, 0.52):
                link(f"Wiper_{int(end)}_{int(wx * 10)}", wiper_m, (wx, end * (half_l - 0.31), base_z + 1.62), rot=(0.0, 0.25, 0.0), static_list=static_objs)
            link(f"NumBoard_{int(end)}", box_mesh(f"NBM_{int(end)}", 0.88, 0.10, 0.22, mats["numboard"], 0.02), (0.0, end * (half_l - 0.58), base_z + 2.16), static_list=static_objs)
            for sx in (-0.74, 0.74):
                link(f"HLFrame_{int(end)}_{int(sx * 10)}", box_mesh(f"HLFM_{int(end)}", 0.40, 0.12, 0.24, mats["chassis"], 0.02), (sx, end * (half_l - 0.08), base_z + 0.56), static_list=static_objs)
                link(f"Headlight_{int(end)}_{int(sx * 10)}", box_mesh(f"HLM_{int(end)}", 0.32, 0.14, 0.17, mats["headlight"], 0.015), (sx, end * (half_l - 0.05), base_z + 0.56), static_list=static_objs)
            for side in (-1.0, 1.0):
                add_recessed_window_unit(f"CC206CabSide_{int(end)}_{int(side)}", side, CAR_W / 2.0 - 0.01, end * (half_l - 1.55), base_z + 1.70, 1.05, 0.64, mats["alu_frame"], mats, static_objs)
                link(f"Mirror_{int(end)}_{int(side)}", mirror_m, (side * (CAR_W / 2.0 + 0.12), end * (half_l - 0.92), base_z + 1.68), static_list=static_objs)

    elif spec_id == "CC203":
        # GE U20C Aerodynamic Sloped Nose Hood Unit
        cab_y = -(half_l - 3.6)
        link("Cab", box_mesh("CC203CabM", CAR_W - 0.08, 2.88, 2.26, mats["body_solid"], 0.10), (0.0, cab_y, base_z + 1.13), static_list=static_objs)
        link("CabRoof", curved_roof_mesh("CC203CabRoofM", CAR_W - 0.12, 3.05, 0.30, mats["roof"]), (0.0, cab_y, base_z + 2.26), static_list=static_objs)
        link("CabVisor", box_mesh("CC203VisM", CAR_W - 0.28, 0.38, 0.10, mats["roof"], 0.02), (0.0, cab_y - 1.50, base_z + 2.20), static_list=static_objs)
        link("NoseBase", box_mesh("CC203NoseM", CAR_W - 0.18, 2.38, 1.32, mats["body_solid"], 0.14), (0.0, -(half_l - 1.35), base_z + 0.66), static_list=static_objs)
        link("NoseSlope", box_mesh("CC203SlopeM", CAR_W - 0.24, 1.94, 0.94, mats["blue"], 0.12), (0.0, -(half_l - 1.72), base_z + 1.36), rot=(-0.42, 0.0, 0.0), static_list=static_objs)
        link("WindGasket", box_mesh("CC203WGskM", CAR_W - 0.32, 0.18, 0.76, mats["rubber"], 0.02), (0.0, -(half_l - 2.14), base_z + 1.76), rot=(-0.28, 0.0, 0.0), static_list=static_objs)
        link("Windshield", box_mesh("CC203GlassM", CAR_W - 0.44, 0.20, 0.66, mats["glass"], 0.015), (0.0, -(half_l - 2.12), base_z + 1.76), rot=(-0.28, 0.0, 0.0), static_list=static_objs)
        for wx in (-0.48, 0.48):
            link(f"Wiper_{int(wx * 10)}", wiper_m, (wx, -(half_l - 2.02), base_z + 1.66), rot=(0.0, 0.22, 0.0), static_list=static_objs)
        link("NumBoard", box_mesh("CC203NBM", 0.82, 0.10, 0.20, mats["numboard"], 0.02), (0.0, -(half_l - 2.26), base_z + 2.14), static_list=static_objs)

        hood_l = length_m - 5.25
        hood_y = half_l - hood_l / 2.0 - 0.55
        link("LongHood", box_mesh("CC203HoodM", 2.04, hood_l, 1.98, mats["body_solid"], 0.08), (0.0, hood_y, base_z + 0.99), static_list=static_objs)
        link("HoodBlue", box_mesh("CC203HBlueM", 2.08, hood_l - 0.18, 0.50, mats["blue"], 0.02), (0.0, hood_y, base_z + 0.62), static_list=static_objs)
        link("HoodRoof", curved_roof_mesh("CC203HRoofM", 2.00, hood_l, 0.22, mats["roof"]), (0.0, hood_y, base_z + 1.98), static_list=static_objs)
        # Dynamic brake blister + 2 rooftop cooling fans + diesel exhaust stack
        link("DynBrake", box_mesh("CC203DBM", 2.12, 2.2, 0.26, mats["roof"], 0.05), (0.0, hood_y - 1.8, base_z + 2.16), static_list=static_objs)
        add_rooftop_radiator_fan("CC203Fan1", hood_y + 1.4, base_z + 2.10, 0.68, mats, static_objs)
        add_rooftop_radiator_fan("CC203Fan2", hood_y + 3.0, base_z + 2.10, 0.68, mats, static_objs)
        link("Exhaust", box_mesh("CC203ExhM", 0.58, 0.88, 0.34, mats["louver_dark"], 0.04), (0.0, hood_y - 0.2, base_z + 2.22), static_list=static_objs)

        for side in (-1.0, 1.0):
            add_recessed_window_unit(f"CC203CabW_{int(side)}", side, CAR_W / 2.0 - 0.02, cab_y, base_z + 1.66, 1.42, 0.64, mats["alu_frame"], mats, static_objs)
            link(f"Mirror_{int(side)}", mirror_m, (side * (CAR_W / 2.0 + 0.12), cab_y - 0.96, base_z + 1.64), static_list=static_objs)
            add_detailed_louver_bay(f"CC203Rad_{int(side)}", side * 1.02, hood_y + 2.1, base_z + 1.46, 3.1, 0.84, side, mats, static_objs)
            add_detailed_louver_bay(f"CC203Eng_{int(side)}", side * 1.02, hood_y - 1.4, base_z + 1.38, 2.5, 0.68, side, mats, static_objs)
        add_walkway_railings(-half_l + 5.1, half_l - 0.4, CAR_W / 2.0 - 0.05, base_z, mats, static_objs)
        for sx in (-0.58, 0.58):
            link(f"HL_{int(sx * 10)}", box_mesh(f"CC203HLM_{int(sx * 10)}", 0.30, 0.12, 0.20, mats["headlight"], 0.02), (sx, -(half_l - 0.14), base_z + 0.72), static_list=static_objs)

    elif spec_id == "BB304":
        # Krupp Diesel-Hydraulic BB304 (Flood-capable offset cab + twin hoods + intake snorkel)
        cab_y = -1.35
        link("Cab", box_mesh("BB304CabM", CAR_W - 0.10, 2.68, 2.24, mats["body_solid"], 0.10), (0.0, cab_y, base_z + 1.12), static_list=static_objs)
        link("CabRoof", curved_roof_mesh("BB304RoofM", CAR_W - 0.14, 2.86, 0.28, mats["roof"]), (0.0, cab_y, base_z + 2.24), static_list=static_objs)
        link("FrontHood", box_mesh("BB304FHM", 2.05, 3.60, 1.48, mats["body_solid"], 0.08), (0.0, -(half_l - 2.15), base_z + 0.74), static_list=static_objs)
        link("RearHood", box_mesh("BB304RHM", 2.05, 5.60, 1.58, mats["body_solid"], 0.08), (0.0, half_l - 3.15, base_z + 0.79), static_list=static_objs)
        link("BlueBand", box_mesh("BB304BlueM", 2.10, length_m - 1.2, 0.44, mats["blue"], 0.02), (0.0, 0.0, base_z + 0.54), static_list=static_objs)
        link("FloodSnorkel", box_mesh("BB304SnorkM", 0.94, 1.15, 0.52, mats["louver_slat"], 0.05), (0.0, 2.5, base_z + 1.80), static_list=static_objs)
        add_rooftop_radiator_fan("BB304Fan1", 4.4, base_z + 1.56, 0.64, mats, static_objs)
        link("Exhaust", box_mesh("BB304ExhM", 0.46, 0.62, 0.36, mats["louver_dark"], 0.03), (0.0, -3.6, base_z + 1.62), static_list=static_objs)

        for end in (-1.0, 1.0):
            link(f"CabGask_{int(end)}", box_mesh(f"BBGask_{int(end)}", CAR_W - 0.38, 0.14, 0.68, mats["rubber"], 0.02), (0.0, cab_y + end * 1.32, base_z + 1.74), static_list=static_objs)
            link(f"CabGlass_{int(end)}", box_mesh(f"BBGlass_{int(end)}", CAR_W - 0.48, 0.16, 0.58, mats["glass"], 0.015), (0.0, cab_y + end * 1.34, base_z + 1.74), static_list=static_objs)
            link(f"HL_{int(end)}", box_mesh(f"BBHL_{int(end)}", 0.38, 0.12, 0.24, mats["headlight"], 0.02), (0.0, end * (half_l - 0.32), base_z + 0.92), static_list=static_objs)
        for side in (-1.0, 1.0):
            add_recessed_window_unit(f"BB304CabW_{int(side)}", side, CAR_W / 2.0 - 0.03, cab_y, base_z + 1.70, 1.48, 0.62, mats["alu_frame"], mats, static_objs)
            add_detailed_louver_bay(f"BB304VentR_{int(side)}", side * 1.03, 3.2, base_z + 1.12, 3.4, 0.64, side, mats, static_objs)
            add_detailed_louver_bay(f"BB304VentF_{int(side)}", side * 1.03, -4.3, base_z + 1.04, 2.0, 0.56, side, mats, static_objs)
        add_walkway_railings(0.2, half_l - 0.4, CAR_W / 2.0 - 0.05, base_z, mats, static_objs)
        add_walkway_railings(-half_l + 0.4, -2.9, CAR_W / 2.0 - 0.05, base_z, mats, static_objs)

    else:
        # CC201 Classic GE U18C Flat-Nose Hood Unit
        cab_y = -(half_l - 3.7)
        link("ShortHood", box_mesh("CC201SHM", 2.14, 2.22, 1.54, mats["body_solid"], 0.08), (0.0, -(half_l - 1.45), base_z + 0.77), static_list=static_objs)
        link("ShortBlue", box_mesh("CC201SBM", 2.18, 2.24, 0.46, mats["blue"], 0.02), (0.0, -(half_l - 1.45), base_z + 0.58), static_list=static_objs)
        link("Cab", box_mesh("CC201CabM", CAR_W - 0.08, 2.64, 2.26, mats["body_solid"], 0.10), (0.0, cab_y, base_z + 1.13), static_list=static_objs)
        link("CabRoof", curved_roof_mesh("CC201CabRoofM", CAR_W - 0.12, 2.84, 0.28, mats["roof"]), (0.0, cab_y, base_z + 2.26), static_list=static_objs)
        link("CabVisor", box_mesh("CC201VisM", CAR_W - 0.26, 0.36, 0.09, mats["roof"], 0.02), (0.0, cab_y - 1.42, base_z + 2.20), static_list=static_objs)
        link("WindGasket", box_mesh("CC201GskM", CAR_W - 0.32, 0.15, 0.68, mats["rubber"], 0.02), (0.0, -(half_l - 2.38), base_z + 1.80), static_list=static_objs)
        link("Windshield", box_mesh("CC201GlassM", CAR_W - 0.44, 0.17, 0.58, mats["glass"], 0.015), (0.0, -(half_l - 2.36), base_z + 1.80), static_list=static_objs)
        link("WindMullion", box_mesh("CC201MulM", 0.08, 0.19, 0.62, mats["rubber"], 0.01), (0.0, -(half_l - 2.35), base_z + 1.80), static_list=static_objs)
        for wx in (-0.46, 0.46):
            link(f"Wiper_{int(wx * 10)}", wiper_m, (wx, -(half_l - 2.26), base_z + 1.68), rot=(0.0, 0.20, 0.0), static_list=static_objs)
        link("NumBoard", box_mesh("CC201NBM", 0.78, 0.10, 0.20, mats["numboard"], 0.02), (0.0, -(half_l - 2.34), base_z + 2.16), static_list=static_objs)

        hood_l = length_m - 5.35
        hood_y = half_l - hood_l / 2.0 - 0.5
        link("LongHood", box_mesh("CC201LHM", 2.02, hood_l, 2.00, mats["body_solid"], 0.08), (0.0, hood_y, base_z + 1.00), static_list=static_objs)
        link("LongBlue", box_mesh("CC201LBM", 2.06, hood_l, 0.48, mats["blue"], 0.02), (0.0, hood_y, base_z + 0.58), static_list=static_objs)
        link("HoodRoof", curved_roof_mesh("CC201HRoofM", 2.00, hood_l, 0.22, mats["roof"]), (0.0, hood_y, base_z + 2.00), static_list=static_objs)
        add_rooftop_radiator_fan("CC201Fan1", hood_y + 1.4, base_z + 2.12, 0.66, mats, static_objs)
        add_rooftop_radiator_fan("CC201Fan2", hood_y + 2.9, base_z + 2.12, 0.66, mats, static_objs)
        link("Exhaust", box_mesh("CC201ExhM", 0.54, 0.82, 0.34, mats["louver_dark"], 0.04), (0.0, hood_y - 0.5, base_z + 2.24), static_list=static_objs)

        for side in (-1.0, 1.0):
            add_recessed_window_unit(f"CC201CabW_{int(side)}", side, CAR_W / 2.0 - 0.02, cab_y, base_z + 1.72, 1.44, 0.62, mats["alu_frame"], mats, static_objs)
            link(f"Mirror_{int(side)}", mirror_m, (side * (CAR_W / 2.0 + 0.12), cab_y - 0.92, base_z + 1.66), static_list=static_objs)
            add_detailed_louver_bay(f"CC201Rad_{int(side)}", side * 1.01, hood_y + 2.0, base_z + 1.44, 3.0, 0.84, side, mats, static_objs)
            add_detailed_louver_bay(f"CC201Eng_{int(side)}", side * 1.01, hood_y - 1.5, base_z + 1.38, 2.2, 0.66, side, mats, static_objs)
        add_walkway_railings(-half_l + 5.1, half_l - 0.4, CAR_W / 2.0 - 0.05, base_z, mats, static_objs)
        for sx in (-0.46, 0.46):
            link(f"HL_{int(sx * 10)}", box_mesh(f"CC201HLM_{int(sx * 10)}", 0.26, 0.12, 0.22, mats["headlight"], 0.02), (sx, -(half_l - 0.30), base_z + 0.92), static_list=static_objs)

    # Rooftop twin chrome air-horn trumpets & cab grab handrails
    horn_m = cyl_mesh("HornM", 0.055, 0.46, mats["chrome"], 8, "Y")
    for hx in (-0.26, 0.26):
        link(f"Horn_{int(hx * 10)}", horn_m, (hx, -(half_l - 3.0), base_z + 2.58), static_list=static_objs)
    rail_m = box_mesh("HandrailM", 0.05, 0.05, 1.15, mats["handrail"], 0.01)
    for side in (-1.0, 1.0):
        link(f"Handrail_{int(side)}", rail_m, (side * (CAR_W / 2.0 + 0.03), -(half_l - 2.4), base_z + 0.95), static_list=static_objs)

    join_static_meshes(static_objs, f"Loco_{spec_id}")
    out_path = os.path.join(out_dir, f"{spec_id}.glb")
    export_glb(out_path)
    return os.path.getsize(out_path) / 1024.0


def build_carriage_glb(spec_id, out_dir):
    clear_scene()
    mats = make_common_mats()
    static_objs = []
    length_m = 20.0
    half_l = length_m / 2.0
    base_z = RAIL_TOP_Z + 1.16
    body_h = 2.28

    is_luxury = spec_id == "K1_LUXURY"
    is_power = spec_id == "P_POWER"
    is_dining = spec_id == "M1_DINING"
    is_dining_power = spec_id == "MP_DINING_POWER"
    is_gen2_corr = spec_id in ("K3_PREM", "K1_GEN2")
    is_gen3_newest = spec_id in ("K3_NEWGEN", "K1_EXEC", "K1_LUXURY")

    if is_luxury:
        body_mat = mats["luxury"]
    elif is_power:
        body_mat = mats["power_steel"]
    elif is_dining or is_dining_power:
        body_mat = mats["dining_ss"]
    elif is_gen2_corr:
        body_mat = mats["stainless_corr"]
    elif is_gen3_newest:
        body_mat = mats["stainless_satin"]
    else:
        body_mat = mats["body_paint"]

    frame_mat = mats["gold"] if is_luxury else mats["alu_frame"]

    # Underframe, battery/inverter cabinet, air reservoirs & Bo-Bo bogies
    link("Underframe", box_mesh("UnderM", CAR_W - 0.14, length_m - 0.2, 0.42, mats["chassis"], 0.04), (0.0, 0.0, RAIL_TOP_Z + 0.96), static_list=static_objs)
    link("UnderBox", box_mesh("UnderBoxM", 1.92, 5.4, 0.48, mats["chassis"], 0.05), (0.0, 0.0, RAIL_TOP_Z + 0.62), static_list=static_objs)
    link("AirTank", cyl_mesh("AirTankM", 0.22, 1.8, mats["bogie"], 10, "Y"), (0.75, -3.5, RAIL_TOP_Z + 0.64), static_list=static_objs)
    add_bogie("FrontBogie", -6.8, 2, mats, static_objs)
    add_bogie("RearBogie", 6.8, 2, mats, static_objs)

    # Main textured beveled coach shell + smooth 8-segment arched roof + end gangway bellows
    link("CoachBody", coach_shell_mesh("CoachBodyM", CAR_W, length_m - 0.45, body_h, body_mat), (0.0, 0.0, base_z + body_h / 2.0), static_list=static_objs)
    link("CoachRoof", curved_roof_mesh("CoachRoofM", CAR_W - 0.06, length_m - 0.48, 0.44, mats["roof"]), (0.0, 0.0, base_z + body_h), static_list=static_objs)

    # 3D corrugated lower stainless fluting ribs on Gen 2 Stainless series
    if is_gen2_corr:
        rib_m = box_mesh("StainlessFluteM", CAR_W + 0.045, length_m - 0.8, 0.042, mats["chrome"], 0.008)
        for rz in (0.14, 0.28, 0.44, 0.62, 0.80):
            link(f"Flute_{int(rz * 100)}", rib_m, (0.0, 0.0, base_z + rz), static_list=static_objs)

    bellows_m = box_mesh("BellowsM", 1.46, 0.58, 2.08, mats["gangway"], 0.06)
    for end in (-1.0, 1.0):
        link(f"Bellows_{int(end)}", bellows_m, (0.0, end * (half_l - 0.08), base_z + 1.08), static_list=static_objs)

    # Vestibule recessed doors + door window + boarding grab rails
    door_m = box_mesh("DoorM", 0.055, 0.90, 1.92, mats["alu_frame"] if not is_luxury else mats["chassis"], 0.015)
    door_win_m = box_mesh("DoorWinM", 0.068, 0.46, 0.72, mats["glass"], 0.01)
    rail_m = box_mesh("DoorRailM", 0.045, 0.045, 1.08, mats["gold"] if is_luxury else mats["handrail"], 0.01)
    side_x = CAR_W / 2.0 + 0.015
    for side in (-1.0, 1.0):
        for dy in (-half_l + 1.25, half_l - 1.25):
            link(f"Door_{int(side)}_{int(dy)}", door_m, (side * (CAR_W / 2.0), dy, base_z + 1.00), static_list=static_objs)
            link(f"DoorWin_{int(side)}_{int(dy)}", door_win_m, (side * (CAR_W / 2.0 + 0.01), dy, base_z + 1.46), static_list=static_objs)
            link(f"DoorRail_{int(side)}_{int(dy)}", rail_m, (side * (CAR_W / 2.0 + 0.05), dy + (0.54 if dy < 0 else -0.54), base_z + 0.92), static_list=static_objs)

    # Distinct Window Frame Architecture & Equipment per Carriage Spec
    win_z = base_z + 1.46
    if is_power:
        for side in (-1.0, 1.0):
            for ly in (-4.6, 0.0, 4.6):
                add_detailed_louver_bay(f"PwrVent_{int(side)}_{int(ly)}", side * (CAR_W / 2.0 + 0.01), ly, base_z + 1.38, 3.3, 1.12, side, mats, static_objs)
            add_recessed_window_unit(f"PwrCrew_{int(side)}", side, side_x, -(half_l - 2.6), win_z, 0.92, 0.62, mats["alu_frame"], mats, static_objs)
        muffler_m = cyl_mesh("MufflerM", 0.30, 0.50, mats["louver_slat"], 10, "Z")
        for ey in (-3.4, 3.4):
            link(f"Muffler_{int(ey)}", muffler_m, (0.0, ey, base_z + body_h + 0.58), static_list=static_objs)
    elif is_dining_power:
        for side in (-1.0, 1.0):
            for i in range(4):
                add_recessed_window_unit(f"MPWin_{int(side)}_{i}", side, side_x, -(1.4 + i * 1.85), win_z, 1.40, 0.86, frame_mat, mats, static_objs)
            for ly in (2.4, 6.0):
                add_detailed_louver_bay(f"MPVent_{int(side)}_{int(ly)}", side * (CAR_W / 2.0 + 0.01), ly, base_z + 1.38, 2.8, 1.06, side, mats, static_objs)
        link("Stack", cyl_mesh("MPStackM", 0.28, 0.46, mats["louver_slat"], 10, "Z"), (0.0, 4.4, base_z + body_h + 0.54), static_list=static_objs)
    elif is_dining:
        for side in (-1.0, 1.0):
            for i in range(5):
                add_recessed_window_unit(f"M1Win_{int(side)}_{i}", side, side_x, -(0.2 + i * 1.75), win_z, 1.36, 0.88, frame_mat, mats, static_objs)
            for ky in (3.2, 5.8):
                add_recessed_window_unit(f"M1Kit_{int(side)}_{int(ky)}", side, side_x, ky, win_z + 0.14, 0.96, 0.48, frame_mat, mats, static_objs)
        link("KitchenHood", box_mesh("KitchenHoodM", 1.54, 3.6, 0.30, mats["louver_slat"], 0.04), (0.0, 4.4, base_z + body_h + 0.48), static_list=static_objs)
    elif spec_id in ("K3_NEWGEN", "K1_EXEC"):
        # Gen 3 New Gen: Continuous flush dark panoramic glass ribbon with crisp black/chrome frame + pillar mullions
        ribbon_l = length_m - 4.2
        for side in (-1.0, 1.0):
            add_recessed_window_unit(f"NG_Rib_{int(side)}", side, side_x, 0.0, win_z, ribbon_l, 0.88, mats["rubber"], mats, static_objs)
            mullion_m = box_mesh("NGMulM", 0.075, 0.10, 0.90, mats["rubber"], 0.01)
            for my in (-6.0, -4.0, -2.0, 0.0, 2.0, 4.0, 6.0):
                link(f"NGMul_{int(side)}_{int(my)}", mullion_m, (side * (side_x + 0.01), my, win_z), static_list=static_objs)
    elif spec_id == "K1_GEN2":
        # Signature 10 beveled small "jendela pesawat" airplane windows
        for side in (-1.0, 1.0):
            for i in range(10):
                add_recessed_window_unit(f"PlaneW_{int(side)}_{i}", side, side_x, -6.75 + i * 1.5, win_z, 0.78, 0.62, frame_mat, mats, static_objs)
    elif is_luxury:
        # 6 large private suite panoramic windows framed in gleaming champagne gold
        for side in (-1.0, 1.0):
            for i in range(6):
                add_recessed_window_unit(f"LuxW_{int(side)}_{i}", side, side_x, -6.25 + i * 2.5, win_z, 1.82, 0.88, mats["gold"], mats, static_objs)
    else:
        count = 9 if spec_id == "K3_STD" else 8
        span = length_m - 4.4
        step = span / count
        for side in (-1.0, 1.0):
            for i in range(count):
                wy = -span / 2.0 + step * (i + 0.5)
                add_recessed_window_unit(f"StdW_{int(side)}_{i}", side, side_x, wy, win_z, step * 0.72, 0.84, frame_mat, mats, static_objs)

    # Dual 3D LED Running-Text Display Housings (center-above-windows & center-mid-body) for Newest Series!
    if is_gen3_newest:
        top_led_m = box_mesh("LedTopHousingM", 0.06, 3.65, 0.24, mats["led_housing"], 0.012)
        mid_led_m = box_mesh("LedMidHousingM", 0.06, 2.45, 0.26, mats["led_housing"], 0.012)
        for side in (-1.0, 1.0):
            # Center above windows (cant-rail LED board)
            link(f"LedTop_{int(side)}", top_led_m, (side * (CAR_W / 2.0 + 0.025), 0.0, base_z + 2.08), static_list=static_objs)
            # Center mid-body (below/between center window line)
            link(f"LedMid_{int(side)}", mid_led_m, (side * (CAR_W / 2.0 + 0.025), 0.0, base_z + 0.88), static_list=static_objs)
    elif not is_power:
        # Static classic KAI train nameboard plate frame at center-mid body
        plate_m = box_mesh("ClassicPlateM", 0.045, 2.35, 0.24, mats["blue"], 0.01)
        for side in (-1.0, 1.0):
            link(f"NamePlate_{int(side)}", plate_m, (side * (CAR_W / 2.0 + 0.02), 0.0, base_z + 0.88), static_list=static_objs)

    # Roof AC units with top vent grilles
    if not is_power:
        ac_m = box_mesh("ACPodM", 1.84, 2.50, 0.28, mats["alu_frame"], 0.06)
        ac_vent_m = box_mesh("ACVentM", 1.38, 1.90, 0.06, mats["louver_dark"], 0.01)
        for ay in (-4.6, 4.6):
            link(f"AC_{int(ay)}", ac_m, (0.0, ay, base_z + body_h + 0.46), static_list=static_objs)
            link(f"ACV_{int(ay)}", ac_vent_m, (0.0, ay, base_z + body_h + 0.61), static_list=static_objs)

    join_static_meshes(static_objs, f"Carriage_{spec_id}")
    out_path = os.path.join(out_dir, f"{spec_id}.glb")
    export_glb(out_path)
    return os.path.getsize(out_path) / 1024.0


def main():
    out_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../public/models/rolling_stock"))
    os.makedirs(out_dir, exist_ok=True)

    locos = [("CC201", 14.2), ("CC203", 15.2), ("CC206", 15.8), ("BB304", 13.4)]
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
        print(f"[BLENDER v2] Loco {spec_id}.glb -> {kb:.1f} KB")

    for spec_id in carriages:
        kb = build_carriage_glb(spec_id, out_dir)
        total_kb += kb
        print(f"[BLENDER v2] Carriage {spec_id}.glb -> {kb:.1f} KB")

    print(f"[BLENDER v2] Exported {len(locos) + len(carriages)} detailed GLBs ({total_kb:.1f} KB total).")


if __name__ == "__main__":
    main()
