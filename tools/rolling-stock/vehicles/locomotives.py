"""
Indonesian Diesel Locomotive Builders (V2):
  - CC201 : GE U18C Asymmetric Short-Hood + Raised Chamfered Cab + Long Hood + Co-Co Bogies
  - CC203 : GE U20C Aerodynamic Sloped-Nose Hood Unit + Co-Co Bogies
  - CC206 : GE CM20EMP Symmetrical Full-Width Dual-Cab Mainliner + Co-Co Bogies
  - BB304 : Krupp Compact Offset-Cab Diesel-Hydraulic Flood-Capable + Bo-Bo Bogies
"""

import math
from components.bogies import add_bogie
from components.couplers import add_loco_end_assembly
from components.mesh_utils import bevel_box, chamfered_body_shell, cyl_mesh, join_static_objects, link_obj
from components.wheelsets import RAIL_TOP_Z
from components.windows import add_recessed_louver_bay, add_recessed_window


def _add_rooftop_fan(prefix, y_pos, z_base, radius, mats, static_objs, lod_level=0):
    segs = 14 if lod_level == 0 else (8 if lod_level == 1 else 6)
    link_obj(f"{prefix}_Ring", cyl_mesh(f"{prefix}_RingM", radius, 0.16, mats["roof"], segs, "Z"), (0.0, y_pos, z_base + 0.08), static_list=static_objs)
    if lod_level <= 1:
        link_obj(f"{prefix}_Core", cyl_mesh(f"{prefix}_CoreM", radius * 0.80, 0.18, mats["grille"], segs, "Z"), (0.0, y_pos, z_base + 0.09), static_list=static_objs)


def _add_walkway_handrails(y_start, y_end, x_edge, z_base, mats, static_objs, lod_level=0):
    if lod_level >= 2:
        return
    span = abs(y_end - y_start)
    y_mid = 0.5 * (y_start + y_end)
    post_m = cyl_mesh("WalkPostM", 0.024, 0.94, mats["mech_steel"], 6, "Z")
    rail_m = bevel_box("WalkBarM", 0.038, span, 0.038, mats["mech_steel"], 0.006 if lod_level == 0 else 0.0)
    for side in (-1.0, 1.0):
        rx = side * x_edge
        link_obj(f"WalkTop_{int(side)}", rail_m, (rx, y_mid, z_base + 0.94), static_list=static_objs)
        if lod_level == 0:
            link_obj(f"WalkMid_{int(side)}", rail_m, (rx, y_mid, z_base + 0.52), static_list=static_objs)
        n_posts = max(3, int(span / (1.55 if lod_level == 0 else 2.6)) + 1)
        for i in range(n_posts):
            py = y_start + (y_end - y_start) * (i / max(1, n_posts - 1))
            link_obj(f"WalkPost_{int(side)}_{i}", post_m, (rx, py, z_base + 0.47), static_list=static_objs)


