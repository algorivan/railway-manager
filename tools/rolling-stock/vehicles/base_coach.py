"""
Modular Indonesian Passenger & Service Coach Builder (Vol. 02 — V3 Editable Hierarchy):
Assembles any coach spec (K3 106, K1 Kaca Pesawat, K1 Kaca Lebar, K1 New Image 2016,
K3 Prem 2017, K1/K3 SS 2018, K3 NG V1, K1/K3 SSNG, LX 22, M1, M1 SSNG, MP3, P, P SSNG)
with:
  - True hollow carbody window cutouts (`hollow_coach_shell`) for Vol. 02 models
  - Modeled 3D interiors (`Interior_<ID>`) visible behind translucent tinted `Glass_<ID>`
  - Clean Blender collections (`01_Carbody` .. `10_Decals`) & toggleable GLB meshes!
"""

from components.bogies import add_bogie
from components.coach_trim import add_door_steps, add_side_lamps, add_side_skirts
from components.couplers import add_coach_gangway, add_coupler_and_hoses
from components.doors import add_coach_doors
from components.interior import add_coach_interior
from components.mesh_utils import (
    VehicleAssembly,
    bevel_box,
    chamfered_body_shell,
    hollow_coach_shell,
    is_ultra,
    link_obj,
)
from components.materials import has_interior
from components.passenger_doors import add_articulated_doors, add_service_doors, get_passenger_doors, get_service_doors
from components.roof_equipment import add_coach_roof_and_equipment
from components.ultra_detail import add_ultra_coach_detail
from components.ultra_fittings import add_roof_unit_detail, add_ultra_bogie_frames
from components.underframe import add_coach_underframe
from components.wheelsets import RAIL_TOP_Z
from components.windows import add_coach_windows, get_coach_window_openings


def build_coach(spec, mats, lod_level=0, keep_editable=False):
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
    asm.set_bogie_pivots(bogie_y)

    # 1. Underframe chassis + generation-specific underbody equipment
    add_coach_underframe(spec, body_l, car_w, mats, asm.bucket("underframe"), lod_level=lod_level)

    # 2. Generation-distinct 2-axle passenger bogies (K5 classic vs K10 modern) + WheelSet_*
    add_bogie("FrontBogie", -bogie_y, spec["bogieStyle"], mats, asm.bucket("bogie_front"), lod_level=lod_level)
    add_bogie("RearBogie", bogie_y, spec["bogieStyle"], mats, asm.bucket("bogie_rear"), lod_level=lod_level)

    # 3. Sculpted hard-surface carbody shell: TRUE hollow cutouts for Vol. 02 coaches on LOD0!
    left_open, right_open = get_coach_window_openings(spec, body_l)
    use_hollow = has_interior(spec) and lod_level == 0 and (len(left_open) > 0 or len(right_open) > 0)
    if use_hollow:
        shell_mesh = hollow_coach_shell(
            f"BodyM_{vid}",
            car_w,
            body_l,
            body_h,
            left_open,
            right_open,
            mat=mats["livery"],
        )
    else:
        shell_mesh = chamfered_body_shell(
            f"BodyM_{vid}",
            car_w,
            body_l,
            body_h,
            top_chamfer_x=0.10,
            top_chamfer_z=0.12,
            nose_slope_y=0.0,
            mat=mats["livery"],
            uv_y_bounds=(-body_half_l, body_half_l),
            uv_z_bounds=(0.0, body_h),
            y_offset=0.0,
            bottom_tuck_x=0.045,
        )
    shell = link_obj(f"BodyShell_{vid}", shell_mesh, (0.0, 0.0, base_z), static_list=asm.bucket("body"))
    articulated = add_articulated_doors(spec, asm, shell, body_half_l, car_w, base_z, body_h, mats, lod_level=lod_level)
    add_service_doors(spec, asm, shell, body_half_l, car_w, base_z, body_h, mats, lod_level=lod_level)
    add_side_skirts(spec, body_l, car_w, base_z, body_h, mats, asm.bucket("body"))
    if lod_level == 0:
        doors = get_passenger_doors(spec, body_half_l) or get_service_doors(spec, body_half_l)
        add_door_steps(doors, car_w, base_z, mats, asm.bucket("doors"))
        lamp_y = body_half_l - 1.76
        lamp_z = 2.02 if spec.get("doorStyle", "").startswith("modern_sliding") else 1.78
        add_side_lamps((-lamp_y, lamp_y), lamp_z, car_w, base_z, mats, asm.bucket("doors"))

    # 4. Modeled 3D Interior (seats, aisle, tables/warm lamps, genset blocks) visible through glass & when Roof hidden!
    if use_hollow:
        add_coach_interior(spec, body_l, car_w, base_z, mats, asm.bucket("interior"), lod_level=lod_level)

    # 5. Standardized AAR couplers, air hoses, gangways & coupler_front / coupler_rear attachment empties
    for end_sign, bkey, ep in ((-1.0, "coupler_front", "Front"), (1.0, "coupler_rear", "Rear")):
        add_coupler_and_hoses(ep, end_sign, half_overall, mats, asm.bucket(bkey), lod_level=lod_level)
        add_coach_gangway(
            ep, end_sign, body_half_l, base_z, spec.get("gangwayStyle", "classic_rubber"), mats, asm.bucket(bkey), lod_level=lod_level
        )
        # End red tail marker lamps on both ends A & B
        if lod_level <= 1:
            for mx in (-0.98, 0.98):
                link_obj(
                    f"EndMarker_{ep}_{int(mx * 100)}",
                    bevel_box(f"EndMkM_{ep}_{int(mx * 100)}", 0.14, 0.06, 0.14, mats["marker_red"], 0.01 if is_ultra() else 0.0),
                    (mx, end_sign * (body_half_l + 0.02), base_z + 0.56),
                    static_list=asm.bucket("decals"),
                )

    # 6. Generation-specific doors (classic manual, yellow step, sliding, center double service)
    add_coach_doors(spec, body_half_l, car_w, base_z, mats, asm.bucket("doors"), lod_level=lod_level, glass_bucket=asm.bucket("glass"), articulated=articulated)

    # 7. Recessed hollow-frame 3D windows + translucent Glass + industrial louver bays
    add_coach_windows(
        spec, body_l, car_w, base_z, mats, asm.bucket("body"),
        lod_level=lod_level, glass_bucket=asm.bucket("glass"), decal_bucket=asm.bucket("decals"),
    )

    # 8. Arched Indonesian roof + HVAC / fans / exhausts / roof piping
    add_coach_roof_and_equipment(spec, body_l, car_w, base_z, body_h, mats, asm.bucket("roof"), lod_level=lod_level)

    # 9. Clean unbranded side code plate decals (left & right lower sill)
    if lod_level <= 1:
        plate_m = bevel_box("SideCodePlateM", 0.024, 1.35, 0.14, mats["underframe"], 0.0)
        for side in (-1.0, 1.0):
            link_obj(f"SideCodePlate_{int(side)}", plate_m, (side * (car_w / 2.0 + 0.008), -0.4, base_z + 0.14), static_list=asm.bucket("decals"))

    if is_ultra():
        add_ultra_coach_detail(spec, asm, body_l, car_w, base_z, body_h, mats)
        add_roof_unit_detail(asm, mats)
        add_ultra_bogie_frames(asm, bogie_y, mats, (-0.82, 0.82), is_loco=False)

    if keep_editable:
        asm.move_all_to_collections()
        return asm
    return asm.join_by_category(lod_level=lod_level)
