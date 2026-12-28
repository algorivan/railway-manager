"""
Generation-Distinct Recessed 3D Window & Industrial Ventilation Louver Library (Vol. 02 — 25 Plates):
  - Provides `get_coach_window_openings(spec, body_len)` for true hollow wall cutouts in `hollow_coach_shell`
    so modeled interiors (seats, tables, lamps, hospital beds, tool chests) are genuinely visible behind
    translucent tinted glass on BOTH side and 3/4 views!
  - Keeps full backward compatibility for existing KRL EMU & LX 22 window styles!
"""

from .coach_trim import rounded_window_frame
from .mesh_utils import bevel_box, glass_quad_mesh, hollow_rect_window_frame, is_ultra, link_obj, rounded_rect_frame_mesh

MP3_WINDOW_YS = tuple(-7.42 + i * 1.45 for i in range(9))
POWER_WINDOW_YS = (-6.02, -3.70, 5.96)


def add_open_window(
    prefix,
    side_sign,
    side_x,
    y_pos,
    z_pos,
    win_len,
    win_h,
    mats,
    frame_bucket,
    glass_bucket,
    lod_level=0,
    split_transom=False,
    frame_mat=None,
    border_t=0.055,
):
    """
    Mounts a true hollow-frame window bezel + thin recessed translucent glass pane
    inside an actual carbody aperture so seats/interior remain clearly visible!
    """
    f_mat = frame_mat or mats["rubber"]
    if lod_level >= 1:
        # Mid/Distant LOD1 & LOD2: single dark tinted quad flush on solid carbody (keeps LOD1 < 220 KB, LOD2 < 140 KB!)
        gls_m = glass_quad_mesh(f"{prefix}_GlsM", win_len + 0.04, win_h + 0.04, side_sign, mats["glass_opaque"])
        link_obj(f"{prefix}_Gls", gls_m, (side_sign * (side_x + 0.012), y_pos, z_pos), static_list=glass_bucket)
        return
    if win_len > 6.0:
        # Glass ribbon: the seal sits level with the body side
        frm_m = hollow_rect_window_frame(f"{prefix}_FrmM", 0.060, win_len + 0.05, win_h + 0.05, 0.035, f_mat)
        frame_x = side_x - 0.027
    else:
        frm_m = rounded_window_frame(f"{prefix}_FrmM", side_sign, 0.070, win_len + 0.08, win_h + 0.08, border_t, f_mat)
        frame_x = side_x - 0.023
    gls_m = glass_quad_mesh(f"{prefix}_GlsM", win_len + 0.01, win_h + 0.01, side_sign, mats["glass"])

    link_obj(f"{prefix}_Frm", frm_m, (side_sign * frame_x, y_pos, z_pos), static_list=frame_bucket)
    g_obj = link_obj(f"{prefix}_Gls", gls_m, (side_sign * (side_x - 0.032), y_pos, z_pos), static_list=glass_bucket)
    g_obj.visible_shadow = False

    if split_transom and lod_level <= 1:
        trn_m = bevel_box(f"{prefix}_TrnM", 0.036, win_len, 0.038, f_mat, 0.0)
        link_obj(f"{prefix}_Trn", trn_m, (side_sign * (side_x - 0.018), y_pos, z_pos + win_h * 0.22), static_list=frame_bucket)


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
    glass_bucket=None,
):
    """Legacy/solid-body recessed window (used for KRL EMUs, LX 22, and locomotive cab windows)."""
    f_mat = frame_mat or mats["rubber"]
    g_target = glass_bucket if glass_bucket is not None else static_objs
    g_mat = mats["glass_opaque"] if glass_bucket is None and "glass_opaque" in mats else mats["glass"]
    if rounded_r > 0.08:
        segs_c = 4 if lod_level == 0 else (2 if lod_level == 1 else 1)
        frm_m = rounded_rect_frame_mesh(f"{prefix}_FrmM", 0.030, win_len + 0.05, win_h + 0.05, rounded_r + 0.02, f_mat, segs_c)
        gls_m = rounded_rect_frame_mesh(f"{prefix}_GlsM", 0.036, win_len - 0.01, win_h - 0.01, rounded_r, g_mat, segs_c)
    else:
        bvl = 0.014 if lod_level == 0 else 0.0
        frm_m = bevel_box(f"{prefix}_FrmM", 0.030, win_len + 0.05, win_h + 0.05, f_mat, bvl)
        gls_m = bevel_box(f"{prefix}_GlsM", 0.036, win_len - 0.01, win_h - 0.01, g_mat, 0.005 if lod_level == 0 else 0.0)

    link_obj(f"{prefix}_Frm", frm_m, (side_sign * (side_x - 0.006), y_pos, z_pos), static_list=static_objs)
    link_obj(f"{prefix}_Gls", gls_m, (side_sign * (side_x + 0.002), y_pos, z_pos), static_list=g_target)

    if split_transom and lod_level <= 1:
        trn_m = bevel_box(f"{prefix}_TrnM", 0.040, win_len, 0.034, f_mat, 0.0)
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
    light=False,
):
    """Generator/radiator ventilation bay with real horizontal slats; `light` ones are painted panels."""
    face_mat = mats["roof"] if light else mats["mech_steel"]
    link_obj(
        f"{prefix}_Outer",
        bevel_box(f"{prefix}_OutM", 0.055, length_y + 0.09, height_z + 0.09, face_mat, 0.012 if is_ultra() else 0.0),
        (side_sign * (side_x - 0.006), y_center, z_center),
        static_list=static_objs,
    )
    link_obj(
        f"{prefix}_Cavity",
        bevel_box(f"{prefix}_CavM", 0.064, length_y - 0.03, height_z - 0.03, mats["grille"], 0.005 if is_ultra() else 0.0),
        (side_sign * (side_x + 0.001), y_center, z_center),
        static_list=static_objs,
    )
    if lod_level == 0:
        n_slats = max(5, min(9, int(height_z / 0.15)))
        if is_ultra():
            n_slats = max(12, int(height_z / 0.048))
        slat_m = bevel_box(f"{prefix}_SlatM", 0.032, length_y - 0.07, 0.024 if is_ultra() else 0.032, face_mat, 0.006 if is_ultra() else 0.0)
        for i in range(n_slats):
            sz = (z_center - height_z * 0.42) + (height_z * 0.84) * (i / max(1, n_slats - 1))
            link_obj(f"{prefix}_Slat_{i}", slat_m, (side_sign * (side_x + 0.022), y_center, sz), static_list=static_objs)
        if vertical_dividers:
            div_m = bevel_box(f"{prefix}_DivM", 0.044, 0.055, height_z - 0.04, face_mat, 0.0)
            for dy in (-length_y * 0.22, length_y * 0.22):
                link_obj(f"{prefix}_Div_{int(dy * 100)}", div_m, (side_sign * (side_x + 0.026), y_center + dy, z_center), static_list=static_objs)
    elif lod_level == 1:
        slat_m = bevel_box(f"{prefix}_Slat1M", 0.028, length_y - 0.08, 0.04, face_mat, 0.0)
        for i in range(4):
            sz = (z_center - height_z * 0.36) + (height_z * 0.72) * (i / 3.0)
            link_obj(f"{prefix}_Slat1_{i}", slat_m, (side_sign * (side_x + 0.018), y_center, sz), static_list=static_objs)


