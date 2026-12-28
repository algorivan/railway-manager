"""
Generation-Distinct Indonesian Roof Profiles & Rooftop Mechanical Equipment (Vol. 02 — 25 Plates):
  - classic_twinfan_ac   : K3 106 / K1 Kaca Pesawat / K1 Kaca Lebar — central twin-fan AC pod + end hatches
  - ss18_hvac            : K1 New Image / K3 Prem 17 / K1 SS18 / K3 SS18 / K3 NG V1 — central twin-fan HVAC + flanking vents
  - ssng_aero_hvac       : K1 SSNG — sleek low-profile aerodynamic roof fairing + rear exhaust vent
  - ssng_eco_hvac        : K3 SSNG — central twin-fan HVAC + large flanking intake grilles
  - m1_classic_roof      : M1 Mild Steel — 2 end twin-fan HVAC pods + central kitchen exhaust stack
  - m1_ssng_roof         : M1 SSNG — central twin-fan HVAC + stainless roof piping + rear kitchen exhaust hood
  - mp3_hybrid_roof      : MP3 — front AC pod + rear generator intake grilles + roof diesel muffler/exhaust + twin fans
  - p_dual_3fan_roof     : P Mild Steel — two 3-fan radiator banks flanking central twin diesel exhaust stacks & mufflers
  - p_ssng_dual_3fan_roof: P SSNG — two 3-fan radiator banks + angled twin stainless exhaust mufflers
  - nr_floodlight_roof   : NR Rescue — 3 triple-lamp rescue floodlight pods + AC pod + vents
  - krd_rescue_roof      : KRD Penolong — front amber rotator beacon + twin-fan AC + central diesel exhaust/radiator + rear vent
  - Plus full KRL pantograph & LX 22 backward compatibility!
"""

import math
from .mesh_utils import arched_roof_mesh, bevel_box, cyl_mesh, is_ultra, link_obj
from .ultra_detail import fan_guard


def _add_fan_bank(prefix, ys, top_z, radius, mats, bucket, lod_level=0):
    segs = 12 if lod_level == 0 else 6
    ring_m = cyl_mesh(f"{prefix}_RngM", radius, 0.08, mats["mech_steel"], segs, "Z")
    core_m = cyl_mesh(f"{prefix}_CorM", radius * 0.80, 0.09, mats["grille"], segs, "Z")
    for idx, fy in enumerate(ys):
        link_obj(f"{prefix}_Rng_{idx}", ring_m, (0.0, fy, top_z), static_list=bucket)
        if lod_level <= 1:
            link_obj(f"{prefix}_Cor_{idx}", core_m, (0.0, fy, top_z + 0.01), static_list=bucket)
        if is_ultra():
            fan_guard(f"{prefix}_{idx}", 0.0, fy, top_z + 0.055, radius * 0.92, mats, bucket)


