"""
Blender CLI Production Pipeline: Major Indonesian Stations (`Stasiun Besar`) Architectural Shells
=================================================================================================
Exports 4 architecturally accurate Indonesian heritage & modern major-station `.glb` hero buildings
(complementing elevated `gambir_station.glb`), aligned with Three.js side-platform building origin
(`buildingX = -15.5`, facing tracks on +X):
  1. `public/models/stations/bandung_artdeco.glb`   -> Bandung (BD), Bogor (BOO)
  2. `public/models/stations/yogya_heritage.glb`    -> Yogyakarta Tugu (YK), Solo Balapan (SLO), Sukabumi (SI)
  3. `public/models/stations/gubeng_colonial.glb`   -> Surabaya Gubeng (SGU), Pasarturi (SBI), Pasar Senen (PSE), Tangerang (TNG)
  4. `public/models/stations/kota_beos_coastal.glb` -> Jakarta Kota Beos (JAKK), Semarang Tawang (SMT), Tanjung Priok (TPK), Cilacap (CLP)

Applies el4cteo/blender-skills PBR calibration & draw-call static mesh merging.

Usage:
    blender --background --python scripts/blender/build_major_stations.py
"""

import math
import os
import bmesh
import bpy
from mathutils import Matrix

BUILDING_X = -15.5


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, metallic=0.05, roughness=0.68, coat=0.0, alpha=1.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if coat > 0 and "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat
            bsdf.inputs["Coat Roughness"].default_value = 0.08
        if alpha < 1.0:
            bsdf.inputs["Alpha"].default_value = alpha
            mat.blend_method = "BLEND"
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


def link(name, mesh, loc=(0.0, 0.0, 0.0), rot=(0.0, 0.0, 0.0), objs=None):
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    bpy.context.scene.collection.objects.link(obj)
    if objs is not None:
        objs.append(obj)
    return obj


def box_mesh(name, sx, sy, sz, mat, bevel=0.08):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((sx, sy, sz, 1.0)))
    if bevel > 0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=min(bevel, sx * 0.2, sy * 0.2, sz * 0.2),
            segments=1,
            affect="EDGES",
            clamp_overlap=True,
        )
    return mesh_from_bm(name, bm, mat)


def pitched_roof_mesh(name, wx, ly, hz, mat, top_ratio=0.18):
    bm = bmesh.new()
    hx, hy = wx / 2.0, ly / 2.0
    tx, ty = wx * top_ratio, ly * 0.42
    v = [
        bm.verts.new((-hx, -hy, 0.0)),
        bm.verts.new((hx, -hy, 0.0)),
        bm.verts.new((hx, hy, 0.0)),
        bm.verts.new((-hx, hy, 0.0)),
        bm.verts.new((-tx, -ty, hz)),
        bm.verts.new((tx, -ty, hz)),
        bm.verts.new((tx, ty, hz)),
        bm.verts.new((-tx, ty, hz)),
    ]
    bm.faces.new((v[0], v[3], v[2], v[1]))
    bm.faces.new((v[4], v[5], v[6], v[7]))
    bm.faces.new((v[0], v[1], v[5], v[4]))
    bm.faces.new((v[1], v[2], v[6], v[5]))
    bm.faces.new((v[2], v[3], v[7], v[6]))
    bm.faces.new((v[3], v[0], v[4], v[7]))
    return mesh_from_bm(name, bm, mat)


def barrel_vault_mesh(name, span_x, len_y, rise_z, mat):
    """Curved colonial Dutch overkapping / Beos vaulted hall roof."""
    bm = bmesh.new()
    segs = 12
    hx, hy = span_x / 2.0, len_y / 2.0
    thick = 0.26
    tf, tb, bf, bb = [], [], [], []
    for i in range(segs + 1):
        t = i / segs
        x = -hx + span_x * t
        ang = t * math.pi
        z = math.sin(ang) * rise_z
        tf.append(bm.verts.new((x, -hy, z + thick)))
        tb.append(bm.verts.new((x, hy, z + thick)))
        bf.append(bm.verts.new((x, -hy, z)))
        bb.append(bm.verts.new((x, hy, z)))
    for i in range(segs):
        bm.faces.new((tf[i], tf[i + 1], tb[i + 1], tb[i]))
        bm.faces.new((bf[i + 1], bf[i], bb[i], bb[i + 1]))
        bm.faces.new((bf[i], bf[i + 1], tf[i + 1], tf[i]))
        bm.faces.new((bb[i + 1], bb[i], tb[i], tb[i + 1]))
    return mesh_from_bm(name, bm, mat)


def join_and_export(objs, name, out_path):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in objs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_materials="EXPORT",
        export_normals=True,
    )
    return os.path.getsize(out_path) / 1024.0


