"""
Blender 4.0+ CLI Production Pipeline: Stasiun Pasar Senen (PSE) Hero Architecture & Urban District
==================================================================================================
Builds an authentic, reference-matched glTF 2.0 Binary (`public/models/pasar_senen_station.glb`)
aligned millimeter-accurately with Three.js (`src/three3d/pasarSenenStation3D.ts`):
  - 1925 Heritage Staats Spoorwegen Colonial Station Building:
    * Maroon-terracotta hipped clay-tile roofs (central grand hall + lower north/south wings)
    * Twin iconic white square rooftop ventilation cupolas/lanterns at both ridge ends
    * Warm cream colonial facade with semi-circular ground arcade arches & paired upper windows
    * Full-width two-story dark-steel gridded glass curtain-wall atrium (Hall Kaca Depan)
    * Projecting entrance veranda canopy supported by grey cylindrical columns
  - Modern KAI Development Hall & Elevated Glass Skybridge (Rencana Pengembangan KAI):
    * Slatted bronze-timber & dark-steel concourse hall at the North end
    * Interior curved steel portal arches, central staircase & twin escalators
    * Full-span glazed Skybridge (Crossing Penumpang) crossing over all 6 tracks (Y=+7.8m)
    * Glazed vertical escalator/lift pavilions descending onto Island Platforms 2, 3 & East Platform 4
  - Iconic Front Plaza & Monumen Perjuangan Senen (Patung Pejuang 45):
    * Circular concentric stone inlay ring, tapered trapezoidal concrete pedestal & sculpted bronze statue group
    * White-roofed angled pedestrian walkway canopy (Selasar Kanopi Putih Miring)
    * Twin manicured grass bed curbs, black modern plaza lamp posts & coral-orange utility shed
  - Jalan Raya Pasar Senen & TransJakarta Infrastructure:
    * Elevated Halte TransJakarta Senen shelter + ramp
    * Iconic colorful modern rib-arch JPO Senen pedestrian skywalk over Jalan Raya
  - Lingkungan Pasar Senen Commercial District:
    * Pasar Senen Jaya Blok III iconic white & golden-ochre multi-story market building + rooftop AC chillers
    * Plaza Atrium dark-slate commercial mall complex + surrounding wholesale market blocks

Coordinate Convention:
  Three.js (tx, ty, tz) maps to Blender (bx=tx, by=-tz, bz=ty) with `export_yup=True`.
  Every helper accepts Three.js coordinates directly for zero-drift alignment!

Usage:
    blender --background --python scripts/blender/build_pasar_senen_station.py
"""

import array
import math
import os
import random
import bmesh
import bpy
from mathutils import Matrix

# Key alignment anchors (Three.js world meters, Y=0 ground)
HERITAGE_CENTER_Z = 12.0
SKYBRIDGE_Z = -48.0
SKYBRIDGE_DECK_Y = 7.8
PLAZA_MONUMENT_X = -54.5
PLAZA_MONUMENT_Z = 12.0
ROAD_CENTER_X = -83.0
PLATFORM_XS = (-5.0, 9.4, 23.8, 37.3)


def t2b(tx: float, ty: float, tz: float):
    """Converts Three.js Y-up (tx, ty, tz) to Blender Z-up (bx, by, bz) for export_yup=True."""
    return (tx, -tz, ty)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, metallic=0.0, roughness=0.65, emission=None, emission_strength=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if alpha < 1.0:
            bsdf.inputs["Alpha"].default_value = alpha
            if hasattr(mat, "blend_method"):
                mat.blend_method = "BLEND"
        if emission is not None and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = emission
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def make_textured_mat(name, width, height, rgba_floats, metallic=0.0, roughness=0.78):
    img = bpy.data.images.new(f"{name}_Img", width=width, height=height, alpha=False)
    img.colorspace_settings.name = "sRGB"
    img.pixels.foreach_set(rgba_floats)
    img.pack()
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    if bsdf:
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
    return mat


def _clamp(v: float, lo: float, hi: float) -> float:
    return lo if v < lo else (hi if v > hi else v)


def make_maroon_terracotta_tile_image(size=128):
    """Authentic Pasar Senen heritage maroon-brown clay roof tiles (genteng merah kecoklatan)."""
    rng = random.Random(1925)
    buf = array.array("f", [1.0] * (size * size * 4))
    idx = 0
    for y in range(size):
        v = y / max(1, size - 1)
        course_idx = int(v * 20.0)
        course_frac = (v * 20.0) % 1.0
        course = -0.062 * ((course_idx % 2) * 0.35 + (1.0 if course_frac < 0.14 else 0.0))
        for x in range(size):
            u = x / max(1, size - 1)
            rib = 0.048 * math.sin(u * math.pi * 48.0)
            w = rng.uniform(-0.024, 0.024)
            buf[idx] = _clamp(0.46 + rib + course + w, 0.08, 0.85)
            buf[idx + 1] = _clamp(0.21 + rib + course + w, 0.06, 0.80)
            buf[idx + 2] = _clamp(0.18 + rib + course + w, 0.06, 0.78)
            idx += 4
    return size, size, buf


def make_timber_slat_image(size=128):
    """Modern KAI development hall warm slatted bronze-timber louver facade texture."""
    rng = random.Random(2026)
    buf = array.array("f", [1.0] * (size * size * 4))
    idx = 0
    for y in range(size):
        v = y / max(1, size - 1)
        horiz = 0.65 if ((v * 6.0) % 1.0 < 0.05) else 0.0
        for x in range(size):
            u = x / max(1, size - 1)
            dark_gap = 1.0 if ((u * 24.0) % 1.0 < 0.24) else 0.0
            blend = _clamp(dark_gap + horiz, 0.0, 1.0)
            g = rng.uniform(-0.018, 0.018)
            buf[idx] = _clamp(0.55 * (1.0 - blend) + 0.16 * blend + g, 0.06, 0.90)
            buf[idx + 1] = _clamp(0.31 * (1.0 - blend) + 0.11 * blend + g, 0.06, 0.90)
            buf[idx + 2] = _clamp(0.17 * (1.0 - blend) + 0.09 * blend + g, 0.06, 0.90)
            idx += 4
    return size, size, buf


def make_ochre_market_facade_image(size=128):
    """Pasar Senen Jaya Blok III signature ochre-yellow facade with vertical recessed retail window grid."""
    buf = array.array("f", [1.0] * (size * size * 4))
    idx = 0
    for y in range(size):
        v = y / max(1, size - 1)
        win_v = (v * 8.0) % 1.0
        is_band = win_v < 0.16
        in_win_v = 0.26 < win_v < 0.84
        in_hl_v = 0.30 < win_v < 0.76
        for x in range(size):
            u = x / max(1, size - 1)
            win_u = (u * 6.0) % 1.0
            if in_hl_v and 0.26 < win_u < 0.44:
                r, g, b = 0.24, 0.34, 0.44
            elif in_win_v and 0.22 < win_u < 0.78:
                r, g, b = 0.14, 0.22, 0.30
            elif is_band:
                r, g, b = 0.74, 0.52, 0.11
            else:
                r, g, b = 0.84, 0.62, 0.14
            buf[idx] = r
            buf[idx + 1] = g
            buf[idx + 2] = b
            idx += 4
    return size, size, buf


