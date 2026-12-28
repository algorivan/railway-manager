"""
Modeled 3D Interior Layouts for Indonesian Non-KRL Rolling Stock (Visible Behind Tinted Glass
on Side / 3/4 / Close-up Renders AND Inspectable in Three.js When Hiding `Roof`!).

Supported `interiorStyle` presets:
  - eco_blue_106        : K3 106 (3+2 facing upright blue economy benches + center aisle)
  - eco_maroon_recline  : K3 Prem 2017 (2+2 maroon reclining seats, half facing each way)
  - eco_tan_recline     : K3 SS 2018 (2+2 tan reclining seats, half facing each way)
  - eco_captain_orange  : K3 NG V1 & K3 SSNG (2+2 charcoal captain seats w/ bright orange headrests!)
  - exec_blue_curtain   : K1 Kaca Lebar (2+2 spacious blue executive seats + cream side curtains)
  - exec_blue_individual: K1 Kaca Pesawat / K1 New Image 2016 (2+2 blue executive reclining seats)
  - exec_dark_cream_ssng: K1 SS 2018 / K1 SSNG (2+2 dark executive seats w/ cream headrests)
  - dining_classic_lamps: M1 Restorasi (café tables, red booths, warm glowing table lamps + rear kitchen)
  - dining_ssng_pendant : M1 SSNG (modern café tables, stools, warm pendant lamps + rear stainless galley)
  - dining_plus_genset  : MP3 (front café booths + warm lamps, rear twin diesel generator blocks)
  - genset_blocks       : P / P SSNG (twin industrial diesel engine + alternator generator sets)
  - rescue_workshop     : NR Penolong (workbench, red rolling tool chest, wall tool rack, jack crates)
  - medical_clinic_beds : KRD Penolong (3 hospital beds w/ white sheets, IV poles, clinic cabinets + cab desk)
  - loco_single_cab / loco_dual_cab / loco_center_cab / mtt_dual_cab / pbr_single_cab
"""

import math

from .mesh_utils import bevel_box, cyl_mesh, is_ultra, link_obj
from .ultra_fittings import add_ultra_cabin, add_ultra_seat_pair


_ULTRA_MATS = {}


def _add_seat_unit(prefix, x, y, z_floor, width_x, seat_mat, headrest_mat, bucket, facing_sign=-1.0):
    """Lightweight low-poly molded railway seat (cushion + cleanly aligned backrest & headrest)."""
    if is_ultra():
        add_ultra_seat_pair(prefix, x, y, z_floor, width_x, seat_mat, headrest_mat, _ULTRA_MATS, bucket, facing_sign)
        return
    pan = bevel_box(f"{prefix}_PanM", width_x, 0.44, 0.14, seat_mat, 0.0)
    link_obj(f"{prefix}_Pan", pan, (x, y, z_floor + 0.42), static_list=bucket)
    tilt = facing_sign * 0.10
    back = bevel_box(f"{prefix}_BackM", width_x, 0.13, 0.72, seat_mat, 0.0)
    link_obj(
        f"{prefix}_Back",
        back,
        (x, y - facing_sign * 0.21, z_floor + 0.80),
        rot=(tilt, 0.0, 0.0),
        static_list=bucket,
    )
    if headrest_mat is not None:
        hr = bevel_box(f"{prefix}_HrM", width_x * 0.88, 0.13, 0.18, headrest_mat, 0.0)
        link_obj(
            f"{prefix}_Hr",
            hr,
            (x, y - facing_sign * 0.25, z_floor + 1.22),
            rot=(tilt, 0.0, 0.0),
            static_list=bucket,
        )


def _seat_rows(spec, istyle, lod_level):
    """Rows per coach. Two-way coaches and the high-poly master use the real count of each type."""
    if istyle == "eco_blue_106":
        return 21 if is_ultra() else 10
    seats = {"eco_maroon_recline": 80, "eco_tan_recline": 80, "eco_captain_orange": 72, "exec_blue_curtain": 52}.get(istyle, 50)
    if is_ultra() or istyle in TWO_WAY_SEATS:
        return math.ceil(seats / 4)
    return 10 if istyle.startswith("exec_") else 12


