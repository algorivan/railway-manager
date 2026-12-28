"""
1,067 mm (Cape Gauge) Profiled Railway Wheelsets with LOD0 / LOD1 / LOD2 support.
Each axle is built as ONE combined mesh (`WheelSet_<prefix>_<i>`) centered at
(0, y_pos, RAIL_TOP_Z + WHEEL_R) so Three.js animates wheel rotation cleanly at 1 draw call/axle.
"""

import math
import bmesh
import bpy
from mathutils import Matrix
from .mesh_utils import apply_box_uv, finalize_mesh, is_ultra

RAIL_TOP_Z = 0.31
WHEEL_R = 0.44
HALF_GAUGE = 0.5335  # 1,067 mm / 2


def create_wheelset(name, y_pos, mat_wheel, lod_level=0, parent=None):
    bm = bmesh.new()
    rot_x = Matrix.Rotation(math.pi / 2.0, 4, "Y")

    segs_wheel = 14 if lod_level == 0 else (10 if lod_level == 1 else 7)
    segs_axle = 8 if lod_level == 0 else 6

    if is_ultra():
        segs_wheel, segs_axle = 48, 20

    # Central forged steel axle shaft
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs_axle,
        radius1=0.082,
        radius2=0.082,
        depth=1.56,
        matrix=rot_x,
    )

    for sx in (-1.0, 1.0):
        # Main wheel tread (aligned accurately to 1,067 mm gauge!)
        wx = sx * (HALF_GAUGE + 0.055)
        bmesh.ops.create_cone(
            bm,
            cap_ends=True,
            cap_tris=False,
            segments=segs_wheel,
            radius1=WHEEL_R,
            radius2=WHEEL_R - 0.012 if sx > 0 else WHEEL_R,
            depth=0.135,
            matrix=Matrix.Translation((wx, 0.0, 0.0)) @ rot_x,
        )
        # Inner conical wheel flange
        fx = sx * (HALF_GAUGE - 0.018)
        bmesh.ops.create_cone(
            bm,
            cap_ends=True,
            cap_tris=False,
            segments=segs_wheel,
            radius1=WHEEL_R + 0.042,
            radius2=WHEEL_R + 0.036,
            depth=0.030,
            matrix=Matrix.Translation((fx, 0.0, 0.0)) @ rot_x,
        )
        # LOD0: outer hub boss & axle journal end cap for crisp side-view silhouette!
        if lod_level == 0:
            hx = sx * (HALF_GAUGE + 0.145)
            bmesh.ops.create_cone(
                bm,
                cap_ends=True,
                cap_tris=False,
                segments=32 if is_ultra() else 10,
                radius1=0.145,
                radius2=0.130,
                depth=0.08,
                matrix=Matrix.Translation((hx, 0.0, 0.0)) @ rot_x,
            )

    apply_box_uv(bm, uv_scale=0.6)
    mesh = finalize_mesh(f"{name}_M", bm, mat_wheel, auto_smooth_deg=42.0)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = (0.0, y_pos, RAIL_TOP_Z + WHEEL_R)
    if parent is not None:
        obj.parent = parent
    bpy.context.scene.collection.objects.link(obj)
    return obj
