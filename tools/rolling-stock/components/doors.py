"""
Generation-Distinct Passenger & Service Door Assemblies:
  - classic_manual     : Recessed vestibule swing doors + step wells + vertical stainless grab handles
  - modern_sliding     : Flush modern automatic sliding doors + tall rounded glass + green boarding indicator
  - service_industrial : Recessed industrial generator/service access doors with heavy latch & kick louver
"""

from .mesh_utils import bevel_box, cyl_mesh, link_obj, rounded_rect_frame_mesh


def _add_hollow_door_frame(prefix, side, side_x, dy, cz, width_y, height_z, thick, mat, static_objs, lod_level=0):
    """Builds a true 4-bar hollow perimeter door seal so the painted door livery shines through cleanly!"""
    bvl = 0.004 if lod_level == 0 else 0.0
    depth_x = 0.036
    x_pos = side * (side_x + 0.002)
    top_m = bevel_box(f"{prefix}_TopM", depth_x, width_y, thick, mat, bvl)
    side_m = bevel_box(f"{prefix}_SideM", depth_x, thick, height_z, mat, bvl)
    link_obj(f"{prefix}_Top", top_m, (x_pos, dy, cz + height_z / 2.0 - thick / 2.0), static_list=static_objs)
    link_obj(f"{prefix}_Bot", top_m, (x_pos, dy, cz - height_z / 2.0 + thick / 2.0), static_list=static_objs)
    link_obj(f"{prefix}_Lft", side_m, (x_pos, dy - width_y / 2.0 + thick / 2.0, cz), static_list=static_objs)
    link_obj(f"{prefix}_Rgt", side_m, (x_pos, dy + width_y / 2.0 - thick / 2.0, cz), static_list=static_objs)


