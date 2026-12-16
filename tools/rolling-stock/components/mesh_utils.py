"""
Core Hard-Surface BMesh Utilities, Hollow Recessed-Window Coach Shell Builder,
Semantic Collection/Export Organizer (`VehicleAssembly`), Dual-Side Non-Mirrored
UV Projection, and Standardized Attachment-Point Helpers (Blender 4.2+ safe).
"""

import math
import bmesh
import bpy
from mathutils import Matrix, Vector


COLLECTION_MAP = {
    "body": "01_Carbody",
    "roof": "02_Roof",
    "glass": "03_Glass",
    "interior": "04_Interior",
    "doors": "05_Doors",
    "underframe": "06_Underframe",
    "bogie_front": "07_Bogies",
    "bogie_rear": "07_Bogies",
    "wheelsets": "08_WheelSets",
    "coupler_front": "09_Couplers",
    "coupler_rear": "09_Couplers",
    "decals": "10_Decals",
    "work_equipment": "11_WorkEquipment",
}


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


class VehicleAssembly:
    """
    Organizes all generated Blender objects into clean editable sub-collections
    (`01_Carbody` .. `11_WorkEquipment`) for `.blend` files, while also enabling
    per-category mesh joining on `.glb` export so Three.js can inspect & toggle
    `Roof_*`, `Underframe_*`, `Interior_*`, `Glass_*`, `Doors_*`, `Bogie_*`,
    `WheelSet_*`, `Coupler_*`, `Decal_*`, and `WorkEquipment_*` directly by name!
    """

    def __init__(self, vid):
        self.vid = vid
        self.root_col = bpy.data.collections.new(f"Vehicle_{vid}")
        bpy.context.scene.collection.children.link(self.root_col)
        self.cols = {}
        for col_name in sorted(set(COLLECTION_MAP.values())):
            c = bpy.data.collections.new(col_name)
            self.root_col.children.link(c)
            self.cols[col_name] = c
        self.buckets = {k: [] for k in COLLECTION_MAP.keys()}

    def bucket(self, key):
        return self.buckets[key]

    def collection_for(self, key):
        return self.cols[COLLECTION_MAP[key]]

    def move_all_to_collections(self):
        """Moves every tracked object from Scene root into its semantic sub-collection."""
        scene_col = bpy.context.scene.collection
        for key, objs in self.buckets.items():
            target_col = self.collection_for(key)
            for ob in objs:
                if ob is None or ob.name not in bpy.data.objects:
                    continue
                if target_col not in ob.users_collection:
                    target_col.objects.link(ob)
                if scene_col in ob.users_collection:
                    scene_col.objects.unlink(ob)
        # Also move WheelSet_* and attachment empties cleanly
        wheel_col = self.cols["08_WheelSets"]
        coup_col = self.cols["09_Couplers"]
        bogie_col = self.cols["07_Bogies"]
        for ob in list(bpy.data.objects):
            if ob.name.startswith("WheelSet_"):
                if wheel_col not in ob.users_collection:
                    wheel_col.objects.link(ob)
                if scene_col in ob.users_collection:
                    scene_col.objects.unlink(ob)
            elif ob.type == "EMPTY" and ob.name.startswith("coupler_"):
                if coup_col not in ob.users_collection:
                    coup_col.objects.link(ob)
                if scene_col in ob.users_collection:
                    scene_col.objects.unlink(ob)
            elif ob.type == "EMPTY" and ob.name.startswith("bogie_"):
                if bogie_col not in ob.users_collection:
                    bogie_col.objects.link(ob)
                if scene_col in ob.users_collection:
                    scene_col.objects.unlink(ob)

    def join_by_category(self, lod_level=0):
        """
        For LOD0 & LOD1: merges each semantic bucket into ONE clean named mesh
        (`Body_<ID>`, `Roof_<ID>`, `Glass_<ID>`, `Interior_<ID>`, `Doors_<ID>`,
        `Underframe_<ID>`, `Bogie_Front_<ID>`, `Bogie_Rear_<ID>`,
        `Coupler_Front_<ID>`, `Coupler_Rear_<ID>`, `Decal_<ID>`, `WorkEquipment_<ID>`).
        For LOD2: merges all static buckets into ONE ultra-light `Vehicle_<ID>` mesh!
        """
        self.move_all_to_collections()
        if lod_level >= 2:
            all_static = []
            for key in COLLECTION_MAP.keys():
                if key == "wheelsets":
                    continue
                all_static.extend(self.buckets[key])
            return join_static_objects(all_static, f"Body_{self.vid}")

        name_map = {
            "body": f"Body_{self.vid}",
            "roof": f"Roof_{self.vid}",
            "glass": f"Glass_{self.vid}",
            "interior": f"Interior_{self.vid}",
            "doors": f"Doors_{self.vid}",
            "underframe": f"Underframe_{self.vid}",
            "bogie_front": f"Bogie_Front_{self.vid}",
            "bogie_rear": f"Bogie_Rear_{self.vid}",
            "coupler_front": f"Coupler_Front_{self.vid}",
            "coupler_rear": f"Coupler_Rear_{self.vid}",
            "decals": f"Decal_{self.vid}",
            "work_equipment": f"WorkEquipment_{self.vid}",
        }
        joined_out = {}
        for key, out_name in name_map.items():
            objs = [o for o in self.buckets[key] if o is not None and o.name in bpy.data.objects]
            if not objs:
                continue
            target_col = self.collection_for(key)
            ob = join_static_objects(objs, out_name)
            if ob is not None:
                if target_col not in ob.users_collection:
                    target_col.objects.link(ob)
                if bpy.context.scene.collection in ob.users_collection:
                    bpy.context.scene.collection.objects.unlink(ob)
                joined_out[key] = ob
        return joined_out


