"""Vehicle builder dispatch registry for all 25 Indonesian rolling stock models (locos, coaches, freight wagons, KRL EMU)."""

from .base_coach import build_coach
from .emu_commuter import build_emu_commuter
from .freight_wagons import build_freight_wagon
from .locomotives import build_locomotive


def build_vehicle(spec, mats, lod_level=0):
    if spec.get("emuStyle"):
        build_emu_commuter(spec, mats, lod_level=lod_level)
    elif spec["kind"] == "loco":
        build_locomotive(spec, mats, lod_level=lod_level)
    elif spec["kind"] == "wagon":
        build_freight_wagon(spec, mats, lod_level=lod_level)
    else:
        build_coach(spec, mats, lod_level=lod_level)
