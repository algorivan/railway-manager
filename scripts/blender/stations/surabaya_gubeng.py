"""
Surabaya Gubeng: the large new building on the west side and the old Dutch building beyond the
tracks.

The plan follows OpenStreetMap; shapes follow photographs on Wikimedia Commons, used as reference
only. Heights are estimates and logos are left out. The old building is the node `FarSide`: x = 0 is
its verandah towards the tracks, so that the game can place it behind any number of tracks.

Usage: blender --background --python scripts/blender/stations/surabaya_gubeng.py -- [--samples 64]
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from building_shapes import (  # noqa: E402
    arch, back_wall, bands, cylinder, dome, flag_pole, flat_roof, front_wall, gable_roof, hip_roof,
    left_wall, posts, right_wall, spread, steps_between, walls,
)
from station_kit import run_station  # noqa: E402

BACK = 41.0  # platform side of the new building
CENTER = 17.8  # middle of the entrance along the tracks
STYLE = {"frame": "WindowBar", "glass": "DarkWindow", "reveal": 0.35}


def two_tier_roof(m, u0, u1, v0, v1, eave, ridge, over, courses=8):
    """Hipped roof in two steps with a dark red band between them."""
    step = eave + (ridge - eave) * 0.42
    inset = min(u1 - u0, v1 - v0) * 0.24
    hip_roof(m, "GreyTile", u0, u1, v0, v1, eave, eave + (ridge - eave) * 0.78, over=over, trim="FasciaGrey", ridge_mat="TileRidge", courses=courses)
    m.box("BandRed", u0 + inset, u1 - inset, v0 + inset, v1 - inset, step - 0.3, step + 0.75, skip="zZ")
    hip_roof(m, "GreyTile", u0 + inset, u1 - inset, v0 + inset, v1 - inset, step + 0.75, ridge, over=0.7, trim="FasciaGrey", ridge_mat="TileRidge", courses=courses)


def guardian(m, u, v):
    """Stylised stone gate guardian on a pedestal."""
    m.box("StoneDark", u - 0.8, u + 0.8, v - 0.8, v + 0.8, 0.0, 1.2, skip="z")
    m.box("StoneGrey", u - 0.62, u + 0.62, v - 0.55, v + 0.6, 1.2, 1.75, skip="z")
    cylinder(m, "StoneGrey", u, v, 1.7, 2.75, 0.55, 0.42, 10)
    for side in (-1, 1):
        m.beam("StoneGrey", (u + side * 0.5, v, 2.6), (u + side * 0.62, v - 0.45, 1.95), 0.24, 0.24)
        m.beam("StoneGrey", (u + side * 0.3, v - 0.1, 1.85), (u + side * 0.52, v - 0.62, 1.8), 0.32, 0.3)
    dome(m, "StoneGrey", u, v, 2.95, 0.36, 0.42, 10, 4)
    cylinder(m, "StoneGrey", u, v, 2.7, 2.95, 0.28, 0.36, 10, cap=False)
    cylinder(m, "StoneDark", u + 0.72, v - 0.42, 1.2, 2.5, 0.12, 0.17, 8)


def entrance_hall(m):
    c, half, v1, eave = CENTER, 9.8, 30.0, 11.2
    front = [(c - 9.0, c - 4.1, 4.9, 10.2, 4, 3), (c - 2.35, c + 2.35, 5.2, 10.4, 5, 5), (c + 4.1, c + 9.0, 4.9, 10.2, 4, 3)]
    front_wall(m, "WhiteWall", c - half, c + half, 0.0, 4.2, eave, front[:1] + front[2:], **STYLE)
    # Leaded window with a rounded top in the middle bay, in a frame that stands proud
    u, r, spring, rise = c, 2.35, 8.4, 2.0
    m.box("WhiteTrim", u - r - 0.7, u - r, -0.75, 0.0, 4.2, eave, skip="Yz")
    m.box("WhiteTrim", u + r, u + r + 0.7, -0.75, 0.0, 4.2, eave, skip="Yz")
    m.box("WhiteTrim", u - r, u + r, -0.75, 0.0, spring + rise, eave, skip="Yz")
    arch(m, "WhiteTrim", u, r, spring, rise, -0.75, 0.6, ring="FasciaGrey", ring_width=0.24, segments=14)
    m.poly("LeadedPane", [(u - r, -0.12, 5.1), (u + r, -0.12, 5.1), (u + r, -0.12, spring + rise), (u - r, -0.12, spring + rise)])
    for k in range(1, 6):
        x = u - r + 2 * r * k / 6
        m.box("LeadBlue", x - 0.05, x + 0.05, -0.19, -0.12, 5.1, spring + rise, skip="YzZ")
    for z in (6.0, 6.9, 7.8, 8.7, 9.5):
        m.box("LeadBlue", u - r, u + r, -0.18, -0.12, z - 0.04, z + 0.04, skip="Y")
    for k in range(6):
        for z in (6.45, 8.25):
            x = u - r + 2 * r * (k + 0.5) / 6
            m.poly("LeadBlue", [(x - 0.26, -0.15, z), (x, -0.15, z - 0.36), (x + 0.26, -0.15, z), (x, -0.15, z + 0.36)])
    # Curved balcony with the name
    ring = [(c + 5.2 * math.sin(a), 1.7 - 5.2 * math.cos(a)) for a in [(-0.98 + 1.96 * i / 12) for i in range(13)]]
    for (ua, va), (ub, vb) in zip(ring, ring[1:]):
        m.poly("WhiteTrim", [(ua, va, 3.9), (ub, vb, 3.9), (ub, vb, 5.35), (ua, va, 5.35)])
        m.poly("WhiteTrim", [(ub, vb + 0.25, 4.35), (ua, va + 0.25, 4.35), (ua, va + 0.25, 5.35), (ub, vb + 0.25, 5.35)])
        m.poly("FasciaGrey", [(ua, va - 0.05, 5.35), (ub, vb - 0.05, 5.35), (ub, vb + 0.3, 5.35), (ua, va + 0.3, 5.35)])
        m.poly("FasciaGrey", [(ua, va - 0.05, 3.9), (ub, vb - 0.05, 3.9), (ub, vb - 0.05, 4.12), (ua, va - 0.05, 4.12)])
    m.poly("SoffitWhite", [(a, b, 3.9) for a, b in ring[::-1]])
    m.poly("FlatRoof", [(a, b, 4.36) for a, b in ring])
    m.text("SignOrange", "SURABAYA GUBENG", 0.74, (c, -3.68, 4.75), 0.3, facing="-Y")

    # Four tall columns, the recessed ground floor and planters under the side windows
    for u in (c - 9.3, c - 3.55, c + 3.55, c + 9.3):
        m.box("ColumnGrey", u - 0.48, u + 0.48, -1.3, -0.3, 0.0, eave, skip="zZ")
        m.box("StoneDark", u - 0.62, u + 0.62, -1.45, -0.2, 0.0, 0.8, skip="z")
        m.box("WhiteTrim", u - 0.6, u + 0.6, -1.42, -0.2, eave - 0.5, eave, skip="Z")
    m.box("SoffitWhite", c - half, c + half, 0.0, 3.6, 4.1, 4.2, skip="Z")
    doors = spread(c - half + 0.6, c + half - 0.6, 4, 3.7, 0.1, 3.5, 3, 2)
    front_wall(m, "GroundDark", c - half, c + half, 3.6, 0.0, 4.2, doors, **{**STYLE, "glass": "HallWindow"})
    for a, b in ((c - 9.0, c - 4.1), (c + 4.1, c + 9.0)):
        m.box("WhiteTrim", a - 0.1, b + 0.1, -0.85, 0.0, 4.25, 4.9)
        for x in steps_between(a + 0.3, b - 0.3, 0.75):
            dome(m, "Leaves", x, -0.42, 4.85, 0.42, 0.45, 7, 2)
    # Wide fascia and the two-step roof
    high = spread(1.0, v1 - 1, 5, 2.4, 7.6, 9.8, 2, 2)
    left_wall(m, "WhiteWall", c - half, 0.0, v1, 0.0, eave, high, **STYLE)
    right_wall(m, "WhiteWall", c + half, 0.0, v1, 0.0, eave, high, **STYLE)
    back_wall(m, "WhiteWall", c - half, c + half, v1, 4.0, eave, spread(c - half, c + half, 4, 2.4, 7.6, 9.8, 2, 2), **STYLE)
    m.box("SoffitWhite", c - half - 2.6, c + half + 2.6, -4.6, v1 + 1.6, eave, eave + 0.14, skip="Z")
    bands(m, "FasciaGrey", c - half - 2.5, c + half + 2.5, -4.5, v1 + 1.5, eave, eave + 1.35, 0.12)
    for z in (eave + 0.42, eave + 0.88):
        bands(m, "TileRidge", c - half - 2.5, c + half + 2.5, -4.5, v1 + 1.5, z, z + 0.06, 0.14)
    two_tier_roof(m, c - half - 2.0, c + half + 2.0, -4.0, v1 + 1.0, eave + 1.35, 17.0, 0.6, 9)


def wing(m, u0, u1, count):
    """Two-storey wing with an arcade on the ground floor."""
    v0, v1, eave = 5.0, 30.0, 7.6
    step = (u1 - u0) / count
    bays = [(u0 + step * (i + 0.5)) for i in range(count)]
    half, spring, rise = step * 0.36, 2.35, 1.0
    openings = [(u - half, u + half, 0.0, spring + rise, 0, 0) for u in bays]
    upper = [(u - half * 0.75, u + half * 0.75, 4.75, 6.6, 3, 2) for u in bays]
    front_wall(m, "WhiteWall", u0, u1, v0, 0.0, eave, openings, reveal=0.5)
    front_wall(m, "WhiteWall", u0, u1, v0 + 3.2, 0.0, 4.2, [(u - 1.2, u + 1.2, 0.1, 3.0, 2, 2) for u in bays], **{**STYLE, "glass": "HallWindow"})
    m.box("SoffitWhite", u0, u1, v0 + 0.4, v0 + 3.2, 4.05, 4.2, skip="Z")
    for u in bays:
        arch(m, "WhiteWall", u, half, spring, rise, v0, 0.5, ring="FasciaGrey", ring_width=0.2, segments=8)
    for a, b, z0, z1, cols, rows in upper:
        m.poly("DarkWindow", [(a, v0 - 0.04, z0), (b, v0 - 0.04, z0), (b, v0 - 0.04, z1), (a, v0 - 0.04, z1)])
        m.box("WhiteTrim", a - 0.16, b + 0.16, v0 - 0.18, v0, z0 - 0.18, z0, skip="Y")
        for i in range(cols + 1):
            x = a + (b - a) * i / cols
            m.box("WindowBar", x - 0.05, x + 0.05, v0 - 0.1, v0 - 0.04, z0, z1, skip="YzZ")
        m.box("WindowBar", a, b, v0 - 0.1, v0 - 0.04, (z0 + z1) / 2 - 0.04, (z0 + z1) / 2 + 0.04, skip="Y")
    ends = spread(v0 + 3.2, v1, 4, 2.2, 4.75, 6.6, 2, 2)
    left_wall(m, "WhiteWall", u0, v0, v1, 0.0, eave, ends, **STYLE)
    right_wall(m, "WhiteWall", u1, v0, v1, 0.0, eave, ends, **STYLE)
    back_wall(m, "WhiteWall", u0, u1, v1, 4.0, eave, spread(u0, u1, count, 2.2, 5.4, 6.8, 2, 2), **STYLE)
    m.box("BandRed", u0, u1, v0 - 0.07, v0, 4.0, 4.25, skip="Y")
    bands(m, "FasciaGrey", u0 - 0.9, u1 + 0.9, v0 - 0.9, v1 + 0.9, eave - 0.1, eave + 0.5, 0.1)
    m.box("SoffitWhite", u0 - 0.9, u1 + 0.9, v0 - 0.9, v1 + 0.9, eave - 0.1, eave, skip="Z")
    two_tier_roof(m, u0, u1, v0, v1, eave + 0.5, 12.6, 0.95, 9)


def concourse(m):
    """Low waiting hall between the new building and platform 1."""
    u0, u1, v0 = -36.0, 67.0, 30.0
    glass = spread(u0, u1, 17, 4.6, 0.1, 3.7, 3, 2)
    walls(m, "WhiteWall", u0, u1, v0, BACK, 0.0, 5.0, back=glass, left=spread(v0, BACK, 2, 3.4, 0.1, 3.4, 3, 2), right=spread(v0, BACK, 2, 3.4, 0.1, 3.4, 3, 2), **{**STYLE, "glass": "HallWindow"})
    flat_roof(m, "FlatRoof", u0, u1, v0, BACK, 5.0)
    bands(m, "FasciaGrey", u0, u1, v0, BACK, 4.6, 5.5, 0.18, "f")


def old_building(m):
    """Long low house with a verandah and a cross gable near its end."""
    u0, u1, back, eave, ridge = -88.7, 88.7, 10.0, 4.6, 8.0
    count = 32
    front = spread(u0, u1, count, 1.5, 0.9, 3.4, 2, 3)
    front = [(a, b, 0.1 if i % 3 == 1 else z0, z1, c, r) for i, (a, b, z0, z1, c, r) in enumerate(front)]
    # Street side first: this frame looks away from the tracks
    walls(m, "WhiteWall", u0, u1, 0.0, back, 0.0, eave, front, spread(u0, u1, count, 1.6, 0.15, 3.4, 2, 3), spread(0.0, back, 2, 1.5, 0.9, 3.4, 2, 3), spread(0.0, back, 2, 1.5, 0.9, 3.4, 2, 3), **STYLE)
    bands(m, "StoneGrey", u0, u1, 0.0, back, 0.0, 0.6, 0.06)
    gable_roof(m, "WhiteMetal", u0, u1, 0.0, back, eave, ridge, over_eave=1.0, wall="WhiteWall", trim="FasciaGrey")
    for u in steps_between(u0, u1, 5.4):
        drop = (ridge - eave) / (back / 2)
        for v in (-1.0, back + 1.0):
            m.beam("FasciaGrey", (u, v, eave + 0.03 - drop), (u, back / 2, ridge + 0.03), 0.07, 0.05)
    # Verandah towards the tracks
    m.poly("WhiteMetal", [(u1, 13.9, 3.5), (u0, 13.9, 3.5), (u0, back, 4.15), (u1, back, 4.15)])
    m.poly("SoffitWhite", [(u0, 13.9, 3.42), (u1, 13.9, 3.42), (u1, back, 4.07), (u0, back, 4.07)])
    m.box("FasciaGrey", u0, u1, 13.82, 13.94, 3.3, 3.55)
    posts(m, "ColumnGrey", steps_between(u0 + 1.0, u1 - 1.0, 5.8), 13.5, 0.0, 3.4, 0.2)
    # Cross gable with an oval window
    for c, half in ((-73.0, 6.0), (40.0, 5.0)):
        top = 5.4
        sides = [(c - half + 0.9, c - half + 2.3, 0.9, 3.6, 2, 3), (c - 1.5, c + 1.5, 0.1, 3.7, 3, 3), (c + half - 2.3, c + half - 0.9, 0.9, 3.6, 2, 3)]
        walls(m, "WhiteWall", c - half, c + half, -2.4, 0.2, 0.0, top, sides, **STYLE)
        gable_roof(m, "WhiteMetal", c - half, c + half, -2.4, back / 2, top, top + half * 0.72, along="v", over_eave=0.7, over_end=0.6, wall="WhiteWall", trim="FasciaGrey")
        oval = [(c + 0.95 * math.cos(math.tau * i / 16), -2.46, top + half * 0.26 + 0.62 * math.sin(math.tau * i / 16)) for i in range(16)]
        frame = [(c + 1.2 * math.cos(math.tau * i / 16), -2.43, top + half * 0.26 + 0.86 * math.sin(math.tau * i / 16)) for i in range(16)]
        m.poly("FasciaGrey", frame)
        m.poly("DarkWindow", oval)
        for side in (-1, 1):
            m.beam("FasciaGrey", (c + side * (half + 0.7), -3.02, top - 0.5), (c, -3.02, top + half * 0.72), 0.1, 0.42)
        m.text("SignOrange", "SURABAYA GUBENG", 0.6, (c, -2.5, 4.55), 0.12, facing="-Y")


def model(m):
    m.material("WhiteWall", "#f1f0ec", 0.85)
    m.material("WhiteTrim", "#fbfbf8", 0.7)
    m.material("SoffitWhite", "#e4e4e0", 0.85)
    m.material("FlatRoof", "#8f9191", 0.93)
    m.material("FasciaGrey", "#a7adb0", 0.55, 0.2)
    m.material("ColumnGrey", "#9a9fa2", 0.7)
    m.material("WindowBar", "#dcdcd6", 0.55, 0.2)
    m.material("DarkWindow", "#2f3b43", 0.2, 0.3)
    m.material("HallWindow", "#44525a", 0.22, 0.25)
    m.material("LeadedPane", "#a9cfe0", 0.25, 0.1)
    m.material("LeadBlue", "#3f6f92", 0.5, 0.1)
    m.material("GroundDark", "#5a5f62", 0.75)
    m.material("GreyTile", "#77695f", 0.85)
    m.material("TileRidge", "#5f544c", 0.85)
    m.material("BandRed", "#7d2a24", 0.75)
    m.material("SignOrange", "#e0701f", 0.5)
    m.material("StoneGrey", "#8b8a86", 0.92)
    m.material("StoneDark", "#5c5b58", 0.92)
    m.material("Leaves", "#3d7a3a", 0.9)
    m.material("WhiteMetal", "#dfe2e2", 0.5, 0.25)
    m.material("FlagRed", "#d3262b", 0.7)
    m.material("FlagWhite", "#f5f5f5", 0.7)
    with m.placed(-50.0, 0.0, "-X"):
        entrance_hall(m)
        wing(m, -36.0, 8.0, 9)
        wing(m, 27.6, 67.0, 8)
        concourse(m)
        guardian(m, CENTER - 5.9, -5.6)
        guardian(m, CENTER + 5.9, -5.6)
        flag_pole(m, "ColumnGrey", CENTER + 13.0, -7.5, 0.0, 12.0, "FlagRed", "FlagWhite")
    with m.grouped("FarSide"), m.placed(14.0, 0.0, "X"):
        old_building(m)


if __name__ == "__main__":
    run_station("surabaya_gubeng", model)
