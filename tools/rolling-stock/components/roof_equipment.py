"""
Generation-Distinct Indonesian Roof Profiles & Rooftop Mechanical Equipment:
  - classic_vent_ac : K3 106 — 7 classic round roof ventilators + end roof hatches
  - classic_exec_ac : K1 Gen 1 — Dual classic boxed roof AC cowls
  - gen2_hvac       : K3 80 / K1 Gen 2 — Streamlined dual HVAC pods + longitudinal stainless conduit rails
  - newgen_hvac     : K3 NG 72 / K1 Gen 3 / LX 22 — Low-profile dual HVAC + central duct manifold + twin U-pipes + antennas
  - dining_kitchen  : M1 — Passenger AC pod front + stainless kitchen exhaust hood rear
  - hybrid_generator: MP1 — Front passenger AC pod + rear diesel generator exhaust stack & radiator box
  - power_generator : P — Heavy twin generator radiator shrouds + cylindrical exhaust mufflers
"""

import math
from .mesh_utils import arched_roof_mesh, bevel_box, cyl_mesh, link_obj


def _add_pantograph_assembly(prefix, y_center, top_z, style, mats, static_objs, lod_level=0):
    """
    Precision 3D 1500V DC Railway Pantograph reaching exact collector shoe height Z = 4.82 m!
      - classic: diamond / lozenge scissor frame (KRL 205)
      - modern : sleek single-arm Z-pantograph (KRL i9000)
      - newgen : aerodynamic compact single-arm Z-pantograph + wind fairing (KRL CLI)
    """
    target_shoe_z = 4.82
    base_z = top_z + 0.08
    mid_z = 0.5 * (base_z + target_shoe_z)  # ~4.48 m

    # Ceramic HV insulator pedestals (4 corners) + base frame
    base_frame = bevel_box(f"{prefix}_BaseM", 1.18, 1.38, 0.06, mats["underframe"], 0.008 if lod_level == 0 else 0.0)
    link_obj(f"{prefix}_Base", base_frame, (0.0, y_center, base_z), static_list=static_objs)
    if lod_level <= 1:
        ins_m = cyl_mesh(f"{prefix}_InsM", 0.065, 0.12, mats["cab_accent"] if "cab_accent" in mats else mats["roof"], 8 if lod_level == 0 else 6, "Z")
        for ix in (-0.48, 0.48):
            for iy in (-0.54, 0.54):
                link_obj(f"{prefix}_Ins_{int(ix * 100)}_{int(iy * 100)}", ins_m, (ix, y_center + iy, top_z + 0.03), static_list=static_objs)

    arm_mat = mats["mech_steel"]
    shoe_mat = mats["underframe"]
    bar_r = 0.024 if lod_level == 0 else 0.028
    segs = 8 if lod_level == 0 else 5

    if style == "classic":
        # Diamond / Lozenge 4-arm pantograph (iconic KRL 205 silhouette!)
        dz = mid_z - base_z
        dy_out = 0.72
        arm_len = math.hypot(dy_out, dz)
        tilt = math.atan2(dy_out, dz)
        arm_m = cyl_mesh(f"{prefix}_DiaArmM", bar_r, arm_len, arm_mat, segs, "Z")
        for sx in (-0.42, 0.42):
            # Lower arms expanding outward (-Y and +Y)
            link_obj(f"{prefix}_LoF_{int(sx * 100)}", arm_m, (sx, y_center - dy_out * 0.5, base_z + dz * 0.5), rot=(-tilt, 0.0, 0.0), static_list=static_objs)
            link_obj(f"{prefix}_LoR_{int(sx * 100)}", arm_m, (sx, y_center + dy_out * 0.5, base_z + dz * 0.5), rot=(tilt, 0.0, 0.0), static_list=static_objs)
            # Upper arms converging back to collector head
            link_obj(f"{prefix}_HiF_{int(sx * 100)}", arm_m, (sx, y_center - dy_out * 0.5, mid_z + dz * 0.5), rot=(tilt, 0.0, 0.0), static_list=static_objs)
            link_obj(f"{prefix}_HiR_{int(sx * 100)}", arm_m, (sx, y_center + dy_out * 0.5, mid_z + dz * 0.5), rot=(-tilt, 0.0, 0.0), static_list=static_objs)
        if lod_level == 0:
            cross_m = cyl_mesh(f"{prefix}_CrossM", 0.020, 0.90, arm_mat, 6, "X")
            link_obj(f"{prefix}_KnuckF", cross_m, (0.0, y_center - dy_out, mid_z), static_list=static_objs)
            link_obj(f"{prefix}_KnuckR", cross_m, (0.0, y_center + dy_out, mid_z), static_list=static_objs)
    else:
        # Single-arm Z-pantograph (KRL i9000 modern & KRL CLI New Gen)
        dz1 = mid_z - base_z
        dy1 = 0.94
        len1 = math.hypot(dy1, dz1)
        ang1 = math.atan2(dy1, dz1)
        lo_arm = cyl_mesh(f"{prefix}_ZLoM", bar_r * 1.25, len1, arm_mat, segs, "Z")
        link_obj(f"{prefix}_ZLo", lo_arm, (0.0, y_center + 0.08, base_z + dz1 * 0.5), rot=(ang1, 0.0, 0.0), static_list=static_objs)

        dz2 = target_shoe_z - mid_z
        dy2 = 0.86
        len2 = math.hypot(dy2, dz2)
        ang2 = math.atan2(dy2, dz2)
        hi_arm = cyl_mesh(f"{prefix}_ZHiM", bar_r * 0.95, len2, arm_mat, segs, "Z")
        for sx in (-0.28, 0.28):
            link_obj(f"{prefix}_ZHi_{int(sx * 100)}", hi_arm, (sx, y_center + 0.12, mid_z + dz2 * 0.5), rot=(-ang2, 0.0, 0.0), static_list=static_objs)
        if lod_level == 0:
            # Elbow joint bar + balancing rod
            link_obj(f"{prefix}_Elbow", cyl_mesh(f"{prefix}_ElbM", 0.030, 0.68, arm_mat, 8, "X"), (0.0, y_center + 0.55, mid_z), static_list=static_objs)
            if style == "newgen":
                # Subtle aerodynamic lower base shroud on Gen 3 CLI
                link_obj(f"{prefix}_Fairing", bevel_box(f"{prefix}_FairM", 1.38, 1.62, 0.12, mats["roof"], 0.025), (0.0, y_center, top_z + 0.05), static_list=static_objs)

    # Dual carbon contact collector strips & curved end horns at exact Z = 4.82 m!
    pan_head = bevel_box(f"{prefix}_HeadM", 1.32, 0.24, 0.036, shoe_mat, 0.006 if lod_level == 0 else 0.0)
    link_obj(f"{prefix}_Head", pan_head, (0.0, y_center, target_shoe_z - 0.018), static_list=static_objs)
    if lod_level <= 1:
        horn_m = bevel_box(f"{prefix}_HornM", 0.22, 0.06, 0.028, mats["mech_steel"], 0.004)
        for sx in (-1.0, 1.0):
            link_obj(
                f"{prefix}_Horn_{int(sx)}",
                horn_m,
                (sx * 0.74, y_center, target_shoe_z - 0.055),
                rot=(0.0, sx * 0.42, 0.0),
                static_list=static_objs,
            )


