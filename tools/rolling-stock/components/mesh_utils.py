"""
Core Hard-Surface BMesh Utilities, Dual-Side Non-Mirrored UV Projection,
and Standardized Attachment-Point Helpers (Blender 4.2+ safe).
"""

import math
import bmesh
import bpy
from mathutils import Matrix, Vector


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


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
                # Neutral gutter strip (clean main body steel/paint without side stripes!)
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
        # Flattened elliptical crown profile (more realistic than sharp parabola!)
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
    """
    Creates a genuine 3D rounded-corner rectangular window bezel or glass pane
    (essential for K1 Gen 2 'jendela pesawat' airplane-style windows!).
    Oriented on the YZ plane extruded along X.
    """
    bm = bmesh.new()
    hy = width_y / 2.0
    hz = height_z / 2.0
    r = min(corner_r, hy * 0.85, hz * 0.85)
    hx = depth_x / 2.0

    # Generate rounded perimeter in YZ plane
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


def join_static_objects(objs, name="VehicleBody", parent=None):
    """Joins static geometry into ONE clean multi-material mesh for ultra-low Three.js draw calls."""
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
