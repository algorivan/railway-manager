"""
Modular Indonesian Freight Wagon Builders (V2):
  - GD_FLAT   : 50t Flatcar with twin corrugated 20ft ISO containers (cobalt blue + terracotta orange)
  - GB_BOX    : 42t Corrugated Closed Boxcar / Parcel Express with central sliding cargo door
  - KKW_TANK  : 45t Horizontal Pressurized Fuel Tanker with top manway dome, catwalk, handrails & ladders
  - KKBW_OPEN : 50t High-Side Ribbed Coal & Bulk Gondola with bottom discharge hoppers & heaped coal mound

All wagons share exact 1,067 mm Cape Gauge wheel treads at RAIL_TOP_Z, standardized AAR couplers &
4 attachment empties (coupler_front, coupler_rear, bogie_front_pivot, bogie_rear_pivot), and strictly
decreasing LOD0 > LOD1 > LOD2 triangle counts with zero official KAI/operator branding!
"""

import math
import bmesh
from components.bogies import add_bogie
from components.couplers import add_coupler_and_hoses
from components.mesh_utils import (
    apply_box_uv,
    bevel_box,
    chamfered_body_shell,
    cyl_mesh,
    finalize_mesh,
    join_static_objects,
    link_obj,
)
from components.wheelsets import RAIL_TOP_Z


def _add_wagon_underframe(body_l, car_w, mats, static_objs, lod_level=0):
    """Heavy steel I-beam spine, side sill channels, end sills, air-brake reservoir & handbrake wheel."""
    deck_z = RAIL_TOP_Z + 0.96
    # Main side sill frame & flatbed deck plate
    link_obj(
        "WagonDeck",
        bevel_box("WagonDeckM", car_w - 0.08, body_l, 0.24, mats["underframe"], 0.025 if lod_level == 0 else 0.0),
        (0.0, 0.0, deck_z),
        static_list=static_objs,
    )
    # Center structural spine I-beam underneath
    link_obj(
        "CenterSpine",
        bevel_box("CenterSpineM", 0.56, body_l - 0.6, 0.34, mats["underframe"], 0.015 if lod_level == 0 else 0.0),
        (0.0, 0.0, deck_z - 0.20),
        static_list=static_objs,
    )
    # Under-belly air-brake reservoir cylinder & brake valve box
    if lod_level <= 1:
        res_m = cyl_mesh("AirResM", 0.19, 1.55, mats["mech_steel"], 10 if lod_level == 0 else 6, "Y")
        link_obj("AirRes_L", res_m, (-0.58, -0.4, deck_z - 0.28), static_list=static_objs)
        link_obj("AirRes_R", res_m, (0.58, 0.7, deck_z - 0.28), static_list=static_objs)
    # End platform brake wheel & corner boarding steps
    if lod_level == 0:
        wheel_m = cyl_mesh("HandBrakeM", 0.20, 0.04, mats["mech_steel"], 10, "Y")
        link_obj("HandBrakeWheel", wheel_m, (0.85, body_l / 2.0 - 0.08, deck_z + 0.55), static_list=static_objs)
        step_m = bevel_box("WagonStepM", 0.32, 0.24, 0.28, mats["underframe"], 0.008)
        for sx in (-1.0, 1.0):
            for sy in (-1.0, 1.0):
                link_obj(
                    f"EndStep_{int(sx)}_{int(sy)}",
                    step_m,
                    (sx * (car_w / 2.0 - 0.16), sy * (body_l / 2.0 - 0.32), RAIL_TOP_Z + 0.58),
                    static_list=static_objs,
                )
    return deck_z + 0.12


