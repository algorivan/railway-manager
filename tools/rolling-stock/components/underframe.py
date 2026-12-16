"""
Mechanical Underframe Equipment Library:
  - Passenger coaches: compressed-air reservoirs, battery box, static inverter rack, water tank
  - K3 106 classic   : 3 iconic underframe silver split-AC condenser fan housings!
  - MP3, P & P SSNG  : heavy belly diesel fuel tank + generator transformer housing
  - NR & KRD Rescue  : underbody hydraulic jack storage & diesel drive tank
"""

from .mesh_utils import bevel_box, cyl_mesh, link_obj
from .wheelsets import RAIL_TOP_Z


def add_coach_underframe(spec, body_len, car_w, mats, static_objs, lod_level=0):
    vid = spec["id"]
    uf_z = RAIL_TOP_Z + 1.00

    link_obj(
        "Underframe",
        bevel_box("UnderframeM", car_w - 0.08, body_len + 0.14, 0.30, mats["underframe"], 0.025 if lod_level == 0 else 0.0),
        (0.0, 0.0, uf_z),
        static_list=static_objs,
    )

    if lod_level == 2:
        link_obj(
            "UF_Mass",
            bevel_box("UFMassM", 1.85, 6.8, 0.44, mats["underframe"], 0.0),
            (0.0, 0.0, RAIL_TOP_Z + 0.62),
            static_list=static_objs,
        )
        return

    bvl = 0.025 if lod_level == 0 else 0.0
    if vid == "K3_STD":
        link_obj(
            "K3_BatteryBox",
            bevel_box("K3BatM", 1.85, 3.6, 0.48, mats["underframe"], bvl),
            (0.0, -2.5, RAIL_TOP_Z + 0.62),
            static_list=static_objs,
        )
        ac_box = bevel_box("K3UFACM", 2.04, 1.08, 0.56, mats["mech_steel"], bvl)
        fan_m = cyl_mesh("K3UFFanM", 0.21, 0.07, mats["grille"], 10 if lod_level == 0 else 6, "X")
        for idx, ay in enumerate((0.8, 2.35, 3.90)):
            link_obj(f"K3_UFAC_{idx}", ac_box, (0.0, ay, RAIL_TOP_Z + 0.60), static_list=static_objs)
            if lod_level == 0:
                for side in (-1.0, 1.0):
                    link_obj(f"K3_Fan_{idx}_{int(side)}", fan_m, (side * 1.03, ay, RAIL_TOP_Z + 0.60), static_list=static_objs)
    elif vid in ("P_POWER", "P_SSNG", "MP_DINING_POWER"):
        link_obj(
            "GenFuelTank",
            bevel_box("GenFuelM", 2.10, 5.6, 0.56, mats["underframe"], 0.03),
            (0.0, 1.2, RAIL_TOP_Z + 0.58),
            static_list=static_objs,
        )
        link_obj(
            "GenSwitchgear",
            bevel_box("GenSwM", 1.86, 2.4, 0.46, mats["mech_steel"], 0.02),
            (0.0, -3.2, RAIL_TOP_Z + 0.63),
            static_list=static_objs,
        )
    elif vid in ("NR_RESCUE", "KRD_PENOLONG"):
        link_obj(
            "RescueEquipBox",
            bevel_box("ResEqBM", 1.98, 4.4, 0.50, mats["underframe"], 0.025),
            (0.0, -0.6, RAIL_TOP_Z + 0.61),
            static_list=static_objs,
        )
        link_obj(
            "RescueDieselTank",
            bevel_box("ResTankM", 1.90, 2.6, 0.48, mats["mech_steel"], 0.02),
            (0.0, 3.2, RAIL_TOP_Z + 0.62),
            static_list=static_objs,
        )
    elif spec.get("emuStyle"):
        is_motor = spec["emuStyle"].endswith("_motor")
        link_obj(
            "KRL_VVVFBox",
            bevel_box("KrlVvvfM", 2.02, 4.4 if is_motor else 3.2, 0.52, mats["underframe"], 0.025),
            (0.0, -0.6, RAIL_TOP_Z + 0.60),
            static_list=static_objs,
        )
        link_obj(
            "KRL_SIVComp",
            bevel_box("KrlSivM", 1.88, 2.6, 0.46, mats["mech_steel"], 0.02),
            (0.0, 3.2, RAIL_TOP_Z + 0.62),
            static_list=static_objs,
        )
        if lod_level == 0:
            tank_m = cyl_mesh("KrlAirTankM", 0.18, 1.75, mats["mech_steel"], 10, "Y")
            for sx in (-0.72, 0.72):
                link_obj(f"KrlAirRes_{int(sx * 100)}", tank_m, (sx, -3.9, RAIL_TOP_Z + 0.64), static_list=static_objs)
    else:
        link_obj(
            "InverterRack",
            bevel_box("InvRackM", 1.94, 4.2, 0.48, mats["underframe"], 0.025),
            (0.0, -0.8, RAIL_TOP_Z + 0.62),
            static_list=static_objs,
        )
        link_obj(
            "BatteryCab",
            bevel_box("BatCabM", 1.80, 2.1, 0.44, mats["underframe"], 0.02),
            (0.0, 2.9, RAIL_TOP_Z + 0.64),
            static_list=static_objs,
        )
        if lod_level == 0:
            tank_m = cyl_mesh("AirTankM", 0.19, 1.85, mats["mech_steel"], 10, "Y")
            for sx in (-0.68, 0.68):
                link_obj(f"AirRes_{int(sx * 100)}", tank_m, (sx, -4.1, RAIL_TOP_Z + 0.66), static_list=static_objs)
