"""
Blender CLI Production Pipeline: Indonesian KAI Depo Lokomotif & Balai Yasa 3D Models
=====================================================================================
Exports 2 authentic, lightweight, batched PBR `.glb` facility models:
  1. `public/models/facilities/depo_lokomotif.glb`
     - KAI Depo Lokomotif (inspired by Cipinang / Bandung / Sidotopo):
       * 3-bay drive-through Los Perawatan (steel portal hall + clerestory skylight monitor)
       * Recessed inspection pits (lubang periksa) aligned with bay tracks X = -6, 0, +6
       * Depo Head Office & Spare Parts Wing (west flank)
       * 24m Locomotive Turntable (Meja Putar) at (X=0, Z=+54) with pit & operator booth
       * Twin KAI Diesel Fuel Storage Tanks + bund wall + refueling canopy + sanding tower (east flank)
  2. `public/models/facilities/balai_yasa.glb`
     - KAI Balai Yasa (inspired by Manggarai / Yogyakarta Pengok / Surabaya Gubeng):
       * 5-bay Heritage Sawtooth-Roof Overhaul Hall (Los Utama PA, X = -12.8..+12.8)
       * Interior 50-Ton Overhead Bridge Crane (Crane Jembatan kuning-hitam)
       * Transverse Traverser Pit & Transfer Table (Meja Geser) across front of hall (Z = +12..+34)
       * Paint & Livery Shop (Los Cat) on west flank + Bogie/Wheelset Yard & Warehouse on east flank

Coordinate convention:
  Three.js (tx, ty, tz) -> Blender (tx, -tz, ty), exported with `export_yup=True`
  so all meters match Three.js 1:1.

Usage:
    blender --background --python scripts/blender/build_depo_balai_yasa.py
"""

import math
import os
import bmesh
import bpy
from mathutils import Matrix

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(ROOT_DIR, "public", "models", "facilities")


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def t2b(tx, ty, tz):
    """Map Three.js Y-up coordinates (tx, ty, tz) -> Blender Z-up (tx, -tz, ty)."""
    return (tx, -tz, ty)


