"""Vehicle builder dispatch registry for all 20 Indonesian rolling stock models (including KRL EMU)."""

from .base_coach import build_coach
from .emu_commuter import build_emu_commuter
from .locomotives import build_locomotive


def build_vehicle(spec, mats, lod_level=0):
    if spec.get("emuStyle"):
        build_emu_commuter(spec, mats, lod_level=lod_level)
    elif spec["kind"] == "loco":
        build_locomotive(spec, mats, lod_level=lod_level)
    else:
        build_coach(spec, mats, lod_level=lod_level)
