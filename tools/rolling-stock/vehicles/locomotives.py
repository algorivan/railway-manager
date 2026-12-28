"""
Indonesian Diesel Locomotive Builders (Vol. 02 — All 6 Companion Locomotives):
  - CC201 (Plate 11): GE U18C Asymmetric Short-Hood + Raised Chamfered Cab + Long Hood + Co-Co Bogies
  - CC203 (Plate 12): GE U20C Aerodynamic Sloped-Nose Hood Unit + Co-Co Bogies
  - CC205 (Plate 13): EMD GT38ACe Heavy-Haul Wide-Nose + Long Rear 3-Fan Radiator Section + Co-Co Radial Bogies
  - CC206 (Plate 14): GE CM20EMP Symmetrical Full-Width Dual-Cab Mainliner + Co-Co Bogies
  - BB303 (Plate 15): Henschel DHG 1000 BB Asymmetric Off-Center Raised Cab White/Orange + Bo-Bo Bogies
  - BB304 (Plate 16): Krupp M1500BB Heritage Cream/Dark-Green V-Chevron + Leaf-Spring Bo-Bo Bogies

Structured cleanly via `VehicleAssembly` into toggleable Blender collections & GLB meshes:
  `Body`, `Roof`, `Glass`, `Interior`, `Doors`, `Underframe`, `Bogie_Front`, `Bogie_Rear`,
  `WheelSet_*`, `Coupler_Front`, `Coupler_Rear`, `Decal`.
"""

import math
from components.bogies import add_bogie
from components.couplers import add_loco_end_assembly
from components.interior import add_loco_cab_interior
from components.mesh_utils import VehicleAssembly, bevel_box, chamfered_body_shell, cyl_mesh, is_ultra, link_obj
from components.passenger_doors import add_loco_cab_door
from components.ultra_detail import add_ultra_loco_detail, fan_guard
from components.wheelsets import RAIL_TOP_Z
from components.windows import add_recessed_louver_bay, add_recessed_window


def _add_rooftop_fan(prefix, y_pos, z_base, radius, mats, bucket, lod_level=0):
    segs = 14 if lod_level == 0 else (8 if lod_level == 1 else 6)
    link_obj(f"{prefix}_Ring", cyl_mesh(f"{prefix}_RingM", radius, 0.16, mats["roof"], segs, "Z"), (0.0, y_pos, z_base + 0.08), static_list=bucket)
    if lod_level <= 1:
        link_obj(f"{prefix}_Core", cyl_mesh(f"{prefix}_CoreM", radius * 0.80, 0.18, mats["grille"], segs, "Z"), (0.0, y_pos, z_base + 0.09), static_list=bucket)
    if is_ultra():
        fan_guard(prefix, 0.0, y_pos, z_base + 0.18, radius * 0.90, mats, bucket)


def _add_walkway_handrails(y_start, y_end, x_edge, z_base, mats, bucket, lod_level=0):
    if lod_level >= 2:
        return
    span = abs(y_end - y_start)
    y_mid = 0.5 * (y_start + y_end)
    post_m = cyl_mesh("WalkPostM", 0.024, 0.94, mats["mech_steel"], 6, "Z")
    rail_m = bevel_box("WalkBarM", 0.038, span, 0.038, mats["mech_steel"], 0.006 if lod_level == 0 else 0.0)
    for side in (-1.0, 1.0):
        rx = side * x_edge
        link_obj(f"WalkTop_{int(side)}", rail_m, (rx, y_mid, z_base + 0.94), static_list=bucket)
        if lod_level == 0:
            link_obj(f"WalkMid_{int(side)}", rail_m, (rx, y_mid, z_base + 0.52), static_list=bucket)
        n_posts = max(3, int(span / (1.55 if lod_level == 0 else 2.6)) + 1)
        for i in range(n_posts):
            py = y_start + (y_end - y_start) * (i / max(1, n_posts - 1))
            link_obj(f"WalkPost_{int(side)}_{i}", post_m, (rx, py, z_base + 0.47), static_list=bucket)


