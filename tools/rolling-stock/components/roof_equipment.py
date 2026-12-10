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

from .mesh_utils import arched_roof_mesh, bevel_box, cyl_mesh, link_obj


def add_coach_roof_and_equipment(spec, body_len, car_w, base_z, body_h, mats, static_objs, lod_level=0):
    roof_style = spec.get("roofStyle", "gen2_hvac")
    roof_z = base_z + body_h - 0.02
    arch_h = 0.42 if roof_style in ("classic_vent_ac", "classic_exec_ac") else 0.36
    segs = 10 if lod_level == 0 else (6 if lod_level == 1 else 4)

    # Smooth cambered Indonesian railway roof
    link_obj(
        "CoachRoof",
        arched_roof_mesh("CoachRoofM", car_w - 0.04, body_len + 0.06, arch_h, mats["roof"], segs=segs, overhang_x=0.03),
        (0.0, 0.0, roof_z),
        static_list=static_objs,
    )

    # Longitudinal cant-rail rain drip gutters on LOD0
    if lod_level == 0:
        gut_m = bevel_box("RainGutterM", 0.045, body_len, 0.035, mats["mech_steel"], 0.005)
        for side in (-1.0, 1.0):
            link_obj(f"RainGutter_{int(side)}", gut_m, (side * (car_w / 2.0 + 0.02), 0.0, roof_z + 0.01), static_list=static_objs)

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
