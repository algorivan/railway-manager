"""
Diesel locomotives: CC206 has its own builder, the other five share `loco_hood.py`.

Parts are grouped by `VehicleAssembly` into toggleable Blender collections and GLB meshes:
  `Body`, `Roof`, `Glass`, `Interior`, `Doors`, `Underframe`, `Bogie_Front`, `Bogie_Rear`,
  `WheelSet_*`, `Coupler_Front`, `Coupler_Rear`, `Decal`.
"""

from vehicles.loco_cc206 import LocoBuilder
from vehicles.loco_hood import HoodLocoBuilder


def build_locomotive(spec, mats, lod_level=0, keep_editable=False):
    builder = (LocoBuilder if spec["id"] == "CC206" else HoodLocoBuilder)(spec, mats, lod_level)
    builder.build()
    if keep_editable:
        builder.asm.move_all_to_collections()
        return builder.asm
    return builder.asm.join_by_category(lod_level=lod_level)