def build_bandung_artdeco(out_dir):
    """Stasiun Bandung (BD) — Iconic Art Deco / Nieuwe Bouwen white facade + vertical fin tower."""
    clear_scene()
    objs = []
    white = make_mat("ArtDecoWhite", (0.94, 0.93, 0.90, 1.0), 0.04, 0.72)
    cream = make_mat("ArtDecoCream", (0.86, 0.83, 0.77, 1.0), 0.04, 0.78)
    slate = make_mat("ArtDecoSlate", (0.20, 0.25, 0.32, 1.0), 0.25, 0.56)
    rail_b = make_mat("RailBlue", (0.0, 0.30, 0.58, 1.0), 0.14, 0.42, coat=0.6)
    rail_o = make_mat("RailOrange", (0.92, 0.44, 0.02, 1.0), 0.12, 0.38, coat=0.6)
    glass = make_mat("HeroGlass", (0.09, 0.20, 0.33, 1.0), 0.55, 0.12, coat=0.9, emission=(0.98, 0.88, 0.56, 1.0), emission_strength=0.14)

    # Main Art Deco horizontal concourse wings
    link("MainWing", box_mesh("BDWingM", 12.2, 76.0, 9.6, white, 0.14), (BUILDING_X, 0.0, 4.8), objs=objs)
    link("AtriumBlock", box_mesh("BDAtriumM", 14.0, 24.0, 12.4, white, 0.16), (BUILDING_X, 0.0, 6.2), objs=objs)

    # Iconic Bandung vertical Art Deco fin tower & illuminated clock face
    link("DecoTower", box_mesh("BDTowerM", 5.8, 6.4, 21.5, white, 0.16), (BUILDING_X - 1.2, 0.0, 10.75), objs=objs)
    for dy in (-1.6, 0.0, 1.6):
        link(f"Fin_{int(dy * 10)}", box_mesh(f"BDFinM_{int(dy * 10)}", 6.4, 0.48, 22.8, cream, 0.06), (BUILDING_X - 1.2, dy, 11.4), objs=objs)
    link("TowerCap", box_mesh("BDCapM", 6.8, 7.2, 1.2, rail_b, 0.08), (BUILDING_X - 1.2, 0.0, 21.8), objs=objs)

    # Horizontal cantilevered Art Deco concrete sun-shading ribs (luifel)
    for z in (4.2, 7.6, 9.8):
        link(f"CanopyRib_{int(z)}", box_mesh(f"BDRib_{int(z)}", 15.2, 78.0, 0.42, cream, 0.06), (BUILDING_X, 0.0, z), objs=objs)
    link("RoofSlab", box_mesh("BDRoofM", 13.0, 77.0, 0.9, slate, 0.08), (BUILDING_X, 0.0, 10.2), objs=objs)

    # Art Deco ribbon glazing & accent bands
    link("AtriumGlass", box_mesh("BDAGlassM", 14.3, 19.0, 7.8, glass, 0.04), (BUILDING_X, 0.0, 5.4), objs=objs)
    for wy in (-28.0, -18.0, 18.0, 28.0):
        link(f"WingGlass_{int(wy)}", box_mesh(f"BDWGlass_{int(wy)}", 12.5, 6.8, 3.8, glass, 0.03), (BUILDING_X, wy, 5.8), objs=objs)
    link("BlueFascia", box_mesh("BDBlueM", 0.32, 76.0, 1.15, rail_b, 0.04), (BUILDING_X + 6.2, 0.0, 9.0), objs=objs)
    link("OrangeTrim", box_mesh("BDOrM", 0.36, 76.0, 0.30, rail_o, 0.02), (BUILDING_X + 6.24, 0.0, 8.25), objs=objs)

    # Wide heritage butterfly veranda columns facing Track 1
    col_m = box_mesh("BDColM", 0.72, 0.72, 8.2, white, 0.08)
    for cy in range(-34, 35, 8):
        link(f"Col_{cy}", col_m, (-8.8, float(cy), 4.1), objs=objs)

    return join_and_export(objs, "Station_Bandung_ArtDeco", os.path.join(out_dir, "bandung_artdeco.glb"))


