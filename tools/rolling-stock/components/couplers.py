"""
Standardized AAR Knuckle Couplers, Air-Brake Hoses, Gangway Bellows,
Locomotive Crimson Pilots (Cowcatchers), Buffer Beams, & Attachment Empties.
"""

import math
import bmesh
from .mesh_utils import add_attachment_empty, apply_box_uv, bevel_box, cyl_mesh, finalize_mesh, is_ultra, link_obj
from .wheelsets import RAIL_TOP_Z

COUPLER_HEIGHT_Z = RAIL_TOP_Z + 0.78  # Standardized Indonesian coupler centerline (~1.09m above ground, 0.78m above railhead)


def _sloped_pilot_mesh(name, width_x, depth_y, height_z, end_sign, mat):
    """Authentic tapered Indonesian crimson-red locomotive V-pilot / cowcatcher skirt."""
    bm = bmesh.new()
    hx = width_x / 2.0
    tip_y = end_sign * depth_y * 0.56
    back_y = -end_sign * depth_y * 0.44
    v_bl = bm.verts.new((-hx * 0.94, back_y, 0.0))
    v_bm = bm.verts.new((0.0, tip_y, 0.0))
    v_br = bm.verts.new((hx * 0.94, back_y, 0.0))
    v_tl = bm.verts.new((-hx, back_y * 0.85, height_z))
    v_tm = bm.verts.new((0.0, tip_y * 0.70, height_z))
    v_tr = bm.verts.new((hx, back_y * 0.85, height_z))
    v_rl = bm.verts.new((-hx * 0.92, -end_sign * depth_y * 0.60, 0.04))
    v_rr = bm.verts.new((hx * 0.92, -end_sign * depth_y * 0.60, 0.04))
    v_rtl = bm.verts.new((-hx * 0.98, -end_sign * depth_y * 0.60, height_z))
    v_rtr = bm.verts.new((hx * 0.98, -end_sign * depth_y * 0.60, height_z))

    bm.faces.new((v_bl, v_bm, v_tm, v_tl))
    bm.faces.new((v_bm, v_br, v_tr, v_tm))
    bm.faces.new((v_tl, v_tm, v_tr, v_rtr, v_rtl))
    bm.faces.new((v_bl, v_rl, v_rr, v_br, v_bm))
    bm.faces.new((v_bl, v_tl, v_rtl, v_rl))
    bm.faces.new((v_br, v_rr, v_rtr, v_tr))
    bm.faces.new((v_rl, v_rtl, v_rtr, v_rr))

    apply_box_uv(bm, uv_scale=0.5)
    return finalize_mesh(name, bm, mat)


def add_coupler_and_hoses(prefix, end_sign, half_len, mats, static_objs, lod_level=0, parent=None):
    """Mounts standardized AAR knuckle coupler, draft pocket, air hoses & Empty anchor."""
    attach_name = "coupler_front" if end_sign < 0 else "coupler_rear"
    coupler_y = end_sign * (half_len + 0.18)
    add_attachment_empty(attach_name, (0.0, coupler_y, COUPLER_HEIGHT_Z), parent=parent)

    # Draft gear pocket + coupler shank + AAR knuckle head
    link_obj(
        f"{prefix}_Shank",
        bevel_box(f"{prefix}_ShankM", 0.20, 0.44, 0.18, mats["underframe"], 0.015 if lod_level == 0 else 0.0),
        (0.0, end_sign * (half_len - 0.02), COUPLER_HEIGHT_Z),
        static_list=static_objs,
    )
    link_obj(
        f"{prefix}_Knuckle",
        bevel_box(f"{prefix}_KnuckM", 0.34, 0.24, 0.28, mats["underframe"], 0.025 if lod_level == 0 else 0.0),
        (0.0, coupler_y, COUPLER_HEIGHT_Z),
        static_list=static_objs,
    )

    # Twin air-brake rubber hoses + safety chains on LOD0
    if lod_level == 0:
        hose_m = cyl_mesh(f"{prefix}_HoseM", 0.026, 0.42, mats["rubber"], 6, "Z")
        for hx in (-0.36, 0.36):
            link_obj(
                f"{prefix}_AirHose_{int(hx * 100)}",
                hose_m,
                (hx, end_sign * (half_len - 0.02), COUPLER_HEIGHT_Z - 0.24),
                rot=(end_sign * 0.22, 0.0, 0.0),
                static_list=static_objs,
            )


