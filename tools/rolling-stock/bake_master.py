"""
Bakes the high-poly master onto the shared livery atlas with Cycles.

Both side walls of the atlas are flat projections of the carbody, so two bake planes with the same
UVs receive the modelled relief (corrugation, rivets, door seams, louvers) as a tangent-space
normal map plus ambient occlusion. Every lighter file of the vehicle then reuses these maps.
"""

import bpy
import numpy as np

from livery_generator import _downsample_2x

BAKE_W, BAKE_H = 2048, 1024
AO_SAMPLES = 96
CAGE_OFFSET = 0.10
MAX_RAY = 0.70
PAINT_SHADE = 0.45


def select_device():
    """Uses the GPU when Cycles finds one (Colab) and returns the device name."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for backend in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = backend
        except TypeError:
            continue
        prefs.get_devices()
        gpus = [d for d in prefs.devices if d.type == backend]
        if gpus:
            for d in prefs.devices:
                d.use = d.type == backend
            scene.cycles.device = "GPU"
            return f"{backend}: {gpus[0].name}"
    scene.cycles.device = "CPU"
    return "CPU"


def _bake_planes(half_l, side_x, base_z, body_h):
    verts, faces, uvs = [], [], []
    for side, v0 in ((-1.0, 0.52), (1.0, 0.02)):
        i = len(verts)
        x = side * side_x
        corners = [(-half_l, 0.0), (half_l, 0.0), (half_l, 1.0), (-half_l, 1.0)]
        order = [0, 1, 2, 3] if side > 0 else [3, 2, 1, 0]
        verts += [(x, y, base_z + t * body_h) for y, t in corners]
        faces.append([i + k for k in order])
        uvs += [((corners[k][0] + half_l) / (2 * half_l), v0 + corners[k][1] * 0.46) for k in order]
    mesh = bpy.data.meshes.new("BakePlanes")
    mesh.from_pydata(verts, [], faces)
    layer = mesh.uv_layers.new(name="UVMap")
    for loop, uv in zip(layer.data, uvs):
        loop.uv = uv
    ob = bpy.data.objects.new("BakePlanes", mesh)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _read(img):
    out = np.empty(BAKE_W * BAKE_H * 4, dtype=np.float32)
    img.pixels.foreach_get(out)
    return out.reshape(BAKE_H, BAKE_W, 4)


def bake_side_maps(sources, half_l, side_x, base_z, body_h, ao_samples=AO_SAMPLES):
    """Returns normal, occlusion and hit mask arrays of the scene's master model."""
    scene = bpy.context.scene
    planes = _bake_planes(half_l, side_x, base_z, body_h)
    planes.visible_shadow = planes.visible_diffuse = False
    mat = bpy.data.materials.new("BakeTarget")
    mat.use_nodes = True
    planes.data.materials.append(mat)
    node = mat.node_tree.nodes.new("ShaderNodeTexImage")
    mat.node_tree.nodes.active = node
    if scene.world is None:
        scene.world = bpy.data.worlds.new("BakeWorld")
    scene.world.light_settings.distance = 0.55

    bpy.ops.object.select_all(action="DESELECT")
    for ob in sources:
        ob.select_set(True)
    planes.select_set(True)
    bpy.context.view_layer.objects.active = planes
    result = {}
    for kind, samples in (("NORMAL", 4), ("AO", ao_samples)):
        img = bpy.data.images.new(f"Bake_{kind}", BAKE_W, BAKE_H, alpha=True, float_buffer=True)
        img.colorspace_settings.name = "Non-Color"
        img.generated_color = (0.0, 0.0, 0.0, 0.0)
        node.image = img
        scene.cycles.samples = samples
        bpy.ops.object.bake(
            type=kind, use_selected_to_active=True, cage_extrusion=CAGE_OFFSET, max_ray_distance=MAX_RAY,
            margin=0, use_clear=True, normal_space="TANGENT",
        )
        result[kind] = _read(img)
    bpy.data.objects.remove(planes)
    return {
        "normal": result["NORMAL"][:, :, :3] * 2.0 - 1.0,
        "ao": result["AO"][:, :, 0],
        "mask": (result["NORMAL"][:, :, 3] > 0.5) & (result["NORMAL"][:, :, 2] > 0.55),
    }


def _fit(arr, height):
    while arr.shape[0] > height:
        arr = _downsample_2x(arr)
    return arr


def merge_bake(livery, bake, with_normal=True):
    """Adds the baked maps to a set of livery maps. The ultra model keeps its real relief instead."""
    out = dict(livery)
    height = livery["orm"].shape[0]
    mask = _fit(bake["mask"][:, :, None].astype(np.float32), height)[:, :, 0]
    ao = _fit(np.where(bake["mask"], bake["ao"], 1.0)[:, :, None].astype(np.float32), height)[:, :, 0]
    # End walls and roofs sample the plain strip between the two sides, which must stay unshaded
    v = (np.arange(height) + 0.5) / height
    ao[np.abs(v - 0.5) < 0.018] = 1.0
    orm = livery["orm"].copy()
    orm[:, :, 0] = np.clip(orm[:, :, 0] * ao, 0.0, 1.0)
    out["orm"] = orm
    # A little of the shading also goes into the paint: three.js applies occlusion maps to ambient
    # light only, so door gaps would vanish on the sunny side
    color = livery["base_color"]
    shade = _fit(np.where(bake["mask"], bake["ao"], 1.0)[:, :, None].astype(np.float32), color.shape[0])
    shade[np.abs((np.arange(color.shape[0]) + 0.5) / color.shape[0] - 0.5) < 0.018] = 1.0
    out["base_color"] = color * (1.0 - PAINT_SHADE * (1.0 - shade))
    if with_normal:
        baked = np.where(bake["mask"][:, :, None], bake["normal"], (0.0, 0.0, 1.0)).astype(np.float32)
        baked = _fit(baked, height)
        base = livery["normal"] * 2.0 - 1.0
        # The painted relief stands in only where the master has no surface to project
        keep = (1.0 - mask)[:, :, None]
        slope = baked[:, :, :2] / np.maximum(baked[:, :, 2:], 0.2) + keep * base[:, :, :2] / np.maximum(base[:, :, 2:], 0.2)
        n = np.concatenate([slope, np.ones_like(slope[:, :, :1])], axis=2)
        n /= np.linalg.norm(n, axis=2, keepdims=True)
        out["normal"] = n * 0.5 + 0.5
        out["normal_strength"] = 1.0
    return out