def make_mat(name, rgba, metallic=0.08, roughness=0.68, coat=0.0, alpha=1.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if coat > 0 and "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat
            bsdf.inputs["Coat Roughness"].default_value = 0.1
        if alpha < 1.0:
            bsdf.inputs["Alpha"].default_value = alpha
            mat.blend_method = "BLEND"
        if emission is not None and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = emission
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


class MaterialBatcher:
    """Batches bmesh geometry per material into single low-draw-call meshes."""

    def __init__(self):
        self.bms = {}
        self.mats = {}

    def _get(self, mat):
        key = mat.name
        if key not in self.bms:
            self.bms[key] = bmesh.new()
            self.mats[key] = mat
        return self.bms[key]

    def add_box(self, sx, sy, sz, mat, pos_three, rot_z=0.0, rot_x=0.0, rot_y=0.0, bevel=0.0):
        """Adds a box sized (sx, sy_up, sz_depth) in Three.js units at Three.js pos (tx, ty, tz)."""
        bm = self._get(mat)
        tmp = bmesh.new()
        # In Blender Z-up: width=sx, depth_Y=sz, height_Z=sy
        bmesh.ops.create_cube(tmp, size=1.0, matrix=Matrix.Diagonal((sx, sz, sy, 1.0)))
        if bevel > 0.0:
            bmesh.ops.bevel(
                tmp,
                geom=list(tmp.edges),
                offset=min(bevel, sx * 0.18, sy * 0.18, sz * 0.18),
                segments=1,
                affect="EDGES",
                clamp_overlap=True,
            )
        m_rot = (
            Matrix.Rotation(rot_y, 4, "Z")
            @ Matrix.Rotation(rot_x, 4, "X")
            @ Matrix.Rotation(rot_z, 4, "Y")
        )
        loc = t2b(*pos_three)
        m_all = Matrix.Translation(loc) @ m_rot
        bmesh.ops.transform(tmp, matrix=m_all, verts=tmp.verts)
        self._merge(tmp, bm)
        tmp.free()

    def add_cylinder(self, r_top, r_bot, height, segs, mat, pos_three, rot_x=0.0, rot_z=0.0):
        bm = self._get(mat)
        tmp = bmesh.new()
        bmesh.ops.create_cone(
            tmp,
            cap_ends=True,
            cap_tris=False,
            segments=segs,
            radius1=r_bot,
            radius2=r_top,
            depth=height,
        )
        m_rot = Matrix.Rotation(rot_x, 4, "X") @ Matrix.Rotation(rot_z, 4, "Y")
        loc = t2b(*pos_three)
        bmesh.ops.transform(tmp, matrix=Matrix.Translation(loc) @ m_rot, verts=tmp.verts)
        self._merge(tmp, bm)
        tmp.free()

    def add_ring_cylinder(self, r_outer, r_inner, height, segs, mat, pos_three):
        """Creates a hollow ring (turntable pit wall / curb)."""
        bm = self._get(mat)
        tmp = bmesh.new()
        hz = height / 2.0
        top_out, top_in, bot_out, bot_in = [], [], [], []
        for i in range(segs):
            a = 2.0 * math.pi * i / segs
            ca, sa = math.cos(a), math.sin(a)
            top_out.append(tmp.verts.new((ca * r_outer, sa * r_outer, hz)))
            top_in.append(tmp.verts.new((ca * r_inner, sa * r_inner, hz)))
            bot_out.append(tmp.verts.new((ca * r_outer, sa * r_outer, -hz)))
            bot_in.append(tmp.verts.new((ca * r_inner, sa * r_inner, -hz)))
        for i in range(segs):
            j = (i + 1) % segs
            tmp.faces.new((top_out[i], top_out[j], top_in[j], top_in[i]))
            tmp.faces.new((bot_in[i], bot_in[j], bot_out[j], bot_out[i]))
            tmp.faces.new((bot_out[i], bot_out[j], top_out[j], top_out[i]))
            tmp.faces.new((top_in[i], top_in[j], bot_in[j], bot_in[i]))
        loc = t2b(*pos_three)
        bmesh.ops.transform(tmp, matrix=Matrix.Translation(loc), verts=tmp.verts)
        self._merge(tmp, bm)
        tmp.free()

    def add_prism_gable(self, width_x, height_y, length_z, mat, pos_three):
        """Triangular gable roof prism running along Three.js Z axis."""
        bm = self._get(mat)
        tmp = bmesh.new()
        hx, hl = width_x / 2.0, length_z / 2.0
        # Blender Y = -tz, Z = ty
        v0 = tmp.verts.new((-hx, -hl, 0.0))
        v1 = tmp.verts.new((hx, -hl, 0.0))
        v2 = tmp.verts.new((0.0, -hl, height_y))
        v3 = tmp.verts.new((-hx, hl, 0.0))
        v4 = tmp.verts.new((hx, hl, 0.0))
        v5 = tmp.verts.new((0.0, hl, height_y))
        tmp.faces.new((v0, v1, v2))
        tmp.faces.new((v4, v3, v5))
        tmp.faces.new((v0, v2, v5, v3))
        tmp.faces.new((v1, v4, v5, v2))
        tmp.faces.new((v0, v3, v4, v1))
        loc = t2b(*pos_three)
        bmesh.ops.transform(tmp, matrix=Matrix.Translation(loc), verts=tmp.verts)
        self._merge(tmp, bm)
        tmp.free()

    def add_sawtooth_bay(self, width_x, height_y, length_z, mat_roof, mat_glass, pos_three):
        """Single industrial sawtooth roof bay along X with glazed vertical clerestory face."""
        hx, hl = width_x / 2.0, length_z / 2.0
        # Sloped roof plate
        bm_r = self._get(mat_roof)
        tmp = bmesh.new()
        # Steeper glazed side on -X, gently sloped corrugated roof toward +X
        t = 0.22
        # Lower & upper vertices
        v0 = tmp.verts.new((-hx, -hl, height_y))
        v1 = tmp.verts.new((hx, -hl, 0.0))
        v2 = tmp.verts.new((hx, hl, 0.0))
        v3 = tmp.verts.new((-hx, hl, height_y))
        v4 = tmp.verts.new((-hx, -hl, height_y + t))
        v5 = tmp.verts.new((hx, -hl, t))
        v6 = tmp.verts.new((hx, hl, t))
        v7 = tmp.verts.new((-hx, hl, height_y + t))
        tmp.faces.new((v4, v5, v6, v7))
        tmp.faces.new((v3, v2, v1, v0))
        tmp.faces.new((v0, v1, v5, v4))
        tmp.faces.new((v2, v3, v7, v6))
        tmp.faces.new((v3, v0, v4, v7))
        tmp.faces.new((v1, v2, v6, v5))
        loc = t2b(*pos_three)
        bmesh.ops.transform(tmp, matrix=Matrix.Translation(loc), verts=tmp.verts)
        self._merge(tmp, bm_r)
        tmp.free()

        # Glazed vertical face on -X
        self.add_box(0.14, height_y * 0.88, length_z - 0.6, mat_glass, (pos_three[0] - hx + 0.1, pos_three[1] + height_y * 0.45, pos_three[2]))

    def _merge(self, src, dst):
        vmap = {}
        for v in src.verts:
            vmap[v] = dst.verts.new(v.co)
        for f in src.faces:
            try:
                dst.faces.new([vmap[v] for v in f.verts])
            except ValueError:
                pass

    def finalize(self, prefix):
        objs = []
        for key, bm in self.bms.items():
            mesh = bpy.data.meshes.new(f"{prefix}_{key}")
            bm.normal_update()
            bm.to_mesh(mesh)
            bm.free()
            mesh.materials.append(self.mats[key])
            obj = bpy.data.objects.new(f"{prefix}_{key}", mesh)
            bpy.context.scene.collection.objects.link(obj)
            objs.append(obj)
        return objs


def export_glb(filepath):
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )
    kb = os.path.getsize(filepath) / 1024.0
    print(f"[OK] Exported {filepath} ({kb:.1f} KB)")


