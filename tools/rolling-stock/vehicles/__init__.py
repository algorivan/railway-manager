"""Vehicle builder dispatch registry for all Indonesian rolling stock models (locos, coaches, rescue/maintenance, freight, KRL EMU)."""

from .base_coach import build_coach
from .emu_commuter import build_emu_commuter
from .freight_wagons import build_freight_wagon
from .locomotives import build_locomotive
from .maintenance_rescue import build_maintenance_rescue_vehicle


def build_vehicle(spec, mats, lod_level=0, keep_editable=False):
    if spec.get("emuStyle"):
        return build_emu_commuter(spec, mats, lod_level=lod_level)
    if spec["kind"] == "special":
        return build_maintenance_rescue_vehicle(spec, mats, lod_level=lod_level, keep_editable=keep_editable)
    if spec["kind"] == "loco":
        return build_locomotive(spec, mats, lod_level=lod_level, keep_editable=keep_editable)
    if spec["kind"] == "wagon":
        return build_freight_wagon(spec, mats, lod_level=lod_level)
    return build_coach(spec, mats, lod_level=lod_level, keep_editable=keep_editable)
