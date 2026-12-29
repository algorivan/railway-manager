"""
Physically Based Material Library (glTF 2.0 Metallic-Roughness + Packed ORM + Normal Map +
Translucent Reflective Tinted Cabin Glass + Variant-Accurate Interior Palettes).
Converts sRGB hex presets accurately to linear RGB for Blender Principled BSDF (Blender 4.2+ safe).
"""

import json
import os
import bpy
import numpy as np


def _srgb_to_linear_channel(c):
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear_rgba(hex_str, alpha=1.0):
    s = hex_str.lstrip("#")
    r = _srgb_to_linear_channel(int(s[0:2], 16) / 255.0)
    g = _srgb_to_linear_channel(int(s[2:4], 16) / 255.0)
    b = _srgb_to_linear_channel(int(s[4:6], 16) / 255.0)
    return (r, g, b, alpha)


def load_material_presets(config_dir):
    with open(os.path.join(config_dir, "materials.json"), "r", encoding="utf-8") as f:
        return json.load(f)["presets"]


def _pack_image_from_rgb(name, rgb_arr, colorspace="sRGB"):
    h, w, _ = rgb_arr.shape
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[:, :, :3] = rgb_arr
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=False)
    img.colorspace_settings.name = colorspace
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    return img


def make_solid_material(name, preset, base_hex_override=None, alpha_override=None):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    alpha = float(alpha_override if alpha_override is not None else preset.get("alpha", 1.0))
    if bsdf:
        hex_col = base_hex_override or preset.get("baseColor", "#808080")
        bsdf.inputs["Base Color"].default_value = hex_to_linear_rgba(hex_col, 1.0)
        bsdf.inputs["Metallic"].default_value = float(preset.get("metalness", 0.0))
        bsdf.inputs["Roughness"].default_value = float(preset.get("roughness", 0.5))
        if "Alpha" in bsdf.inputs:
            bsdf.inputs["Alpha"].default_value = alpha
        coat = float(preset.get("coatWeight", 0.0))
        if "Coat Weight" in bsdf.inputs and coat > 0.0:
            bsdf.inputs["Coat Weight"].default_value = coat
            bsdf.inputs["Coat Roughness"].default_value = float(preset.get("coatRoughness", 0.12))
        aniso = float(preset.get("anisotropy", 0.0))
        if "Anisotropic" in bsdf.inputs and aniso > 0.0:
            bsdf.inputs["Anisotropic"].default_value = aniso
        if preset.get("emissionColor") and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = hex_to_linear_rgba(preset["emissionColor"])
            bsdf.inputs["Emission Strength"].default_value = float(preset.get("emissionStrength", 1.0))
    if alpha < 0.99:
        # Blender 4.2 glTF 2.0 alpha BLEND compatibility
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
        if hasattr(mat, "shadow_method"):
            mat.shadow_method = "NONE"
        mat.use_backface_culling = False
    return mat


def _link_occlusion(nt, socket):
    """The glTF exporter reads ambient occlusion from this specially named group."""
    group = bpy.data.node_groups.get("glTF Material Output")
    if group is None:
        group = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        group.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    node = nt.nodes.new("ShaderNodeGroup")
    node.node_tree = group
    nt.links.new(socket, node.inputs["Occlusion"])