def build_yogya_heritage(out_dir):
    """Stasiun Yogyakarta Tugu (YK) / Solo Balapan — Indische Empire colonnade + Keraton limasan roofs."""
    clear_scene()
    objs = []
    stucco = make_mat("YogyaWhite", (0.96, 0.94, 0.89, 1.0), 0.03, 0.76)
    terracotta = make_mat("KeratonTerracotta", (0.64, 0.25, 0.14, 1.0), 0.06, 0.74)
    green = make_mat("KeratonGreen", (0.10, 0.36, 0.22, 1.0), 0.12, 0.56)
    gold = make_mat("KeratonGold", (0.86, 0.66, 0.22, 1.0), 0.82, 0.26)
    glass = make_mat("HeroGlass", (0.09, 0.19, 0.32, 1.0), 0.55, 0.12, coat=0.9, emission=(0.98, 0.86, 0.54, 1.0), emission_strength=0.14)

    link("MainHall", box_mesh("YKHallM", 12.6, 78.0, 9.2, stucco, 0.12), (BUILDING_X, 0.0, 4.6), objs=objs)
    link("MainLimasan", pitched_roof_mesh("YKRoofM", 14.8, 82.0, 4.4, terracotta, 0.16), (BUILDING_X, 0.0, 9.2), objs=objs)

    # Grand central Keraton stepped pendopo pavilion + twin flanking gables
    for py, l_y, h_z in ((0.0, 26.0, 6.4), (-28.0, 16.0, 4.2), (28.0, 16.0, 4.2)):
        link(f"PavBody_{int(py)}", box_mesh(f"YKPavB_{int(py)}", 14.4, l_y, 10.6, stucco, 0.14), (BUILDING_X, py, 5.3), objs=objs)
        link(f"PavRoof_{int(py)}", pitched_roof_mesh(f"YKPavR_{int(py)}", 16.2, l_y + 2.6, h_z, terracotta, 0.14), (BUILDING_X, py, 10.6), objs=objs)
        link(f"PavTrim_{int(py)}", box_mesh(f"YKPavT_{int(py)}", 15.0, l_y + 1.0, 0.42, green, 0.04), (BUILDING_X, py, 10.4), objs=objs)
        link(f"PavGold_{int(py)}", box_mesh(f"YKPavG_{int(py)}", 0.8, l_y * 0.25, 0.7, gold, 0.06), (BUILDING_X, py, 10.6 + h_z + 0.3), objs=objs)

    # Colonial arched colonnade & tall mullioned heritage doors/windows
    col_m = box_mesh("YKColM", 0.78, 0.78, 8.6, stucco, 0.08)
    cap_m = box_mesh("YKCapM", 1.12, 1.12, 0.42, green, 0.04)
    for cy in range(-36, 37, 6):
        link(f"Col_{cy}", col_m, (-8.6, float(cy), 4.3), objs=objs)
        link(f"Cap_{cy}", cap_m, (-8.6, float(cy), 8.6), objs=objs)
    for wy in range(-30, 31, 10):
        link(f"ArchWin_{wy}", box_mesh(f"YKW_{wy}", 14.7, 4.4, 5.2, glass, 0.04), (BUILDING_X, float(wy), 4.6), objs=objs)

    return join_and_export(objs, "Station_Yogya_Heritage", os.path.join(out_dir, "yogya_heritage.glb"))


def build_gubeng_colonial(out_dir):
    """Stasiun Surabaya Gubeng (SGU) — Dutch East Indies arched overkapping + clock gable."""
    clear_scene()
    objs = []
    stucco = make_mat("GubengStucco", (0.94, 0.91, 0.85, 1.0), 0.04, 0.76)
    brick = make_mat("GubengBrick", (0.58, 0.26, 0.18, 1.0), 0.05, 0.82)
    steel = make_mat("OverkappingSteel", (0.18, 0.26, 0.36, 1.0), 0.65, 0.40)
    rail_b = make_mat("RailBlue", (0.0, 0.30, 0.58, 1.0), 0.14, 0.42, coat=0.6)
    rail_o = make_mat("RailOrange", (0.92, 0.44, 0.02, 1.0), 0.12, 0.38, coat=0.6)
    glass = make_mat("HeroGlass", (0.09, 0.21, 0.34, 1.0), 0.58, 0.12, coat=0.9, emission=(0.98, 0.88, 0.56, 1.0), emission_strength=0.14)

    link("Hall", box_mesh("SGUHallM", 12.8, 82.0, 10.2, stucco, 0.12), (BUILDING_X, 0.0, 5.1), objs=objs)
    link("BrickPlinth", box_mesh("SGUBrickM", 13.1, 82.4, 2.2, brick, 0.06), (BUILDING_X, 0.0, 1.1), objs=objs)
    link("PitchedRoof", pitched_roof_mesh("SGURoofM", 14.4, 84.0, 3.6, brick, 0.22), (BUILDING_X, 0.0, 10.2), objs=objs)

    # Central Dutch gable clock tower
    link("ClockGable", box_mesh("SGUGableM", 14.2, 18.0, 15.8, stucco, 0.14), (BUILDING_X, 0.0, 7.9), objs=objs)
    link("ClockRoof", pitched_roof_mesh("SGUCRoofM", 15.4, 19.6, 4.4, brick, 0.10), (BUILDING_X, 0.0, 15.8), objs=objs)
    link("ClockDial", box_mesh("SGUClockM", 14.6, 3.6, 3.6, rail_b, 0.08), (BUILDING_X, 0.0, 13.4), objs=objs)

    # Signature cantilevered Dutch vaulted iron overkapping hall projecting over Track 1
    link("OverkappingVault", barrel_vault_mesh("SGUVaultM", 13.5, 86.0, 3.8, steel), (-3.2, 0.0, 8.6), objs=objs)
    link("FasciaB", box_mesh("SGUBM", 0.30, 82.0, 1.2, rail_b, 0.04), (BUILDING_X + 6.5, 0.0, 9.2), objs=objs)
    link("FasciaO", box_mesh("SGUOM", 0.34, 82.0, 0.32, rail_o, 0.02), (BUILDING_X + 6.54, 0.0, 8.4), objs=objs)

    for wy in (-32.0, -20.0, 0.0, 20.0, 32.0):
        link(f"Win_{int(wy)}", box_mesh(f"SGUW_{int(wy)}", 14.5 if wy == 0 else 13.1, 8.2 if wy == 0 else 6.0, 5.4, glass, 0.04), (BUILDING_X, wy, 5.2), objs=objs)

    return join_and_export(objs, "Station_Gubeng_Colonial", os.path.join(out_dir, "gubeng_colonial.glb"))