def build_depo_lokomotif():
    """Exports public/models/facilities/depo_lokomotif.glb"""
    clear_scene()
    b = MaterialBatcher()

    # Calibrated KAI Industrial PBR Palette
    mat_concrete = make_mat("DepoConcrete", (0.76, 0.78, 0.80, 1.0), 0.04, 0.88)
    mat_concrete_dark = make_mat("DepoConcreteDark", (0.48, 0.51, 0.55, 1.0), 0.05, 0.90)
    mat_pit = make_mat("DepoPit", (0.18, 0.20, 0.23, 1.0), 0.06, 0.92)
    mat_wall = make_mat("DepoWallStucco", (0.91, 0.92, 0.94, 1.0), 0.05, 0.72)
    mat_corrugated = make_mat("DepoCorrugated", (0.78, 0.82, 0.86, 1.0), 0.22, 0.56)
    mat_kai_blue = make_mat("DepoKaiBlue", (0.04, 0.28, 0.54, 1.0), 0.16, 0.42, coat=0.2)
    mat_kai_orange = make_mat("DepoKaiOrange", (0.91, 0.43, 0.04, 1.0), 0.14, 0.38, coat=0.2)
    mat_steel = make_mat("DepoSteel", (0.26, 0.31, 0.37, 1.0), 0.65, 0.44)
    mat_yellow = make_mat("DepoSafetyYellow", (0.94, 0.76, 0.10, 1.0), 0.12, 0.40)
    mat_tank_white = make_mat("DepoTankWhite", (0.95, 0.96, 0.97, 1.0), 0.32, 0.34, coat=0.25)
    mat_glass = make_mat("DepoGlass", (0.18, 0.38, 0.56, 1.0), 0.25, 0.16, alpha=0.58)
    mat_lamp = make_mat("DepoBayLamp", (0.99, 0.95, 0.76, 1.0), 0.0, 0.2, emission=(1.0, 0.92, 0.65, 1.0), emission_strength=2.2)

    # 1. Concrete workshop apron slab & recessed inspection pits (Bays 1..3 at X = -6, 0, +6, Z = -58..+18)
    shed_z_center = -20.0
    shed_len = 76.0
    shed_w = 24.4
    wall_h = 8.4

    # Raised concrete walkways between & outside the 3 bay tracks
    for wx, ww in [(-10.4, 3.6), (-3.0, 3.2), (3.0, 3.2), (10.4, 3.6)]:
        b.add_box(ww, 0.24, shed_len + 2.0, mat_concrete, (wx, 0.12, shed_z_center))
    # Dark pit floors under tracks X = -6, 0, +6
    for bx in (-6.0, 0.0, 6.0):
        b.add_box(1.3, 0.12, shed_len - 4.0, mat_pit, (bx, 0.04, shed_z_center))
        # Safety yellow inspection pit curb lines
        for side in (-1, 1):
            b.add_box(0.14, 0.04, shed_len - 4.0, mat_yellow, (bx + side * 1.15, 0.25, shed_z_center))

    # 2. Structural steel H-beam portal frames & corrugated side walls
    for z in range(-56, 20, 8):
        for sx in (-shed_w / 2.0, shed_w / 2.0):
            b.add_box(0.45, wall_h, 0.45, mat_steel, (sx, wall_h / 2.0, float(z)))
        # Transverse roof truss chord
        b.add_box(shed_w, 0.42, 0.32, mat_steel, (0.0, wall_h - 0.35, float(z)))
        # Overhead warm industrial high-bay LED fixtures per bay
        for bx in (-6.0, 0.0, 6.0):
            b.add_box(0.9, 0.16, 1.4, mat_lamp, (bx, wall_h - 0.65, float(z)))

    # Solid lower masonry + corrugated upper cladding + clerestory ribbon windows on West & East walls
    for side in (-1, 1):
        wx = side * (shed_w / 2.0 + 0.12)
        b.add_box(0.32, 3.2, shed_len, mat_wall, (wx, 1.6, shed_z_center))
        b.add_box(0.28, 2.2, shed_len, mat_glass, (wx, 4.3, shed_z_center))
        b.add_box(0.32, 2.8, shed_len, mat_corrugated, (wx, 6.8, shed_z_center))
        # KAI orange & blue horizontal architectural stripe along exterior walls
        b.add_box(0.38, 0.55, shed_len + 0.2, mat_kai_blue, (wx, 7.9, shed_z_center))
        b.add_box(0.38, 0.32, shed_len + 0.2, mat_kai_orange, (wx, 7.35, shed_z_center))

    # Front (+Z = +18) and Rear (-Z = -58) portal facades with 3 drive-through open bay gates
    for fz in (-58.0, 18.0):
        # Upper header fascia above the 6.2m tall bay openings
        b.add_box(shed_w + 0.6, 2.3, 0.45, mat_kai_blue, (0.0, 7.35, fz))
        b.add_box(shed_w + 0.8, 0.42, 0.52, mat_kai_orange, (0.0, 6.32, fz))
        # Vertical piers between bays
        for px in (-12.2, -9.0, -3.0, 3.0, 9.0, 12.2):
            b.add_box(0.65, 6.2, 0.55, mat_wall, (px, 3.1, fz))
        # Rolled-up sectional door housings above each bay opening
        for bx in (-6.0, 0.0, 6.0):
            b.add_box(4.6, 0.62, 0.65, mat_steel, (bx, 6.0, fz))
        # Gable pediment triangle
        b.add_prism_gable(shed_w + 0.8, 3.0, 0.42, mat_corrugated, (0.0, wall_h, fz))

    # Pitched KAI blue industrial roof slopes + central clerestory skylight monitor
    slope_w = shed_w * 0.54
    for side in (-1, 1):
        b.add_box(
            slope_w,
            0.24,
            shed_len + 2.4,
            mat_kai_blue,
            (side * (shed_w * 0.255), wall_h + 1.48, shed_z_center),
            rot_z=side * -0.22,
        )
    # Raised clerestory skylight monitor running down the roof spine
    b.add_box(4.6, 1.45, shed_len - 4.0, mat_glass, (0.0, wall_h + 3.1, shed_z_center))
    b.add_box(5.4, 0.28, shed_len - 2.0, mat_kai_orange, (0.0, wall_h + 3.92, shed_z_center))

    # 3. West-Flank Depo Administration Office & Spare Parts Store (X = -19.5 .. -12.5, Z = -34 .. +6)
    b.add_box(7.2, 6.8, 40.0, mat_wall, (-16.1, 3.4, -14.0), bevel=0.06)
    b.add_box(7.8, 0.45, 41.0, mat_kai_blue, (-16.1, 6.95, -14.0))
    b.add_box(7.9, 0.25, 41.2, mat_kai_orange, (-16.1, 6.55, -14.0))
    # Office windows + concrete sunshade louvers
    for wz in range(-30, 6, 6):
        b.add_box(0.18, 1.5, 3.2, mat_glass, (-19.72, 2.2, float(wz)))
        b.add_box(0.18, 1.5, 3.2, mat_glass, (-19.72, 4.9, float(wz)))
        b.add_box(0.55, 0.14, 3.6, mat_concrete_dark, (-19.95, 3.1, float(wz)))
        b.add_box(0.55, 0.14, 3.6, mat_concrete_dark, (-19.95, 5.8, float(wz)))
    # Office entrance canopy on front (+Z = +6)
    b.add_box(4.6, 0.22, 2.8, mat_kai_orange, (-16.1, 3.3, 7.4))

    # 4. Iconic 24m Locomotive Turntable (Meja Putar Lokomotif) at (X=0, Z=+54)
    tt_z = 54.0
    tt_r = 12.2
    b.add_cylinder(tt_r, tt_r, 0.22, 28, mat_pit, (0.0, 0.05, tt_z))
    b.add_ring_cylinder(tt_r + 1.1, tt_r - 0.15, 0.48, 28, mat_concrete_dark, (0.0, 0.24, tt_z))
    b.add_ring_cylinder(tt_r + 0.25, tt_r - 0.1, 0.06, 28, mat_yellow, (0.0, 0.50, tt_z))
    # Central pivot housing
    b.add_cylinder(1.3, 1.5, 0.65, 14, mat_steel, (0.0, 0.35, tt_z))
    # Steel bridge girder spanning across turntable pit (aligned along Z so locos roll straight onto it)
    b.add_box(2.5, 0.42, tt_r * 1.94, mat_steel, (0.0, 0.28, tt_z))
    for side in (-1, 1):
        b.add_box(0.24, 1.05, tt_r * 1.92, mat_yellow, (side * 1.38, 0.78, tt_z))
    # Turntable operator control cab on east side of bridge
    b.add_box(1.9, 2.5, 2.4, mat_kai_blue, (2.35, 1.55, tt_z - 5.2))
    b.add_box(1.95, 1.1, 2.45, mat_glass, (2.35, 2.05, tt_z - 5.2))
    b.add_box(2.15, 0.2, 2.65, mat_kai_orange, (2.35, 2.9, tt_z - 5.2))

    # 5. East-Flank Diesel Fuel Farm (BBM Solar) & Sanding Tower (X = +18 .. +29, Z = -14 .. +22)
    # Concrete safety bund wall enclosure around twin vertical fuel tanks
    b.add_box(9.6, 0.26, 18.0, mat_concrete_dark, (23.2, 0.13, -4.0))
    for bx_s in (18.5, 27.9):
        b.add_box(0.35, 1.15, 18.0, mat_concrete, (bx_s, 0.65, -4.0))
    for bz_s in (-12.8, 4.8):
        b.add_box(9.6, 1.15, 0.35, mat_concrete, (23.2, 0.65, bz_s))
    # Twin vertical white solar storage tanks with KAI orange & blue bands
    for tz in (-8.2, 0.2):
        b.add_cylinder(2.9, 2.9, 7.4, 20, mat_tank_white, (23.2, 3.95, tz))
        b.add_cylinder(2.96, 2.96, 0.85, 20, mat_kai_orange, (23.2, 4.8, tz))
        b.add_cylinder(2.96, 2.96, 0.45, 20, mat_kai_blue, (23.2, 3.95, tz))
        b.add_cylinder(2.6, 2.95, 0.55, 20, mat_tank_white, (23.2, 7.9, tz))
    # Refueling dispenser island & canopy at Z = +14
    b.add_box(6.4, 0.28, 12.0, mat_concrete, (21.0, 0.14, 14.0))
    b.add_box(7.2, 0.32, 12.8, mat_kai_blue, (21.0, 5.4, 14.0))
    b.add_box(7.4, 0.26, 13.0, mat_kai_orange, (21.0, 5.1, 14.0))
    for cz in (9.2, 18.8):
        for cx in (18.4, 23.6):
            b.add_box(0.34, 5.0, 0.34, mat_steel, (cx, 2.6, cz))
    for dz in (11.5, 16.5):
        b.add_box(0.85, 1.65, 0.75, mat_kai_orange, (19.4, 1.0, dz))
    # Elevated Sanding Tower (Menara Pasir Lokomotif)
    b.add_cylinder(1.5, 1.5, 3.6, 14, mat_corrugated, (17.5, 7.6, -24.0))
    b.add_cylinder(0.3, 1.5, 1.6, 14, mat_steel, (17.5, 5.0, -24.0))
    for sx in (-1.0, 1.0):
        for sz in (-1.0, 1.0):
            b.add_box(0.22, 6.2, 0.22, mat_steel, (17.5 + sx, 3.1, -24.0 + sz))

    b.finalize("Depo")
    export_glb(os.path.join(OUT_DIR, "depo_lokomotif.glb"))