def finalize_mesh(name, bm, mat, auto_smooth_deg=35.0):
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if mat is not None:
        mesh.materials.append(mat)
    if len(mesh.polygons) > 0:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    if len(mesh.edges) > 0:
        bm_s = bmesh.new()
        bm_s.from_mesh(mesh)
        bm_s.edges.ensure_lookup_table()
        rad = math.radians(auto_smooth_deg)
        for e in bm_s.edges:
            if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > rad:
                e.smooth = False
        bm_s.to_mesh(mesh)
        bm_s.free()
    mesh.update()
    return mesh


def apply_box_uv(bm, uv_scale=0.22):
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


def apply_dual_side_uv(bm, y_min, y_max, z_min, z_max, y_offset=0.0, y_flip=False):
    """
    Maps non-mirrored dual-side livery UV atlas:
      - -X faces (Left side):  v in [0.52, 0.98], u in [0.005, 0.995] front (-Y) -> rear (+Y)
      - +X faces (Right side): v in [0.02, 0.48], u in [0.005, 0.995] front (-Y) -> rear (+Y)
      - Front/Rear/Top/Bottom faces: neutral gutter strip (v = 0.50) so body ends sample clean main paint!
    """
    uv_layer = bm.loops.layers.uv.verify()
    bm.normal_update()
    span_y = max(0.01, y_max - y_min)
    span_z = max(0.01, z_max - z_min)
    for face in bm.faces:
        nx = face.normal.x
        for loop in face.loops:
            co = loop.vert.co
            wy = (-co.y if y_flip else co.y) + y_offset
            u = max(0.004, min(0.996, (wy - y_min) / span_y))
            vn = max(0.0, min(1.0, (co.z - z_min) / span_z))
            if nx < -0.25:
                v = 0.52 + vn * 0.46
            elif nx > 0.25:
                v = 0.02 + vn * 0.46
            else:
                v = 0.495 + (vn - 0.5) * 0.01
            loop[uv_layer].uv = (u, v)


def link_obj(name, mesh, loc=(0.0, 0.0, 0.0), rot=(0.0, 0.0, 0.0), parent=None, static_list=None):
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if parent is not None:
        obj.parent = parent
    bpy.context.scene.collection.objects.link(obj)
    if static_list is not None:
        static_list.append(obj)
    return obj


def add_attachment_empty(name, loc, parent=None):
    emp = bpy.data.objects.new(name, None)
    emp.empty_display_type = "PLAIN_AXES"
    emp.empty_display_size = 0.35
    emp.location = loc
    if parent is not None:
        emp.parent = parent
    bpy.context.scene.collection.objects.link(emp)
    return emp


