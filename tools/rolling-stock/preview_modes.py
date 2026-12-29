"""
Renders the same view of a vehicle in the three graphics modes, for a visual check after a build.
Usage: <python with bpy> preview_modes.py -- <vehicle id> <output folder> [distance] [target y]
Run it before `compress_ultra.sh`: Blender cannot read meshopt files.
"""

import os
import sys

import bpy
from mathutils import Vector

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from bake_master import select_device

MODELS = os.path.join(ROOT_DIR, "../../public/models/rolling_stock")


def render_view(path, out_png, distance, target_y):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    scene = bpy.context.scene
    select_device()
    scene.cycles.samples = 64
    world = bpy.data.worlds.new("Sky")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.68, 0.85, 1.0)
    scene.world = world
    sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
    sun.data.energy = 3.5
    sun.rotation_euler = (0.9, 0.35, 0.5)
    camera = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
    target = Vector((0.0, target_y, 2.0))
    camera.location = target + Vector((0.85, -0.62, 0.32)).normalized() * distance
    camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.lens = 40
    scene.collection.objects.link(sun)
    scene.collection.objects.link(camera)
    scene.camera = camera
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x, scene.render.resolution_y = 1200, 675
    scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:]
    vid, out_dir = argv[0], os.path.abspath(argv[1])
    distance = float(argv[2]) if len(argv) > 2 else 10.0
    target_y = float(argv[3]) if len(argv) > 3 else -5.5
    os.makedirs(out_dir, exist_ok=True)
    for mode, sub in (("ultra", "ultra"), ("high", "."), ("low", "lod1")):
        render_view(os.path.join(MODELS, sub, f"{vid}.glb"), os.path.join(out_dir, f"{vid}_{mode}.png"), distance, target_y)


if __name__ == "__main__":
    main()
