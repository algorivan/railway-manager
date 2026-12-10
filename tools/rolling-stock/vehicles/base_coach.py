"""
Modular Indonesian Passenger & Service Coach Builder (V2):
Assembles any coach spec (K3 106, K3 80, K3 NG 72, K1 Gen 1/2/3, LX 22, M1, MP1, P)
at LOD0, LOD1, or LOD2 using generation-distinct bogies, doors, windows, roof equipment,
underframe hardware, and non-mirrored dual-side PBR liveries.
"""

from components.bogies import add_bogie
from components.couplers import add_coach_gangway, add_coupler_and_hoses
from components.doors import add_coach_doors
from components.mesh_utils import chamfered_body_shell, join_static_objects, link_obj
from components.roof_equipment import add_coach_roof_and_equipment
from components.underframe import add_coach_underframe
from components.wheelsets import RAIL_TOP_Z
from components.windows import add_coach_windows


def build_coach(spec, mats, lod_level=0):
    vid = spec["id"]
    overall_l = float(spec["lengthMeters"])
    body_l = float(spec["carbodyLengthMeters"])
    half_overall = overall_l / 2.0
    body_half_l = body_l / 2.0
    car_w = float(spec["widthMeters"])
    base_z = RAIL_TOP_Z + 1.15
    body_h = 2.26
    bogie_y = float(spec["bogiePivotOffsetMeters"])

    static_objs = []

    # 1. Underframe chassis + generation-specific equipment (air reservoirs, inverter, K3 AC fans, generator tank)
    add_coach_underframe(spec, body_l, car_w, mats, static_objs, lod_level=lod_level)

    # 2. Generation-distinct 2-axle passenger bogies (K5 classic vs K10 pneumatic modern) + single-mesh WheelSet_*
    add_bogie("FrontBogie", -bogie_y, spec["bogieStyle"], mats, static_objs, lod_level=lod_level)
    add_bogie("RearBogie", bogie_y, spec["bogieStyle"], mats, static_objs, lod_level=lod_level)

    # 3. Sculpted hard-surface carbody shell with subtle lower tumblehome & upper shoulder bevel
    link_obj(
        f"Body_{vid}",
        chamfered_body_shell(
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
        ),
        (0.0, 0.0, base_z),
        static_list=static_objs,
    )

    # 4. Standardized AAR couplers, air hoses, gangways & coupler_front / coupler_rear attachment empties
    for end_sign in (-1.0, 1.0):
        ep = "Front" if end_sign < 0 else "Rear"
        add_coupler_and_hoses(ep, end_sign, half_overall, mats, static_objs, lod_level=lod_level)
        add_coach_gangway(
            ep, end_sign, body_half_l, base_z, spec.get("gangwayStyle", "classic_rubber"), mats, static_objs, lod_level=lod_level
        )

    # 5. Generation-specific recessed doors (classic manual vs modern automatic sliding vs industrial)
    add_coach_doors(spec, body_half_l, car_w, base_z, mats, static_objs, lod_level=lod_level)

    # 6. Generation-specific recessed 3D windows & asymmetric service/generator louver bays
    add_coach_windows(spec, body_l, car_w, base_z, mats, static_objs, lod_level=lod_level)

    # 7. Arched Indonesian roof profile + generation-specific HVAC / ventilators / kitchen & generator exhaust
    add_coach_roof_and_equipment(spec, body_l, car_w, base_z, body_h, mats, static_objs, lod_level=lod_level)

    # Merge static body/frame/hardware into ONE clean draw-call-optimized mesh (WheelSet_* stay separate for rotation!)
    join_static_objects(static_objs, f"Carriage_{vid}")