def add_coach_gangway(prefix, end_sign, body_half_l, base_z, gangway_style, mats, static_objs, lod_level=0):
    """Adds either classic ribbed rubber accordion bellows or modern smooth pleated vestibule gangway."""
    gy = end_sign * (body_half_l + 0.19)
    if gangway_style == "modern_pleated":
        link_obj(
            f"{prefix}_GangwayOuter",
            bevel_box(f"{prefix}_GWM", 1.72, 0.38, 2.12, mats["gangway"], 0.05 if lod_level == 0 else 0.0),
            (0.0, gy, base_z + 1.08),
            static_list=static_objs,
        )
        if lod_level == 0:
            # Subtle vertical pleat ribs
            rib_m = bevel_box(f"{prefix}_PleatM", 1.76, 0.04, 2.08, mats["underframe"], 0.008)
            for ry in (-0.15, -0.09, -0.03, 0.03, 0.09, 0.15) if is_ultra() else (-0.08, 0.08):
                link_obj(f"{prefix}_Pleat_{int(ry * 100)}", rib_m, (0.0, gy + ry, base_z + 1.08), static_list=static_objs)
    else:
        link_obj(
            f"{prefix}_GangwayClassic",
            bevel_box(f"{prefix}_GWCM", 1.56, 0.34, 2.04, mats["gangway"], 0.04 if lod_level == 0 else 0.0),
            (0.0, gy, base_z + 1.04),
            static_list=static_objs,
        )
    # Recessed black vestibule passage opening on end wall
    link_obj(
        f"{prefix}_Passage",
        bevel_box(f"{prefix}_PassM", 1.04, 0.06, 1.84, mats["rubber"], 0.01),
        (0.0, end_sign * (body_half_l + 0.36), base_z + 1.02),
        static_list=static_objs,
    )


def add_loco_end_assembly(prefix, end_sign, half_l, car_w, base_z, mats, static_objs, lod_level=0, parent=None):
    """
    Locomotive end assembly: crimson-red sloped pilot/cowcatcher skirt, heavy grey buffer beam
    with corner headlights + circular marker lights, coupler + hoses, end steps & safety handrails!
    """
    # Crimson-red sloped V-pilot cowcatcher
    pilot_y = end_sign * (half_l - 0.14)
    link_obj(
        f"{prefix}_Pilot",
        _sloped_pilot_mesh(f"{prefix}_PilotM", car_w - 0.16, 0.66, 0.72, end_sign, mats["pilot_red"]),
        (0.0, pilot_y, RAIL_TOP_Z + 0.14),
        static_list=static_objs,
    )

    # Heavy steel buffer beam
    beam_y = end_sign * (half_l - 0.04)
    beam_z = base_z - 0.18
    link_obj(
        f"{prefix}_BufferBeam",
        bevel_box(f"{prefix}_BufM", car_w + 0.06, 0.24, 0.34, mats["mech_steel"], 0.025 if lod_level == 0 else 0.0),
        (0.0, beam_y, beam_z),
        static_list=static_objs,
    )

    # Standardized coupler + hoses + attachment point
    add_coupler_and_hoses(prefix, end_sign, half_l, mats, static_objs, lod_level=lod_level, parent=parent)

    # Buffer beam headlights & marker lamps
    if lod_level <= 1:
        hl_m = cyl_mesh(f"{prefix}_BufHLM", 0.095, 0.08, mats["headlight"], 10 if lod_level == 0 else 6, "Y")
        mk_w = cyl_mesh(f"{prefix}_MkWM", 0.056, 0.07, mats["headlight"], 8, "Y")
        mk_r = cyl_mesh(f"{prefix}_MkRM", 0.056, 0.07, mats["marker_red"], 8, "Y")
        for hx in (-1.18, 1.18):
            link_obj(f"{prefix}_CornerHL_{int(hx * 100)}", hl_m, (hx, beam_y + end_sign * 0.11, beam_z), static_list=static_objs)
        if lod_level == 0:
            for idx, mx in enumerate((-0.82, -0.58, -0.34, 0.34, 0.58, 0.82)):
                use_m = mk_r if idx in (2, 3) else mk_w
                link_obj(f"{prefix}_Marker_{idx}", use_m, (mx, beam_y + end_sign * 0.11, beam_z), static_list=static_objs)

    # Front/rear boarding corner stairwells + end safety handrail loops
    if lod_level <= 1:
        step_m = bevel_box(f"{prefix}_StepM", 0.38, 0.36, 0.42, mats["underframe"], 0.012)
        for sx in (-1.0, 1.0):
            link_obj(f"{prefix}_Step_{int(sx)}", step_m, (sx * (car_w / 2.0 - 0.22), end_sign * (half_l - 0.56), RAIL_TOP_Z + 0.52), static_list=static_objs)
    if lod_level == 0:
        post_m = cyl_mesh(f"{prefix}_EndPostM", 0.025, 1.04, mats["mech_steel"], 6, "Z")
        bar_m = bevel_box(f"{prefix}_EndBarM", 0.48, 0.045, 0.045, mats["mech_steel"], 0.008)
        for rx in (-1.28, -0.82, 0.82, 1.28):
            link_obj(f"{prefix}_Post_{int(rx * 100)}", post_m, (rx, end_sign * (half_l - 0.14), base_z + 0.48), static_list=static_objs)
        for rx in (-1.05, 1.05):
            link_obj(f"{prefix}_TopBar_{int(rx * 100)}", bar_m, (rx, end_sign * (half_l - 0.14), base_z + 0.98), static_list=static_objs)
            link_obj(f"{prefix}_MidBar_{int(rx * 100)}", bar_m, (rx, end_sign * (half_l - 0.14), base_z + 0.56), static_list=static_objs)
