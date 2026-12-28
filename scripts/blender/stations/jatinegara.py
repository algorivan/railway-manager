"""
Jatinegara: the white Dutch house at the street and the large modern hall across all tracks.

The plan follows OpenStreetMap; shapes follow photographs on Wikimedia Commons, used as reference
only. Heights are estimates and logos are left out. The hall stands on its outer walls here; the
game adds piers and stairs on every platform, so that they follow the track layout.

Usage: blender --background --python scripts/blender/stations/jatinegara.py -- [--samples 64]
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from building_shapes import (  # noqa: E402
    arch, back_wall, bands, cylinder, disc, front_wall, glazed_front, hip_roof, left_wall, posts,
    right_wall, sheet_roof, spread, steps_between, walls,
)
from station_kit import run_station  # noqa: E402

DEPTH = 10.3  # of the old house
STYLE = {"frame": "WhiteFrame", "glass": "DarkWindow", "reveal": 0.25}

# Hall: v runs from the back of the old house across the tracks
HALL_U = 34.0
HALL_DEPTH = 51.5
UNDERSIDE, FLOOR = 7.5, 8.7


def old_house(m):
    half, eave, ridge = 7.6, 7.4, 14.6
    slots = [(u - 0.42, u + 0.42, 0.1 if abs(u) < 2.5 else 1.0, 5.2, 1, 5) for u in [-5.6 + 1.4 * i for i in range(9)]]
    walls(m, "WhiteWall", -half, half, -1.0, DEPTH, 0.0, eave, slots, spread(-half, half, 4, 1.8, 0.1, 3.4, 2, 3),
          spread(0.0, DEPTH, 3, 1.0, 1.0, 5.0, 1, 5), spread(0.0, DEPTH, 3, 1.0, 1.0, 5.0, 1, 5), **STYLE)
    for a, b, z0, z1, *_ in slots:
        for u0, u1 in ((a - 0.2, a), (b, b + 0.2)):
            m.box("RedBrick", u0, u1, -1.08, -1.0, z0, z1, skip="YzZ")
        m.box("RedBrick", a - 0.2, b + 0.2, -1.1, -1.0, z1, z1 + 0.22, skip="Y")
    bands(m, "RedBrick", -half, half, -1.0, DEPTH, 0.0, 0.9, 0.08, "b")
    m.text("SignRed", "STASIUN JATINEGARA", 0.82, (0.0, -1.1, 6.15), 0.12, facing="-Y")
    hip_roof(m, "BrownTile", -half, half, -1.0, DEPTH, eave, ridge, over=1.3, trim="WhiteFrame", ridge_mat="TileRidge", courses=16, steep=1.0)
    # Small dormer with a round window, and the lantern on the ridge
    m.poly("WhiteWall", [(-1.7, -0.9, 8.9), (1.7, -0.9, 8.9), (0.0, -0.9, 10.9)])
    for side in (-1, 1):
        quad = [(side * 2.0, -1.2, 8.7), (0.0, -1.2, 11.1), (0.0, 2.4, 11.1), (side * 2.0, 1.0, 8.7)]
        m.poly("BrownTile", quad if side < 0 else quad[::-1])
        m.beam("WhiteFrame", (side * 2.0, -1.22, 8.66), (0.0, -1.22, 11.06), 0.1, 0.22)
    disc(m, "WhiteFrame", 0.0, -0.94, 9.6, 0.52)
    disc(m, "DarkWindow", 0.0, -0.98, 9.6, 0.38)
    c = (DEPTH - 1.0) / 2
    m.box("WhiteWall", -0.7, 0.7, c - 0.7, c + 0.7, ridge - 0.7, ridge + 0.8, skip="z")
    m.box("DarkWindow", -0.72, 0.72, c - 0.45, c + 0.45, ridge, ridge + 0.6, skip="yYzZ")
    hip_roof(m, "BrownTile", -0.7, 0.7, c - 0.7, c + 0.7, ridge + 0.8, ridge + 2.3, over=0.3, trim="WhiteFrame")
    cylinder(m, "TileRidge", 0.0, c, ridge + 2.2, ridge + 3.6, 0.09, 0.02, 6, cap=False)

    # Canopy before the entrance
    m.box("WhiteFrame", -8.6, 8.6, -5.2, -1.0, 4.0, 4.3)
    m.box("RedBrick", -8.7, 8.7, -5.3, -5.2, 3.95, 4.35)
    posts(m, "WhiteWall", (-7.8, -2.8, 2.8, 7.8), -4.7, 0.0, 4.0, 0.34)
    m.box("LampGlow", -6.0, 6.0, -3.1, -2.9, 3.94, 4.0, skip="Z")
    for u0, u1, count in ((-25.0, -7.6, 4), (7.6, 34.0, 6)):
        house_wing(m, u0, u1, count)


def house_wing(m, u0, u1, count):
    v0, eave = 0.6, 4.9
    step = (u1 - u0) / count
    middles = [u0 + step * (i + 0.5) for i in range(count)]
    half, spring, rise = 1.15, 2.6, 1.15
    front_wall(m, "WhiteWall", u0, u1, v0, 0.0, eave, [(u - half, u + half, 0.8, spring + rise, 0, 0) for u in middles], reveal=0.4)
    front_wall(m, "WhiteWall", u0, u1, v0 + 0.4, 0.8, spring + rise + 0.05,
               [(u - half + 0.05, u + half - 0.05, 0.85, spring + rise - 0.05, 3, 4) for u in middles], **{**STYLE, "reveal": 0.1})
    for u in middles:
        arch(m, "WhiteWall", u, half, spring, rise, v0, 0.4, ring="RedBrick", ring_width=0.24, segments=10)
        m.box("RedBrick", u - half - 0.15, u + half + 0.15, v0 - 0.14, v0, 0.66, 0.82, skip="Y")
    back_wall(m, "WhiteWall", u0, u1, DEPTH, 0.0, eave, spread(u0, u1, count, 1.8, 0.1, 3.3, 2, 3), **STYLE)
    ends = spread(v0, DEPTH, 3, 1.2, 1.0, 3.6, 2, 3)
    if u0 < 0:
        left_wall(m, "WhiteWall", u0, v0, DEPTH, 0.0, eave, ends, **STYLE)
    else:
        right_wall(m, "WhiteWall", u1, v0, DEPTH, 0.0, eave, ends, **STYLE)
    bands(m, "RedBrick", u0, u1, v0, DEPTH, 0.0, 0.6, 0.06, "br" if u0 < 0 else "bl")
    hip_roof(m, "BrownTile", u0, u1, v0, DEPTH, eave, 9.0, over=0.9, trim="WhiteFrame", ridge_mat="TileRidge", courses=10)


def roof_z(u):
    """Sweeping line of the hall roof: a crest left of the middle and a long slope to the right."""
    crest = -10.0
    if u < crest:
        t = (crest - u) / (crest + HALL_U + 3)
        return 25.5 - 5.0 * t**1.7
    t = (u - crest) / (HALL_U + 3 - crest)
    return 25.5 - 8.6 * (0.5 - 0.5 * math.cos(math.pi * min(1.0, t))) - 0.5 * t


def hall(m):
    v0, v1 = 0.4, HALL_DEPTH
    m.box("Concrete", -HALL_U - 1.0, HALL_U + 1.0, v0 - 1.2, v1 + 1.0, UNDERSIDE, FLOOR)
    for u in steps_between(-HALL_U + 1, HALL_U - 1, 8.25):
        m.box("Concrete", u - 0.3, u + 0.3, v0, v1, UNDERSIDE - 0.35, UNDERSIDE, skip="yYZ")
        for v in (v0 + 0.2, v1 - 0.4):
            m.box("Concrete", u - 0.4, u + 0.4, v - 0.35, v + 0.35, 0.0, UNDERSIDE, skip="zZ")
    # Glass front with light lines, louvres under the roof and an open deck in front of it
    count = 28
    us = [-HALL_U + 1 + (2 * HALL_U - 2) * i / count for i in range(count + 1)]
    line = [(u, roof_z(u) - 2.0) for u in us]
    rails = [FLOOR + 1.9 * k for k in range(1, 8)]
    glazed_front(m, "HallGlass", "SteelBar", line, v0 + 1.4, FLOOR, rails)
    glazed_front(m, "HallGlass", "SteelBar", line, v1 - 1.0, FLOOR, rails[::2], facing=1)
    for v in (v0 + 1.4, v1 - 1.0):
        for (ua, za), (ub, zb) in zip(line, line[1:]):
            for k in range(3):
                m.beam("Louvre", (ua, v, za + 0.35 + 0.6 * k), (ub, v, zb + 0.35 + 0.6 * k), 0.3, 0.36)
    for z in rails[1::2]:
        for (ua, za), (ub, zb) in zip(line, line[1:]):
            if z < min(za, zb):
                m.box("LampGlow", ua, ub, v0 + 1.2, v0 + 1.28, z - 0.05, z + 0.05, skip="Y")
    for u, side in ((-HALL_U + 1, -1), (HALL_U - 1, 1)):
        top = roof_z(u) - 0.3
        openings = spread(v0 + 2, v1 - 2, 9, 4.2, FLOOR + 1.0, top - 1.6, 3, 4)
        (left_wall if side < 0 else right_wall)(m, "PanelGrey", u, v0 + 1.4, v1 - 1.0, FLOOR, top, openings, frame="SteelBar", glass="HallGlass", reveal=0.2)
    roof_us = [-HALL_U - 3 + (2 * HALL_U + 6) * i / 36 for i in range(37)]
    sheet_roof(m, "RoofMetal", "RoofCeiling", [(u, roof_z(u)) for u in roof_us], v0 - 3.4, v1 + 2.4, 0.5, edge="RoofEdge")
    for v in steps_between(v0 - 3.0, v1 + 2.0, 3.6):
        for a, b in zip(roof_us[::2], roof_us[2::2]):
            m.beam("RoofSeam", (a, v, roof_z(a) + 0.03), (b, v, roof_z(b) + 0.03), 0.1, 0.08)
    # Balustrade along the open deck
    for v in (v0 - 1.1, v1 + 0.9):
        m.box("ClearPane", -HALL_U, HALL_U, v - 0.02, v + 0.02, FLOOR, FLOOR + 1.0, skip="xXzZ")
        m.box("SteelBar", -HALL_U, HALL_U, v - 0.05, v + 0.05, FLOOR + 1.0, FLOOR + 1.08)
        posts(m, "SteelBar", steps_between(-HALL_U, HALL_U, 3.1), v, FLOOR, FLOOR + 1.0, 0.07)
    m.box("PanelGrey", 8.0, 31.0, v0 + 1.0, v0 + 1.3, 13.6, 15.6)
    m.text("SignRed", "STASIUN JATINEGARA", 1.35, (19.5, v0 + 0.98, 14.1), 0.2, facing="-Y")


def glass_block(m):
    """Square dark block with the lifts at the left end of the hall."""
    u0, u1, v0, v1, top = -47.0, -35.0, -4.0, 14.0, 18.5
    grid = spread(u0 + 0.5, u1 - 0.5, 3, 3.3, 0.4, top - 1.2, 3, 9)
    ends = spread(v0 + 0.5, v1 - 0.5, 5, 3.0, 0.4, top - 1.2, 2, 9)
    walls(m, "PanelGrey", u0, u1, v0, v1, 0.0, top, grid, grid, ends, ends, frame="SteelBar", glass="HallGlass", reveal=0.12)
    m.poly("RoofMetal", [(u0, v0, top), (u1, v0, top), (u1, v1, top), (u0, v1, top)])
    bands(m, "PanelGrey", u0, u1, v0, v1, top - 0.9, top + 0.8, 0.2)
    m.box("PanelGrey", u1, -HALL_U, 1.0, 9.0, FLOOR - 0.4, FLOOR + 4.2, skip="xX")


def model(m):
    m.material("WhiteWall", "#f3f1ea", 0.85)
    m.material("WhiteFrame", "#fbfaf5", 0.65)
    m.material("RedBrick", "#9e4230", 0.85)
    m.material("BrownTile", "#7c4434", 0.85)
    m.material("TileRidge", "#6f3a2a", 0.85)
    m.material("SignRed", "#8e1f1f", 0.5)
    m.material("DarkWindow", "#2c353a", 0.2, 0.3)
    m.material("LampGlow", "#fff4d6", 0.5)
    m.material("Concrete", "#b9bab6", 0.88)
    m.material("PanelGrey", "#9aa1a6", 0.55, 0.2)
    m.material("HallGlass", "#2f4450", 0.12, 0.4)
    m.material("ClearPane", "#b9d3da", 0.15, 0.1, double_sided=True)
    m.material("SteelBar", "#5c666d", 0.45, 0.4)
    m.material("Louvre", "#c3c9cc", 0.5, 0.2)
    m.material("RoofMetal", "#a4acb1", 0.45, 0.35)
    m.material("RoofSeam", "#8d959a", 0.45, 0.35)
    m.material("RoofEdge", "#dfe3e5", 0.5, 0.2)
    m.material("RoofCeiling", "#d3d5d3", 0.8)
    with m.placed(-9.6 - DEPTH, 0.0, "-X"):
        old_house(m)
    with m.placed(-9.4, 0.0, "-X"):
        hall(m)
    with m.placed(-25.0, 0.0, "-X"):
        glass_block(m)


if __name__ == "__main__":
    run_station("jatinegara", model)
