"""
Blender CLI Production Pipeline: Stasiun Jakarta Gambir (GMR) Elevated Viaduct (+8.4m)
=====================================================================================
Builds the architectural shell and Monas landmark for `public/models/gambir_station.glb`.
The game places the tracks, island platforms and signage from the current station layout.

Usage:
    blender --background --python scripts/blender/build_gambir_station.py
"""

import math
import os
import sys
import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
from game_glb import export_game_glb

ELEVATION_Z = 8.4  # Maps to Three.js Y = +8.4m
CORRIDOR_LEN = 520.0
PLAT_LEN = 254.0
VIADUCT_WIDTH = 46.4
VIADUCT_CENTER_X = 0.0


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
    if mat.use_nodes and any(node.type == "TEX_IMAGE" for node in mat.node_tree.nodes):
        uv = bm.loops.layers.uv.verify()
        bm.normal_update()
        for face in bm.faces:
            n = face.normal
            for loop in face.loops:
                x, y, z = loop.vert.co
                if abs(n.z) > max(abs(n.x), abs(n.y)):
                    loop[uv].uv = (x * 0.3, y * 0.3)
                else:
                    loop[uv].uv = ((y if abs(n.x) > abs(n.y) else x) * 0.3, z * 0.3)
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


def make_concrete_texture(size=128):
    rng = np.random.default_rng(1337)
    grain = rng.normal(0.0, 0.018, (size, size))
    vertical = np.sin(np.linspace(0, math.tau, size, endpoint=False))[None, :]
    shade = 0.77 + grain + 0.025 * vertical
    shade[:2, :] *= 0.92
    image = np.ones((size, size, 4), dtype=np.float32)
    image[:, :, :3] = shade[:, :, None] * (1.0, 0.99, 0.97)
    return image


def make_arched_canopy_mesh(name, span_x, length_y, arch_rise, mat, edge0=-1.0, edge1=1.0):
    """Curved vaulted steel train-shed roof canopy spanning Gambir's elevated tracks."""
    bm = bmesh.new()
    segs = max(2, round(20 * (edge1 - edge0) / 2))
    half_x = span_x / 2.0
    half_y = length_y / 2.0
    thick = 0.22

    top_front, top_back, bot_front, bot_back = [], [], [], []
    for i in range(segs + 1):
        t = i / segs
        u = edge0 + (edge1 - edge0) * t
        x = half_x * u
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

    bm.faces.new((bot_front[0], top_front[0], top_back[0], bot_back[0]))
    bm.faces.new((bot_front[-1], bot_back[-1], top_back[-1], top_front[-1]))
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


def batch_meshes(name, parent, meshes):
    """Joins a station section while retaining separate material primitives."""
    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    joined = bpy.context.object
    joined.name = name
    joined.parent = parent
    return joined


def new_meshes(previous):
    return [obj for obj in bpy.context.scene.objects if obj.type == "MESH" and obj.name not in previous]


def add_brace(name, start, finish, width, material):
    a, b = Vector(start), Vector(finish)
    span = b - a
    mesh = make_beveled_box_mesh(name, width, width, span.length, material, 0)
    link_obj(name, mesh, (a + b) / 2, span.to_track_quat("Z", "Y").to_euler())


def make_monas_flame(material):
    bm = bmesh.new()
    profile = (
        (0.0, 2.25, 0.0), (1.25, 2.65, -0.12), (2.9, 2.19, 0.45),
        (4.5, 1.76, 0.12), (6.3, 1.23, -0.57), (7.7, 0.73, -0.12),
        (9.2, 0.06, 0.55),
    )
    count = 10
    rings = []
    for z, radius, shift in profile:
        rings.append([
            bm.verts.new((
                shift + radius * math.cos(angle) * (1 + 0.11 * math.sin(3 * angle + z)),
                radius * math.sin(angle), z,
            ))
            for angle in (math.tau * i / count for i in range(count))
        ])
    for lower, upper in zip(rings, rings[1:]):
        for i in range(count):
            j = (i + 1) % count
            bm.faces.new((lower[i], lower[j], upper[j], upper[i])).smooth = True
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    return create_mesh_from_bmesh("MonasFlameMesh", bm, material)


