"""Vehicle builder dispatch registry for all Indonesian rolling stock models (locos, coaches, freight wagons)."""

from .base_coach import build_coach
from .freight_wagons import build_freight_wagon
from .locomotives import build_locomotive


def build_vehicle(spec, mats, lod_level=0):
    if spec["kind"] == "loco":
        build_locomotive(spec, mats, lod_level=lod_level)
    elif spec["kind"] == "wagon":
        build_freight_wagon(spec, mats, lod_level=lod_level)
    else:
        build_coach(spec, mats, lod_level=lod_level)
