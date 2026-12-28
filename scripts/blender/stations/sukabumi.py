"""
Sukabumi: small white station with a wide low gable over three arched doorways.

The plan follows OpenStreetMap; shapes follow photographs on Wikimedia Commons, used as reference
only. Heights are estimates and logos are left out.

Usage: blender --background --python scripts/blender/stations/sukabumi.py -- [--samples 64]
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from building_shapes import (  # noqa: E402
    arch, back_wall, bands, flag_pole, front_wall, gable_roof, hip_roof, left_wall,
    potted_tree, right_wall, spread, steps_between,
)
from station_kit import run_station  # noqa: E402

DEPTH = 12.0
CENTER, HALF = 2.5, 9.6  # middle block
STYLE = {"frame": "WhiteFrame", "glass": "DarkWindow", "reveal": 0.25}
DOORS = {"frame": "GreyDoor", "glass": "HallWindow", "reveal": 0.35}


def middle_block(m):
    c, half, v0, eave, ridge = CENTER, HALF, -1.6, 6.3, 9.9
    doors = [c - 5.2, c, c + 5.2]
    radius, spring = 1.35, 2.75
    top = spring + radius
    front_wall(m, "WhiteWall", c - half, c + half, v0, 0.0, eave, [(u - radius, u + radius, 0.1, top, 0, 0) for u in doors], reveal=0.45)
    for u in doors:
        arch(m, "WhiteWall", u, radius, spring, radius, v0, 0.45, ring="GreyTrim", ring_width=0.3, segments=14)
        for side in (-1, 1):
            m.box("GreyTrim", u + side * radius, u + side * (radius + 0.3), v0 - 0.06, v0, 0.0, spring, skip="Yz")
        # Grey double door below a fanlight
        m.poly("GreyDoor", [(u - radius, v0 + 0.42, 0.1), (u + radius, v0 + 0.42, 0.1), (u + radius, v0 + 0.42, spring), (u - radius, v0 + 0.42, spring)])
        for side in (-0.68, 0.68):
            m.poly("HallWindow", [(u + side - 0.45, v0 + 0.4, 1.1), (u + side + 0.45, v0 + 0.4, 1.1), (u + side + 0.45, v0 + 0.4, 2.45), (u + side - 0.45, v0 + 0.4, 2.45)])
        m.poly("HallWindow", [(u - radius, v0 + 0.44, spring), (u + radius, v0 + 0.44, spring), (u + radius, v0 + 0.44, top), (u - radius, v0 + 0.44, top)])
        m.box("WhiteFrame", u - radius, u + radius, v0 + 0.34, v0 + 0.44, spring - 0.06, spring + 0.08, skip="Y")
        for lean in (-0.95, -0.5, 0.0, 0.5, 0.95):
            m.beam("WhiteFrame", (u, v0 + 0.4, spring), (u + lean, v0 + 0.4, spring + 1.3 - abs(lean) * 0.35), 0.05, 0.06)
    for u in (c - half + 0.4, c - 2.6, c + 2.6, c + half - 0.4):
        m.box("WhiteFrame", u - 0.4, u + 0.4, v0 - 0.18, v0, 0.0, eave - 0.3, skip="Yz")
        m.box("GreyTrim", u - 0.48, u + 0.48, v0 - 0.24, v0, 0.0, 0.7, skip="Yz")
        m.box("GreyTrim", u - 0.48, u + 0.48, v0 - 0.24, v0, eave - 0.5, eave - 0.25, skip="Y")
    left_wall(m, "WhiteWall", c - half, v0, DEPTH, 0.0, eave)
    right_wall(m, "WhiteWall", c + half, v0, DEPTH, 0.0, eave)
    back_wall(m, "WhiteWall", c - half, c + half, DEPTH, 0.0, eave, spread(c - half, c + half, 4, 2.4, 0.1, 3.5, 2, 3), **DOORS)
    gable_roof(m, "GreySheet", c - half, c + half, v0, DEPTH, eave, ridge, along="v", over_eave=0.9, over_end=0.8, wall="WhiteWall", trim="GreyTrim", courses=9)
    # Shallow raised gable field with the name
    for side in (-1, 1):
        m.beam("WhiteFrame", (c + side * (half - 1.4), v0 - 0.08, eave + 0.25), (c, v0 - 0.08, ridge - 0.95), 0.16, 0.2)
    m.box("WhiteFrame", c - half + 1.4, c + half - 1.4, v0 - 0.16, v0, eave + 0.05, eave + 0.25, skip="Y")
    m.text("LetterGrey", "SUKABUMI", 1.05, (c, v0 - 0.1, eave + 0.75), 0.18, facing="-Y")
    # Corrugated canopy on brackets
    a, b = c - half + 0.2, c + half - 0.2
    m.poly("GreySheet", [(a, v0 - 3.4, 4.55), (b, v0 - 3.4, 4.55), (b, v0, 5.35), (a, v0, 5.35)])
    m.poly("Soffit", [(b, v0 - 3.4, 4.47), (a, v0 - 3.4, 4.47), (a, v0, 5.27), (b, v0, 5.27)])
    m.box("GreyTrim", a, b, v0 - 3.48, v0 - 3.36, 4.35, 4.62)
    for u in steps_between(a + 0.3, b - 0.3, 0.62):
        m.beam("SheetSeam", (u, v0 - 3.4, 4.58), (u, v0, 5.38), 0.07, 0.05)
    for u in (a + 0.2, c - 2.6, c + 2.6, b - 0.2):
        m.beam("Steel", (u, v0, 3.5), (u, v0 - 2.9, 4.5), 0.12, 0.14)
        m.beam("Steel", (u, v0, 4.55), (u, v0 - 3.3, 4.42), 0.1, 0.12)
    m.box("LampGlow", c - 5.0, c + 5.0, v0 - 1.7, v0 - 1.5, 4.72, 4.78, skip="Z")
    for k in range(2):
        m.box("StoneGrey", c - half - 0.4 * k, c + half + 0.4 * k, v0 - 0.7 - 0.45 * k, v0, 0.0, 0.24 - 0.12 * k, skip="zY")


def wing(m, u0, u1, count, outer):
    eave = 4.5
    windows = spread(u0, u1, count, 1.5, 1.1, 3.1, 2, 3)
    front_wall(m, "WhiteWall", u0, u1, 0.0, 0.0, eave, windows, **STYLE)
    for a, b, z0, z1, *_ in windows:
        for x, sign in ((a - 0.05, -1), (b + 0.05, 1)):
            m.box("GreyDoor", x, x + sign * 0.66, -0.08, 0.0, z0, z1, skip="Y")
            for z in steps_between(z0 + 0.2, z1 - 0.2, 0.28):
                m.box("GreyTrim", x + sign * 0.08, x + sign * 0.58, -0.11, -0.08, z - 0.05, z + 0.05, skip="Y")
        m.box("GreyTrim", a - 0.2, b + 0.2, -0.16, 0.0, z0 - 0.16, z0, skip="Y")
        # Small canopy over each window
        m.poly("GreySheet", [(a - 0.8, -1.2, 3.25), (b + 0.8, -1.2, 3.25), (b + 0.8, 0.0, 3.75), (a - 0.8, 0.0, 3.75)])
        m.poly("Soffit", [(b + 0.8, -1.2, 3.18), (a - 0.8, -1.2, 3.18), (a - 0.8, 0.0, 3.68), (b + 0.8, 0.0, 3.68)])
    back_wall(m, "WhiteWall", u0, u1, DEPTH, 0.0, eave, spread(u0, u1, count, 1.7, 0.1, 3.1, 2, 3), **DOORS)
    ends = spread(0.5, DEPTH - 0.5, 3, 1.4, 1.1, 3.1, 2, 3)
    if outer == "l":
        left_wall(m, "WhiteWall", u0, 0.0, DEPTH, 0.0, eave, ends, **STYLE)
    else:
        right_wall(m, "WhiteWall", u1, 0.0, DEPTH, 0.0, eave, ends, **STYLE)
    bands(m, "StoneGrey", u0, u1, 0.0, DEPTH, 0.0, 0.6, 0.06, "r" if outer == "l" else "l")
    hip_roof(m, "GreySheet", u0, u1, 0.0, DEPTH, eave, 7.6, over=0.9, trim="GreyTrim", ridge_mat="SheetSeam", courses=10)


def model(m):
    m.material("WhiteWall", "#f3f3ef", 0.88)
    m.material("WhiteFrame", "#fdfdfa", 0.7)
    m.material("GreyTrim", "#8797a6", 0.7)
    m.material("GreyDoor", "#66727c", 0.65)
    m.material("LetterGrey", "#3c444b", 0.55)
    m.material("StoneGrey", "#8c8d8a", 0.92)
    m.material("Soffit", "#dcdedd", 0.85)
    m.material("GreySheet", "#7f8a92", 0.55, 0.2)
    m.material("SheetSeam", "#69737b", 0.55, 0.2)
    m.material("Steel", "#4d565d", 0.5, 0.4)
    m.material("DarkWindow", "#2b3338", 0.2, 0.3)
    m.material("HallWindow", "#494740", 0.22, 0.2)
    m.material("LampGlow", "#fff1c4", 0.5)
    m.material("Leaves", "#3d7a3a", 0.9)
    m.material("Trunk", "#6b5440", 0.9)
    m.material("FlagRed", "#d3262b", 0.7)
    with m.placed(-8.9 - DEPTH, 0.0, "-X"):
        middle_block(m)
        wing(m, -32.4, CENTER - HALF, 6, "l")
        wing(m, CENTER + HALF, 32.8, 5, "r")
        flag_pole(m, "Steel", CENTER - 13.5, -8.0, 0.0, 9.5, "FlagRed", "WhiteFrame")
        m.box("StoneGrey", CENTER - 14.3, CENTER - 12.7, -8.8, -7.2, 0.0, 0.5, skip="z")
        for u in (CENTER - 11.4, CENTER + 11.4, -26.0, 27.0):
            potted_tree(m, "GreyTrim", "Leaves", "Trunk", u, -3.0, 2.6)


if __name__ == "__main__":
    run_station("sukabumi", model)
