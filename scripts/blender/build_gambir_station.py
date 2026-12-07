"""
Blender Headless / Blender-MCP Pipeline Script: Stasiun Jakarta Gambir (GMR) Elevated Viaduct
---------------------------------------------------------------------------------------------
Run directly with Blender CLI:
    blender --background --python scripts/blender/build_gambir_station.py

Or execute inside an active Blender MCP session to inspect, sculpt, bake, and export
optimized glTF/GLB (`public/models/gambir_station.glb`) for Three.js (Desktop Native & Android).
"""

import os
import math
import bpy

ELEVATION_Z = 8.4  # Blender Z-up = Three.js Y-up (8.4m elevated viaduct)
CORRIDOR_LEN = 260.0
RAIL_GAUGE = 1.067  # 1067 mm Indonesian Cape Gauge


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, metallic=0.0, roughness=0.6):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
    return mat


def add_box(name, size, loc, mat, rot=(0.0, 0.0, 0.0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    obj.data.materials.append(mat)
    return obj


def build_gambir_elevated():
    clear_scene()

    mat_concrete = make_mat("GambirConcrete", (0.82, 0.84, 0.86, 1.0), 0.04, 0.88)
    mat_cream = make_mat("GambirCream", (0.96, 0.93, 0.88, 1.0), 0.03, 0.8)
    mat_green = make_mat("GambirGreen", (0.10, 0.42, 0.31, 1.0), 0.14, 0.55)
    mat_terracotta = make_mat("GambirTerracotta", (0.64, 0.28, 0.16, 1.0), 0.08, 0.72)
    mat_rail_head = make_mat("RailSteelHead", (0.88, 0.90, 0.93, 1.0), 0.92, 0.2)
    mat_rail_web = make_mat("RailSteelWeb", (0.35, 0.29, 0.25, 1.0), 0.65, 0.68)
    mat_sleeper = make_mat("ConcreteSleeper", (0.68, 0.71, 0.75, 1.0), 0.05, 0.88)
    mat_tactile = make_mat("SafetyYellow", (0.92, 0.70, 0.03, 1.0), 0.04, 0.6)

    # 1. Elevated Viaduct Box Girder Deck (4 elevated tracks + 2 island platforms)
    viaduct_w = 42.0
    add_box("ViaductDeck", (viaduct_w, CORRIDOR_LEN, 1.35), (0.0, 0.0, ELEVATION_Z - 0.68), mat_concrete)

    # Concrete Viaduct T-Piers
    for y in range(-110, 111, 22):
        add_box(f"PierCrosshead_{y}", (viaduct_w - 2.4, 2.2, 1.1), (0.0, float(y), ELEVATION_Z - 1.85), mat_concrete)
        for x in (-14.0, 0.0, 14.0):
            add_box(f"PierCol_{y}_{int(x)}", (1.8, 1.8, ELEVATION_Z - 1.35), (x, float(y), (ELEVATION_Z - 1.35) / 2.0), mat_concrete)

    # 2. Ground Lobby + Lantai 2 Concourse + Gambir Pitched Pavilions
    add_box("LowerHall", (viaduct_w + 12.0, 112.0, ELEVATION_Z - 1.25), (0.0, 0.0, (ELEVATION_Z - 1.25) / 2.0), mat_cream)
    for side in (-1.0, 1.0):
        for py in (-36.0, 0.0, 36.0):
            add_box(f"JogloRoofLower_{int(side)}_{int(py)}", (7.2, 22.0, 1.3), (side * (viaduct_w / 2 + 7.5), py, ELEVATION_Z + 0.6), mat_green)
            add_box(f"JogloRoofTop_{int(side)}_{int(py)}", (4.4, 14.0, 1.1), (side * (viaduct_w / 2 + 7.5), py, ELEVATION_Z + 1.75), mat_terracotta)

    # 3. Elevated Island Platforms (Peron 1-2 & Peron 3-4) + Yellow Tactile Strips
    plat_len = 220.0
    for idx, px in enumerate((-9.2, 7.8)):
        add_box(f"IslandPlatform_{idx + 1}", (7.2, plat_len, 1.04), (px, 0.0, ELEVATION_Z + 0.52), mat_concrete)
        for edge in (-1.0, 1.0):
            add_box(f"Tactile_{idx + 1}_{int(edge)}", (0.46, plat_len - 2.0, 0.03), (px + edge * 2.95, 0.0, ELEVATION_Z + 1.055), mat_tactile)

    # 4. Accurate 1067 mm Vignoles Rails + Prestressed Sleepers (Jalur 1..4)
    track_xs = (-15.0, -3.4, 2.0, 13.6)
    for t_idx, tx in enumerate(track_xs):
        for side in (-1.0, 1.0):
            rx = tx + side * (RAIL_GAUGE / 2.0)
            add_box(f"RailFoot_{t_idx}_{int(side)}", (0.13, CORRIDOR_LEN, 0.035), (rx, 0.0, ELEVATION_Z + 0.195), mat_rail_web)
            add_box(f"RailWeb_{t_idx}_{int(side)}", (0.045, CORRIDOR_LEN, 0.085), (rx, 0.0, ELEVATION_Z + 0.24), mat_rail_web)
            add_box(f"RailHead_{t_idx}_{int(side)}", (0.075, CORRIDOR_LEN, 0.042), (rx, 0.0, ELEVATION_Z + 0.295), mat_rail_head)
        # Sample sleepers across platform zone
        y = -100.0
        while y <= 100.0:
            add_box(f"Sleeper_{t_idx}_{int(y * 10)}", (2.26, 0.24, 0.14), (tx, y, ELEVATION_Z + 0.135), mat_sleeper)
            y += 1.4

    # 5. Grand Elevated Train Shed Canopy
    add_box("CanopyLeft", (viaduct_w * 0.54, 166.0, 0.28), (-viaduct_w * 0.24, 0.0, ELEVATION_Z + 8.2), mat_green, rot=(0.0, -0.14, 0.0))
    add_box("CanopyRight", (viaduct_w * 0.54, 166.0, 0.28), (viaduct_w * 0.24, 0.0, ELEVATION_Z + 8.2), mat_green, rot=(0.0, 0.14, 0.0))

    # Export compressed glTF 2.0 Binary (.glb)
    out_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../public/models"))
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, "gambir_station.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_draco_mesh_compression_enable=True,
        export_yup=True,
    )
    print(f"Exported Stasiun Gambir 3D GLB to: {out_path}")


if __name__ == "__main__":
    build_gambir_elevated()
