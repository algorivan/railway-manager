"""
Modular Indonesian Electric Multiple Unit (KRL Commuter Line) 3D Builder (V2):
  - Gen 1: KRL 205 (TC Cab + M Motor Pantograph) — Classic fluted stainless commuter
  - Gen 2: KRL i9000 (TC Cab + M Motor Pantograph) — Modern sloped-front stainless commuter
  - Gen 3: KRL CLI (TC Cab + M Motor Pantograph) — Aerodynamic New Gen LED commuter

100% unbranded, real-world metric scale (20.0 m, 1.067 m gauge, RAIL_TOP_Z = 0.31 m),
pantograph collector height calibrated to Z = 4.82 m to match 3D LAA 1500V DC catenary wire
and fit cleanly inside the 4.95 m orthographic studio sprite frame!
"""

import math
from components.bogies import add_bogie
from components.couplers import add_coach_gangway, add_coupler_and_hoses
from components.doors import add_coach_doors
from components.mesh_utils import bevel_box, chamfered_body_shell, cyl_mesh, join_static_objects, link_obj
from components.roof_equipment import add_coach_roof_and_equipment
from components.underframe import add_coach_underframe
from components.wheelsets import RAIL_TOP_Z
from components.windows import add_coach_windows


def _add_krl_cab_face(spec, body_half_l, car_w, base_z, body_h, nose_slope_y, mats, static_objs, lod_level=0):
    """Builds generation-distinct KRL front cab face at -Y (windscreen, mask, LED destination, headlights, skirt)."""
    emu_style = spec["emuStyle"]
    front_y = -body_half_l
    is_205 = emu_style == "krl_205_cab"
    is_cli = emu_style == "krl_cli_cab"

    # Slope helper: chamfered_body_shell shifts front face by nose_slope_y * (z / body_h)
    def face_y(z_rel):
        return front_y + nose_slope_y * (z_rel / max(0.01, body_h))

    slope_ang = math.atan2(nose_slope_y, body_h)

    # 1. Front commuter underframe skirt / snowplow guard
    skirt_z = RAIL_TOP_Z + 0.42
    link_obj(
        "KrlFrontSkirt",
        bevel_box("KrlSkirtM", car_w - 0.16, 0.34, 0.50, mats["pilot_red"], 0.025 if lod_level == 0 else 0.0),
        (0.0, front_y + 0.14, skirt_z),
        static_list=static_objs,
    )
    # Dark bumper / anti-climber apron at base of cab face
    link_obj(
        "KrlFrontBumper",
        bevel_box("KrlBumperM", car_w - 0.08, 0.18, 0.24, mats["underframe"], 0.02 if lod_level == 0 else 0.0),
        (0.0, face_y(0.12) - 0.03, base_z + 0.12),
        static_list=static_objs,
    )

    # 2. Front livery accent fascia panel (crimson / vermilion wrap across nose lower half)
    accent_mat = mats.get("cab_accent", mats["pilot_red"])
    mask_mat = mats.get("cab_mask", mats["rubber"])
    led_mat = mats.get("led_amber", mats["headlight"])

    if is_205:
        # Gen 1 KRL 205: Classic crimson upper & lower brow + recessed black window band
        link_obj(
            "Krl205LowerFascia",
            bevel_box("Krl205LowFM", car_w - 0.14, 0.08, 0.88, accent_mat, 0.015 if lod_level == 0 else 0.0),
            (0.0, face_y(0.68) - 0.02, base_z + 0.68),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "Krl205Mask",
            bevel_box("Krl205MaskM", car_w - 0.18, 0.08, 0.94, mask_mat, 0.015 if lod_level == 0 else 0.0),
            (0.0, face_y(1.62) - 0.02, base_z + 1.62),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        # Twin recessed classic driver windshields + emergency front door seam
        for wx in (-0.64, 0.64):
            link_obj(
                f"Krl205Wind_{int(wx * 100)}",
                bevel_box(f"Krl205WindM_{int(wx * 100)}", 1.06, 0.08, 0.72, mats["glass"], 0.01 if lod_level == 0 else 0.0),
                (wx, face_y(1.56) - 0.04, base_z + 1.56),
                rot=(-slope_ang, 0.0, 0.0),
                static_list=static_objs,
            )
        # Destination LED board at top center of black brow
        link_obj(
            "Krl205DestLed",
            bevel_box("Krl205LedM", 1.12, 0.06, 0.15, led_mat, 0.0),
            (0.0, face_y(1.98) - 0.05, base_z + 1.98),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        # Classic rectangular twin headlights & red marker lamps on lower crimson fascia
        for hx in (-0.98, 0.98):
            link_obj(
                f"Krl205HL_{int(hx * 100)}",
                bevel_box(f"Krl205HLM_{int(hx * 100)}", 0.34, 0.08, 0.16, mats["headlight"], 0.01 if lod_level == 0 else 0.0),
                (hx, face_y(0.76) - 0.05, base_z + 0.76),
                rot=(-slope_ang, 0.0, 0.0),
                static_list=static_objs,
            )
            if lod_level <= 1:
                link_obj(
                    f"Krl205Tail_{int(hx * 100)}",
                    bevel_box(f"Krl205TailM_{int(hx * 100)}", 0.14, 0.08, 0.12, mats["marker_red"], 0.0),
                    (hx * 0.74, face_y(0.76) - 0.05, base_z + 0.76),
                    rot=(-slope_ang, 0.0, 0.0),
                    static_list=static_objs,
                )
    elif is_cli:
        # Gen 3 KRL CLI: Aerodynamic full-width dark visor + vermilion chin + crisp LED DRLs!
        link_obj(
            "KrlCliChin",
            bevel_box("KrlCliChinM", car_w - 0.14, 0.12, 0.78, accent_mat, 0.025 if lod_level == 0 else 0.0),
            (0.0, face_y(0.62) - 0.02, base_z + 0.62),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "KrlCliVisor",
            bevel_box("KrlCliVisorM", car_w - 0.16, 0.10, 1.18, mask_mat, 0.025 if lod_level == 0 else 0.0),
            (0.0, face_y(1.56) - 0.03, base_z + 1.56),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        # Wide panoramic flush aerodynamic windscreen
        link_obj(
            "KrlCliWind",
            bevel_box("KrlCliWindM", car_w - 0.42, 0.08, 0.80, mats["glass"], 0.015 if lod_level == 0 else 0.0),
            (0.0, face_y(1.50) - 0.06, base_z + 1.50),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        # Integrated bright amber LED destination matrix inside upper dark visor
        link_obj(
            "KrlCliDestLed",
            bevel_box("KrlCliLedM", 1.44, 0.06, 0.18, led_mat, 0.0),
            (0.0, face_y(1.99) - 0.07, base_z + 1.99),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        # Sharp angled LED headlights + amber DRL eyebrow + red tail markers
        for sx in (-1.0, 1.0):
            link_obj(
                f"KrlCliHL_{int(sx)}",
                bevel_box(f"KrlCliHLM_{int(sx)}", 0.44, 0.09, 0.14, mats["headlight"], 0.01 if lod_level == 0 else 0.0),
                (sx * 0.94, face_y(0.74) - 0.06, base_z + 0.74),
                rot=(-slope_ang, sx * 0.12, 0.0),
                static_list=static_objs,
            )
            if lod_level <= 1:
                link_obj(
                    f"KrlCliTail_{int(sx)}",
                    bevel_box(f"KrlCliTailM_{int(sx)}", 0.18, 0.09, 0.10, mats["marker_red"], 0.0),
                    (sx * 0.62, face_y(0.70) - 0.06, base_z + 0.70),
                    rot=(-slope_ang, 0.0, 0.0),
                    static_list=static_objs,
                )
    else:
        # Gen 2 KRL i9000: Modern gently sloped front + crimson body wrap + clean panoramic dark mask
        link_obj(
            "Krl9000Fascia",
            bevel_box("Krl9000FasM", car_w - 0.14, 0.10, 0.86, accent_mat, 0.02 if lod_level == 0 else 0.0),
            (0.0, face_y(0.65) - 0.02, base_z + 0.65),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "Krl9000Mask",
            bevel_box("Krl9000MaskM", car_w - 0.18, 0.10, 1.04, mask_mat, 0.02 if lod_level == 0 else 0.0),
            (0.0, face_y(1.58) - 0.03, base_z + 1.58),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "Krl9000Wind",
            bevel_box("Krl9000WindM", car_w - 0.44, 0.08, 0.76, mats["glass"], 0.012 if lod_level == 0 else 0.0),
            (0.0, face_y(1.52) - 0.06, base_z + 1.52),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "Krl9000DestLed",
            bevel_box("Krl9000LedM", 1.26, 0.06, 0.16, led_mat, 0.0),
            (0.0, face_y(1.98) - 0.06, base_z + 1.98),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        for sx in (-1.0, 1.0):
            link_obj(
                f"Krl9000HL_{int(sx)}",
                bevel_box(f"Krl9000HLM_{int(sx)}", 0.38, 0.09, 0.15, mats["headlight"], 0.01 if lod_level == 0 else 0.0),
                (sx * 0.92, face_y(0.76) - 0.05, base_z + 0.76),
                rot=(-slope_ang, 0.0, 0.0),
                static_list=static_objs,
            )
            if lod_level <= 1:
                link_obj(
                    f"Krl9000Tail_{int(sx)}",
                    bevel_box(f"Krl9000TailM_{int(sx)}", 0.16, 0.09, 0.11, mats["marker_red"], 0.0),
                    (sx * 0.64, face_y(0.76) - 0.05, base_z + 0.76),
                    rot=(-slope_ang, 0.0, 0.0),
                    static_list=static_objs,
                )

    # 3. LOD0 crisp cab detailing: twin windshield wipers + side rearview mirrors + center horn grille
    if lod_level == 0:
        wiper_m = bevel_box("KrlWiperM", 0.026, 0.030, 0.46, mats["rubber"], 0.004)
        for wx in (-0.52, 0.52):
            link_obj(
                f"KrlWiper_{int(wx * 100)}",
                wiper_m,
                (wx, face_y(1.42) - 0.11, base_z + 1.42),
                rot=(-slope_ang, 0.24, 0.0),
                static_list=static_objs,
            )
        mirror_m = bevel_box("KrlMirrorM", 0.13, 0.06, 0.30, mats["underframe"], 0.008)
        for sx in (-1.0, 1.0):
            link_obj(
                f"KrlMirror_{int(sx)}",
                mirror_m,
                (sx * (car_w / 2.0 + 0.10), front_y + 0.92, base_z + 1.56),
                static_list=static_objs,
            )
        # Roof top center auxiliary LED headlight pod on LOD0
        roof_hl = cyl_mesh("KrlRoofHLM", 0.08, 0.10, mats["headlight"], 8, "Y")
        link_obj("KrlRoofHL", roof_hl, (0.0, face_y(body_h - 0.06) + 0.06, base_z + body_h + 0.12), static_list=static_objs)


def build_emu_commuter(spec, mats, lod_level=0):
    vid = spec["id"]
    emu_style = spec["emuStyle"]
    is_cab = emu_style.endswith("_cab")
    overall_l = float(spec["lengthMeters"])
    body_l = float(spec["carbodyLengthMeters"])
    half_overall = overall_l / 2.0
    body_half_l = body_l / 2.0
    car_w = float(spec["widthMeters"])
    base_z = RAIL_TOP_Z + 1.15
    body_h = 2.26
    bogie_y = float(spec["bogiePivotOffsetMeters"])

    nose_slope_y = 0.0
    if is_cab:
        nose_slope_y = 0.08 if emu_style == "krl_205_cab" else (0.24 if emu_style == "krl_i9000_cab" else 0.42)

    static_objs = []

    # 1. Underframe chassis + KRL electric traction equipment (VVVF / SIV / air reservoirs)
    add_coach_underframe(spec, body_l, car_w, mats, static_objs, lod_level=lod_level)

    # 2. Modern 2-axle commuter air-suspension bogies + single-mesh WheelSet_* (4 axles)
    add_bogie("FrontBogie", -bogie_y, spec["bogieStyle"], mats, static_objs, lod_level=lod_level)
    add_bogie("RearBogie", bogie_y, spec["bogieStyle"], mats, static_objs, lod_level=lod_level)

    # 3. Sculpted hard-surface stainless EMU carbody shell (with sloped cab nose on TC units!)
    link_obj(
        f"Body_{vid}",
        chamfered_body_shell(
            f"BodyM_{vid}",
            car_w,
            body_l,
            body_h,
            top_chamfer_x=0.11,
            top_chamfer_z=0.13,
            nose_slope_y=nose_slope_y,
            mat=mats["livery"],
            uv_y_bounds=(-body_half_l, body_half_l),
            uv_z_bounds=(0.0, body_h),
            y_offset=0.0,
            bottom_tuck_x=0.045,
        ),
        (0.0, 0.0, base_z),
        static_list=static_objs,
    )

    # 4. Couplers & gangways: TC has front cab face + rear gangway; M has gangway on both ends
    for end_sign in (-1.0, 1.0):
        ep = "Front" if end_sign < 0 else "Rear"
        add_coupler_and_hoses(ep, end_sign, half_overall, mats, static_objs, lod_level=lod_level)
        if not (is_cab and end_sign < 0):
            add_coach_gangway(
                ep, end_sign, body_half_l, base_z, spec.get("gangwayStyle", "modern_pleated"), mats, static_objs, lod_level=lod_level
            )

    # 5. Generation-distinct front cab face (TC only)
    if is_cab:
        _add_krl_cab_face(spec, body_half_l, car_w, base_z, body_h, nose_slope_y, mats, static_objs, lod_level=lod_level)

    # 6. 4-pair bi-parting commuter sliding doors per side
    add_coach_doors(spec, body_half_l, car_w, base_z, mats, static_objs, lod_level=lod_level)

    # 7. Wide commuter windows + driver side window + side LED destination panel
    add_coach_windows(spec, body_l, car_w, base_z, mats, static_objs, lod_level=lod_level)

    # 8. Cambered roof + commuter HVAC + resistor grid + 3D 1500V DC Pantograph (Z = 4.82 m on M cars!)
    add_coach_roof_and_equipment(spec, body_l, car_w, base_z, body_h, mats, static_objs, lod_level=lod_level, front_inset_y=nose_slope_y)

    # Merge static body/frame/hardware into ONE clean draw-call-optimized mesh (WheelSet_* stay separate!)
    join_static_objects(static_objs, f"EMU_{vid}")
