"""
Generation-Distinct Recessed 3D Window & Industrial Ventilation Louver Library:
  - classic_economy            : K3 106 — 10 narrow recessed split-transom windows w/ rubber gaskets
  - classic_executive          : K1 Gen 1 — 8 spacious wide-framed executive windows w/ curtain mullions
  - airplane_style             : K1 Gen 2 — 10 signature rounded-oval 'jendela pesawat' windows!
  - premium_ss                 : K3 80 — 9 modern dark flush windows w/ slim vertical stainless mullions
  - new_generation             : K3 NG 72 / K1 Gen 3 — Sleek panoramic dark-glass ribbon + dual LED PID housings
  - luxury_suite               : LX 22 — 6 spacious private-compartment suite windows w/ muted bronze bezels
  - dining_asymmetric          : M1 — Asymmetric Left/Right restaurant salon + kitchen service zone
  - dining_generator_asymmetric: MP1 — Front dining salon + Rear recessed 3D generator louver bays (asymmetric!)
  - power_car_industrial       : P — 3 massive deeply recessed 3D generator/radiator louver bays + crew windows
"""

from .mesh_utils import bevel_box, link_obj, rounded_rect_frame_mesh


def add_recessed_window(
    prefix,
    side_sign,
    side_x,
    y_pos,
    z_pos,
    win_len,
    win_h,
    mats,
    static_objs,
    lod_level=0,
    rounded_r=0.04,
    split_transom=False,
    frame_mat=None,
):
    """Mounts a recessed 3D window assembly (rubber bezel + deep dark glass + optional transom bar)."""
    f_mat = frame_mat or mats["rubber"]
    if rounded_r > 0.08:
        # True 3D rounded-oval window (K1 Gen 2 airplane-style!)
        segs_c = 4 if lod_level == 0 else (2 if lod_level == 1 else 1)
        frm_m = rounded_rect_frame_mesh(f"{prefix}_FrmM", 0.056, win_len + 0.09, win_h + 0.09, rounded_r + 0.03, f_mat, segs_c)
        gls_m = rounded_rect_frame_mesh(f"{prefix}_GlsM", 0.068, win_len - 0.01, win_h - 0.01, rounded_r, mats["glass"], segs_c)
    else:
        bvl = 0.014 if lod_level == 0 else 0.0
        frm_m = bevel_box(f"{prefix}_FrmM", 0.054, win_len + 0.08, win_h + 0.08, f_mat, bvl)
        gls_m = bevel_box(f"{prefix}_GlsM", 0.066, win_len - 0.01, win_h - 0.01, mats["glass"], 0.005 if lod_level == 0 else 0.0)

    link_obj(f"{prefix}_Frm", frm_m, (side_sign * (side_x - 0.006), y_pos, z_pos), static_list=static_objs)
    link_obj(f"{prefix}_Gls", gls_m, (side_sign * (side_x + 0.002), y_pos, z_pos), static_list=static_objs)

    if split_transom and lod_level <= 1:
        trn_m = bevel_box(f"{prefix}_TrnM", 0.076, win_len, 0.042, f_mat, 0.0)
        link_obj(f"{prefix}_Trn", trn_m, (side_sign * (side_x + 0.008), y_pos, z_pos + win_h * 0.22), static_list=static_objs)


