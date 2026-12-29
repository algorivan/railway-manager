"""
Indonesian Rescue & Track Maintenance Rolling Stock Builders (Vol. 02 — Plates 22–25):
  - NR_RESCUE    (Plate 22): NR Kereta Penolong — yellow/navy rescue workshop coach w/ double cargo doors,
                             red tool chests visible behind 2 workshop windows & 3 triple-lamp roof floodlights!
  - KRD_PENOLONG (Plate 23): KRD Penolong — self-propelled sloped-nose rescue & medical railcar w/ amber beacon,
                             yellow/black hazard pilot, equipment doors & 3 medical windows showing hospital beds!
  - MTT_TAMPER   (Plate 24): MTT Multi Tie Tamper — twin sloped glass cabs, amber beacons, open structural
                             mid-chassis bridge housing stowed hydraulic tamping tines, hoses & guide wheel!
  - PBR_BALLAST  (Plate 25): PBR Ballast Regulator — compact 2-axle machine w/ elevated panoramic cab (white roof),
                             front V-shaped hydraulic plow blade, stowed side wings & rear rotary sweeper brush!
"""

import math
from components.bogies import add_bogie
from components.couplers import add_coach_gangway, add_coupler_and_hoses
from components.doors import add_coach_doors
from components.interior import add_coach_interior, add_loco_cab_interior
from components.mesh_utils import (
    VehicleAssembly,
    bevel_box,
    chamfered_body_shell,
    cyl_mesh,
    hollow_coach_shell,
    link_obj,
)
from components.roof_equipment import add_coach_roof_and_equipment
from components.underframe import add_coach_underframe
from components.wheelsets import RAIL_TOP_Z
from components.windows import add_coach_windows, add_recessed_louver_bay, add_recessed_window, get_coach_window_openings


def _build_nr_rescue(spec, mats, lod_level=0, keep_editable=False):
    vid = spec["id"]
    overall_l = float(spec["lengthMeters"])
    body_l = float(spec["carbodyLengthMeters"])
    half_overall = overall_l / 2.0
    body_half_l = body_l / 2.0
    car_w = float(spec["widthMeters"])
    base_z = RAIL_TOP_Z + 1.15
    body_h = 2.26
    bogie_y = float(spec["bogiePivotOffsetMeters"])

    asm = VehicleAssembly(vid)
    add_coach_underframe(spec, body_l, car_w, mats, asm.bucket("underframe"), lod_level=lod_level)
    asm.set_bogie_pivots(bogie_y)
    add_bogie("FrontBogie", -bogie_y, spec["bogieStyle"], mats, asm.bucket("bogie_front"), lod_level=lod_level)
    add_bogie("RearBogie", bogie_y, spec["bogieStyle"], mats, asm.bucket("bogie_rear"), lod_level=lod_level)

    left_open, right_open = get_coach_window_openings(spec, body_l)
    if lod_level == 0:
        shell = hollow_coach_shell(f"BodyM_{vid}", car_w, body_l, body_h, left_open, right_open, mats["livery"])
    else:
        shell = chamfered_body_shell(f"BodyM_{vid}", car_w, body_l, body_h, 0.10, 0.12, 0.0, mats["livery"], (-body_half_l, body_half_l), (0.0, body_h))
    link_obj(f"BodyShell_{vid}", shell, (0.0, 0.0, base_z), static_list=asm.bucket("body"))

    if lod_level == 0:
        add_coach_interior(spec, body_l, car_w, base_z, mats, asm.bucket("interior"), lod_level=lod_level)
    for end_sign, bkey, ep in ((-1.0, "coupler_front", "Front"), (1.0, "coupler_rear", "Rear")):
        add_coupler_and_hoses(ep, end_sign, half_overall, mats, asm.bucket(bkey), lod_level=lod_level)
        add_coach_gangway(ep, end_sign, body_half_l, base_z, "classic_rubber", mats, asm.bucket(bkey), lod_level=lod_level)

    add_coach_doors(spec, body_half_l, car_w, base_z, mats, asm.bucket("doors"), lod_level=lod_level, glass_bucket=asm.bucket("glass"))
    add_coach_windows(spec, body_l, car_w, base_z, mats, asm.bucket("body"), lod_level=lod_level, glass_bucket=asm.bucket("glass"), decal_bucket=asm.bucket("decals"))
    add_coach_roof_and_equipment(spec, body_l, car_w, base_z, body_h, mats, asm.bucket("roof"), lod_level=lod_level)

    # Rescue floodlight work brackets & corner hazard bumpers in WorkEquipment
    if lod_level <= 1:
        for end_s in (-1.0, 1.0):
            link_obj(f"NRBumper_{int(end_s)}", bevel_box(f"NRBmpM_{int(end_s)}", car_w - 0.12, 0.16, 0.28, mats["safety_yellow"], 0.015), (0.0, end_s * (body_half_l + 0.06), RAIL_TOP_Z + 0.92), static_list=asm.bucket("work_equipment"))

    if keep_editable:
        asm.move_all_to_collections()
        return asm
    return asm.join_by_category(lod_level=lod_level)


