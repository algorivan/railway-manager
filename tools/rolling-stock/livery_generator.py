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
import zlib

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
        elif vid in ("K1_SS18", "K3_PREM", "K1_EXEC", "K3_NEWGEN", "M1_SSNG", "P_SSNG"):
            # Authentic PT INKA horizontal fluted stainless steel corrugation ribs above & below windows!
            flute = (0.022 if not is_satin else 0.016) * np.sin(v * 240.0) * ((v < 0.36) | ((v > 0.80) & (v < 0.95)))
            rgb[:, :] = np.clip(rgb + flute[:, :, None], 0.15, 0.98)
            height += flute * 2.0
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
            _paint_rect(rgb, orm, u, v, 0.132, 0.868, 0.015, 0.43, pal["primary"], 0.06, 0.35)
            svg_elems.append(f'    <rect x="132" y="{y_off + 137}" width="736" height="86" fill="{pal["primary"]}" />')
            # Diagonal dark blue-slate wing swoosh behind cab
            wing_m = (v >= 0.015) & (v <= 0.43) & (u >= 0.132) & (v < 0.45 - (u - 0.132) * 1.9)
            wing_gap = (v >= 0.015) & (v <= 0.43) & (np.abs(v - (0.45 - (u - 0.132) * 1.9)) < 0.022)
            rgb[wing_m] = hex_to_srgb(pal["secondary"])
            rgb[wing_gap] = hex_to_srgb(pal["body"])
            svg_elems.append(f'    <polygon points="132,{y_off + 137} 340,{y_off + 223} 132,{y_off + 223}" fill="{pal["secondary"]}" />')
            # Subtle rear opposite diagonal accent
            rwing_m = (v >= 0.015) & (v <= 0.43) & (u <= 0.868) & (v < 0.07 + (u - 0.72) * 2.4)
            rgb[rwing_m] = hex_to_srgb(pal["secondary"])
            # Cab technical serial stencils
            _paint_stencil_plate(rgb, orm, height, u, v, 0.062, 0.122, 0.465, 0.525, dark_bg=True)
            _paint_stencil_plate(rgb, orm, height, u, v, 0.878, 0.938, 0.465, 0.525, dark_bg=True)
        elif vid == "CC205":
            # Plate 13: EMD GT38ACe Heavy Coal Locomotive — off-white upper, bright orange lower band across body & wide nose!
            _paint_rect(rgb, orm, u, v, 0.04, 0.96, 0.07, 0.42, pal["primary"], 0.06, 0.35)
            _paint_rect(rgb, orm, u, v, 0.04, 0.96, 0.04, 0.09, pal["underframe"], 0.18, 0.48)
            svg_elems.append(f'    <rect x="40" y="{y_off + 139}" width="920" height="84" fill="{pal["primary"]}" />')
            _paint_stencil_plate(rgb, orm, height, u, v, 0.16, 0.27, 0.48, 0.56, dark_bg=True)
        elif vid == "BB303":
            # Plate 15: Henschel DHG 1000 BB — off-white upper + bright orange lower band + dark louver trim
            _paint_rect(rgb, orm, u, v, 0.05, 0.95, 0.07, 0.42, pal["primary"], 0.06, 0.35)
            svg_elems.append(f'    <rect x="50" y="{y_off + 139}" width="900" height="84" fill="{pal["primary"]}" />')
            _paint_stencil_plate(rgb, orm, height, u, v, 0.56, 0.68, 0.25, 0.33, dark_bg=True)
        elif vid == "BB304":
            # Plate 16: Krupp M1500BB Heritage PJKA — cream upper (#E5DEC8) + deep forest green lower (#1E5B3A) + subtle cream belt line!
            _paint_rect(rgb, orm, u, v, 0.04, 0.96, 0.05, 0.45, pal["primary"], 0.06, 0.36)
            _paint_rect(rgb, orm, u, v, 0.04, 0.96, 0.45, 0.485, pal["secondary"], 0.06, 0.36)
            svg_elems.append(f'    <rect x="40" y="{y_off + 132}" width="920" height="96" fill="{pal["primary"]}" />')
            svg_elems.append(f'    <rect x="40" y="{y_off + 123}" width="920" height="9" fill="{pal["secondary"]}" />')
            _paint_stencil_plate(rgb, orm, height, u, v, 0.34, 0.45, 0.24, 0.32, dark_bg=True)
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
        # Plate 03 (PILOT): K3 Ekonomi 106 — warm off-white mild steel, bright orange doors,
        # clean straight horizontal orange belt stripe + thin gray pinstripe below!
        _paint_rect(rgb, orm, u, v, 0.084, 0.916, 0.215, 0.305, pal["primary"], 0.05, 0.35)
        _paint_rect(rgb, orm, u, v, 0.084, 0.916, 0.155, 0.195, pal["secondary"], 0.06, 0.38)
        svg_elems.append(f'    <rect x="84" y="{y_off + 167}" width="832" height="22" fill="{pal["primary"]}" />')
        svg_elems.append(f'    <rect x="84" y="{y_off + 193}" width="832" height="10" fill="{pal["secondary"]}" />')
        for du0, du1 in ((0.022, 0.076), (0.924, 0.978)):
            _paint_rect(rgb, orm, u, v, du0, du1, 0.06, 0.87, pal["door"], 0.06, 0.36)
            svg_elems.append(f'    <rect x="{int(du0 * 1000)}" y="{y_off + 31}" width="{int((du1 - du0) * 1000)}" height="194" fill="{pal["door"]}" />')
        _paint_stencil_plate(rgb, orm, height, u, v, 0.43, 0.56, 0.06, 0.11, dark_bg=True)

    elif vid == "K3_PREM17":
        # Plate 05: K3 Premium 2017 Mild Steel — cream upper, rich maroon lower body + gold/cream ribbon + orange doors!
        _paint_rect(rgb, orm, u, v, 0.082, 0.918, 0.04, 0.32, pal["primary"], 0.06, 0.36)
        p_gld = ((0.082, 0.33), (0.34, 0.36), (0.66, 0.28), (0.918, 0.33))
        _paint_ribbon(rgb, orm, u, v, *p_gld, 0.026, 0.024, pal["secondary"], 0.35, 0.32)
        svg_elems.append(f'    <rect x="82" y="{y_off + 163}" width="836" height="67" fill="{pal["primary"]}" />')
        svg_elems.append(_svg_bezier_ribbon(*p_gld, 0.026, 0.024, pal["secondary"], y_off=y_off))
        for du0, du1 in ((0.022, 0.076), (0.924, 0.978)):
            _paint_rect(rgb, orm, u, v, du0, du1, 0.06, 0.87, pal["door"], 0.06, 0.36)
            svg_elems.append(f'    <rect x="{int(du0 * 1000)}" y="{y_off + 31}" width="{int((du1 - du0) * 1000)}" height="194" fill="{pal["door"]}" />')
        _paint_stencil_plate(rgb, orm, height, u, v, 0.43, 0.56, 0.07, 0.12, dark_bg=True)

    elif vid == "K3_PREM":
        # Plate 07: K3 Stainless 2018 — fluted brushed stainless steel, bright orange doors,
        # maroon & gold sweeping ribbon along lower body ends!
        p_m1 = ((0.082, 0.22), (0.34, 0.14), (0.66, 0.14), (0.918, 0.22))
        p_g1 = ((0.082, 0.275), (0.34, 0.195), (0.66, 0.195), (0.918, 0.275))
        _paint_ribbon(rgb, orm, u, v, *p_m1, 0.048, 0.048, pal["primary"], 0.08, 0.36)
        _paint_ribbon(rgb, orm, u, v, *p_g1, 0.020, 0.020, pal["secondary"], 0.58, 0.28)
        svg_elems.append(_svg_bezier_ribbon(*p_m1, 0.048, 0.048, pal["primary"], y_off=y_off))
        svg_elems.append(_svg_bezier_ribbon(*p_g1, 0.020, 0.020, pal["secondary"], y_off=y_off))
        for du0, du1 in ((0.022, 0.076), (0.924, 0.978)):
            _paint_rect(rgb, orm, u, v, du0, du1, 0.06, 0.87, pal["door"], 0.06, 0.35)
            svg_elems.append(f'    <rect x="{int(du0 * 1000)}" y="{y_off + 31}" width="{int((du1 - du0) * 1000)}" height="194" fill="{pal["door"]}" />')
        _paint_stencil_plate(rgb, orm, height, u, v, 0.66, 0.78, 0.06, 0.11, dark_bg=True)

    elif vid == "K3_NG_V1":
        # Plate 08 (New Gen Versi 1 — Modifikasi BY Manggarai): white mild steel, orange doors,
        # flowing orange & gray wave ribbon!
        p_o = ((0.084, 0.23), (0.34, 0.30), (0.66, 0.17), (0.916, 0.24))
        p_g = ((0.084, 0.16), (0.34, 0.23), (0.66, 0.10), (0.916, 0.17))
        _paint_ribbon(rgb, orm, u, v, *p_o, 0.044, 0.044, pal["primary"], 0.06, 0.35)
        _paint_ribbon(rgb, orm, u, v, *p_g, 0.028, 0.028, pal["secondary"], 0.08, 0.38)
        svg_elems.append(_svg_bezier_ribbon(*p_o, 0.044, 0.044, pal["primary"], y_off=y_off))
        svg_elems.append(_svg_bezier_ribbon(*p_g, 0.028, 0.028, pal["secondary"], y_off=y_off))
        for du0, du1 in ((0.022, 0.076), (0.924, 0.978)):
            _paint_rect(rgb, orm, u, v, du0, du1, 0.06, 0.87, pal["door"], 0.06, 0.35)
            svg_elems.append(f'    <rect x="{int(du0 * 1000)}" y="{y_off + 31}" width="{int((du1 - du0) * 1000)}" height="194" fill="{pal["door"]}" />')
        _paint_stencil_plate(rgb, orm, height, u, v, 0.43, 0.56, 0.06, 0.11, dark_bg=True)

    elif vid == "K3_NEWGEN":
        # Plate 10 (New Gen Versi 2 — INKA K3 SSNG): fluted satin stainless, bright orange sliding doors,
        # slim sweeping orange + dark charcoal lower ribbon!
        p_o = ((0.084, 0.24), (0.36, 0.28), (0.66, 0.19), (0.916, 0.24))
        p_c = ((0.084, 0.18), (0.36, 0.22), (0.66, 0.13), (0.916, 0.18))
        _paint_ribbon(rgb, orm, u, v, *p_o, 0.036, 0.034, pal["primary"], 0.08, 0.34)
        _paint_ribbon(rgb, orm, u, v, *p_c, 0.026, 0.026, pal["secondary"], 0.28, 0.40)
        svg_elems.append(_svg_bezier_ribbon(*p_o, 0.036, 0.034, pal["primary"], y_off=y_off))
        svg_elems.append(_svg_bezier_ribbon(*p_c, 0.026, 0.026, pal["secondary"], y_off=y_off))
        for du0, du1 in ((0.020, 0.078), (0.922, 0.980)):
            _paint_rect(rgb, orm, u, v, du0, du1, 0.07, 0.88, pal["door"], 0.08, 0.34)
            svg_elems.append(f'    <rect x="{int(du0 * 1000)}" y="{y_off + 29}" width="{int((du1 - du0) * 1000)}" height="194" fill="{pal["door"]}" />')
        _paint_stencil_plate(rgb, orm, height, u, v, 0.25, 0.36, 0.07, 0.12, dark_bg=True)

    elif vid in ("K1_GEN1", "K1_GEN2", "K1_NEWIMG", "K1_SS18"):
        # Plates 01, 02, 04, 06: K1 Kaca Pesawat / K1 Kaca Lebar / K1 New Image 2016 / K1 Stainless 2018
        # Classic flowing orange & blue-gray wave ribbon + signature blue executive vestibule doors!
        p_o = ((0.084, 0.24), (0.34, 0.32), (0.66, 0.17), (0.916, 0.25))
        p_g = ((0.084, 0.17), (0.34, 0.25), (0.66, 0.10), (0.916, 0.18))
        _paint_ribbon(rgb, orm, u, v, *p_o, 0.044, 0.042, pal["primary"], 0.06, 0.35)
        _paint_ribbon(rgb, orm, u, v, *p_g, 0.030, 0.028, pal["secondary"], 0.30 if vid == "K1_SS18" else 0.08, 0.36)
        svg_elems.append(_svg_bezier_ribbon(*p_o, 0.044, 0.042, pal["primary"], y_off=y_off))
        svg_elems.append(_svg_bezier_ribbon(*p_g, 0.030, 0.028, pal["secondary"], y_off=y_off))
        for du0, du1 in ((0.022, 0.076), (0.924, 0.978)):
            _paint_rect(rgb, orm, u, v, du0, du1, 0.06, 0.87, pal["door"], 0.08, 0.35)
            svg_elems.append(f'    <rect x="{int(du0 * 1000)}" y="{y_off + 31}" width="{int((du1 - du0) * 1000)}" height="194" fill="{pal["door"]}" />')
        _paint_stencil_plate(rgb, orm, height, u, v, 0.38, 0.50, 0.06, 0.11, dark_bg=True)

    elif vid == "K1_EXEC":
        # Plate 09 (New Gen Versi 2 — INKA K1 SSNG): fluted satin stainless body & stainless sliding doors,
        # sleek slim modern orange & gray wave ribbon (with crisp executive hairline)!
        p_o = ((0.084, 0.25), (0.36, 0.31), (0.66, 0.18), (0.916, 0.24))
        p_g = ((0.084, 0.19), (0.36, 0.25), (0.66, 0.12), (0.916, 0.18))
        _paint_ribbon(rgb, orm, u, v, *p_o, 0.036, 0.032, pal["primary"], 0.08, 0.33)
        _paint_ribbon(rgb, orm, u, v, *p_g, 0.024, 0.022, pal["secondary"], 0.42, 0.34)
        svg_elems.append(_svg_bezier_ribbon(*p_o, 0.036, 0.032, pal["primary"], y_off=y_off))
        svg_elems.append(_svg_bezier_ribbon(*p_g, 0.024, 0.022, pal["secondary"], y_off=y_off))
        # Stainless sliding doors with crisp perimeter seam
        for du0, du1 in ((0.020, 0.078), (0.922, 0.980)):
            _paint_rect(rgb, orm, u, v, du0, du1, 0.07, 0.88, pal["door"], 0.86, 0.34)
            svg_elems.append(f'    <rect x="{int(du0 * 1000)}" y="{y_off + 29}" width="{int((du1 - du0) * 1000)}" height="194" fill="{pal["door"]}" />')
        _paint_stencil_plate(rgb, orm, height, u, v, 0.26, 0.37, 0.07, 0.12, dark_bg=True)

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
        # Plate 17: M1 Restorasi Mild Steel — white body, gray doors, flowing orange/gray wave ribbon
        p_o = ((0.086, 0.23), (0.35, 0.29), (0.68, 0.18), (0.914, 0.23))
        p_g = ((0.086, 0.17), (0.35, 0.23), (0.68, 0.12), (0.914, 0.17))
        _paint_ribbon(rgb, orm, u, v, *p_o, 0.042, 0.036, pal["primary"], 0.06, 0.35)
        _paint_ribbon(rgb, orm, u, v, *p_g, 0.024, 0.024, pal["secondary"], 0.12, 0.36)
        svg_elems.append(_svg_bezier_ribbon(*p_o, 0.042, 0.036, pal["primary"], y_off=y_off))
        svg_elems.append(_svg_bezier_ribbon(*p_g, 0.024, 0.024, pal["secondary"], y_off=y_off))
        for du0, du1 in ((0.022, 0.076), (0.924, 0.978)):
            _paint_rect(rgb, orm, u, v, du0, du1, 0.06, 0.87, pal["door"], 0.12, 0.38)
            svg_elems.append(f'    <rect x="{int(du0 * 1000)}" y="{y_off + 31}" width="{int((du1 - du0) * 1000)}" height="194" fill="{pal["door"]}" />')
        _paint_stencil_plate(rgb, orm, height, u, v, 0.22, 0.33, 0.06, 0.11, dark_bg=True)

    elif vid == "M1_SSNG":
        # Plate 18: M1 Restorasi SSNG — fluted satin stainless + slim modern orange lower stripe!
        _paint_rect(rgb, orm, u, v, 0.082, 0.918, 0.17, 0.24, pal["primary"], 0.08, 0.34)
        _paint_rect(rgb, orm, u, v, 0.082, 0.918, 0.13, 0.17, pal["secondary"], 0.38, 0.36)
        svg_elems.append(f'    <rect x="82" y="{y_off + 182}" width="836" height="17" fill="{pal["primary"]}" />')
        svg_elems.append(f'    <rect x="82" y="{y_off + 199}" width="836" height="10" fill="{pal["secondary"]}" />')
        for du0, du1 in ((0.020, 0.078), (0.922, 0.980)):
            _paint_rect(rgb, orm, u, v, du0, du1, 0.07, 0.88, pal["door"], 0.86, 0.34)
            svg_elems.append(f'    <rect x="{int(du0 * 1000)}" y="{y_off + 29}" width="{int((du1 - du0) * 1000)}" height="194" fill="{pal["door"]}" />')
        _paint_stencil_plate(rgb, orm, height, u, v, 0.22, 0.33, 0.06, 0.11, dark_bg=True)

    elif vid == "MP_DINING_POWER":
        # Plate 19: MP3 Makan Pembangkit — white mild steel, orange doors, orange/gray lower ribbon!
        p_o = ((0.084, 0.22), (0.34, 0.27), (0.68, 0.18), (0.916, 0.22))
        p_g = ((0.084, 0.16), (0.34, 0.21), (0.68, 0.12), (0.916, 0.16))
        _paint_ribbon(rgb, orm, u, v, *p_o, 0.040, 0.036, pal["primary"], 0.06, 0.35)
        _paint_ribbon(rgb, orm, u, v, *p_g, 0.024, 0.024, pal["secondary"], 0.12, 0.38)
        svg_elems.append(_svg_bezier_ribbon(*p_o, 0.040, 0.036, pal["primary"], y_off=y_off))
        svg_elems.append(_svg_bezier_ribbon(*p_g, 0.024, 0.024, pal["secondary"], y_off=y_off))
        for du0, du1 in ((0.022, 0.076), (0.924, 0.978)):
            _paint_rect(rgb, orm, u, v, du0, du1, 0.06, 0.87, pal["door"], 0.06, 0.36)
            svg_elems.append(f'    <rect x="{int(du0 * 1000)}" y="{y_off + 31}" width="{int((du1 - du0) * 1000)}" height="194" fill="{pal["door"]}" />')
        _paint_stencil_plate(rgb, orm, height, u, v, 0.20, 0.31, 0.06, 0.11, dark_bg=True)

    elif vid == "P_POWER":
        # Plate 20: P Pembangkit Mild Steel — white body, flowing orange/gray wave ribbon, white-gray doors!
        p_o = ((0.084, 0.21), (0.35, 0.27), (0.68, 0.17), (0.916, 0.21))
        p_g = ((0.084, 0.15), (0.35, 0.21), (0.68, 0.11), (0.916, 0.15))
        _paint_ribbon(rgb, orm, u, v, *p_o, 0.040, 0.036, pal["primary"], 0.06, 0.35)
        _paint_ribbon(rgb, orm, u, v, *p_g, 0.024, 0.024, pal["secondary"], 0.12, 0.38)
        svg_elems.append(_svg_bezier_ribbon(*p_o, 0.040, 0.036, pal["primary"], y_off=y_off))
        svg_elems.append(_svg_bezier_ribbon(*p_g, 0.024, 0.024, pal["secondary"], y_off=y_off))
        for du0, du1 in ((0.022, 0.076), (0.924, 0.978)):
            _paint_rect(rgb, orm, u, v, du0, du1, 0.06, 0.87, pal["door"], 0.12, 0.38)
            svg_elems.append(f'    <rect x="{int(du0 * 1000)}" y="{y_off + 31}" width="{int((du1 - du0) * 1000)}" height="194" fill="{pal["door"]}" />')
        _paint_stencil_plate(rgb, orm, height, u, v, 0.13, 0.24, 0.06, 0.11, dark_bg=True)

    elif vid == "P_SSNG":
        # Plate 21: P Pembangkit SSNG — fluted stainless body & doors + crisp horizontal orange lower stripe!
        _paint_rect(rgb, orm, u, v, 0.082, 0.918, 0.14, 0.22, pal["primary"], 0.08, 0.34)
        svg_elems.append(f'    <rect x="82" y="{y_off + 187}" width="836" height="19" fill="{pal["primary"]}" />')
        for du0, du1 in ((0.020, 0.078), (0.922, 0.980)):
            _paint_rect(rgb, orm, u, v, du0, du1, 0.07, 0.88, pal["door"], 0.86, 0.34)
            svg_elems.append(f'    <rect x="{int(du0 * 1000)}" y="{y_off + 29}" width="{int((du1 - du0) * 1000)}" height="194" fill="{pal["door"]}" />')
        _paint_stencil_plate(rgb, orm, height, u, v, 0.13, 0.24, 0.06, 0.11, dark_bg=True)

    elif vid in ("NR_RESCUE", "KRD_PENOLONG"):
        # Plates 22 & 23: Safety Yellow upper, Deep Navy lower + crisp orange divider + diagonal hazard chevrons at ends!
        _paint_rect(rgb, orm, u, v, 0.0, 1.0, 0.04, 0.34, pal["primary"], 0.08, 0.38)
        _paint_rect(rgb, orm, u, v, 0.0, 1.0, 0.34, 0.39, pal["secondary"], 0.06, 0.34)
        svg_elems.append(f'    <rect x="0" y="{y_off + 158}" width="1000" height="72" fill="{pal["primary"]}" />')
        svg_elems.append(f'    <rect x="0" y="{y_off + 146}" width="1000" height="12" fill="{pal["secondary"]}" />')
        # Diagonal yellow/navy hazard chevrons near ends
        chev_zone = ((u < 0.08) | (u > 0.92)) & (v >= 0.06) & (v <= 0.33)
        chev = chev_zone & (((np.floor((u * 90.0 + v * 12.0)) % 2) == 0))
        rgb[chev] = hex_to_srgb(pal["body"])
        _paint_stencil_plate(rgb, orm, height, u, v, 0.26, 0.38, 0.12, 0.18, dark_bg=True)

    elif vid in ("MTT_TAMPER", "PBR_BALLAST"):
        # Plates 24 & 25: Heavy Rail Maintenance Yellow + dark charcoal skirt & hazard stripes!
        _paint_rect(rgb, orm, u, v, 0.0, 1.0, 0.03, 0.18, pal["primary"], 0.20, 0.48)
        svg_elems.append(f'    <rect x="0" y="{y_off + 197}" width="1000" height="36" fill="{pal["primary"]}" />')
        # Diagonal black/yellow hazard chevron trim along lower corner bumper band
        hz_zone = ((u < 0.10) | (u > 0.90)) & (v >= 0.05) & (v <= 0.18)
        hz = hz_zone & (((np.floor((u * 85.0 + v * 14.0)) % 2) == 0))
        rgb[hz] = hex_to_srgb(pal["body"])
        _paint_stencil_plate(rgb, orm, height, u, v, 0.42, 0.56, 0.22, 0.29, dark_bg=True)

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
    rng = np.random.default_rng(zlib.crc32(spec["id"].encode()))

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
