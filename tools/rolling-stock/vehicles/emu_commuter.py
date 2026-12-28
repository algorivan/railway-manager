"""
Modular Indonesian Electric Multiple Unit (KRL Commuter & Airport Express) 3D Builder (V2):
All 9 authentic Indonesian KRL / Railink series modeled cleanly from model sheets 01..09 (100% unbranded):
  01. JR 205 Series        (KRL_205_TC / M)    — Upright black visor mask, 2 round chrome lamps, fluted lower ribs
  02. Tokyo Metro 6000     (KRL_TM6000_TC / M) — Sloped aluminum asymmetric left emergency door + right wide glass
  03. CRRC CLI-125         (KRL_CLI_TC / M)    — Aerodynamic teardrop visor + crimson U-trim + V-blade LEDs
  04. INKA CLI-225         (KRL_CLI225_TC / M) — Angular crimson cheeks + trapezoidal dark mask + amber LED + twin round pods
  05. INKA KfW i9000       (KRL_I9000_TC / M)  — Sloped split twin windshields + red nose wrap + 3-door layout
  06. INKA EA203 Airport   (KRL_EA203_TC / M)  — Sleek pearl-white bullet nose + orange/blue wave + 2-door layout
  07. JR 203 Series        (KRL_203_TC / M)    — Flat brushed aluminum + split glass + centered top box + red waist
  08. Tokyo Metro 7000     (KRL_TM7000_TC / M) — Full red-yellow asymmetric cab + twin high roof-brow headlights
  09. Tokyu 8500           (KRL_T8500_TC / M)  — Flat red-yellow symmetric 3-window cab + central twin top headlights

Real-world metric scale (20.0 m, 1.067 m gauge, RAIL_TOP_Z = 0.31 m);
pantograph collector calibrated to Z = 4.82 m to match 3D LAA 1500V DC catenary wire!
"""

import math
from components.bogies import add_bogie
from components.couplers import add_coach_gangway, add_coupler_and_hoses
from components.doors import add_coach_doors
from components.mesh_utils import VehicleAssembly, bevel_box, chamfered_body_shell, cyl_mesh, is_ultra, link_obj
from components.passenger_doors import add_articulated_doors
from components.roof_equipment import add_coach_roof_and_equipment
from components.ultra_detail import add_ultra_coach_detail
from components.ultra_fittings import add_roof_unit_detail, add_ultra_bogie_frames
from components.underframe import add_coach_underframe
from components.wheelsets import RAIL_TOP_Z
from components.windows import add_coach_windows


NOSE_SLOPE_BY_STYLE = {
    "krl_t8500_cab": 0.02,   # Sheet 09: dead-flat heritage corrugated box front
    "krl_203_cab": 0.08,     # Sheet 07: near-flat aluminum front
    "krl_205_cab": 0.10,     # Sheet 01: classic slight-rake JR 205
    "krl_tm7000_cab": 0.18,  # Sheet 08: gently raked red/yellow asymmetric cab
    "krl_tm6000_cab": 0.26,  # Sheet 02: signature slanted aluminum asymmetric cab
    "krl_i9000_cab": 0.28,   # Sheet 05: sloped KfW split-windshield cab
    "krl_cli225_cab": 0.36,  # Sheet 04: angular faceted INKA CLI-225 nose
    "krl_cli_cab": 0.50,     # Sheet 03: sweeping aerodynamic CRRC CLI-125 teardrop nose
    "krl_ea203_cab": 0.56,   # Sheet 06: sleek bullet-nose Airport Express EA203
}