def bevel_box(name, sx, sy, sz, mat, bevel=0.02, uv_scale=0.22, dual_uv=None, segments=1):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((sx, sy, sz, 1.0)))
    if bevel > 0.0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=min(bevel, sx * 0.22, sy * 0.22, sz * 0.22),
            segments=segments,
            affect="EDGES",
            clamp_overlap=True,
        )
    if dual_uv is not None:
        apply_dual_side_uv(bm, *dual_uv)
    else:
        apply_box_uv(bm, uv_scale=uv_scale)
    return finalize_mesh(name, bm, mat)


def cyl_mesh(name, r1, depth, mat, segs=12, axis="Z", r2=None):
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
        radius1=r1,
        radius2=r1 if r2 is None else r2,
        depth=depth,
        matrix=rot_m,
    )
    apply_box_uv(bm)
    return finalize_mesh(name, bm, mat)


def chamfered_body_shell(
    name,
    width_x,
    length_y,
    height_z,
    top_chamfer_x,
    top_chamfer_z,
    nose_slope_y,
    mat,
    uv_y_bounds,
    uv_z_bounds,
    y_offset=0.0,
    y_flip=False,
    bottom_tuck_x=0.04,
):
    """
    Hard-surface octagonal chamfered carbody / locomotive shell with realistic
    tumblehome lower skirt tuck & beveled upper shoulder profile!
    """
    bm = bmesh.new()
    hx = width_x / 2.0
    hy = length_y / 2.0
    cx = hx - top_chamfer_x
    cz = height_z - top_chamfer_z
    tuck_z = min(0.24, height_z * 0.14)

    pts = [
        (-(hx - bottom_tuck_x), 0.0),
        (hx - bottom_tuck_x, 0.0),
        (hx, tuck_z),
        (hx, cz),
        (cx, height_z),
        (-cx, height_z),
        (-hx, cz),
        (-hx, tuck_z),
    ]
    front_v = []
    back_v = []
    for px, pz in pts:
        slope_shift = nose_slope_y * (pz / max(0.01, height_z))
        front_v.append(bm.verts.new((px, -hy + slope_shift, pz)))
        back_v.append(bm.verts.new((px, hy, pz)))

    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((front_v[i], front_v[j], back_v[j], back_v[i]))
    bm.faces.new(front_v[::-1])
    bm.faces.new(back_v)

    apply_dual_side_uv(
        bm,
        uv_y_bounds[0],
        uv_y_bounds[1],
        uv_z_bounds[0],
        uv_z_bounds[1],
        y_offset=y_offset,
        y_flip=y_flip,
    )
    return finalize_mesh(name, bm, mat)


def _add_bm_box(bm, x0, x1, y0, y1, z0, z1):
    """Adds a clean axis-aligned quad box to an existing BMesh (zero degenerate faces!)."""
    if abs(x1 - x0) < 1e-4 or abs(y1 - y0) < 1e-4 or abs(z1 - z0) < 1e-4:
        return
    xs = (min(x0, x1), max(x0, x1))
    ys = (min(y0, y1), max(y0, y1))
    zs = (min(z0, z1), max(z0, z1))
    v000 = bm.verts.new((xs[0], ys[0], zs[0]))
    v100 = bm.verts.new((xs[1], ys[0], zs[0]))
    v110 = bm.verts.new((xs[1], ys[1], zs[0]))
    v010 = bm.verts.new((xs[0], ys[1], zs[0]))
    v001 = bm.verts.new((xs[0], ys[0], zs[1]))
    v101 = bm.verts.new((xs[1], ys[0], zs[1]))
    v111 = bm.verts.new((xs[1], ys[1], zs[1]))
    v011 = bm.verts.new((xs[0], ys[1], zs[1]))
    bm.faces.new((v000, v010, v110, v100))  # bottom
    bm.faces.new((v001, v101, v111, v011))  # top
    bm.faces.new((v000, v100, v101, v001))  # front -Y
    bm.faces.new((v110, v010, v011, v111))  # rear +Y
    bm.faces.new((v000, v001, v011, v010))  # left -X
    bm.faces.new((v100, v110, v111, v101))  # right +X


