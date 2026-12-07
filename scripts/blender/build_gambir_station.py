"""
Blender CLI Production Pipeline: Stasiun Jakarta Gambir (GMR) Elevated Viaduct (+8.4m)
=====================================================================================
Builds an authentic, beveled, lightweight glTF 2.0 Binary (`public/models/gambir_station.glb`)
aligned millimeter-accurately with Three.js (`trackX = -15.0, -3.4, 2.0, 13.6`, `elevY = 8.4m`).

Usage:
    blender --background --python scripts/blender/build_gambir_station.py
"""

import math
import os
import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

ELEVATION_Z = 8.4  # Maps to Three.js Y = +8.4m
CORRIDOR_LEN = 360.0  # -180m .. +180m continuous elevated viaduct
PLAT_LEN = 220.0
RAIL_GAUGE = 1.067  # Indonesian Cape Gauge (1067 mm)
TRACK_XS = (-15.0, -3.4, 2.0, 13.6, 19.8)  # Jalur 1..4 + East Depo Pocket
ISLAND_PLATFORMS = (
    (-9.2, 7.2),  # Island Platform A (serves Jalur 1 & 2)
    (7.8, 7.2),   # Island Platform B (serves Jalur 3 & 4)
)
VIADUCT_CENTER_X = 2.4
VIADUCT_WIDTH = 46.4


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, metallic=0.0, roughness=0.65, emission=None, emission_strength=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if alpha < 1.0:
            bsdf.inputs["Alpha"].default_value = alpha
            mat.blend_method = "BLEND"
        if emission is not None and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = emission
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def create_mesh_from_bmesh(name, bm, mat):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    return mesh


def link_obj(name, mesh, loc=(0.0, 0.0, 0.0), rot=(0.0, 0.0, 0.0), scale=(1.0, 1.0, 1.0), col=None):
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.scale = scale
    target_col = col or bpy.context.scene.collection
    target_col.objects.link(obj)
    return obj


def make_beveled_box_mesh(name, sx, sy, sz, mat, bevel_w=0.04, segments=1):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((sx, sy, sz, 1.0)))
    if bevel_w > 0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=min(bevel_w, sx * 0.2, sy * 0.2, sz * 0.2),
            segments=segments,
            affect="EDGES",
            clamp_overlap=True,
        )
    return create_mesh_from_bmesh(name, bm, mat)


def make_textured_mat(name, img_arr, metallic=0.0, roughness=0.88):
    """Creates a PBR material backed by a packed procedural numpy RGBA image."""
    h, w, _ = img_arr.shape
    img = bpy.data.images.new(f"{name}_Img", width=w, height=h, alpha=True)
    img.pixels.foreach_set(img_arr.ravel().astype(np.float32))
    img.pack()
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    if bsdf:
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
    return mat


def make_ballast_image(size=256):
    """Seamless crushed-andesite ballast gravel with cross-track oil/rust weathering gradient."""
    rng = np.random.default_rng(1337)
    arr = np.ones((size, size, 4), dtype=np.float32)
    u = np.linspace(0.0, 1.0, size)[None, :]
    # Cross-track tonal gradient: darker weathered rail center -> lighter crushed stone shoulders
    center_darken = 1.0 - 0.24 * np.exp(-((u - 0.5) / 0.28) ** 2)
    rust_band = 0.06 * (np.exp(-((u - 0.32) / 0.07) ** 2) + np.exp(-((u - 0.68) / 0.07) ** 2))
    base_g = 0.48 * center_darken
    arr[:, :, 0] = np.clip(base_g + rust_band, 0.0, 1.0)
    arr[:, :, 1] = np.clip(base_g + rust_band * 0.25, 0.0, 1.0)
    arr[:, :, 2] = np.clip(base_g + 0.02 - rust_band * 0.3, 0.0, 1.0)

    # Multi-scale cohesive gravel chips (smooth contrast avoids distance shimmering)
    for count, rad_lo, rad_hi, delta_lo, delta_hi in (
        (900, 2, 5, -0.14, -0.04),
        (1300, 2, 4, -0.05, 0.09),
        (550, 1, 3, 0.06, 0.14),
    ):
        ys = rng.integers(0, size, count)
        xs = rng.integers(0, size, count)
        rs = rng.integers(rad_lo, rad_hi + 1, count)
        ds = rng.uniform(delta_lo, delta_hi, count)
        for y, x, r, d in zip(ys, xs, rs, ds):
            y0, y1 = max(0, y - r), min(size, y + r)
            x0, x1 = max(0, x - r), min(size, x + r)
            arr[y0:y1, x0:x1, :3] = np.clip(arr[y0:y1, x0:x1, :3] + d, 0.16, 0.78)
    return arr