def _build_krd_penolong(spec, mats, lod_level=0, keep_editable=False):
    vid = spec["id"]
    overall_l = float(spec["lengthMeters"])
    body_l = float(spec["carbodyLengthMeters"])
    half_overall = overall_l / 2.0
    body_half_l = body_l / 2.0
    car_w = float(spec["widthMeters"])
    base_z = RAIL_TOP_Z + 1.15
    body_h = 2.28
    bogie_y = float(spec["bogiePivotOffsetMeters"])

    asm = VehicleAssembly(vid)
    add_coach_underframe(spec, body_l, car_w, mats, asm.bucket("underframe"), lod_level=lod_level)
    asm.set_bogie_pivots(bogie_y)
    add_bogie("FrontBogie", -bogie_y, spec["bogieStyle"], mats, asm.bucket("bogie_front"), lod_level=lod_level)
    add_bogie("RearBogie", bogie_y, spec["bogieStyle"], mats, asm.bucket("bogie_rear"), lod_level=lod_level)

    left_open, right_open = get_coach_window_openings(spec, body_l)
    if lod_level == 0:
        # The shell sits 0.6 m behind the middle of the car, the windows do not
        left_open, right_open = ([(y0 - 0.6, y1 - 0.6, z0, z1) for y0, y1, z0, z1 in o] for o in (left_open, right_open))
        shell = hollow_coach_shell(f"BodyM_{vid}", car_w, body_l - 1.2, body_h, left_open, right_open, mats["livery"])
        link_obj(f"BodyShell_{vid}", shell, (0.0, 0.6, base_z), static_list=asm.bucket("body"))
    else:
        shell = chamfered_body_shell(f"BodyM_{vid}", car_w, body_l, body_h, 0.12, 0.14, 0.22, mats["livery"], (-body_half_l, body_half_l), (0.0, body_h))
        link_obj(f"BodyShell_{vid}", shell, (0.0, 0.0, base_z), static_list=asm.bucket("body"))

    # Sloped self-propelled single-end KRD rescue cab nose at front (-Y)
    nose_y = -body_half_l + 0.72
    link_obj(
        "KRDSlopedCab",
        chamfered_body_shell("KRDCabM", car_w - 0.04, 1.50, body_h, 0.24, 0.26, 0.34, mats["livery"], (-body_half_l, body_half_l), (0.0, body_h), y_offset=nose_y),
        (0.0, nose_y, base_z),
        static_list=asm.bucket("body"),
    )
    # Twin front cab windshields + center headlights + hazard cowcatcher pilot!
    for wx in (-0.56, 0.56):
        link_obj(f"KRDWind_{int(wx * 100)}", bevel_box(f"KRDWindM_{int(wx * 100)}", 0.96, 0.12, 0.72, mats["glass"], 0.01), (wx, -body_half_l + 0.24, base_z + 1.56), rot=(0.18, 0.0, 0.0), static_list=asm.bucket("glass"))
        link_obj(f"KRDHL_{int(wx * 100)}", cyl_mesh(f"KRDHLM_{int(wx * 100)}", 0.11, 0.10, mats["headlight"], 10, "Y"), (wx * 1.4, -body_half_l - 0.02, base_z + 0.56), static_list=asm.bucket("decals"))
    link_obj("KRDTopHL", cyl_mesh("KRDTopHLM", 0.12, 0.10, mats["headlight"], 10, "Y"), (0.0, -body_half_l + 0.36, base_z + 2.12), static_list=asm.bucket("decals"))
    # Yellow/black hazard striped rescue cowcatcher apron at front
    link_obj("KRDPilot", bevel_box("KRDPilM", car_w - 0.22, 0.42, 0.62, mats["safety_yellow"], 0.03), (0.0, -body_half_l - 0.06, RAIL_TOP_Z + 0.48), rot=(-0.20, 0.0, 0.0), static_list=asm.bucket("work_equipment"))
    if lod_level <= 1:
        for sx in (-0.85, -0.35, 0.15, 0.65):
            link_obj(f"KRDPilStr_{int(sx * 100)}", bevel_box(f"KRDPS_{int(sx * 100)}", 0.20, 0.45, 0.58, mats["underframe"], 0.0), (sx, -body_half_l - 0.08, RAIL_TOP_Z + 0.48), rot=(-0.20, 0.0, 0.32), static_list=asm.bucket("work_equipment"))

    add_coach_interior(spec, body_l, car_w, base_z, mats, asm.bucket("interior"), lod_level=lod_level)

    add_coupler_and_hoses("Front", -1.0, half_overall, mats, asm.bucket("coupler_front"), lod_level=lod_level)
    add_coupler_and_hoses("Rear", 1.0, half_overall, mats, asm.bucket("coupler_rear"), lod_level=lod_level)
    add_coach_gangway("Rear", 1.0, body_half_l, base_z, "classic_rubber", mats, asm.bucket("coupler_rear"), lod_level=lod_level)

    add_coach_doors(spec, body_half_l, car_w, base_z, mats, asm.bucket("doors"), lod_level=lod_level, glass_bucket=asm.bucket("glass"))
    add_coach_windows(spec, body_l, car_w, base_z, mats, asm.bucket("body"), lod_level=lod_level, glass_bucket=asm.bucket("glass"), decal_bucket=asm.bucket("decals"))
    add_coach_roof_and_equipment(spec, body_l, car_w, base_z, body_h, mats, asm.bucket("roof"), lod_level=lod_level, front_inset_y=0.35)

    if keep_editable:
        asm.move_all_to_collections()
        return asm
    return asm.join_by_category(lod_level=lod_level)