def add_coach_doors(spec, body_half_l, car_w, base_z, mats, static_objs, lod_level=0):
    door_style = spec.get("doorStyle", "classic_manual")
    side_x = car_w / 2.0

    # KRL Commuter Sliding Doors: 4-door (standard), 3-door (KfW i9000), or 2-door (EA203 Airport Express)!
    if door_style in (
        "commuter_4door_classic",
        "commuter_4door_modern",
        "commuter_3door_modern",
        "commuter_2door_airport",
    ):
        is_cab = bool(spec.get("emuStyle", "").endswith("_cab"))
        if door_style == "commuter_3door_modern":
            # Authentic 3-door INKA KfW i9000 layout (Sheet 05)
            door_ys = (-5.15, 0.35, 5.85) if is_cab else (-5.80, 0.00, 5.80)
        elif door_style == "commuter_2door_airport":
            # Authentic 2-door end-vestibule INKA EA203 Airport Express layout (Sheet 06)
            door_ys = (-5.70, 7.35) if is_cab else (-7.45, 7.45)
        else:
            door_ys = (-5.75, -1.65, 2.45, 6.55) if is_cab else (-6.90, -2.30, 2.30, 6.90)
        is_modern = door_style != "commuter_4door_classic"
        door_w = 1.32 if door_style == "commuter_2door_airport" else 1.38
        door_h = 1.88
        cz = base_z + 1.05
        for side in (-1.0, 1.0):
            for idx, dy in enumerate(door_ys):
                # Clean zero-micro-bevel 4-bar rubber perimeter keeps LOD0 GLB well under 512 KB budget
                _add_hollow_door_frame(
                    f"KrlDoorFrm_{int(side)}_{idx}", side, side_x, dy, cz, door_w, door_h, 0.036, mats["rubber"], static_objs, lod_level=1
                )
                # Center bi-parting vertical rubber seal between left/right door leaves
                seam_m = bevel_box(f"KrlDoorSeam_{idx}", 0.044, 0.042, door_h - 0.04, mats["rubber"], 0.0)
                link_obj(f"KrlSeam_{int(side)}_{idx}", seam_m, (side * (side_x + 0.005), dy, cz), static_list=static_objs)
                # Twin door leaf windows (crisp flush glazing; rounded on modern LOD0 with 1 corner seg)
                leaf_w = 0.42 if is_modern else 0.40
                leaf_h = 0.86 if is_modern else 0.78
                for leaf_sign in (-1.0, 1.0):
                    ly = dy + leaf_sign * (0.30 if door_style == "commuter_2door_airport" else 0.32)
                    if is_modern and lod_level == 0:
                        wf = rounded_rect_frame_mesh(
                            f"KrlDWF_{idx}_{int(leaf_sign)}", 0.048, leaf_w + 0.06, leaf_h + 0.06, 0.05, mats["rubber"], segs_corner=1
                        )
                        wg = bevel_box(f"KrlDWG_{idx}_{int(leaf_sign)}", 0.060, leaf_w, leaf_h, mats["glass"], 0.0)
                    else:
                        wf = bevel_box(f"KrlDWF_{idx}_{int(leaf_sign)}", 0.048, leaf_w + 0.06, leaf_h + 0.06, mats["rubber"], 0.0)
                        wg = bevel_box(f"KrlDWG_{idx}_{int(leaf_sign)}", 0.060, leaf_w, leaf_h, mats["glass"], 0.0)
                    link_obj(f"KrlWF_{int(side)}_{idx}_{int(leaf_sign)}", wf, (side * (side_x - 0.002), ly, base_z + 1.44), static_list=static_objs)
                    link_obj(f"KrlWG_{int(side)}_{idx}_{int(leaf_sign)}", wg, (side * (side_x + 0.005), ly, base_z + 1.44), static_list=static_objs)
        return

    door_ys = (-body_half_l + 1.00, body_half_l - 1.00)

    # Hollow 4-bar rubber door perimeter frame + door window + grab handles + step wells
    for side in (-1.0, 1.0):
        for idx, dy in enumerate(door_ys):
            if door_style == "modern_sliding":
                # Sleek flush automatic sliding door 4-bar recess seam + tall dark rounded-corner door glass
                _add_hollow_door_frame(
                    f"SlDoorFrm_{int(side)}_{idx}", side, side_x, dy, base_z + 1.06, 1.12, 1.84, 0.042, mats["rubber"], static_objs, lod_level
                )
                win_frm = rounded_rect_frame_mesh(
                    f"SlDoorWF_{idx}", 0.050, 0.54, 0.80, 0.08, mats["rubber"], segs_corner=3 if lod_level == 0 else 1
                )
                win_m = rounded_rect_frame_mesh(
                    f"SlDoorWin_{idx}", 0.062, 0.46, 0.72, 0.06, mats["glass"], segs_corner=3 if lod_level == 0 else 1
                )
                link_obj(f"DoorWF_{int(side)}_{idx}", win_frm, (side * (side_x - 0.002), dy, base_z + 1.40), static_list=static_objs)
                link_obj(f"DoorWin_{int(side)}_{idx}", win_m, (side * (side_x + 0.004), dy, base_z + 1.40), static_list=static_objs)
                if lod_level == 0:
                    handle_m = cyl_mesh(f"SlGrab_{idx}", 0.018, 0.78, mats["mech_steel"], 6, "Z")
                    h_off = 0.62 if dy < 0 else -0.62
                    link_obj(f"DoorGrab_{int(side)}_{idx}", handle_m, (side * (side_x + 0.036), dy + h_off, base_z + 0.92), static_list=static_objs)
            else:
                # Classic manual / industrial recessed swing door 4-bar seal + chrome grab bars + step well
                _add_hollow_door_frame(
                    f"ClDoorFrm_{int(side)}_{idx}", side, side_x, dy, base_z + 1.04, 1.04, 1.80, 0.040, mats["rubber"], static_objs, lod_level
                )
                win_h = 0.52 if door_style == "service_industrial" and idx == 1 else 0.64
                win_frm = bevel_box(f"ClDoorWF_{idx}", 0.048, 0.54, win_h + 0.08, mats["rubber"], 0.006)
                win_m = bevel_box(f"ClDoorWin_{idx}", 0.060, 0.46, win_h, mats["glass"], 0.005)
                link_obj(f"DoorWF_{int(side)}_{idx}", win_frm, (side * (side_x - 0.002), dy, base_z + 1.42), static_list=static_objs)
                link_obj(f"DoorWin_{int(side)}_{idx}", win_m, (side * (side_x + 0.004), dy, base_z + 1.42), static_list=static_objs)

                if lod_level == 0:
                    grab_m = cyl_mesh(f"ClGrab_{idx}", 0.018, 0.92, mats["mech_steel"], 6, "Z")
                    h_off = 0.58 if dy < 0 else -0.58
                    link_obj(f"DoorGrab_{int(side)}_{idx}", grab_m, (side * (side_x + 0.040), dy + h_off, base_z + 0.86), static_list=static_objs)
                    step_m = bevel_box(f"ClStep_{idx}", 0.18, 0.86, 0.22, mats["underframe"], 0.01)
                    link_obj(f"DoorStep_{int(side)}_{idx}", step_m, (side * (side_x - 0.08), dy, base_z - 0.20), static_list=static_objs)