def make_mall_facade_image(size=128):
    """Plaza Atrium / Senen commercial mall dark slate-blue curtain wall with vertical steel louvers."""
    buf = array.array("f", [1.0] * (size * size * 4))
    idx = 0
    for y in range(size):
        v = y / max(1, size - 1)
        vv = (v * 7.0) % 1.0
        spandrel = vv < 0.20
        pane_v = 0.30 < vv < 0.85
        for x in range(size):
            u = x / max(1, size - 1)
            rib = (u * 16.0) % 1.0 < 0.18
            if rib:
                r, g, b = 0.38, 0.44, 0.52
            elif spandrel:
                r, g, b = 0.15, 0.20, 0.28
            elif pane_v:
                r, g, b = 0.26, 0.38, 0.50
            else:
                r, g, b = 0.20, 0.27, 0.36
            buf[idx] = r
            buf[idx + 1] = g
            buf[idx + 2] = b
            idx += 4
    return size, size, buf


def assign_box_uv(bm, scale=0.14):
    uv_layer = bm.loops.layers.uv.verify()
    bm.normal_update()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if ax >= ay and ax >= az:
                loop[uv_layer].uv = (co.y * scale, co.z * scale)
            elif ay >= ax and ay >= az:
                loop[uv_layer].uv = (co.x * scale, co.z * scale)
            else:
                loop[uv_layer].uv = (co.x * scale, co.y * scale)