def _build_flat_container(spec, body_l, car_w, deck_top_z, mats, static_objs, lod_level=0):
    """GD 50: Flatcar carrying two distinct 20ft corrugated ISO containers (cobalt blue + safety orange)."""
    # Side stake pockets & container twistlock pedestals
    if lod_level <= 1:
        pocket_m = bevel_box("StakePktM", 0.08, 0.14, 0.22, mats["mech_steel"], 0.008 if lod_level == 0 else 0.0)
        n_pockets = 8 if lod_level == 0 else 4
        for side in (-1.0, 1.0):
            for i in range(n_pockets):
                py = -body_l * 0.44 + (body_l * 0.88) * (i / max(1, n_pockets - 1))
                link_obj(
                    f"Stake_{int(side)}_{i}",
                    pocket_m,
                    (side * (car_w / 2.0 - 0.02), py, deck_top_z - 0.10),
                    static_list=static_objs,
                )

    # Twin 20ft ISO containers (6.06m x 2.44m x 2.52m each)
    cont_w = 2.46
    cont_l = 6.08
    cont_h = 2.48
    containers = (
        ("FrontCont", -3.26, mats["container_blue"]),
        ("RearCont", 3.26, mats["container_orange"]),
    )
    for cname, cy, cmat in containers:
        # Main container shell
        link_obj(
            f"{cname}_Box",
            bevel_box(f"{cname}_BoxM", cont_w, cont_l, cont_h, cmat, 0.04 if lod_level == 0 else 0.0),
            (0.0, cy, deck_top_z + 0.06 + cont_h / 2.0),
            static_list=static_objs,
        )
        # Corner twistlock castings
        if lod_level <= 1:
            cast_m = bevel_box(f"{cname}_CastM", 0.18, 0.18, 0.16, mats["underframe"], 0.01 if lod_level == 0 else 0.0)
            for sx in (-1.0, 1.0):
                for sy in (-1.0, 1.0):
                    link_obj(
                        f"{cname}_Twist_{int(sx)}_{int(sy)}",
                        cast_m,
                        (sx * (cont_w / 2.0 - 0.06), cy + sy * (cont_l / 2.0 - 0.06), deck_top_z + 0.06),
                        static_list=static_objs,
                    )
        # Corrugated vertical side wall ribs (strictly decreases LOD0 -> LOD1 -> LOD2!)
        if lod_level <= 1:
            n_ribs = 14 if lod_level == 0 else 6
            rib_m = bevel_box(f"{cname}_RibM", 0.045, 0.12, cont_h - 0.24, cmat, 0.008 if lod_level == 0 else 0.0)
            for side in (-1.0, 1.0):
                for r_idx in range(n_ribs):
                    ry = cy - cont_l * 0.43 + (cont_l * 0.86) * (r_idx / max(1, n_ribs - 1))
                    link_obj(
                        f"{cname}_Rib_{int(side)}_{r_idx}",
                        rib_m,
                        (side * (cont_w / 2.0 + 0.015), ry, deck_top_z + 0.06 + cont_h / 2.0),
                        static_list=static_objs,
                    )
        # Roof structural cross-ribs & end door locking rods on LOD0
        if lod_level == 0:
            roof_rib_m = bevel_box(f"{cname}_RoofRibM", cont_w - 0.16, 0.10, 0.045, cmat, 0.006)
            for r_idx in range(9):
                ry = cy - cont_l * 0.42 + (cont_l * 0.84) * (r_idx / 8.0)
                link_obj(
                    f"{cname}_RRib_{r_idx}",
                    roof_rib_m,
                    (0.0, ry, deck_top_z + 0.06 + cont_h + 0.015),
                    static_list=static_objs,
                )
            bar_m = cyl_mesh(f"{cname}_LockBarM", 0.022, cont_h - 0.34, mats["mech_steel"], 6, "Z")
            end_y = cy + (-cont_l / 2.0 - 0.025 if cy < 0 else cont_l / 2.0 + 0.025)
            for bx in (-0.52, -0.18, 0.18, 0.52):
                link_obj(f"{cname}_Bar_{int(bx * 100)}", bar_m, (bx, end_y, deck_top_z + 0.06 + cont_h / 2.0), static_list=static_objs)