def make_sleeper_image(w=256, h=64):
    """Weathered Indonesian KAI prestressed concrete sleeper with rail-seat iron-oxide staining."""
    rng = np.random.default_rng(9001)
    arr = np.ones((h, w, 4), dtype=np.float32)
    u = np.linspace(0.0, 1.0, w)[None, :]
    v = np.linspace(0.0, 1.0, h)[:, None]
    # Subtle bevel edge & lengthwise concrete tone gradient
    edge_ao = 0.88 + 0.12 * np.sin(v * np.pi)
    base = (0.71 - 0.05 * np.exp(-((u - 0.5) / 0.22) ** 2)) * edge_ao
    arr[:, :, 0] = base
    arr[:, :, 1] = base + 0.01
    arr[:, :, 2] = base + 0.025
    # Authentic rust/iron-oxide staining directly under both 1067 mm rails (26.4% & 73.6%)
    rust = np.exp(-((u - 0.264) / 0.055) ** 2) + np.exp(-((u - 0.736) / 0.055) ** 2)
    arr[:, :, 0] = np.clip(arr[:, :, 0] - 0.06 * rust, 0.2, 0.92)
    arr[:, :, 1] = np.clip(arr[:, :, 1] - 0.14 * rust, 0.2, 0.92)
    arr[:, :, 2] = np.clip(arr[:, :, 2] - 0.19 * rust, 0.2, 0.92)
    # Fine precast concrete aggregate grain
    grain = rng.uniform(-0.035, 0.035, (h, w, 1)).astype(np.float32)
    arr[:, :, :3] = np.clip(arr[:, :, :3] + grain, 0.18, 0.94)
    return arr


def assign_planar_top_uv(bm, scale_x=1.0, scale_y=1.0, offset_x=0.5, offset_y=0.5):
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            loop[uv_layer].uv = (co.x * scale_x + offset_x, co.y * scale_y + offset_y)


def make_ballast_prism_mesh(name, length_y, mat):
    """Beveled trapezoidal crushed-andesite ballast embankment with tiled top-down UVs."""
    bm = bmesh.new()
    hy = length_y / 2.0
    bw = 1.92  # 3.84m bottom width
    tw = 1.44  # 2.88m top crown width
    h0, h1 = -0.09, 0.09
    v = [
        bm.verts.new((-bw, -hy, h0)),
        bm.verts.new((bw, -hy, h0)),
        bm.verts.new((bw, hy, h0)),
        bm.verts.new((-bw, hy, h0)),
        bm.verts.new((-tw, -hy, h1)),
        bm.verts.new((tw, -hy, h1)),
        bm.verts.new((tw, hy, h1)),
        bm.verts.new((-tw, hy, h1)),
    ]
    bm.faces.new((v[0], v[3], v[2], v[1]))
    bm.faces.new((v[4], v[5], v[6], v[7]))
    bm.faces.new((v[0], v[1], v[5], v[4]))
    bm.faces.new((v[1], v[2], v[6], v[5]))
    bm.faces.new((v[2], v[3], v[7], v[6]))
    bm.faces.new((v[3], v[0], v[4], v[7]))
    assign_planar_top_uv(bm, scale_x=1.0 / (bw * 2.0), scale_y=1.0 / 3.6, offset_x=0.5, offset_y=0.0)
    return create_mesh_from_bmesh(name, bm, mat)


