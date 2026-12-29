"""
Shared modelling kit for the dedicated station models.

Geometry is collected per material and becomes one mesh per material, so a whole station costs one
draw call for each material. Ambient occlusion is baked into one greyscale texture that every
material multiplies with its own colour.

Axes: X runs across the tracks, +Y points to the street, Z is up. In the game +Y becomes -Z.
"""

import contextlib
import math
import os
import subprocess
import sys

import bpy
import mathutils
import numpy as np

BAKE_SIZE = 1024
AO_DISTANCE_M = 5.0
AO_FLOOR = 0.34
MAX_BYTES = 640 * 1024  # just below the station budget that the tests check


class StationMesh:
    def __init__(self):
        self.parts = {}
        self.specs = {}
        self.to_world = None
        self.group = None
        self.smooth = set()

    def material(self, name, color, roughness=0.8, metallic=0.0, double_sided=False):
        self.specs[name] = (color, roughness, metallic, double_sided)
        return name

    @contextlib.contextmanager
    def grouped(self, name):
        """Keeps a building under a node of its own, so that the game can move it."""
        self.group = name
        yield
        self.group = None

    @contextlib.contextmanager
    def placed(self, x, y, facing):
        """
        Models a building in its own frame: u to the right as seen from the street, v into the
        building. `facing` is the scene direction that the street front looks at.
        """
        outer, self.to_world = self.to_world, {
            "-X": lambda u, v, z: (x + v, y - u, z),
            "X": lambda u, v, z: (x - v, y + u, z),
            "Y": lambda u, v, z: (x - u, y - v, z),
            "-Y": lambda u, v, z: (x + u, y + v, z),
        }[facing]
        yield
        self.to_world = outer

    def poly(self, mat, corners):
        if self.to_world:
            corners = [self.to_world(*c) for c in corners]
        verts, faces = self.parts.setdefault((self.group, mat), ([], []))
        i = len(verts)
        verts.extend(corners)
        faces.append(tuple(range(i, i + len(corners))))

    def box(self, mat, x0, x1, y0, y1, z0, z1, skip=""):
        """Axis aligned box. `skip` lists faces nobody can see: any of 'xXyYzZ' (low/high side)."""
        x0, x1 = min(x0, x1), max(x0, x1)
        y0, y1 = min(y0, y1), max(y0, y1)
        a, b, c, d = (x0, y0), (x1, y0), (x1, y1), (x0, y1)
        lo = [(px, py, z0) for px, py in (a, b, c, d)]
        hi = [(px, py, z1) for px, py in (a, b, c, d)]
        sides = {
            "y": (lo[0], lo[1], hi[1], hi[0]),
            "X": (lo[1], lo[2], hi[2], hi[1]),
            "Y": (lo[2], lo[3], hi[3], hi[2]),
            "x": (lo[3], lo[0], hi[0], hi[3]),
            "z": (lo[3], lo[2], lo[1], lo[0]),
            "Z": (hi[0], hi[1], hi[2], hi[3]),
        }
        for key, quad in sides.items():
            if key not in skip:
                self.poly(mat, quad)

    def beam(self, mat, p0, p1, width, height):
        """Straight beam between two points, for braces and curved arms."""
        p0, p1 = np.array(p0, float), np.array(p1, float)
        d = p1 - p0
        d /= np.linalg.norm(d)
        ref = np.array((0.0, 0.0, 1.0)) if abs(d[2]) < 0.95 else np.array((0.0, 1.0, 0.0))
        side = np.cross(d, ref)
        side /= np.linalg.norm(side)
        up = np.cross(side, d)
        ring = [side * sx * width / 2 + up * sz * height / 2 for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        for k in range(4):
            a, b = ring[k], ring[(k + 1) % 4]
            self.poly(mat, [tuple(p0 + b), tuple(p0 + a), tuple(p1 + a), tuple(p1 + b)])

    def wall(self, mat, origin, u_dir, width, z0, z1, openings=(), reveal=0.3, frame=None, glass=None):
        """
        Wall seen from the side where `u_dir` points right. Openings are (u0, u1, z0, z1, cols, rows):
        real holes with reveals, a recessed pane and glazing bars.
        """
        ox, oy = origin
        ux, uy = u_dir
        nx, ny = uy, -ux

        def at(u, z, depth=0.0):
            return (ox + ux * u - nx * depth, oy + uy * u - ny * depth, z)

        us = sorted({0.0, width, *(o[0] for o in openings), *(o[1] for o in openings)})
        zs = sorted({z0, z1, *(o[2] for o in openings), *(o[3] for o in openings)})
        for zi in range(len(zs) - 1):
            za, zb = zs[zi], zs[zi + 1]
            run = None
            for ui in range(len(us) - 1):
                ua, ub = us[ui], us[ui + 1]
                um, zm = (ua + ub) / 2, (za + zb) / 2
                is_hole = any(o[0] < um < o[1] and o[2] < zm < o[3] for o in openings)
                if not is_hole:
                    run = (run[0] if run else ua, ub)
                if run and (is_hole or ui == len(us) - 2):
                    self.poly(mat, [at(run[0], za), at(run[1], za), at(run[1], zb), at(run[0], zb)])
                    run = None
        for u0, u1, h0, h1, cols, rows in openings:
            r = reveal
            self.poly(mat, [at(u0, h0), at(u0, h0, r), at(u1, h0, r), at(u1, h0)][::-1])
            self.poly(mat, [at(u0, h1), at(u1, h1), at(u1, h1, r), at(u0, h1, r)][::-1])
            self.poly(mat, [at(u0, h0), at(u0, h1), at(u0, h1, r), at(u0, h0, r)][::-1])
            self.poly(mat, [at(u1, h0), at(u1, h0, r), at(u1, h1, r), at(u1, h1)][::-1])
            if glass:
                self.poly(glass, [at(u0, h0, r), at(u1, h0, r), at(u1, h1, r), at(u0, h1, r)])
            if frame:
                bar = 0.07
                for c in range(cols + 1):
                    u = u0 + (u1 - u0) * c / cols
                    ua, ub = max(u0, u - bar), min(u1, u + bar)
                    self.poly(frame, [at(ua, h0, r - 0.06), at(ub, h0, r - 0.06), at(ub, h1, r - 0.06), at(ua, h1, r - 0.06)])
                for k in range(rows + 1):
                    z = h0 + (h1 - h0) * k / rows
                    za, zb = max(h0, z - bar), min(h1, z + bar)
                    self.poly(frame, [at(u0, za, r - 0.05), at(u1, za, r - 0.05), at(u1, zb, r - 0.05), at(u0, zb, r - 0.05)])

    def text(self, mat, body, size, center, depth, facing="Y"):
        """Raised lettering that faces the street: towards +Y, -Y or -X."""
        curve = bpy.data.curves.new("Lettering", "FONT")
        curve.body = body
        curve.size = size
        curve.extrude = depth / 2
        curve.resolution_u = 2
        curve.align_x = "CENTER"
        ob = bpy.data.objects.new("Lettering", curve)
        bpy.context.scene.collection.objects.link(ob)
        mesh = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        cx, cy, cz = center
        if facing == "-X":
            points = [(cx - v.co.z, cy - v.co.x, cz + v.co.y) for v in mesh.vertices]
        elif facing == "-Y":
            points = [(cx + v.co.x, cy - v.co.z, cz + v.co.y) for v in mesh.vertices]
        else:
            points = [(cx - v.co.x, cy + v.co.z, cz + v.co.y) for v in mesh.vertices]
        for face in mesh.polygons:
            self.poly(mat, [points[i] for i in face.vertices])
        bpy.data.objects.remove(ob)

    def organic(self, mat, blobs, at=(0.0, 0.0, 0.0), turn=0.0, detail=0.16, faces=1400):
        """
        Smooth sculpture melted together from ellipsoids (x, y, z, rx, ry, rz[, tilt]) around `at`.
        `turn` rotates it on the ground and `tilt` leans one blob forward, both in degrees.
        """
        data = bpy.data.metaballs.new("Sculpture")
        data.resolution = data.render_resolution = detail
        data.threshold = 0.1
        for x, y, z, rx, ry, rz, *tilt in blobs:
            element = data.elements.new(type="ELLIPSOID")
            element.co = (x, y, z)
            element.radius = 1.0
            element.stiffness = 4.0
            element.size_x, element.size_y, element.size_z = rx, ry, rz
            if tilt:
                element.rotation = mathutils.Euler((0.0, math.radians(tilt[0]), 0.0)).to_quaternion()
        ob = bpy.data.objects.new("Sculpture", data)
        bpy.context.scene.collection.objects.link(ob)
        bpy.context.view_layer.update()
        mesh = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(ob)
        solid = bpy.data.objects.new("Sculpture", mesh)
        bpy.context.scene.collection.objects.link(solid)
        shrink = solid.modifiers.new("Shrink", "DECIMATE")
        shrink.ratio = min(1.0, faces / max(1, sum(len(p.vertices) - 2 for p in mesh.polygons)))
        bpy.context.view_layer.update()
        result = solid.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        cos, sin = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        verts, polygons = self.parts.setdefault((self.group, mat), ([], []))
        first = len(verts)
        for v in result.vertices:
            x, y, z = v.co
            corner = (at[0] + x * cos - y * sin, at[1] + x * sin + y * cos, at[2] + z)
            verts.append(self.to_world(*corner) if self.to_world else corner)
        polygons.extend(tuple(first + i for i in p.vertices) for p in result.polygons)
        self.smooth.add(mat)
        bpy.data.objects.remove(solid)

    def build(self):
        objects = []
        for (group, name), (verts, faces) in self.parts.items():
            mesh = bpy.data.meshes.new(name)
            mesh.from_pydata(verts, [], faces)
            if name in self.smooth:
                mesh.shade_smooth()
            mesh.materials.append(bpy.data.materials.get(name) or self._build_material(name))
            ob = bpy.data.objects.new(name, mesh)
            bpy.context.scene.collection.objects.link(ob)
            if group:
                parent = bpy.data.objects.get(group)
                if parent is None:
                    parent = bpy.data.objects.new(group, None)
                    bpy.context.scene.collection.objects.link(parent)
                ob.parent = parent
            objects.append(ob)
        return objects

    def _build_material(self, name):
        color, roughness, metallic, double_sided = self.specs[name]
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        mat.use_backface_culling = not double_sided
        bsdf = mat.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = (*srgb_to_linear(color), 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        return mat


def srgb_to_linear(hex_color):
    values = [int(hex_color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in values)


def arc_points(radius, start_deg, end_deg, segments):
    for i in range(segments + 1):
        a = math.radians(start_deg + (end_deg - start_deg) * i / segments)
        yield radius * math.cos(a), radius * math.sin(a)


def pick_bake_device(scene):
    """Uses the graphics card where there is one, such as on Google Colab, and else the processor."""
    preferences = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA"):
        try:
            preferences.compute_device_type = kind
        except TypeError:
            continue
        preferences.refresh_devices()
        cards = [d for d in preferences.devices if d.type == kind]
        if cards:
            for device in preferences.devices:
                device.use = device.type == kind
            scene.cycles.device = "GPU"
            return f"{kind} {cards[0].name}"
    scene.cycles.device = "CPU"
    return "CPU"


def bake_occlusion(objects, samples, size=BAKE_SIZE, distance=AO_DISTANCE_M, clear=()):
    """
    Unwraps all meshes into one shared atlas and bakes ambient occlusion with Cycles. Materials in
    `clear` are panes that cast no shade.
    """
    for ob in objects:
        if ob.active_material.name in clear:
            ob.visible_shadow = ob.visible_diffuse = False
    materials = list(dict.fromkeys(ob.active_material for ob in objects))
    groups = list(dict.fromkeys(ob.parent for ob in objects if ob.parent))
    for i, group in enumerate(groups):
        group.location.x = 500.0 * (i + 1)  # out of the shade of the other buildings
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    print(f"[STATION] baking {size} px with {samples} samples on {pick_bake_device(scene)}")
    scene.cycles.samples = samples
    if scene.world is None:
        scene.world = bpy.data.worlds.new("World")
    scene.world.light_settings.distance = distance

    bpy.ops.object.select_all(action="DESELECT")
    for ob in objects:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0012, area_weight=0.0)
    bpy.ops.object.mode_set(mode="OBJECT")

    img = bpy.data.images.new("StationOcclusion", size, size)
    img.colorspace_settings.name = "Non-Color"
    for mat in materials:
        nodes = mat.node_tree.nodes
        nodes.active = nodes.new("ShaderNodeTexImage")
        nodes.active.image = img
    bpy.ops.object.bake(type="AO", margin=4, use_clear=True)
    for group in groups:
        group.location.x = 0.0

    pixels = np.empty(size * size * 4, dtype=np.float32)
    img.pixels.foreach_get(pixels)
    pixels = pixels.reshape(-1, 4)
    shade = AO_FLOOR + (1.0 - AO_FLOOR) * np.clip(pixels[:, 0], 0.0, 1.0)
    pixels[:, :3] = shade[:, None]
    pixels[:, 3] = 1.0
    shaded = bpy.data.images.new("StationShade", size, size)
    shaded.pixels.foreach_set(pixels.ravel())
    shaded.pack()

    for mat in materials:
        tree = mat.node_tree
        bsdf = tree.nodes["Principled BSDF"]
        image_node = tree.nodes.active
        image_node.image = shaded
        mix = tree.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        mix.inputs[7].default_value = bsdf.inputs["Base Color"].default_value
        tree.links.new(image_node.outputs["Color"], mix.inputs[6])
        tree.links.new(mix.outputs[2], bsdf.inputs["Base Color"])


def export_station(path):
    """Writes the GLB with meshopt geometry; a lower image quality keeps a large texture in budget."""
    raw = path.replace(".glb", ".raw.glb")
    for quality in (82, 70, 55, 40):
        bpy.ops.export_scene.gltf(
            filepath=raw, export_format="GLB", export_yup=True, export_apply=True,
            export_image_format="WEBP", export_image_quality=quality, export_animations=False,
        )
        subprocess.run(
            ["npx", "--yes", "@gltf-transform/cli@4", "meshopt", raw, path, "--level", "medium"],
            check=True, stdout=subprocess.DEVNULL,
        )
        os.remove(raw)
        print(f"[STATION] {os.path.basename(path)} {os.path.getsize(path) / 1024:.0f} KB, image quality {quality}")
        if os.path.getsize(path) <= MAX_BYTES:
            return


def run_station(name, model, **shading):
    """Builds, bakes and exports one station. `model` fills the StationMesh, `shading` goes to the bake."""
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    samples = int(argv[argv.index("--samples") + 1]) if "--samples" in argv else 64
    size = int(argv[argv.index("--size") + 1]) if "--size" in argv else BAKE_SIZE
    bpy.ops.wm.read_factory_settings(use_empty=True)
    m = StationMesh()
    model(m)
    objects = m.build()
    tris = sum(len(p.vertices) - 2 for ob in objects for p in ob.data.polygons)
    print(f"[STATION] {tris} triangles, {len(objects)} materials")
    bake_occlusion(objects, samples, size, **shading)
    if "--blend" in argv:
        bpy.ops.wm.save_as_mainfile(filepath=argv[argv.index("--blend") + 1])
    for group in {ob.parent for ob in objects if ob.parent}:
        print(f"[STATION] node {group.name}")
    folder = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../public/models/stations")
    export_station(os.path.normpath(os.path.join(folder, f"{name}.glb")))