def hollow_coach_shell(
    name,
    width_x,
    length_y,
    height_z,
    left_openings,
    right_openings,
    mat,
    wall_t=0.08,
    end_t=0.14,
    bottom_tuck_x=0.045,
    top_chamfer_x=0.09,
    top_chamfer_z=0.12,
):
    """
    Constructs a genuinely HOLLOW Indonesian passenger/service carbody shell with
    real geometric recessed window apertures on BOTH left (-X) and right (+X) walls!
    - left_openings / right_openings: list of (y0, y1, z_bot, z_top) in local shell coords (z in 0..height_z).
    - Uses exact dual-side UV mapping across lower skirt, window piers, and cant-rail header
      so the SVG livery flows uninterrupted around every cutout with ZERO boolean artifacts!
    - Because the interior cavity is truly open (and top is open under the removable Roof mesh),
      seats, tables, lamps, beds, and tool cabinets are visible through translucent glass AND
      fully inspectable from above when toggling off `Roof` in Three.js!
    """
    bm = bmesh.new()
    hx = width_x / 2.0
    hy = length_y / 2.0
    tuck_z = 0.22
    header_z = height_z - top_chamfer_z

    # Floor slab closing bottom of shell cleanly
    _add_bm_box(bm, -(hx - bottom_tuck_x), (hx - bottom_tuck_x), -hy, hy, 0.0, 0.08)

    # Front (-Y) and Rear (+Y) structural end bulkheads (leaving doorway recessed behind gangway)
    for end_sign in (-1.0, 1.0):
        ey0 = -hy if end_sign < 0 else hy - end_t
        ey1 = -hy + end_t if end_sign < 0 else hy
        # Left & right end cheek pillars flanking central gangway doorway (width 0.86m)
        _add_bm_box(bm, -hx, -0.44, ey0, ey1, 0.08, header_z)
        _add_bm_box(bm, 0.44, hx, ey0, ey1, 0.08, header_z)
        # Upper bulkhead lintel above gangway
        _add_bm_box(bm, -(hx - top_chamfer_x), (hx - top_chamfer_x), ey0, ey1, header_z - 0.24, height_z)

    # Build Left (-1) and Right (+1) side walls with real recessed window cutouts
    for side_sign, openings in ((-1.0, left_openings), (1.0, right_openings)):
        x_out = side_sign * hx
        x_in = side_sign * (hx - wall_t)
        x_bot = side_sign * (hx - bottom_tuck_x)
        x_top = side_sign * (hx - top_chamfer_x)

        # Lower tumblehome skirt panel (z = 0 .. tuck_z)
        v_fl_b = bm.verts.new((x_bot, -hy, 0.0))
        v_bl_b = bm.verts.new((x_bot, hy, 0.0))
        v_fl_t = bm.verts.new((x_out, -hy, tuck_z))
        v_bl_t = bm.verts.new((x_out, hy, tuck_z))
        v_il_b = bm.verts.new((x_in, -hy, 0.0))
        v_ib_b = bm.verts.new((x_in, hy, 0.0))
        v_il_t = bm.verts.new((x_in, -hy, tuck_z))
        v_ib_t = bm.verts.new((x_in, hy, tuck_z))
        if side_sign < 0:
            bm.faces.new((v_fl_b, v_fl_t, v_bl_t, v_bl_b))
            bm.faces.new((v_il_b, v_ib_b, v_ib_t, v_il_t))
        else:
            bm.faces.new((v_fl_b, v_bl_b, v_bl_t, v_fl_t))
            bm.faces.new((v_il_b, v_il_t, v_ib_t, v_ib_b))

        # Upper chamfered cant-rail shoulder (z = header_z .. height_z)
        u_f0 = bm.verts.new((x_out, -hy, header_z))
        u_b0 = bm.verts.new((x_out, hy, header_z))
        u_f1 = bm.verts.new((x_top, -hy, height_z))
        u_b1 = bm.verts.new((x_top, hy, height_z))
        u_if0 = bm.verts.new((x_in, -hy, header_z))
        u_ib0 = bm.verts.new((x_in, hy, header_z))
        u_if1 = bm.verts.new((x_top - side_sign * wall_t, -hy, height_z))
        u_ib1 = bm.verts.new((x_top - side_sign * wall_t, hy, height_z))
        if side_sign < 0:
            bm.faces.new((u_f0, u_f1, u_b1, u_b0))
            bm.faces.new((u_if0, u_ib0, u_ib1, u_if1))
            bm.faces.new((u_f1, u_if1, u_ib1, u_b1))
        else:
            bm.faces.new((u_f0, u_b0, u_b1, u_f1))
            bm.faces.new((u_if0, u_if1, u_ib1, u_ib0))
            bm.faces.new((u_f1, u_b1, u_ib1, u_if1))

        # Clean sorted non-overlapping openings along Y
        cleaned = []
        for (oy0, oy1, oz0, oz1) in sorted(openings, key=lambda o: o[0]):
            cy0 = max(-hy + end_t, min(hy - end_t, oy0))
            cy1 = max(-hy + end_t, min(hy - end_t, oy1))
            cz0 = max(tuck_z + 0.04, min(header_z - 0.12, oz0))
            cz1 = max(cz0 + 0.08, min(header_z - 0.04, oz1))
            if cy1 - cy0 > 0.08:
                if cleaned and cy0 < cleaned[-1][1] + 0.02:
                    # Merge overlapping intervals cleanly
                    prev = cleaned[-1]
                    cleaned[-1] = (prev[0], max(prev[1], cy1), min(prev[2], cz0), max(prev[3], cz1))
                else:
                    cleaned.append((cy0, cy1, cz0, cz1))

        # Sweep Y intervals: solid piers between openings, lower/upper spandrels above & below each opening!
        cursor_y = -hy
        for (oy0, oy1, oz0, oz1) in cleaned:
            if oy0 - cursor_y > 0.01:
                _add_bm_box(bm, x_in, x_out, cursor_y, oy0, tuck_z, header_z)
            # Below window sill
            _add_bm_box(bm, x_in, x_out, oy0, oy1, tuck_z, oz0)
            # Above window lintel
            _add_bm_box(bm, x_in, x_out, oy0, oy1, oz1, header_z)
            cursor_y = oy1
        if hy - cursor_y > 0.01:
            _add_bm_box(bm, x_in, x_out, cursor_y, hy, tuck_z, header_z)

    apply_dual_side_uv(bm, -hy, hy, 0.0, height_z, y_offset=0.0)
    return finalize_mesh(name, bm, mat)