def get_coach_window_openings(spec, body_len):
    """
    Returns `(left_openings, right_openings)` as lists of `(y0, y1, z0_local, z1_local)`
    defining exact real geometric cutouts for `hollow_coach_shell` so interior seats/tables/beds
    are seen cleanly behind translucent glass on ALL Vol. 02 passenger, service & rescue coaches!
    """
    win_style = spec.get("windowStyle", "classic_economy")
    left, right = [], []

    def add_sym(yc, wlen, zc, wh):
        t = (yc - wlen / 2.0, yc + wlen / 2.0, zc - wh / 2.0, zc + wh / 2.0)
        left.append(t)
        right.append(t)

    if win_style == "k3_ekonomi_12":
        # Plate 03 (PILOT): 12 distinct rectangular split-sash economy windows
        count = 12
        span = body_len - 3.6
        step = span / count
        for i in range(count):
            wy = -span / 2.0 + step * (i + 0.5)
            add_sym(wy, step * 0.74, 1.44, 0.78)

    elif win_style == "k1_kaca_pesawat_14":
        # Plate 01: 14 iconic small individual vertical rounded airplane windows ("jendela pesawat")!
        count = 14
        span = body_len - 3.7
        step = span / count
        for i in range(count):
            wy = -span / 2.0 + step * (i + 0.5)
            add_sym(wy, 0.74, 1.43, 0.64)

    elif win_style == "k1_kaca_lebar_6":
        # Plate 02: 6 very wide panoramic individual windows!
        count = 6
        span = body_len - 3.8
        step = span / count
        for i in range(count):
            wy = -span / 2.0 + step * (i + 0.5)
            add_sym(wy, step * 0.80, 1.44, 0.88)

    elif win_style in ("continuous_band_10", "continuous_band_11", "ssng_exec_continuous", "ssng_eco_continuous"):
        # Plates 04, 05, 06, 07, 09, 10: Continuous dark glass window ribbon spanning salon
        ribbon_l = body_len - 3.7
        wh = 0.78 if win_style.startswith("ssng_") else 0.82
        add_sym(0.0, ribbon_l, 1.42, wh)

    elif win_style == "k3_ng_v1_individual_10":
        # Plate 08 (New Gen Versi 1 - BY Manggarai): 10 individual rounded rectangular windows!
        count = 10
        span = body_len - 3.8
        step = span / count
        for i in range(count):
            wy = -span / 2.0 + step * (i + 0.5)
            add_sym(wy, step * 0.76, 1.43, 0.78)

    elif win_style == "m1_dining_classic":
        # Plate 17: Asymmetric 4 wide café windows (-Y..mid) + 1 medium + 2 small kitchen windows (+Y)
        for i in range(4):
            wy = -6.7 + i * 2.25
            left.append((wy - 0.88, wy + 0.88, 1.00, 1.90))
            right.append((wy - 0.88, wy + 0.88, 1.00, 1.90))
        # Kitchen zone (asymmetric Left vs Right)
        left.append((2.4, 3.6, 1.12, 1.84))
        left.append((4.3, 5.1, 1.24, 1.78))
        left.append((5.7, 6.5, 1.24, 1.78))
        right.append((2.4, 3.6, 1.12, 1.84))

    elif win_style == "m1_ssng_asymmetric":
        # Plate 18: Long continuous panoramic café window (-7.5 .. +0.3) on both sides (center service doors at +1.4..+3.2!)
        left.append((-7.55, 0.25, 1.02, 1.84))
        right.append((-7.55, 0.25, 1.02, 1.84))

    elif win_style == "mp3_hybrid_zones":
        # Nine saloon and kitchen windows, then the engine room behind louvers
        for wy in MP3_WINDOW_YS:
            add_sym(wy, 0.98, 1.44, 0.74)

    elif win_style == "p_classic_4bay":
        for wy in POWER_WINDOW_YS:
            add_sym(wy, 1.12, 1.50, 0.84)

    elif win_style == "p_ssng_5bay":
        # Plate 21: Single small crew inspection window near rear end (+6.7)
        add_sym(6.85, 0.96, 1.46, 0.66)

    elif win_style == "nr_workshop_2win":
        # Plate 22 (NR Rescue): 2 clear workshop windows flanking central double cargo doors!
        for wy in (-5.2, 5.2):
            add_sym(wy, 1.56, 1.44, 0.82)

    elif win_style == "krd_medical_3win":
        # Plate 23 (KRD Penolong): 3 large medical-bay windows on rear half (+1.8, +4.3, +6.6)
        for wy in (1.8, 4.3, 6.6):
            add_sym(wy, 1.82, 1.42, 0.88)

    return left, right