def _build_mtt_tamper(spec, mats, lod_level=0, keep_editable=False):
    """
    Plate 24: Plasser & Theurer-style Twin-Cab Yellow Multi Tie Tamper (MTT):
      - Heavy yellow structural main bridge frame with open mid-chassis work bay
      - Twin sloped panoramic yellow glass cabs at Ends A & B + amber roof beacons
      - Detailed stowed hydraulic tamping banks (tamping tines, lifting-lining frame, cylinders, hoses & guide wheel!)
      - 2 two-axle bogies + rooftop hydraulic power & cooling module
    """
    vid = spec["id"]
    overall_l = float(spec["lengthMeters"])
    half_l = overall_l / 2.0
    car_w = float(spec["widthMeters"])
    bogie_y = float(spec["bogiePivotOffsetMeters"])
    base_z = RAIL_TOP_Z + 1.15

    asm = VehicleAssembly(vid)
    body_b = asm.bucket("body")
    roof_b = asm.bucket("roof")
    glass_b = asm.bucket("glass")
    doors_b = asm.bucket("doors")
    uf_b = asm.bucket("underframe")
    work_b = asm.bucket("work_equipment")
    decal_b = asm.bucket("decals")

    # 1. Structural elevated bridge chassis (twin longitudinal yellow girders + dark steel sub-frame)
    link_obj("MTT_Deck", bevel_box("MTTDeckM", car_w - 0.14, overall_l - 0.5, 0.34, mats["underframe"], 0.025 if lod_level == 0 else 0.0), (0.0, 0.0, RAIL_TOP_Z + 1.04), static_list=uf_b)
    # Prominent high yellow main longitudinal side bridge girders flanking the open tamping bay!
    for side in (-1.0, 1.0):
        link_obj(f"MTT_Girder_{int(side)}", bevel_box(f"MTTGirdM_{int(side)}", 0.24, overall_l - 1.2, 0.56, mats["safety_yellow"], 0.02), (side * (car_w / 2.0 - 0.16), 0.0, base_z + 0.24), static_list=body_b)
    # Central upper machinery bridge spine firmly supported by heavy structural gantry columns to chassis!
    link_obj("MTT_UpperBridge", bevel_box("MTTBrdgM", 1.88, 7.6, 0.76, mats["safety_yellow"], 0.03), (0.0, 0.0, base_z + 1.66), static_list=body_b)
    # Four sturdy yellow gantry structural piers anchoring upper bridge directly to side girders (zero floating!)
    pier_m = bevel_box("MTTPierM", 0.24, 0.42, 1.56, mats["safety_yellow"], 0.015)
    for sx in (-0.98, 0.98):
        for py in (-3.25, 3.25):
            link_obj(f"MTT_Pier_{int(sx * 100)}_{int(py * 100)}", pier_m, (sx, py, base_z + 1.02), static_list=body_b)
    link_obj("MTT_HydCooler", bevel_box("MTTCoolM", 1.68, 3.6, 0.32, mats["roof"], 0.03), (0.0, 0.4, base_z + 2.18), static_list=roof_b)
    for side in (-1.0, 1.0):
        add_recessed_louver_bay(f"MTT_EngLv_{int(side)}", side, 0.94, 1.8, base_z + 1.66, 2.2, 0.54, mats, body_b, lod_level=lod_level, vertical_dividers=False)

    # 2. Bogies (2 two-axle bogies) & couplers
    asm.set_bogie_pivots(bogie_y)
    add_bogie("FrontBogie", -bogie_y, spec["bogieStyle"], mats, asm.bucket("bogie_front"), lod_level=lod_level)
    add_bogie("RearBogie", bogie_y, spec["bogieStyle"], mats, asm.bucket("bogie_rear"), lod_level=lod_level)
    add_coupler_and_hoses("Front", -1.0, half_l, mats, asm.bucket("coupler_front"), lod_level=lod_level)
    add_coupler_and_hoses("Rear", 1.0, half_l, mats, asm.bucket("coupler_rear"), lod_level=lod_level)

    # 3. Twin Sloped Glass Cabs at BOTH Ends A (-Y) and B (+Y)!
    cab_ys = (-half_l + 2.25, half_l - 2.25)
    for idx, (end, cy) in enumerate(((-1.0, cab_ys[0]), (1.0, cab_ys[1]))):
        link_obj(
            f"MTT_Cab_{idx}",
            chamfered_body_shell(f"MTTCabM_{idx}", car_w - 0.08, 3.4, 2.18, 0.24, 0.24, 0.36, mats["livery"], (-half_l, half_l), (0.0, 2.3), y_offset=cy, y_flip=(end > 0)),
            (0.0, cy, base_z),
            rot=(0.0, 0.0, math.pi if end > 0 else 0.0),
            static_list=body_b,
        )
        link_obj(f"MTT_CabRoof_{idx}", bevel_box(f"MTTCabRM_{idx}", car_w - 0.26, 3.1, 0.14, mats["roof"], 0.03), (0.0, cy, base_z + 2.24), static_list=roof_b)
        # Signature amber rotating beacon on BOTH cab roofs!
        link_obj(f"MTT_Beacon_{idx}", cyl_mesh(f"MTTBcnM_{idx}", 0.14, 0.22, mats["amber_beacon"], 10, "Z"), (0.0, cy + end * 0.85, base_z + 2.42), static_list=roof_b)
        # Panoramic front/rear cab glass + side glass + cab door
        ws_y = cy + end * 1.48
        link_obj(f"MTT_Wind_{idx}", bevel_box(f"MTTWindM_{idx}", car_w - 0.54, 0.14, 0.92, mats["glass"], 0.01), (0.0, ws_y, base_z + 1.42), rot=(-end * 0.20, 0.0, 0.0), static_list=glass_b)
        for hx in (-0.72, 0.72):
            link_obj(f"MTT_HL_{idx}_{int(hx * 100)}", cyl_mesh(f"MTTHLM_{idx}_{int(hx * 100)}", 0.10, 0.10, mats["headlight"], 8, "Y"), (hx, cy + end * 1.72, base_z + 0.56), static_list=decal_b)
        for side in (-1.0, 1.0):
            add_recessed_window(f"MTT_CabSW_{idx}_{int(side)}", side, (car_w - 0.08) / 2.0, cy + end * 0.45, base_z + 1.44, 1.65, 0.84, mats, body_b, lod_level=lod_level, rounded_r=0.04, glass_bucket=glass_b)
            link_obj(f"MTT_CabD_{idx}_{int(side)}", bevel_box(f"MTTCDM_{idx}_{int(side)}", 0.04, 0.76, 1.68, mats["rubber"], 0.0), (side * ((car_w - 0.08) / 2.0 + 0.01), cy - end * 0.85, base_z + 0.98), static_list=doors_b)

    add_loco_cab_interior(cab_ys, base_z, mats, asm.bucket("interior"), lod_level=lod_level)

    # 4. WORK EQUIPMENT (Stowed Traveling Configuration): Hydraulic Tamping Tines Bank, Lifting/Lining Unit & Guide Wheel!
    # Vertical hydraulic guide columns flanking tamping unit (-1.5 .. +1.5)
    col_m = cyl_mesh("MTTColM", 0.07, 1.45, mats["mech_steel"], 8, "Z")
    for sx in (-0.84, 0.84):
        for cy in (-1.35, 1.35):
            link_obj(f"MTT_Col_{int(sx * 100)}_{int(cy * 100)}", col_m, (sx, cy, base_z + 0.62), static_list=work_b)
    # Main hydraulic tamping carriage frame (stowed safely above rail clearance Z = RAIL_TOP_Z + 0.48!)
    link_obj("MTT_TampCarriage", bevel_box("MTTTampCM", 1.88, 2.9, 0.58, mats["work_gray"], 0.025), (0.0, 0.0, base_z + 0.68), static_list=work_b)
    link_obj("MTT_HydManifold", bevel_box("MTTHydMM", 1.42, 1.8, 0.38, mats["safety_yellow"], 0.02), (0.0, 0.0, base_z + 1.12), static_list=work_b)
    # 8 pairs of angled vibrating tamping tines + hydraulic squeeze cylinders (stowed!)
    if lod_level <= 1:
        tine_m = bevel_box("MTTTineM", 0.06, 0.08, 0.62, mats["mech_steel"], 0.0)
        cyl_m = cyl_mesh("MTTHydCylM", 0.06, 0.46, mats["safety_yellow"], 8, "Y")
        for sx in (-0.64, -0.44, 0.44, 0.64):
            for ty in (-0.95, -0.35, 0.35, 0.95):
                link_obj(f"MTT_Tine_{int(sx * 100)}_{int(ty * 100)}", tine_m, (sx, ty, RAIL_TOP_Z + 0.94), rot=(0.18 if ty < 0 else -0.18, 0.0, 0.0), static_list=work_b)
            link_obj(f"MTT_SqCyl_{int(sx * 100)}", cyl_m, (sx, 0.0, base_z + 0.28), static_list=work_b)
        # Small intermediate measuring/lifting guide wheel firmly mounted via vertical hydraulic struts to deck!
        gw_m = cyl_mesh("MTTGuideWM", 0.24, 0.10, mats["wheel"], 10, "X")
        strut_m = bevel_box("MTTGuideStrM", 0.14, 0.20, 0.74, mats["work_gray"], 0.01)
        for sx in (-0.54, 0.54):
            link_obj(f"MTT_GuideW_{int(sx * 100)}", gw_m, (sx, -2.55, RAIL_TOP_Z + 0.28), static_list=work_b)
            link_obj(f"MTT_GuideStr_{int(sx * 100)}", strut_m, (sx, -2.55, RAIL_TOP_Z + 0.65), static_list=work_b)
        link_obj("MTT_GuideAx", cyl_mesh("MTTGAxM", 0.05, 1.24, mats["work_gray"], 8, "X"), (0.0, -2.55, RAIL_TOP_Z + 0.28), static_list=work_b)
        # Side hydraulic guard rails along open mid-bay
        for side in (-1.0, 1.0):
            link_obj(f"MTT_MidRail_{int(side)}", bevel_box(f"MTTMR_{int(side)}", 0.04, 6.4, 0.05, mats["safety_yellow"], 0.0), (side * (car_w / 2.0 - 0.06), 0.0, base_z + 1.08), static_list=work_b)

    if keep_editable:
        asm.move_all_to_collections()
        return asm
    return asm.join_by_category(lod_level=lod_level)


