"""
Tangerang: low cream building under a wide flat-pitched roof, with a red pagoda-like tower.

The plan follows OpenStreetMap; shapes follow photographs on Wikimedia Commons, used as reference
only. Few photographs show the street side, so the wings and all heights are estimates. Logos are
left out.

Usage: blender --background --python scripts/blender/stations/tangerang.py -- [--samples 64]
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from building_shapes import (  # noqa: E402
    bands, cylinder, dome, flag_pole, gable_roof, hip_roof, posts, potted_tree, sheet_roof, spread,
    steps_between, walls,
)
from station_kit import run_station  # noqa: E402

DEPTH = 13.6
HALF = 29.0
STYLE = {"frame": "WhiteFrame", "glass": "HallWindow", "reveal": 0.2}


def station_house(m):
    eave = 4.6
    front = spread(-HALF, HALF, 13, 3.1, 0.1, 3.5, 3, 2)
    front = [(a, b, 0.1 if i in (4, 5, 6, 7, 8) else 1.0, z1, c, r) for i, (a, b, _, z1, c, r) in enumerate(front)]
    walls(m, "CreamWall", -HALF, HALF, 3.4, DEPTH, 0.0, eave, front, spread(-HALF, HALF, 13, 3.0, 0.1, 3.4, 3, 2),
          spread(3.8, DEPTH, 3, 1.9, 1.0, 3.4, 2, 2), spread(3.8, DEPTH, 3, 1.9, 1.0, 3.4, 2, 2), **STYLE)
    bands(m, "RedOrange", -HALF, HALF, 3.4, DEPTH, 0.0, 0.5, 0.06)
    bands(m, "RedOrange", -HALF, HALF, 3.4, DEPTH, 3.75, 3.95, 0.05)
    # Wide low roof on slim posts
    gable_roof(m, "PaleRoof", -HALF, HALF, 0.0, DEPTH, eave + 0.45, 7.2, over_eave=1.6, over_end=2.2, wall="CreamWall", trim="WhiteFrame")
    slope = (7.2 - eave - 0.45) / (DEPTH / 2)
    for u in steps_between(-HALF - 2.0, HALF + 2.0, 1.55):
        for v in (-1.6, DEPTH + 1.6):
            m.beam("RoofSeam", (u, v, eave + 0.48 - slope * 1.6), (u, DEPTH / 2, 7.23), 0.07, 0.06)
    m.box("Soffit", -HALF - 1.0, HALF + 1.0, -0.6, 3.4, eave - 0.02, eave + 0.08, skip="Z")
    posts(m, "WhiteFrame", steps_between(-HALF, HALF, 4.46), -0.4, 0.0, eave + 0.1, 0.22)
    for u in steps_between(-24.0, 24.0, 8.0):
        m.box("LampGlow", u - 1.2, u + 1.2, 1.3, 1.6, eave - 0.08, eave - 0.02, skip="Z")
    # Letters standing on the roof edge
    m.text("RedOrange", "STASIUN TANGERANG", 1.75, (0.0, -0.9, 5.15), 0.24, facing="-Y")
    m.box("Steel", -12.6, 12.6, -0.8, -0.66, 5.3, 5.4)
    m.box("Steel", -12.6, 12.6, -0.8, -0.66, 6.1, 6.2)
    posts(m, "Steel", steps_between(-12.4, 12.4, 3.1), -0.7, 4.5, 6.3, 0.1)


def pagoda_tower(m, u, v):
    """Slim two-tier tower with red roofs and a ball finial."""
    h = 1.9
    m.box("StoneGrey", u - h - 0.4, u + h + 0.4, v - h - 0.4, v + h + 0.4, 0.0, 0.5, skip="z")
    openings = [(u - 0.9, u + 0.9, 0.6, 3.4, 2, 3)]
    sides = [(v - 0.9, v + 0.9, 0.6, 3.4, 2, 3)]
    walls(m, "CreamWall", u - h, u + h, v - h, v + h, 0.5, 5.4, openings, openings, sides, sides, **STYLE)
    for du in (-h, h):
        for dv in (-h, h):
            m.box("RedOrange", u + du - 0.2, u + du + 0.2, v + dv - 0.2, v + dv + 0.2, 0.5, 5.4, skip="zZ")
    hip_roof(m, "RedRoof", u - h, u + h, v - h, v + h, 5.4, 7.0, over=1.1, trim="WhiteFrame", ridge_mat="RedOrange", courses=5, steep=0.95)
    r = 1.05
    windows = [(u - 0.65, u + 0.65, 7.1, 8.2, 2, 1)]
    walls(m, "CreamWall", u - r, u + r, v - r, v + r, 6.2, 8.5, windows, windows, [(v - 0.65, v + 0.65, 7.1, 8.2, 2, 1)], [(v - 0.65, v + 0.65, 7.1, 8.2, 2, 1)], **STYLE)
    hip_roof(m, "RedRoof", u - r, u + r, v - r, v + r, 8.5, 10.2, over=0.9, trim="WhiteFrame", ridge_mat="RedOrange", courses=4)
    # Upturned corners
    for size, z in ((h + 1.1, 5.4), (r + 0.9, 8.5)):
        for du in (-1, 1):
            for dv in (-1, 1):
                m.beam("RedOrange", (u + du * (size - 0.5), v + dv * (size - 0.5), z + 0.12), (u + du * (size + 0.45), v + dv * (size + 0.45), z + 0.6), 0.16, 0.16)
    cylinder(m, "RedOrange", u, v, 10.1, 10.9, 0.09, 0.06, 8, cap=False)
    dome(m, "GoldBall", u, v, 11.1, 0.3, 0.3, 10, 4)
    cylinder(m, "GoldBall", u, v, 10.85, 11.1, 0.12, 0.3, 10, cap=False)


def gate(m, c, v):
    """Red canopy on two posts over the way to the entrance."""
    half = 6.0
    line = [(c - half + 2 * half * i / 14, 5.1 + 0.9 * ((i - 7) / 7) ** 2) for i in range(15)]
    sheet_roof(m, "RedRoof", "Soffit", line, v - 1.9, v + 1.9, 0.32, edge="RedOrange")
    for u in (c - 4.0, c + 4.0):
        cylinder(m, "StoneGrey", u, v, 0.0, 0.6, 0.55, 0.45, 14)
        cylinder(m, "RedOrange", u, v, 0.6, 5.05, 0.24, 0.24, 14, cap=False)
        for side in (-1, 1):
            m.beam("RedOrange", (u, v, 4.1), (u, v + side * 1.7, 5.0), 0.14, 0.18)
    m.beam("RedOrange", (c - half, v, 5.35), (c + half, v, 5.35), 0.2, 0.1)


def model(m):
    m.material("CreamWall", "#f0e8d6", 0.86)
    m.material("WhiteFrame", "#fafaf6", 0.68)
    m.material("Soffit", "#e9e7e0", 0.86)
    m.material("PaleRoof", "#c9cecf", 0.5, 0.25)
    m.material("RoofSeam", "#adb4b6", 0.5, 0.25)
    m.material("RedOrange", "#cf4a24", 0.6)
    m.material("RedRoof", "#b33d22", 0.75)
    m.material("GoldBall", "#d9a63a", 0.35, 0.6)
    m.material("StoneGrey", "#8d8e8b", 0.92)
    m.material("HallWindow", "#3d484c", 0.2, 0.25)
    m.material("LampGlow", "#fff4d6", 0.5)
    m.material("Steel", "#68747b", 0.5, 0.35)
    m.material("Leaves", "#3d7a3a", 0.9)
    m.material("Trunk", "#6b5440", 0.9)
    m.material("FlagRed", "#d3262b", 0.7)
    with m.placed(-8.8 - DEPTH, 0.0, "-X"):
        station_house(m)
        pagoda_tower(m, 19.5, -7.0)
        gate(m, -18.0, -8.0)
        flag_pole(m, "Steel", 8.0, -9.0, 0.0, 10.0, "FlagRed", "WhiteFrame")
        for u in (-27.5, -9.0, 12.5, 27.0):
            potted_tree(m, "StoneGrey", "Leaves", "Trunk", u, -4.6, 2.6)


if __name__ == "__main__":
    run_station("tangerang", model)