def arched_roof_mesh(name, width_x, length_y, arch_h, mat, segs=10, overhang_x=0.03):
    """Smooth realistic Indonesian arched railway roof profile with cant-rail rain gutters."""
    bm = bmesh.new()
    hx = width_x / 2.0 + overhang_x
    hy = length_y / 2.0
    front, back = [], []
    for i in range(segs + 1):
        t = i / segs
        x = -hx + (2.0 * hx) * t
        u = (t - 0.5) * 2.0
        z = arch_h * math.pow(max(0.0, 1.0 - u * u), 0.62)
        front.append(bm.verts.new((x, -hy, z)))
        back.append(bm.verts.new((x, hy, z)))
    bf_l = bm.verts.new((-hx, -hy, -0.02))
    bf_r = bm.verts.new((hx, -hy, -0.02))
    bb_l = bm.verts.new((-hx, hy, -0.02))
    bb_r = bm.verts.new((hx, hy, -0.02))
    for i in range(segs):
        bm.faces.new((front[i], front[i + 1], back[i + 1], back[i]))
    bm.faces.new(front + [bf_r, bf_l])
    bm.faces.new(back[::-1] + [bb_l, bb_r])
    apply_box_uv(bm, uv_scale=0.18)
    return finalize_mesh(name, bm, mat)