def make_pbr_livery_material(spec, livery_maps, preset, include_normal=True):
    """
    Constructs a glTF-2.0-standard PBR material with:
      - BaseColor (sRGB)
      - Packed ORM (Non-Color -> SeparateColor -> G:Roughness, B:Metallic)
      - Optional Normal Map (Non-Color -> NormalMap -> Normal)
    """
    vid = spec["id"]
    img_col = _pack_image_from_rgb(f"T_{vid}_BaseColor", livery_maps["base_color"], "sRGB")
    img_orm = _pack_image_from_rgb(f"T_{vid}_ORM", livery_maps["orm"], "Non-Color")

    mat = bpy.data.materials.new(name=f"M_{vid}_Livery")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf:
        tex_col = nt.nodes.new("ShaderNodeTexImage")
        tex_col.image = img_col
        nt.links.new(tex_col.outputs["Color"], bsdf.inputs["Base Color"])

        tex_orm = nt.nodes.new("ShaderNodeTexImage")
        tex_orm.image = img_orm
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(tex_orm.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
        nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

        _link_occlusion(nt, sep.outputs["Red"])

        if include_normal and livery_maps.get("normal") is not None:
            img_norm = _pack_image_from_rgb(f"T_{vid}_Normal", livery_maps["normal"], "Non-Color")
            tex_norm = nt.nodes.new("ShaderNodeTexImage")
            tex_norm.image = img_norm
            nmap = nt.nodes.new("ShaderNodeNormalMap")
            nmap.inputs["Strength"].default_value = float(livery_maps.get("normal_strength", 0.55))
            nt.links.new(tex_norm.outputs["Color"], nmap.inputs["Color"])
            nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

        coat = float(preset.get("coatWeight", 0.2))
        if "Coat Weight" in bsdf.inputs and coat > 0.0:
            bsdf.inputs["Coat Weight"].default_value = coat
            bsdf.inputs["Coat Roughness"].default_value = float(preset.get("coatRoughness", 0.16))
        aniso = float(preset.get("anisotropy", 0.0))
        if "Anisotropic" in bsdf.inputs and aniso > 0.0:
            bsdf.inputs["Anisotropic"].default_value = aniso

    return mat


# First match wins; styles without a match use the classic blue cloth
SEAT_COLORS = (
    ("navy", "navy"),
    ("teal", "teal"),
    ("luxury", "cream"),
    ("maroon_ng", "burgundy"),
    ("maroon", "maroon"),
    ("dining_classic", "maroon"),
    ("dining_plus", "maroon"),
    ("tan", "tan"),
    ("dark", "charcoal"),
    ("ssng", "charcoal"),
    ("loco", "charcoal"),
    ("mtt", "charcoal"),
    ("pbr", "charcoal"),
)


def has_interior(spec):
    """Vehicles with a hollow body, so their glass is see-through."""
    return bool(spec.get("plateNo")) or bool(spec.get("interiorStyle"))


def build_vehicle_materials(spec, livery_maps, presets, lod_level=0):
    """
    Returns a clean draw-call-budgeted PBR material palette tailored per vehicle generation,
    including semi-transparent reflective tinted glass for LOD0/LOD1 so interior seats,
    tables, warm lamps, medical beds, or tool chests remain faintly visible in side & 3/4 views!
    """
    pal = spec["palette"]
    body_preset = presets[spec.get("materialPreset", "painted_mild_steel")]
    use_translucent_glass = has_interior(spec) and lod_level <= 1
    glass_preset = presets["cabin_glass_translucent"] if use_translucent_glass else presets["dark_window_glass"]

    mats = {
        "livery": make_pbr_livery_material(spec, livery_maps, body_preset, include_normal=(lod_level <= 1)),
        "roof": make_solid_material(f"M_{spec['id']}_Roof", presets["roof_hvac_housing"], pal.get("roof")),
        "underframe": make_solid_material("M_Underframe", presets["bogie_painted_steel"], pal.get("underframe")),
        "mech_steel": make_solid_material("M_MechSteel", presets["exposed_mechanical_steel"]),
        "wheel": make_solid_material("M_WheelSteel", presets["wheel_tread"]),
        "rubber": make_solid_material("M_RubberSeal", presets["rubber_window_seal"]),
        "grille": make_solid_material("M_VentGrille", presets["ventilation_grille"], pal.get("grille")),
        "glass": make_solid_material("CabinGlass", glass_preset, pal.get("glass")),
        "glass_opaque": make_solid_material("CabinGlassOpaque", presets["dark_window_glass"], pal.get("glass")),
        "headlight": make_solid_material("HeadlightLED", presets["headlight_led"]),
        "marker_red": make_solid_material("MarkerRed", presets["marker_red"]),
        "marker_green": make_solid_material("MarkerGreen", presets["marker_green"]),
        "marker_amber": make_solid_material("MarkerAmber", presets["marker_amber"]),
        "gangway": make_solid_material(
            "M_Gangway",
            presets["gangway_modern"] if spec.get("gangwayStyle") == "modern_pleated" else presets["gangway_classic"],
        ),
        # Interior & special-purpose shared materials
        "int_floor": make_solid_material("M_IntFloor", presets["interior_floor"]),
        "int_wall": make_solid_material("M_IntWall", presets["interior_wall"]),
        "int_vestibule": make_solid_material("M_IntVestibule", presets["interior_vestibule"]),
        "int_wood": make_solid_material("M_IntWood", presets["interior_wood"]),
        "int_lamp": make_solid_material("M_IntWarmLamp", presets["interior_warm_lamp"]),
        "int_cabin_light": make_solid_material(
            "M_IntCabinLight",
            {"baseColor": "#FFF9EB", "metalness": 0.0, "roughness": 0.2, "emissionColor": "#FFF4DC", "emissionStrength": 4.2},
        ),
        "int_headrest_cream": make_solid_material("M_IntHeadrestCream", presets["interior_headrest_cream"]),
        "int_headrest_orange": make_solid_material("M_IntHeadrestOrange", presets["interior_headrest_orange"]),
        "safety_yellow": make_solid_material("M_SafetyYellow", presets["safety_yellow"]),
        "safety_navy": make_solid_material("M_SafetyNavy", presets["safety_navy"]),
        "amber_beacon": make_solid_material("M_AmberBeacon", presets["amber_beacon"]),
        "work_gray": make_solid_material("M_WorkGray", presets["work_hydraulic_gray"]),
    }

    # Variant-specific seat upholstery material
    istyle = spec.get("interiorStyle") or ""
    seat = next((color for key, color in SEAT_COLORS if key in istyle), "blue")
    mats["int_seat"] = make_solid_material(f"M_IntSeat{seat.title()}", presets[f"interior_seat_{seat}"])
    if "teal" in istyle:
        mats["int_headrest_cream"] = make_solid_material("M_IntHeadrestGrey", presets["interior_seat_grey"])
    if istyle in ("eco_tan_106", "exec_teal_curtain"):
        mats["int_curtain"] = make_solid_material("M_IntCurtainBlue", presets["interior_curtain_blue"])
    if istyle == "luxury_suite":
        mats["int_suite"] = make_solid_material("M_IntSuite", presets["interior_suite_tan"])
        mats["int_wood_dark"] = make_solid_material("M_IntWoodDark", presets["interior_wood_dark"])

    # Door paint & rescue/medical accents
    if pal.get("door"):
        door_preset = body_preset if spec.get("materialPreset", "").endswith("stainless_steel") and pal["door"].upper() in ("#CDD3D8", "#CCD2D7", "#CBD1D6", "#9FA6AC", "#B4BCC3") else presets["painted_mild_steel"]
        mats["door_paint"] = make_solid_material(f"M_{spec['id']}_Door", door_preset, pal["door"])
    else:
        mats["door_paint"] = mats["mech_steel"]

    if spec["kind"] in ("loco", "special"):
        mats["pilot_red"] = make_solid_material("M_PilotRed", presets["pilot_red"], pal.get("pilot", "#BC2926"))
        mats["int_tool_red"] = make_solid_material("M_IntToolRed", presets["interior_tool_red"])
        mats["int_med_white"] = make_solid_material("M_IntMedWhite", presets["interior_medical_white"])

    if spec["id"] == "BB304":
        mats["heritage_green"] = make_solid_material("M_HeritageGreen", presets["heritage_green"])

    if spec.get("emuStyle"):
        mats["cab_accent"] = make_solid_material(
            f"M_{spec['id']}_CabAccent",
            {"metalness": 0.10, "roughness": 0.30, "coatWeight": 0.25},
            pal.get("primary", "#C82333"),
        )
        mats["cab_secondary"] = make_solid_material(
            f"M_{spec['id']}_CabSecondary",
            {"metalness": 0.08, "roughness": 0.32, "coatWeight": 0.22},
            pal.get("secondary", "#FACC15"),
        )
        mats["cab_body"] = make_solid_material(
            f"M_{spec['id']}_CabBody",
            {
                "metalness": 0.82 if spec.get("materialPreset", "").endswith("stainless_steel") else 0.08,
                "roughness": 0.30 if spec.get("materialPreset", "").endswith("stainless_steel") else 0.28,
                "coatWeight": 0.30,
            },
            pal.get("body", "#D6DCE2"),
        )
        mats["cab_mask"] = make_solid_material(
            f"M_{spec['id']}_CabMask",
            {"metalness": 0.14, "roughness": 0.24, "coatWeight": 0.32},
            pal.get("cabMask", "#1A222C"),
        )
        mats["led_amber"] = make_solid_material(
            "M_KrlLedAmber",
            {"baseColor": "#F59E0B", "metalness": 0.0, "roughness": 0.25, "emissionColor": "#FB923C", "emissionStrength": 2.4},
        )
    if spec["kind"] == "wagon":
        mats["container_blue"] = make_solid_material("M_ContainerBlue", presets["container_blue"], pal.get("primary"))
        mats["container_orange"] = make_solid_material("M_ContainerOrange", presets["container_orange"], pal.get("secondary"))
        mats["tanker_white"] = make_solid_material("M_TankerWhite", presets["tanker_white"], pal.get("body"))
        mats["coal_bulk"] = make_solid_material("M_CoalBulk", presets["coal_bulk"])
        mats["hazard_red"] = make_solid_material("M_HazardRed", presets["hazard_red"], pal.get("primary"))
    if pal.get("bronze"):
        mats["accent_metal"] = make_solid_material(
            "M_LuxuryBronze",
            {"metalness": 0.72, "roughness": 0.30, "coatWeight": 0.25},
            pal["bronze"],
        )
    else:
        mats["accent_metal"] = mats["mech_steel"]
    return mats