def make_trapezoid_sleeper_mesh(name, mat):
    """Authentic Indonesian prestressed concrete railway sleeper (bantalan beton) with UVs."""
    bm = bmesh.new()
    # Bottom (2.28 x 0.26), Top (2.14 x 0.19), Height 0.15
    v = [
        bm.verts.new((-1.14, -0.13, -0.075)),
        bm.verts.new((1.14, -0.13, -0.075)),
        bm.verts.new((1.14, 0.13, -0.075)),
        bm.verts.new((-1.14, 0.13, -0.075)),
        bm.verts.new((-1.07, -0.095, 0.075)),
        bm.verts.new((1.07, -0.095, 0.075)),
        bm.verts.new((1.07, 0.095, 0.075)),
        bm.verts.new((-1.07, 0.095, 0.075)),
    ]
    bm.faces.new((v[0], v[3], v[2], v[1]))
    bm.faces.new((v[4], v[5], v[6], v[7]))
    bm.faces.new((v[0], v[1], v[5], v[4]))
    bm.faces.new((v[1], v[2], v[6], v[5]))
    bm.faces.new((v[2], v[3], v[7], v[6]))
    bm.faces.new((v[3], v[0], v[4], v[7]))
    assign_planar_top_uv(bm, scale_x=1.0 / 2.28, scale_y=1.0 / 0.26, offset_x=0.5, offset_y=0.5)
    return create_mesh_from_bmesh(name, bm, mat)


def make_vignoles_rail_mesh(name, length_y, mat_head, mat_web):
    """True extruded Vignoles I-beam rail profile (R54 Indonesian mainline standard)."""
    mesh = bpy.data.meshes.new(name)
    mesh.materials.append(mat_web)
    mesh.materials.append(mat_head)

    bm = bmesh.new()
    # Cross-section profile in XZ plane extruded along Y (-L/2 .. +L/2)
    profile = [
        (-0.068, 0.0),    # Foot bottom left
        (0.068, 0.0),     # Foot bottom right
        (0.068, 0.016),   # Foot shoulder right
        (0.016, 0.032),   # Web bottom right
        (0.016, 0.105),   # Web top right
        (0.036, 0.118),   # Head bottom right
        (0.036, 0.152),   # Head top right
        (0.024, 0.160),   # Crown right
        (-0.024, 0.160),  # Crown left
        (-0.036, 0.152),  # Head top left
        (-0.036, 0.118),  # Head bottom left
        (-0.016, 0.105),  # Web top left
        (-0.016, 0.032),  # Web bottom left
        (-0.068, 0.016),  # Foot shoulder left
    ]
    y0 = -length_y / 2.0
    y1 = length_y / 2.0
    front = [bm.verts.new((px, y0, pz)) for (px, pz) in profile]
    back = [bm.verts.new((px, y1, pz)) for (px, pz) in profile]
    n = len(profile)
    for i in range(n):
        j = (i + 1) % n
        f = bm.faces.new((front[i], front[j], back[j], back[i]))
        # Top polished running head uses material slot 1 (mat_head)
        z_avg = 0.5 * (profile[i][1] + profile[j][1])
        f.material_index = 1 if z_avg >= 0.145 else 0
    bm.faces.new(front[::-1])
    bm.faces.new(back)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    return mesh