def build_kota_beos_coastal(out_dir):
    """Stasiun Jakarta Kota (Beos) / Semarang Tawang — Monumental arched barrel-vault concourse."""
    clear_scene()
    objs = []
    limestone = make_mat("BeosLimestone", (0.92, 0.89, 0.83, 1.0), 0.04, 0.74)
    slate = make_mat("BeosVaultSlate", (0.24, 0.30, 0.38, 1.0), 0.38, 0.48)
    terracotta = make_mat("CoastalTerra", (0.66, 0.30, 0.18, 1.0), 0.06, 0.72)
    rail_b = make_mat("RailBlue", (0.0, 0.30, 0.58, 1.0), 0.14, 0.42, coat=0.6)
    glass = make_mat("HeroGlass", (0.08, 0.19, 0.32, 1.0), 0.62, 0.10, coat=0.95, emission=(0.98, 0.88, 0.56, 1.0), emission_strength=0.14)

    # Grand vaulted concourse hall (Beos barrel roof)
    link("GrandConcourse", box_mesh("BeosBodyM", 14.2, 80.0, 11.4, limestone, 0.14), (BUILDING_X, 0.0, 5.7), objs=objs)
    link("MainBarrelVault", barrel_vault_mesh("BeosVaultM", 15.6, 54.0, 6.2, slate), (BUILDING_X, 0.0, 11.4), objs=objs)

    # Twin corner Baroque/Art Deco towers framing the main vault
    for ty in (-34.0, 34.0):
        link(f"Tower_{int(ty)}", box_mesh(f"BeosTow_{int(ty)}", 15.2, 13.0, 16.5, limestone, 0.16), (BUILDING_X, ty, 8.25), objs=objs)
        link(f"TowerRoof_{int(ty)}", pitched_roof_mesh(f"BeosTRoof_{int(ty)}", 16.4, 14.2, 4.2, terracotta, 0.14), (BUILDING_X, ty, 16.5), objs=objs)
        link(f"TowerBand_{int(ty)}", box_mesh(f"BeosTBand_{int(ty)}", 15.5, 13.3, 1.1, rail_b, 0.04), (BUILDING_X, ty, 14.2), objs=objs)

    # Monumental glass clerestory arches along the concourse facade
    for wy in (-18.0, -6.0, 6.0, 18.0):
        link(f"Clerestory_{int(wy)}", box_mesh(f"BeosCls_{int(wy)}", 14.6, 8.8, 7.6, glass, 0.04), (BUILDING_X, wy, 6.2), objs=objs)

    return join_and_export(objs, "Station_KotaBeos_Coastal", os.path.join(out_dir, "kota_beos_coastal.glb"))


def main():
    out_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../public/models/stations"))
    os.makedirs(out_dir, exist_ok=True)
    results = [
        ("bandung_artdeco.glb", build_bandung_artdeco(out_dir)),
        ("yogya_heritage.glb", build_yogya_heritage(out_dir)),
        ("gubeng_colonial.glb", build_gubeng_colonial(out_dir)),
        ("kota_beos_coastal.glb", build_kota_beos_coastal(out_dir)),
    ]
    total = sum(kb for _, kb in results)
    for name, kb in results:
        print(f"[BLENDER STATIONS] {name} -> {kb:.1f} KB")
    print(f"[BLENDER STATIONS] Exported {len(results)} major station shells ({total:.1f} KB total).")


if __name__ == "__main__":
    main()
