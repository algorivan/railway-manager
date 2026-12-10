"""Vehicle builder dispatch registry for all 14 Indonesian rolling stock models."""

from .base_coach import build_coach
from .locomotives import build_locomotive


def build_vehicle(spec, mats, lod_level=0):
    if spec["kind"] == "loco":
        build_locomotive(spec, mats, lod_level=lod_level)
    else:
        build_coach(spec, mats, lod_level=lod_level)