def _build_pbr_ballast(spec, mats, lod_level=0, keep_editable=False):
    """
    Plate 25: Plasser PBR 400 Compact 2-Axle Yellow Ballast Regulator:
      - Compact yellow 2-axle chassis (4 wheels via rigid_single_axle)
      - Elevated front panoramic cab with white roof + amber beacon + cab interior
      - Front V-shaped hydraulic ballast plow blade (stowed traveling height, hazard striped)
      - Underbody stowed side wing plows folded cleanly inside loading gauge
      - Rear rotary ballast sweeper brush drum inside yellow/black hazard hood!
    """
    vid = spec["id"]
    overall_l = float(spec["lengthMeters"])
    half_l = overall_l / 2.0
    car_w = float(spec["widthMeters"])
    ax_y = float(spec["bogiePivotOffsetMeters"])
    base_z = RAIL_TOP_Z + 1.06

    asm = VehicleAssembly(vid)
    body_b = asm.bucket("body")
    roof_b = asm.bucket("roof")
    glass_b = asm.bucket("glass")
    doors_b = asm.bucket("doors")
    uf_b = asm.bucket("underframe")
    work_b = asm.bucket("work_equipment")
    decal_b = asm.bucket("decals")

    # 1. Compact rigid steel chassis spanning full length to support front V-plow, rear sweeper & BOTH couplers (zero floating!)
    link_obj("PBR_Chassis", bevel_box("PBRChM", car_w - 0.24, overall_l - 0.35, 0.34, mats["underframe"], 0.025 if lod_level == 0 else 0.0), (0.0, 0.0, RAIL_TOP_Z + 0.92), static_list=uf_b)
    link_obj("PBR_FrontBuffer", bevel_box("PBRFBufM", car_w - 0.26, 0.28, 0.38, mats["safety_yellow"], 0.02), (0.0, -half_l + 0.24, RAIL_TOP_Z + 0.96), static_list=uf_b)
    link_obj("PBR_RearBuffer", bevel_box("PBRRBufM", car_w - 0.26, 0.28, 0.38, mats["safety_yellow"], 0.02), (0.0, half_l - 0.24, RAIL_TOP_Z + 0.96), static_list=uf_b)
    link_obj("PBR_FuelBox", bevel_box("PBRFuelM", 1.85, 2.2, 0.44, mats["underframe"], 0.02), (0.0, 0.2, RAIL_TOP_Z + 0.56), static_list=uf_b)
    asm.set_bogie_pivots(ax_y)
    add_bogie("FrontBogie", -ax_y, "rigid_single_axle", mats, asm.bucket("bogie_front"), lod_level=lod_level)
    add_bogie("RearBogie", ax_y, "rigid_single_axle", mats, asm.bucket("bogie_rear"), lod_level=lod_level)
    add_coupler_and_hoses("Front", -1.0, half_l, mats, asm.bucket("coupler_front"), lod_level=lod_level)
    add_coupler_and_hoses("Rear", 1.0, half_l, mats, asm.bucket("coupler_rear"), lod_level=lod_level)

    # 2. Elevated Front Panoramic Operator Cab (white roof + amber beacon!) + Mid Engine Hood
    cab_y = -2.25
    link_obj("PBR_Cab", chamfered_body_shell("PBRCabM", car_w - 0.14, 3.05, 2.26, 0.18, 0.20, 0.14, mats["livery"], (-half_l, half_l), (0.0, 2.3), y_offset=cab_y), (0.0, cab_y, base_z), static_list=body_b)
    # Crisp white cab roof + amber rotating beacon (Plate 25!)
    link_obj("PBR_CabRoof", bevel_box("PBRRoofM", car_w - 0.18, 3.15, 0.16, mats["roof"], 0.03), (0.0, cab_y, base_z + 2.32), static_list=roof_b)
    link_obj("PBR_Beacon", cyl_mesh("PBRBcnM", 0.14, 0.22, mats["amber_beacon"], 10, "Z"), (0.0, cab_y - 0.85, base_z + 2.50), static_list=roof_b)
    # Panoramic front, rear & side cab windows
    link_obj("PBR_FrontWind", bevel_box("PBRFWM", car_w - 0.50, 0.12, 1.04, mats["glass"], 0.01), (0.0, cab_y - 1.44, base_z + 1.54), rot=(0.08, 0.0, 0.0), static_list=glass_b)
    link_obj("PBR_RearWind", bevel_box("PBRRWM", car_w - 0.62, 0.12, 0.82, mats["glass"], 0.01), (0.0, cab_y + 1.50, base_z + 1.62), static_list=glass_b)
    for side in (-1.0, 1.0):
        add_recessed_window(f"PBR_SideW_{int(side)}", side, (car_w - 0.14) / 2.0, cab_y - 0.25, base_z + 1.54, 1.85, 0.96, mats, body_b, lod_level=lod_level, rounded_r=0.04, glass_bucket=glass_b)
        link_obj(f"PBR_CabDoor_{int(side)}", bevel_box(f"PBRCDM_{int(side)}", 0.04, 0.72, 1.72, mats["rubber"], 0.0), (side * ((car_w - 0.14) / 2.0 + 0.01), cab_y + 0.96, base_z + 1.04), static_list=doors_b)

    # Engine compartment hood behind cab (+0.8 .. +3.4) + exhaust pipe
    link_obj("PBR_EngHood", bevel_box("PBREngM", 2.10, 3.1, 1.44, mats["safety_yellow"], 0.04), (0.0, 0.95, base_z + 0.74), static_list=body_b)
    link_obj("PBR_EngRoof", bevel_box("PBREngRM", 1.98, 2.9, 0.10, mats["roof"], 0.02), (0.0, 0.95, base_z + 1.48), static_list=roof_b)
    link_obj("PBR_Exhaust", cyl_mesh("PBRExhM", 0.08, 0.92, mats["underframe"], 8, "Z"), (0.62, 0.25, base_z + 1.82), static_list=roof_b)
    for side in (-1.0, 1.0):
        add_recessed_louver_bay(f"PBR_EngLv_{int(side)}", side, 1.05, 1.05, base_z + 0.86, 2.1, 0.78, mats, body_b, lod_level=lod_level, vertical_dividers=False)

    add_loco_cab_interior([cab_y], base_z, mats, asm.bucket("interior"), lod_level=lod_level)

    # 3. WORK EQUIPMENT (Plate 25 Signature Assemblies!):
    # (A) Front V-Shaped Hydraulic Ballast Plow Blade + Lift Arms firmly anchored to extended front chassis!
    plow_y = -half_l + 0.72
    for sx in (-1.0, 1.0):
        link_obj(
            f"PBR_VPlowBlade_{int(sx)}",
            bevel_box(f"PBRVPlowM_{int(sx)}", 1.48, 0.14, 0.74, mats["safety_yellow"], 0.02),
            (sx * 0.62, plow_y + 0.28, RAIL_TOP_Z + 0.62),
            rot=(0.0, 0.0, sx * 0.42),
            static_list=work_b,
        )
        link_obj(
            f"PBR_VPlowArm_{int(sx)}",
            bevel_box(f"PBRPArmM_{int(sx)}", 0.16, 1.55, 0.18, mats["work_gray"], 0.01),
            (sx * 0.56, plow_y + 1.05, RAIL_TOP_Z + 0.86),
            static_list=work_b,
        )
    # Front plow hydraulic lift cylinder + center apex plate
    link_obj("PBR_PlowCyl", cyl_mesh("PBRPCylM", 0.075, 0.82, mats["mech_steel"], 8, "Z"), (0.0, plow_y + 0.48, RAIL_TOP_Z + 1.12), static_list=work_b)
    for hx in (-0.82, 0.82):
        link_obj(f"PBR_HL_{int(hx * 100)}", cyl_mesh(f"PBRHLM_{int(hx * 100)}", 0.09, 0.08, mats["headlight"], 8, "Y"), (hx, cab_y - 1.52, base_z + 0.52), static_list=decal_b)

    # (B) Stowed Underbody Side Wing Plows folded neatly along both flanks!
    for side in (-1.0, 1.0):
        link_obj(
            f"PBR_SideWing_{int(side)}",
            bevel_box(f"PBRSWM_{int(side)}", 0.16, 2.25, 0.56, mats["safety_yellow"], 0.015),
            (side * (car_w / 2.0 - 0.10), 0.15, RAIL_TOP_Z + 0.78),
            rot=(0.0, side * 0.18, 0.0),
            static_list=work_b,
        )
        if lod_level == 0:
            link_obj(f"PBR_WingCyl_{int(side)}", cyl_mesh(f"PBRWCM_{int(side)}", 0.055, 0.75, mats["mech_steel"], 6, "X"), (side * 1.05, 0.15, RAIL_TOP_Z + 0.98), static_list=work_b)

    # (C) Rear Rotary Ballast Sweeper Brush Unit inside Striped Yellow Hood (Plate 25!)
    sw_y = half_l - 1.25
    link_obj("PBR_SweeperHood", bevel_box("PBRSwHM", car_w - 0.22, 1.85, 1.08, mats["safety_yellow"], 0.04), (0.0, sw_y, RAIL_TOP_Z + 0.98), static_list=work_b)
    link_obj("PBR_SweeperDrum", cyl_mesh("PBRSwDM", 0.36, car_w - 0.44, mats["work_gray"], 12 if lod_level == 0 else 8, "X"), (0.0, sw_y, RAIL_TOP_Z + 0.60), static_list=work_b)
    if lod_level <= 1:
        # Black hazard stripes on rear sweeper box + conveyor chute
        for sz in (RAIL_TOP_Z + 0.76, RAIL_TOP_Z + 1.12):
            link_obj(f"PBR_SwStr_{int(sz * 100)}", bevel_box(f"PBRSwSM_{int(sz * 100)}", car_w - 0.18, 1.88, 0.10, mats["underframe"], 0.0), (0.0, sw_y, sz), static_list=work_b)
        link_obj("PBR_Conveyor", bevel_box("PBRConvM", 2.94, 0.42, 0.18, mats["work_gray"], 0.01), (0.0, sw_y - 0.55, RAIL_TOP_Z + 1.38), static_list=work_b)

    if keep_editable:
        asm.move_all_to_collections()
        return asm
    return asm.join_by_category(lod_level=lod_level)


def build_maintenance_rescue_vehicle(spec, mats, lod_level=0, keep_editable=False):
    vid = spec["id"]
    if vid == "NR_RESCUE":
        return _build_nr_rescue(spec, mats, lod_level=lod_level, keep_editable=keep_editable)
    if vid == "KRD_PENOLONG":
        return _build_krd_penolong(spec, mats, lod_level=lod_level, keep_editable=keep_editable)
    if vid == "MTT_TAMPER":
        return _build_mtt_tamper(spec, mats, lod_level=lod_level, keep_editable=keep_editable)
    return _build_pbr_ballast(spec, mats, lod_level=lod_level, keep_editable=keep_editable)
