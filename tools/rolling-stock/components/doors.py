"""
Generation-Distinct Passenger, Service & Rescue Door Assemblies (Vol. 02 — 25 Plates):
  - classic_manual               : Recessed vestibule swing doors + grab handles + step wells
  - classic_manual_yellow_step   : K3 NG V1 BY Manggarai — orange doors + yellow-trimmed exposed fold steps!
  - modern_sliding               : INKA SSNG — flush automatic sliding doors + tall rounded glass
  - modern_sliding_center_service: M1 SSNG — stainless end sliding doors + central wide double stainless service doors!
  - service_industrial           : Recessed service/generator access doors
  - power_center_double          : P Mild Steel — end access doors + central double equipment doors!
  - nr_cargo_double              : NR Rescue — end yellow doors + central wide yellow double cargo doors w/ lower louvers!
  - krd_rescue_doors             : KRD Penolong — front cab door + central yellow double equipment doors!
"""

from .mesh_utils import bevel_box, cyl_mesh, link_obj, rounded_rect_frame_mesh
from .passenger_doors import krl_door_ys


def _add_hollow_door_frame(prefix, side, side_x, dy, cz, width_y, height_z, thick, mat, bucket, lod_level=0):
    depth_x = 0.038
    x_pos = side * (side_x + 0.004)
    top_m = bevel_box(f"{prefix}_TopM", depth_x, width_y, thick, mat, 0.0)
    side_m = bevel_box(f"{prefix}_SideM", depth_x, thick, height_z, mat, 0.0)
    link_obj(f"{prefix}_Top", top_m, (x_pos, dy, cz + height_z / 2.0 - thick / 2.0), static_list=bucket)
    link_obj(f"{prefix}_Bot", top_m, (x_pos, dy, cz - height_z / 2.0 + thick / 2.0), static_list=bucket)
    link_obj(f"{prefix}_Lft", side_m, (x_pos, dy - width_y / 2.0 + thick / 2.0, cz), static_list=bucket)
    link_obj(f"{prefix}_Rgt", side_m, (x_pos, dy + width_y / 2.0 - thick / 2.0, cz), static_list=bucket)


def _add_double_service_door(prefix, side, side_x, dy, base_z, width_y, height_z, leaf_mat, mats, bucket, lod_level=0, with_louvers=False):
    """Builds a recessed/raised twin-leaf cargo or service door (M1 SSNG, P, NR, KRD)."""
    cz = base_z + height_z / 2.0 + 0.14
    _add_hollow_door_frame(f"{prefix}_Frm", side, side_x, dy, cz, width_y + 0.08, height_z + 0.08, 0.044, mats["rubber"], bucket, lod_level)
    leaf_m = bevel_box(f"{prefix}_LeafM", 0.030, width_y - 0.04, height_z - 0.04, leaf_mat, 0.005 if lod_level == 0 else 0.0)
    link_obj(f"{prefix}_Leaf", leaf_m, (side * (side_x + 0.002), dy, cz), static_list=bucket)
    # Center vertical split seam + twin handles
    link_obj(f"{prefix}_Split", bevel_box(f"{prefix}_SpM", 0.044, 0.036, height_z - 0.04, mats["rubber"], 0.0), (side * (side_x + 0.008), dy, cz), static_list=bucket)
    if lod_level == 0:
        for hs in (-0.14, 0.14):
            link_obj(f"{prefix}_Hdl_{int(hs * 100)}", cyl_mesh(f"{prefix}_HdlM_{int(hs * 100)}", 0.016, 0.28, mats["mech_steel"], 6, "Z"), (side * (side_x + 0.032), dy + hs, base_z + 0.98), static_list=bucket)
        if with_louvers:
            # Lower ventilation louvers on NR double cargo doors (Plate 22)
            for ls in (-0.42, 0.42):
                link_obj(f"{prefix}_Lv_{int(ls * 100)}", bevel_box(f"{prefix}_LvM_{int(ls * 100)}", 0.044, 0.56, 0.36, mats["grille"], 0.0), (side * (side_x + 0.010), dy + ls, base_z + 0.48), static_list=bucket)


