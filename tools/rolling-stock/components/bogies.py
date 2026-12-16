"""
Generation-Distinct Indonesian Railway Bogie Library (6 Architectures):
  1. passenger_k5_classic : Classic Indonesian K5 / NT11 swing-bolster bogie (coil springs + hydraulic shocks)
  2. passenger_k10_modern : Modern INKA K10 / TB-1014 bolsterless bogie (pneumatic air-springs + yaw dampers)
  3. loco_cc_ge / emd     : Heavy 3-axle Co-Co GE / EMD radial bogie (traction motors + 3 axle boxes)
  4. loco_bb_krupp        : Compact 2-axle Bo-Bo Henschel BB303 diesel-hydraulic bogie
  5. loco_bb_krupp_leaf   : Krupp BB304 Bo-Bo bogie with signature curved laminated leaf springs! (Plate 16)
  6. rigid_single_axle    : Single-axle rigid running gear w/ axlebox & hornblocks for PBR 400 Ballast Regulator! (Plate 25)
"""

from .mesh_utils import add_attachment_empty, bevel_box, cyl_mesh, link_obj
from .wheelsets import RAIL_TOP_Z, WHEEL_R, create_wheelset


def add_bogie(name_prefix, y_center, bogie_style, mats, static_objs, lod_level=0, parent=None):
    is_single = bogie_style == "rigid_single_axle"
    is_coco = bogie_style in ("loco_cc_ge", "loco_cc_emd")
    is_k10 = bogie_style == "passenger_k10_modern"
    is_k5 = bogie_style == "passenger_k5_classic"
    is_bb_leaf = bogie_style == "loco_bb_krupp_leaf"
    is_bb = bogie_style in ("loco_bb_krupp", "loco_bb_krupp_leaf")
    is_freight = bogie_style == "freight_barber_s2"

    z_ax = RAIL_TOP_Z + WHEEL_R
    pivot_name = "bogie_front_pivot" if y_center < 0 else "bogie_rear_pivot"
    add_attachment_empty(pivot_name, (0.0, y_center, z_ax), parent=parent)

    if is_single:
        # PBR 400 compact 2-axle machine: single wheelset + axlebox hornblocks + laminated leaf spring per end!
        box_m = bevel_box(f"{name_prefix}_SngBoxM", 0.26, 0.36, 0.38, mats["underframe"], 0.02 if lod_level == 0 else 0.0)
        leaf_m = bevel_box(f"{name_prefix}_SngLeafM", 0.14, 1.05, 0.12, mats["mech_steel"], 0.01)
        for side in (-1.0, 1.0):
            link_obj(f"{name_prefix}_AxBox_{int(side)}", box_m, (side * 0.98, y_center, z_ax), static_list=static_objs)
            if lod_level <= 1:
                link_obj(f"{name_prefix}_Leaf_{int(side)}", leaf_m, (side * 0.98, y_center, z_ax + 0.24), static_list=static_objs)
        create_wheelset(f"WheelSet_{name_prefix}_0", y_center, mats["wheel"], lod_level=lod_level, parent=parent)
        return

    axle_offsets = (
        (-1.32, 0.0, 1.32)
        if bogie_style == "loco_cc_emd"
        else ((-1.26, 0.0, 1.26) if is_coco else ((-0.86, 0.86) if is_freight else (-0.82, 0.82)))
    )
    bogie_len = (
        3.86
        if bogie_style == "loco_cc_emd"
        else (3.70 if is_coco else (2.56 if is_bb else (2.42 if is_freight else 2.48)))
    )

    frame_m = bevel_box(f"{name_prefix}_FrmM", 1.88, bogie_len * 0.88, 0.30, mats["underframe"], 0.0)
    link_obj(f"{name_prefix}_Frame", frame_m, (0.0, y_center, z_ax + 0.12), static_list=static_objs)

    beam_h = 0.38 if is_coco else (0.34 if is_freight else (0.30 if is_k10 else 0.34))
    beam_w = 0.24 if is_coco else (0.20 if is_freight else 0.18)
    beam_m = bevel_box(f"{name_prefix}_BeamM", beam_w, bogie_len + 0.16, beam_h, mats["underframe"], 0.0)

    box_m = bevel_box(f"{name_prefix}_AxBoxM", 0.24, 0.34, 0.34, mats["underframe"], 0.0)
    cap_m = cyl_mesh(f"{name_prefix}_AxCapM", 0.11, 0.08, mats["mech_steel"], 8 if lod_level == 0 else 6, "X")

    for side in (-1.0, 1.0):
        sx = side * 0.96
        link_obj(f"{name_prefix}_SideBeam_{int(side)}", beam_m, (sx, y_center, z_ax + 0.06), static_list=static_objs)

        if lod_level <= 1:
            for i, oy in enumerate(axle_offsets):
                link_obj(f"{name_prefix}_AxBox_{int(side)}_{i}", box_m, (side * 1.02, y_center + oy, z_ax), static_list=static_objs)
                if lod_level == 0:
                    link_obj(f"{name_prefix}_AxCap_{int(side)}_{i}", cap_m, (side * 1.15, y_center + oy, z_ax), static_list=static_objs)

            if is_k10:
                airbag_m = cyl_mesh(f"{name_prefix}_AirBagM", 0.26, 0.28, mats["rubber"], 12 if lod_level == 0 else 8, "Z")
                link_obj(f"{name_prefix}_AirSpring_{int(side)}", airbag_m, (side * 1.00, y_center, z_ax + 0.26), static_list=static_objs)
                if lod_level == 0:
                    yaw_m = cyl_mesh(f"{name_prefix}_YawM", 0.055, 0.88, mats["mech_steel"], 8, "Y")
                    link_obj(f"{name_prefix}_YawDamp_{int(side)}", yaw_m, (side * 1.08, y_center, z_ax + 0.16), static_list=static_objs)
            elif is_k5:
                coil_m = cyl_mesh(f"{name_prefix}_CoilM", 0.125, 0.34, mats["mech_steel"], 10 if lod_level == 0 else 6, "Z")
                for sy in (-0.20, 0.20):
                    link_obj(f"{name_prefix}_Coil_{int(side)}_{int(sy * 100)}", coil_m, (side * 1.03, y_center + sy, z_ax + 0.14), static_list=static_objs)
                if lod_level == 0:
                    shock_m = cyl_mesh(f"{name_prefix}_ShockM", 0.048, 0.42, mats["underframe"], 8, "Z")
                    link_obj(f"{name_prefix}_Shock_{int(side)}", shock_m, (side * 1.09, y_center, z_ax + 0.22), static_list=static_objs)
            elif is_freight:
                coil_m = cyl_mesh(f"{name_prefix}_FrCoilM", 0.11, 0.32, mats["mech_steel"], 8 if lod_level == 0 else 6, "Z")
                for sy in (-0.18, 0.0, 0.18):
                    link_obj(f"{name_prefix}_FrSpr_{int(side)}_{int(sy * 100)}", coil_m, (side * 1.01, y_center + sy, z_ax + 0.10), static_list=static_objs)
            elif is_coco:
                coil_m = cyl_mesh(f"{name_prefix}_GECoilM", 0.135, 0.36, mats["mech_steel"], 10 if lod_level == 0 else 6, "Z")
                for sy in (-0.64, 0.64):
                    link_obj(f"{name_prefix}_SecSpr_{int(side)}_{int(sy * 10)}", coil_m, (side * 1.05, y_center + sy, z_ax + 0.18), static_list=static_objs)
                if lod_level == 0:
                    brake_m = cyl_mesh(f"{name_prefix}_BrakeM", 0.11, 0.30, mats["underframe"], 8, "Y")
                    for by in (-1.52, 1.52):
                        link_obj(f"{name_prefix}_Brk_{int(side)}_{int(by * 10)}", brake_m, (side * 1.00, y_center + by, z_ax + 0.16), static_list=static_objs)
            elif is_bb_leaf:
                # Krupp BB 304: signature laminated steel leaf spring beam + central hanger links (Plate 16!)
                leaf_m = bevel_box(f"{name_prefix}_LeafM", 0.14, 1.24, 0.14, mats["mech_steel"], 0.015)
                link_obj(f"{name_prefix}_Leaf_{int(side)}", leaf_m, (side * 1.06, y_center, z_ax + 0.14), static_list=static_objs)
                if lod_level == 0:
                    shk_m = bevel_box(f"{name_prefix}_ShkM", 0.10, 0.12, 0.28, mats["underframe"], 0.01)
                    for sy in (-0.54, 0.54):
                        link_obj(f"{name_prefix}_Shk_{int(side)}_{int(sy * 100)}", shk_m, (side * 1.06, y_center + sy, z_ax + 0.04), static_list=static_objs)
            else:
                coil_m = cyl_mesh(f"{name_prefix}_BBCoilM", 0.12, 0.32, mats["mech_steel"], 8, "Z")
                for sy in (-0.26, 0.26):
                    link_obj(f"{name_prefix}_BBSpr_{int(side)}_{int(sy * 10)}", coil_m, (side * 1.04, y_center + sy, z_ax + 0.18), static_list=static_objs)

    if lod_level == 0 and (is_coco or is_bb):
        tm_m = bevel_box(f"{name_prefix}_TractM", 1.02, 0.46, 0.42, mats["underframe"], 0.02)
        for i, oy in enumerate(axle_offsets):
            link_obj(f"{name_prefix}_TM_{i}", tm_m, (0.0, y_center + oy * 0.72, z_ax + 0.04), static_list=static_objs)

    for i, oy in enumerate(axle_offsets):
        create_wheelset(f"WheelSet_{name_prefix}_{i}", y_center + oy, mats["wheel"], lod_level=lod_level, parent=parent)