class MaterialBatchCollector:
    """Collects static geometry by material and joins each bucket into ONE draw-call-optimized mesh."""

    def __init__(self):
        self.groups = {}

    def add_bmesh(self, name, bm, mat, loc=(0.0, 0.0, 0.0), rot=(0.0, 0.0, 0.0), uv_scale=0.14):
        assign_box_uv(bm, scale=uv_scale)
        bm.normal_update()
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(mat)
        obj = bpy.data.objects.new(name, mesh)
        obj.location = loc
        obj.rotation_euler = rot
        bpy.context.scene.collection.objects.link(obj)
        if mat.name not in self.groups:
            self.groups[mat.name] = (mat, [])
        self.groups[mat.name][1].append(obj)
        return obj

    def add_box_t(self, name, w_x, h_y, l_z, mat, center_t, bevel=0.0, uv_scale=0.14):
        """Adds an axis-aligned box specified in Three.js dimensions (w_x, h_y, l_z) and center (tx, ty, tz)."""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((w_x, l_z, h_y, 1.0)))
        if bevel > 0.0:
            bmesh.ops.bevel(
                bm,
                geom=list(bm.edges),
                offset=min(bevel, w_x * 0.2, h_y * 0.2, l_z * 0.2),
                segments=1,
                affect="EDGES",
                clamp_overlap=True,
            )
        return self.add_bmesh(name, bm, mat, loc=t2b(*center_t), uv_scale=uv_scale)

    def add_cylinder_t(self, name, r_top, r_bot, h_y, mat, center_t, segments=10, uv_scale=0.18):
        """Adds a vertical cylinder/frustum specified in Three.js coordinates."""
        bm = bmesh.new()
        bmesh.ops.create_cone(
            bm,
            cap_ends=True,
            cap_tris=False,
            segments=segments,
            radius1=r_bot,
            radius2=r_top,
            depth=h_y,
        )
        return self.add_bmesh(name, bm, mat, loc=t2b(*center_t), uv_scale=uv_scale)

    def add_hipped_roof_t(self, name, w_x, l_z, h_y, top_rx, top_rz, mat, base_center_t, uv_scale=0.12):
        """Adds a 4-sided Indonesian hipped clay-tile roof starting at base_center_t (tx, baseY, tz)."""
        bm = bmesh.new()
        hx, hz = w_x / 2.0, l_z / 2.0
        tx, tz = hx * top_rx, hz * top_rz
        # Vertices in Blender local space (X=tx, Y=-tz, Z=ty)
        v = [
            bm.verts.new((-hx, -hz, 0.0)),
            bm.verts.new((hx, -hz, 0.0)),
            bm.verts.new((hx, hz, 0.0)),
            bm.verts.new((-hx, hz, 0.0)),
            bm.verts.new((-tx, -tz, h_y)),
            bm.verts.new((tx, -tz, h_y)),
            bm.verts.new((tx, tz, h_y)),
            bm.verts.new((-tx, tz, h_y)),
        ]
        bm.faces.new((v[0], v[3], v[2], v[1]))
        bm.faces.new((v[4], v[5], v[6], v[7]))
        bm.faces.new((v[0], v[1], v[5], v[4]))
        bm.faces.new((v[1], v[2], v[6], v[5]))
        bm.faces.new((v[2], v[3], v[7], v[6]))
        bm.faces.new((v[3], v[0], v[4], v[7]))
        return self.add_bmesh(name, bm, mat, loc=t2b(*base_center_t), uv_scale=uv_scale)

    def add_sloped_slab_t(self, name, x0, y0, x1, y1, z0, z1, thick, mat, uv_scale=0.14):
        """Adds a clean sloped slab spanning Three.js (x0,y0)->(x1,y1) extruded along Z=[z0,z1]."""
        bm = bmesh.new()
        pts_t = [
            (x0, y0, z0),
            (x1, y1, z0),
            (x1, y1, z1),
            (x0, y0, z1),
            (x0, y0 + thick, z0),
            (x1, y1 + thick, z0),
            (x1, y1 + thick, z1),
            (x0, y0 + thick, z1),
        ]
        v = [bm.verts.new(t2b(*p)) for p in pts_t]
        bm.faces.new((v[0], v[3], v[2], v[1]))
        bm.faces.new((v[4], v[5], v[6], v[7]))
        bm.faces.new((v[0], v[1], v[5], v[4]))
        bm.faces.new((v[1], v[2], v[6], v[5]))
        bm.faces.new((v[2], v[3], v[7], v[6]))
        bm.faces.new((v[3], v[0], v[4], v[7]))
        return self.add_bmesh(name, bm, mat, uv_scale=uv_scale)

    def add_trapezoid_pedestal_t(self, name, bot_w, bot_d, top_w, top_d, h_y, mat, base_center_t):
        """Adds a tapered trapezoidal monument pedestal (Monumen Perjuangan Senen base)."""
        bm = bmesh.new()
        bx, by = bot_w / 2.0, bot_d / 2.0
        tx, ty = top_w / 2.0, top_d / 2.0
        v = [
            bm.verts.new((-bx, -by, 0.0)),
            bm.verts.new((bx, -by, 0.0)),
            bm.verts.new((bx, by, 0.0)),
            bm.verts.new((-bx, by, 0.0)),
            bm.verts.new((-tx, -ty, h_y)),
            bm.verts.new((tx, -ty, h_y)),
            bm.verts.new((tx, ty, h_y)),
            bm.verts.new((-tx, ty, h_y)),
        ]
        bm.faces.new((v[0], v[3], v[2], v[1]))
        bm.faces.new((v[4], v[5], v[6], v[7]))
        bm.faces.new((v[0], v[1], v[5], v[4]))
        bm.faces.new((v[1], v[2], v[6], v[5]))
        bm.faces.new((v[2], v[3], v[7], v[6]))
        bm.faces.new((v[3], v[0], v[4], v[7]))
        return self.add_bmesh(name, bm, mat, loc=t2b(*base_center_t), uv_scale=0.20)

    def add_arch_opening_trim_t(self, name, x_face, y_spring, z_center, arch_r, depth_x, mat):
        """Adds a colonial semi-circular arch surround (spandrel + voussoir ring) facing -X/+X."""
        bm = bmesh.new()
        segs = 8
        r_in = arch_r
        r_out = arch_r + 0.34
        hx = depth_x / 2.0
        for i in range(segs):
            a0 = math.pi * (i / segs)
            a1 = math.pi * ((i + 1) / segs)
            z0_i, y0_i = z_center + math.cos(a0) * r_in, y_spring + math.sin(a0) * r_in
            z1_i, y1_i = z_center + math.cos(a1) * r_in, y_spring + math.sin(a1) * r_in
            z0_o, y0_o = z_center + math.cos(a0) * r_out, y_spring + math.sin(a0) * r_out
            z1_o, y1_o = z_center + math.cos(a1) * r_out, y_spring + math.sin(a1) * r_out
            pts = [
                (x_face - hx, y0_i, z0_i),
                (x_face - hx, y0_o, z0_o),
                (x_face - hx, y1_o, z1_o),
                (x_face - hx, y1_i, z1_i),
                (x_face + hx, y0_i, z0_i),
                (x_face + hx, y0_o, z0_o),
                (x_face + hx, y1_o, z1_o),
                (x_face + hx, y1_i, z1_i),
            ]
            v = [bm.verts.new(t2b(*p)) for p in pts]
            bm.faces.new((v[0], v[1], v[2], v[3]))
            bm.faces.new((v[4], v[7], v[6], v[5]))
            bm.faces.new((v[1], v[5], v[6], v[2]))
            bm.faces.new((v[0], v[3], v[7], v[4]))
        return self.add_bmesh(name, bm, mat, uv_scale=0.22)

    def add_sculpted_bronze_figure_t(self, name, tx, ty, tz, height, pose, mat):
        """Sculpts a stylized heroic human figure for Monumen Perjuangan Senen (Patung Pejuang 45)."""
        bm = bmesh.new()
        s = height / 2.2

        def add_part(dx, dy, dz, sx, sy, sz, rot_z=0.0, rot_x=0.0):
            m = (
                Matrix.Translation(t2b(tx + dx * s, ty + dy * s, tz + dz * s))
                @ Matrix.Rotation(rot_z, 4, "Z")
                @ Matrix.Rotation(rot_x, 4, "X")
                @ Matrix.Diagonal((sx * s, sz * s, sy * s, 1.0))
            )
            bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.5, matrix=m)

        if pose == "crouch":
            # Forward-leaning central fighter helping/rallying comrade
            add_part(0.0, 0.35, -0.18, 0.32, 0.72, 0.32)
            add_part(0.0, 0.35, 0.18, 0.32, 0.72, 0.32)
            add_part(-0.18, 0.96, 0.0, 0.54, 0.76, 0.44, rot_x=0.25)
            add_part(-0.34, 1.48, 0.0, 0.32, 0.34, 0.30)
            add_part(-0.42, 1.05, 0.24, 0.22, 0.56, 0.22)
            add_part(-0.38, 1.02, -0.24, 0.22, 0.52, 0.22)
        elif pose == "raise":
            # Upright heroic freedom fighter raising arm/banner skyward
            add_part(0.0, 0.48, -0.15, 0.26, 0.96, 0.26)
            add_part(0.0, 0.48, 0.15, 0.26, 0.96, 0.26)
            add_part(0.0, 1.24, 0.0, 0.48, 0.78, 0.38)
            add_part(0.0, 1.82, 0.0, 0.30, 0.34, 0.28)
            add_part(-0.12, 2.08, 0.22, 0.18, 0.78, 0.18)  # Raised arm!
            add_part(0.06, 1.24, -0.24, 0.18, 0.62, 0.18)
        else:
            # Standing resolute sentinel fighter holding rifle/equipment
            add_part(0.0, 0.46, -0.14, 0.25, 0.92, 0.25)
            add_part(0.0, 0.46, 0.14, 0.25, 0.92, 0.25)
            add_part(0.0, 1.20, 0.0, 0.46, 0.74, 0.36)
            add_part(0.0, 1.74, 0.0, 0.29, 0.32, 0.28)
            add_part(-0.18, 1.26, 0.20, 0.20, 0.58, 0.20)
            add_part(-0.14, 1.22, -0.20, 0.20, 0.54, 0.20)
        return self.add_bmesh(name, bm, mat, uv_scale=0.35)

    def finalize_batches(self):
        total = 0
        for mat_name, (_, objs) in self.groups.items():
            if not objs:
                continue
            if len(objs) == 1:
                objs[0].name = f"PSEBatch_{mat_name}"
                total += 1
                continue
            bpy.ops.object.select_all(action="DESELECT")
            for ob in objs:
                ob.select_set(True)
            bpy.context.view_layer.objects.active = objs[0]
            bpy.ops.object.join()
            joined = objs[0]
            joined.name = f"PSEBatch_{mat_name}"
            with bpy.context.temp_override(object=joined, active_object=joined, selected_objects=[joined]):
                bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
            total += 1
        return total