def build_gambir_station_glb():
    clear_scene()

    # Materials (PBR calibrated for Three.js ACESFilmicToneMapping)
    mat_concrete = make_textured_mat("GambirWeatheredConcrete", make_concrete_texture(), 0.04, 0.86)
    mat_concrete_dark = make_mat("GambirConcreteDark", (0.58, 0.62, 0.67, 1.0), 0.06, 0.90)
    mat_cream = make_mat("GambirCreamWall", (0.95, 0.92, 0.86, 1.0), 0.03, 0.78)
    mat_green = make_mat("GambirGreen", (0.09, 0.41, 0.30, 1.0), 0.14, 0.52)
    mat_roof_green = make_mat("GambirRoofGreen", (0.043, 0.24, 0.17, 1.0), 0.24, 0.54)
    mat_steel = make_mat("SteelTruss", (0.20, 0.25, 0.33, 1.0), 0.62, 0.42)
    mat_glass = make_mat("FacadeGlass", (0.10, 0.22, 0.35, 1.0), 0.65, 0.14)
    mat_skylight = make_mat("SkylightGlass", (0.72, 0.89, 0.98, 1.0), 0.18, 0.14, alpha=0.52)
    mat_marble = make_mat("MonasMarble", (0.96, 0.96, 0.97, 1.0), 0.08, 0.40)
    mat_gold = make_mat("MonasGoldFlame", (0.96, 0.66, 0.08, 1.0), 0.85, 0.22, (0.96, 0.66, 0.08, 1.0), 0.35)
    architecture = bpy.data.objects.new("GambirArchitecture", None)
    architecture["deckWidthM"] = VIADUCT_WIDTH
    bpy.context.scene.collection.objects.link(architecture)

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

    for py in range(-251, 252, 22):
        in_st = abs(py) <= (PLAT_LEN / 2.0 + 12.0)
        cap_m = pier_cap_mesh if in_st else app_cap_mesh
        link_obj(f"PierCap_{py}", cap_m, (VIADUCT_CENTER_X, float(py), ELEVATION_Z - 1.86))
        cols = (-16.0, 0.0, 16.0) if in_st else (-12.0, 12.0)
        for cx in cols:
            link_obj(f"PierCol_{py}_{int(cx)}", pier_col_mesh, (VIADUCT_CENTER_X + cx, float(py), (ELEVATION_Z - 1.35) / 2.0))
    bearing_mesh = make_beveled_box_mesh("PierBearing", 1.45, 1.14, 0.24, mat_steel, 0.04)
    for py in range(-251, 252, 22):
        for x in (-15.0, 0.0, 15.0):
            link_obj("PierBearing", bearing_mesh, (x, py, ELEVATION_Z - 1.27))
    foundations = batch_meshes("GambirViaduct", architecture, new_meshes(set()))
    previous = {foundations.name}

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
    joglo_top = make_joglo_roof_mesh("JogloTop", 4.6, 14.0, 1.25, mat_roof_green)
    facade_mullion = make_beveled_box_mesh("FacadeMullion", 0.22, 0.14, 2.92, mat_steel, 0.015)
    facade_spandrel = make_beveled_box_mesh("FacadeSpandrel", 0.34, hall_l - 8, 0.46, mat_green, 0.03)
    entrance_mesh = make_beveled_box_mesh("EntranceGlass", 0.32, 7.5, 3.46, mat_glass, 0.025)

    for side in (-1.0, 1.0):
        fx = VIADUCT_CENTER_X + side * (hall_w / 2.0 + 0.06)
        link_obj(f"GlassLt1_{int(side)}", glass_lt1, (fx, 0.0, 1.8))
        link_obj(f"GlassLt2_{int(side)}", glass_lt2, (fx, 0.0, 5.4))
        link_obj(f"DropCanopy_{int(side)}", drop_canopy, (VIADUCT_CENTER_X + side * (hall_w / 2.0 + 3.2), 0.0, 4.1))
        link_obj("FacadeSpandrel", facade_spandrel, (fx + side * 0.13, 0, 3.65))
        link_obj("FacadeSpandrel", facade_spandrel, (fx + side * 0.13, 0, 6.72))
        for my in range(-45, 46, 5):
            link_obj("FacadeMullion", facade_mullion, (fx + side * 0.17, my, 5.18))
            if abs(my) >= 5:
                link_obj("FacadeMullion", facade_mullion, (fx + side * 0.17, my, 1.8))
        link_obj("EntranceGlass", entrance_mesh, (fx + side * 0.21, 0, 1.76))
        for cy in range(-46, 47, 12):
            link_obj(f"ColPillar_{int(side)}_{cy}", col_pillar, (VIADUCT_CENTER_X + side * (hall_w / 2.0 + 5.8), float(cy), 2.05))
        for ry in (-36.0, 0.0, 36.0):
            rx = VIADUCT_CENTER_X + side * (hall_w / 2.0 + 1.8)
            link_obj(f"JogloLow_{int(side)}_{int(ry)}", joglo_low, (rx, ry, ELEVATION_Z + 0.05))
            link_obj(f"JogloTop_{int(side)}_{int(ry)}", joglo_top, (rx, ry, ELEVATION_Z + 1.50))
    lobby = batch_meshes("GambirLobby", architecture, new_meshes(previous))
    previous.add(lobby.name)

    # Vaulted train shed with a clear opening for the skylight and exposed steel framing.
    canopy_len = 166.0
    canopy_span = VIADUCT_WIDTH + 1.4
    canopy_z = ELEVATION_Z + 7.3
    rise = 3.2
    for first, last in ((-1.0, -0.125), (0.125, 1.0)):
        roof = make_arched_canopy_mesh("GambirRoofPanel", canopy_span, canopy_len, rise, mat_roof_green, first, last)
        link_obj("GambirRoofPanel", roof, (0, 0, canopy_z))

    purlin = make_beveled_box_mesh("RoofPurlin", 0.13, canopy_len, 0.22, mat_steel, 0)
    gutter = make_beveled_box_mesh("RoofGutter", 0.38, canopy_len, 0.29, mat_green, 0.015)
    for u in (-1, -0.76, -0.5, -0.25, -0.125, 0.125, 0.25, 0.5, 0.76, 1):
        x = canopy_span * u / 2
        link_obj("RoofPurlin", purlin, (x, 0, canopy_z + rise * (1 - u * u) - 0.12))
    for side in (-1, 1):
        link_obj("RoofGutter", gutter, (side * canopy_span / 2, 0, canopy_z + 0.06))

    truss = make_beveled_box_mesh("TieBeam", VIADUCT_WIDTH - 0.25, 0.24, 0.30, mat_steel, 0)
    rib = make_arched_canopy_mesh("TransverseArch", canopy_span, 0.22, rise, mat_steel)
    for y in range(-78, 79, 13):
        link_obj("RoofArch", rib, (0, y, canopy_z - 0.25))
        link_obj("RoofTieBeam", truss, (0, y, canopy_z - 0.12))
        for x0, x1 in zip((-17, -10, -3, 4, 11), (-12, -5, 2, 9, 16)):
            upper_z = canopy_z + rise * (1 - (x1 * 2 / canopy_span) ** 2) - 0.20
            add_brace("RoofDiagonal", (x0, y, canopy_z - 0.09), (x1, y, upper_z), 0.16, mat_steel)
    shed = batch_meshes("GambirTrainShed", architecture, new_meshes(previous))
    previous.add(shed.name)
    skylight = make_arched_canopy_mesh("SkylightCrown", canopy_span, canopy_len - 1.0, rise, mat_skylight, -0.125, 0.125)
    skylight_obj = link_obj("GambirSkylight", skylight, (0, 0, canopy_z))
    skylight_obj.parent = architecture
    previous.add(skylight_obj.name)

    # =========================================================================
    # MONAS LANDMARK AT ITS OWN ORIGIN FOR PLACEMENT ON THE PARK SIDE
    # =========================================================================
    monument = bpy.data.objects.new("GambirMonas", None)
    bpy.context.scene.collection.objects.link(monument)
    for footprint, height, base_z in ((34, 0.8, 0.0), (30, 1.2, 0.8), (25, 6, 2.0), (21.5, 0.8, 12.5)):
        plinth = make_beveled_box_mesh("MonasPlinth", footprint, footprint, height, mat_marble, 0.16)
        link_obj("MonasPlinth", plinth, (0, 0, base_z + height / 2))
    cup = make_joglo_roof_mesh("MonasCup", 21.0, 21.0, 4.5, mat_marble)
    link_obj("MonasCup", cup, (0, 0, 12.5), rot=(math.pi, 0, 0))
    shaft = make_joglo_roof_mesh("MonasShaft", 7.0, 7.0, 57.0, mat_marble)
    link_obj("MonasShaft", shaft, (0, 0, 13.3))
    link_obj("MonasCrown", make_beveled_box_mesh("MonasCrown", 5.6, 5.6, 1.75, mat_marble, 0.15), (0, 0, 70.7))
    link_obj("MonasFlame", make_monas_flame(mat_gold), (0, 0, 71.55))
    batch_meshes("MonasLandmark", monument, new_meshes(previous))

    out_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../public/models"))
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, "gambir_station.glb")
    export_game_glb(out_path)
    size_kb = os.path.getsize(out_path) / 1024.0
    print(f"[BLENDER CLI] Exported Stasiun Gambir GLB: {out_path} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    build_gambir_station_glb()