def rounded_rect_frame_mesh(name, depth_x, width_y, height_z, corner_r, mat, segs_corner=4):
    """Genuine 3D rounded-corner rectangular window bezel or glass pane oriented on YZ plane."""
    bm = bmesh.new()
    hy = width_y / 2.0
    hz = height_z / 2.0
    r = min(corner_r, hy * 0.85, hz * 0.85)
    hx = depth_x / 2.0

    pts_yz = []
    corners = [
        (hy - r, hz - r, 0.0, math.pi * 0.5),
        (-hy + r, hz - r, math.pi * 0.5, math.pi),
        (-hy + r, -hz + r, math.pi, math.pi * 1.5),
        (hy - r, -hz + r, math.pi * 1.5, math.pi * 2.0),
    ]
    for cy, cz, a0, a1 in corners:
        for i in range(segs_corner + 1):
            a = a0 + (a1 - a0) * (i / segs_corner)
            pts_yz.append((cy + r * math.cos(a), cz + r * math.sin(a)))

    left_v = [bm.verts.new((-hx, py, pz)) for (py, pz) in pts_yz]
    right_v = [bm.verts.new((hx, py, pz)) for (py, pz) in pts_yz]
    n = len(pts_yz)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((left_v[i], left_v[j], right_v[j], right_v[i]))
    bm.faces.new(left_v[::-1])
    bm.faces.new(right_v)
    apply_box_uv(bm, uv_scale=0.5)
    return finalize_mesh(name, bm, mat)


def glass_quad_mesh(name, width_y, height_z, side_sign, mat):
    """
    Single outward-facing translucent glass quad (4 verts, 2 tris) — eliminates double-alpha
    overdraw in Blender Cycles & Three.js so modeled interior seats shine clearly through glass!
    """
    bm = bmesh.new()
    hy = width_y / 2.0
    hz = height_z / 2.0
    v0 = bm.verts.new((0.0, -hy, -hz))
    v1 = bm.verts.new((0.0, hy, -hz))
    v2 = bm.verts.new((0.0, hy, hz))
    v3 = bm.verts.new((0.0, -hy, hz))
    if side_sign < 0:
        bm.faces.new((v0, v3, v2, v1))
    else:
        bm.faces.new((v0, v1, v2, v3))
    apply_box_uv(bm, uv_scale=0.5)
    return finalize_mesh(name, bm, mat)


def hollow_rect_window_frame(name, depth_x, width_y, height_z, border_t, mat):
    """
    Ultra-clean single-loop 3D hollow rectangular window frame (32 verts, zero internal hidden faces!)
    around an open glass aperture so interior seats remain 100% unobstructed!
    """
    bm = bmesh.new()
    hx = depth_x / 2.0
    hy = width_y / 2.0
    hz = height_z / 2.0
    t = min(border_t, width_y * 0.22, height_z * 0.22)
    iy = hy - t
    iz = hz - t
    outer_yz = [(-hy, -hz), (hy, -hz), (hy, hz), (-hy, hz)]
    inner_yz = [(-iy, -iz), (iy, -iz), (iy, iz), (-iy, iz)]

    fo = [bm.verts.new((-hx, y, z)) for (y, z) in outer_yz]
    fi = [bm.verts.new((-hx, y, z)) for (y, z) in inner_yz]
    bo = [bm.verts.new((hx, y, z)) for (y, z) in outer_yz]
    bi = [bm.verts.new((hx, y, z)) for (y, z) in inner_yz]

    for k in range(4):
        n = (k + 1) % 4
        # Front (-X) & Back (+X) bezel faces
        bm.faces.new((fo[k], fo[n], fi[n], fi[k]))
        bm.faces.new((bo[n], bo[k], bi[k], bi[n]))
        # Outer rim & inner jamb faces
        bm.faces.new((fo[k], bo[k], bo[n], fo[n]))
        bm.faces.new((fi[n], bi[n], bi[k], fi[k]))

    apply_box_uv(bm, uv_scale=0.5)
    return finalize_mesh(name, bm, mat)


def join_static_objects(objs, name="VehicleBody", parent=None):
    """Joins objects cleanly into ONE multi-material mesh with applied transforms."""
    valid = [o for o in objs if o is not None and o.name in bpy.data.objects]
    if not valid:
        return None
    if len(valid) == 1:
        valid[0].name = name
        if parent is not None:
            valid[0].parent = parent
        return valid[0]
    bpy.ops.object.select_all(action="DESELECT")
    for ob in valid:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = valid[0]
    bpy.ops.object.join()
    joined = valid[0]
    joined.name = name
    with bpy.context.temp_override(object=joined, active_object=joined, selected_objects=[joined]):
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if parent is not None:
        joined.parent = parent
    return joined