def _add_pantograph_assembly(prefix, y_center, top_z, style, mats, static_objs, lod_level=0, asm=None):
    """
    Raised pantograph with its shoe at Z = 4.82 m. With an assembly, the arms and the collector
    head become separate nodes: scaling the arms around the base folds the linkage (rod lengths
    are kept when the horizontal scale follows Pythagoras) while the head simply drops.
    """
    arms = head = static_objs
    if asm is not None:
        arms, head = asm.bucket("pantograph_arms"), asm.bucket("pantograph_head")
        asm.set_pivot("pantograph_arms", (0.0, y_center, top_z + 0.08))
        asm.set_pivot("pantograph_head", (0.0, y_center, 4.82))
    target_shoe_z = 4.82
    base_z = top_z + 0.08
    mid_z = 0.5 * (base_z + target_shoe_z)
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
        dz = mid_z - base_z
        dy_out = 0.72
        arm_len = math.hypot(dy_out, dz)
        tilt = math.atan2(dy_out, dz)
        arm_m = cyl_mesh(f"{prefix}_DiaArmM", bar_r, arm_len, arm_mat, segs, "Z")
        for sx in (-0.42, 0.42):
            link_obj(f"{prefix}_LoF_{int(sx * 100)}", arm_m, (sx, y_center - dy_out * 0.5, base_z + dz * 0.5), rot=(-tilt, 0.0, 0.0), static_list=arms)
            link_obj(f"{prefix}_LoR_{int(sx * 100)}", arm_m, (sx, y_center + dy_out * 0.5, base_z + dz * 0.5), rot=(tilt, 0.0, 0.0), static_list=arms)
            link_obj(f"{prefix}_HiF_{int(sx * 100)}", arm_m, (sx, y_center - dy_out * 0.5, mid_z + dz * 0.5), rot=(tilt, 0.0, 0.0), static_list=arms)
            link_obj(f"{prefix}_HiR_{int(sx * 100)}", arm_m, (sx, y_center + dy_out * 0.5, mid_z + dz * 0.5), rot=(-tilt, 0.0, 0.0), static_list=arms)
        if lod_level == 0:
            cross_m = cyl_mesh(f"{prefix}_CrossM", 0.020, 0.90, arm_mat, 6, "X")
            link_obj(f"{prefix}_KnuckF", cross_m, (0.0, y_center - dy_out, mid_z), static_list=arms)
            link_obj(f"{prefix}_KnuckR", cross_m, (0.0, y_center + dy_out, mid_z), static_list=arms)
    else:
        dz1 = mid_z - base_z
        dy1 = 0.94
        len1 = math.hypot(dy1, dz1)
        ang1 = math.atan2(dy1, dz1)
        lo_arm = cyl_mesh(f"{prefix}_ZLoM", bar_r * 1.25, len1, arm_mat, segs, "Z")
        link_obj(f"{prefix}_ZLo", lo_arm, (0.0, y_center + 0.08, base_z + dz1 * 0.5), rot=(ang1, 0.0, 0.0), static_list=arms)
        dz2 = target_shoe_z - mid_z
        dy2 = 0.86
        len2 = math.hypot(dy2, dz2)
        ang2 = math.atan2(dy2, dz2)
        hi_arm = cyl_mesh(f"{prefix}_ZHiM", bar_r * 0.95, len2, arm_mat, segs, "Z")
        for sx in (-0.28, 0.28):
            link_obj(f"{prefix}_ZHi_{int(sx * 100)}", hi_arm, (sx, y_center + 0.12, mid_z + dz2 * 0.5), rot=(-ang2, 0.0, 0.0), static_list=arms)
        if lod_level == 0:
            link_obj(f"{prefix}_Elbow", cyl_mesh(f"{prefix}_ElbM", 0.030, 0.68, arm_mat, 8, "X"), (0.0, y_center + 0.55, mid_z), static_list=arms)
            if style == "newgen":
                link_obj(f"{prefix}_Fairing", bevel_box(f"{prefix}_FairM", 1.38, 1.62, 0.12, mats["roof"], 0.025), (0.0, y_center, top_z + 0.05), static_list=static_objs)

    pan_head = bevel_box(f"{prefix}_HeadM", 1.32, 0.24, 0.036, shoe_mat, 0.006 if lod_level == 0 else 0.0)
    link_obj(f"{prefix}_Head", pan_head, (0.0, y_center, target_shoe_z - 0.018), static_list=head)
    if lod_level <= 1:
        horn_m = bevel_box(f"{prefix}_HornM", 0.22, 0.06, 0.028, mats["mech_steel"], 0.004)
        for sx in (-1.0, 1.0):
            link_obj(f"{prefix}_Horn_{int(sx)}", horn_m, (sx * 0.74, y_center, target_shoe_z - 0.055), rot=(0.0, sx * 0.42, 0.0), static_list=head)


