"""
Cilacap: long white post-war building behind tall pillars, with a square clock tower at one end.

The plan follows OpenStreetMap; shapes follow photographs on Wikimedia Commons, used as reference
only. Heights and the platform hall are estimates and logos are left out.

Usage: blender --background --python scripts/blender/stations/cilacap.py -- [--samples 64]
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from building_shapes import (  # noqa: E402
    back_wall, bands, cylinder, dome, flag_pole, flat_roof, front_wall, left_wall, platform_shed,
    posts, right_wall, round_clock, sheet_roof, spread, steps_between, walls,
)
from station_kit import run_station  # noqa: E402

DEPTH = 11.0
LEFT, RIGHT = -26.0, 34.5  # pillared block; the tower stands left of it
ENTRY = (-9.0, 11.0)
STYLE = {"frame": "BrownFrame", "glass": "DarkWindow", "reveal": 0.2}
DOORS = {**STYLE, "glass": "HallWindow"}


def pillared_block(m):
    top = 9.2
    bays = 14
    step = (RIGHT - LEFT) / bays
    openings = []
    for i in range(bays):
        u = LEFT + step * (i + 0.5)
        if ENTRY[0] < u < ENTRY[1]:
            openings.append((u - 1.25, u + 1.25, 5.2, 8.0, 3, 3))
        else:
            openings += [(u - 1.2, u - 0.15, 1.0, 7.9, 1, 7), (u + 0.15, u + 1.2, 1.0, 7.9, 1, 7)]
    front_wall(m, "WhiteWall", LEFT, RIGHT, 1.6, 0.0, top, openings, **STYLE)
    back_wall(m, "WhiteWall", LEFT, RIGHT, DEPTH, 0.0, top, spread(LEFT, RIGHT, bays, 2.4, 0.1, 3.5, 2, 3) + spread(LEFT, RIGHT, bays, 2.4, 7.2 - 1.0, 8.2, 3, 1), **DOORS)
    left_wall(m, "WhiteWall", LEFT, 1.6, DEPTH, 0.0, top)
    right_wall(m, "WhiteWall", RIGHT, 1.6, DEPTH, 0.0, top, spread(2.5, DEPTH - 0.5, 3, 1.3, 1.0, 7.9, 1, 7), **STYLE)
    bands(m, "StoneGrey", LEFT, RIGHT, 1.6, DEPTH, 0.0, 0.8, 0.06, "l")
    # Pillars up to a deep flat fascia
    for u in steps_between(LEFT + 0.35, RIGHT - 0.35, step):
        m.box("WhiteTrim", u - 0.3, u + 0.3, -0.35, 1.6, 0.9, top, skip="YzZ")
        m.box("StoneGrey", u - 0.38, u + 0.38, -0.43, 1.6, 0.0, 0.9, skip="Yz")
    m.box("Soffit", LEFT - 0.6, RIGHT + 0.6, -1.0, DEPTH + 0.8, top, top + 0.1, skip="Z")
    bands(m, "WhiteTrim", LEFT - 0.6, RIGHT + 0.6, -1.0, DEPTH + 0.8, top, top + 1.35, 0.1)
    bands(m, "GreyLine", LEFT - 0.6, RIGHT + 0.6, -1.0, DEPTH + 0.8, top + 0.3, top + 0.48, 0.14)
    flat_roof(m, "FlatRoof", LEFT - 0.6, RIGHT + 0.6, -1.0, DEPTH + 0.8, top + 1.1)
    for u in (LEFT + 9, LEFT + 30, RIGHT - 9):
        m.box("StoneGrey", u - 1.2, u + 1.2, 6.0, 8.0, top + 1.1, top + 2.3, skip="z")


def entrance(m):
    u0, u1 = ENTRY
    c, v0, top = (u0 + u1) / 2, -5.4, 7.6
    doors = [(c - 6.8, c - 2.6, 0.1, 3.5, 4, 2), (c - 1.8, c + 1.8, 0.1, 3.5, 4, 2), (c + 2.6, c + 6.8, 0.1, 3.5, 4, 2)]
    front_wall(m, "WhiteWall", u0, u1, v0, 0.0, top, doors, **DOORS)
    left_wall(m, "WhiteWall", u0, v0, 1.6, 0.0, top, spread(v0, 1.0, 2, 1.4, 1.0, 3.6, 2, 3), **STYLE)
    right_wall(m, "WhiteWall", u1, v0, 1.6, 0.0, top, spread(v0, 1.0, 2, 1.4, 1.0, 3.6, 2, 3), **STYLE)
    for u in steps_between(u0 + 0.5, u1 - 0.5, 0.95):  # grey vertical stripes
        m.box("GreyLine", u - 0.22, u + 0.22, v0 - 0.09, v0, 4.6, top - 0.35, skip="Yz")
    bands(m, "WhiteTrim", u0, u1, v0, 1.6, top - 0.35, top + 0.35, 0.22, "b")
    flat_roof(m, "FlatRoof", u0, u1, v0, 1.6, top)
    # Curved canopy on two flared columns
    half = 8.6
    line = [(c - half + 2 * half * i / 16, 4.35 + 0.95 * (1 - ((i - 8) / 8) ** 2)) for i in range(17)]
    sheet_roof(m, "WhiteTrim", "Soffit", line, v0 - 6.2, v0, 0.32, edge="GreyLine")
    m.box("LampGlow", c - 1.6, c + 1.6, v0 - 3.3, v0 - 2.9, 4.8, 4.86, skip="Z")
    for u in (c - 5.4, c + 5.4):
        cylinder(m, "StoneGrey", u, v0 - 4.7, 0.0, 0.5, 0.62, 0.55, 16)
        cylinder(m, "WhiteTrim", u, v0 - 4.7, 0.5, 3.4, 0.34, 0.34, 16, cap=False)
        cylinder(m, "WhiteTrim", u, v0 - 4.7, 3.4, 4.75, 0.34, 1.25, 16, cap=False)
    m.text("SignBlue", "Cilacap", 1.5, (c, v0 - 5.9, 5.62), 0.22, facing="-Y")
    for k in range(3):
        m.box("StoneGrey", c - 7.6 - 0.3 * k, c + 7.6 + 0.3 * k, v0 - 0.6 - 0.35 * k, v0, 0.0, 0.3 - 0.1 * k, skip="zY")


def clock_tower(m):
    u0, u1, v0, v1, top = LEFT - 5.2, LEFT, -0.6, 4.6, 21.0
    c = (u0 + u1) / 2
    slit = [(c - 0.45, c + 0.45, 2.0, 15.5, 1, 14)]
    side = [((v0 + v1) / 2 - 0.45, (v0 + v1) / 2 + 0.45, 2.0, 15.5, 1, 14)]
    walls(m, "WhiteWall", u0, u1, v0, v1, 0.0, top, slit, (), side, (), **STYLE)
    bands(m, "StoneGrey", u0, u1, v0, v1, 0.0, 0.9, 0.08)
    for u in (u0 + 0.35, u1 - 0.35):
        m.box("WhiteTrim", u - 0.35, u + 0.35, v0 - 0.16, v0, 0.9, top, skip="Yz")
    bands(m, "WhiteTrim", u0, u1, v0, v1, top - 0.1, top + 0.55, 0.35)
    bands(m, "GreyLine", u0, u1, v0, v1, 16.0, 16.2, 0.1)
    flat_roof(m, "FlatRoof", u0, u1, v0, v1, top + 0.3)
    round_clock(m, "ClockFace", "GreyLine", "HandBlack", c, v0, 18.4, 1.5)
    with m.placed(*_side_frame(m, u0, (v0 + v1) / 2), "Y"):
        round_clock(m, "ClockFace", "GreyLine", "HandBlack", 0.0, 0.0, 18.4, 1.5)
    # Railing and antenna on top
    for v in (v0 + 0.2, v1 - 0.2):
        m.box("Steel", u0, u1, v - 0.03, v + 0.03, top + 1.25, top + 1.32)
        posts(m, "Steel", steps_between(u0, u1, 1.3), v, top + 0.5, top + 1.3, 0.06)
    cylinder(m, "Steel", c, 2.0, top + 0.3, top + 6.0, 0.09, 0.05, 8)
    for z in (top + 3.0, top + 4.0):
        for a in range(8):
            p, q = math.tau * a / 8, math.tau * (a + 1) / 8
            m.beam("Steel", (c + 0.7 * math.cos(p), 2.0 + 0.7 * math.sin(p), z), (c + 0.7 * math.cos(q), 2.0 + 0.7 * math.sin(q), z), 0.05, 0.05)


def _side_frame(m, u, v):
    """Scene position of (u, v), for a clock on the side of the tower."""
    x, y, _ = m.to_world(u, v, 0.0)
    return x, y


def low_wing(m):
    u0, u1, top = -44.0, LEFT - 5.2, 4.4
    front_wall(m, "WhiteWall", u0, u1, 2.4, 0.0, top, spread(u0, u1, 4, 1.9, 1.0, 3.2, 2, 2), **STYLE)
    back_wall(m, "WhiteWall", u0, u1, DEPTH, 0.0, top, spread(u0, u1, 4, 1.9, 0.1, 3.2, 2, 2), **DOORS)
    left_wall(m, "WhiteWall", u0, 2.4, DEPTH, 0.0, top, spread(2.8, DEPTH, 2, 1.8, 1.0, 3.2, 2, 2), **STYLE)
    bands(m, "WhiteTrim", u0, u1, 2.4, DEPTH, top - 0.1, top + 0.55, 0.7, "r")
    flat_roof(m, "FlatRoof", u0 - 0.7, u1, 1.7, DEPTH + 0.7, top + 0.4)
    bands(m, "StoneGrey", u0, u1, 2.4, DEPTH, 0.0, 0.8, 0.06, "r")


def model(m):
    m.material("WhiteWall", "#f1f1ec", 0.86)
    m.material("WhiteTrim", "#fcfcf9", 0.72)
    m.material("Soffit", "#dfe0dc", 0.86)
    m.material("StoneGrey", "#85888a", 0.9)
    m.material("GreyLine", "#7f888e", 0.7)
    m.material("FlatRoof", "#97978f", 0.93)
    m.material("BrownFrame", "#6b4a35", 0.65)
    m.material("DarkWindow", "#2a3439", 0.18, 0.3)
    m.material("HallWindow", "#46443c", 0.22, 0.2)
    m.material("LampGlow", "#fff1c4", 0.5)
    m.material("SignBlue", "#23539b", 0.5)
    m.material("ClockFace", "#f8f7f0", 0.4)
    m.material("HandBlack", "#23272a", 0.5)
    m.material("Steel", "#6f7a81", 0.5, 0.35)
    m.material("ShedRoof", "#a9afb0", 0.55, 0.2)
    m.material("ShedCeiling", "#c6cac9", 0.8)
    m.material("Shrub", "#4a8340", 0.9)
    m.material("FlagRed", "#d3262b", 0.7)
    with m.placed(-8.9 - DEPTH, 0.0, "-X"):
        pillared_block(m)
        entrance(m)
        clock_tower(m)
        low_wing(m)
        for u in [*steps_between(LEFT + 1.5, ENTRY[0] - 2.0, 2.2), *steps_between(ENTRY[1] + 2.0, RIGHT - 1.5, 2.2)]:
            dome(m, "Shrub", u, -1.7, 0.0, 0.8, 0.95, 9, 3)
        flag_pole(m, "Steel", 18.0, -12.0, 0.0, 11.0, "FlagRed", "WhiteTrim")
        platform_shed(m, "ShedRoof", "ShedCeiling", "Steel", -40.0, 44.0, DEPTH + 0.4, DEPTH + 11.15, 7.7, 10.0)


if __name__ == "__main__":
    run_station("cilacap", model)