def build_balai_yasa():
    """Exports public/models/facilities/balai_yasa.glb"""
    clear_scene()
    b = MaterialBatcher()

    # Authentic Indonesian Heritage Balai Yasa Palette (Manggarai / Pengok / Gubeng)
    mat_concrete = make_mat("ByConcrete", (0.76, 0.77, 0.79, 1.0), 0.04, 0.88)
    mat_concrete_dark = make_mat("ByConcreteDark", (0.46, 0.49, 0.53, 1.0), 0.06, 0.90)
    mat_pit = make_mat("ByPit", (0.17, 0.19, 0.22, 1.0), 0.08, 0.92)
    mat_stucco = make_mat("ByHeritageStucco", (0.94, 0.92, 0.86, 1.0), 0.04, 0.76)
    mat_brick = make_mat("ByHeritageBrick", (0.64, 0.27, 0.19, 1.0), 0.05, 0.82)
    mat_roof_terra = make_mat("BySawtoothRoof", (0.58, 0.23, 0.16, 1.0), 0.14, 0.66)
    mat_kai_blue = make_mat("ByKaiBlue", (0.04, 0.28, 0.54, 1.0), 0.16, 0.42, coat=0.2)
    mat_kai_orange = make_mat("ByKaiOrange", (0.91, 0.43, 0.04, 1.0), 0.14, 0.38, coat=0.2)
    mat_steel = make_mat("BySteel", (0.24, 0.29, 0.35, 1.0), 0.68, 0.44)
    mat_crane_yellow = make_mat("ByCraneYellow", (0.95, 0.74, 0.08, 1.0), 0.24, 0.36)
    mat_glass = make_mat("ByIndustrialGlass", (0.20, 0.42, 0.60, 1.0), 0.22, 0.14, alpha=0.56)
    mat_lamp = make_mat("ByHighBayLamp", (0.99, 0.96, 0.80, 1.0), 0.0, 0.2, emission=(1.0, 0.94, 0.72, 1.0), emission_strength=2.4)

    # 1. Grand 5-Bay Overhaul Hall (Los Utama PA) — Bays at X = -12.8, -6.4, 0.0, +6.4, +12.8, Z = -72..+2
    hall_z_center = -35.0
    hall_len = 74.0
    hall_w = 36.8
    wall_h = 10.6
    bay_xs = (-12.8, -6.4, 0.0, 6.4, 12.8)

    # Concrete workshop floor + recessed overhaul pits
    b.add_box(hall_w + 1.0, 0.26, hall_len + 2.0, mat_concrete, (0.0, 0.13, hall_z_center))
    for bx in bay_xs:
        b.add_box(1.35, 0.14, hall_len - 6.0, mat_pit, (bx, 0.20, hall_z_center))
        for side in (-1, 1):
            b.add_box(0.14, 0.04, hall_len - 6.0, mat_crane_yellow, (bx + side * 1.15, 0.28, hall_z_center))

    # Heritage side walls (red-brick lower wainscot + cream stucco + tall industrial gridded windows)
    for side in (-1, 1):
        wx = side * (hall_w / 2.0)
        b.add_box(0.45, 2.8, hall_len, mat_brick, (wx, 1.4, hall_z_center))
        b.add_box(0.42, 7.8, hall_len, mat_stucco, (wx, 6.7, hall_z_center))
        # Structural brick pilasters & tall industrial glazing along sides
        for z in range(-68, 2, 10):
            b.add_box(0.68, wall_h, 0.9, mat_brick, (wx, wall_h / 2.0, float(z)))
            if z < -2:
                b.add_box(0.48, 4.6, 6.2, mat_glass, (wx, 6.2, float(z) + 5.0))
        # Upper cornice trim
        b.add_box(0.75, 0.55, hall_len + 0.6, mat_kai_blue, (wx, wall_h + 0.1, hall_z_center))

    # Rear wall (-Z = -72) solid heritage masonry with clerestory arches
    b.add_box(hall_w + 0.5, 3.0, 0.5, mat_brick, (0.0, 1.5, -72.0))
    b.add_box(hall_w + 0.5, 7.6, 0.45, mat_stucco, (0.0, 6.8, -72.0))
    for bx in bay_xs:
        b.add_box(3.8, 3.6, 0.55, mat_glass, (bx, 6.8, -72.0))

    # Front monumental portal facade (+Z = +2.0) facing the Traverser Pit with 5 huge overhaul gates (clear height = 6.8m)
    front_z = 2.0
    b.add_box(hall_w + 0.8, 3.8, 0.6, mat_stucco, (0.0, 8.7, front_z))
    b.add_box(hall_w + 1.0, 0.65, 0.72, mat_kai_blue, (0.0, 10.45, front_z))
    b.add_box(hall_w + 1.0, 0.35, 0.75, mat_kai_orange, (0.0, 9.95, front_z))
    # Heritage central crown pediment on front facade
    b.add_box(13.0, 2.2, 0.78, mat_stucco, (0.0, 11.7, front_z))
    b.add_box(13.6, 0.45, 0.85, mat_roof_terra, (0.0, 12.9, front_z))
    # Brick gate piers between the 5 bay openings
    for px in (-18.4, -15.8, -9.6, -3.2, 3.2, 9.6, 15.8, 18.4):
        b.add_box(0.9, 6.8, 0.75, mat_brick, (px, 3.4, front_z))
    for bx in bay_xs:
        b.add_box(4.8, 0.6, 0.75, mat_steel, (bx, 6.8, front_z))

    # 2. Iconic 5-Span Industrial Sawtooth Skylight Roof (Atap Bergerigi Balai Yasa)
    saw_w = (hall_w + 0.6) / 5.0
    for i in range(5):
        sx = -hall_w / 2.0 + saw_w * (i + 0.5)
        b.add_sawtooth_bay(saw_w, 3.2, hall_len + 1.0, mat_roof_terra, mat_glass, (sx, wall_h, hall_z_center))

    # Interior steel columns & Crane Runway Beams + 50-Ton Overhead Bridge Crane (Crane Jembatan)
    for z in range(-66, 2, 12):
        for cx in (-17.6, 17.6):
            b.add_box(0.55, wall_h, 0.55, mat_steel, (cx, wall_h / 2.0, float(z)))
        for bx in bay_xs:
            b.add_box(1.1, 0.18, 1.8, mat_lamp, (bx, wall_h - 0.5, float(z)))

    for cx in (-17.1, 17.1):
        b.add_box(0.45, 0.75, hall_len - 2.0, mat_steel, (cx, 7.5, hall_z_center))

    # Twin Overhead Yellow Bridge Cranes at Z = -22 and Z = -48
    for cz in (-22.0, -48.0):
        for dz in (-0.85, 0.85):
            b.add_box(34.6, 1.15, 0.55, mat_crane_yellow, (0.0, 8.35, cz + dz))
        # Trolley hoist carriage & hook block suspended over active bay
        hx = 0.0 if cz == -22.0 else -6.4
        b.add_box(2.4, 0.95, 2.2, mat_steel, (hx, 8.9, cz))
        b.add_box(0.7, 0.7, 0.7, mat_crane_yellow, (hx, 6.2, cz))
        for cx_c in (-0.25, 0.25):
            b.add_cylinder(0.04, 0.04, 2.3, 6, mat_steel, (hx + cx_c, 7.5, cz))

    # 3. Transverse Traverser Pit & Transfer Table (Meja Geser) across front of hall (Z = +12..+34)
    trav_z = 23.0
    trav_w = 56.0
    trav_len = 22.0
    # Recessed concrete traverser pit
    b.add_box(trav_w, 0.16, trav_len, mat_pit, (0.0, 0.06, trav_z))
    for tz_wall in (trav_z - trav_len / 2.0 - 0.35, trav_z + trav_len / 2.0 + 0.35):
        b.add_box(trav_w + 1.2, 0.45, 0.7, mat_concrete_dark, (0.0, 0.22, tz_wall))
        b.add_box(trav_w + 1.2, 0.06, 0.25, mat_crane_yellow, (0.0, 0.46, tz_wall))
    # Transverse guide rails along pit floor
    for gr_z in (trav_z - 8.5, trav_z - 2.8, trav_z + 2.8, trav_z + 8.5):
        b.add_box(trav_w - 1.0, 0.12, 0.16, mat_steel, (0.0, 0.18, gr_z))
    # Steel Transfer Table Carriage parked aligned with center bay X = 0
    b.add_box(4.8, 0.38, trav_len - 0.8, mat_steel, (0.0, 0.36, trav_z))
    for side in (-1, 1):
        b.add_box(0.28, 0.95, trav_len - 1.2, mat_crane_yellow, (side * 2.25, 0.82, trav_z))
    # Traverser operator cab + overhead power collector arch
    b.add_box(2.2, 2.6, 2.6, mat_kai_blue, (3.4, 1.55, trav_z + 6.5))
    b.add_box(2.25, 1.1, 2.65, mat_glass, (3.4, 2.05, trav_z + 6.5))
    b.add_box(2.4, 0.2, 2.8, mat_kai_orange, (3.4, 2.95, trav_z + 6.5))

    # 4. West-Flank Paint & Livery Shop (Los Cat) at X = -30 .. -21.5, Z = -56 .. -4
    b.add_box(8.8, 7.2, 52.0, mat_stucco, (-26.2, 3.6, -30.0), bevel=0.06)
    b.add_box(9.4, 0.45, 53.0, mat_kai_blue, (-26.2, 7.35, -30.0))
    b.add_box(9.5, 0.3, 53.2, mat_kai_orange, (-26.2, 6.95, -30.0))
    # Ventilation cyclone exhaust stacks on Paint Shop roof
    for vz in (-44.0, -30.0, -16.0):
        b.add_cylinder(0.55, 0.65, 3.4, 12, mat_steel, (-26.2, 9.2, vz))
        b.add_cylinder(0.85, 0.55, 0.45, 12, mat_crane_yellow, (-26.2, 10.9, vz))

    # 5. East-Flank Bogie / Wheelset Yard & Heavy Component Warehouse (X = +22 .. +34, Z = -56 .. +2)
    b.add_box(11.0, 0.24, 58.0, mat_concrete_dark, (27.5, 0.12, -27.0))
    # Component warehouse (north half)
    b.add_box(9.0, 6.4, 24.0, mat_brick, (27.5, 3.2, -43.0))
    b.add_prism_gable(9.6, 2.2, 24.6, mat_roof_terra, (27.5, 6.4, -43.0))
    # Stacked spare bogies & wheelset racks (south half, Z = -24 .. -2)
    for bz in (-22.0, -16.0, -10.0, -4.0):
        for bx_p in (24.5, 29.8):
            b.add_box(2.2, 0.72, 2.8, mat_steel, (bx_p, 0.62, bz))
            # Twin steel wheelsets on each spare bogie
            for dz_w in (-0.95, 0.95):
                b.add_cylinder(0.42, 0.42, 1.45, 10, mat_concrete_dark, (bx_p, 0.48, bz + dz_w), rot_z=math.pi / 2.0)

    b.finalize("BalaiYasa")
    export_glb(os.path.join(OUT_DIR, "balai_yasa.glb"))


if __name__ == "__main__":
    build_depo_lokomotif()
    build_balai_yasa()