def _build_box_parcel(spec, body_l, car_w, deck_top_z, mats, static_objs, lod_level=0):
    """GB 42: Corrugated Closed Boxcar / Parcel Express with heavy central sliding cargo doors."""
    vid = spec["id"]
    body_h = 2.32
    body_half_l = body_l / 2.0

    # Main boxcar shell with dual-side non-mirrored PBR livery (band + stencil)
    link_obj(
        f"Body_{vid}",
        chamfered_body_shell(
            f"BodyM_{vid}",
            car_w - 0.06,
            body_l - 0.20,
            body_h,
            top_chamfer_x=0.14,
            top_chamfer_z=0.16,
            nose_slope_y=0.0,
            mat=mats["livery"],
            uv_y_bounds=(-body_half_l, body_half_l),
            uv_z_bounds=(0.0, body_h),
            y_offset=0.0,
            bottom_tuck_x=0.0,
        ),
        (0.0, 0.0, deck_top_z),
        static_list=static_objs,
    )
    # Arched industrial steel roof cap
    link_obj(
        "BoxRoof",
        bevel_box("BoxRoofM", car_w - 0.24, body_l - 0.18, 0.16, mats["roof"], 0.05 if lod_level == 0 else 0.0),
        (0.0, 0.0, deck_top_z + body_h + 0.04),
        static_list=static_objs,
    )

    # Central heavy sliding cargo doors + horizontal door tracks on both sides
    door_w = 2.85
    door_h = 2.02
    door_m = bevel_box("SlideDoorM", 0.09, door_w, door_h, mats["roof"], 0.015 if lod_level == 0 else 0.0)
    track_m = bevel_box("DoorTrackM", 0.11, 5.8, 0.075, mats["underframe"], 0.008 if lod_level == 0 else 0.0)
    for side in (-1.0, 1.0):
        sx = side * ((car_w - 0.06) / 2.0 + 0.03)
        link_obj(f"SlideDoor_{int(side)}", door_m, (sx, 0.0, deck_top_z + 1.10), static_list=static_objs)
        if lod_level <= 1:
            link_obj(f"TrackTop_{int(side)}", track_m, (sx + side * 0.02, 0.0, deck_top_z + 2.15), static_list=static_objs)
            link_obj(f"TrackBot_{int(side)}", track_m, (sx + side * 0.02, 0.0, deck_top_z + 0.07), static_list=static_objs)
        # Vertical structural exterior stiffener posts on both flanks
        if lod_level <= 1:
            post_ys = (-5.8, -4.5, -3.2, -1.9, 1.9, 3.2, 4.5, 5.8) if lod_level == 0 else (-5.4, -3.0, 3.0, 5.4)
            post_m = bevel_box("BoxPostM", 0.06, 0.09, body_h - 0.18, mats["underframe"], 0.008 if lod_level == 0 else 0.0)
            for idx, py in enumerate(post_ys):
                link_obj(f"BoxPost_{int(side)}_{idx}", post_m, (sx, py, deck_top_z + body_h / 2.0), static_list=static_objs)
        # Door locking lever & ventilation louvers on LOD0
        if lod_level == 0:
            lever_m = cyl_mesh("DoorLeverM", 0.024, 0.85, mats["mech_steel"], 6, "Z")
            link_obj(f"DoorLever_{int(side)}", lever_m, (sx + side * 0.055, -0.95, deck_top_z + 1.02), static_list=static_objs)