def add_coach_roof_and_equipment(spec, body_len, car_w, base_z, body_h, mats, static_objs, lod_level=0, front_inset_y=0.0):
    roof_style = spec.get("roofStyle", "gen2_hvac")
    roof_z = base_z + body_h - 0.02
    arch_h = 0.42 if roof_style in ("classic_vent_ac", "classic_exec_ac") else 0.36
    segs = 10 if lod_level == 0 else (6 if lod_level == 1 else 4)
    roof_len = max(2.0, body_len + 0.06 - front_inset_y)
    roof_y_center = front_inset_y * 0.5

    # Smooth cambered Indonesian railway roof
    link_obj(
        "CoachRoof",
        arched_roof_mesh("CoachRoofM", car_w - 0.04, roof_len, arch_h, mats["roof"], segs=segs, overhang_x=0.03),
        (0.0, roof_y_center, roof_z),
        static_list=static_objs,
    )

    # Longitudinal cant-rail rain drip gutters on LOD0
    if lod_level == 0:
        gut_m = bevel_box("RainGutterM", 0.045, max(2.0, body_len - front_inset_y), 0.035, mats["mech_steel"], 0.005)
        for side in (-1.0, 1.0):
            link_obj(f"RainGutter_{int(side)}", gut_m, (side * (car_w / 2.0 + 0.02), roof_y_center, roof_z + 0.01), static_list=static_objs)

    top_z = roof_z + arch_h

    if roof_style == "classic_vent_ac":
        # K3 106: 7 signature circular roof exhaust ventilators + end maintenance hatches
        if lod_level <= 1:
            vent_m = cyl_mesh("K3VentM", 0.23, 0.13, mats["roof"], 10 if lod_level == 0 else 6, "Z")
            for i in range(7):
                vy = -6.6 + i * 2.2
                link_obj(f"RoofVent_{i}", vent_m, (0.0, vy, top_z + 0.04), static_list=static_objs)
            hatch_m = bevel_box("K3HatchM", 1.15, 0.72, 0.10, mats["roof"], 0.015)
            for hy in (-8.4, 8.4):
                link_obj(f"RoofHatch_{int(hy * 10)}", hatch_m, (0.0, hy, top_z + 0.01), static_list=static_objs)

    elif roof_style == "classic_exec_ac":
        # K1 Gen 1: Dual classic raised roof AC shrouds
        ac_m = bevel_box("K1G1ACM", 1.84, 2.75, 0.28, mats["roof"], 0.04 if lod_level == 0 else 0.0)
        for ay in (-4.8, 4.8):
            link_obj(f"RoofAC_{int(ay * 10)}", ac_m, (0.0, ay, top_z + 0.08), static_list=static_objs)

    elif roof_style == "gen2_hvac":
        # K3 80 / K1 Gen 2: Streamlined dual HVAC shrouds + curved stainless conduit pipe rails
        ac_m = bevel_box("G2ACM", 1.86, 2.65, 0.24, mats["roof"], 0.045 if lod_level == 0 else 0.0)
        for ay in (-5.0, 5.0):
            link_obj(f"G2AC_{int(ay * 10)}", ac_m, (0.0, ay, top_z + 0.06), static_list=static_objs)
        if lod_level == 0:
            rail_m = cyl_mesh("G2ConduitM", 0.036, 7.2, mats["mech_steel"], 8, "Y")
            for rx in (-0.52, 0.52):
                link_obj(f"G2Pipe_{int(rx * 100)}", rail_m, (rx, 0.0, top_z + 0.08), static_list=static_objs)

    elif roof_style == "newgen_hvac":
        # K3 NG 72 / K1 Gen 3 / LX 22: Dual low-profile end HVAC pods + central duct manifold + twin U-pipes!
        end_ac = bevel_box("NGACM", 1.90, 2.90, 0.24, mats["roof"], 0.04 if lod_level == 0 else 0.0)
        for ay in (-6.4, 6.4):
            link_obj(f"NGAC_{int(ay * 10)}", end_ac, (0.0, ay, top_z + 0.06), static_list=static_objs)
            if lod_level == 0:
                grille = bevel_box(f"NGACGrl_{int(ay * 10)}", 1.48, 2.15, 0.05, mats["grille"], 0.008)
                link_obj(f"NGGrl_{int(ay * 10)}", grille, (0.0, ay, top_z + 0.19), static_list=static_objs)
        # Central duct manifold
        link_obj(
            "NGManifold",
            bevel_box("NGManiM", 1.58, 4.4, 0.20, mats["roof"], 0.03 if lod_level == 0 else 0.0),
            (0.0, 0.0, top_z + 0.05),
            static_list=static_objs,
        )
        if lod_level == 0:
            # Twin U-bend insulated HVAC pipes + rooftop comms antenna fin
            up_m = cyl_mesh("NGPipeUpM", 0.048, 0.36, mats["underframe"], 8, "Z")
            br_m = cyl_mesh("NGPipeBrM", 0.048, 0.86, mats["underframe"], 8, "Y")
            for py in (-1.5, 1.5):
                link_obj(f"NGPipeA_{int(py * 10)}", up_m, (-0.32, py - 0.38, top_z + 0.24), static_list=static_objs)
                link_obj(f"NGPipeB_{int(py * 10)}", up_m, (-0.32, py + 0.38, top_z + 0.24), static_list=static_objs)
                link_obj(f"NGPipeT_{int(py * 10)}", br_m, (-0.32, py, top_z + 0.41), static_list=static_objs)

    elif roof_style == "dining_kitchen":
        # M1 Dining: Passenger AC over salon end + raised stainless kitchen exhaust hood over galley!
        link_obj("M1SalonAC", bevel_box("M1ACM", 1.82, 2.6, 0.24, mats["roof"], 0.04), (0.0, -4.6, top_z + 0.06), static_list=static_objs)
        link_obj("M1KitHood", bevel_box("M1HoodM", 1.56, 3.6, 0.30, mats["mech_steel"], 0.04), (0.0, 4.8, top_z + 0.10), static_list=static_objs)
        if lod_level == 0:
            stack = cyl_mesh("M1VentStackM", 0.16, 0.24, mats["grille"], 10, "Z")
            for sy in (3.8, 5.8):
                link_obj(f"M1Stack_{int(sy * 10)}", stack, (0.0, sy, top_z + 0.28), static_list=static_objs)

    elif roof_style == "hybrid_generator":
        # MP1: Front passenger AC pod + rear diesel generator exhaust muffler & radiator shroud!
        link_obj("MPFrontAC", bevel_box("MPACM", 1.82, 2.5, 0.24, mats["roof"], 0.04), (0.0, -4.8, top_z + 0.06), static_list=static_objs)
        link_obj("MPGenRad", bevel_box("MPRadM", 1.72, 3.8, 0.28, mats["grille"], 0.03), (0.0, 4.2, top_z + 0.09), static_list=static_objs)
        if lod_level <= 1:
            exh = cyl_mesh("MPExhM", 0.18, 0.34, mats["underframe"], 10 if lod_level == 0 else 6, "Z")
            link_obj("MPExhaust", exh, (0.0, 2.2, top_z + 0.22), static_list=static_objs)

    elif roof_style == "power_generator":
        # P Power Car: Heavy dual generator radiator boxes + twin exhaust mufflers
        rad_m = bevel_box("PGenRadM", 1.76, 3.2, 0.28, mats["roof"], 0.03)
        for ry in (-2.4, 3.2):
            link_obj(f"PRadBox_{int(ry * 10)}", rad_m, (0.0, ry, top_z + 0.09), static_list=static_objs)
            if lod_level <= 1:
                grl = bevel_box(f"PGrl_{int(ry * 10)}", 1.38, 2.4, 0.06, mats["grille"], 0.01)
                link_obj(f"PRadGrl_{int(ry * 10)}", grl, (0.0, ry, top_z + 0.24), static_list=static_objs)
        if lod_level <= 1:
            muf = cyl_mesh("PMufM", 0.20, 0.36, mats["underframe"], 10 if lod_level == 0 else 6, "Z")
            for my in (-0.4, 1.2):
                link_obj(f"PMuffler_{int(my * 10)}", muf, (0.0, my, top_z + 0.24), static_list=static_objs)

    elif roof_style in ("krl_cab_classic", "krl_cab_modern", "krl_cab_newgen", "krl_cab_kfw"):
        # KRL Cab Trailer Roof: KfW uses 1 iconic central dual-fan AC pod + end vents (Sheet 05); others use twin AC pods!
        is_kfw = roof_style == "krl_cab_kfw"
        ac_h = 0.26 if roof_style == "krl_cab_classic" else (0.28 if is_kfw else 0.22)
        ac_positions = (-0.8,) if is_kfw else (-2.6, 3.8)
        ac_len = 3.9 if is_kfw else 3.5
        ac_m = bevel_box("KrlCabACM", 1.94, ac_len, ac_h, mats["roof"], 0.04 if lod_level == 0 else 0.0)
        for ay in ac_positions:
            link_obj(f"KrlCabAC_{int(ay * 10)}", ac_m, (0.0, ay, top_z + ac_h * 0.36), static_list=static_objs)
            if lod_level == 0:
                grl = bevel_box(f"KrlCabGrl_{int(ay * 10)}", 1.54, ac_len - 0.85, 0.045, mats["grille"], 0.008)
                link_obj(f"KrlCabACGrl_{int(ay * 10)}", grl, (0.0, ay, top_z + ac_h * 0.88), static_list=static_objs)
                # Twin circular fan shrouds visible on top-down & 3/4 views (matching ATAS panels!)
                fan_m = cyl_mesh(f"KrlCabFanM_{int(ay * 10)}", 0.42, 0.04, mats["underframe"], 10, "Z")
                for fo in (-0.70, 0.70):
                    link_obj(f"KrlCabFan_{int(ay * 10)}_{int(fo * 10)}", fan_m, (0.0, ay + fo, top_z + ac_h * 0.94), static_list=static_objs)
        if is_kfw and lod_level <= 1:
            aux_m = bevel_box("KrlKfwAuxM", 1.60, 1.70, 0.16, mats["mech_steel"], 0.015 if lod_level == 0 else 0.0)
            for vy in (-5.4, 6.2):
                link_obj(f"KrlKfwAux_{int(vy * 10)}", aux_m, (0.0, vy, top_z + 0.07), static_list=static_objs)
        # Front radio / ATS comms antenna mast on cab end
        if lod_level <= 1:
            ant_m = bevel_box("KrlCabAntM", 0.28, 0.56, 0.16, mats["mech_steel"], 0.015)
            link_obj("KrlCabAnt", ant_m, (0.0, -7.8, top_z + 0.08), static_list=static_objs)
            if lod_level == 0:
                bus_m = cyl_mesh("KrlCabBusM", 0.032, 14.2, mats["mech_steel"], 6, "Y")
                link_obj("KrlCabBus", bus_m, (0.86, 0.6, top_z + 0.06), static_list=static_objs)

    elif roof_style in ("krl_pantograph_classic", "krl_pantograph_modern", "krl_pantograph_newgen"):
        # KRL Motor Car Roof: Commuter HVAC + Dynamic Brake Resistor Boxes + Precision 3D Pantograph (Z = 4.82 m)!
        p_style = "classic" if roof_style == "krl_pantograph_classic" else ("modern" if roof_style == "krl_pantograph_modern" else "newgen")
        ac_h = 0.26 if p_style == "classic" else 0.22
        ac_m = bevel_box("KrlMotACM", 1.94, 3.4, ac_h, mats["roof"], 0.04 if lod_level == 0 else 0.0)
        for ay in (-4.4, 0.6):
            link_obj(f"KrlMotAC_{int(ay * 10)}", ac_m, (0.0, ay, top_z + ac_h * 0.36), static_list=static_objs)
            if lod_level == 0:
                grl = bevel_box(f"KrlMotGrl_{int(ay * 10)}", 1.54, 2.5, 0.045, mats["grille"], 0.008)
                link_obj(f"KrlMotACGrl_{int(ay * 10)}", grl, (0.0, ay, top_z + ac_h * 0.88), static_list=static_objs)
        # Rooftop resistor / HV breaker box ahead of pantograph
        if lod_level <= 1:
            res_m = bevel_box("KrlResBoxM", 1.62, 1.45, 0.20, mats["mech_steel"], 0.02 if lod_level == 0 else 0.0)
            link_obj("KrlResBox", res_m, (0.0, 3.7, top_z + 0.09), static_list=static_objs)
            if lod_level == 0:
                bus_m = cyl_mesh("KrlMotBusM", 0.032, 15.8, mats["mech_steel"], 6, "Y")
                link_obj("KrlMotBus", bus_m, (0.86, 0.0, top_z + 0.06), static_list=static_objs)
        # Main raised 1500V DC Pantograph positioned on rear bogie end (y = +6.2 m)
        _add_pantograph_assembly("KrlPanto", 6.2, top_z, p_style, mats, static_objs, lod_level=lod_level)