def _add_krl_cab_face(spec, body_half_l, car_w, base_z, body_h, nose_slope_y, mats, static_objs, lod_level=0):
    """Builds reference-accurate KRL front cab faces at -Y for all 9 series (Sheets 01..09)."""
    emu_style = spec["emuStyle"]
    front_y = -body_half_l

    def face_y(z_rel):
        return front_y + nose_slope_y * (z_rel / max(0.01, body_h))

    slope_ang = math.atan2(nose_slope_y, body_h)
    bvl = 0.014 if lod_level == 0 else 0.0

    accent_mat = mats.get("cab_accent", mats["pilot_red"])
    sec_mat = mats.get("cab_secondary", mats["headlight"])
    body_mat = mats.get("cab_body", mats["roof"])
    mask_mat = mats.get("cab_mask", mats["rubber"])
    led_mat = mats.get("led_amber", mats["headlight"])

    # 1. Underframe skirt / anti-climber apron (styled per generation)
    skirt_z = RAIL_TOP_Z + 0.42
    skirt_mat = mats["underframe"] if emu_style in ("krl_ea203_cab", "krl_cli_cab", "krl_cli225_cab") else mats["mech_steel"]
    if emu_style in ("krl_t8500_cab", "krl_tm7000_cab"):
        skirt_mat = accent_mat
    link_obj(
        "KrlFrontSkirt",
        bevel_box("KrlSkirtM", car_w - 0.16, 0.34, 0.46, skirt_mat, 0.02 if lod_level == 0 else 0.0),
        (0.0, front_y + 0.16, skirt_z),
        static_list=static_objs,
    )
    link_obj(
        "KrlFrontBumper",
        bevel_box("KrlBumperM", car_w - 0.08, 0.18, 0.22, mats["underframe"], 0.015 if lod_level == 0 else 0.0),
        (0.0, face_y(0.11) - 0.03, base_z + 0.11),
        static_list=static_objs,
    )

    # 2. Series-specific front face architecture (matching DEPAN & SAMPING on Sheets 01..09!)
    if emu_style == "krl_205_cab":
        # Sheet 01 — JR 205: Black upper-to-headlight FRP mask + 2 round chrome lamps + crimson lower band!
        link_obj(
            "K205RedBand",
            bevel_box("K205RedM", car_w - 0.12, 0.08, 0.44, accent_mat, bvl),
            (0.0, face_y(0.46) - 0.02, base_z + 0.46),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "K205BlackMask",
            bevel_box("K205MaskM", car_w - 0.14, 0.09, 1.38, mask_mat, bvl),
            (0.0, face_y(1.38) - 0.02, base_z + 1.38),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        for wx in (-0.64, 0.64):
            link_obj(
                f"K205Wind_{int(wx * 100)}",
                bevel_box(f"K205WindM_{int(wx * 100)}", 1.06, 0.08, 0.78, mats["glass"], 0.0),
                (wx, face_y(1.62) - 0.05, base_z + 1.62),
                rot=(-slope_ang, 0.0, 0.0),
                static_list=static_objs,
            )
        # Signature JR 205 twin round chrome headlights inset inside lower black mask!
        for hx in (-0.98, 0.98):
            bezel = cyl_mesh(f"K205BezelM_{int(hx * 100)}", 0.13, 0.08, mats["mech_steel"], 10 if lod_level == 0 else 6, "Y")
            lamp = cyl_mesh(f"K205HLM_{int(hx * 100)}", 0.10, 0.09, mats["headlight"], 10 if lod_level == 0 else 6, "Y")
            link_obj(f"K205Bezel_{int(hx * 100)}", bezel, (hx, face_y(0.84) - 0.06, base_z + 0.84), static_list=static_objs)
            link_obj(f"K205HL_{int(hx * 100)}", lamp, (hx, face_y(0.84) - 0.07, base_z + 0.84), static_list=static_objs)

    elif emu_style == "krl_tm6000_cab":
        # Sheet 02 — Tokyo Metro 6000: Iconic ASYMMETRIC slanted aluminum face (left emergency door + right big glass)!
        link_obj(
            "TM6Face",
            bevel_box("TM6FaceM", car_w - 0.12, 0.08, body_h - 0.24, body_mat, bvl),
            (0.0, face_y(1.18) - 0.01, base_z + 1.18),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        # Horizontal crimson belt across lower front
        link_obj(
            "TM6RedBelt",
            bevel_box("TM6BeltM", car_w - 0.08, 0.09, 0.34, accent_mat, 0.0),
            (0.0, face_y(0.76) - 0.03, base_z + 0.76),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        # Left recessed emergency passage door frame & narrow tall window
        link_obj(
            "TM6DoorFrm",
            bevel_box("TM6DoorM", 0.72, 0.07, 1.66, mats["rubber"], 0.0),
            (-0.88, face_y(1.22) - 0.04, base_z + 1.22),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "TM6DoorWin",
            bevel_box("TM6DoorWM", 0.50, 0.08, 0.74, mats["glass"], 0.0),
            (-0.88, face_y(1.56) - 0.06, base_z + 1.56),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        # Right wide driver windshield + top destination display box
        link_obj(
            "TM6BigWindFrm",
            bevel_box("TM6WindFM", 1.46, 0.08, 0.90, mask_mat, 0.0),
            (0.46, face_y(1.50) - 0.04, base_z + 1.50),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "TM6BigWind",
            bevel_box("TM6WindM", 1.32, 0.08, 0.76, mats["glass"], 0.0),
            (0.46, face_y(1.50) - 0.06, base_z + 1.50),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "TM6TopDest",
            bevel_box("TM6DestM", 1.18, 0.07, 0.22, mask_mat, 0.0),
            (0.46, face_y(2.04) - 0.04, base_z + 2.04),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        # Twin dual-square headlight housings on lower crimson belt (2x2 look!)
        for hx in (-0.96, 0.96):
            link_obj(
                f"TM6LampBox_{int(hx * 100)}",
                bevel_box(f"TM6BoxM_{int(hx * 100)}", 0.44, 0.09, 0.22, mats["mech_steel"], 0.0),
                (hx, face_y(0.76) - 0.05, base_z + 0.76),
                rot=(-slope_ang, 0.0, 0.0),
                static_list=static_objs,
            )
            link_obj(
                f"TM6HL_{int(hx * 100)}",
                bevel_box(f"TM6HLM_{int(hx * 100)}", 0.34, 0.10, 0.14, mats["headlight"], 0.0),
                (hx, face_y(0.76) - 0.06, base_z + 0.76),
                rot=(-slope_ang, 0.0, 0.0),
                static_list=static_objs,
            )

    elif emu_style == "krl_cli_cab":
        # Sheet 03 — CRRC CLI-125: Sweeping aerodynamic teardrop black visor + crimson U-trim + V-blade LEDs!
        link_obj(
            "CliSilverApron",
            bevel_box("CliApronM", car_w - 0.12, 0.12, 0.68, body_mat, 0.02 if lod_level == 0 else 0.0),
            (0.0, face_y(0.48) - 0.02, base_z + 0.48),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        # Crimson U-border framing the teardrop black mask
        link_obj(
            "CliCrimsonTrim",
            bevel_box("CliTrimM", car_w - 0.14, 0.11, 1.56, accent_mat, 0.02 if lod_level == 0 else 0.0),
            (0.0, face_y(1.36) - 0.02, base_z + 1.36),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "CliBlackVisor",
            bevel_box("CliVisorM", car_w - 0.32, 0.11, 1.48, mask_mat, 0.02 if lod_level == 0 else 0.0),
            (0.0, face_y(1.42) - 0.04, base_z + 1.42),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "CliWind",
            bevel_box("CliWindM", car_w - 0.50, 0.08, 0.84, mats["glass"], 0.0),
            (0.0, face_y(1.52) - 0.08, base_z + 1.52),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        # Top center white crown LED bar + subtle amber destination strip
        link_obj(
            "CliCrownLed",
            bevel_box("CliCrownM", 0.44, 0.07, 0.11, mats["headlight"], 0.0),
            (0.0, face_y(2.14) - 0.07, base_z + 2.14),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "CliDestLed",
            bevel_box("CliDestM", 1.24, 0.06, 0.14, led_mat, 0.0),
            (0.0, face_y(1.98) - 0.08, base_z + 1.98),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        # Slept V-blade LED headlights tucked into crimson/black lower chin
        for sx in (-1.0, 1.0):
            link_obj(
                f"CliHL_{int(sx)}",
                bevel_box(f"CliHLM_{int(sx)}", 0.48, 0.09, 0.12, mats["headlight"], 0.0),
                (sx * 0.90, face_y(0.84) - 0.08, base_z + 0.84),
                rot=(-slope_ang, sx * 0.24, 0.0),
                static_list=static_objs,
            )

    elif emu_style == "krl_cli225_cab":
        # Sheet 04 — INKA CLI-225: Angular crimson jaw/cheeks + trapezoidal dark mask + glowing amber LED + slanted dual pods!
        link_obj(
            "C225ChinSilver",
            bevel_box("C225ChinM", car_w - 0.10, 0.12, 0.46, body_mat, bvl),
            (0.0, face_y(0.36) - 0.02, base_z + 0.36),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "C225RedCheeks",
            bevel_box("C225RedM", car_w - 0.12, 0.11, 1.56, accent_mat, bvl),
            (0.0, face_y(1.30) - 0.02, base_z + 1.30),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "C225DarkMask",
            bevel_box("C225MaskM", car_w - 0.34, 0.10, 1.34, mask_mat, bvl),
            (0.0, face_y(1.48) - 0.04, base_z + 1.48),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "C225Wind",
            bevel_box("C225WindM", car_w - 0.54, 0.08, 0.78, mats["glass"], 0.0),
            (0.0, face_y(1.46) - 0.08, base_z + 1.46),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        # Signature wide glowing amber destination display at top of CLI-225 mask
        link_obj(
            "C225AmberLed",
            bevel_box("C225LedM", 1.58, 0.07, 0.19, led_mat, 0.0),
            (0.0, face_y(1.98) - 0.08, base_z + 1.98),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        # Slanted dark housing + twin round projector LED headlights on cheeks!
        for sx in (-1.0, 1.0):
            link_obj(
                f"C225Pod_{int(sx)}",
                bevel_box(f"C225PodM_{int(sx)}", 0.56, 0.09, 0.22, mask_mat, 0.0),
                (sx * 0.90, face_y(0.84) - 0.07, base_z + 0.84),
                rot=(-slope_ang, sx * 0.22, 0.0),
                static_list=static_objs,
            )
            for off in (-0.12, 0.12):
                lamp = cyl_mesh(f"C225HLM_{int(sx)}_{int(off * 100)}", 0.07, 0.10, mats["headlight"], 8, "Y")
                link_obj(
                    f"C225HL_{int(sx)}_{int(off * 100)}",
                    lamp,
                    (sx * 0.90 + off, face_y(0.84) - 0.09, base_z + 0.84 - sx * off * 0.22),
                    static_list=static_objs,
                )

    elif emu_style == "krl_i9000_cab":
        # Sheet 05 — INKA KfW i9000: Sloped nose, bold wide crimson lower nose wrap, twin split windshields, dual-lamp pods!
        link_obj(
            "KfwRedNose",
            bevel_box("KfwRedM", car_w - 0.12, 0.10, 0.72, accent_mat, bvl),
            (0.0, face_y(0.76) - 0.02, base_z + 0.76),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "KfwUpperSurround",
            bevel_box("KfwMaskM", car_w - 0.22, 0.09, 0.96, mask_mat, bvl),
            (0.0, face_y(1.62) - 0.03, base_z + 1.62),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        # Signature split left/right dark-framed KfW windshields with clean vertical center mullion
        for wx in (-0.60, 0.60):
            link_obj(
                f"KfwWind_{int(wx * 100)}",
                bevel_box(f"KfwWindM_{int(wx * 100)}", 1.04, 0.08, 0.78, mats["glass"], 0.0),
                (wx, face_y(1.62) - 0.06, base_z + 1.62),
                rot=(-slope_ang, 0.0, 0.0),
                static_list=static_objs,
            )
        # Twin horizontal headlight pods on lower crimson nose
        for sx in (-1.0, 1.0):
            link_obj(
                f"KfwPod_{int(sx)}",
                bevel_box(f"KfwPodM_{int(sx)}", 0.50, 0.09, 0.18, mask_mat, 0.0),
                (sx * 0.90, face_y(0.68) - 0.05, base_z + 0.68),
                rot=(-slope_ang, 0.0, 0.0),
                static_list=static_objs,
            )
            link_obj(
                f"KfwHL_{int(sx)}",
                bevel_box(f"KfwHLM_{int(sx)}", 0.40, 0.10, 0.11, mats["headlight"], 0.0),
                (sx * 0.90, face_y(0.68) - 0.06, base_z + 0.68),
                rot=(-slope_ang, 0.0, 0.0),
                static_list=static_objs,
            )

    elif emu_style == "krl_ea203_cab":
        # Sheet 06 — INKA EA203 Airport Express: Sleek pearl-white bullet nose + orange V-cheek accents + dark skirt!
        link_obj(
            "EaDarkSkirt",
            bevel_box("EaSkirtM", car_w - 0.10, 0.12, 0.48, mats["underframe"], bvl),
            (0.0, face_y(0.32) - 0.02, base_z + 0.32),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "EaWhiteNose",
            bevel_box("EaWhiteM", car_w - 0.12, 0.12, 1.46, body_mat, 0.022 if lod_level == 0 else 0.0),
            (0.0, face_y(1.30) - 0.02, base_z + 1.30),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        # Curved teardrop panoramic dark windshield
        link_obj(
            "EaWindMask",
            bevel_box("EaMaskM", car_w - 0.54, 0.09, 1.06, mask_mat, bvl),
            (0.0, face_y(1.62) - 0.05, base_z + 1.62),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "EaWindGlass",
            bevel_box("EaGlassM", car_w - 0.72, 0.08, 0.84, mats["glass"], 0.0),
            (0.0, face_y(1.58) - 0.08, base_z + 1.58),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        # Signature Airport Express sweeping orange V-stripes + teardrop LED headlights!
        for sx in (-1.0, 1.0):
            link_obj(
                f"EaOrangeV_{int(sx)}",
                bevel_box(f"EaOrgM_{int(sx)}", 0.78, 0.08, 0.16, accent_mat, 0.0),
                (sx * 0.92, face_y(0.86) - 0.06, base_z + 0.86),
                rot=(-slope_ang, sx * 0.30, 0.0),
                static_list=static_objs,
            )
            link_obj(
                f"EaHL_{int(sx)}",
                bevel_box(f"EaHLM_{int(sx)}", 0.42, 0.09, 0.16, mats["headlight"], 0.0),
                (sx * 0.86, face_y(0.94) - 0.08, base_z + 0.94),
                rot=(-slope_ang, sx * 0.26, 0.0),
                static_list=static_objs,
            )

    elif emu_style == "krl_203_cab":
        # Sheet 07 — JR 203: Flat brushed aluminum face + 2 split windows + centered top dark destination box + red waist!
        link_obj(
            "K203Face",
            bevel_box("K203FaceM", car_w - 0.12, 0.08, body_h - 0.24, body_mat, bvl),
            (0.0, face_y(1.18) - 0.01, base_z + 1.18),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "K203RedBelt",
            bevel_box("K203BeltM", car_w - 0.08, 0.09, 0.42, accent_mat, 0.0),
            (0.0, face_y(0.74) - 0.03, base_z + 0.74),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        # Centered dark upper destination box
        link_obj(
            "K203TopDest",
            bevel_box("K203DestM", 1.16, 0.08, 0.24, mask_mat, 0.0),
            (0.0, face_y(2.04) - 0.04, base_z + 2.04),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        for wx in (-0.66, 0.66):
            link_obj(
                f"K203WindFrm_{int(wx * 100)}",
                bevel_box(f"K203WFM_{int(wx * 100)}", 1.16, 0.08, 0.80, mask_mat, 0.0),
                (wx, face_y(1.48) - 0.04, base_z + 1.48),
                rot=(-slope_ang, 0.0, 0.0),
                static_list=static_objs,
            )
            link_obj(
                f"K203Wind_{int(wx * 100)}",
                bevel_box(f"K203WM_{int(wx * 100)}", 1.04, 0.08, 0.68, mats["glass"], 0.0),
                (wx, face_y(1.48) - 0.06, base_z + 1.48),
                rot=(-slope_ang, 0.0, 0.0),
                static_list=static_objs,
            )
        for hx in (-0.96, 0.96):
            link_obj(
                f"K203LampBox_{int(hx * 100)}",
                bevel_box(f"K203BoxM_{int(hx * 100)}", 0.48, 0.09, 0.20, mats["mech_steel"], 0.0),
                (hx, face_y(0.74) - 0.05, base_z + 0.74),
                rot=(-slope_ang, 0.0, 0.0),
                static_list=static_objs,
            )
            link_obj(
                f"K203HL_{int(hx * 100)}",
                bevel_box(f"K203HLM_{int(hx * 100)}", 0.36, 0.10, 0.12, mats["headlight"], 0.0),
                (hx, face_y(0.74) - 0.06, base_z + 0.74),
                rot=(-slope_ang, 0.0, 0.0),
                static_list=static_objs,
            )

    elif emu_style == "krl_tm7000_cab":
        # Sheet 08 — Tokyo Metro 7000: Full crimson front + bold yellow belt + asymmetric door/glass + HIGH roof headlights!
        link_obj(
            "TM7RedFace",
            bevel_box("TM7FaceM", car_w - 0.10, 0.09, body_h - 0.20, accent_mat, bvl),
            (0.0, face_y(1.18) - 0.02, base_z + 1.18),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "TM7YellowBand",
            bevel_box("TM7YelM", car_w - 0.06, 0.09, 0.34, sec_mat, 0.0),
            (0.0, face_y(0.72) - 0.04, base_z + 0.72),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        # Asymmetric left emergency door + right large driver windshield
        link_obj(
            "TM7DoorFrm",
            bevel_box("TM7DoorM", 0.66, 0.07, 1.56, mats["mech_steel"], 0.0),
            (-0.90, face_y(1.22) - 0.04, base_z + 1.22),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "TM7DoorWin",
            bevel_box("TM7DoorWM", 0.44, 0.08, 0.72, mats["glass"], 0.0),
            (-0.90, face_y(1.54) - 0.06, base_z + 1.54),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "TM7BigWindFrm",
            bevel_box("TM7WFM", 1.48, 0.08, 0.90, mask_mat, 0.0),
            (0.46, face_y(1.48) - 0.05, base_z + 1.48),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "TM7BigWind",
            bevel_box("TM7WM", 1.34, 0.08, 0.76, mats["glass"], 0.0),
            (0.46, face_y(1.48) - 0.07, base_z + 1.48),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        # Signature TM 7000 twin HIGH-MOUNTED rectangular roof-brow headlights!
        for hx in (-0.96, 0.96):
            link_obj(
                f"TM7TopHL_{int(hx * 100)}",
                bevel_box(f"TM7TopHLM_{int(hx * 100)}", 0.36, 0.09, 0.16, mats["headlight"], 0.0),
                (hx, face_y(2.06) - 0.06, base_z + 2.06),
                rot=(-slope_ang, 0.0, 0.0),
                static_list=static_objs,
            )
            link_obj(
                f"TM7LowMarker_{int(hx * 100)}",
                bevel_box(f"TM7LowM_{int(hx * 100)}", 0.34, 0.09, 0.14, mats["marker_red"], 0.0),
                (hx, face_y(0.72) - 0.06, base_z + 0.72),
                rot=(-slope_ang, 0.0, 0.0),
                static_list=static_objs,
            )

    else:
        # Sheet 09 — Tokyu 8500: Dead-flat FULL crimson front + golden-yellow stripe + symmetric 3-window front + TOP-CENTER twin headlights!
        link_obj(
            "T85RedFace",
            bevel_box("T85FaceM", car_w - 0.08, 0.09, body_h - 0.18, accent_mat, bvl),
            (0.0, face_y(1.18) - 0.02, base_z + 1.18),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "T85YellowBand",
            bevel_box("T85YelM", car_w - 0.04, 0.09, 0.34, sec_mat, 0.0),
            (0.0, face_y(0.76) - 0.04, base_z + 0.76),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        # Symmetric 3-window front: center emergency passage door + left & right driver windshields
        link_obj(
            "T85CenterDoor",
            bevel_box("T85CDoorM", 0.68, 0.08, 1.62, mats["mech_steel"], 0.0),
            (0.0, face_y(1.18) - 0.04, base_z + 1.18),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        link_obj(
            "T85CenterWin",
            bevel_box("T85CWinM", 0.50, 0.08, 0.74, mats["glass"], 0.0),
            (0.0, face_y(1.52) - 0.06, base_z + 1.52),
            rot=(-slope_ang, 0.0, 0.0),
            static_list=static_objs,
        )
        for wx in (-0.90, 0.90):
            link_obj(
                f"T85SideFrm_{int(wx * 100)}",
                bevel_box(f"T85SFM_{int(wx * 100)}", 0.78, 0.08, 0.78, mats["mech_steel"], 0.0),
                (wx, face_y(1.52) - 0.04, base_z + 1.52),
                rot=(-slope_ang, 0.0, 0.0),
                static_list=static_objs,
            )
            link_obj(
                f"T85SideWin_{int(wx * 100)}",
                bevel_box(f"T85SWM_{int(wx * 100)}", 0.68, 0.08, 0.68, mats["glass"], 0.0),
                (wx, face_y(1.52) - 0.06, base_z + 1.52),
                rot=(-slope_ang, 0.0, 0.0),
                static_list=static_objs,
            )
        # Signature Tokyu 8500 central top-brow pod with twin round headlights!
        link_obj(
            "T85HeadPod",
            bevel_box("T85PodM", 0.64, 0.16, 0.24, accent_mat, bvl),
            (0.0, face_y(2.14) - 0.04, base_z + 2.14),
            static_list=static_objs,
        )
        for hx in (-0.16, 0.16):
            lamp = cyl_mesh(f"T85TopHLM_{int(hx * 100)}", 0.09, 0.10, mats["headlight"], 8, "Y")
            link_obj(f"T85TopHL_{int(hx * 100)}", lamp, (hx, face_y(2.14) - 0.10, base_z + 2.14), static_list=static_objs)
        for hx in (-0.92, 0.92):
            link_obj(
                f"T85LowMarker_{int(hx * 100)}",
                bevel_box(f"T85LowM_{int(hx * 100)}", 0.36, 0.09, 0.14, mats["marker_red"], 0.0),
                (hx, face_y(0.76) - 0.06, base_z + 0.76),
                static_list=static_objs,
            )

    # 3. LOD0 crisp wipers + rearview mirrors
    if lod_level == 0:
        wiper_m = bevel_box("KrlWiperM", 0.024, 0.028, 0.44, mats["rubber"], 0.0)
        wiper_xs = (0.45,) if emu_style in ("krl_tm6000_cab", "krl_tm7000_cab", "krl_ea203_cab") else (-0.54, 0.54)
        for wx in wiper_xs:
            link_obj(
                f"KrlWiper_{int(wx * 100)}",
                wiper_m,
                (wx, face_y(1.42) - 0.10, base_z + 1.42),
                rot=(-slope_ang, 0.24, 0.0),
                static_list=static_objs,
            )
        mirror_m = bevel_box("KrlMirrorM", 0.12, 0.05, 0.28, mats["underframe"], 0.0)
        for sx in (-1.0, 1.0):
            link_obj(
                f"KrlMirror_{int(sx)}",
                mirror_m,
                (sx * (car_w / 2.0 + 0.09), front_y + 0.92, base_z + 1.54),
                static_list=static_objs,
            )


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

    nose_slope_y = NOSE_SLOPE_BY_STYLE.get(emu_style, 0.12) if is_cab else 0.0

    asm = VehicleAssembly(vid)
    asm.set_bogie_pivots(bogie_y)
    static_objs = asm.bucket("body")

    # 1. Underframe chassis + KRL electric traction equipment (VVVF / SIV / air reservoirs)
    add_coach_underframe(spec, body_l, car_w, mats, asm.bucket("underframe"), lod_level=lod_level)

    # 2. Modern 2-axle commuter air-suspension bogies + single-mesh WheelSet_* (4 axles)
    add_bogie("FrontBogie", -bogie_y, spec["bogieStyle"], mats, asm.bucket("bogie_front"), lod_level=lod_level)
    add_bogie("RearBogie", bogie_y, spec["bogieStyle"], mats, asm.bucket("bogie_rear"), lod_level=lod_level)

    # 3. Sculpted hard-surface EMU carbody shell (exact nose rake per series!)
    shell = link_obj(
        f"BodyShell_{vid}",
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

    articulated = add_articulated_doors(spec, asm, shell, body_half_l, car_w, base_z, body_h, mats, lod_level=lod_level)

    # 4. Couplers & gangways: TC has front cab face + rear gangway; M has gangway on both ends
    for end_sign in (-1.0, 1.0):
        ep = "Front" if end_sign < 0 else "Rear"
        end_bucket = asm.bucket("coupler_front" if end_sign < 0 else "coupler_rear")
        add_coupler_and_hoses(ep, end_sign, half_overall, mats, end_bucket, lod_level=lod_level)
        if not (is_cab and end_sign < 0):
            add_coach_gangway(
                ep, end_sign, body_half_l, base_z, spec.get("gangwayStyle", "modern_pleated"), mats, end_bucket, lod_level=lod_level
            )

    # 5. Reference-accurate front cab face (TC only)
    if is_cab:
        _add_krl_cab_face(spec, body_half_l, car_w, base_z, body_h, nose_slope_y, mats, static_objs, lod_level=lod_level)

    # 6. Sliding doors (4-door standard, 3-door KfW i9000, or 2-door EA203 Airport Express)
    add_coach_doors(
        spec, body_half_l, car_w, base_z, mats, asm.bucket("doors"), lod_level=lod_level,
        glass_bucket=asm.bucket("glass"), articulated=articulated,
    )

    # 7. Passenger windows + cab side glazing + LED destination panels
    add_coach_windows(spec, body_l, car_w, base_z, mats, static_objs, lod_level=lod_level)

    # 8. Cambered roof + AC pods + resistor grid + 3D 1500V DC Pantograph (Z = 4.82 m on M cars!)
    add_coach_roof_and_equipment(
        spec, body_l, car_w, base_z, body_h, mats, asm.bucket("roof"), lod_level=lod_level, front_inset_y=nose_slope_y, asm=asm
    )

    if is_ultra():
        add_ultra_coach_detail(spec, asm, body_l, car_w, base_z, body_h, mats)
        add_roof_unit_detail(asm, mats)
        add_ultra_bogie_frames(asm, bogie_y, mats, (-0.82, 0.82), is_loco=False)
    return asm.join_by_category(lod_level=lod_level)