def _build_tank_fuel(spec, body_l, car_w, deck_top_z, mats, static_objs, lod_level=0):
    """KKW 45: Cylindrical Pressurized Fuel Tanker with saddles, dome manway, catwalk & side ladders."""
    tank_r = 1.18
    tank_l = body_l - 1.55
    tank_z = deck_top_z + tank_r + 0.16
    cyl_segs = 26 if lod_level == 0 else (16 if lod_level == 1 else 10)

    # Main white pressurized cylindrical tank barrel
    link_obj(
        "TankBarrel",
        cyl_mesh("TankBarrelM", tank_r, tank_l, mats["tanker_white"], cyl_segs, "Y"),
        (0.0, 0.0, tank_z),
        static_list=static_objs,
    )
    # Tapered hemispherical end domes (front & rear)
    for end_sign in (-1.0, 1.0):
        ep = "Front" if end_sign < 0 else "Rear"
        link_obj(
            f"TankCapA_{ep}",
            cyl_mesh(f"TankCapAM_{ep}", tank_r * 0.94, 0.30, mats["tanker_white"], cyl_segs, "Y"),
            (0.0, end_sign * (tank_l / 2.0 + 0.12), tank_z),
            static_list=static_objs,
        )
        if lod_level <= 1:
            link_obj(
                f"TankCapB_{ep}",
                cyl_mesh(f"TankCapBM_{ep}", tank_r * 0.72, 0.22, mats["tanker_white"], cyl_segs, "Y"),
                (0.0, end_sign * (tank_l / 2.0 + 0.30), tank_z),
                static_list=static_objs,
            )

    # Bold industrial hazard red & safety-orange circumferential bands (zero Pertamina/KAI branding!)
    link_obj(
        "TankBandCenter",
        cyl_mesh("TankBandRedM", tank_r + 0.016, 1.50, mats["hazard_red"], cyl_segs, "Y"),
        (0.0, 0.0, tank_z),
        static_list=static_objs,
    )
    if lod_level <= 1:
        band_o = cyl_mesh("TankBandOrgM", tank_r + 0.015, 0.42, mats["container_orange"], cyl_segs, "Y")
        for by in (-4.4, 4.4):
            link_obj(f"TankBandOrg_{int(by * 10)}", band_o, (0.0, by, tank_z), static_list=static_objs)

    # Heavy steel saddle bolsters cradling the tank onto the underframe
    saddle_m = bevel_box("SaddleM", 2.18, 0.68, 0.72, mats["underframe"], 0.02 if lod_level == 0 else 0.0)
    for sy in (-4.35, 0.0, 4.35):
        if lod_level == 2 and sy == 0.0:
            continue
        link_obj(f"Saddle_{int(sy * 10)}", saddle_m, (0.0, sy, deck_top_z + 0.34), static_list=static_objs)

    # Top loading dome manway + relief valve cap
    dome_z = tank_z + tank_r + 0.14
    link_obj(
        "ManwayDome",
        cyl_mesh("ManwayDomeM", 0.46, 0.34, mats["underframe"], 14 if lod_level == 0 else 8, "Z"),
        (0.0, 0.0, dome_z),
        static_list=static_objs,
    )
    if lod_level <= 1:
        link_obj(
            "ManwayLid",
            cyl_mesh("ManwayLidM", 0.52, 0.08, mats["hazard_red"], 14 if lod_level == 0 else 8, "Z"),
            (0.0, 0.0, dome_z + 0.18),
            static_list=static_objs,
        )
        # Top grating catwalk running beside manway
        link_obj(
            "TopCatwalk",
            bevel_box("TopCatwalkM", 0.62, tank_l * 0.78, 0.06, mats["mech_steel"], 0.008 if lod_level == 0 else 0.0),
            (0.0, 0.0, tank_z + tank_r + 0.05),
            static_list=static_objs,
        )

    # Top safety handrails & center side vertical ladders on LOD0
    if lod_level == 0:
        rail_m = bevel_box("CatRailM", 0.032, tank_l * 0.74, 0.032, mats["mech_steel"], 0.005)
        post_m = cyl_mesh("CatPostM", 0.02, 0.52, mats["mech_steel"], 6, "Z")
        for sx in (-0.42, 0.42):
            link_obj(f"CatRail_{int(sx * 100)}", rail_m, (sx, 0.0, tank_z + tank_r + 0.54), static_list=static_objs)
            for py in (-4.0, -2.0, 0.0, 2.0, 4.0):
                link_obj(f"CatPost_{int(sx * 100)}_{int(py)}", post_m, (sx, py, tank_z + tank_r + 0.28), static_list=static_objs)
        # Twin side access ladders at center
        stile_m = cyl_mesh("LadStileM", 0.022, 2.25, mats["mech_steel"], 6, "Z")
        rung_m = cyl_mesh("LadRungM", 0.015, 0.44, mats["mech_steel"], 6, "Y")
        for side in (-1.0, 1.0):
            lx = side * (tank_r + 0.08)
            for ly in (-0.22, 0.22):
                link_obj(f"LadStile_{int(side)}_{int(ly * 100)}", stile_m, (lx, ly, deck_top_z + 1.25), static_list=static_objs)
            for r_i in range(6):
                rz = deck_top_z + 0.35 + r_i * 0.36
                link_obj(f"LadRung_{int(side)}_{r_i}", rung_m, (lx, 0.0, rz), static_list=static_objs)


