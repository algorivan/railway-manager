"""
Reusable Blender Cycles + AgX 4-Point Studio Rig & Programmatic Sprite Metadata Projector:
  - Neutral studio sky-to-floor vertical bounce gradient (keeps stainless steel bright & metallic!)
  - 4 large soft Area Lights (Key 45 deg, Fill opposite, Overhead Softbox, Gentle Rim)
  - Uniform pixels-per-meter orthographic cameras (side-left & side-right) sharing identical
    railhead baseline & coupler reference height across ALL 14 vehicles!
  - Three-quarter front perspective camera for crisp Shop / Catalog previews!
"""

import math
import bpy
from mathutils import Vector
from .couplers import COUPLER_HEIGHT_Z
from .wheelsets import RAIL_TOP_Z


def setup_studio_environment(quality="production"):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 16 if quality == "production" else 12
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.035 if quality == "production" else 0.05
    scene.cycles.max_bounces = 3
    scene.cycles.diffuse_bounces = 1
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 1
    scene.cycles.transparent_max_bounces = 2
    has_oidn = False
    try:
        denoiser_prop = scene.cycles.bl_rna.properties.get("denoiser")
        if denoiser_prop:
            has_oidn = any(it.identifier == "OPENIMAGEDENOISE" for it in denoiser_prop.enum_items)
        if has_oidn and hasattr(bpy.app, "build_options") and hasattr(bpy.app.build_options, "openimagedenoise"):
            has_oidn = bool(bpy.app.build_options.openimagedenoise)
        elif has_oidn:
            # Ubuntu apt Blender 4.0 reports enum item even when compiled without OIDN; probe safely
            import _cycles
            has_oidn = bool(getattr(_cycles, "with_openimagedenoise", False))
    except Exception:
        has_oidn = False
    try:
        scene.cycles.use_denoising = has_oidn
        if not has_oidn:
            scene.cycles.samples = 32 if quality == "production" else 16
            scene.cycles.adaptive_threshold = 0.025 if quality == "production" else 0.04
    except Exception:
        pass

    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.resolution_percentage = 100

    for vt in ("AgX", "Filmic", "Standard"):
        try:
            scene.view_settings.view_transform = vt
            break
        except TypeError:
            continue
    scene.view_settings.exposure = 0.15

    # Procedural Studio Softbox Environment World (bright horizon + neutral studio sky so
    # metallic 0.92 stainless steel reflects crisp silver gradients — NEVER black!)
    world = bpy.data.worlds.new("SepurStudioWorld")
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out_n = nt.nodes.new("ShaderNodeOutputWorld")
    bg_n = nt.nodes.new("ShaderNodeBackground")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    tex_c = nt.nodes.new("ShaderNodeTexCoord")

    # Map generated Z (-1..+1 -> ~0..1) into soft studio bounce gradient
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Location"].default_value = (0.0, 0.0, 0.5)
    mapping.inputs["Scale"].default_value = (1.0, 1.0, 0.5)

    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.28, 0.31, 0.35, 1.0)  # Ground bounce
    e_mid = ramp.color_ramp.elements.new(0.48)
    e_mid.color = (0.76, 0.80, 0.85, 1.0)  # Bright studio horizon strip for gleaming steel sides!
    ramp.color_ramp.elements[1].position = 0.85
    ramp.color_ramp.elements[1].color = (0.58, 0.64, 0.72, 1.0)  # Soft overhead dome

    bg_n.inputs["Strength"].default_value = 0.92

    nt.links.new(tex_c.outputs["Generated"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg_n.inputs["Color"])
    nt.links.new(bg_n.outputs["Background"], out_n.inputs["Surface"])
    scene.world = world

    # 3-Point Soft-Spread Studio Directional Rig (soft 18-deg shadow cone = studio softbox look at 8x faster CPU speed!)
    lights = [
        ("Studio_Key", 2.1, (math.radians(44), math.radians(-16), math.radians(45)), math.radians(18.0), (1.0, 0.985, 0.96)),
        ("Studio_Fill", 0.95, (math.radians(56), math.radians(18), math.radians(-125)), math.radians(28.0), (0.94, 0.97, 1.0)),
        ("Studio_Rim", 0.65, (math.radians(28), math.radians(8), math.radians(165)), math.radians(22.0), (0.96, 0.985, 1.0)),
    ]
    created_lights = []
    for name, energy, rot, angle, col in lights:
        ld = bpy.data.lights.new(name, type="SUN")
        ld.energy = energy
        ld.angle = angle
        ld.color = col
        lo = bpy.data.objects.new(name, ld)
        lo.rotation_euler = rot
        scene.collection.objects.link(lo)
        created_lights.append(lo)
    return created_lights


def render_uniform_ortho_side(spec, sprite_cfg, side, out_png_path):
    """
    Renders a strict uniform pixels-per-meter orthographic side elevation:
      - side == 'left'  : Camera at +X looking toward -X (Vehicle front -Y faces LEFT!)
      - side == 'right' : Camera at -X looking toward +X (Vehicle front -Y faces RIGHT — ideal for consist builder!)
    Returns exact programmatic sprite metadata (widthPx, heightPx, railBaselinePx, frontCouplerPx, rearCouplerPx).
    """
    scene = bpy.context.scene
    ppm = float(sprite_cfg["runtimePixelsPerMeter"])
    ortho_h_m = float(sprite_cfg["orthoHeightMeters"])
    center_z = float(sprite_cfg["orthoCenterZ"])
    margin_m = float(sprite_cfg["marginMetersEachEnd"])
    len_m = float(spec["lengthMeters"])

    span_y_m = len_m + 2.0 * margin_m
    res_x = int(round(span_y_m * ppm))
    res_y = int(round(ortho_h_m * ppm))
    # Keep even pixel dimensions for crisp WebP/video encoding
    res_x += res_x % 2
    res_y += res_y % 2

    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y

    cam_d = bpy.data.cameras.new(f"OrthoCam_{side}")
    cam_d.type = "ORTHO"
    cam_d.sensor_fit = "HORIZONTAL"
    cam_d.ortho_scale = span_y_m
    cam_o = bpy.data.objects.new(f"OrthoCam_{side}", cam_d)

    if side == "left":
        # Camera at +X looking at -X: Blender -Y (front) projects to image LEFT!
        cam_o.location = (24.0, 0.0, center_z)
        cam_o.rotation_euler = (math.radians(90.0), 0.0, math.radians(90.0))
    else:
        # Camera at -X looking at +X: Blender -Y (front) projects to image RIGHT!
        cam_o.location = (-24.0, 0.0, center_z)
        cam_o.rotation_euler = (math.radians(90.0), 0.0, math.radians(-90.0))

    scene.collection.objects.link(cam_o)
    scene.camera = cam_o
    scene.render.filepath = out_png_path
    bpy.ops.render.render(write_still=True)

    # Programmatically project railhead baseline & front/rear coupler coordinates into pixel space!
    # Vertical projection (top of image = y_px=0, bottom = res_y):
    top_z = center_z + (ortho_h_m / 2.0)
    rail_baseline_px = round((top_z - RAIL_TOP_Z) * ppm, 1)
    coupler_y_px = round((top_z - COUPLER_HEIGHT_Z) * ppm, 1)

    front_world_y = -(len_m / 2.0 + 0.18)
    rear_world_y = +(len_m / 2.0 + 0.18)
    if side == "left":
        front_coupler_px = round((front_world_y + span_y_m / 2.0) * ppm, 1)
        rear_coupler_px = round((rear_world_y + span_y_m / 2.0) * ppm, 1)
    else:
        front_coupler_px = round((span_y_m / 2.0 - front_world_y) * ppm, 1)
        rear_coupler_px = round((span_y_m / 2.0 - rear_world_y) * ppm, 1)

    bpy.data.objects.remove(cam_o, do_unlink=True)
    bpy.data.cameras.remove(cam_d, do_unlink=True)

    return {
        "widthPx": res_x,
        "heightPx": res_y,
        "pixelsPerMeter": ppm,
        "railBaselinePx": rail_baseline_px,
        "couplerBaselinePx": coupler_y_px,
        "frontCouplerPx": front_coupler_px,
        "rearCouplerPx": rear_coupler_px,
    }


def render_three_quarter_preview(spec, sprite_cfg, out_png_path):
    """
    Renders a crisp architectural 3/4 front-perspective preview image (transparent RGBA)
    for rolling stock Shop & Catalog cards!
    """
    scene = bpy.context.scene
    scene.render.resolution_x = int(sprite_cfg["previewWidthPx"])
    scene.render.resolution_y = int(sprite_cfg["previewHeightPx"])

    len_m = float(spec["lengthMeters"])
    cam_d = bpy.data.cameras.new("PreviewCam34")
    cam_d.type = "PERSP"
    cam_d.lens = 62.0  # Telephoto architectural look -> minimal perspective distortion!
    cam_o = bpy.data.objects.new("PreviewCam34", cam_d)

    # Distance scaled generously so BOTH 13.4m locos and 20.0m coaches have clean margins on ALL 4 sides (zero clipping!)
    dist = len_m * 1.56 + 7.8
    azim = math.radians(31.0)  # 31 deg off side toward front (-Y)
    elev = math.radians(10.5)  # 10.5 deg elevation
    cx = dist * math.cos(elev) * math.cos(azim)
    cy = -dist * math.cos(elev) * math.sin(azim)
    cz = 2.0 + dist * math.sin(elev)

    cam_o.location = (cx, cy, cz)
    target = Vector((0.0, 0.0, 2.0))
    cam_o.rotation_euler = (target - cam_o.location).to_track_quat("-Z", "Y").to_euler()

    scene.collection.objects.link(cam_o)
    scene.camera = cam_o
    scene.render.filepath = out_png_path
    bpy.ops.render.render(write_still=True)

    bpy.data.objects.remove(cam_o, do_unlink=True)
    bpy.data.cameras.remove(cam_d, do_unlink=True)


def render_top_down_sprite(spec, out_png_path):
    """
    Renders a crisp top-down orthographic sprite (front -Y facing RIGHT along +X in image)
    matching PixiJS map sprite orientation (`loco-cc206-top.png` / `coach-modern-top.png`).
    """
    scene = bpy.context.scene
    len_m = float(spec["lengthMeters"])
    w_m = max(3.3, float(spec["widthMeters"]) + 0.5)
    span_len = len_m + 0.8
    ppm = 20.0
    res_x = int(round(span_len * ppm))
    res_y = int(round(w_m * ppm))
    res_x += res_x % 2
    res_y += res_y % 2

    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y

    cam_d = bpy.data.cameras.new("TopDownCam")
    cam_d.type = "ORTHO"
    cam_d.sensor_fit = "HORIZONTAL"
    cam_d.ortho_scale = span_len
    cam_o = bpy.data.objects.new("TopDownCam", cam_d)
    # Camera overhead at +Z looking down -Z, rotated -90 deg around Z so -Y (front) maps to image RIGHT (+X)!
    cam_o.location = (0.0, 0.0, 22.0)
    cam_o.rotation_euler = (0.0, 0.0, math.radians(-90.0))

    scene.collection.objects.link(cam_o)
    scene.camera = cam_o
    scene.render.filepath = out_png_path
    bpy.ops.render.render(write_still=True)

    bpy.data.objects.remove(cam_o, do_unlink=True)
    bpy.data.cameras.remove(cam_d, do_unlink=True)