def add_coach_roof_and_equipment(spec, body_len, car_w, base_z, body_h, mats, static_objs, lod_level=0, front_inset_y=0.0, asm=None):
    roof_style = spec.get("roofStyle", "classic_twinfan_ac")
    roof_z = base_z + body_h - 0.02
    arch_h = 0.40 if roof_style in ("classic_twinfan_ac", "classic_vent_ac", "classic_exec_ac") else 0.35
    segs = 10 if lod_level == 0 else (6 if lod_level == 1 else 4)
    roof_len = max(2.0, body_len + 0.06 - front_inset_y)
    roof_y_center = front_inset_y * 0.5

    link_obj(
        "CoachRoof",
        arched_roof_mesh("CoachRoofM", car_w - 0.04, roof_len, arch_h, mats["roof"], segs=segs, overhang_x=0.03),
        (0.0, roof_y_center, roof_z),
        static_list=static_objs,
    )

    if lod_level == 0:
        gut_m = bevel_box("RainGutterM", 0.045, max(2.0, body_len - front_inset_y), 0.035, mats["mech_steel"], 0.005)
        for side in (-1.0, 1.0):
            link_obj(f"RainGutter_{int(side)}", gut_m, (side * (car_w / 2.0 + 0.02), roof_y_center, roof_z + 0.01), static_list=static_objs)

    top_z = roof_z + arch_h

    if roof_style == "classic_twinfan_ac":
        # Plates 01, 02, 03: Central twin-fan AC pod + end maintenance vents
        link_obj("CenterAC", bevel_box("CtrACM", 1.88, 3.85, 0.24, mats["roof"], 0.035 if lod_level == 0 else 0.0), (0.0, 0.0, top_z + 0.06), static_list=static_objs)
        _add_fan_bank("CtrACFan", (-0.82, 0.82), top_z + 0.19, 0.50, mats, static_objs, lod_level)
        if lod_level <= 1:
            vent_m = cyl_mesh("EndVentM", 0.22, 0.11, mats["roof"], 8, "Z")
            for vy in (-6.6, -4.4, 4.4, 6.6):
                link_obj(f"RoofVent_{int(vy * 10)}", vent_m, (0.0, vy, top_z + 0.03), static_list=static_objs)
            hatch_m = bevel_box("EndHatchM", 1.12, 0.76, 0.09, mats["roof"], 0.015)
            for hy in (-8.3, 8.3):
                link_obj(f"RoofHatch_{int(hy * 10)}", hatch_m, (0.0, hy, top_z + 0.01), static_list=static_objs)

    elif roof_style == "ss18_hvac":
        # Plates 04, 05, 06, 07, 08: Central twin-fan HVAC shroud + flanking rectangular vents
        link_obj("SS18AC", bevel_box("SS18ACM", 1.92, 4.2, 0.24, mats["roof"], 0.04 if lod_level == 0 else 0.0), (0.0, 0.0, top_z + 0.06), static_list=static_objs)
        _add_fan_bank("SS18Fan", (-0.90, 0.90), top_z + 0.19, 0.52, mats, static_objs, lod_level)
        if lod_level <= 1:
            vent_b = bevel_box("SS18VentM", 1.44, 1.45, 0.14, mats["roof"], 0.02)
            grl_b = bevel_box("SS18GrlM", 1.18, 1.15, 0.04, mats["grille"], 0.0)
            for vy in (-5.6, 5.6):
                link_obj(f"SS18Vent_{int(vy * 10)}", vent_b, (0.0, vy, top_z + 0.04), static_list=static_objs)
                link_obj(f"SS18VGrl_{int(vy * 10)}", grl_b, (0.0, vy, top_z + 0.12), static_list=static_objs)

    elif roof_style == "ssng_aero_hvac":
        # Plate 09 (K1 SSNG): Sleek long low-profile aerodynamic roof HVAC fairing + recessed vents!
        link_obj("AeroFairing", bevel_box("AeroFairM", 1.96, 8.2, 0.22, mats["roof"], 0.06 if lod_level == 0 else 0.0), (0.0, 0.0, top_z + 0.05), static_list=static_objs)
        _add_fan_bank("AeroFan", (-2.2, 0.0, 2.2), top_z + 0.17, 0.48, mats, static_objs, lod_level)
        if lod_level == 0:
            pipe_m = cyl_mesh("AeroPipeM", 0.036, 5.2, mats["mech_steel"], 8, "Y")
            for sx in (-0.82, 0.82):
                link_obj(f"AeroPipe_{int(sx * 100)}", pipe_m, (sx, 0.0, top_z + 0.08), static_list=static_objs)

    elif roof_style == "ssng_eco_hvac":
        # Plate 10 (K3 SSNG): Central twin-fan HVAC + large flanking rectangular intake grilles!
        link_obj("EcoNGAC", bevel_box("EcoNGACM", 1.96, 4.4, 0.24, mats["roof"], 0.045 if lod_level == 0 else 0.0), (0.0, 0.0, top_z + 0.06), static_list=static_objs)
        _add_fan_bank("EcoNGFan", (-0.96, 0.96), top_z + 0.19, 0.54, mats, static_objs, lod_level)
        if lod_level <= 1:
            end_box = bevel_box("EcoNGEndM", 1.78, 2.65, 0.18, mats["roof"], 0.03)
            end_grl = bevel_box("EcoNGGrlM", 1.46, 2.15, 0.04, mats["grille"], 0.0)
            for ey in (-5.6, 5.6):
                link_obj(f"EcoNGEnd_{int(ey * 10)}", end_box, (0.0, ey, top_z + 0.05), static_list=static_objs)
                link_obj(f"EcoNGGrl_{int(ey * 10)}", end_grl, (0.0, ey, top_z + 0.15), static_list=static_objs)

    elif roof_style == "m1_classic_roof":
        # Plate 17: Two end twin-fan HVAC pods + central stainless kitchen exhaust stack!
        pod_m = bevel_box("M1PodM", 1.84, 3.2, 0.24, mats["roof"], 0.035 if lod_level == 0 else 0.0)
        for ay in (-5.4, 5.4):
            link_obj(f"M1Pod_{int(ay * 10)}", pod_m, (0.0, ay, top_z + 0.06), static_list=static_objs)
            _add_fan_bank(f"M1Fan_{int(ay * 10)}", (ay - 0.68, ay + 0.68), top_z + 0.19, 0.44, mats, static_objs, lod_level)
        link_obj("M1KitStack", bevel_box("M1KitStM", 1.36, 2.2, 0.28, mats["mech_steel"], 0.03), (0.0, 0.4, top_z + 0.09), static_list=static_objs)
        if lod_level <= 1:
            link_obj("M1Chimney", cyl_mesh("M1ChmM", 0.20, 0.24, mats["grille"], 10, "Z"), (0.0, 0.4, top_z + 0.28), static_list=static_objs)

    elif roof_style == "m1_ssng_roof":
        # Plate 18: Central twin-fan HVAC + longitudinal stainless piping + rear kitchen exhaust hood!
        link_obj("M1SSAC", bevel_box("M1SSACM", 1.92, 4.2, 0.24, mats["roof"], 0.04), (0.0, -2.4, top_z + 0.06), static_list=static_objs)
        _add_fan_bank("M1SSFan", (-3.3, -1.5), top_z + 0.19, 0.50, mats, static_objs, lod_level)
        link_obj("M1SSHood", bevel_box("M1SSHoodM", 1.72, 3.8, 0.28, mats["mech_steel"], 0.035), (0.0, 5.2, top_z + 0.09), static_list=static_objs)
        if lod_level == 0:
            pipe_m = cyl_mesh("M1SSPipeM", 0.042, 6.4, mats["mech_steel"], 8, "Y")
            for sx in (-0.52, 0.52):
                link_obj(f"M1SSPipe_{int(sx * 100)}", pipe_m, (sx, 1.4, top_z + 0.14), static_list=static_objs)

    elif roof_style == "mp3_hybrid_roof":
        # Plate 19: Front passenger AC + rear generator intake grilles + roof diesel muffler/exhaust + twin fans!
        link_obj("MP3AC", bevel_box("MP3ACM", 1.84, 3.4, 0.24, mats["roof"], 0.035), (0.0, -4.8, top_z + 0.06), static_list=static_objs)
        _add_fan_bank("MP3ACFan", (-5.5, -4.1), top_z + 0.19, 0.44, mats, static_objs, lod_level)
        link_obj("MP3GenRad", bevel_box("MP3RadM", 1.88, 5.2, 0.28, mats["roof"], 0.03), (0.0, 4.3, top_z + 0.08), static_list=static_objs)
        _add_fan_bank("MP3GenFan", (3.1, 4.9), top_z + 0.23, 0.52, mats, static_objs, lod_level)
        # Signature rooftop diesel exhaust muffler & pipe
        link_obj("MP3Muffler", cyl_mesh("MP3MufM", 0.22, 2.0, mats["underframe"], 10 if lod_level == 0 else 6, "Y"), (0.38, 1.2, top_z + 0.22), static_list=static_objs)
        link_obj("MP3Exhaust", cyl_mesh("MP3ExhM", 0.12, 0.36, mats["underframe"], 8, "Z"), (0.38, 0.2, top_z + 0.32), static_list=static_objs)

    elif roof_style in ("p_dual_3fan_roof", "p_ssng_dual_3fan_roof"):
        # Plates 20 & 21: TWO 3-fan radiator banks flanking central twin diesel exhaust stacks & mufflers!
        is_ssng = roof_style == "p_ssng_dual_3fan_roof"
        rad_m = bevel_box("P3RadM", 1.90, 4.8, 0.26, mats["roof"], 0.035 if lod_level == 0 else 0.0)
        for ry in (-4.8, 4.4):
            link_obj(f"P3RadBox_{int(ry * 10)}", rad_m, (0.0, ry, top_z + 0.08), static_list=static_objs)
            _add_fan_bank(f"P3Fan_{int(ry * 10)}", (ry - 1.45, ry, ry + 1.45), top_z + 0.22, 0.52, mats, static_objs, lod_level)
        # Central twin diesel exhaust mufflers (angled stainless pipes on P SSNG, horizontal stacks on P Classic)
        muf_mat = mats["mech_steel"] if is_ssng else mats["underframe"]
        muf_m = cyl_mesh("P3MufM", 0.20, 2.2, muf_mat, 10 if lod_level == 0 else 6, "Y")
        for sx in (-0.42, 0.42):
            link_obj(f"P3Muf_{int(sx * 100)}", muf_m, (sx, -0.2, top_z + 0.22), rot=(0.0, 0.0, 0.16 * sx if is_ssng else 0.0), static_list=static_objs)
        if lod_level <= 1:
            st_m = cyl_mesh("P3StackM", 0.13, 0.32, mats["underframe"], 8, "Z")
            for sx in (-0.42, 0.42):
                link_obj(f"P3Stk_{int(sx * 100)}", st_m, (sx, -1.2, top_z + 0.32), static_list=static_objs)

    elif roof_style == "nr_floodlight_roof":
        # Plate 22 (NR Rescue): 3 triple-lamp rescue floodlight pods + AC unit + vents!
        link_obj("NRAC", bevel_box("NRACM", 1.80, 2.8, 0.22, mats["roof"], 0.03), (0.0, 0.0, top_z + 0.06), static_list=static_objs)
        _add_fan_bank("NRFan", (-0.65, 0.65), top_z + 0.18, 0.42, mats, static_objs, lod_level)
        # 3 triple-lamp floodlight pods (front, mid-left, rear)
        pod_m = bevel_box("NRFloodBaseM", 0.92, 0.44, 0.22, mats["safety_yellow"], 0.02)
        lamp_m = cyl_mesh("NRFloodLampM", 0.10, 0.12, mats["headlight"], 8, "Y")
        for idx, fy in enumerate((-6.8, -3.2, 6.4)):
            link_obj(f"NRFloodBase_{idx}", pod_m, (0.0, fy, top_z + 0.14), static_list=static_objs)
            if lod_level <= 1:
                for lx in (-0.28, 0.0, 0.28):
                    link_obj(f"NRFloodL_{idx}_{int(lx * 100)}", lamp_m, (lx, fy - 0.20 if fy < 0 else fy + 0.20, top_z + 0.16), static_list=static_objs)

    elif roof_style == "krd_rescue_roof":
        # Plate 23 (KRD Penolong): Amber roof beacon at front + twin-fan AC + central diesel exhaust/radiator + rear vent!
        link_obj("KRDBeacon", cyl_mesh("KRDBcnM", 0.16, 0.24, mats["amber_beacon"], 10, "Z"), (0.0, -7.8, top_z + 0.14), static_list=static_objs)
        link_obj("KRDRad", bevel_box("KRDRadM", 1.84, 3.6, 0.26, mats["roof"], 0.035), (0.0, -2.6, top_z + 0.08), static_list=static_objs)
        _add_fan_bank("KRDFan", (-3.4, -1.8), top_z + 0.22, 0.48, mats, static_objs, lod_level)
        link_obj("KRDExh", cyl_mesh("KRDExhM", 0.16, 0.34, mats["underframe"], 8, "Z"), (0.45, -4.8, top_z + 0.22), static_list=static_objs)
        link_obj("KRDMedAC", bevel_box("KRDMedACM", 1.82, 3.2, 0.22, mats["roof"], 0.035), (0.0, 4.2, top_z + 0.06), static_list=static_objs)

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
        _add_pantograph_assembly("KrlPanto", 6.2, top_z, p_style, mats, static_objs, lod_level=lod_level, asm=asm)
