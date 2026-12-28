"""
Standardized AAR Knuckle Couplers, Air-Brake Hoses, Gangway Bellows & Attachment Empties.
"""

from .coach_trim import add_gangway
from .mesh_utils import add_attachment_empty, bevel_box, cyl_mesh, link_obj
from .wheelsets import RAIL_TOP_Z

COUPLER_HEIGHT_Z = RAIL_TOP_Z + 0.78  # Standardized Indonesian coupler centerline (~1.09m above ground, 0.78m above railhead)


def add_coupler_and_hoses(prefix, end_sign, half_len, mats, static_objs, lod_level=0, parent=None):
    """Mounts standardized AAR knuckle coupler, draft pocket, air hoses & Empty anchor."""
    attach_name = "coupler_front" if end_sign < 0 else "coupler_rear"
    coupler_y = end_sign * (half_len + 0.18)
    add_attachment_empty(attach_name, (0.0, coupler_y, COUPLER_HEIGHT_Z), parent=parent)

    # Draft gear pocket + coupler shank + AAR knuckle head
    link_obj(
        f"{prefix}_Shank",
        bevel_box(f"{prefix}_ShankM", 0.20, 0.44, 0.18, mats["underframe"], 0.015 if lod_level == 0 else 0.0),
        (0.0, end_sign * (half_len - 0.02), COUPLER_HEIGHT_Z),
        static_list=static_objs,
    )
    link_obj(
        f"{prefix}_Knuckle",
        bevel_box(f"{prefix}_KnuckM", 0.34, 0.24, 0.28, mats["underframe"], 0.025 if lod_level == 0 else 0.0),
        (0.0, coupler_y, COUPLER_HEIGHT_Z),
        static_list=static_objs,
    )

    # Twin air-brake rubber hoses + safety chains on LOD0
    if lod_level == 0:
        hose_m = cyl_mesh(f"{prefix}_HoseM", 0.026, 0.42, mats["rubber"], 6, "Z")
        for hx in (-0.36, 0.36):
            link_obj(
                f"{prefix}_AirHose_{int(hx * 100)}",
                hose_m,
                (hx, end_sign * (half_len - 0.02), COUPLER_HEIGHT_Z - 0.24),
                rot=(end_sign * 0.22, 0.0, 0.0),
                static_list=static_objs,
            )


def add_coach_gangway(prefix, end_sign, body_half_l, base_z, gangway_style, mats, static_objs, lod_level=0):
    """Accordion gangway bellows; the game stretches a matching piece between two coupled coaches."""
    add_gangway(prefix, end_sign, body_half_l, base_z, gangway_style, mats, static_objs, lod_level)