def build_pasar_senen_station_glb():
    clear_scene()
    batch = MaterialBatchCollector()

    # =========================================================================
    # REFERENCE-MATCHED PBR MATERIALS FOR STASIUN PASAR SENEN + MARKET + JPO
    # =========================================================================
    mat_cream = make_mat("PSE_HeritageCream", (0.94, 0.91, 0.85, 1.0), 0.03, 0.76)
    mat_white_cupola = make_mat("PSE_WhiteCupola", (0.97, 0.97, 0.96, 1.0), 0.04, 0.62)
    mat_terracotta = make_textured_mat("PSE_MaroonTerracotta", *make_maroon_terracotta_tile_image(), 0.05, 0.74)
    mat_ridge = make_mat("PSE_RoofRidge", (0.28, 0.14, 0.12, 1.0), 0.10, 0.68)
    mat_mullion = make_mat("PSE_SteelMullion", (0.22, 0.26, 0.31, 1.0), 0.62, 0.42)
    mat_canopy_silver = make_mat("PSE_SilverCanopy", (0.76, 0.79, 0.83, 1.0), 0.36, 0.46)
    mat_pillar_grey = make_mat("PSE_GreyColumn", (0.52, 0.56, 0.60, 1.0), 0.24, 0.58)
    mat_glass_atrium = make_mat("PSE_AtriumGlass", (0.14, 0.24, 0.33, 1.0), 0.65, 0.12, alpha=0.56)
    mat_glass_sky = make_mat("PSE_SkybridgeGlass", (0.22, 0.36, 0.48, 1.0), 0.55, 0.14, alpha=0.52)
    mat_dark_win = make_mat("PSE_HeritageWindow", (0.09, 0.14, 0.20, 1.0), 0.45, 0.24)
    mat_timber_slat = make_textured_mat("PSE_ModernTimberSlat", *make_timber_slat_image(), 0.14, 0.62)
    mat_modern_roof = make_mat("PSE_ModernSlateRoof", (0.19, 0.22, 0.27, 1.0), 0.44, 0.48)
    mat_plaza_white = make_mat("PSE_WhiteWalkwayRoof", (0.96, 0.97, 0.98, 1.0), 0.10, 0.38)
    mat_pedestal = make_mat("PSE_MonumentPedestal", (0.76, 0.79, 0.82, 1.0), 0.05, 0.78)
    mat_bronze = make_mat("PSE_StatueBronze", (0.18, 0.19, 0.17, 1.0), 0.72, 0.38)
    mat_plaque = make_mat("PSE_MarblePlaque", (0.93, 0.91, 0.86, 1.0), 0.05, 0.45)
    mat_shed_orange = make_mat("PSE_ShedOrange", (0.86, 0.31, 0.13, 1.0), 0.06, 0.74)
    mat_fence_yellow = make_mat("PSE_FenceYellow", (0.86, 0.70, 0.16, 1.0), 0.20, 0.52)
    mat_tj_blue = make_mat("PSE_TransJakartaBlue", (0.04, 0.36, 0.68, 1.0), 0.18, 0.40)
    mat_jpo_magenta = make_mat("PSE_JpoMagenta", (0.78, 0.22, 0.54, 1.0), 0.22, 0.42)
    mat_jpo_orange = make_mat("PSE_JpoOrange", (0.92, 0.48, 0.10, 1.0), 0.18, 0.42)
    mat_market_white = make_mat("PSE_MarketWhite", (0.93, 0.94, 0.95, 1.0), 0.04, 0.74)
    mat_market_ochre = make_textured_mat("PSE_MarketOchre", *make_ochre_market_facade_image(), 0.08, 0.64)
    mat_mall_slate = make_textured_mat("PSE_MallSlate", *make_mall_facade_image(), 0.24, 0.46)
    mat_hvac_grey = make_mat("PSE_HvacChiller", (0.58, 0.62, 0.66, 1.0), 0.35, 0.62)

    zc = HERITAGE_CENTER_Z  # +12.0m

    # =========================================================================
    # 1. 1925 HERITAGE COLONIAL BUILDING (BANGUNAN CAGAR BUDAYA PASAR SENEN)
    # =========================================================================
    # Central Grand Heritage Volume: X=[-20.6 .. -8.1] (w=12.5), Z=[-12 .. +36] (len=48), Y=[0 .. 10.0]
    batch.add_box_t("Heritage_CentralCore", 12.5, 10.0, 48.0, mat_cream, (-14.35, 5.0, zc), bevel=0.10)
    # Dark stone plinth skirting along base
    batch.add_box_t("Heritage_Plinth", 12.8, 1.1, 100.4, mat_pillar_grey, (-14.35, 0.55, zc), bevel=0.04)

    # Colonial Arched Ground-Floor Colonnade Bays (clearly visible behind glass atrium in Ref #6!)
    for i in range(9):
        az = zc - 20.0 + i * 5.0
        # Recessed dark arched doorway/window opening + colonial white arch surround on West & East faces
        batch.add_box_t(f"ArchRecessW_{i}", 0.28, 3.3, 2.7, mat_dark_win, (-20.62, 1.95, az))
        batch.add_arch_opening_trim_t(f"ArchTrimW_{i}", -20.68, 2.55, az, 1.35, 0.24, mat_cream)
        batch.add_box_t(f"ArchRecessE_{i}", 0.28, 3.3, 2.7, mat_dark_win, (-8.08, 1.95, az))
        batch.add_arch_opening_trim_t(f"ArchTrimE_{i}", -8.02, 2.55, az, 1.35, 0.24, mat_cream)
        # Paired upper colonial tall windows (2nd floor behind glass atrium)
        for dz in (-0.85, 0.85):
            batch.add_box_t(f"UpperWinW_{i}_{int(dz*10)}", 0.22, 2.35, 1.05, mat_dark_win, (-20.62, 6.45, az + dz))
            batch.add_box_t(f"UpperWinE_{i}_{int(dz*10)}", 0.22, 2.35, 1.05, mat_dark_win, (-8.08, 6.45, az + dz))

    # Grand Steep Maroon-Terracotta Hipped Roof over Central Hall (Refs #1 & #6!)
    batch.add_hipped_roof_t(
        "Heritage_MainRoof", 15.6, 51.6, 5.7, 0.05, 0.72, mat_terracotta, (-14.35, 9.9, zc), uv_scale=0.13
    )
    batch.add_box_t("Heritage_MainRidge", 0.55, 0.38, 37.6, mat_ridge, (-14.35, 15.65, zc), bevel=0.04)
    # Decorative cream cornice overhang beneath eaves
    batch.add_box_t("Heritage_EaveCornice", 13.4, 0.42, 49.0, mat_white_cupola, (-14.35, 9.85, zc), bevel=0.04)

    # TWO Iconic White Square Rooftop Ventilation Cupolas/Lanterns (signature silhouette of Refs #1 & #6!)
    for idx, cz in enumerate((zc - 17.6, zc + 17.6)):
        batch.add_box_t(f"CupolaBase_{idx}", 2.35, 1.65, 2.35, mat_white_cupola, (-14.35, 16.05, cz), bevel=0.05)
        batch.add_box_t(f"CupolaLouver_{idx}", 2.42, 0.92, 1.68, mat_mullion, (-14.35, 16.25, cz))
        batch.add_box_t(f"CupolaLouverS_{idx}", 1.68, 0.92, 2.42, mat_mullion, (-14.35, 16.25, cz))
        batch.add_box_t(f"CupolaCornice_{idx}", 2.75, 0.24, 2.75, mat_white_cupola, (-14.35, 16.95, cz), bevel=0.03)
        batch.add_hipped_roof_t(
            f"CupolaCap_{idx}", 2.72, 2.72, 0.92, 0.14, 0.14, mat_ridge, (-14.35, 17.05, cz), uv_scale=0.25
        )

    # North & South Lower Heritage Wings (Z=[-38 .. -12] and Z=[+36 .. +62])
    for side_tag, wz in (("N", zc - 37.0), ("S", zc + 37.0)):
        batch.add_box_t(f"WingBody_{side_tag}", 12.0, 6.8, 26.2, mat_cream, (-14.2, 3.4, wz), bevel=0.08)
        batch.add_hipped_roof_t(
            f"WingRoof_{side_tag}", 14.4, 28.4, 3.9, 0.06, 0.72, mat_terracotta, (-14.2, 6.7, wz), uv_scale=0.13
        )
        batch.add_box_t(f"WingRidge_{side_tag}", 0.45, 0.30, 20.4, mat_ridge, (-14.2, 10.65, wz), bevel=0.03)
        # Wing windows
        for k in range(4):
            win_z = wz - 9.0 + k * 6.0
            batch.add_box_t(f"WingWinW_{side_tag}_{k}", 0.22, 2.6, 2.4, mat_dark_win, (-20.22, 3.0, win_z))
            batch.add_box_t(f"WingWinE_{side_tag}_{k}", 0.22, 2.6, 2.4, mat_dark_win, (-8.18, 3.0, win_z))

    # =========================================================================
    # 2. SIGNATURE TWO-STORY GLASS CURTAIN WALL ATRIUM (HALL KACA DEPAN)
    # =========================================================================
    # Directly in front of the Central Heritage Hall (X=[-25.0 .. -20.5], Y=[3.6 .. 10.4], Z=[-12.6 .. +36.6])
    atrium_len = 49.4
    # Front glass curtain plane + North/South glass return walls + glass atrium roof
    batch.add_box_t("Atrium_GlassFront", 0.16, 6.7, atrium_len, mat_glass_atrium, (-24.95, 7.0, zc))
    batch.add_box_t("Atrium_GlassSideN", 4.5, 6.7, 0.16, mat_glass_atrium, (-22.75, 7.0, zc - atrium_len / 2.0))
    batch.add_box_t("Atrium_GlassSideS", 4.5, 6.7, 0.16, mat_glass_atrium, (-22.75, 7.0, zc + atrium_len / 2.0))
    batch.add_box_t("Atrium_RoofCap", 5.0, 0.32, atrium_len + 0.5, mat_canopy_silver, (-22.65, 10.42, zc), bevel=0.04)

    # Crisp Steel Curtain-Wall Mullions (Vertical every 2.45m & 5 Horizontal Transoms — Ref #6!)
    for m in range(21):
        mz = zc - atrium_len / 2.0 + m * (atrium_len / 20.0)
        batch.add_box_t(f"Atrium_VMul_{m}", 0.24, 6.85, 0.14, mat_mullion, (-25.02, 7.0, mz))
    for ty in (3.72, 5.38, 7.02, 8.68, 10.30):
        batch.add_box_t(f"Atrium_HTrans_{int(ty*10)}", 0.24, 0.15, atrium_len + 0.2, mat_mullion, (-25.02, ty, zc))
    # Side return mullions
    for sx in (-23.6, -22.1):
        batch.add_box_t(f"Atrium_SideMulN_{int(abs(sx)*10)}", 0.14, 6.85, 0.18, mat_mullion, (sx, 7.0, zc - atrium_len / 2.0))
        batch.add_box_t(f"Atrium_SideMulS_{int(abs(sx)*10)}", 0.14, 6.85, 0.18, mat_mullion, (sx, 7.0, zc + atrium_len / 2.0))

    # Projecting Flat Entrance Veranda Canopy spanning full heritage facade (Z=[-38 .. +62])
    batch.add_box_t("Entrance_VerandaCanopy", 7.2, 0.36, 101.0, mat_canopy_silver, (-23.8, 3.65, zc), bevel=0.05)
    batch.add_box_t("Entrance_CanopyTrim", 0.22, 0.44, 101.2, mat_mullion, (-27.38, 3.65, zc))
    # Rhythmic row of grey cylindrical veranda columns (clearly visible in Ref #6!)
    for c_idx in range(21):
        cz = zc - 49.0 + c_idx * 4.9
        batch.add_cylinder_t(f"VerandaCol_{c_idx}", 0.21, 0.24, 3.55, mat_pillar_grey, (-26.35, 1.78, cz), segments=10)
    # Stainless crowd barrier rails along veranda curb
    for b_idx in range(12):
        bz = zc - 22.0 + b_idx * 4.0
        if abs(bz - (zc + 2.0)) < 3.2:
            continue  # Leave main zebra entrance opening clear
        batch.add_box_t(f"QueueRailTop_{b_idx}", 0.08, 0.08, 3.2, mat_canopy_silver, (-26.55, 1.05, bz))
        batch.add_box_t(f"QueueRailMid_{b_idx}", 0.06, 0.06, 3.2, mat_canopy_silver, (-26.55, 0.58, bz))

    # =========================================================================
    # 3. MODERN KAI DEVELOPMENT HALL & ELEVATED GLASS SKYBRIDGE (REFS #2 & #3!)
    # =========================================================================
    # Section A Modern Concourse Hall directly North of Heritage Wing: Z=[-68 .. -38], X=[-26.6 .. -8.1]
    hall_z = -53.0
    # Lower glazed entrance podium + structural dark-steel columns
    batch.add_box_t("ModHall_GlassLower", 17.8, 5.0, 28.4, mat_glass_sky, (-17.2, 2.5, hall_z))
    # Upper warm slatted bronze-timber modern architectural facade (Ref #2 Block A!)
    batch.add_box_t("ModHall_TimberUpper", 18.8, 7.6, 30.2, mat_timber_slat, (-17.3, 8.8, hall_z), bevel=0.14, uv_scale=0.12)
    # Recessed glazed sky-lobby cutout facing front plaza (-X) & south corner
    batch.add_box_t("ModHall_FrontGlaze", 0.24, 5.4, 18.0, mat_glass_sky, (-26.72, 8.6, hall_z))
    for k in range(8):
        gz = hall_z - 9.0 + k * (18.0 / 7.0)
        batch.add_box_t(f"ModHall_FrontFin_{k}", 0.42, 7.6, 0.18, mat_mullion, (-26.78, 8.8, gz))
    # Sloped contemporary dark-slate overhanging concourse roof
    batch.add_sloped_slab_t("ModHall_SlopedRoof", -28.0, 12.6, -7.2, 14.8, -69.5, -36.5, 0.48, mat_modern_roof)
    # Dramatic external & internal dark-steel portal arches (Ref #3 interior arches!)
    for az in (-64.0, -56.5, -49.0, -41.5):
        batch.add_box_t(f"ModHall_PortalL_{int(abs(az))}", 0.72, 12.6, 0.72, mat_mullion, (-26.5, 6.3, az))
        batch.add_box_t(f"ModHall_PortalR_{int(abs(az))}", 0.72, 13.8, 0.72, mat_mullion, (-8.4, 6.9, az))
        batch.add_box_t(f"ModHall_PortalBeam_{int(abs(az))}", 18.8, 0.72, 0.65, mat_mullion, (-17.4, 12.5, az))

    # Elevated Glass Skybridge (Crossing Penumpang) spanning X=[-9.5 .. +40.5] across ALL 6 tracks at Z=-48m!
    sb_z = SKYBRIDGE_Z
    sb_y = SKYBRIDGE_DECK_Y  # 7.8m clear height above rails & LAA catenary!
    sb_x0, sb_x1 = -9.5, 40.2
    sb_cx = (sb_x0 + sb_x1) / 2.0
    sb_w = sb_x1 - sb_x0
    # Structural steel deck + cantilevered dark overhanging roof (Ref #3 right views!)
    batch.add_box_t("Skybridge_Deck", sb_w, 0.68, 9.2, mat_mullion, (sb_cx, sb_y, sb_z), bevel=0.06)
    batch.add_box_t("Skybridge_Roof", sb_w + 2.4, 0.42, 11.4, mat_modern_roof, (sb_cx, sb_y + 4.55, sb_z), bevel=0.06)
    # Full-height gridded blue glass skybridge walls (North & South)
    for side in (-1.0, 1.0):
        batch.add_box_t(f"Skybridge_Glass_{int(side)}", sb_w - 0.6, 3.85, 0.14, mat_glass_sky, (sb_cx, sb_y + 2.3, sb_z + side * 4.42))
        batch.add_box_t(f"Skybridge_Transom_{int(side)}", sb_w, 0.16, 0.22, mat_mullion, (sb_cx, sb_y + 2.35, sb_z + side * 4.52))
        # Structural vertical mullions every 2.8m
        x_cur = sb_x0 + 1.0
        idx = 0
        while x_cur <= sb_x1 - 0.8:
            batch.add_box_t(f"Skybridge_Mul_{int(side)}_{idx}", 0.16, 4.1, 0.22, mat_mullion, (x_cur, sb_y + 2.3, sb_z + side * 4.52))
            x_cur += 2.8
            idx += 1

    # Glazed Vertical Escalator & Lift Pavilions descending onto Platforms 2, 3 & 4 (Ref #3!)
    for p_idx, px in enumerate(PLATFORM_XS):
        # Twin support piers directly on platform deck (zero track obstruction!)
        for dz in (-4.1, 4.1):
            batch.add_box_t(f"SkyPier_{p_idx}_{int(dz*10)}", 0.56, sb_y - 1.0, 0.56, mat_mullion, (px, 1.0 + (sb_y - 1.0) / 2.0, sb_z + dz))
        if p_idx >= 1:
            # Glazed escalator/stair housing descending southward along the platform
            pav_w = 3.2 if p_idx < 3 else 2.5
            batch.add_box_t(f"EscPav_Glass_{p_idx}", pav_w, sb_y - 1.0, 11.6, mat_glass_sky, (px, 1.02 + (sb_y - 1.0) / 2.0, sb_z + 7.2))
            batch.add_box_t(f"EscPav_Roof_{p_idx}", pav_w + 0.8, 0.34, 12.6, mat_modern_roof, (px, sb_y + 0.22, sb_z + 7.2), bevel=0.04)
            # Visible internal stepped escalator ramp truss inside glass pavilion
            batch.add_sloped_slab_t(
                f"EscTruss_{p_idx}",
                px - 0.7, 1.3, px + 0.7, 1.3, sb_z + 11.8, sb_z + 12.4, 0.3, mat_canopy_silver
            )
            # Sloped diagonal staircase stringer descending from sb_y down to platform level
            bm_es = bmesh.new()
            z_top, z_bot = sb_z + 2.2, sb_z + 12.2
            y_top, y_bot = sb_y - 0.2, 1.15
            hw = pav_w * 0.34
            pts_es = [
                (px - hw, y_top, z_top), (px + hw, y_top, z_top),
                (px + hw, y_bot, z_bot), (px - hw, y_bot, z_bot),
                (px - hw, y_top + 0.55, z_top), (px + hw, y_top + 0.55, z_top),
                (px + hw, y_bot + 0.55, z_bot), (px - hw, y_bot + 0.55, z_bot),
            ]
            ves = [bm_es.verts.new(t2b(*p)) for p in pts_es]
            bm_es.faces.new((ves[0], ves[3], ves[2], ves[1]))
            bm_es.faces.new((ves[4], ves[5], ves[6], ves[7]))
            bm_es.faces.new((ves[0], ves[1], ves[5], ves[4]))
            bm_es.faces.new((ves[1], ves[2], ves[6], ves[5]))
            bm_es.faces.new((ves[2], ves[3], ves[7], ves[6]))
            bm_es.faces.new((ves[3], ves[0], ves[4], ves[7]))
            batch.add_bmesh(f"EscRamp_{p_idx}", bm_es, mat_canopy_silver, uv_scale=0.20)

    # =========================================================================
    # 4. FRONT PLAZA & MONUMEN PERJUANGAN SENEN (REFS #1 & #7!)
    # =========================================================================
    mx, mz = PLAZA_MONUMENT_X, PLAZA_MONUMENT_Z
    # Concentric circular stone inlay curb ring around pedestal
    batch.add_cylinder_t("Monument_OuterRing", 5.6, 5.7, 0.16, mat_pillar_grey, (mx, 0.14, mz), segments=24)
    batch.add_cylinder_t("Monument_InnerDisc", 4.7, 4.7, 0.19, mat_pedestal, (mx, 0.16, mz), segments=24)
    # Iconic tapered light-grey trapezoidal concrete pedestal (Ref #1 & #7!)
    batch.add_trapezoid_pedestal_t("Monument_Pedestal", 3.5, 3.5, 2.45, 2.45, 2.35, mat_pedestal, (mx, 0.20, mz))
    # Marble inscription plaque on front (-X) & station (+X) faces of pedestal
    batch.add_box_t("Monument_PlaqueW", 0.10, 0.85, 0.92, mat_plaque, (mx - 1.50, 1.38, mz))
    batch.add_box_t("Monument_PlaqueE", 0.10, 0.85, 0.92, mat_plaque, (mx + 1.50, 1.38, mz))
    # Dark bronze plinth slab + 5 sculpted heroic bronze freedom-fighter figures (Patung Pejuang 45!)
    batch.add_box_t("Monument_BronzeBase", 2.35, 0.34, 2.35, mat_bronze, (mx, 2.70, mz), bevel=0.05)
    batch.add_sculpted_bronze_figure_t("Statue_Leader", mx - 0.15, 2.86, mz + 0.05, 2.35, "crouch", mat_bronze)
    batch.add_sculpted_bronze_figure_t("Statue_RaiseL", mx + 0.35, 2.86, mz - 0.65, 2.45, "raise", mat_bronze)
    batch.add_sculpted_bronze_figure_t("Statue_StandR", mx + 0.40, 2.86, mz + 0.68, 2.35, "stand", mat_bronze)
    batch.add_sculpted_bronze_figure_t("Statue_RearL", mx - 0.55, 2.86, mz - 0.58, 2.25, "stand", mat_bronze)
    batch.add_sculpted_bronze_figure_t("Statue_RearR", mx - 0.48, 2.86, mz + 0.58, 2.20, "raise", mat_bronze)

    # White-Roofed Angled Pedestrian Walkway Canopy (Selasar Kanopi Putih Miring — Refs #1 & #7 left!)
    # Runs along South edge of plaza (Z=+25.5..+29.0, X=-67.5..-42.5) sloping upward toward plaza
    batch.add_sloped_slab_t("Plaza_WhiteWalkwayRoof", -67.5, 3.05, -42.5, 3.35, 25.4, 28.8, 0.18, mat_plaza_white)
    for k in range(7):
        px = -66.5 + k * 3.85
        batch.add_box_t(f"WalkwayPost_{k}", 0.18, 3.2, 0.18, mat_mullion, (px, 1.6, 28.4))

    # 6 Sleek Black Modern Plaza Lamp Posts framing monument & grass beds (Refs #1 & #7!)
    for idx, (lx, lz) in enumerate((
        (mx - 6.2, mz - 4.4), (mx - 6.2, mz + 4.4),
        (mx, mz - 5.2), (mx, mz + 5.2),
        (mx + 6.4, mz - 4.4), (mx + 6.4, mz + 4.4),
    )):
        batch.add_cylinder_t(f"PlazaLampPole_{idx}", 0.10, 0.13, 4.1, mat_mullion, (lx, 2.05, lz), segments=8)
        batch.add_cylinder_t(f"PlazaLampCap_{idx}", 0.34, 0.24, 0.24, mat_pillar_grey, (lx, 4.22, lz), segments=10)

    # Low stone planter retaining curbs framing twin green lawn beds + drop-off transition wall
    for side in (-1.0, 1.0):
        batch.add_box_t(f"LawnCurb_{int(side)}", 11.2, 0.28, 7.6, mat_pedestal, (mx, 0.14, mz + side * 10.6))
    batch.add_box_t("PlazaDropoffRetainingWall", 0.55, 0.95, 19.0, mat_pedestal, (-43.2, 0.48, mz - 8.0))

    # Coral-orange utility shed & yellow railing fence on North edge of plaza (Ref #1 right side!)
    batch.add_box_t("Plaza_OrangeShed", 6.8, 3.4, 5.2, mat_shed_orange, (-52.0, 1.7, -14.5), bevel=0.05)
    batch.add_hipped_roof_t("Plaza_OrangeShedRoof", 7.6, 6.0, 1.4, 0.15, 0.35, mat_modern_roof, (-52.0, 3.4, -14.5))
    batch.add_box_t("Plaza_YellowFence", 24.0, 1.1, 0.12, mat_fence_yellow, (-55.0, 0.65, -7.2))

    # =========================================================================
    # 5. HALTE TRANSJAKARTA SENEN & ICONIC COLORFUL JPO SENEN (REF #5!)
    # =========================================================================
    rx = ROAD_CENTER_X  # -83.0m
    # Elevated Halte TransJakarta Senen in center BRT lane (Z=[+2 .. +34], len=32m)
    hz = 18.0
    batch.add_box_t("HalteTJ_Deck", 4.6, 0.92, 32.0, mat_pedestal, (rx, 0.46, hz), bevel=0.05)
    batch.add_box_t("HalteTJ_GlassShell", 4.1, 2.75, 27.5, mat_glass_sky, (rx, 2.30, hz))
    batch.add_box_t("HalteTJ_BlueFascia", 4.8, 0.52, 33.4, mat_tj_blue, (rx, 3.85, hz), bevel=0.04)
    batch.add_box_t("HalteTJ_Roof", 5.8, 0.24, 35.0, mat_plaza_white, (rx, 4.25, hz), bevel=0.04)
    # Support frames along Halte TransJakarta
    for k in range(7):
        kz = hz - 13.5 + k * 4.5
        for sx in (-2.05, 2.05):
            batch.add_box_t(f"HalteTJ_Col_{k}_{int(sx*10)}", 0.18, 3.1, 0.18, mat_canopy_silver, (rx + sx, 2.45, kz))

    # Iconic Colorful Modern Rib-Arch JPO Senen crossing over Jalan Raya (Ref #5 upper-left!)
    jpo_z = -26.0
    jpo_y = 5.7
    jpo_x0, jpo_x1 = -103.5, -65.5
    jpo_cx = (jpo_x0 + jpo_x1) / 2.0
    jpo_w = jpo_x1 - jpo_x0
    batch.add_box_t("JPO_Deck", jpo_w, 0.46, 4.2, mat_canopy_silver, (jpo_cx, jpo_y, jpo_z), bevel=0.04)
    batch.add_box_t("JPO_CanopyRoof", jpo_w + 1.2, 0.22, 4.9, mat_plaza_white, (jpo_cx, jpo_y + 3.25, jpo_z), bevel=0.03)
    # Signature colorful undulating vertical rib fins along JPO bridge (Ref #5!)
    jpo_mats = (mat_tj_blue, mat_jpo_magenta, mat_jpo_orange, mat_plaza_white)
    for k in range(19):
        fx = jpo_x0 + 1.4 + k * ((jpo_w - 2.8) / 18.0)
        wave_h = 2.65 + 0.55 * math.sin(k * 0.72)
        fmat = jpo_mats[k % len(jpo_mats)]
        for side in (-1.0, 1.0):
            batch.add_box_t(f"JPO_Rib_{k}_{int(side)}", 0.24, wave_h, 0.34, fmat, (fx, jpo_y + 0.25 + wave_h / 2.0, jpo_z + side * 2.12))
    # Support piers + access stair/ramp towers on BOTH sides of Jalan Raya (Market West & Station Plaza East)
    for tag, sx in (("W", jpo_x0 + 0.6), ("M", rx), ("E", jpo_x1 - 0.6)):
        batch.add_box_t(f"JPO_Pier_{tag}", 0.75, jpo_y, 0.75, mat_pedestal, (sx, jpo_y / 2.0, jpo_z - 1.5))
        batch.add_box_t(f"JPO_Pier2_{tag}", 0.75, jpo_y, 0.75, mat_pedestal, (sx, jpo_y / 2.0, jpo_z + 1.5))
    # Covered diagonal staircase towers landing on West (Pasar Senen) and East (Station Plaza) sidewalks
    for tag, sx in (("WestMarket", jpo_x0 - 1.2), ("EastPlaza", jpo_x1 + 1.2)):
        batch.add_box_t(f"JPO_StairTower_{tag}", 3.2, jpo_y + 2.8, 12.0, mat_glass_sky, (sx, (jpo_y + 2.8) / 2.0, jpo_z + 7.5))
        batch.add_box_t(f"JPO_StairRoof_{tag}", 3.8, 0.28, 12.8, mat_tj_blue, (sx, jpo_y + 2.95, jpo_z + 7.5))

    # =========================================================================
    # 6. LINGKUNGAN PASAR SENEN: PASAR SENEN JAYA BLOK III & PLAZA ATRIUM (REF #5!)
    # =========================================================================
    # A) Iconic Pasar Senen Jaya Blok III (White concrete + Bold Golden-Ochre Wing + Rooftop AC Chillers!)
    #    Positioned immediately West of Jalan Raya: X=[-138 .. -103], Z=[-14 .. +44]
    batch.add_box_t("PasarBlok3_WhiteMain", 32.0, 21.0, 34.0, mat_market_white, (-121.0, 10.5, 2.0), bevel=0.14)
    # Iconic bright golden-ochre wing on South-East corner facing Jalan Raya & Station (clearly seen in Ref #5 right!)
    batch.add_box_t("PasarBlok3_OchreWing", 24.0, 24.5, 26.0, mat_market_ochre, (-115.5, 12.25, 31.5), bevel=0.12, uv_scale=0.055)
    # Ground-floor shaded market arcade/colonnade & entrance canopy facing Jalan Raya
    batch.add_box_t("PasarBlok3_GroundArcade", 3.4, 4.4, 58.0, mat_dark_win, (-104.2, 2.2, 15.0))
    batch.add_box_t("PasarBlok3_EntranceCanopy", 5.2, 0.42, 58.6, mat_tj_blue, (-103.0, 4.75, 15.0), bevel=0.05)
    for k in range(11):
        cz = -12.0 + k * 5.4
        batch.add_box_t(f"PasarBlok3_Col_{k}", 0.55, 4.6, 0.55, mat_market_white, (-101.4, 2.3, cz))
    # Upper white building window strips facing Jalan Raya
    for fl in (7.8, 12.2, 16.6):
        batch.add_box_t(f"PasarBlok3_WinStrip_{int(fl)}", 0.24, 2.2, 30.0, mat_dark_win, (-104.95, fl, 2.0))
    # Rooftop Industrial HVAC Chiller Bank (prominent detail atop Pasar Senen Blok III in Ref #5!)
    for idx, (hx, hz_c) in enumerate((
        (-112.0, -6.0), (-112.0, 1.5), (-112.0, 9.0),
        (-122.0, -6.0), (-122.0, 1.5), (-122.0, 9.0),
        (-114.0, 26.0), (-114.0, 34.0),
    )):
        ch_y = 22.3 if hz_c < 18.0 else 25.8
        batch.add_box_t(f"Pasar_HVAC_{idx}", 4.6, 2.4, 4.8, mat_hvac_grey, (hx, ch_y, hz_c), bevel=0.06)

    # B) Plaza Atrium Senen / Commercial Mall Complex (North-West across Jalan Raya: X=[-148 .. -105], Z=[-90 .. -30])
    batch.add_box_t("AtriumMall_Body", 38.0, 19.5, 58.0, mat_mall_slate, (-124.5, 9.75, -60.0), bevel=0.14, uv_scale=0.05)
    batch.add_box_t("AtriumMall_Crown", 39.2, 2.2, 59.2, mat_mullion, (-124.5, 20.4, -60.0), bevel=0.08)
    batch.add_box_t("AtriumMall_GlassLobby", 4.6, 9.5, 24.0, mat_glass_sky, (-104.6, 4.8, -58.0))
    batch.add_box_t("AtriumMall_Canopy", 7.2, 0.45, 28.0, mat_canopy_silver, (-103.5, 5.4, -58.0), bevel=0.05)
    batch.add_box_t("AtriumMall_AccentBar", 0.35, 1.4, 58.0, mat_jpo_orange, (-105.4, 17.6, -60.0))

    # C) Traditional Pasar Senen Blok VI / Wholesale Shophouse Row (South-West: X=[-136 .. -103], Z=[+54 .. +124])
    batch.add_box_t("PasarBlok6_Hall", 28.0, 12.8, 44.0, mat_cream, (-119.0, 6.4, 78.0), bevel=0.10)
    batch.add_hipped_roof_t("PasarBlok6_Roof", 30.5, 46.5, 4.2, 0.25, 0.72, mat_terracotta, (-119.0, 12.8, 78.0), uv_scale=0.10)
    batch.add_box_t("PasarBlok6_Awning", 4.8, 0.32, 44.5, mat_shed_orange, (-103.8, 4.1, 78.0))
    for fl in (6.5, 10.0):
        batch.add_box_t(f"PasarBlok6_Win_{int(fl)}", 0.22, 1.8, 39.0, mat_dark_win, (-104.95, fl, 78.0))

    # Row of 3-story Jakarta Ruko (Shophouses) continuing South along Jalan Raya (Z=[+105 .. +155])
    for r_idx in range(6):
        rz = 107.0 + r_idx * 8.4
        rmat = mat_market_white if r_idx % 2 == 0 else mat_cream
        batch.add_box_t(f"RukoS_{r_idx}", 14.0, 10.4, 7.8, rmat, (-112.0, 5.2, rz), bevel=0.06)
        batch.add_hipped_roof_t(f"RukoSRoof_{r_idx}", 15.2, 8.2, 2.4, 0.12, 0.55, mat_terracotta, (-112.0, 10.4, rz), uv_scale=0.16)
        batch.add_box_t(f"RukoSAwning_{r_idx}", 3.0, 0.22, 7.6, mat_tj_blue if r_idx % 2 == 0 else mat_jpo_orange, (-104.2, 3.6, rz))

    batch_count = batch.finalize_batches()

    out_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../public/models"))
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, "pasar_senen_station.glb")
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
    total_objs = len(bpy.context.scene.collection.objects)
    print(
        f"[BLENDER PSE] Exported Stasiun Pasar Senen GLB: {out_path} "
        f"({size_kb:.1f} KB, {total_objs} batched meshes from {batch_count} material groups)"
    )


if __name__ == "__main__":
    build_pasar_senen_station_glb()