def add_coach_doors(spec, body_half_l, car_w, base_z, mats, static_objs, lod_level=0, glass_bucket=None, articulated=False):
    door_style = spec.get("doorStyle", "classic_manual")
    """Fixed door hardware. With `articulated`, leaves and windows come from `passenger_doors.py`."""
    side_x = car_w / 2.0
    g_bucket = glass_bucket if glass_bucket is not None else static_objs
    g_mat = mats["glass_opaque"] if "glass_opaque" in mats else mats["glass"]

    # Preserved KRL Commuter Sliding Doors
    if door_style in (
        "commuter_4door_classic",
        "commuter_4door_modern",
        "commuter_3door_modern",
        "commuter_2door_airport",
    ):
        door_ys = krl_door_ys(spec)
        is_modern = door_style != "commuter_4door_classic"
        door_w = 1.32 if door_style == "commuter_2door_airport" else 1.38
        door_h = 1.88
        cz = base_z + 1.05
        for side in (-1.0, 1.0):
            for idx, dy in enumerate(door_ys):
                _add_hollow_door_frame(f"KrlDoorFrm_{int(side)}_{idx}", side, side_x, dy, cz, door_w, door_h, 0.036, mats["rubber"], static_objs, lod_level=1)
                if articulated:
                    continue
                seam_m = bevel_box(f"KrlDoorSeam_{idx}", 0.044, 0.042, door_h - 0.04, mats["rubber"], 0.0)
                link_obj(f"KrlSeam_{int(side)}_{idx}", seam_m, (side * (side_x + 0.005), dy, cz), static_list=static_objs)
                leaf_w = 0.42 if is_modern else 0.40
                leaf_h = 0.86 if is_modern else 0.78
                for leaf_sign in (-1.0, 1.0):
                    ly = dy + leaf_sign * (0.30 if door_style == "commuter_2door_airport" else 0.32)
                    if is_modern and lod_level == 0:
                        wf = rounded_rect_frame_mesh(f"KrlDWF_{idx}_{int(leaf_sign)}", 0.048, leaf_w + 0.06, leaf_h + 0.06, 0.05, mats["rubber"], segs_corner=1)
                    else:
                        wf = bevel_box(f"KrlDWF_{idx}_{int(leaf_sign)}", 0.048, leaf_w + 0.06, leaf_h + 0.06, mats["rubber"], 0.0)
                    wg = bevel_box(f"KrlDWG_{idx}_{int(leaf_sign)}", 0.060, leaf_w, leaf_h, g_mat, 0.0)
                    link_obj(f"KrlWF_{int(side)}_{idx}_{int(leaf_sign)}", wf, (side * (side_x - 0.002), ly, base_z + 1.44), static_list=static_objs)
                    link_obj(f"KrlWG_{int(side)}_{idx}_{int(leaf_sign)}", wg, (side * (side_x + 0.005), ly, base_z + 1.44), static_list=g_bucket)
        return

    # KRD Penolong: front cab access door (-6.8) + central wide yellow double equipment doors (-1.9) + rear door
    if door_style == "krd_rescue_doors":
        for side in (-1.0, 1.0):
            _add_hollow_door_frame(f"KRDCabD_{int(side)}", side, side_x, -6.95, base_z + 1.05, 0.86, 1.78, 0.038, mats["rubber"], static_objs, lod_level)
            link_obj(f"KRDCabDW_{int(side)}", bevel_box(f"KRDCabDWM_{int(side)}", 0.054, 0.44, 0.62, g_mat, 0.0), (side * (side_x + 0.004), -6.95, base_z + 1.44), static_list=g_bucket)
            _add_double_service_door(f"KRDEqD_{int(side)}", side, side_x, -1.9, base_z, 1.96, 1.82, mats["safety_yellow"], mats, static_objs, lod_level, with_louvers=True)
            _add_hollow_door_frame(f"KRDRearD_{int(side)}", side, side_x, body_half_l - 0.95, base_z + 1.04, 0.98, 1.78, 0.038, mats["rubber"], static_objs, lod_level)
        return

    door_ys = (-body_half_l + 0.98, body_half_l - 0.98)
    is_sliding = door_style in ("modern_sliding", "modern_sliding_center_service")
    is_yellow_step = door_style == "classic_manual_yellow_step"

    for side in (-1.0, 1.0):
        for idx, dy in enumerate(door_ys):
            if is_sliding:
                _add_hollow_door_frame(f"SlDoorFrm_{int(side)}_{idx}", side, side_x, dy, base_z + 1.06, 1.12, 1.84, 0.042, mats["rubber"], static_objs, lod_level)
                win_frm = rounded_rect_frame_mesh(f"SlDoorWF_{idx}", 0.050, 0.54, 0.80, 0.08, mats["rubber"], segs_corner=3 if lod_level == 0 else 1)
                win_m = rounded_rect_frame_mesh(f"SlDoorWin_{idx}", 0.062, 0.46, 0.72, 0.06, g_mat, segs_corner=3 if lod_level == 0 else 1)
                if not articulated:
                    link_obj(f"DoorWF_{int(side)}_{idx}", win_frm, (side * (side_x - 0.002), dy, base_z + 1.40), static_list=static_objs)
                if not articulated:
                    link_obj(f"DoorWin_{int(side)}_{idx}", win_m, (side * (side_x + 0.004), dy, base_z + 1.40), static_list=g_bucket)
                if lod_level == 0:
                    handle_m = cyl_mesh(f"SlGrab_{idx}", 0.018, 0.78, mats["mech_steel"], 6, "Z")
                    h_off = 0.62 if dy < 0 else -0.62
                    link_obj(f"DoorGrab_{int(side)}_{idx}", handle_m, (side * (side_x + 0.036), dy + h_off, base_z + 0.92), static_list=static_objs)
            else:
                _add_hollow_door_frame(f"ClDoorFrm_{int(side)}_{idx}", side, side_x, dy, base_z + 1.04, 1.04, 1.80, 0.040, mats["rubber"], static_objs, lod_level)
                win_h = 0.52 if door_style == "service_industrial" and idx == 1 else 0.64
                win_frm = bevel_box(f"ClDoorWF_{idx}", 0.048, 0.54, win_h + 0.08, mats["rubber"], 0.006)
                win_m = bevel_box(f"ClDoorWin_{idx}", 0.060, 0.46, win_h, g_mat, 0.005)
                if not articulated:
                    link_obj(f"DoorWF_{int(side)}_{idx}", win_frm, (side * (side_x - 0.002), dy, base_z + 1.42), static_list=static_objs)
                if not articulated:
                    link_obj(f"DoorWin_{int(side)}_{idx}", win_m, (side * (side_x + 0.004), dy, base_z + 1.42), static_list=g_bucket)

                if lod_level == 0:
                    grab_m = cyl_mesh(f"ClGrab_{idx}", 0.018, 0.92, mats["mech_steel"], 6, "Z")
                    h_off = 0.58 if dy < 0 else -0.58
                    link_obj(f"DoorGrab_{int(side)}_{idx}", grab_m, (side * (side_x + 0.040), dy + h_off, base_z + 0.86), static_list=static_objs)
                    step_mat = mats["safety_yellow"] if is_yellow_step else mats["underframe"]
                    step_m = bevel_box(f"ClStep_{idx}", 0.22 if is_yellow_step else 0.18, 0.92, 0.26 if is_yellow_step else 0.22, step_mat, 0.01)
                    link_obj(f"DoorStep_{int(side)}_{idx}", step_m, (side * (side_x - 0.06), dy, base_z - 0.20), static_list=static_objs)

        # Central special double doors on M1 SSNG (Plate 18), P Mild Steel (Plate 20), NR Rescue (Plate 22)!
        if door_style == "modern_sliding_center_service":
            _add_double_service_door(f"M1SSrv_{int(side)}", side, side_x, 2.0, base_z, 1.85, 1.84, mats["door_paint"], mats, static_objs, lod_level, with_louvers=False)
        elif door_style == "power_center_double":
            _add_double_service_door(f"PCtrD_{int(side)}", side, side_x, -0.7, base_z, 1.82, 1.82, mats["door_paint"], mats, static_objs, lod_level, with_louvers=False)
        elif door_style == "nr_cargo_double":
            _add_double_service_door(f"NRCargo_{int(side)}", side, side_x, 0.2, base_z, 2.35, 1.86, mats["safety_yellow"], mats, static_objs, lod_level, with_louvers=True)