def make_arched_canopy_mesh(name, span_x, length_y, arch_rise, mat):
    """Curved vaulted steel train-shed roof canopy spanning Gambir's elevated tracks."""
    bm = bmesh.new()
    segs = 14
    half_x = span_x / 2.0
    half_y = length_y / 2.0
    thick = 0.22

    top_front, top_back, bot_front, bot_back = [], [], [], []
    for i in range(segs + 1):
        t = i / segs
        x = -half_x + span_x * t
        u = (t - 0.5) * 2.0  # -1 .. +1
        z = arch_rise * (1.0 - u * u)
        top_front.append(bm.verts.new((x, -half_y, z + thick)))
        top_back.append(bm.verts.new((x, half_y, z + thick)))
        bot_front.append(bm.verts.new((x, -half_y, z)))
        bot_back.append(bm.verts.new((x, half_y, z)))

    for i in range(segs):
        bm.faces.new((top_front[i], top_front[i + 1], top_back[i + 1], top_back[i]))
        bm.faces.new((bot_front[i + 1], bot_front[i], bot_back[i], bot_back[i + 1]))
        bm.faces.new((bot_front[i], bot_front[i + 1], top_front[i + 1], top_front[i]))
        bm.faces.new((bot_back[i + 1], bot_back[i], top_back[i], top_back[i + 1]))

    return create_mesh_from_bmesh(name, bm, mat)


def make_joglo_roof_mesh(name, w_x, l_y, h_z, mat):
    """Iconic Indonesian Betawi / Javanese stepped hipped pavilion roof for Gambir facade."""
    bm = bmesh.new()
    hx, hy = w_x / 2.0, l_y / 2.0
    tx, ty = w_x * 0.28, l_y * 0.34
    v = [
        bm.verts.new((-hx, -hy, 0.0)),
        bm.verts.new((hx, -hy, 0.0)),
        bm.verts.new((hx, hy, 0.0)),
        bm.verts.new((-hx, hy, 0.0)),
        bm.verts.new((-tx, -ty, h_z)),
        bm.verts.new((tx, -ty, h_z)),
        bm.verts.new((tx, ty, h_z)),
        bm.verts.new((-tx, ty, h_z)),
    ]
    bm.faces.new((v[0], v[3], v[2], v[1]))
    bm.faces.new((v[4], v[5], v[6], v[7]))
    bm.faces.new((v[0], v[1], v[5], v[4]))
    bm.faces.new((v[1], v[2], v[6], v[5]))
    bm.faces.new((v[2], v[3], v[7], v[6]))
    bm.faces.new((v[3], v[0], v[4], v[7]))
    return create_mesh_from_bmesh(name, bm, mat)