def build_locomotive(spec, mats, lod_level=0, keep_editable=False):
    vid = spec["id"]
    length_m = float(spec["lengthMeters"])
    half_l = length_m / 2.0
    car_w = float(spec["widthMeters"])
    bogie_y = float(spec["bogiePivotOffsetMeters"])
    base_z = RAIL_TOP_Z + 1.18
    body_h = 2.34

    asm = VehicleAssembly(vid)
    body_b = asm.bucket("body")
    roof_b = asm.bucket("roof")
    glass_b = asm.bucket("glass")
    doors_b = asm.bucket("doors")
    uf_b = asm.bucket("underframe")
    decal_b = asm.bucket("decals")

    # 1. Heavy structural underframe walkway deck + under-belly diesel fuel tank + air reservoirs
    link_obj(
        "ChassisDeck",
        bevel_box("ChassisM", car_w, length_m - 0.14, 0.34, mats["underframe"], 0.035 if lod_level == 0 else 0.0),
        (0.0, 0.0, RAIL_TOP_Z + 1.01),
        static_list=uf_b,
    )
    link_obj(
        "FuelTank",
        bevel_box("FuelTankM", 2.18, max(3.0, length_m * 0.34), 0.56, mats["underframe"], 0.04 if lod_level == 0 else 0.0),
        (0.0, 0.0, RAIL_TOP_Z + 0.57),
        static_list=uf_b,
    )
    if lod_level == 0:
        # Side air brake tanks tucked along fuel tank
        air_m = cyl_mesh("LocoAirM", 0.16, 1.85, mats["mech_steel"], 8, "Y")
        for sx in (-1.12, 1.12):
            link_obj(f"LocoAir_{int(sx * 100)}", air_m, (sx, 0.0, RAIL_TOP_Z + 0.72), static_list=uf_b)

    # 2. Bogies (Co-Co 3-axle GE/EMD or Bo-Bo 2-axle Henschel/Krupp leaf-spring)
    asm.set_bogie_pivots(bogie_y)
    add_bogie("FrontBogie", -bogie_y, spec["bogieStyle"], mats, asm.bucket("bogie_front"), lod_level=lod_level)
    add_bogie("RearBogie", bogie_y, spec["bogieStyle"], mats, asm.bucket("bogie_rear"), lod_level=lod_level)

    # 3. Red sloped pilots, buffer beams, marker lights, couplers & end handrails
    add_loco_end_assembly("FrontEnd", -1.0, half_l, car_w, base_z, mats, asm.bucket("coupler_front"), lod_level=lod_level)
    add_loco_end_assembly("RearEnd", 1.0, half_l, car_w, base_z, mats, asm.bucket("coupler_rear"), lod_level=lod_level)

    wiper_m = bevel_box("WiperM", 0.028, 0.032, 0.40, mats["rubber"], 0.004)
    mirror_m = bevel_box("MirrorM", 0.14, 0.06, 0.30, mats["underframe"], 0.008)
    roof_hl_m = cyl_mesh("RoofHLM", 0.10, 0.11, mats["headlight"], 10 if lod_level == 0 else 6, "Y")

    def add_cab_door(name, side, x, y, z):
        add_loco_cab_door(name, side, x, y, z, half_l, base_z, body_h, mats, doors_b, lod_level=lod_level)

    cab_ys_for_int = []

    if vid == "CC206":
        main_l = length_m - 2.6
        link_obj(
            "MainBody",
            chamfered_body_shell("CC206BodyM", car_w - 0.04, main_l, body_h, 0.28, 0.32, 0.0, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=0.0),
            (0.0, 0.0, base_z),
            static_list=body_b,
        )
        link_obj("RoofDeck", bevel_box("CC206RoofM", 2.26, main_l + 1.0, 0.10, mats["roof"], 0.02), (0.0, 0.0, base_z + body_h + 0.03), static_list=roof_b)
        link_obj("RadBlister", bevel_box("CC206BlistM", 2.04, 6.6, 0.24, mats["roof"], 0.04 if lod_level == 0 else 0.0), (0.0, 0.0, base_z + body_h + 0.14), static_list=roof_b)
        for idx, fy in enumerate((-2.4, 0.0, 2.4)):
            _add_rooftop_fan(f"CC206Fan_{idx}", fy, base_z + body_h + 0.20, 0.66, mats, roof_b, lod_level=lod_level)
        link_obj("Exhaust", bevel_box("CC206ExhM", 0.64, 0.96, 0.26, mats["underframe"], 0.03), (0.0, -4.1, base_z + body_h + 0.18), static_list=roof_b)

        for side in (-1.0, 1.0):
            add_recessed_louver_bay(f"CC206RadA_{int(side)}", side, car_w / 2.0 - 0.01, -1.8, base_z + 1.56, 3.0, 0.78, mats, body_b, lod_level=lod_level, vertical_dividers=False)
            add_recessed_louver_bay(f"CC206RadB_{int(side)}", side, car_w / 2.0 - 0.01, 2.2, base_z + 1.56, 3.4, 0.78, mats, body_b, lod_level=lod_level, vertical_dividers=False)

        for end in (-1.0, 1.0):
            cab_y = end * (half_l - 0.85)
            cab_ys_for_int.append(cab_y)
            link_obj(
                f"Cab_{int(end)}",
                chamfered_body_shell(f"CC206CabM_{int(end)}", car_w - 0.08, 1.48, body_h - 0.04, 0.34, 0.36, 0.24, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=cab_y, y_flip=(end > 0)),
                (0.0, cab_y, base_z),
                rot=(0.0, 0.0, math.pi if end > 0 else 0.0),
                static_list=body_b,
            )
            ws_y = end * (half_l - 0.28)
            for wx in (-0.56, 0.56):
                link_obj(f"Wind_{int(end)}_{int(wx * 10)}", bevel_box(f"CGlsM_{int(end)}", 0.94, 0.14, 0.62, mats["glass"], 0.01), (wx, ws_y, base_z + 1.62), rot=(end * 0.103, 0.0, 0.0), static_list=glass_b)
                if lod_level == 0:
                    link_obj(f"Wiper_{int(end)}_{int(wx * 10)}", wiper_m, (wx, ws_y + end * 0.08, base_z + 1.52), rot=(0.0, 0.22, 0.0), static_list=body_b)
            link_obj(f"HLPod_{int(end)}", bevel_box(f"HLPodM_{int(end)}", 0.64, 0.20, 0.26, mats["roof"], 0.03), (0.0, end * (half_l - 0.42), base_z + 2.15), static_list=roof_b)
            for hx in (-0.15, 0.15):
                link_obj(f"RoofHL_{int(end)}_{int(hx * 100)}", roof_hl_m, (hx, end * (half_l - 0.32), base_z + 2.15), static_list=decal_b)
            for side in (-1.0, 1.0):
                add_recessed_window(f"CC206CabSide_{int(end)}_{int(side)}", side, car_w / 2.0 - 0.01, end * (half_l - 1.55), base_z + 1.64, 1.08, 0.60, mats, body_b, lod_level=lod_level, rounded_r=0.04, glass_bucket=glass_b)
                add_cab_door(f"CC206Door_{int(end)}_{int(side)}", side, (car_w / 2.0 - 0.01), end * (half_l - 2.46), base_z + 1.02)
                if lod_level == 0:
                    link_obj(f"Mirror_{int(end)}_{int(side)}", mirror_m, (side * (car_w / 2.0 + 0.11), end * (half_l - 0.85), base_z + 1.60), static_list=body_b)

    elif vid == "CC203":
        cab_y = -(half_l - 3.65)
        nose_y = -(half_l - 1.35)
        cab_ys_for_int.append(cab_y)
        link_obj("Cab", chamfered_body_shell("CC203CabM", car_w - 0.06, 2.75, body_h, 0.34, 0.36, 0.26, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=cab_y), (0.0, cab_y, base_z), static_list=body_b)
        link_obj("Nose", chamfered_body_shell("CC203NoseM", car_w - 0.24, 2.30, 1.38, 0.24, 0.28, 0.38, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=nose_y), (0.0, nose_y, base_z), static_list=body_b)
        link_obj("CabRoof", bevel_box("CC203CabRM", 2.22, 2.65, 0.10, mats["roof"], 0.02), (0.0, cab_y + 0.1, base_z + body_h + 0.03), static_list=roof_b)
        for wx in (-0.54, 0.54):
            link_obj(f"Wind_{int(wx * 10)}", bevel_box(f"CC203Gls_{int(wx * 10)}", 0.90, 0.14, 0.62, mats["glass"], 0.01), (wx, -(half_l - 2.45), base_z + 1.70), rot=(-0.11, 0.0, 0.0), static_list=glass_b)
            if lod_level == 0:
                link_obj(f"Wiper_{int(wx * 10)}", wiper_m, (wx, -(half_l - 2.36), base_z + 1.60), rot=(0.0, 0.20, 0.0), static_list=body_b)
        link_obj("HLPod", bevel_box("CC203HLPodM", 0.60, 0.20, 0.26, mats["roof"], 0.03), (0.0, -(half_l - 2.42), base_z + 2.16), static_list=roof_b)
        for hx in (-0.15, 0.15):
            link_obj(f"RoofHL_{int(hx * 100)}", roof_hl_m, (hx, -(half_l - 2.30), base_z + 2.16), static_list=decal_b)

        hood_l = length_m - 5.30
        hood_y = half_l - hood_l / 2.0 - 0.55
        link_obj("LongHood", chamfered_body_shell("CC203HoodM", 2.06, hood_l, 2.04, 0.18, 0.20, 0.0, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=hood_y), (0.0, hood_y, base_z), static_list=body_b)
        link_obj("HoodRoof", bevel_box("CC203HoodRM", 1.72, hood_l - 0.1, 0.08, mats["roof"], 0.02), (0.0, hood_y, base_z + 2.06), static_list=roof_b)
        _add_rooftop_fan("CC203Fan1", hood_y + 1.4, base_z + 2.06, 0.64, mats, roof_b, lod_level=lod_level)
        _add_rooftop_fan("CC203Fan2", hood_y + 2.9, base_z + 2.06, 0.64, mats, roof_b, lod_level=lod_level)
        link_obj("Exhaust", bevel_box("CC203ExhM", 0.54, 0.84, 0.28, mats["underframe"], 0.03), (0.0, hood_y - 0.3, base_z + 2.16), static_list=roof_b)
        for side in (-1.0, 1.0):
            add_recessed_window(f"CC203CabW_{int(side)}", side, car_w / 2.0 - 0.02, cab_y - 0.28, base_z + 1.66, 1.10, 0.60, mats, body_b, lod_level=lod_level, rounded_r=0.04, glass_bucket=glass_b)
            add_cab_door(f"CC203Door_{int(side)}", side, (car_w / 2.0 - 0.02), cab_y + 0.96, base_z + 1.02)
            add_recessed_louver_bay(f"CC203Rad_{int(side)}", side, 1.03, hood_y + 2.0, base_z + 1.46, 3.0, 0.78, mats, body_b, lod_level=lod_level, vertical_dividers=False)
            add_recessed_louver_bay(f"CC203Eng_{int(side)}", side, 1.03, hood_y - 1.4, base_z + 1.36, 2.4, 0.66, mats, body_b, lod_level=lod_level, vertical_dividers=False)
        _add_walkway_handrails(-half_l + 5.1, half_l - 0.45, car_w / 2.0 - 0.05, base_z, mats, body_b, lod_level=lod_level)

    elif vid in ("BB303", "BB304"):
        # Plate 15 (BB 303 Henschel white/orange) & Plate 16 (BB 304 Krupp heritage cream/dark-green V-chevron)!
        is_303 = vid == "BB303"
        cab_y = 1.95 if is_303 else -1.15
        cab_ys_for_int.append(cab_y)
        fh_len = 6.20 if is_303 else 3.70
        rh_len = 2.65 if is_303 else 5.55
        fh_y = -(half_l - fh_len / 2.0 - 0.35)
        rh_y = half_l - rh_len / 2.0 - 0.35

        link_obj("Cab", chamfered_body_shell(f"{vid}CabM", car_w - 0.08, 2.55, body_h - 0.06, 0.28, 0.30, 0.0, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=cab_y), (0.0, cab_y, base_z), static_list=body_b)
        link_obj("CabRoof", bevel_box(f"{vid}CabRM", 2.18, 2.55, 0.10, mats["roof"], 0.02), (0.0, cab_y, base_z + body_h - 0.03), static_list=roof_b)
        link_obj("FrontHood", chamfered_body_shell(f"{vid}FHM", 1.96, fh_len, 1.56, 0.16, 0.18, 0.0, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=fh_y), (0.0, fh_y, base_z), static_list=body_b)
        link_obj("RearHood", chamfered_body_shell(f"{vid}RHM", 1.96, rh_len, 1.52 if is_303 else 1.62, 0.16, 0.18, 0.0, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=rh_y), (0.0, rh_y, base_z), static_list=body_b)
        link_obj("HoodRoofF", bevel_box(f"{vid}HRFM", 1.64, fh_len - 0.1, 0.08, mats["roof"], 0.02), (0.0, fh_y, base_z + 1.58), static_list=roof_b)
        link_obj("HoodRoofR", bevel_box(f"{vid}HRRM", 1.64, rh_len - 0.1, 0.08, mats["roof"], 0.02), (0.0, rh_y, base_z + (1.54 if is_303 else 1.64)), static_list=roof_b)

        # Rooftop radiator fan & cylindrical exhaust silencer on long hood
        fan_y = fh_y - 1.35 if is_303 else rh_y + 1.15
        muf_y = fh_y + 1.25 if is_303 else rh_y - 1.15
        _add_rooftop_fan(f"{vid}Fan1", fan_y, base_z + 1.60, 0.56, mats, roof_b, lod_level=lod_level)
        link_obj("ExhaustMuffler", cyl_mesh(f"{vid}MufM", 0.22, 1.35, mats["underframe"], 10 if lod_level == 0 else 6, "Y"), (0.0, muf_y, base_z + 1.78), static_list=roof_b)

        for end in (-1.0, 1.0):
            for wx in (-0.50, 0.50):
                link_obj(f"CabGls_{int(end)}_{int(wx * 10)}", bevel_box(f"{vid}BG_{int(end)}", 0.82, 0.12, 0.56, mats["glass"], 0.008), (wx, cab_y + end * 1.26, base_z + 1.66), static_list=glass_b)
            link_obj(f"HoodHL_{int(end)}", roof_hl_m, (0.0, end * (half_l - 0.34), base_z + 1.08), static_list=decal_b)

        # BB 304 heritage front & rear cream V-chevron badge plate (Plate 16!)
        if not is_303 and "heritage_green" in mats:
            for end in (-1.0, 1.0):
                link_obj(f"BB304Grn_{int(end)}", bevel_box(f"BB304GrnM_{int(end)}", 1.88, 0.05, 0.78, mats["heritage_green"], 0.0), (0.0, end * (half_l - 0.33), base_z + 0.44), static_list=decal_b)
                # Crisp twin angled cream V-chevron bars on nose!
                for sx in (-1.0, 1.0):
                    link_obj(f"BB304V_{int(end)}_{int(sx)}", bevel_box(f"BB304VM_{int(end)}_{int(sx)}", 0.88, 0.06, 0.14, mats["int_headrest_cream"], 0.0), (sx * 0.36, end * (half_l - 0.31), base_z + 0.56), rot=(0.0, sx * 0.42, 0.0), static_list=decal_b)

        for side in (-1.0, 1.0):
            add_recessed_window(f"{vid}CabW_{int(side)}", side, car_w / 2.0 - 0.03, cab_y + 0.34, base_z + 1.66, 1.30, 0.58, mats, body_b, lod_level=lod_level, rounded_r=0.04, glass_bucket=glass_b)
            add_cab_door(f"{vid}CabDoor_{int(side)}", side, (car_w / 2.0 - 0.03), cab_y - 0.82, base_z + 0.98)
            if is_303:
                # Henschel BB 303: long front hood with 3 distinct dark louver bays!
                for idx, ly in enumerate((-4.6, -2.8, -1.0)):
                    add_recessed_louver_bay(f"BB303Lv_{int(side)}_{idx}", side, 0.98, ly, base_z + 1.02, 1.45, 0.68, mats, body_b, lod_level=lod_level, vertical_dividers=False)
            else:
                add_recessed_louver_bay(f"BB304VentR_{int(side)}", side, 0.98, 3.2, base_z + 1.08, 3.4, 0.64, mats, body_b, lod_level=lod_level, vertical_dividers=False)
                add_recessed_louver_bay(f"BB304VentF_{int(side)}", side, 0.98, -4.4, base_z + 1.04, 1.9, 0.58, mats, body_b, lod_level=lod_level, vertical_dividers=False)
        _add_walkway_handrails(-half_l + 0.4, cab_y - 1.35, car_w / 2.0 - 0.05, base_z, mats, body_b, lod_level=lod_level)
        _add_walkway_handrails(cab_y + 1.35, half_l - 0.4, car_w / 2.0 - 0.05, base_z, mats, body_b, lod_level=lod_level)

    elif vid == "CC205":
        nose_y = -(half_l - 1.55)
        cab_y = -(half_l - 3.95)
        cab_ys_for_int.append(cab_y)
        link_obj("WideNose", chamfered_body_shell("CC205NoseM", car_w - 0.14, 2.35, 1.48, 0.24, 0.24, 0.16, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=nose_y), (0.0, nose_y, base_z), static_list=body_b)
        link_obj("SafetyCab", chamfered_body_shell("CC205CabM", car_w - 0.04, 2.85, body_h + 0.10, 0.30, 0.34, 0.0, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=cab_y), (0.0, cab_y, base_z), static_list=body_b)
        link_obj("CabRoof", bevel_box("CC205CabRM", 2.30, 2.80, 0.10, mats["roof"], 0.02), (0.0, cab_y, base_z + body_h + 0.12), static_list=roof_b)
        ws_y = -(half_l - 2.52)
        for wx in (-0.54, 0.54):
            link_obj(f"Wind_{int(wx * 10)}", bevel_box(f"CC205Gls_{int(wx * 10)}", 0.88, 0.14, 0.60, mats["glass"], 0.01), (wx, ws_y, base_z + 1.80), static_list=glass_b)
            if lod_level == 0:
                link_obj(f"Wiper_{int(wx * 10)}", wiper_m, (wx, ws_y - 0.08, base_z + 1.70), rot=(0.0, 0.18, 0.0), static_list=body_b)
        link_obj("NoseHLPod", bevel_box("CC205HLPodM", 0.62, 0.20, 0.28, mats["roof"], 0.03), (0.0, nose_y - 1.12, base_z + 1.06), static_list=body_b)
        for hx in (-0.16, 0.16):
            link_obj(f"NoseHL_{int(hx * 100)}", roof_hl_m, (hx, nose_y - 1.22, base_z + 1.06), static_list=decal_b)

        hood_l = length_m - 6.0
        hood_y = half_l - hood_l / 2.0 - 0.55
        link_obj("LongHood", chamfered_body_shell("CC205LHM", 2.18, hood_l, 2.24, 0.22, 0.24, 0.0, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=hood_y), (0.0, hood_y, base_z), static_list=body_b)
        rad_y = half_l - 2.65
        link_obj("RadiatorWings", bevel_box("CC205RadWingM", car_w - 0.18, 4.35, 0.82, mats["roof"], 0.05 if lod_level == 0 else 0.0), (0.0, rad_y, base_z + 1.84), static_list=roof_b)
        link_obj("DynBrakeBlister", bevel_box("CC205DynM", 2.48, 2.65, 0.36, mats["roof"], 0.04 if lod_level == 0 else 0.0), (0.0, hood_y - 2.6, base_z + 2.18), static_list=roof_b)
        # Signature 3 large circular roof cooling fans on rear radiator section (Plate 13!)
        for idx, fy in enumerate((rad_y - 1.45, rad_y, rad_y + 1.45)):
            _add_rooftop_fan(f"CC205Fan_{idx}", fy, base_z + 2.26, 0.72, mats, roof_b, lod_level=lod_level)
        link_obj("Exhaust", bevel_box("CC205ExhM", 0.62, 1.05, 0.28, mats["underframe"], 0.03), (0.0, hood_y - 0.45, base_z + 2.34), static_list=roof_b)

        for side in (-1.0, 1.0):
            add_recessed_window(f"CC205CabW_{int(side)}", side, car_w / 2.0 - 0.02, cab_y - 0.22, base_z + 1.80, 1.50, 0.60, mats, body_b, lod_level=lod_level, rounded_r=0.04, glass_bucket=glass_b)
            add_cab_door(f"CC205Door_{int(side)}", side, (car_w / 2.0 - 0.02), cab_y + 1.05, base_z + 1.02)
            if lod_level == 0:
                link_obj(f"Mirror_{int(side)}", mirror_m, (side * (car_w / 2.0 + 0.11), cab_y - 1.02, base_z + 1.72), static_list=body_b)
            add_recessed_louver_bay(f"CC205Rad_{int(side)}", side, (car_w - 0.18) / 2.0, rad_y, base_z + 1.82, 3.8, 0.64, mats, body_b, lod_level=lod_level, vertical_dividers=False)
            add_recessed_louver_bay(f"CC205Eng_{int(side)}", side, 1.09, hood_y - 1.8, base_z + 1.48, 3.2, 0.72, mats, body_b, lod_level=lod_level, vertical_dividers=False)
        _add_walkway_handrails(-half_l + 5.65, half_l - 0.42, car_w / 2.0 - 0.05, base_z, mats, body_b, lod_level=lod_level)

    else:
        # CC201 (Plate 11): GE U18C Asymmetric Short-Hood + Raised Chamfered Cab + Long Engine Hood
        cab_y = -(half_l - 3.65)
        sh_y = -(half_l - 1.45)
        cab_ys_for_int.append(cab_y)
        link_obj("ShortHood", chamfered_body_shell("CC201SHM", 1.98, 2.05, 1.38, 0.22, 0.22, 0.0, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=sh_y), (0.0, sh_y, base_z), static_list=body_b)
        link_obj("Cab", chamfered_body_shell("CC201CabM", car_w - 0.06, 2.58, body_h, 0.36, 0.40, 0.0, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=cab_y), (0.0, cab_y, base_z), static_list=body_b)
        link_obj("CabRoof", bevel_box("CC201CabRM", 2.18, 2.52, 0.10, mats["roof"], 0.02), (0.0, cab_y, base_z + body_h + 0.03), static_list=roof_b)
        ws_y = -(half_l - 2.34)
        for wx in (-0.52, 0.52):
            link_obj(f"Wind_{int(wx * 10)}", bevel_box(f"CC201Gls_{int(wx * 10)}", 0.86, 0.14, 0.58, mats["glass"], 0.01), (wx, ws_y, base_z + 1.72), static_list=glass_b)
            if lod_level == 0:
                link_obj(f"Wiper_{int(wx * 10)}", wiper_m, (wx, ws_y - 0.08, base_z + 1.62), rot=(0.0, 0.20, 0.0), static_list=body_b)
        for wx in (-1.16, 1.16):
            link_obj(f"CabCornerW_{int(wx * 10)}", bevel_box(f"CC201CW_{int(wx * 10)}", 0.34, 0.14, 0.72, mats["glass"], 0.008), (wx, ws_y, base_z + 1.32), static_list=glass_b)
        link_obj("HLPod", bevel_box("CC201HLPodM", 0.56, 0.18, 0.26, mats["roof"], 0.03), (0.0, ws_y - 0.04, base_z + 2.17), static_list=roof_b)
        for hx in (-0.14, 0.14):
            link_obj(f"RoofHL_{int(hx * 100)}", roof_hl_m, (hx, ws_y - 0.12, base_z + 2.17), static_list=decal_b)

        hood_l = length_m - 5.25
        hood_y = half_l - hood_l / 2.0 - 0.50
        link_obj("LongHood", chamfered_body_shell("CC201LHM", 2.02, hood_l, 2.06, 0.22, 0.24, 0.0, mats["livery"], (-half_l, half_l), (0.0, body_h), y_offset=hood_y), (0.0, hood_y, base_z), static_list=body_b)
        link_obj("HoodRoof", bevel_box("CC201HoodRM", 1.68, hood_l - 0.1, 0.08, mats["roof"], 0.02), (0.0, hood_y, base_z + 2.08), static_list=roof_b)
        _add_rooftop_fan("CC201Fan1", hood_y + 1.3, base_z + 2.08, 0.62, mats, roof_b, lod_level=lod_level)
        _add_rooftop_fan("CC201Fan2", hood_y + 2.8, base_z + 2.08, 0.62, mats, roof_b, lod_level=lod_level)
        link_obj("Exhaust", bevel_box("CC201ExhM", 0.54, 0.78, 0.28, mats["underframe"], 0.03), (0.0, hood_y - 0.5, base_z + 2.18), static_list=roof_b)

        for side in (-1.0, 1.0):
            add_recessed_window(f"CC201CabW_{int(side)}", side, car_w / 2.0 - 0.02, cab_y - 0.28, base_z + 1.72, 1.28, 0.58, mats, body_b, lod_level=lod_level, rounded_r=0.04, glass_bucket=glass_b)
            add_cab_door(f"CC201Door_{int(side)}", side, (car_w / 2.0 - 0.02), cab_y + 0.90, base_z + 1.02)
            if lod_level == 0:
                link_obj(f"Mirror_{int(side)}", mirror_m, (side * (car_w / 2.0 + 0.11), cab_y - 0.88, base_z + 1.66), static_list=body_b)
            add_recessed_louver_bay(f"CC201Rad_{int(side)}", side, 1.01, hood_y + 2.1, base_z + 1.46, 2.8, 0.78, mats, body_b, lod_level=lod_level, vertical_dividers=False)
            add_recessed_louver_bay(f"CC201Eng_{int(side)}", side, 1.01, hood_y - 1.5, base_z + 1.36, 2.2, 0.66, mats, body_b, lod_level=lod_level, vertical_dividers=False)
        _add_walkway_handrails(-half_l + 5.05, half_l - 0.40, car_w / 2.0 - 0.05, base_z, mats, body_b, lod_level=lod_level)

    # Cab interior (driver console & seats) inspectable when hiding Roof!
    add_loco_cab_interior(cab_ys_for_int, base_z, mats, asm.bucket("interior"), lod_level=lod_level)

    # Rooftop twin chrome air-horn trumpets seated firmly onto cab roof
    if lod_level <= 1:
        horn_m = cyl_mesh("HornM", 0.048, 0.42, mats["mech_steel"], 8, "Y")
        horn_y = 1.95 if vid == "BB303" else (-1.15 if vid == "BB304" else (-(half_l - 2.1) if vid == "CC206" else (-(half_l - 3.6) if vid == "CC205" else -(half_l - 2.95))))
        horn_z = base_z + body_h + (0.04 if vid in ("BB303", "BB304") else (0.18 if vid == "CC205" else 0.10))
        for hx in (-0.22, 0.22):
            link_obj(f"Horn_{int(hx * 100)}", horn_m, (hx, horn_y, horn_z), static_list=roof_b)

    if is_ultra():
        add_ultra_loco_detail(spec, asm, length_m, car_w, base_z, body_h, mats)

    if keep_editable:
        asm.move_all_to_collections()
        return asm
    return asm.join_by_category(lod_level=lod_level)