def add_recessed_louver_bay(
    prefix,
    side_sign,
    side_x,
    y_center,
    z_center,
    length_y,
    height_z,
    mats,
    static_objs,
    lod_level=0,
    vertical_dividers=True,
):
    """Deeply recessed 3D generator/radiator ventilation grille bay with real horizontal louver slats!"""
    # Outer metallic perimeter frame + recessed dark cavity
    link_obj(
        f"{prefix}_Outer",
        bevel_box(f"{prefix}_OutM", 0.055, length_y + 0.09, height_z + 0.09, mats["mech_steel"], 0.012 if lod_level == 0 else 0.0),
        (side_sign * (side_x - 0.006), y_center, z_center),
        static_list=static_objs,
    )
    link_obj(
        f"{prefix}_Cavity",
        bevel_box(f"{prefix}_CavM", 0.064, length_y - 0.03, height_z - 0.03, mats["grille"], 0.005),
        (side_sign * (side_x + 0.001), y_center, z_center),
        static_list=static_objs,
    )
    if lod_level == 0:
        # 3D horizontal louver blades (unbeveled thin slats save ~4x verts while looking razor crisp!)
        n_slats = max(5, min(9, int(height_z / 0.16)))
        slat_m = bevel_box(f"{prefix}_SlatM", 0.032, length_y - 0.07, 0.034, mats["mech_steel"], 0.0)
        for i in range(n_slats):
            sz = (z_center - height_z * 0.42) + (height_z * 0.84) * (i / max(1, n_slats - 1))
            link_obj(f"{prefix}_Slat_{i}", slat_m, (side_sign * (side_x + 0.022), y_center, sz), static_list=static_objs)
        if vertical_dividers:
            div_m = bevel_box(f"{prefix}_DivM", 0.044, 0.055, height_z - 0.04, mats["mech_steel"], 0.0)
            for dy in (-length_y * 0.22, length_y * 0.22):
                link_obj(f"{prefix}_Div_{int(dy * 100)}", div_m, (side_sign * (side_x + 0.026), y_center + dy, z_center), static_list=static_objs)
    elif lod_level == 1:
        # Simplified 4 slats on LOD1
        slat_m = bevel_box(f"{prefix}_Slat1M", 0.028, length_y - 0.08, 0.04, mats["mech_steel"], 0.0)
        for i in range(4):
            sz = (z_center - height_z * 0.36) + (height_z * 0.72) * (i / 3.0)
            link_obj(f"{prefix}_Slat1_{i}", slat_m, (side_sign * (side_x + 0.018), y_center, sz), static_list=static_objs)