# Ekonomi Premium: fixed 2+2 seats, half facing each way, so rows 10 and 11 face each other mid-coach.
# New Generation and Eksekutif seats turn around, so they all face the direction of travel.
TWO_WAY_SEATS = ("eco_maroon_recline", "eco_tan_recline")


def add_coach_interior(spec, body_l, car_w, base_z, mats, bucket, lod_level=0):
    """Builds variant-specific 3D interior inside hollow carbody shell (LOD0 detailed; LOD1 lightweight)."""
    if lod_level >= 2:
        return
    istyle = spec.get("interiorStyle")
    if not istyle:
        return

    _ULTRA_MATS.update(mats)
    z_fl = base_z + 0.10
    inner_w = car_w - 0.28
    salon_l = body_l - 3.6

    # Cabin floor & interior white ceiling light strip (illuminates seats subtly behind tinted glass!)
    link_obj(
        "Int_Floor",
        bevel_box("IntFloorM", inner_w, body_l - 0.4, 0.06, mats["int_floor"], 0.0),
        (0.0, 0.0, z_fl),
        static_list=bucket,
    )
    if lod_level == 0 and istyle not in ("genset_blocks",):
        link_obj(
            "Int_CeilingLight",
            bevel_box("IntCeilLM", 0.36, salon_l - 0.4, 0.04, mats["int_cabin_light"], 0.0),
            (0.0, 0.0, base_z + 2.08),
            static_list=bucket,
        )
    if lod_level == 1:
        # Lightweight LOD1 interior mass (keeps LOD1 GLB well under 300 KB!)
        link_obj(
            "Int_Lod1BlockL",
            bevel_box("IntL1LM", 0.88, salon_l, 0.92, mats["int_seat"], 0.0),
            (-0.78, 0.0, z_fl + 0.48),
            static_list=bucket,
        )
        link_obj(
            "Int_Lod1BlockR",
            bevel_box("IntL1RM", 0.88, salon_l, 0.92, mats["int_seat"], 0.0),
            (0.78, 0.0, z_fl + 0.48),
            static_list=bucket,
        )
        return
    # Interior end partition walls separating vestibule doors from passenger salon
    for end_s in (-1.0, 1.0):
        py = end_s * (body_l / 2.0 - 1.72)
        for sx in (-1.0, 1.0):
            link_obj(
                f"Int_Part_{int(end_s)}_{int(sx)}",
                bevel_box(f"IntPartM_{int(end_s)}_{int(sx)}", 0.88, 0.08, 2.02, mats["int_wall"], 0.0),
                (sx * (inner_w / 2.0 - 0.44), py, z_fl + 1.02),
                static_list=bucket,
            )

    if is_ultra() and istyle.startswith(("eco_", "exec_")):
        add_ultra_cabin(body_l, car_w, base_z, mats, bucket, 10, curtains=istyle.startswith("exec_"))

    if istyle == "eco_blue_106":
        # 10 facing 3+2 economy rows (blue upright seats, clean & budget-friendly < 400 KB GLB!)
        n_rows = _seat_rows(spec, istyle, lod_level)
        step = salon_l / n_rows
        for i in range(n_rows):
            ry = -salon_l / 2.0 + step * (i + 0.5)
            f_sign = 1.0 if i % 2 == 0 else -1.0
            _add_seat_unit(f"K3L_{i}", -0.74, ry, z_fl, 1.04, mats["int_seat"], mats["int_headrest_cream"], bucket, f_sign)
            _add_seat_unit(f"K3R_{i}", 0.84, ry, z_fl, 0.82, mats["int_seat"], mats["int_headrest_cream"], bucket, f_sign)

    elif istyle in (
        "eco_maroon_recline",
        "eco_tan_recline",
        "eco_captain_orange",
        "exec_blue_individual",
        "exec_blue_curtain",
        "exec_dark_cream_ssng",
    ):
        is_exec = istyle.startswith("exec_")
        n_rows = _seat_rows(spec, istyle, lod_level)
        step = salon_l / n_rows
        hr_mat = (
            mats["int_headrest_orange"]
            if istyle == "eco_captain_orange"
            else (mats["int_headrest_cream"] if is_exec else None)
        )
        for i in range(n_rows):
            ry = -salon_l / 2.0 + step * (i + 0.5)
            facing = 1.0 if istyle in TWO_WAY_SEATS and i < n_rows / 2 else -1.0
            _add_seat_unit(f"SL_{i}", -0.82, ry, z_fl, 0.92, mats["int_seat"], hr_mat, bucket, facing)
            _add_seat_unit(f"SR_{i}", 0.82, ry, z_fl, 0.92, mats["int_seat"], hr_mat, bucket, facing)
        # Signature cream window curtains between wide K1 Kaca Lebar windows!
        if istyle == "exec_blue_curtain" and lod_level == 0:
            curt_m = bevel_box("K1CurtM", 0.06, 0.24, 0.86, mats["int_headrest_cream"], 0.0)
            for side in (-1.0, 1.0):
                for cy in (-6.6, -4.1, -1.6, 0.9, 3.4, 5.9):
                    link_obj(f"Curt_{int(side)}_{int(cy * 10)}", curt_m, (side * (inner_w / 2.0 - 0.02), cy, z_fl + 1.38), static_list=bucket)

    elif istyle in ("dining_classic_lamps", "dining_ssng_pendant"):
        # Café dining zone (-7.4 .. +1.8) + rear stainless kitchen galley (+2.2 .. +7.4)
        is_ssng = istyle == "dining_ssng_pendant"
        table_ys = (-6.2, -3.9, -1.6, 0.7)
        for idx, ty in enumerate(table_ys):
            for side in (-1.0, 1.0):
                tx = side * 0.86
                # Wooden dining table
                link_obj(
                    f"DinTbl_{idx}_{int(side)}",
                    bevel_box(f"DinTblM_{idx}_{int(side)}", 0.78, 0.96, 0.08, mats["int_wood"], 0.0),
                    (tx, ty, z_fl + 0.74),
                    static_list=bucket,
                )
                link_obj(
                    f"DinLeg_{idx}_{int(side)}",
                    cyl_mesh(f"DinLegM_{idx}_{int(side)}", 0.06, 0.72, mats["mech_steel"], 6, "Z"),
                    (tx, ty, z_fl + 0.36),
                    static_list=bucket,
                )
                # Facing booth seats flanking table
                _add_seat_unit(f"DinStA_{idx}_{int(side)}", tx, ty - 0.72, z_fl, 0.78, mats["int_seat"], None, bucket, 1.0)
                _add_seat_unit(f"DinStB_{idx}_{int(side)}", tx, ty + 0.72, z_fl, 0.78, mats["int_seat"], None, bucket, -1.0)
                # Warm glowing café table lamp (classic) or hanging pendant lamp (SSNG) — clearly seen through windows!
                if lod_level == 0:
                    lz = z_fl + (1.66 if is_ssng else 1.02)
                    link_obj(
                        f"DinLamp_{idx}_{int(side)}",
                        cyl_mesh(f"DinLampM_{idx}_{int(side)}", 0.11, 0.20, mats["int_lamp"], 8, "Z"),
                        (side * 1.06, ty, lz),
                        static_list=bucket,
                    )
        # Rear stainless steel kitchen counter & serving partition
        link_obj(
            "Kit_Counter",
            bevel_box("KitCntM", 1.10, 4.4, 0.92, mats["mech_steel"], 0.0),
            (-0.62, 4.9, z_fl + 0.46),
            static_list=bucket,
        )
        link_obj(
            "Kit_Cabinet",
            bevel_box("KitCabM", 0.96, 3.8, 1.80, mats["int_wall"], 0.0),
            (0.68, 5.2, z_fl + 0.90),
            static_list=bucket,
        )

    elif istyle == "dining_plus_genset":
        # MP3 Hybrid: Front half dining café (-7.2 .. -0.4) + acoustic bulkhead + rear diesel genset (+0.8 .. +7.2)
        for idx, ty in enumerate((-6.0, -3.8, -1.6)):
            for side in (-1.0, 1.0):
                tx = side * 0.86
                link_obj(
                    f"MPTbl_{idx}_{int(side)}",
                    bevel_box(f"MPTblM_{idx}_{int(side)}", 0.76, 0.86, 0.08, mats["int_wood"], 0.0),
                    (tx, ty, z_fl + 0.74),
                    static_list=bucket,
                )
                _add_seat_unit(f"MPSt_{idx}_{int(side)}", tx, ty - 0.62, z_fl, 0.74, mats["int_seat"], None, bucket, 1.0)
                if lod_level == 0:
                    link_obj(
                        f"MPLamp_{idx}_{int(side)}",
                        cyl_mesh(f"MPLampM_{idx}_{int(side)}", 0.10, 0.18, mats["int_lamp"], 8, "Z"),
                        (side * 1.05, ty, z_fl + 1.02),
                        static_list=bucket,
                    )
        # Acoustic divider bulkhead
        link_obj("MP_Bulkhead", bevel_box("MPBulkM", inner_w, 0.22, 2.02, mats["mech_steel"], 0.0), (0.0, 0.2, z_fl + 1.02), static_list=bucket)
        # Rear diesel generator block
        link_obj("MP_GensetBlock", bevel_box("MPGenM", 1.48, 4.8, 1.38, mats["work_gray"], 0.02), (0.0, 4.1, z_fl + 0.72), static_list=bucket)
        link_obj("MP_Alternator", cyl_mesh("MPAltM", 0.56, 1.4, mats["mech_steel"], 10, "Y"), (0.0, 1.8, z_fl + 0.78), static_list=bucket)

    elif istyle == "genset_blocks":
        # P / P SSNG: Twin large industrial diesel prime-movers + electrical switchgear cabinet
        for idx, gy in enumerate((-3.8, 3.2)):
            link_obj(f"P_Engine_{idx}", bevel_box(f"PEngM_{idx}", 1.54, 4.2, 1.42, mats["work_gray"], 0.02), (0.0, gy, z_fl + 0.74), static_list=bucket)
            link_obj(f"P_Alt_{idx}", cyl_mesh(f"PAltM_{idx}", 0.54, 1.2, mats["mech_steel"], 10, "Y"), (0.0, gy - 2.2, z_fl + 0.76), static_list=bucket)
        link_obj("P_Switchboard", bevel_box("PSwM", 1.80, 1.4, 1.75, mats["int_wall"], 0.0), (0.0, 6.8, z_fl + 0.88), static_list=bucket)

    elif istyle == "rescue_workshop":
        # NR Kereta Penolong: Bright red rolling tool cabinet + workbench + rescue jack crates (visible in Plate 22!)
        link_obj("NR_ToolChest", bevel_box("NRToolM", 0.88, 1.65, 1.24, mats["int_tool_red"], 0.02), (-0.75, -5.2, z_fl + 0.64), static_list=bucket)
        link_obj("NR_ToolChest2", bevel_box("NRTool2M", 0.88, 1.55, 1.20, mats["int_tool_red"], 0.02), (0.75, 5.2, z_fl + 0.62), static_list=bucket)
        link_obj("NR_Workbench", bevel_box("NRBenchM", 0.86, 4.6, 0.88, mats["work_gray"], 0.01), (0.76, -3.5, z_fl + 0.44), static_list=bucket)
        link_obj("NR_JackRack", bevel_box("NRJackM", 1.10, 3.4, 1.15, mats["safety_yellow"], 0.02), (0.0, 0.2, z_fl + 0.58), static_list=bucket)
        link_obj("NR_GenRack", bevel_box("NRGenM", 1.15, 2.8, 1.25, mats["mech_steel"], 0.02), (-0.58, 4.6, z_fl + 0.64), static_list=bucket)
        if lod_level == 0:
            # Bright interior workshop ceiling strip so tool chest glows clearly behind workshop windows!
            link_obj("NR_WorkLight", bevel_box("NRWLM", 0.22, 10.0, 0.06, mats["int_lamp"], 0.0), (0.0, 0.0, z_fl + 1.98), static_list=bucket)

    elif istyle == "medical_clinic_beds":
        # KRD Penolong / Railclinic: 3 hospital beds + white sheets + stainless IV drip stands + front cab console!
        for idx, by in enumerate((1.8, 4.3, 6.6)):
            link_obj(f"KRD_BedFrame_{idx}", bevel_box(f"KRDBedFM_{idx}", 0.96, 1.92, 0.34, mats["mech_steel"], 0.01), (-0.74, by, z_fl + 0.48), static_list=bucket)
            link_obj(f"KRD_Mattress_{idx}", bevel_box(f"KRDMatM_{idx}", 0.92, 1.86, 0.22, mats["int_med_white"], 0.02), (-0.74, by, z_fl + 0.74), static_list=bucket)
            link_obj(f"KRD_Sheet_{idx}", bevel_box(f"KRDShM_{idx}", 0.94, 1.15, 0.08, mats["int_seat"], 0.0), (-0.74, by + 0.24, z_fl + 0.87), static_list=bucket)
            if lod_level == 0:
                link_obj(f"KRD_IVPole_{idx}", cyl_mesh(f"KRDIVM_{idx}", 0.025, 1.65, mats["mech_steel"], 6, "Z"), (-0.18, by - 0.62, z_fl + 0.86), static_list=bucket)
        link_obj("KRD_MedCabinet", bevel_box("KRDMedCabM", 0.76, 5.8, 1.45, mats["int_med_white"], 0.01), (0.86, 4.2, z_fl + 0.74), static_list=bucket)
        # Front rescue equipment rack & driver control desk
        link_obj("KRD_EquipRack", bevel_box("KRDEqM", 1.10, 2.8, 1.32, mats["int_tool_red"], 0.02), (0.0, -2.0, z_fl + 0.68), static_list=bucket)
        link_obj("KRD_CabDesk", bevel_box("KRDDeskM", 2.10, 0.72, 0.94, mats["work_gray"], 0.02), (0.0, -8.55, z_fl + 0.52), static_list=bucket)
        if lod_level == 0:
            link_obj("KRD_ClinicLight", bevel_box("KRDCLM", 0.26, 8.2, 0.05, mats["int_lamp"], 0.0), (0.0, 3.8, z_fl + 1.98), static_list=bucket)


def add_loco_cab_interior(cab_ys, base_z, mats, bucket, lod_level=0):
    """Adds clean driver control console & twin cab seats inside locomotive / MTT / PBR cabs."""
    if lod_level >= 2:
        return
    _ULTRA_MATS.update(mats)
    z_fl = base_z + 0.16
    for idx, cy in enumerate(cab_ys):
        link_obj(
            f"CabDesk_{idx}",
            bevel_box(f"CabDeskM_{idx}", 1.96, 0.64, 0.92, mats["work_gray"], 0.02),
            (0.0, cy - 0.52 if cy <= 0 else cy + 0.52, z_fl + 0.50),
            static_list=bucket,
        )
        for sx in (-0.64, 0.64):
            _add_seat_unit(
                f"CabSeat_{idx}_{int(sx * 10)}",
                sx,
                cy + (0.28 if cy <= 0 else -0.28),
                z_fl,
                0.56,
                mats["int_seat"],
                None,
                bucket,
                -1.0 if cy <= 0 else 1.0,
            )