def _coal_heap_mesh(name, width_x, length_y, height_z, mat, lod_level=0):
    """Faceted heaped bulk coal mound sitting inside the KKBW open gondola."""
    bm = bmesh.new()
    nx = 6 if lod_level == 0 else (4 if lod_level == 1 else 2)
    ny = 14 if lod_level == 0 else (8 if lod_level == 1 else 4)
    grid = []
    for ix in range(nx + 1):
        row = []
        fx = (ix / nx) * 2.0 - 1.0
        for iy in range(ny + 1):
            fy = (iy / ny) * 2.0 - 1.0
            x = fx * (width_x / 2.0)
            y = fy * (length_y / 2.0)
            # Twin-peak heaped coal silhouette with subtle angular lumpiness
            edge_falloff = max(0.0, 1.0 - fx * fx) * max(0.0, 1.0 - (fy * fy) ** 2)
            mound = height_z * edge_falloff * (0.72 + 0.28 * abs(math.sin(fy * math.pi * 1.5)))
            lump = 0.05 * math.sin(ix * 2.3 + iy * 1.7) * edge_falloff if lod_level == 0 else 0.0
            row.append(bm.verts.new((x, y, max(0.0, mound + lump))))
        grid.append(row)
    for ix in range(nx):
        for iy in range(ny):
            bm.faces.new((grid[ix][iy], grid[ix + 1][iy], grid[ix + 1][iy + 1], grid[ix][iy + 1]))
    apply_box_uv(bm, uv_scale=0.5)
    return finalize_mesh(name, bm, mat)