def build_locomotive(spec, mats, lod_level=0):
    vid = spec["id"]
    length_m = float(spec["lengthMeters"])
    half_l = length_m / 2.0
    car_w = float(spec["widthMeters"])
    bogie_y = float(spec["bogiePivotOffsetMeters"])
    base_z = RAIL_TOP_Z + 1.18
    body_h = 2.34

    static_objs = []

    # 1. Heavy structural underframe walkway deck + under-belly diesel fuel tank + air reservoirs
    link_obj(
        "ChassisDeck",
        bevel_box("ChassisM", car_w, length_m - 0.14, 0.34, mats["underframe"], 0.035 if lod_level == 0 else 0.0),
        (0.0, 0.0, RAIL_TOP_Z + 1.01),
        static_list=static_objs,
    )
    link_obj(
        "FuelTank",
        bevel_box("FuelTankM", 2.16, max(3.4, length_m * 0.34), 0.56, mats["underframe"], 0.04 if lod_level == 0 else 0.0),
        (0.0, 0.0, RAIL_TOP_Z + 0.57),
        static_list=static_objs,
    )

    # 2. Bogies (3-axle Co-Co GE for CC201/CC203/CC206, 2-axle Bo-Bo Krupp for BB304)
    add_bogie("FrontBogie", -bogie_y, spec["bogieStyle"], mats, static_objs, lod_level=lod_level)
    add_bogie("RearBogie", bogie_y, spec["bogieStyle"], mats, static_objs, lod_level=lod_level)

    # 3. Crimson-red sloped pilots, buffer beams, corner/marker lights, couplers & end handrails
    add_loco_end_assembly("FrontEnd", -1.0, half_l, car_w, base_z, mats, static_objs, lod_level=lod_level)
    add_loco_end_assembly("RearEnd", 1.0, half_l, car_w, base_z, mats, static_objs, lod_level=lod_level)

    wiper_m = bevel_box("WiperM", 0.028, 0.032, 0.40, mats["rubber"], 0.004)
    mirror_m = bevel_box("MirrorM", 0.14, 0.06, 0.30, mats["underframe"], 0.008)
    roof_hl_m = cyl_mesh("RoofHLM", 0.10, 0.11, mats["headlight"], 10 if lod_level == 0 else 6, "Y")

    if vid == "CC206":
        # Symmetrical Dual-Cab Full-Width GE CM20EMP
        main_l = length_m - 2.6
        link_obj(
            "MainBody",
            chamfered_body_shell(
                "CC206BodyM", car_w - 0.04, main_l, body_h,
                0.28, 0.32, 0.0, mats["livery"],
                (-half_l, half_l), (0.0, body_h), y_offset=0.0,
            ),
            (0.0, 0.0, base_z),
            static_list=static_objs,
        )
        link_obj("RadBlister", bevel_box("CC206BlistM", 2.04, 6.6, 0.24, mats["roof"], 0.04 if lod_level == 0 else 0.0), (0.0, 0.0, base_z + body_h + 0.12), static_list=static_objs)
        for idx, fy in enumerate((-2.4, 0.0, 2.4)):
            _add_rooftop_fan(f"CC206Fan_{idx}", fy, base_z + body_h + 0.18, 0.66, mats, static_objs, lod_level=lod_level)
        link_obj("Exhaust", bevel_box("CC206ExhM", 0.64, 0.96, 0.26, mats["underframe"], 0.03), (0.0, -4.1, base_z + body_h + 0.16), static_list=static_objs)

        for side in (-1.0, 1.0):
            add_recessed_louver_bay(f"CC206RadA_{int(side)}", side, car_w / 2.0 - 0.01, -1.8, base_z + 1.56, 3.0, 0.78, mats, static_objs, lod_level=lod_level, vertical_dividers=False)
            add_recessed_louver_bay(f"CC206RadB_{int(side)}", side, car_w / 2.0 - 0.01, 2.2, base_z + 1.56, 3.4, 0.78, mats, static_objs, lod_level=lod_level, vertical_dividers=False)

        for end in (-1.0, 1.0):
            cab_y = end * (half_l - 0.85)
            link_obj(
                f"Cab_{int(end)}",
                chamfered_body_shell(
                    f"CC206CabM_{int(end)}", car_w - 0.08, 1.48, body_h - 0.04,
                    0.34, 0.36, 0.24, mats["livery"],
                    (-half_l, half_l), (0.0, body_h), y_offset=cab_y, y_flip=(end > 0),
                ),
                (0.0, cab_y, base_z),
                rot=(0.0, 0.0, math.pi if end > 0 else 0.0),
                static_list=static_objs,
            )
            ws_y = end * (half_l - 0.28)
            for wx in (-0.56, 0.56):
                link_obj(f"Wind_{int(end)}_{int(wx * 10)}", bevel_box(f"CGlsM_{int(end)}", 0.94, 0.14, 0.62, mats["glass"], 0.01), (wx, ws_y, base_z + 1.62), rot=(-end * 0.16, 0.0, 0.0), static_list=static_objs)
                if lod_level == 0:
                    link_obj(f"Wiper_{int(end)}_{int(wx * 10)}", wiper_m, (wx, ws_y + end * 0.08, base_z + 1.52), rot=(0.0, 0.22, 0.0), static_list=static_objs)
            link_obj(f"HLPod_{int(end)}", bevel_box(f"HLPodM_{int(end)}", 0.64, 0.20, 0.26, mats["roof"], 0.03), (0.0, end * (half_l - 0.42), base_z + 2.15), static_list=static_objs)
            for hx in (-0.15, 0.15):
                link_obj(f"RoofHL_{int(end)}_{int(hx * 100)}", roof_hl_m, (hx, end * (half_l - 0.32), base_z + 2.15), static_list=static_objs)
            for side in (-1.0, 1.0):
                add_recessed_window(f"CC206CabSide_{int(end)}_{int(side)}", side, car_w / 2.0 - 0.01, end * (half_l - 1.55), base_z + 1.64, 1.08, 0.60, mats, static_objs, lod_level=lod_level, rounded_r=0.04)
                if lod_level == 0:
                    link_obj(f"Mirror_{int(end)}_{int(side)}", mirror_m, (side * (car_w / 2.0 + 0.11), end * (half_l - 0.85), base_z + 1.60), static_list=static_objs)

    elif vid == "CC203":
        # GE U20C Aerodynamic Sloped-Nose Hood Unit
        cab_y = -(half_l - 3.65)
        nose_y = -(half_l - 1.35)
        link_obj(
            "Cab",
            chamfered_body_shell("CC203CabM", car_w - 0.06, 2.75, body_h, 0.34, 0.36, 0.26, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=cab_y),
            (0.0, cab_y, base_z),
            static_list=static_objs,
        )
        link_obj(
            "Nose",
            chamfered_body_shell("CC203NoseM", car_w - 0.24, 2.30, 1.38, 0.24, 0.28, 0.38, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=nose_y),
            (0.0, nose_y, base_z),
            static_list=static_objs,
        )
        for wx in (-0.54, 0.54):
            link_obj(f"Wind_{int(wx * 10)}", bevel_box(f"CC203Gls_{int(wx * 10)}", 0.90, 0.14, 0.62, mats["glass"], 0.01), (wx, -(half_l - 2.22), base_z + 1.70), rot=(0.24, 0.0, 0.0), static_list=static_objs)
            if lod_level == 0:
                link_obj(f"Wiper_{int(wx * 10)}", wiper_m, (wx, -(half_l - 2.13), base_z + 1.60), rot=(0.0, 0.20, 0.0), static_list=static_objs)
        link_obj("HLPod", bevel_box("CC203HLPodM", 0.60, 0.20, 0.26, mats["roof"], 0.03), (0.0, -(half_l - 2.42), base_z + 2.16), static_list=static_objs)
        for hx in (-0.15, 0.15):
            link_obj(f"RoofHL_{int(hx * 100)}", roof_hl_m, (hx, -(half_l - 2.30), base_z + 2.16), static_list=static_objs)

        hood_l = length_m - 5.30
        hood_y = half_l - hood_l / 2.0 - 0.55
        link_obj(
            "LongHood",
            chamfered_body_shell("CC203HoodM", 2.06, hood_l, 2.04, 0.18, 0.20, 0.0, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=hood_y),
            (0.0, hood_y, base_z),
            static_list=static_objs,
        )
        _add_rooftop_fan("CC203Fan1", hood_y + 1.4, base_z + 2.04, 0.64, mats, static_objs, lod_level=lod_level)
        _add_rooftop_fan("CC203Fan2", hood_y + 2.9, base_z + 2.04, 0.64, mats, static_objs, lod_level=lod_level)
        link_obj("Exhaust", bevel_box("CC203ExhM", 0.54, 0.84, 0.28, mats["underframe"], 0.03), (0.0, hood_y - 0.3, base_z + 2.14), static_list=static_objs)
        for side in (-1.0, 1.0):
            add_recessed_window(f"CC203CabW_{int(side)}", side, car_w / 2.0 - 0.02, cab_y, base_z + 1.66, 1.38, 0.60, mats, static_objs, lod_level=lod_level, rounded_r=0.04)
            add_recessed_louver_bay(f"CC203Rad_{int(side)}", side, 1.03, hood_y + 2.0, base_z + 1.46, 3.0, 0.78, mats, static_objs, lod_level=lod_level, vertical_dividers=False)
            add_recessed_louver_bay(f"CC203Eng_{int(side)}", side, 1.03, hood_y - 1.4, base_z + 1.36, 2.4, 0.66, mats, static_objs, lod_level=lod_level, vertical_dividers=False)
        _add_walkway_handrails(-half_l + 5.1, half_l - 0.45, car_w / 2.0 - 0.05, base_z, mats, static_objs, lod_level=lod_level)

    elif vid == "BB304":
        # Krupp Compact Offset-Cab Diesel-Hydraulic Flood-Capable Locomotive
        cab_y = -1.30
        fh_y = -(half_l - 2.15)
        rh_y = half_l - 3.15
        link_obj(
            "Cab",
            chamfered_body_shell("BB304CabM", car_w - 0.08, 2.66, body_h - 0.06, 0.28, 0.30, 0.0, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=cab_y),
            (0.0, cab_y, base_z),
            static_list=static_objs,
        )
        link_obj(
            "FrontHood",
            chamfered_body_shell("BB304FHM", 2.02, 3.60, 1.50, 0.16, 0.18, 0.0, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=fh_y),
            (0.0, fh_y, base_z),
            static_list=static_objs,
        )
        link_obj(
            "RearHood",
            chamfered_body_shell("BB304RHM", 2.02, 5.60, 1.60, 0.16, 0.18, 0.0, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=rh_y),
            (0.0, rh_y, base_z),
            static_list=static_objs,
        )
        link_obj("FloodSnorkel", bevel_box("BB304SnorkM", 0.88, 1.08, 0.48, mats["roof"], 0.03), (0.0, 2.4, base_z + 1.80), static_list=static_objs)
        _add_rooftop_fan("BB304Fan1", 4.3, base_z + 1.60, 0.58, mats, static_objs, lod_level=lod_level)
        for end in (-1.0, 1.0):
            for wx in (-0.50, 0.50):
                link_obj(f"CabGls_{int(end)}_{int(wx * 10)}", bevel_box(f"BBG_{int(end)}", 0.84, 0.12, 0.56, mats["glass"], 0.008), (wx, cab_y + end * 1.32, base_z + 1.66), static_list=static_objs)
            link_obj(f"HoodHL_{int(end)}", roof_hl_m, (0.0, end * (half_l - 0.34), base_z + 1.05), static_list=static_objs)
        for side in (-1.0, 1.0):
            add_recessed_window(f"BB304CabW_{int(side)}", side, car_w / 2.0 - 0.03, cab_y, base_z + 1.66, 1.42, 0.58, mats, static_objs, lod_level=lod_level, rounded_r=0.04)
            add_recessed_louver_bay(f"BB304VentR_{int(side)}", side, 1.01, 3.2, base_z + 1.08, 3.2, 0.62, mats, static_objs, lod_level=lod_level, vertical_dividers=False)
        _add_walkway_handrails(0.2, half_l - 0.4, car_w / 2.0 - 0.05, base_z, mats, static_objs, lod_level=lod_level)
        _add_walkway_handrails(-half_l + 0.4, -2.8, car_w / 2.0 - 0.05, base_z, mats, static_objs, lod_level=lod_level)

    elif vid == "CC205":
        # EMD GT38ACe Heavy Freight: Wide safety cab + sloped short nose + tall long hood + flared rear radiator wings!
        nose_y = -(half_l - 1.55)
        cab_y = -(half_l - 3.95)
        link_obj(
            "WideNose",
            chamfered_body_shell("CC205NoseM", car_w - 0.14, 2.35, 1.48, 0.24, 0.24, 0.16, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=nose_y),
            (0.0, nose_y, base_z),
            static_list=static_objs,
        )
        link_obj(
            "SafetyCab",
            chamfered_body_shell("CC205CabM", car_w - 0.04, 2.85, body_h + 0.10, 0.30, 0.34, 0.0, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=cab_y),
            (0.0, cab_y, base_z),
            static_list=static_objs,
        )
        ws_y = -(half_l - 2.52)
        for wx in (-0.54, 0.54):
            link_obj(f"Wind_{int(wx * 10)}", bevel_box(f"CC205Gls_{int(wx * 10)}", 0.88, 0.14, 0.60, mats["glass"], 0.01), (wx, ws_y, base_z + 1.80), static_list=static_objs)
            if lod_level == 0:
                link_obj(f"Wiper_{int(wx * 10)}", wiper_m, (wx, ws_y - 0.08, base_z + 1.70), rot=(0.0, 0.18, 0.0), static_list=static_objs)
        # Signature center nose headlight pod + cab brow number lights
        link_obj("NoseHLPod", bevel_box("CC205HLPodM", 0.62, 0.20, 0.28, mats["roof"], 0.03), (0.0, nose_y - 1.12, base_z + 1.06), static_list=static_objs)
        for hx in (-0.16, 0.16):
            link_obj(f"NoseHL_{int(hx * 100)}", roof_hl_m, (hx, nose_y - 1.22, base_z + 1.06), static_list=static_objs)

        # Long prime-mover hood + signature flared EMD radiator wings at rear!
        hood_l = length_m - 6.0
        hood_y = half_l - hood_l / 2.0 - 0.55
        link_obj(
            "LongHood",
            chamfered_body_shell("CC205LHM", 2.18, hood_l, 2.24, 0.22, 0.24, 0.0, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=hood_y),
            (0.0, hood_y, base_z),
            static_list=static_objs,
        )
        # Flared EMD radiator overhang wings on upper rear hood
        rad_y = half_l - 2.55
        link_obj(
            "RadiatorWings",
            bevel_box("CC205RadWingM", car_w - 0.18, 3.85, 0.82, mats["roof"], 0.05 if lod_level == 0 else 0.0),
            (0.0, rad_y, base_z + 1.84),
            static_list=static_objs,
        )
        # Dynamic brake blister + 3 heavy rooftop cooling fans
        link_obj("DynBrakeBlister", bevel_box("CC205DynM", 2.48, 2.65, 0.36, mats["roof"], 0.04 if lod_level == 0 else 0.0), (0.0, hood_y - 2.6, base_z + 2.18), static_list=static_objs)
        for idx, fy in enumerate((rad_y - 1.25, rad_y, rad_y + 1.25)):
            _add_rooftop_fan(f"CC205Fan_{idx}", fy, base_z + 2.26, 0.68, mats, static_objs, lod_level=lod_level)
        link_obj("Exhaust", bevel_box("CC205ExhM", 0.62, 1.05, 0.28, mats["underframe"], 0.03), (0.0, hood_y - 0.45, base_z + 2.34), static_list=static_objs)

        for side in (-1.0, 1.0):
            add_recessed_window(f"CC205CabW_{int(side)}", side, car_w / 2.0 - 0.02, cab_y, base_z + 1.80, 1.62, 0.60, mats, static_objs, lod_level=lod_level, rounded_r=0.04)
            if lod_level == 0:
                link_obj(f"Mirror_{int(side)}", mirror_m, (side * (car_w / 2.0 + 0.11), cab_y - 1.02, base_z + 1.72), static_list=static_objs)
            add_recessed_louver_bay(f"CC205Rad_{int(side)}", side, (car_w - 0.18) / 2.0, rad_y, base_z + 1.82, 3.3, 0.62, mats, static_objs, lod_level=lod_level, vertical_dividers=False)
            add_recessed_louver_bay(f"CC205Eng_{int(side)}", side, 1.09, hood_y - 1.8, base_z + 1.48, 3.2, 0.72, mats, static_objs, lod_level=lod_level, vertical_dividers=False)
        _add_walkway_handrails(-half_l + 5.65, half_l - 0.42, car_w / 2.0 - 0.05, base_z, mats, static_objs, lod_level=lod_level)

    else:
        # CC201: Iconic Indonesian GE U18C Asymmetric Short-Hood + Raised Chamfered Cab + Long Engine Hood!
        cab_y = -(half_l - 3.65)
        sh_y = -(half_l - 1.45)
        link_obj(
            "ShortHood",
            chamfered_body_shell("CC201SHM", 1.98, 2.05, 1.38, 0.22, 0.22, 0.0, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=sh_y),
            (0.0, sh_y, base_z),
            static_list=static_objs,
        )
        link_obj(
            "Cab",
            chamfered_body_shell("CC201CabM", car_w - 0.06, 2.58, body_h, 0.36, 0.40, 0.0, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=cab_y),
            (0.0, cab_y, base_z),
            static_list=static_objs,
        )
        ws_y = -(half_l - 2.34)
        for wx in (-0.52, 0.52):
            link_obj(f"Wind_{int(wx * 10)}", bevel_box(f"CC201Gls_{int(wx * 10)}", 0.86, 0.14, 0.58, mats["glass"], 0.01), (wx, ws_y, base_z + 1.72), static_list=static_objs)
            if lod_level == 0:
                link_obj(f"Wiper_{int(wx * 10)}", wiper_m, (wx, ws_y - 0.08, base_z + 1.62), rot=(0.0, 0.20, 0.0), static_list=static_objs)
        for wx in (-1.16, 1.16):
            link_obj(f"CabCornerW_{int(wx * 10)}", bevel_box(f"CC201CW_{int(wx * 10)}", 0.34, 0.14, 0.72, mats["glass"], 0.008), (wx, ws_y, base_z + 1.32), static_list=static_objs)
        # Signature twin circular roof-brow headlights in center housing
        link_obj("HLPod", bevel_box("CC201HLPodM", 0.56, 0.18, 0.26, mats["roof"], 0.03), (0.0, ws_y - 0.04, base_z + 2.17), static_list=static_objs)
        for hx in (-0.14, 0.14):
            link_obj(f"RoofHL_{int(hx * 100)}", roof_hl_m, (hx, ws_y - 0.12, base_z + 2.17), static_list=static_objs)

        hood_l = length_m - 5.25
        hood_y = half_l - hood_l / 2.0 - 0.50
        link_obj(
            "LongHood",
            chamfered_body_shell("CC201LHM", 2.02, hood_l, 2.06, 0.22, 0.24, 0.0, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=hood_y),
            (0.0, hood_y, base_z),
            static_list=static_objs,
        )
        _add_rooftop_fan("CC201Fan1", hood_y + 1.3, base_z + 2.06, 0.62, mats, static_objs, lod_level=lod_level)
        _add_rooftop_fan("CC201Fan2", hood_y + 2.8, base_z + 2.06, 0.62, mats, static_objs, lod_level=lod_level)
        link_obj("Exhaust", bevel_box("CC201ExhM", 0.54, 0.78, 0.28, mats["underframe"], 0.03), (0.0, hood_y - 0.5, base_z + 2.16), static_list=static_objs)

        for side in (-1.0, 1.0):
            add_recessed_window(f"CC201CabW_{int(side)}", side, car_w / 2.0 - 0.02, cab_y, base_z + 1.72, 1.44, 0.58, mats, static_objs, lod_level=lod_level, rounded_r=0.04)
            if lod_level == 0:
                link_obj(f"Mirror_{int(side)}", mirror_m, (side * (car_w / 2.0 + 0.11), cab_y - 0.88, base_z + 1.66), static_list=static_objs)
            add_recessed_louver_bay(f"CC201Rad_{int(side)}", side, 1.01, hood_y + 2.1, base_z + 1.46, 2.8, 0.78, mats, static_objs, lod_level=lod_level, vertical_dividers=False)
            add_recessed_louver_bay(f"CC201Eng_{int(side)}", side, 1.01, hood_y - 1.5, base_z + 1.36, 2.2, 0.66, mats, static_objs, lod_level=lod_level, vertical_dividers=False)
        _add_walkway_handrails(-half_l + 5.05, half_l - 0.40, car_w / 2.0 - 0.05, base_z, mats, static_objs, lod_level=lod_level)

    # Rooftop twin chrome air-horn trumpets seated firmly onto cab roof (zero floating!)
    if lod_level <= 1:
        horn_m = cyl_mesh("HornM", 0.048, 0.42, mats["mech_steel"], 8, "Y")
        horn_y = -1.30 if vid == "BB304" else (-(half_l - 2.1) if vid == "CC206" else (-(half_l - 3.6) if vid == "CC205" else -(half_l - 2.95)))
        horn_z = base_z + body_h + (0.01 if vid == "BB304" else (0.14 if vid == "CC205" else 0.06))
        for hx in (-0.22, 0.22):
            link_obj(f"Horn_{int(hx * 100)}", horn_m, (hx, horn_y, horn_z), static_list=static_objs)

    join_static_objects(static_objs, f"Loco_{vid}")
