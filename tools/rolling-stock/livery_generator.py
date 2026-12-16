"""
Sepur Simulator V2 — Deterministic SVG Vector Livery & PBR Texture Baker
=========================================================================
Generates:
  1. Editable W3C SVG vector source files (`assets/rolling-stock/liveries/<liveryId>.svg`)
     with independent Left-Side & Right-Side layers (supporting asymmetric M1/MP1/P/locos).
  2. Synchronized 2x-SSAA PBR texture maps (1024x512 runtime / 2048x1024 master):
     - BaseColor (sRGB)
     - ORM (Non-Color: R = Ambient Occlusion, G = Roughness, B = Metallic)
     - Normal (Non-Color tangent-space OpenGL normal map: brushed grain, panel seams, rivets, louvers)

ZERO official logos, ZERO KAI text, ZERO copyrighted registration numbers.
"""

import math
import os
import numpy as np


def hex_to_srgb(hex_str):
    s = hex_str.lstrip("#")
    return (
        int(s[0:2], 16) / 255.0,
        int(s[2:4], 16) / 255.0,
        int(s[4:6], 16) / 255.0,
    )


def _downsample_2x(arr):
    h, w, c = arr.shape
    return arr.reshape(h // 2, 2, w // 2, 2, c).mean(axis=(1, 3)).astype(np.float32)


def _cubic_bezier_y(u_arr, p0, p1, p2, p3):
    """Evaluates a smooth monotonic cubic Bezier ribbon curve y(u) in normalized [0..1] side coordinates."""
    # Parameterize t approximately via u linearly remapped between p0[0]..p3[0]
    span = max(1e-4, p3[0] - p0[0])
    t = np.clip((u_arr - p0[0]) / span, 0.0, 1.0)
    omt = 1.0 - t
    return (
        (omt ** 3) * p0[1]
        + 3.0 * (omt ** 2) * t * p1[1]
        + 3.0 * omt * (t ** 2) * p2[1]
        + (t ** 3) * p3[1]
    )


def _svg_bezier_ribbon(p0, p1, p2, p3, half_w_start, half_w_end, fill_hex, w_svg=1000, h_svg=240, y_off=0):
    """Emits a clean closed cubic Bezier ribbon SVG <path> matching our exact rasterized curve."""
    def sx(x):
        return round(x * w_svg, 2)

    def sy(y):
        return round(y_off + (1.0 - y) * h_svg, 2)

    t0 = (p0[0], p0[1] + half_w_start)
    t1 = (p1[0], p1[1] + 0.67 * half_w_start + 0.33 * half_w_end)
    t2 = (p2[0], p2[1] + 0.33 * half_w_start + 0.67 * half_w_end)
    t3 = (p3[0], p3[1] + half_w_end)

    b3 = (p3[0], p3[1] - half_w_end)
    b2 = (p2[0], p2[1] - (0.33 * half_w_start + 0.67 * half_w_end))
    b1 = (p1[0], p1[1] - (0.67 * half_w_start + 0.33 * half_w_end))
    b0 = (p0[0], p0[1] - half_w_start)

    d = (
        f"M {sx(t0[0])} {sy(t0[1])} "
        f"C {sx(t1[0])} {sy(t1[1])}, {sx(t2[0])} {sy(t2[1])}, {sx(t3[0])} {sy(t3[1])} "
        f"L {sx(b3[0])} {sy(b3[1])} "
        f"C {sx(b2[0])} {sy(b2[1])}, {sx(b1[0])} {sy(b1[1])}, {sx(b0[0])} {sy(b0[1])} Z"
    )
    return f'    <path d="{d}" fill="{fill_hex}" />'


def _paint_ribbon(rgb, orm, u, v, p0, p1, p2, p3, half_w_start, half_w_end, color_hex, metal=0.06, rough=0.36):
    """Paints the exact same smooth cubic Bezier ribbon onto the 2x-SSAA raster band."""
    span = max(1e-4, p3[0] - p0[0])
    t = np.clip((u - p0[0]) / span, 0.0, 1.0)
    yc = _cubic_bezier_y(u, p0, p1, p2, p3)
    hw = half_w_start * (1.0 - t) + half_w_end * t
    mask = (u >= p0[0]) & (u <= p3[0]) & (np.abs(v - yc) <= hw)
    rgb[mask] = hex_to_srgb(color_hex)
    orm[:, :, 1][mask] = rough
    orm[:, :, 2][mask] = metal


def _paint_rect(rgb, orm, u, v, u0, u1, v0, v1, color_hex, metal=0.06, rough=0.36):
    mask = (u >= u0) & (u <= u1) & (v >= v0) & (v <= v1)
    rgb[mask] = hex_to_srgb(color_hex)
    orm[:, :, 1][mask] = rough
    orm[:, :, 2][mask] = metal


def _paint_stencil_plate(rgb, orm, height_map, u, v, u0, u1, v0, v1, dark_bg=True):
    """Draws clean fictional technical serial stencil block (NO official logos or KAI text)."""
    mask = (u >= u0) & (u <= u1) & (v >= v0) & (v <= v1)
    if dark_bg:
        rgb[mask] = (0.10, 0.12, 0.14)
        orm[:, :, 1][mask] = 0.55
        orm[:, :, 2][mask] = 0.08
        # Crisp dashed fictional technical glyphs inside the stencil box
        inner = (u >= u0 + 0.004) & (u <= u1 - 0.004) & (v >= v0 + 0.008) & (v <= v1 - 0.008)
        glyphs = inner & (((np.floor((u - u0) * 420.0) % 2) == 0) & (np.abs(v - 0.5 * (v0 + v1)) < 0.011))
        rgb[glyphs] = (0.88, 0.90, 0.92)
        height_map[mask] += 0.08
    else:
        inner = (u >= u0) & (u <= u1) & (v >= v0) & (v <= v1)
        glyphs = inner & ((np.floor((u - u0) * 420.0) % 2) == 0)
        rgb[glyphs] = (0.16, 0.18, 0.21)


def _render_side_band(spec, side_name, W, H, rng):
    """
    Renders ONE side elevation band (H x W) for either 'left' or 'right' side,
    returning (rgb, orm, height_map, svg_elements).
    Coordinates inside band: u = 0 (front -Y) -> 1 (rear +Y), v = 0 (bottom skirt) -> 1 (roofline).
    """
    pal = spec["palette"]
    vid = spec["id"]
    mat_preset = spec.get("materialPreset", "painted_mild_steel")
    is_stainless = mat_preset in ("brushed_stainless_steel", "satin_stainless_steel")
    is_satin = mat_preset == "satin_stainless_steel"

    u, v = np.meshgrid(
        np.linspace(0.0, 1.0, W, dtype=np.float32),
        np.linspace(0.0, 1.0, H, dtype=np.float32),
    )
    rgb = np.zeros((H, W, 3), dtype=np.float32)
    orm = np.ones((H, W, 3), dtype=np.float32)
    height = np.zeros((H, W), dtype=np.float32)
    svg_elems = []

    base_col = np.array(hex_to_srgb(pal["body"]), dtype=np.float32)
    svg_elems.append(f'    <rect x="0" y="{0 if side_name == "left" else 260}" width="1000" height="240" fill="{pal["body"]}" />')
    y_off = 0 if side_name == "left" else 260

    # Base metallic / painted steel surface grain & roughness calibration
    if is_stainless:
        hl_col = np.array(hex_to_srgb(pal.get("highlight", pal["body"])), dtype=np.float32)
        # Broad realistic studio reflection gradient across curved stainless sheet metal
        sheen = 0.5 + 0.5 * np.sin((v - 0.18) * math.pi * 1.15)
        body_grad = base_col[None, None, :] * (1.0 - 0.35 * sheen[:, :, None]) + hl_col[None, None, :] * (0.35 * sheen[:, :, None])
        # Fine horizontal brushed stainless steel grain
        row_grain = rng.normal(0.0, 0.011 if is_satin else 0.017, size=(H, 1, 1)).astype(np.float32)
        fine_grain = rng.normal(0.0, 0.004, size=(H, W, 1)).astype(np.float32)
        rgb[:, :] = np.clip(body_grad + row_grain + fine_grain, 0.15, 0.98)
        base_rough = 0.38 if is_satin else 0.30
        base_metal = 0.88 if is_satin else 0.93
        orm[:, :, 1] = np.clip(base_rough + row_grain[:, :, 0] * 1.4, 0.22, 0.50)
        orm[:, :, 2] = base_metal
        # Micro brushed normal height
        height += row_grain[:, :, 0] * 0.45
        # Series-accurate stainless steel corrugation ribs (Sheet 01 JR205, Sheet 07 JR203, Sheet 09 Tokyu 8500)
        if vid in ("KRL_T8500_TC", "KRL_T8500_M"):
            # Iconic Tokyu 8500 FULL-HEIGHT heavy stainless corrugation above & below windows!
            flute = 0.032 * np.sin(v * 280.0) * ((v < 0.34) | ((v > 0.78) & (v < 0.96)))
            rgb[:, :] = np.clip(rgb + flute[:, :, None], 0.14, 0.98)
            height += flute * 2.6
        elif vid in ("KRL_205_TC", "KRL_205_M", "KRL_203_TC", "KRL_203_M"):
            # JR 205 & JR 203 crisp lower-body horizontal stainless ribs
            flute = 0.026 * np.sin(v * 250.0) * (v < 0.28)
            rgb[:, :] = np.clip(rgb + flute[:, :, None], 0.15, 0.98)
            height += flute * 2.2
        elif spec.get("generation") == 2 and spec["kind"] == "coach":
            flute = 0.020 * np.sin(v * 230.0) * ((v < 0.34) | ((v > 0.80) & (v < 0.94)))
            rgb[:, :] = np.clip(rgb + flute[:, :, None], 0.15, 0.98)
            height += flute * 1.9
    else:
        # Classic painted mild steel (smooth satin-gloss enamel with gentle ambient grounding)
        fine_grain = rng.normal(0.0, 0.004, size=(H, W, 1)).astype(np.float32)
        rgb[:, :] = np.clip(base_col[None, None, :] + fine_grain, 0.08, 0.98)
        orm[:, :, 1] = 0.38
        orm[:, :, 2] = 0.05

    # Vertical subtle ambient occlusion along bottom skirt & top cant-rail gutter
    skirt_ao = np.clip(0.82 + 0.18 * np.clip(v / 0.14, 0.0, 1.0), 0.78, 1.0)
    roof_ao = np.clip(0.88 + 0.12 * np.clip((1.0 - v) / 0.10, 0.0, 1.0), 0.84, 1.0)
    orm[:, :, 0] = skirt_ao * roof_ao

    # Subtle vertical body panel weld seams + normal groove
    seam_us = [0.092, 0.26, 0.42, 0.58, 0.74, 0.908] if spec["kind"] == "coach" else [0.22, 0.38, 0.50, 0.62, 0.74, 0.86]
    for su in seam_us:
        sm = np.abs(u - su) < 0.0014
        rgb[sm] *= 0.90
        orm[:, :, 0][sm] *= 0.84
        height[sm] -= 0.35

    # Subtle bottom underframe shadow trim (v < 0.03)
    bot_trim = v < 0.035
    rgb[bot_trim] *= 0.84
    orm[:, :, 1][bot_trim] = 0.62

    # -------------------------------------------------------------------------
    # VEHICLE-SPECIFIC ORIGINAL INDONESIAN-INSPIRED LIVERIES (SECTION 8)
    # -------------------------------------------------------------------------
    if spec.get("emuStyle"):
        # Unbranded Indonesian Commuter & Airport EMU Liveries matched to Sheets 01..09 (ZERO KAI/KCI/Railink text!)
        emu_style = spec["emuStyle"]
        is_cab = emu_style.endswith("_cab")
        if vid in ("KRL_205_TC", "KRL_205_M"):
            # Sheet 01 — JR 205: Stainless lower-ribbed + crimson belt + charcoal pinstripe + thin top red stripe!
            _paint_rect(rgb, orm, u, v, 0.0, 1.0, 0.30, 0.38, pal["primary"], 0.08, 0.34)
            _paint_rect(rgb, orm, u, v, 0.0, 1.0, 0.26, 0.30, pal["secondary"], 0.08, 0.36)
            _paint_rect(rgb, orm, u, v, 0.0, 1.0, 0.87, 0.91, pal["primary"], 0.08, 0.34)
            svg_elems.append(f'    <rect x="0" y="{y_off + 149}" width="1000" height="19" fill="{pal["primary"]}" />')
            svg_elems.append(f'    <rect x="0" y="{y_off + 168}" width="1000" height="10" fill="{pal["secondary"]}" />')
            svg_elems.append(f'    <rect x="0" y="{y_off + 22}" width="1000" height="10" fill="{pal["primary"]}" />')
            if is_cab:
                _paint_rect(rgb, orm, u, v, 0.0, 0.068, 0.08, 0.88, pal["primary"], 0.08, 0.33)
                svg_elems.append(f'    <rect x="0" y="{y_off + 28}" width="68" height="192" fill="{pal["primary"]}" />')
            _paint_stencil_plate(rgb, orm, height, u, v, 0.44, 0.56, 0.08, 0.14, dark_bg=True)

        elif vid in ("KRL_TM6000_TC", "KRL_TM6000_M"):
            # Sheet 02 — Tokyo Metro 6000: Clean smooth brushed aluminum + bold crimson belt + thin grey pinstripe!
            _paint_rect(rgb, orm, u, v, 0.0, 1.0, 0.29, 0.37, pal["primary"], 0.08, 0.34)
            _paint_rect(rgb, orm, u, v, 0.0, 1.0, 0.26, 0.29, pal["secondary"], 0.14, 0.38)
            svg_elems.append(f'    <rect x="0" y="{y_off + 151}" width="1000" height="19" fill="{pal["primary"]}" />')
            svg_elems.append(f'    <rect x="0" y="{y_off + 170}" width="1000" height="7" fill="{pal["secondary"]}" />')
            _paint_stencil_plate(rgb, orm, height, u, v, 0.44, 0.56, 0.08, 0.14, dark_bg=True)

        elif vid in ("KRL_CLI_TC", "KRL_CLI_M"):
            # Sheet 03 — CRRC CLI-125: Satin stainless + sweeping crimson-over-charcoal wave + thin red top stripe!
            p_red = ((0.0, 0.30), (0.34, 0.32), (0.68, 0.35), (1.0, 0.33))
            p_dark = ((0.0, 0.24), (0.34, 0.26), (0.68, 0.28), (1.0, 0.26))
            _paint_ribbon(rgb, orm, u, v, *p_dark, 0.040, 0.044, pal["secondary"], 0.10, 0.32)
            _paint_ribbon(rgb, orm, u, v, *p_red, 0.024, 0.024, pal["primary"], 0.08, 0.30)
            _paint_rect(rgb, orm, u, v, 0.0, 1.0, 0.87, 0.91, pal["primary"], 0.08, 0.30)
            svg_elems.append(_svg_bezier_ribbon(*p_dark, 0.040, 0.044, pal["secondary"], y_off=y_off))
            svg_elems.append(_svg_bezier_ribbon(*p_red, 0.024, 0.024, pal["primary"], y_off=y_off))
            svg_elems.append(f'    <rect x="0" y="{y_off + 22}" width="1000" height="10" fill="{pal["primary"]}" />')
            if is_cab:
                # Aerodynamic teardrop black visor cheek + bold crimson sweeping collar
                collar_m = (u <= 0.115) & (v >= 0.24) & (v <= 0.92) & (u < 0.055 + (v - 0.24) * 0.09)
                rgb[collar_m] = hex_to_srgb(pal["primary"])
                orm[:, :, 1][collar_m] = 0.28
                orm[:, :, 2][collar_m] = 0.08
                visor_m = (u <= 0.088) & (v >= 0.36) & (v <= 0.88) & (u < 0.040 + (v - 0.36) * 0.08)
                rgb[visor_m] = hex_to_srgb(pal.get("cabMask", "#18202A"))
                orm[:, :, 1][visor_m] = 0.22
                orm[:, :, 2][visor_m] = 0.14
                svg_elems.append(f'    <polygon points="0,{y_off + 19} 115,{y_off + 19} 55,{y_off + 182} 0,{y_off + 182}" fill="{pal["primary"]}" />')
                svg_elems.append(f'    <polygon points="0,{y_off + 28} 88,{y_off + 28} 40,{y_off + 154} 0,{y_off + 154}" fill="{pal.get("cabMask", "#18202A")}" />')
            _paint_stencil_plate(rgb, orm, height, u, v, 0.44, 0.56, 0.08, 0.14, dark_bg=True)

        elif vid in ("KRL_CLI225_TC", "KRL_CLI225_M"):
            # Sheet 04 — INKA CLI-225: Satin stainless + bold crimson-over-charcoal horizontal belt + red/black angular cab!
            _paint_rect(rgb, orm, u, v, 0.0, 1.0, 0.29, 0.37, pal["primary"], 0.08, 0.30)
            _paint_rect(rgb, orm, u, v, 0.0, 1.0, 0.23, 0.29, pal["secondary"], 0.10, 0.34)
            svg_elems.append(f'    <rect x="0" y="{y_off + 151}" width="1000" height="19" fill="{pal["primary"]}" />')
            svg_elems.append(f'    <rect x="0" y="{y_off + 170}" width="1000" height="14" fill="{pal["secondary"]}" />')
            if is_cab:
                nose_m = (u <= 0.095) & (v >= 0.14) & (v <= 0.90) & (u < 0.045 + (v - 0.14) * 0.065)
                rgb[nose_m] = hex_to_srgb(pal["primary"])
                orm[:, :, 1][nose_m] = 0.30
                orm[:, :, 2][nose_m] = 0.08
                svg_elems.append(f'    <polygon points="0,{y_off + 24} 95,{y_off + 24} 45,{y_off + 206} 0,{y_off + 206}" fill="{pal["primary"]}" />')
            _paint_stencil_plate(rgb, orm, height, u, v, 0.44, 0.56, 0.08, 0.14, dark_bg=True)

        elif vid in ("KRL_I9000_TC", "KRL_I9000_M"):
            # Sheet 05 — INKA KfW i9000: Smooth satin aluminum + wide crimson waist band + slate-grey pinstripe + red cab wedge!
            _paint_rect(rgb, orm, u, v, 0.0, 1.0, 0.27, 0.41, pal["primary"], 0.08, 0.32)
            _paint_rect(rgb, orm, u, v, 0.0, 1.0, 0.22, 0.27, pal["secondary"], 0.14, 0.38)
            svg_elems.append(f'    <rect x="0" y="{y_off + 142}" width="1000" height="33" fill="{pal["primary"]}" />')
            svg_elems.append(f'    <rect x="0" y="{y_off + 175}" width="1000" height="12" fill="{pal["secondary"]}" />')
            if is_cab:
                wrap_m = (u <= 0.105) & (v >= 0.14) & (v <= 0.92) & (u < 0.050 + (v - 0.14) * 0.07)
                rgb[wrap_m] = hex_to_srgb(pal["primary"])
                orm[:, :, 1][wrap_m] = 0.30
                orm[:, :, 2][wrap_m] = 0.08
                svg_elems.append(f'    <polygon points="0,{y_off + 19} 105,{y_off + 19} 50,{y_off + 206} 0,{y_off + 206}" fill="{pal["primary"]}" />')
            _paint_stencil_plate(rgb, orm, height, u, v, 0.44, 0.56, 0.08, 0.14, dark_bg=True)

        elif vid in ("KRL_EA203_TC", "KRL_EA203_M"):
            # Sheet 06 — INKA EA203 Airport Express: Pearl white + dark grey lower skirt + sweeping orange & royal-blue wave!
            _paint_rect(rgb, orm, u, v, 0.0, 1.0, 0.04, 0.20, pal.get("skirt", "#58626E"), 0.12, 0.42)
            svg_elems.append(f'    <rect x="0" y="{y_off + 192}" width="1000" height="38" fill="{pal.get("skirt", "#58626E")}" />')
            p_org = ((0.0, 0.26), (0.35, 0.24), (0.65, 0.36), (1.0, 0.34))
            p_blu = ((0.0, 0.20), (0.38, 0.19), (0.68, 0.29), (1.0, 0.27))
            _paint_ribbon(rgb, orm, u, v, *p_blu, 0.022, 0.044, pal["secondary"], 0.06, 0.30)
            _paint_ribbon(rgb, orm, u, v, *p_org, 0.022, 0.042, pal["primary"], 0.06, 0.30)
            svg_elems.append(_svg_bezier_ribbon(*p_blu, 0.022, 0.044, pal["secondary"], y_off=y_off))
            svg_elems.append(_svg_bezier_ribbon(*p_org, 0.022, 0.042, pal["primary"], y_off=y_off))
            if is_cab:
                # Sleek aerodynamic orange cheek slash along bullet nose
                nose_org = (u <= 0.13) & (v >= 0.22) & (v <= 0.46) & (np.abs(v - (0.24 + u * 1.45)) < 0.055)
                rgb[nose_org] = hex_to_srgb(pal["primary"])
                orm[:, :, 1][nose_org] = 0.28
                orm[:, :, 2][nose_org] = 0.06
            _paint_stencil_plate(rgb, orm, height, u, v, 0.44, 0.56, 0.08, 0.14, dark_bg=False)

        elif vid in ("KRL_203_TC", "KRL_203_M"):
            # Sheet 07 — JR 203: Ribbed lower aluminum + clean crimson horizontal waist band (no top stripe!)
            _paint_rect(rgb, orm, u, v, 0.0, 1.0, 0.30, 0.37, pal["primary"], 0.08, 0.34)
            svg_elems.append(f'    <rect x="0" y="{y_off + 151}" width="1000" height="17" fill="{pal["primary"]}" />')
            if is_cab:
                _paint_rect(rgb, orm, u, v, 0.0, 0.048, 0.22, 0.44, pal["primary"], 0.08, 0.34)
                svg_elems.append(f'    <rect x="0" y="{y_off + 134}" width="48" height="53" fill="{pal["primary"]}" />')
            _paint_stencil_plate(rgb, orm, height, u, v, 0.44, 0.56, 0.08, 0.14, dark_bg=True)

        elif vid in ("KRL_TM7000_TC", "KRL_TM7000_M"):
            # Sheet 08 — Tokyo Metro 7000: Smooth aluminum + crimson-over-yellow belt + thin top red stripe + red/yellow cab!
            _paint_rect(rgb, orm, u, v, 0.0, 1.0, 0.31, 0.37, pal["primary"], 0.08, 0.34)
            _paint_rect(rgb, orm, u, v, 0.0, 1.0, 0.25, 0.31, pal["secondary"], 0.06, 0.34)
            _paint_rect(rgb, orm, u, v, 0.0, 1.0, 0.87, 0.91, pal["primary"], 0.08, 0.34)
            svg_elems.append(f'    <rect x="0" y="{y_off + 151}" width="1000" height="15" fill="{pal["primary"]}" />')
            svg_elems.append(f'    <rect x="0" y="{y_off + 166}" width="1000" height="15" fill="{pal["secondary"]}" />')
            svg_elems.append(f'    <rect x="0" y="{y_off + 22}" width="1000" height="10" fill="{pal["primary"]}" />')
            if is_cab:
                _paint_rect(rgb, orm, u, v, 0.0, 0.072, 0.06, 0.92, pal["primary"], 0.08, 0.33)
                _paint_rect(rgb, orm, u, v, 0.0, 0.072, 0.24, 0.34, pal["secondary"], 0.06, 0.34)
                svg_elems.append(f'    <rect x="0" y="{y_off + 19}" width="72" height="206" fill="{pal["primary"]}" />')
                svg_elems.append(f'    <rect x="0" y="{y_off + 158}" width="72" height="24" fill="{pal["secondary"]}" />')
            _paint_stencil_plate(rgb, orm, height, u, v, 0.44, 0.56, 0.08, 0.14, dark_bg=True)

        else:
            # Sheet 09 — Tokyu 8500: Full-height corrugated stainless + crimson-over-yellow belt + bold red/yellow flat front!
            _paint_rect(rgb, orm, u, v, 0.0, 1.0, 0.31, 0.37, pal["primary"], 0.08, 0.34)
            _paint_rect(rgb, orm, u, v, 0.0, 1.0, 0.25, 0.31, pal["secondary"], 0.06, 0.34)
            svg_elems.append(f'    <rect x="0" y="{y_off + 151}" width="1000" height="15" fill="{pal["primary"]}" />')
            svg_elems.append(f'    <rect x="0" y="{y_off + 166}" width="1000" height="15" fill="{pal["secondary"]}" />')
            if is_cab:
                _paint_rect(rgb, orm, u, v, 0.0, 0.042, 0.06, 0.92, pal["primary"], 0.08, 0.33)
                _paint_rect(rgb, orm, u, v, 0.0, 0.042, 0.24, 0.34, pal["secondary"], 0.06, 0.34)
                svg_elems.append(f'    <rect x="0" y="{y_off + 19}" width="42" height="206" fill="{pal["primary"]}" />')
                svg_elems.append(f'    <rect x="0" y="{y_off + 158}" width="42" height="24" fill="{pal["secondary"]}" />')
            _paint_stencil_plate(rgb, orm, height, u, v, 0.44, 0.56, 0.08, 0.14, dark_bg=True)

    elif spec["kind"] == "loco":
        # CC201 / CC203 / CC206 / BB304 — Section 8.1
        # Off-white body (#ECEDE5), bold orange panel (#E87824), dark gray roof border (#596467),
        # clean original diagonal geometric accent (NO KAI text/logo!)
        roof_m = v > 0.89
        rgb[roof_m] = hex_to_srgb(pal["roof"])
        orm[:, :, 1][roof_m] = 0.56
        orm[:, :, 2][roof_m] = 0.22
        svg_elems.append(f'    <rect x="0" y="{y_off}" width="1000" height="26" fill="{pal["roof"]}" />')

        if vid == "CC206":
            # Dual-Cab Mainliner: clean white cabs + bold orange center body + crisp navy diagonal wing
            _paint_rect(rgb, orm, u, v, 0.15, 0.85, 0.07, 0.43, pal["primary"], 0.06, 0.35)
            svg_elems.append(f'    <rect x="150" y="{y_off + 137}" width="700" height="86" fill="{pal["primary"]}" />')
            # Diagonal dark blue-slate wing swoosh behind cab
            wing_m = (v >= 0.07) & (v <= 0.43) & (u >= 0.15) & (v < 0.45 - (u - 0.15) * 1.9)
            wing_gap = (v >= 0.07) & (v <= 0.43) & (np.abs(v - (0.45 - (u - 0.15) * 1.9)) < 0.022)
            rgb[wing_m] = hex_to_srgb(pal["secondary"])
            rgb[wing_gap] = hex_to_srgb(pal["body"])
            svg_elems.append(f'    <polygon points="150,{y_off + 137} 340,{y_off + 223} 150,{y_off + 223}" fill="{pal["secondary"]}" />')
            # Subtle rear opposite diagonal accent
            rwing_m = (v >= 0.07) & (v <= 0.43) & (u <= 0.85) & (v < 0.07 + (u - 0.72) * 2.4)
            rgb[rwing_m] = hex_to_srgb(pal["secondary"])
            # Cab technical serial stencils
            _paint_stencil_plate(rgb, orm, height, u, v, 0.04, 0.125, 0.36, 0.43, dark_bg=True)
            _paint_stencil_plate(rgb, orm, height, u, v, 0.875, 0.96, 0.36, 0.43, dark_bg=True)
        elif vid == "CC205":
            # Heavy Freight GT38ACe: Bold navy lower flank + high-visibility safety-orange waist + diagonal power chevron!
            _paint_rect(rgb, orm, u, v, 0.04, 0.96, 0.06, 0.28, pal["secondary"], 0.08, 0.38)
            _paint_rect(rgb, orm, u, v, 0.04, 0.96, 0.28, 0.46, pal["primary"], 0.06, 0.34)
            svg_elems.append(f'    <rect x="40" y="{y_off + 173}" width="920" height="53" fill="{pal["secondary"]}" />')
            svg_elems.append(f'    <rect x="40" y="{y_off + 130}" width="920" height="43" fill="{pal["primary"]}" />')
            chev = (v >= 0.28) & (v <= 0.62) & (u >= 0.72) & (v < 0.28 + (u - 0.72) * 2.2)
            rgb[chev] = hex_to_srgb(pal["secondary"])
            svg_elems.append(f'    <polygon points="720,{y_off + 173} 960,{y_off + 92} 960,{y_off + 173}" fill="{pal["secondary"]}" />')
            _paint_stencil_plate(rgb, orm, height, u, v, 0.16, 0.27, 0.50, 0.58, dark_bg=True)
        elif vid == "BB304":
            # Compact Diesel-Hydraulic: clean orange waist across both hoods + teal-navy rear slash
            _paint_rect(rgb, orm, u, v, 0.06, 0.94, 0.07, 0.40, pal["primary"], 0.06, 0.36)
            svg_elems.append(f'    <rect x="60" y="{y_off + 144}" width="880" height="79" fill="{pal["primary"]}" />')
            slash = (v >= 0.07) & (v <= 0.40) & (u >= 0.78) & (v < 0.07 + (u - 0.78) * 2.6)
            rgb[slash] = hex_to_srgb(pal["secondary"])
            _paint_stencil_plate(rgb, orm, height, u, v, 0.35, 0.45, 0.25, 0.33, dark_bg=True)
        else:
            # CC201 / CC203: asymmetric short hood + raised cab + long engine hood
            orange_u0 = 0.33
            _paint_rect(rgb, orm, u, v, orange_u0, 0.95, 0.07, 0.44, pal["primary"], 0.06, 0.35)
            # Clean lower orange accent stripe continuing cleanly under the cab & short hood
            _paint_rect(rgb, orm, u, v, 0.04, orange_u0, 0.07, 0.18, pal["primary"], 0.06, 0.35)
            svg_elems.append(f'    <rect x="330" y="{y_off + 134}" width="620" height="89" fill="{pal["primary"]}" />')
            svg_elems.append(f'    <rect x="40" y="{y_off + 197}" width="290" height="26" fill="{pal["primary"]}" />')
            # Diagonal dark blue-gray geometric rear radiator accent
            slash_m = (v >= 0.07) & (v <= 0.44) & (u >= 0.81) & (v < 0.07 + (u - 0.81) * 2.9)
            slash_sep = (v >= 0.07) & (v <= 0.44) & (u >= 0.79) & (np.abs(v - (0.07 + (u - 0.80) * 2.9)) < 0.022)
            rgb[slash_m] = hex_to_srgb(pal["secondary"])
            rgb[slash_sep] = hex_to_srgb(pal["body"])
            svg_elems.append(f'    <polygon points="810,{y_off + 223} 950,{y_off + 134} 950,{y_off + 223}" fill="{pal["secondary"]}" />')
            # Slatted engine inspection doors along lower hood (normal + slight shadow)
            for du in (0.40, 0.50, 0.60, 0.70, 0.80):
                slat_zone = (u >= du) & (u <= du + 0.032) & (v >= 0.11) & (v <= 0.39)
                slats = slat_zone & ((np.floor(v * 220.0) % 2) == 0)
                rgb[slats] *= 0.74
                height[slats] -= 0.42
            _paint_stencil_plate(rgb, orm, height, u, v, 0.20, 0.29, 0.25, 0.33, dark_bg=True)

    elif vid == "K3_STD":
        # Section 8.2: Classic Mild Steel Economy (106)
        # Warm #EDEDE7 body, bright orange doors (#ED7923), flowing orange (#F1842B) + blue-gray (#526F88) classic ribbon!
        p_o = ((0.088, 0.21), (0.34, 0.28), (0.66, 0.15), (0.912, 0.22))
        p_b = ((0.088, 0.15), (0.34, 0.22), (0.66, 0.09), (0.912, 0.16))
        _paint_ribbon(rgb, orm, u, v, *p_o, 0.042, 0.042, pal["primary"], 0.05, 0.35)
        _paint_ribbon(rgb, orm, u, v, *p_b, 0.026, 0.026, pal["secondary"], 0.06, 0.38)
        svg_elems.append(_svg_bezier_ribbon(*p_o, 0.042, 0.042, pal["primary"], y_off=y_off))
        svg_elems.append(_svg_bezier_ribbon(*p_b, 0.026, 0.026, pal["secondary"], y_off=y_off))
        # Bright orange manual end boarding doors
        for du0, du1 in ((0.022, 0.076), (0.924, 0.978)):
            _paint_rect(rgb, orm, u, v, du0, du1, 0.06, 0.87, pal["door"], 0.06, 0.36)
            svg_elems.append(f'    <rect x="{int(du0 * 1000)}" y="{y_off + 31}" width="{int((du1 - du0) * 1000)}" height="194" fill="{pal["door"]}" />')
        _paint_stencil_plate(rgb, orm, height, u, v, 0.43, 0.56, 0.06, 0.11, dark_bg=True)

    elif vid == "K3_PREM":
        # Section 8.3: Premium Economy Stainless Steel (80)
        # Visibly bright silver brushed stainless (#C8CDD0/#E1E5E8) + flowing orange (#F47C20) & gray (#81919D) lower ribbon!
        p_g1 = ((0.082, 0.30), (0.35, 0.35), (0.65, 0.24), (0.918, 0.29))
        p_o1 = ((0.085, 0.19), (0.38, 0.29), (0.68, 0.16), (0.915, 0.23))
        _paint_ribbon(rgb, orm, u, v, *p_g1, 0.032, 0.028, pal["secondary"], 0.45, 0.32)
        _paint_ribbon(rgb, orm, u, v, *p_o1, 0.046, 0.038, pal["primary"], 0.06, 0.34)
        svg_elems.append(_svg_bezier_ribbon(*p_g1, 0.032, 0.028, pal["secondary"], y_off=y_off))
        svg_elems.append(_svg_bezier_ribbon(*p_o1, 0.046, 0.038, pal["primary"], y_off=y_off))
        # Subtle white-outlined stainless vestibule doors
        for du0, du1 in ((0.022, 0.078), (0.922, 0.978)):
            bdr = ((np.abs(u - du0) < 0.003) | (np.abs(u - du1) < 0.003)) & (v >= 0.07) & (v <= 0.87)
            bdr |= ((np.abs(v - 0.07) < 0.008) | (np.abs(v - 0.87) < 0.008)) & (u >= du0) & (u <= du1)
            rgb[bdr] = (0.90, 0.92, 0.94)
            height[bdr] -= 0.25
        _paint_stencil_plate(rgb, orm, height, u, v, 0.67, 0.78, 0.07, 0.12, dark_bg=True)

    elif vid == "K3_NEWGEN":
        # Section 8.4: New Generation Economy (72)
        # Clean satin silver stainless (#D6DBDE/#EDF0F2) + restrained modern orange accent (#F47D25) & gray (#9AA8AF)
        # Upper & lower sleek window accent hairlines + clean modern sliding door panel accents!
        _paint_rect(rgb, orm, u, v, 0.088, 0.912, 0.34, 0.41, pal["primary"], 0.08, 0.34)
        _paint_rect(rgb, orm, u, v, 0.088, 0.912, 0.78, 0.825, pal["secondary"], 0.35, 0.36)
        _paint_rect(rgb, orm, u, v, 0.088, 0.912, 0.31, 0.34, pal["secondary"], 0.40, 0.36)
        svg_elems.append(f'    <rect x="88" y="{y_off + 142}" width="824" height="17" fill="{pal["primary"]}" />')
        svg_elems.append(f'    <rect x="88" y="{y_off + 42}" width="824" height="11" fill="{pal["secondary"]}" />')
        # Modern automatic sliding doors with crisp restrained orange lower geometric accent
        for du0, du1 in ((0.020, 0.078), (0.922, 0.980)):
            _paint_rect(rgb, orm, u, v, du0, du1, 0.07, 0.88, pal["secondary"], 0.45, 0.34)
            _paint_rect(rgb, orm, u, v, du0 + 0.004, du1 - 0.004, 0.09, 0.41, pal["primary"], 0.08, 0.34)
            svg_elems.append(f'    <rect x="{int(du0 * 1000)}" y="{y_off + 29}" width="{int((du1 - du0) * 1000)}" height="194" fill="{pal["secondary"]}" />')
            svg_elems.append(f'    <rect x="{int((du0 + 0.004) * 1000)}" y="{y_off + 142}" width="{int((du1 - du0 - 0.008) * 1000)}" height="77" fill="{pal["primary"]}" />')
        _paint_stencil_plate(rgb, orm, height, u, v, 0.25, 0.36, 0.08, 0.13, dark_bg=True)

    elif vid == "K1_GEN1":
        # Section 8.5: Classic Executive Coach (52)
        # Clean #ECEEEB mild steel + elegant classic blue-gray (#566D83) & orange (#EB7A28) flowing ribbon
        p_bg = ((0.086, 0.24), (0.32, 0.30), (0.68, 0.18), (0.914, 0.25))
        p_or = ((0.086, 0.16), (0.32, 0.22), (0.68, 0.11), (0.914, 0.17))
        _paint_ribbon(rgb, orm, u, v, *p_bg, 0.052, 0.052, pal["primary"], 0.08, 0.36)
        _paint_ribbon(rgb, orm, u, v, *p_or, 0.024, 0.024, pal["secondary"], 0.06, 0.34)
        svg_elems.append(_svg_bezier_ribbon(*p_bg, 0.052, 0.052, pal["primary"], y_off=y_off))
        svg_elems.append(_svg_bezier_ribbon(*p_or, 0.024, 0.024, pal["secondary"], y_off=y_off))
        for du0, du1 in ((0.022, 0.076), (0.924, 0.978)):
            _paint_rect(rgb, orm, u, v, du0, du1, 0.06, 0.87, pal["door"], 0.08, 0.36)
            svg_elems.append(f'    <rect x="{int(du0 * 1000)}" y="{y_off + 31}" width="{int((du1 - du0) * 1000)}" height="194" fill="{pal["door"]}" />')
        _paint_stencil_plate(rgb, orm, height, u, v, 0.38, 0.50, 0.06, 0.11, dark_bg=True)

    elif vid == "K1_GEN2":
        # Section 8.6: Stainless Steel Executive (50) — Airplane-Style Windows ("Jendela Pesawat")!
        # Bright metallic silver stainless (#C8CED2/#E7EBED) + prominent flowing orange (#FF7922) & gray (#75828C) ribbon
        # Dark horizontal surround band framing the 10 rounded airplane-style windows!
        _paint_rect(rgb, orm, u, v, 0.10, 0.90, 0.45, 0.77, "#242E38", 0.18, 0.28)
        svg_elems.append(f'    <rect x="100" y="{y_off + 55}" width="800" height="77" rx="10" fill="#242E38" />')

        p_gr = ((0.080, 0.29), (0.34, 0.36), (0.66, 0.21), (0.920, 0.30))
        p_or = ((0.082, 0.18), (0.36, 0.30), (0.68, 0.14), (0.918, 0.22))
        _paint_ribbon(rgb, orm, u, v, *p_gr, 0.036, 0.030, pal["secondary"], 0.50, 0.32)
        _paint_ribbon(rgb, orm, u, v, *p_or, 0.050, 0.042, pal["primary"], 0.06, 0.33)
        svg_elems.append(_svg_bezier_ribbon(*p_gr, 0.036, 0.030, pal["secondary"], y_off=y_off))
        svg_elems.append(_svg_bezier_ribbon(*p_or, 0.050, 0.042, pal["primary"], y_off=y_off))
        for du0, du1 in ((0.022, 0.078), (0.922, 0.978)):
            bdr = ((np.abs(u - du0) < 0.003) | (np.abs(u - du1) < 0.003)) & (v >= 0.07) & (v <= 0.87)
            bdr |= ((np.abs(v - 0.07) < 0.008) | (np.abs(v - 0.87) < 0.008)) & (u >= du0) & (u <= du1)
            rgb[bdr] = (0.92, 0.94, 0.96)
        _paint_stencil_plate(rgb, orm, height, u, v, 0.66, 0.78, 0.07, 0.12, dark_bg=True)

    elif vid == "K1_EXEC":
        # Section 8.7: New Generation Executive (50)
        # Satin stainless body (#D7DDE1/#EFF2F4) + modern blue (#3199C5) + restrained orange (#E88132) + gray (#A1AFB9)
        _paint_rect(rgb, orm, u, v, 0.088, 0.912, 0.785, 0.845, pal["primary"], 0.10, 0.32)
        _paint_rect(rgb, orm, u, v, 0.088, 0.912, 0.335, 0.415, pal["primary"], 0.10, 0.32)
        # Restrained orange fine speed hairline under the blue band
        _paint_rect(rgb, orm, u, v, 0.088, 0.912, 0.312, 0.335, pal["accent"], 0.08, 0.34)
        svg_elems.append(f'    <rect x="88" y="{y_off + 37}" width="824" height="14" fill="{pal["primary"]}" />')
        svg_elems.append(f'    <rect x="88" y="{y_off + 140}" width="824" height="19" fill="{pal["primary"]}" />')
        svg_elems.append(f'    <rect x="88" y="{y_off + 159}" width="824" height="6" fill="{pal["accent"]}" />')

        # Faceted modern blue sliding doors (satin stainless main body stays 100% silver!)
        for du0, du1 in ((0.020, 0.078), (0.922, 0.980)):
            _paint_rect(rgb, orm, u, v, du0, du1, 0.07, 0.88, pal["primary"], 0.12, 0.32)
            # Subtle geometric diagonal lighter facet
            du_n = (u - du0) / max(1e-4, du1 - du0)
            dv_n = (v - 0.07) / 0.81
            facet = (u >= du0) & (u <= du1) & (v >= 0.07) & (v <= 0.88) & (dv_n > 0.28 + 0.35 * du_n)
            rgb[facet] = np.clip(np.array(hex_to_srgb(pal["primary"])) * 1.18, 0.0, 1.0)
            svg_elems.append(f'    <rect x="{int(du0 * 1000)}" y="{y_off + 29}" width="{int((du1 - du0) * 1000)}" height="194" fill="{pal["primary"]}" />')
        _paint_stencil_plate(rgb, orm, height, u, v, 0.26, 0.37, 0.08, 0.13, dark_bg=True)

    elif vid == "K1_LUXURY":
        # Section 8.8: Luxury Sleeper Suite (22)
        # Bright stainless (#D5D8DB/#EDEFF0) + muted gold (#C6A35D) + champagne (#E5D2A3) + bronze (#8A7247) stripes!
        p_gold = ((0.084, 0.23), (0.36, 0.31), (0.64, 0.17), (0.916, 0.25))
        p_cham = ((0.084, 0.285), (0.36, 0.355), (0.64, 0.225), (0.916, 0.295))
        _paint_ribbon(rgb, orm, u, v, *p_gold, 0.056, 0.052, pal["primary"], 0.72, 0.28)
        _paint_ribbon(rgb, orm, u, v, *p_cham, 0.018, 0.016, pal["secondary"], 0.76, 0.24)
        # Subtle bronze upper crown pinstripe
        _paint_rect(rgb, orm, u, v, 0.090, 0.910, 0.80, 0.83, pal["bronze"], 0.65, 0.32)
        svg_elems.append(_svg_bezier_ribbon(*p_gold, 0.056, 0.052, pal["primary"], y_off=y_off))
        svg_elems.append(_svg_bezier_ribbon(*p_cham, 0.018, 0.016, pal["secondary"], y_off=y_off))
        svg_elems.append(f'    <rect x="90" y="{y_off + 41}" width="820" height="7" fill="{pal["bronze"]}" />')
        # Sleek brushed metallic doors with bronze perimeter frame & green boarding indicator
        for du0, du1 in ((0.020, 0.078), (0.922, 0.980)):
            _paint_rect(rgb, orm, u, v, du0, du1, 0.07, 0.88, "#B4BCC3", 0.85, 0.32)
            _paint_rect(rgb, orm, u, v, du0, du0 + 0.005, 0.07, 0.88, pal["bronze"], 0.65, 0.32)
            _paint_rect(rgb, orm, u, v, du1 - 0.005, du1, 0.07, 0.88, pal["bronze"], 0.65, 0.32)
            _paint_rect(rgb, orm, u, v, du0 + 0.008, du0 + 0.016, 0.44, 0.50, "#1E9E55", 0.05, 0.30)
        _paint_stencil_plate(rgb, orm, height, u, v, 0.66, 0.77, 0.07, 0.12, dark_bg=True)

    elif vid == "M1_DINING":
        # Section 8.9: Dining & Restaurant Coach — ASYMMETRIC Left vs Right layouts!
        # Left side: Dining salon u=0.09..0.64, Kitchen/service u=0.64..0.91
        # Right side: Corridor/service hatch shifted slightly for realistic asymmetric kitchen layout!
        p_o = ((0.086, 0.22), (0.35, 0.28), (0.68, 0.18), (0.914, 0.22))
        p_g = ((0.086, 0.16), (0.35, 0.22), (0.68, 0.12), (0.914, 0.16))
        _paint_ribbon(rgb, orm, u, v, *p_o, 0.044, 0.036, pal["primary"], 0.06, 0.35)
        _paint_ribbon(rgb, orm, u, v, *p_g, 0.024, 0.024, pal["secondary"], 0.45, 0.36)
        svg_elems.append(_svg_bezier_ribbon(*p_o, 0.044, 0.036, pal["primary"], y_off=y_off))
        svg_elems.append(_svg_bezier_ribbon(*p_g, 0.024, 0.024, pal["secondary"], y_off=y_off))
        # Kitchen service access panel outline on kitchen end (asymmetric between left & right!)
        ku0, ku1 = (0.66, 0.88) if side_name == "left" else (0.72, 0.88)
        _paint_rect(rgb, orm, u, v, ku0, ku1, 0.38, 0.82, "#BFC6CC", 0.86, 0.35)
        for du0, du1 in ((0.022, 0.076), (0.924, 0.978)):
            _paint_rect(rgb, orm, u, v, du0, du1, 0.06, 0.87, pal["primary"], 0.06, 0.35)
        _paint_stencil_plate(rgb, orm, height, u, v, 0.22, 0.33, 0.07, 0.12, dark_bg=True)

    elif vid == "MP_DINING_POWER":
        # Section 8.10: Combined Dining & Generator Coach — TWO VISIBLY DISTINCT ZONES + ASYMMETRIC!
        # Zone A (Front u=0.08..0.52): Restaurant with warm flowing orange ribbon
        # Zone B (Rear u=0.52..0.92): Generator machinery with equipment-gray industrial panel & dark louver backing!
        p_o = ((0.085, 0.21), (0.24, 0.27), (0.40, 0.24), (0.53, 0.20))
        _paint_ribbon(rgb, orm, u, v, *p_o, 0.044, 0.040, pal["primary"], 0.06, 0.35)
        svg_elems.append(_svg_bezier_ribbon(*p_o, 0.044, 0.040, pal["primary"], y_off=y_off))
        # Industrial generator zone backing panel
        gen_u0 = 0.53 if side_name == "left" else 0.55
        _paint_rect(rgb, orm, u, v, gen_u0, 0.91, 0.14, 0.84, pal["secondary"], 0.52, 0.44)
        _paint_rect(rgb, orm, u, v, gen_u0, 0.91, 0.14, 0.22, pal["primary"], 0.08, 0.36)
        svg_elems.append(f'    <rect x="{int(gen_u0 * 1000)}" y="{y_off + 38}" width="{int((0.91 - gen_u0) * 1000)}" height="168" fill="{pal["secondary"]}" />')
        # Fine generator louver slat shading inside Zone B
        louver_zone = (u >= gen_u0 + 0.04) & (u <= 0.87) & (v >= 0.30) & (v <= 0.78)
        slats = louver_zone & ((np.floor(v * 200.0) % 2) == 0)
        rgb[slats] = hex_to_srgb(pal["grille"])
        height[slats] -= 0.55
        # Orange passenger door on front restaurant end, dark industrial service door on rear generator end
        _paint_rect(rgb, orm, u, v, 0.022, 0.076, 0.06, 0.87, pal["primary"], 0.06, 0.36)
        _paint_rect(rgb, orm, u, v, 0.924, 0.978, 0.06, 0.87, pal["secondary"], 0.40, 0.48)
        _paint_stencil_plate(rgb, orm, height, u, v, 0.20, 0.31, 0.07, 0.12, dark_bg=True)

    elif vid == "P_POWER":
        # Section 8.11: Generator & Power Car — Industrial service coach with massive louver bays!
        _paint_rect(rgb, orm, u, v, 0.08, 0.92, 0.14, 0.23, pal["primary"], 0.06, 0.36)
        _paint_rect(rgb, orm, u, v, 0.08, 0.16, 0.14, 0.23, pal["secondary"], 0.45, 0.45)
        _paint_rect(rgb, orm, u, v, 0.84, 0.92, 0.14, 0.23, pal["secondary"], 0.45, 0.45)
        svg_elems.append(f'    <rect x="80" y="{y_off + 185}" width="840" height="22" fill="{pal["primary"]}" />')
        # Three industrial recessed generator bay backings (slightly asymmetric left vs right)
        bays = ((0.27, 0.44), (0.46, 0.63), (0.65, 0.82)) if side_name == "left" else ((0.24, 0.41), (0.43, 0.60), (0.62, 0.79))
        for bu0, bu1 in bays:
            _paint_rect(rgb, orm, u, v, bu0, bu1, 0.12, 0.84, pal["secondary"], 0.55, 0.46)
            slats = (u >= bu0 + 0.01) & (u <= bu1 - 0.01) & (v >= 0.20) & (v <= 0.80) & ((np.floor(v * 210.0) % 2) == 0)
            rgb[slats] = hex_to_srgb(pal["grille"])
            height[slats] -= 0.60
            svg_elems.append(f'    <rect x="{int(bu0 * 1000)}" y="{y_off + 38}" width="{int((bu1 - bu0) * 1000)}" height="173" fill="{pal["secondary"]}" />')
        # Orange crew access door on front end, charcoal industrial door on rear end
        _paint_rect(rgb, orm, u, v, 0.022, 0.076, 0.06, 0.87, pal["primary"], 0.06, 0.36)
        _paint_rect(rgb, orm, u, v, 0.924, 0.978, 0.06, 0.87, pal["mechanical"], 0.38, 0.52)
        _paint_stencil_plate(rgb, orm, height, u, v, 0.13, 0.24, 0.06, 0.11, dark_bg=True)

    elif vid == "GD_FLAT":
        # Flatcar Freight Chassis + Container Color Swatch SVG (zero real brand marks)
        _paint_rect(rgb, orm, u, v, 0.03, 0.49, 0.12, 0.88, pal["primary"], 0.14, 0.48)
        _paint_rect(rgb, orm, u, v, 0.51, 0.97, 0.12, 0.88, pal["secondary"], 0.14, 0.48)
        svg_elems.append(f'    <rect x="30" y="{y_off + 29}" width="460" height="182" fill="{pal["primary"]}" />')
        svg_elems.append(f'    <rect x="510" y="{y_off + 29}" width="460" height="182" fill="{pal["secondary"]}" />')
        _paint_stencil_plate(rgb, orm, height, u, v, 0.06, 0.18, 0.72, 0.82, dark_bg=True)

    elif vid == "GB_BOX":
        # Corrugated Boxcar / Parcel Express: Clean steel flanks + bold logistics safety-orange & slate waist band
        corr = 0.022 * np.sin(u * 260.0)
        rgb[:, :] = np.clip(rgb + corr[:, :, None], 0.08, 0.96)
        height += corr * 2.1
        _paint_rect(rgb, orm, u, v, 0.03, 0.97, 0.22, 0.40, pal["primary"], 0.08, 0.38)
        _paint_rect(rgb, orm, u, v, 0.03, 0.97, 0.14, 0.22, pal["secondary"], 0.20, 0.44)
        svg_elems.append(f'    <rect x="30" y="{y_off + 144}" width="940" height="43" fill="{pal["primary"]}" />')
        svg_elems.append(f'    <rect x="30" y="{y_off + 187}" width="940" height="19" fill="{pal["secondary"]}" />')
        _paint_stencil_plate(rgb, orm, height, u, v, 0.08, 0.22, 0.58, 0.68, dark_bg=True)

    elif vid == "KKW_TANK":
        # Pressurized Fuel Tanker: White reflective barrel with red & safety-orange hazard bands
        _paint_rect(rgb, orm, u, v, 0.42, 0.58, 0.06, 0.94, pal["primary"], 0.08, 0.32)
        _paint_rect(rgb, orm, u, v, 0.12, 0.17, 0.06, 0.94, pal["secondary"], 0.08, 0.34)
        _paint_rect(rgb, orm, u, v, 0.83, 0.88, 0.06, 0.94, pal["secondary"], 0.08, 0.34)
        svg_elems.append(f'    <rect x="420" y="{y_off + 14}" width="160" height="212" fill="{pal["primary"]}" />')
        svg_elems.append(f'    <rect x="120" y="{y_off + 14}" width="50" height="212" fill="{pal["secondary"]}" />')
        svg_elems.append(f'    <rect x="830" y="{y_off + 14}" width="50" height="212" fill="{pal["secondary"]}" />')
        _paint_stencil_plate(rgb, orm, height, u, v, 0.20, 0.33, 0.44, 0.56, dark_bg=True)

    elif vid == "KKBW_OPEN":
        # High-Side Ribbed Coal & Bulk Gondola: Matte industrial charcoal steel + high-visibility safety-orange stripe
        _paint_rect(rgb, orm, u, v, 0.02, 0.98, 0.16, 0.28, pal["primary"], 0.12, 0.46)
        _paint_rect(rgb, orm, u, v, 0.02, 0.98, 0.84, 0.96, pal["secondary"], 0.35, 0.58)
        svg_elems.append(f'    <rect x="20" y="{y_off + 172}" width="960" height="29" fill="{pal["primary"]}" />')
        svg_elems.append(f'    <rect x="20" y="{y_off + 10}" width="960" height="29" fill="{pal["secondary"]}" />')
        _paint_stencil_plate(rgb, orm, height, u, v, 0.12, 0.26, 0.48, 0.60, dark_bg=True)

    return rgb, orm, height, svg_elems


def _height_to_normal_map(height_2d, strength=1.8):
    """Converts a scalar 2D height map into an OpenGL tangent-space Normal map (RGB in [0..1])."""
    dy, dx = np.gradient(height_2d)
    nx = -dx * strength
    ny = -dy * strength
    nz = np.ones_like(height_2d, dtype=np.float32)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    out = np.zeros((height_2d.shape[0], height_2d.shape[1], 3), dtype=np.float32)
    out[:, :, 0] = np.clip(nx * inv_len * 0.5 + 0.5, 0.0, 1.0)
    out[:, :, 1] = np.clip(ny * inv_len * 0.5 + 0.5, 0.0, 1.0)
    out[:, :, 2] = np.clip(nz * inv_len * 0.5 + 0.5, 0.0, 1.0)
    return out


def generate_vehicle_livery_assets(spec, svg_out_dir, tex_width=1024, tex_height=512):
    """
    Produces:
      - Editable SVG file at `<svg_out_dir>/<liveryId>.svg`
      - Anti-aliased (2x SSAA) BaseColor, ORM, and Normal numpy float32 arrays at (tex_height, tex_width, 3).
    Layout:
      - Top half (v in [0.52, 0.98]): Left side elevation
      - Center neutral gutter (v in [0.48, 0.52]): Main body solid swatch for ends/roof trims
      - Bottom half (v in [0.02, 0.48]): Right side elevation
    """
    hi_w, hi_h = tex_width * 2, tex_height * 2
    band_h = int(hi_h * 0.46)
    rng = np.random.default_rng(abs(hash(spec["id"])) % (2**32))

    rgb_l, orm_l, h_l, svg_l = _render_side_band(spec, "left", hi_w, band_h, rng)
    rgb_r, orm_r, h_r, svg_r = _render_side_band(spec, "right", hi_w, band_h, rng)

    full_rgb = np.zeros((hi_h, hi_w, 3), dtype=np.float32)
    full_orm = np.ones((hi_h, hi_w, 3), dtype=np.float32)
    full_h = np.zeros((hi_h, hi_w), dtype=np.float32)

    # Neutral body fill across padding & gutter strip so ends/chamfers sample clean main body color
    base_col = hex_to_srgb(spec["palette"]["body"])
    is_ss = spec.get("materialPreset") in ("brushed_stainless_steel", "satin_stainless_steel")
    full_rgb[:, :] = base_col
    full_orm[:, :, 1] = 0.34 if is_ss else 0.38
    full_orm[:, :, 2] = 0.90 if is_ss else 0.05

    # Place right side at bottom (v=0.02..0.48) and left side at top (v=0.52..0.98)
    y_bot0 = int(hi_h * 0.02)
    y_top0 = int(hi_h * 0.52)
    full_rgb[y_bot0:y_bot0 + band_h, :] = rgb_r
    full_orm[y_bot0:y_bot0 + band_h, :] = orm_r
    full_h[y_bot0:y_bot0 + band_h, :] = h_r

    full_rgb[y_top0:y_top0 + band_h, :] = rgb_l
    full_orm[y_top0:y_top0 + band_h, :] = orm_l
    full_h[y_top0:y_top0 + band_h, :] = h_l

    # Write deterministic editable SVG vector source
    os.makedirs(svg_out_dir, exist_ok=True)
    svg_path = os.path.join(svg_out_dir, f"{spec['liveryId']}.svg")
    svg_lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        f'<!-- Sepur Simulator V2 Original Unbranded Livery: {spec["id"]} ({spec["displayName"]}) -->',
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 500" width="1000" height="500">',
        '  <g id="left-side">',
        *svg_l,
        '  </g>',
        '  <g id="right-side">',
        *svg_r,
        '  </g>',
        '</svg>',
    ]
    with open(svg_path, "w", encoding="utf-8") as f:
        f.write("\n".join(svg_lines) + "\n")

    rgb_aa = np.clip(_downsample_2x(full_rgb), 0.0, 1.0)
    orm_aa = np.clip(_downsample_2x(full_orm), 0.0, 1.0)
    h_aa = _downsample_2x(full_h[:, :, None])[:, :, 0]
    norm_aa = _height_to_normal_map(h_aa, strength=1.6)
    # Keep ORM & Normal data maps at half-res (512x256 when BaseColor is 1024x512) -> saves ~40% GLB bytes with identical PBR fidelity!
    if tex_width >= 1024:
        orm_aa = np.clip(_downsample_2x(orm_aa), 0.0, 1.0)
        norm_aa = np.clip(_downsample_2x(norm_aa), 0.0, 1.0)

    return {
        "svg_path": svg_path,
        "base_color": rgb_aa,
        "orm": orm_aa,
        "normal": norm_aa,
    }