def _build_open_coal(spec, body_l, car_w, deck_top_z, mats, static_objs, lod_level=0):
    """KKBW 50: High-Side Ribbed Coal & Bulk Gondola with bottom hoppers and coal mound."""
    vid = spec["id"]
    wall_h = 1.98
    wall_t = 0.13
    box_l = body_l - 0.35
    box_w = car_w - 0.06
    body_half_l = body_l / 2.0

    # Outer ribbed gondola tub shell (uses PBR livery texture with industrial safety-orange accent stripe!)
    link_obj(
        f"GondolaTub_{vid}",
        chamfered_body_shell(
            f"GondolaTubM_{vid}",
            box_w,
            box_l,
            wall_h,
            top_chamfer_x=0.04,
            top_chamfer_z=0.04,
            nose_slope_y=0.0,
            mat=mats["livery"],
            uv_y_bounds=(-body_half_l, body_half_l),
            uv_z_bounds=(0.0, wall_h),
            y_offset=0.0,
            bottom_tuck_x=0.0,
        ),
        (0.0, 0.0, deck_top_z),
        static_list=static_objs,
    )
    # Reinforced steel top coping rim beams around perimeter
    rim_side_m = bevel_box("RimSideM", 0.16, box_l + 0.06, 0.14, mats["underframe"], 0.015 if lod_level == 0 else 0.0)
    rim_end_m = bevel_box("RimEndM", box_w + 0.06, 0.16, 0.14, mats["underframe"], 0.015 if lod_level == 0 else 0.0)
    for side in (-1.0, 1.0):
        link_obj(f"RimSide_{int(side)}", rim_side_m, (side * (box_w / 2.0 - 0.03), 0.0, deck_top_z + wall_h + 0.03), static_list=static_objs)
        link_obj(f"RimEnd_{int(side)}", rim_end_m, (0.0, side * (box_l / 2.0 - 0.03), deck_top_z + wall_h + 0.03), static_list=static_objs)

    # Prominent external vertical steel side stiffener ribs (11/side LOD0 -> 5/side LOD1 -> 0 LOD2)
    if lod_level <= 1:
        n_ribs = 11 if lod_level == 0 else 5
        rib_m = bevel_box("GondRibM", 0.09, 0.12, wall_h - 0.08, mats["underframe"], 0.012 if lod_level == 0 else 0.0)
        for side in (-1.0, 1.0):
            for i in range(n_ribs):
                ry = -box_l * 0.45 + (box_l * 0.90) * (i / max(1, n_ribs - 1))
                link_obj(
                    f"GondRib_{int(side)}_{i}",
                    rib_m,
                    (side * (box_w / 2.0 + 0.035), ry, deck_top_z + wall_h / 2.0),
                    static_list=static_objs,
                )

    # Bottom discharge hopper chutes between the bogies
    if lod_level <= 1:
        hop_m = bevel_box("HopperChuteM", 1.56, 1.85, 0.42, mats["underframe"], 0.02 if lod_level == 0 else 0.0)
        for hy in (-2.1, 0.0, 2.1):
            link_obj(f"Hopper_{int(hy * 10)}", hop_m, (0.0, hy, deck_top_z - 0.30), static_list=static_objs)

    # Heaped dark coal/bulk cargo mound crowning above the gondola top rim
    link_obj(
        "CoalHeap",
        _coal_heap_mesh("CoalHeapM", box_w - wall_t * 2.0, box_l - wall_t * 2.0, 0.56, mats["coal_bulk"], lod_level=lod_level),
        (0.0, 0.0, deck_top_z + wall_h - 0.04),
        static_list=static_objs,
    )


def build_freight_wagon(spec, mats, lod_level=0):
    vid = spec["id"]
    overall_l = float(spec["lengthMeters"])
    body_l = float(spec["carbodyLengthMeters"])
    half_overall = overall_l / 2.0
    car_w = float(spec["widthMeters"])
    bogie_y = float(spec["bogiePivotOffsetMeters"])
    wagon_type = spec.get("wagonType", "flat_container")

    static_objs = []

    # 1. Steel underframe chassis & air-brake hardware
    deck_top_z = _add_wagon_underframe(body_l, car_w, mats, static_objs, lod_level=lod_level)

    # 2. Rugged 2-axle Barber S2 freight bogies + single-mesh WheelSet_*
    add_bogie("FrontBogie", -bogie_y, spec["bogieStyle"], mats, static_objs, lod_level=lod_level)
    add_bogie("RearBogie", bogie_y, spec["bogieStyle"], mats, static_objs, lod_level=lod_level)

    # 3. Standardized AAR couplers, air hoses & coupler_front / coupler_rear attachment empties
    for end_sign in (-1.0, 1.0):
        ep = "Front" if end_sign < 0 else "Rear"
        add_coupler_and_hoses(ep, end_sign, half_overall, mats, static_objs, lod_level=lod_level)

    # 4. Wagon-type-specific superstructure
    if wagon_type == "flat_container":
        _build_flat_container(spec, body_l, car_w, deck_top_z, mats, static_objs, lod_level=lod_level)
    elif wagon_type == "box_parcel":
        _build_box_parcel(spec, body_l, car_w, deck_top_z, mats, static_objs, lod_level=lod_level)
    elif wagon_type == "tank_fuel":
        _build_tank_fuel(spec, body_l, car_w, deck_top_z, mats, static_objs, lod_level=lod_level)
    else:
        _build_open_coal(spec, body_l, car_w, deck_top_z, mats, static_objs, lod_level=lod_level)

    # Merge static body/frame/hardware into ONE clean draw-call-optimized mesh (WheelSet_* stay separate!)
    join_static_objects(static_objs, f"Wagon_{vid}")