def add_coach_windows(spec, body_len, car_w, base_z, mats, static_objs, lod_level=0):
    win_style = spec.get("windowStyle", "classic_economy")
    side_x = car_w / 2.0
    win_z = base_z + 1.42

    if win_style == "classic_economy":
        # K3 106: 10 narrow recessed split-transom windows w/ rubber gaskets
        count = 10
        span = body_len - 3.9
        step = span / count
        for side in (-1.0, 1.0):
            for i in range(count):
                wy = -span / 2.0 + step * (i + 0.5)
                add_recessed_window(
                    f"K3W_{int(side)}_{i}", side, side_x, wy, win_z,
                    step * 0.72, 0.76, mats, static_objs, lod_level=lod_level,
                    rounded_r=0.04, split_transom=True,
                )

    elif win_style == "classic_executive":
        # K1 Gen 1: 8 spacious classic executive windows (visibly wider & taller than K3 106!)
        count = 8
        span = body_len - 4.1
        step = span / count
        for side in (-1.0, 1.0):
            for i in range(count):
                wy = -span / 2.0 + step * (i + 0.5)
                add_recessed_window(
                    f"K1G1W_{int(side)}_{i}", side, side_x, wy, win_z + 0.02,
                    step * 0.76, 0.88, mats, static_objs, lod_level=lod_level,
                    rounded_r=0.05, frame_mat=mats["mech_steel"],
                )

    elif win_style == "airplane_style":
        # K1 Gen 2: Signature 10 individual deeply-rounded 'jendela pesawat' airplane windows!
        count = 10
        span = body_len - 4.2
        step = span / count
        for side in (-1.0, 1.0):
            for i in range(count):
                wy = -span / 2.0 + step * (i + 0.5)
                add_recessed_window(
                    f"K1AirW_{int(side)}_{i}", side, side_x, wy, win_z,
                    0.82, 0.64, mats, static_objs, lod_level=lod_level,
                    rounded_r=0.19, frame_mat=mats["rubber"],
                )

    elif win_style == "premium_ss":
        # K3 80 Premium Stainless: 9 crisp modern dark individual windows with slim mullions
        count = 9
        span = body_len - 4.0
        step = span / count
        for side in (-1.0, 1.0):
            for i in range(count):
                wy = -span / 2.0 + step * (i + 0.5)
                add_recessed_window(
                    f"K3PremW_{int(side)}_{i}", side, side_x, wy, win_z,
                    step * 0.80, 0.80, mats, static_objs, lod_level=lod_level,
                    rounded_r=0.04, frame_mat=mats["rubber"],
                )

    elif win_style == "new_generation":
        # K3 NG 72 & K1 Gen 3: Sleek continuous dark panoramic glass ribbon + structural mullions + dual LED PID displays
        ribbon_l = body_len - 3.9
        ng_z = base_z + 1.39
        mullion_m = bevel_box("NGMulM", 0.072, 0.08, 0.72, mats["rubber"], 0.008 if lod_level == 0 else 0.0)
        for side in (-1.0, 1.0):
            add_recessed_window(
                f"NG_Rib_{int(side)}", side, side_x, 0.0, ng_z,
                ribbon_l, 0.72, mats, static_objs, lod_level=lod_level,
                rounded_r=0.03, frame_mat=mats["rubber"],
            )
            if lod_level <= 1:
                for my in (-6.0, -4.0, -2.0, 0.0, 2.0, 4.0, 6.0):
                    link_obj(f"NGMul_{int(side)}_{int(my)}", mullion_m, (side * (side_x + 0.009), my, ng_z), static_list=static_objs)
        # Dual 3D LED PID destination display housings (center cant-rail & mid-body)
        if lod_level <= 1:
            top_led = bevel_box("LedTopM", 0.052, 3.4, 0.20, mats["rubber"], 0.01)
            mid_led = bevel_box("LedMidM", 0.052, 2.2, 0.20, mats["rubber"], 0.01)
            for side in (-1.0, 1.0):
                link_obj(f"LedTop_{int(side)}", top_led, (side * (side_x + 0.022), 0.0, base_z + 2.08), static_list=static_objs)
                link_obj(f"LedMid_{int(side)}", mid_led, (side * (side_x + 0.022), 0.0, base_z + 0.85), static_list=static_objs)

    elif win_style == "luxury_suite":
        # LX 22 Luxury: 6 wide private-compartment windows with generous privacy spacing & muted bronze bezels!
        count = 6
        span = body_len - 4.4
        step = span / count
        for side in (-1.0, 1.0):
            for i in range(count):
                wy = -span / 2.0 + step * (i + 0.5)
                add_recessed_window(
                    f"LuxW_{int(side)}_{i}", side, side_x, wy, win_z + 0.02,
                    1.68, 0.86, mats, static_objs, lod_level=lod_level,
                    rounded_r=0.06, frame_mat=mats["accent_metal"],
                )
        if lod_level <= 1:
            top_led = bevel_box("LuxLedM", 0.052, 3.2, 0.20, mats["rubber"], 0.01)
            for side in (-1.0, 1.0):
                link_obj(f"LuxLedTop_{int(side)}", top_led, (side * (side_x + 0.022), 0.0, base_z + 2.08), static_list=static_objs)

    elif win_style == "dining_asymmetric":
        # M1 Dining: ASYMMETRIC Left (-X) vs Right (+X) restaurant & kitchen layout!
        # Left side (-1): 5 wide panoramic café windows front -> mid + 2 high kitchen galley vents rear
        for i in range(5):
            wy = -7.0 + i * 2.15
            add_recessed_window(f"M1L_Cafe_{i}", -1.0, side_x, wy, win_z + 0.02, 1.72, 0.90, mats, static_objs, lod_level=lod_level, rounded_r=0.05)
        for idx, ky in enumerate((4.6, 6.8)):
            add_recessed_window(f"M1L_Kit_{idx}", -1.0, side_x, ky, win_z + 0.16, 0.92, 0.44, mats, static_objs, lod_level=lod_level, rounded_r=0.03)
        # Right side (+1): 4 café windows + 1 serving bar hatch + kitchen exhaust louver vent!
        for i in range(4):
            wy = -7.0 + i * 2.15
            add_recessed_window(f"M1R_Cafe_{i}", 1.0, side_x, wy, win_z + 0.02, 1.72, 0.90, mats, static_objs, lod_level=lod_level, rounded_r=0.05)
        add_recessed_window("M1R_Bar", 1.0, side_x, 2.0, win_z + 0.08, 1.24, 0.62, mats, static_objs, lod_level=lod_level, rounded_r=0.04)
        add_recessed_louver_bay("M1R_KitVent", 1.0, side_x, 5.4, base_z + 1.38, 2.2, 0.88, mats, static_objs, lod_level=lod_level, vertical_dividers=False)

    elif win_style == "dining_generator_asymmetric":
        # MP1 Hybrid Dining + Generator: TWO VISIBLY DISTINCT ZONES + ASYMMETRIC Left/Right!
        # Zone A (Front -Y): Restaurant salon (4 panoramic dining windows on Left, 3 + service hatch on Right)
        for i in range(4):
            wy = -7.1 + i * 1.92
            add_recessed_window(f"MP_L_Din_{i}", -1.0, side_x, wy, win_z, 1.48, 0.84, mats, static_objs, lod_level=lod_level, rounded_r=0.04)
        for i in range(3):
            wy = -7.1 + i * 1.98
            add_recessed_window(f"MP_R_Din_{i}", 1.0, side_x, wy, win_z, 1.52, 0.84, mats, static_objs, lod_level=lod_level, rounded_r=0.04)
        add_recessed_window("MP_R_Crew", 1.0, side_x, -0.7, win_z + 0.10, 0.86, 0.54, mats, static_objs, lod_level=lod_level, rounded_r=0.03)
        # Zone B (Rear +Y): Deeply recessed 3D generator intake louver bays!
        add_recessed_louver_bay("MP_L_GenA", -1.0, side_x, 2.6, base_z + 1.24, 2.8, 1.38, mats, static_objs, lod_level=lod_level)
        add_recessed_louver_bay("MP_L_GenB", -1.0, side_x, 5.9, base_z + 1.24, 2.8, 1.38, mats, static_objs, lod_level=lod_level)
        add_recessed_louver_bay("MP_R_GenA", 1.0, side_x, 3.2, base_z + 1.24, 3.2, 1.38, mats, static_objs, lod_level=lod_level)
        add_recessed_louver_bay("MP_R_GenB", 1.0, side_x, 6.4, base_z + 1.24, 2.2, 1.24, mats, static_objs, lod_level=lod_level)

    elif win_style == "power_car_industrial":
        # P Power Car: 3 MASSIVE recessed industrial generator louver bays + limited asymmetric crew windows!
        # Left side: 2 crew windows front + 3 giant generator louver bays
        add_recessed_window("P_L_Crew1", -1.0, side_x, -6.4, win_z, 1.02, 0.64, mats, static_objs, lod_level=lod_level, rounded_r=0.03)
        add_recessed_louver_bay("P_L_Bay1", -1.0, side_x, -2.6, base_z + 1.20, 3.0, 1.52, mats, static_objs, lod_level=lod_level)
        add_recessed_louver_bay("P_L_Bay2", -1.0, side_x, 1.1, base_z + 1.20, 3.0, 1.52, mats, static_objs, lod_level=lod_level)
        add_recessed_louver_bay("P_L_Bay3", -1.0, side_x, 4.8, base_z + 1.20, 3.0, 1.52, mats, static_objs, lod_level=lod_level)
        # Right side: asymmetric shift + rear crew inspection window
        add_recessed_louver_bay("P_R_Bay1", 1.0, side_x, -3.2, base_z + 1.20, 3.0, 1.52, mats, static_objs, lod_level=lod_level)
        add_recessed_louver_bay("P_R_Bay2", 1.0, side_x, 0.5, base_z + 1.20, 3.0, 1.52, mats, static_objs, lod_level=lod_level)
        add_recessed_louver_bay("P_R_Bay3", 1.0, side_x, 4.2, base_z + 1.20, 2.8, 1.52, mats, static_objs, lod_level=lod_level)
        add_recessed_window("P_R_CrewR", 1.0, side_x, 6.8, win_z, 0.98, 0.62, mats, static_objs, lod_level=lod_level, rounded_r=0.03)

    elif win_style in (
        "krl_commuter_classic",
        "krl_commuter_modern",
        "krl_commuter_newgen",
        "krl_commuter_3door",
        "krl_airport_2door",
    ):
        # KRL Commuter & Airport Express passenger window bays tailored to 4-door, 3-door KfW, or 2-door EA203!
        is_cab = bool(spec.get("emuStyle", "").endswith("_cab"))
        is_classic = win_style == "krl_commuter_classic"
        is_newgen = win_style == "krl_commuter_newgen"
        is_3door = win_style == "krl_commuter_3door"
        is_airport = win_style == "krl_airport_2door"
        win_h = 0.88 if is_classic else (0.82 if is_airport else 0.90)
        wz = base_z + (1.46 if is_airport else 1.44)
        if is_3door:
            # Authentic 3-door INKA KfW i9000 wide window bays (Sheet 05)
            main_bays = (
                [(-6.88, 1.38), (-2.40, 3.30), (3.10, 3.30), (8.10, 2.25)]
                if is_cab
                else [(-8.00, 2.20), (-2.90, 3.55), (2.90, 3.55), (8.00, 2.20)]
            )
        elif is_airport:
            # Authentic 2-door INKA EA203 Airport Express continuous individual seating windows (Sheet 06)
            if is_cab:
                main_bays = [(-4.15 + i * 1.44, 1.18) for i in range(8)]
            else:
                main_bays = [(-5.70 + i * 1.425, 1.18) for i in range(9)]
        elif is_cab:
            # 3 main wide bays between 4 doors (-5.75, -1.65, 2.45, 6.55) + rear small bay + cab crew window
            main_bays = [(-3.70, 2.28), (0.40, 2.28), (4.50, 2.28), (8.38, 1.56)]
        else:
            # Symmetrical motor car bays between 4 doors (-6.90, -2.30, 2.30, 6.90) + end bays
            main_bays = [(-8.62, 1.32), (-4.60, 2.54), (0.00, 2.54), (4.60, 2.54), (8.62, 1.32)]

        mullion_m = bevel_box("KrlWinMulM", 0.072, 0.065, win_h, mats["rubber"], 0.006 if lod_level == 0 else 0.0)
        for side in (-1.0, 1.0):
            for idx, (wy, wlen) in enumerate(main_bays):
                add_recessed_window(
                    f"KrlW_{int(side)}_{idx}",
                    side,
                    side_x,
                    wy,
                    wz,
                    wlen,
                    win_h,
                    mats,
                    static_objs,
                    lod_level=lod_level,
                    rounded_r=0.07 if is_airport else (0.03 if is_classic else 0.05),
                    split_transom=is_classic,
                    frame_mat=mats["mech_steel"] if is_classic else mats["rubber"],
                )
                # Center mullion divider on wide commuter windows (not on airport individual bays)
                if not is_airport and wlen > 1.9 and lod_level <= 1:
                    if wlen > 3.1:
                        # 3-door KfW wide bay gets twin mullions (3 panes)
                        for moff in (-0.82, 0.82):
                            link_obj(f"KrlWMul_{int(side)}_{idx}_{int(moff * 10)}", mullion_m, (side * (side_x + 0.009), wy + moff, wz), static_list=static_objs)
                    else:
                        link_obj(f"KrlWMul_{int(side)}_{idx}", mullion_m, (side * (side_x + 0.009), wy, wz), static_list=static_objs)
            if is_cab:
                # Driver cab side sliding window + crew access door glazing
                cab_wy = -7.65 if is_airport else (-8.38 if is_3door else -8.08)
                cab_wl = 1.06 if not is_airport else 0.92
                add_recessed_window(
                    f"KrlCabSideW_{int(side)}",
                    side,
                    side_x,
                    cab_wy,
                    wz + 0.02,
                    cab_wl,
                    0.78,
                    mats,
                    static_objs,
                    lod_level=lod_level,
                    rounded_r=0.05,
                    frame_mat=mats["rubber"],
                )
            # Side LED destination display on modern / newgen KRL
            if (is_newgen or win_style == "krl_commuter_modern") and lod_level <= 1:
                led_housing = bevel_box(f"KrlSideLedH_{int(side)}", 0.048, 1.48, 0.22, mats["rubber"], 0.008)
                link_obj(f"KrlSideLed_{int(side)}", led_housing, (side * (side_x + 0.020), 0.40 if is_cab else 0.0, base_z + 2.06), static_list=static_objs)
                if is_newgen and "led_amber" in mats:
                    led_strip = bevel_box(f"KrlSideLedS_{int(side)}", 0.056, 1.24, 0.11, mats["led_amber"], 0.0)
                    link_obj(f"KrlSideLedGlow_{int(side)}", led_strip, (side * (side_x + 0.024), 0.40 if is_cab else 0.0, base_z + 2.06), static_list=static_objs)