def build_gambir_station_glb():
    clear_scene()

    # Materials (PBR calibrated for Three.js ACESFilmicToneMapping)
    mat_concrete = make_mat("GambirConcrete", (0.81, 0.83, 0.86, 1.0), 0.04, 0.86)
    mat_concrete_dark = make_mat("GambirConcreteDark", (0.58, 0.62, 0.67, 1.0), 0.06, 0.90)
    mat_cream = make_mat("GambirCreamWall", (0.95, 0.92, 0.86, 1.0), 0.03, 0.78)
    mat_green = make_mat("GambirGreen", (0.09, 0.41, 0.30, 1.0), 0.14, 0.52)
    mat_terracotta = make_mat("GambirTerracotta", (0.63, 0.27, 0.15, 1.0), 0.08, 0.70)
    mat_steel = make_mat("SteelTruss", (0.20, 0.25, 0.33, 1.0), 0.62, 0.42)
    mat_stainless = make_mat("StainlessBench", (0.72, 0.76, 0.80, 1.0), 0.78, 0.26)
    mat_kai_blue = make_mat("KaiOceanBlue", (0.0, 0.35, 0.61, 1.0), 0.16, 0.42)
    mat_kai_orange = make_mat("KaiOrange", (0.93, 0.49, 0.0, 1.0), 0.14, 0.40)
    mat_glass = make_mat("FacadeGlass", (0.10, 0.22, 0.35, 1.0), 0.65, 0.14)
    mat_skylight = make_mat("SkylightGlass", (0.72, 0.89, 0.98, 1.0), 0.18, 0.14, alpha=0.52)
    mat_rail_head = make_mat("RailHeadSteel", (0.88, 0.90, 0.93, 1.0), 0.92, 0.18)
    mat_rail_web = make_mat("RailWebOxide", (0.34, 0.27, 0.23, 1.0), 0.68, 0.66)
    mat_sleeper = make_textured_mat("PrestressedSleeper", make_sleeper_image(), 0.05, 0.88)
    mat_clip = make_mat("PandrolClip", (0.22, 0.20, 0.19, 1.0), 0.65, 0.62)
    mat_ballast = make_textured_mat("ViaductBallast", make_ballast_image(), 0.03, 0.95)
    mat_platform = make_mat("PlatformTerrazzo", (0.87, 0.85, 0.81, 1.0), 0.06, 0.70)
    mat_tactile = make_mat("SafetyYellow", (0.92, 0.70, 0.04, 1.0), 0.05, 0.56)
    mat_marble = make_mat("MonasMarble", (0.96, 0.96, 0.97, 1.0), 0.08, 0.40)
    mat_gold = make_mat("MonasGoldFlame", (0.96, 0.66, 0.08, 1.0), 0.85, 0.22, (0.96, 0.66, 0.08, 1.0), 0.35)

    # =========================================================================
    # 1. ELEVATED VIADUCT STRUCTURE (BOX GIRDER DECK + T-PIERS + PARAPETS)
    # =========================================================================
    deck_mesh = make_beveled_box_mesh("ViaductDeckMesh", VIADUCT_WIDTH, PLAT_LEN + 28.0, 1.35, mat_concrete, 0.12)
    link_obj("Gambir_ViaductDeck", deck_mesh, (VIADUCT_CENTER_X, 0.0, ELEVATION_Z - 0.68))

    approach_w = VIADUCT_WIDTH - 4.8
    approach_l = (CORRIDOR_LEN - (PLAT_LEN + 28.0)) / 2.0
    app_mesh = make_beveled_box_mesh("ApproachSpanMesh", approach_w, approach_l, 1.45, mat_concrete, 0.12)
    app_parapet_mesh = make_beveled_box_mesh("ApproachParapetMesh", 0.55, approach_l, 1.15, mat_concrete_dark, 0.06)
    for d in (-1.0, 1.0):
        ay = d * ((PLAT_LEN + 28.0) / 2.0 + approach_l / 2.0)
        link_obj(f"Gambir_Approach_{int(d)}", app_mesh, (VIADUCT_CENTER_X, ay, ELEVATION_Z - 0.73))
        for side in (-1.0, 1.0):
            link_obj(
                f"Gambir_AppParapet_{int(d)}_{int(side)}",
                app_parapet_mesh,
                (VIADUCT_CENTER_X + side * (approach_w / 2.0 - 0.28), ay, ELEVATION_Z + 0.56),
            )

    parapet_mesh = make_beveled_box_mesh("StationParapetMesh", 0.62, PLAT_LEN + 28.0, 1.36, mat_concrete_dark, 0.08)
    trim_mesh = make_beveled_box_mesh("ViaductGreenTrimMesh", 0.68, PLAT_LEN + 28.0, 0.36, mat_green, 0.04)
    for side in (-1.0, 1.0):
        px = VIADUCT_CENTER_X + side * (VIADUCT_WIDTH / 2.0 - 0.31)
        link_obj(f"Gambir_Parapet_{int(side)}", parapet_mesh, (px, 0.0, ELEVATION_Z + 0.65))
        link_obj(f"Gambir_ViaductTrim_{int(side)}", trim_mesh, (px, 0.0, ELEVATION_Z - 0.55))

    # Instanced Sculpted Concrete Viaduct T-Piers
    pier_col_mesh = make_beveled_box_mesh("PierColMesh", 1.85, 1.85, ELEVATION_Z - 1.35, mat_concrete, 0.18)
    pier_cap_mesh = make_beveled_box_mesh("PierCapMesh", VIADUCT_WIDTH - 2.6, 2.3, 1.15, mat_concrete_dark, 0.14)
    app_cap_mesh = make_beveled_box_mesh("AppCapMesh", approach_w - 2.4, 2.1, 1.1, mat_concrete_dark, 0.14)

    for py in range(-165, 166, 22):
        in_st = abs(py) <= (PLAT_LEN / 2.0 + 12.0)
        cap_m = pier_cap_mesh if in_st else app_cap_mesh
        link_obj(f"PierCap_{py}", cap_m, (VIADUCT_CENTER_X, float(py), ELEVATION_Z - 1.86))
        cols = (-16.0, 0.0, 16.0) if in_st else (-12.0, 12.0)
        for cx in cols:
            link_obj(f"PierCol_{py}_{int(cx)}", pier_col_mesh, (VIADUCT_CENTER_X + cx, float(py), (ELEVATION_Z - 1.35) / 2.0))

    # =========================================================================
    # 2. GROUND LOBBY (LT 1) + MEZZANINE CONCOURSE (LT 2) + JOGLO PAVILIONS
    # =========================================================================
    hall_w = VIADUCT_WIDTH + 13.0
    hall_l = 114.0
    hall_mesh = make_beveled_box_mesh("GambirLowerHallMesh", hall_w, hall_l, ELEVATION_Z - 1.25, mat_cream, 0.14)
    link_obj("Gambir_LowerHall", hall_mesh, (VIADUCT_CENTER_X, 0.0, (ELEVATION_Z - 1.25) / 2.0))

    glass_lt1 = make_beveled_box_mesh("GlassLt1", 0.18, hall_l - 14.0, 3.0, mat_glass, 0.02)
    glass_lt2 = make_beveled_box_mesh("GlassLt2", 0.18, hall_l - 10.0, 2.4, mat_glass, 0.02)
    drop_canopy = make_beveled_box_mesh("DropCanopy", 6.4, hall_l - 8.0, 0.36, mat_green, 0.06)
    col_pillar = make_beveled_box_mesh("ColonnadePillar", 0.56, 0.56, 4.1, mat_green, 0.06)
    joglo_low = make_joglo_roof_mesh("JogloLower", 7.8, 23.0, 1.5, mat_green)
    joglo_top = make_joglo_roof_mesh("JogloTop", 4.6, 14.0, 1.25, mat_terracotta)

    for side in (-1.0, 1.0):
        fx = VIADUCT_CENTER_X + side * (hall_w / 2.0 + 0.06)
        link_obj(f"GlassLt1_{int(side)}", glass_lt1, (fx, 0.0, 1.8))
        link_obj(f"GlassLt2_{int(side)}", glass_lt2, (fx, 0.0, 5.4))
        link_obj(f"DropCanopy_{int(side)}", drop_canopy, (VIADUCT_CENTER_X + side * (hall_w / 2.0 + 3.2), 0.0, 4.1))
        for cy in range(-46, 47, 12):
            link_obj(f"ColPillar_{int(side)}_{cy}", col_pillar, (VIADUCT_CENTER_X + side * (hall_w / 2.0 + 5.8), float(cy), 2.05))
        for ry in (-36.0, 0.0, 36.0):
            rx = VIADUCT_CENTER_X + side * (hall_w / 2.0 + 1.8)
            link_obj(f"JogloLow_{int(side)}_{int(ry)}", joglo_low, (rx, ry, ELEVATION_Z + 0.05))
            link_obj(f"JogloTop_{int(side)}_{int(ry)}", joglo_top, (rx, ry, ELEVATION_Z + 1.50))

    # =========================================================================
    # 3. ACCURATE 1067 MM VIGNOLES RAILS, TRAPEZOID SLEEPERS, PANDROL & GUARD RAILS
    # =========================================================================
    ballast_mesh = make_ballast_prism_mesh("BallastMesh", CORRIDOR_LEN, mat_ballast)
    rail_mesh = make_vignoles_rail_mesh("VignolesR54Rail", CORRIDOR_LEN, mat_rail_head, mat_rail_web)
    guard_mesh = make_beveled_box_mesh("GuardRailMesh", 0.055, CORRIDOR_LEN * 0.88, 0.09, mat_rail_web, 0.01)
    sleeper_mesh = make_trapezoid_sleeper_mesh("PrestressedSleeperMesh", mat_sleeper)
    clip_mesh = make_beveled_box_mesh("PandrolClipMesh", 0.24, 0.26, 0.055, mat_clip, 0.01)

    for idx, tx in enumerate(TRACK_XS):
        link_obj(f"Ballast_T{idx + 1}", ballast_mesh, (tx, 0.0, ELEVATION_Z + 0.05))
        for side in (-1.0, 1.0):
            rx = tx + side * (RAIL_GAUGE / 2.0)
            link_obj(f"Rail_T{idx + 1}_{int(side)}", rail_mesh, (rx, 0.0, ELEVATION_Z + 0.17))
            link_obj(f"GuardRail_T{idx + 1}_{int(side)}", guard_mesh, (tx + side * (RAIL_GAUGE / 2.0 - 0.17), 0.0, ELEVATION_Z + 0.24))

    # Linked instanced sleepers & Pandrol clips along platform & approach zones (shared meshes = tiny GLB!)
    sleeper_step = 1.25
    y_cursor = -165.0
    s_idx = 0
    while y_cursor <= 165.0:
        for tx in TRACK_XS:
            link_obj(f"Sleeper_{s_idx}", sleeper_mesh, (tx, y_cursor, ELEVATION_Z + 0.125))
            if abs(y_cursor) <= 95.0:
                for side in (-1.0, 1.0):
                    link_obj(f"Clip_{s_idx}_{int(side)}", clip_mesh, (tx + side * (RAIL_GAUGE / 2.0), y_cursor, ELEVATION_Z + 0.205))
            s_idx += 1
        y_cursor += sleeper_step

    # =========================================================================
    # 4. ELEVATED ISLAND PLATFORMS, TACTILE EDGES, ESCALATORS, BENCHES & ARCHED CANOPY
    # =========================================================================
    plat_h = 1.04
    canopy_h = 7.5
    plat_deck_mesh = make_beveled_box_mesh("IslandPlatMesh", 7.2, PLAT_LEN, plat_h, mat_platform, 0.06)
    tactile_mesh = make_beveled_box_mesh("TactileStripMesh", 0.46, PLAT_LEN - 2.0, 0.035, mat_tactile, 0.008)
    curb_mesh = make_beveled_box_mesh("PlatCurbMesh", 0.26, PLAT_LEN, plat_h + 0.02, mat_concrete_dark, 0.03)
    canopy_col_mesh = make_beveled_box_mesh("CanopyColMesh", 0.46, 0.46, canopy_h - plat_h, mat_green, 0.08)
    collar_mesh = make_beveled_box_mesh("ColCollarMesh", 0.54, 0.54, 0.26, mat_kai_orange, 0.04)
    bench_seat_mesh = make_beveled_box_mesh("BenchSeatMesh", 1.15, 3.2, 0.14, mat_stainless, 0.03)
    bench_back_mesh = make_beveled_box_mesh("BenchBackMesh", 0.14, 3.2, 0.56, mat_kai_blue, 0.03)
    esc_glass_mesh = make_beveled_box_mesh("EscalatorGlassMesh", 2.8, 11.5, 1.35, mat_skylight, 0.04)
    esc_frame_mesh = make_beveled_box_mesh("EscalatorFrameMesh", 3.0, 11.7, 0.20, mat_steel, 0.04)

    for p_idx, (px, pw) in enumerate(ISLAND_PLATFORMS):
        link_obj(f"IslandPlatform_{p_idx + 1}", plat_deck_mesh, (px, 0.0, ELEVATION_Z + plat_h / 2.0))
        for edge in (-1.0, 1.0):
            link_obj(f"Curb_{p_idx + 1}_{int(edge)}", curb_mesh, (px + edge * (pw / 2.0 - 0.13), 0.0, ELEVATION_Z + plat_h / 2.0))
            link_obj(f"Tactile_{p_idx + 1}_{int(edge)}", tactile_mesh, (px + edge * (pw / 2.0 - 0.66), 0.0, ELEVATION_Z + plat_h + 0.02))

        for cy in range(-76, 77, 19):
            link_obj(f"CanopyCol_{p_idx}_{cy}", canopy_col_mesh, (px, float(cy), ELEVATION_Z + plat_h + (canopy_h - plat_h) / 2.0))
            link_obj(f"ColCollar_{p_idx}_{cy}", collar_mesh, (px, float(cy), ELEVATION_Z + plat_h + 2.4))
            if abs(cy) <= 60:
                link_obj(f"BenchSeat_{p_idx}_{cy}", bench_seat_mesh, (px, float(cy) + 9.5, ELEVATION_Z + plat_h + 0.48))
                link_obj(f"BenchBack_{p_idx}_{cy}", bench_back_mesh, (px, float(cy) + 9.5, ELEVATION_Z + plat_h + 0.78))

        for ey in (-34.0, 34.0):
            link_obj(f"EscGlass_{p_idx}_{int(ey)}", esc_glass_mesh, (px, ey, ELEVATION_Z + plat_h + 0.68))
            link_obj(f"EscFrame_{p_idx}_{int(ey)}", esc_frame_mesh, (px, ey, ELEVATION_Z + plat_h + 1.38))

    # Vaulted Arched Train Shed Roof Canopy + Exposed Steel Arches + Central Skylight
    canopy_len = 166.0
    arched_roof_mesh = make_arched_canopy_mesh("GambirVaultedCanopyMesh", VIADUCT_WIDTH + 1.4, canopy_len, 3.2, mat_green)
    link_obj("Gambir_VaultedCanopy", arched_roof_mesh, (VIADUCT_CENTER_X, 0.0, ELEVATION_Z + canopy_h - 0.2))

    skylight_mesh = make_beveled_box_mesh("SkylightCrownMesh", 5.8, canopy_len - 4.0, 0.24, mat_skylight, 0.03)
    link_obj("Gambir_SkylightCrown", skylight_mesh, (VIADUCT_CENTER_X, 0.0, ELEVATION_Z + canopy_h + 3.05))

    truss_mesh = make_beveled_box_mesh("SteelTrussMesh", VIADUCT_WIDTH - 0.6, 0.42, 0.48, mat_steel, 0.05)
    for ty in range(-76, 77, 19):
        link_obj(f"RoofTruss_{ty}", truss_mesh, (VIADUCT_CENTER_X, float(ty), ELEVATION_Z + canopy_h - 0.1))

    # =========================================================================
    # 5. ICONIC TUGU MONAS MONUMENT ON WEST MEDAN MERDEKA HORIZON
    # =========================================================================
    monas_x = VIADUCT_CENTER_X - 155.0
    monas_y = 24.0
    link_obj("Monas_Base", make_beveled_box_mesh("MonasBaseM", 26.0, 26.0, 8.0, mat_marble, 0.3), (monas_x, monas_y, 4.0))
    link_obj("Monas_Cup", make_joglo_roof_mesh("MonasCupM", 20.0, 20.0, 4.5, mat_marble), (monas_x, monas_y, 8.0))
    link_obj("Monas_Shaft", make_beveled_box_mesh("MonasShaftM", 5.4, 5.4, 58.0, mat_marble, 0.25), (monas_x, monas_y, 41.0))
    link_obj("Monas_Crown", make_beveled_box_mesh("MonasCrownM", 7.4, 7.4, 2.4, mat_marble, 0.2), (monas_x, monas_y, 71.0))
    link_obj("Monas_Flame", make_joglo_roof_mesh("MonasFlameM", 3.8, 3.8, 9.2, mat_gold), (monas_x, monas_y, 72.2))

    # Export clean glTF 2.0 Binary (.glb) — zero external Draco WASM dependency!
    out_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../public/models"))
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, "gambir_station.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_materials="EXPORT",
        export_normals=True,
        export_image_format="WEBP",
        export_image_quality=85,
    )
    size_kb = os.path.getsize(out_path) / 1024.0
    print(f"[BLENDER CLI] Exported Stasiun Gambir GLB: {out_path} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    build_gambir_station_glb()