def add_coach_windows(spec, body_len, car_w, base_z, mats, static_objs, lod_level=0, glass_bucket=None, decal_bucket=None):
    win_style = spec.get("windowStyle", "classic_economy")
    side_x = car_w / 2.0
    win_z = base_z + 1.42
    g_bucket = glass_bucket if glass_bucket is not None else static_objs
    d_bucket = decal_bucket if decal_bucket is not None else static_objs

    # -------------------------------------------------------------------------
    # VOL. 02 HOLLOW-WALL TRANSLUCENT WINDOWS (Plates 01-10, 17-23)
    # -------------------------------------------------------------------------
    if win_style == "k3_ekonomi_12":
        # Plate 03 (PILOT): 12 split-sash rectangular windows w/ silver aluminum frames & transom bars!
        count = 12
        span = body_len - 3.6
        step = span / count
        for side in (-1.0, 1.0):
            for i in range(count):
                wy = -span / 2.0 + step * (i + 0.5)
                add_open_window(
                    f"K3W_{int(side)}_{i}", side, side_x, wy, base_z + 1.44,
                    step * 0.74, 0.78, mats, static_objs, g_bucket,
                    lod_level=lod_level, split_transom=True, frame_mat=mats["mech_steel"], border_t=0.048,
                )
        return

    if win_style == "k1_kaca_pesawat_14":
        # Plate 01: 14 small vertical rounded airplane windows ("jendela pesawat")!
        count = 14
        span = body_len - 3.7
        step = span / count
        for side in (-1.0, 1.0):
            for i in range(count):
                wy = -span / 2.0 + step * (i + 0.5)
                add_open_window(
                    f"K1Air_{int(side)}_{i}", side, side_x, wy, base_z + 1.43,
                    0.74, 0.64, mats, static_objs, g_bucket,
                    lod_level=lod_level, split_transom=False, frame_mat=mats["mech_steel"], border_t=0.062,
                )
        return

    if win_style == "k1_kaca_lebar_6":
        # Plate 02: 6 very wide panoramic executive windows with slim aluminum frames!
        count = 6
        span = body_len - 3.8
        step = span / count
        for side in (-1.0, 1.0):
            for i in range(count):
                wy = -span / 2.0 + step * (i + 0.5)
                add_open_window(
                    f"K1Wide_{int(side)}_{i}", side, side_x, wy, base_z + 1.44,
                    step * 0.80, 0.88, mats, static_objs, g_bucket,
                    lod_level=lod_level, split_transom=False, frame_mat=mats["mech_steel"], border_t=0.052,
                )
        return

    if win_style in ("continuous_band_10", "continuous_band_11", "ssng_exec_continuous", "ssng_eco_continuous"):
        # Plates 04, 05, 06, 07, 09, 10: Continuous translucent dark window ribbon + crisp vertical mullions!
        ribbon_l = body_len - 3.7
        is_ssng = win_style.startswith("ssng_")
        wh = 0.78 if is_ssng else 0.82
        n_panes = 11 if win_style in ("continuous_band_11", "ssng_eco_continuous") else 10
        mullion_m = bevel_box("BandMulM", 0.030, 0.034, wh + 0.02, mats["rubber"], 0.0)
        for side in (-1.0, 1.0):
            add_open_window(
                f"Band_{int(side)}", side, side_x, 0.0, base_z + 1.42,
                ribbon_l, wh, mats, static_objs, g_bucket,
                lod_level=lod_level, split_transom=False, frame_mat=mats["rubber"], border_t=0.056,
            )
            if lod_level == 0 and spec.get("doorStyle", "").startswith("modern_sliding"):
                # The panes beside the doors are blind: the open leaf slides behind them
                for end in (-1.0, 1.0):
                    blind = glass_quad_mesh(f"BandBlindM_{int(side)}_{int(end)}", 0.86, wh, side, mats["glass_opaque"])
                    link_obj(f"BandBlind_{int(side)}_{int(end)}", blind, (side * (side_x - 0.014), end * (ribbon_l / 2.0 - 0.43), base_z + 1.42), static_list=g_bucket)
            if lod_level <= 1:
                step = ribbon_l / n_panes
                for i in range(1, n_panes):
                    my = -ribbon_l / 2.0 + step * i
                    link_obj(f"BandMul_{int(side)}_{i}", mullion_m, (side * (side_x - 0.02), my, base_z + 1.42), static_list=static_objs)
        # Sleek LED PIDS display housing on SSNG Gen 3 coaches (Plates 09 & 10)
        if is_ssng and lod_level <= 1:
            top_led = bevel_box("SSNGPidTopM", 0.030, 0.62, 0.20, mats["rubber"], 0.008)
            for side in (-1.0, 1.0):
                link_obj(f"SSNGPid_{int(side)}", top_led, (side * (side_x + 0.008), 0.9, base_z + 2.03), static_list=d_bucket)
        return

    if win_style == "k3_ng_v1_individual_10":
        # Plate 08 (New Gen Versi 1 — Modifikasi BY Manggarai): 10 distinct individual rounded windows!
        count = 10
        span = body_len - 3.8
        step = span / count
        for side in (-1.0, 1.0):
            for i in range(count):
                wy = -span / 2.0 + step * (i + 0.5)
                add_open_window(
                    f"NGV1W_{int(side)}_{i}", side, side_x, wy, base_z + 1.43,
                    step * 0.76, 0.78, mats, static_objs, g_bucket,
                    lod_level=lod_level, split_transom=i in (0, count - 1), frame_mat=mats["mech_steel"], border_t=0.052,
                )
        return

    if win_style == "m1_dining_classic":
        # Plate 17: 4 wide dining windows + asymmetric kitchen windows + right kitchen exhaust louver
        for side in (-1.0, 1.0):
            for i in range(4):
                wy = -6.7 + i * 2.25
                add_open_window(f"M1Cafe_{int(side)}_{i}", side, side_x, wy, base_z + 1.45, 1.76, 0.90, mats, static_objs, g_bucket, lod_level, False, mats["mech_steel"], 0.05)
            add_open_window(f"M1KitM_{int(side)}", side, side_x, 3.0, base_z + 1.48, 1.20, 0.72, mats, static_objs, g_bucket, lod_level, False, mats["mech_steel"], 0.05)
        # Left side: 2 smaller kitchen windows; Right side: kitchen exhaust louver bay
        add_open_window("M1L_Kit1", -1.0, side_x, 4.7, base_z + 1.51, 0.80, 0.54, mats, static_objs, g_bucket, lod_level, False, mats["mech_steel"], 0.045)
        add_open_window("M1L_Kit2", -1.0, side_x, 6.1, base_z + 1.51, 0.80, 0.54, mats, static_objs, g_bucket, lod_level, False, mats["mech_steel"], 0.045)
        add_recessed_louver_bay("M1R_KitVent", 1.0, side_x, 5.4, base_z + 1.44, 2.2, 0.86, mats, static_objs, lod_level=lod_level, vertical_dividers=False)
        return

    if win_style == "m1_ssng_asymmetric":
        # Plate 18: Long continuous dark panoramic dining ribbon (-7.55 .. +0.25) + rear twin high kitchen louvers!
        mullion_m = bevel_box("M1SMulM", 0.030, 0.034, 0.84, mats["rubber"], 0.0)
        for side in (-1.0, 1.0):
            add_open_window(f"M1SBand_{int(side)}", side, side_x, -3.65, base_z + 1.43, 7.80, 0.82, mats, static_objs, g_bucket, lod_level, False, mats["rubber"], 0.056)
            if lod_level <= 1:
                for my in (-5.7, -3.7, -1.7):
                    link_obj(f"M1SMul_{int(side)}_{int(my * 10)}", mullion_m, (side * (side_x - 0.02), my, base_z + 1.43), static_list=static_objs)
            # Rear kitchen high twin louver grilles (+4.5 & +6.6)
            add_recessed_louver_bay(f"M1SKitA_{int(side)}", side, side_x, 4.6, base_z + 1.56, 1.55, 0.68, mats, static_objs, lod_level=lod_level, vertical_dividers=False)
            add_recessed_louver_bay(f"M1SKitB_{int(side)}", side, side_x, 6.6, base_z + 1.56, 1.55, 0.68, mats, static_objs, lod_level=lod_level, vertical_dividers=False)
        return

    if win_style == "mp3_hybrid_zones":
        for side in (-1.0, 1.0):
            for i, wy in enumerate(MP3_WINDOW_YS):
                add_open_window(f"MP3Win_{int(side)}_{i}", side, side_x, wy, base_z + 1.44, 0.98, 0.74, mats, static_objs, g_bucket, lod_level, i in (0, len(MP3_WINDOW_YS) - 1), mats["mech_steel"], 0.048)
            for idx, ly in enumerate((7.02, 8.32)):
                add_recessed_louver_bay(
                    f"MP3Gen_{int(side)}_{idx}", side, side_x, ly, base_z + 1.10,
                    1.12, 1.66, mats, static_objs, lod_level=lod_level, vertical_dividers=False, light=True,
                )
            add_recessed_louver_bay(
                f"MP3Low_{int(side)}", side, side_x, 5.62, base_z + 0.58,
                0.98, 0.36, mats, static_objs, lod_level=lod_level, vertical_dividers=False, light=True,
            )
        return

    if win_style == "p_classic_4bay":
        # Two crew windows, two wide louvered engine bays and one switch-room window
        for side in (-1.0, 1.0):
            for idx, ly in enumerate((-0.74, 2.60)):
                add_recessed_louver_bay(
                    f"PBay_{int(side)}_{idx}", side, side_x, ly, base_z + 1.10,
                    2.96, 1.70, mats, static_objs, lod_level=lod_level, vertical_dividers=True, light=True,
                )
            for idx, wy in enumerate(POWER_WINDOW_YS):
                add_open_window(f"PCrew_{int(side)}_{idx}", side, side_x, wy, base_z + 1.50, 1.12, 0.84, mats, static_objs, g_bucket, lod_level, False, mats["mech_steel"], 0.048)
        return

    if win_style == "p_ssng_5bay":
        # Plate 21: 5 massive dark horizontal generator louver bays + 1 small crew window on right!
        for side in (-1.0, 1.0):
            for idx, ly in enumerate((-6.2, -3.6, -1.0, 1.6, 4.2)):
                add_recessed_louver_bay(
                    f"P5Bay_{int(side)}_{idx}", side, side_x, ly, base_z + 1.22,
                    2.20, 1.48, mats, static_objs, lod_level=lod_level, vertical_dividers=True,
                )
            add_open_window(f"P5Crew_{int(side)}", side, side_x, 6.85, base_z + 1.46, 0.96, 0.66, mats, static_objs, g_bucket, lod_level, False, mats["mech_steel"], 0.048)
        return

    if win_style == "nr_workshop_2win":
        # Plate 22: 2 clear workshop windows showing red tool chest & rack + lower equipment louver bays
        for side in (-1.0, 1.0):
            for idx, wy in enumerate((-5.2, 5.2)):
                add_open_window(f"NRWin_{int(side)}_{idx}", side, side_x, wy, base_z + 1.44, 1.56, 0.82, mats, static_objs, g_bucket, lod_level, False, mats["mech_steel"], 0.05)
            add_recessed_louver_bay(f"NRLouv_{int(side)}", side, side_x, -2.5, base_z + 0.98, 1.55, 0.72, mats, static_objs, lod_level=lod_level, vertical_dividers=False)
        return

    if win_style == "krd_medical_3win":
        # Plate 23: 3 large medical clinic windows (+1.8, +4.3, +6.6) + front diesel engine intake louver (-5.2)
        for side in (-1.0, 1.0):
            for idx, wy in enumerate((1.8, 4.3, 6.6)):
                add_open_window(f"KRDMedW_{int(side)}_{idx}", side, side_x, wy, base_z + 1.42, 1.82, 0.88, mats, static_objs, g_bucket, lod_level, False, mats["mech_steel"], 0.052)
            add_recessed_louver_bay(f"KRDEngL_{int(side)}", side, side_x, -5.0, base_z + 1.32, 1.75, 0.96, mats, static_objs, lod_level=lod_level, vertical_dividers=False)
        return

    # -------------------------------------------------------------------------
    # LEGACY / LX 22 / KRL EMU STYLES (Preserved 100% intact)
    # -------------------------------------------------------------------------
    if win_style == "luxury_suite":
        count = 6
        span = body_len - 4.4
        step = span / count
        for side in (-1.0, 1.0):
            for i in range(count):
                wy = -span / 2.0 + step * (i + 0.5)
                add_recessed_window(
                    f"LuxW_{int(side)}_{i}", side, side_x, wy, win_z + 0.02,
                    1.68, 0.86, mats, static_objs, lod_level=lod_level,
                    rounded_r=0.06, frame_mat=mats["accent_metal"], glass_bucket=g_bucket,
                )
        if lod_level <= 1:
            top_led = bevel_box("LuxLedM", 0.052, 3.2, 0.20, mats["rubber"], 0.01)
            for side in (-1.0, 1.0):
                link_obj(f"LuxLedTop_{int(side)}", top_led, (side * (side_x + 0.022), 0.0, base_z + 2.08), static_list=d_bucket)

    elif win_style in (
        "krl_commuter_classic",
        "krl_commuter_modern",
        "krl_commuter_newgen",
        "krl_commuter_3door",
        "krl_airport_2door",
    ):
        is_cab = bool(spec.get("emuStyle", "").endswith("_cab"))
        is_classic = win_style == "krl_commuter_classic"
        is_newgen = win_style == "krl_commuter_newgen"
        is_3door = win_style == "krl_commuter_3door"
        is_airport = win_style == "krl_airport_2door"
        win_h = 0.88 if is_classic else (0.82 if is_airport else 0.90)
        wz = base_z + (1.46 if is_airport else 1.44)
        if is_3door:
            main_bays = (
                [(-6.88, 1.38), (-2.40, 3.30), (3.10, 3.30), (8.10, 2.25)]
                if is_cab
                else [(-8.00, 2.20), (-2.90, 3.55), (2.90, 3.55), (8.00, 2.20)]
            )
        elif is_airport:
            main_bays = [(-4.15 + i * 1.44, 1.18) for i in range(8)] if is_cab else [(-5.70 + i * 1.425, 1.18) for i in range(9)]
        elif is_cab:
            main_bays = [(-3.70, 2.28), (0.40, 2.28), (4.50, 2.28), (8.38, 1.56)]
        else:
            main_bays = [(-8.62, 1.32), (-4.60, 2.54), (0.00, 2.54), (4.60, 2.54), (8.62, 1.32)]

        mullion_m = bevel_box("KrlWinMulM", 0.030, 0.045, win_h, mats["rubber"], 0.006 if lod_level == 0 else 0.0)
        for side in (-1.0, 1.0):
            for idx, (wy, wlen) in enumerate(main_bays):
                add_recessed_window(
                    f"KrlW_{int(side)}_{idx}", side, side_x, wy, wz, wlen, win_h, mats, static_objs,
                    lod_level=lod_level,
                    rounded_r=0.07 if is_airport else (0.03 if is_classic else 0.05),
                    split_transom=is_classic,
                    frame_mat=mats["mech_steel"] if is_classic else mats["rubber"],
                )
                if not is_airport and wlen > 1.9 and lod_level <= 1:
                    if wlen > 3.1:
                        for moff in (-0.82, 0.82):
                            link_obj(f"KrlMul_{int(side)}_{idx}_{int(moff * 100)}", mullion_m, (side * (side_x + 0.010), wy + moff, wz), static_list=static_objs)
                    else:
                        link_obj(f"KrlMul_{int(side)}_{idx}", mullion_m, (side * (side_x + 0.010), wy, wz), static_list=static_objs)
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
