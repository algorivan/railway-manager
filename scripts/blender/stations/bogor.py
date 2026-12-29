"""
Bogor: the white classical station of 1881 with three porticos, and the steel hall over platform 1.

The plan follows OpenStreetMap; shapes follow photographs on Wikimedia Commons, used as reference
only. Heights are estimates and logos are left out. The new building at the north end stands across
the tracks and is not modelled.

Usage: blender --background --python scripts/blender/stations/bogor.py -- [--samples 64]
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from building_shapes import (  # noqa: E402
    arch, back_wall, bands, flag_pole, front_wall, gable_roof, hip_roof, left_wall, platform_shed,
    potted_tree, right_wall, spread, steps_between,
)
from station_kit import run_station  # noqa: E402

DEPTH = 13.0
STYLE = {"frame": "BrownShutter", "glass": "DarkWindow", "reveal": 0.3}
DOORS = {**STYLE, "glass": "HallWindow"}


def rusticated(m, u0, u1, v, z0, z1, gaps=()):
    """Raised courses that give a wall its block pattern. `gaps` are openings (u from, u to)."""
    edges = [u0, *(x for gap in sorted(gaps) for x in gap), u1]
    z = z0
    while z < z1 - 0.2:
        for a, b in zip(edges[::2], edges[1::2]):
            if b - a > 0.1:
                m.box("WhiteTrim", a, b, v - 0.05, v, z, min(z + 0.42, z1), skip="Yz")
        z += 0.52


def arcade(m, middles, half, spring, v, u0, u1, z1, depth, ring_width=0.3):
    """Wall with round arches."""
    top = spring + half
    front_wall(m, "WhiteWall", u0, u1, v, 0.0, z1, [(u - half, u + half, 0.0, top, 0, 0) for u in middles], reveal=depth)
    for u in middles:
        arch(m, "WhiteWall", u, half, spring, half, v, depth, ring="GreyTrim", ring_width=ring_width, segments=14)
        m.box("GreyTrim", u - 0.2, u + 0.2, v - 0.16, v, top - 0.05, top + ring_width + 0.15, skip="Y")
        for side in (-1, 1):
            m.box("GreyTrim", u + side * half, u + side * (half + ring_width), v - 0.1, v, spring - 0.22, spring, skip="Y")
    rusticated(m, u0, u1, v, 0.75, spring - 0.25, [(u - half, u + half) for u in middles])


def portico(m, c, half, v0, eave, rise, arches, letters=None):
    """Projecting porch with arches and a low pediment."""
    step = 2 * (half - 1.0) / arches
    middles = [c - half + 1.0 + step * (i + 0.5) for i in range(arches)]
    radius = min(step * 0.34, 1.7)
    arcade(m, middles, radius, 3.0, v0, c - half, c + half, eave, 0.6)
    side = [(v0 + 1.6, v0 + 4.0, 0.0, 4.2, 0, 0)] if v0 < -4.5 else []
    left_wall(m, "WhiteWall", c - half, v0, 0.0, 0.0, eave, side, reveal=0.5)
    right_wall(m, "WhiteWall", c + half, v0, 0.0, 0.0, eave, side, reveal=0.5)
    m.box("Soffit", c - half, c + half, v0 + 0.6, 0.0, eave - 0.5, eave - 0.4, skip="Z")
    m.box("LampGlow", c - 0.4, c + 0.4, v0 / 2 - 0.4, v0 / 2 + 0.4, eave - 0.6, eave - 0.5, skip="Z")
    for u in (c - half + 0.45, c + half - 0.45):
        m.box("WhiteTrim", u - 0.5, u + 0.5, v0 - 0.22, v0, 0.0, eave - 0.6, skip="Yz")
        m.box("GreyTrim", u - 0.58, u + 0.58, v0 - 0.28, v0, eave - 0.9, eave - 0.6, skip="Y")
    bands(m, "GreyTrim", c - half, c + half, v0, 0.0, 0.0, 0.7, 0.12, "bf")
    bands(m, "GreyTrim", c - half, c + half, v0, 0.0, eave - 0.6, eave - 0.35, 0.2, "b")
    bands(m, "WhiteTrim", c - half, c + half, v0, 0.0, eave - 0.1, eave + 0.2, 0.5, "b")
    gable_roof(m, "GreyRoof", c - half, c + half, v0, 1.0, eave + 0.2, eave + 0.2 + rise, along="v", over_eave=0.5, over_end=0.4, wall="WhiteWall", trim="GreyTrim")
    if letters:
        m.text("LetterBrown", letters[0], 0.66, (c, v0 - 0.04, eave + 0.55), 0.12, facing="-Y")
        m.text("LetterBrown", letters[1], 0.62, (c, v0 - 0.08, eave - 1.22), 0.12, facing="-Y")


def central_block(m):
    """Two storeys behind the main portico, with a heavy cornice on brackets."""
    half, eave = 11.0, 11.0
    upper = spread(-half + 0.8, half - 0.8, 5, 1.5, 7.2, 9.6, 2, 4)
    lower = [(u - 1.0, u + 1.0, 0.1, 3.5, 2, 4) for u in (-9.4, -4.0, 0.0, 4.0, 9.4)]
    front_wall(m, "WhiteWall", -half, half, 0.0, 0.0, eave, lower + upper, **DOORS)
    back_wall(m, "WhiteWall", -half, half, DEPTH, 0.0, eave, spread(-half, half, 5, 1.9, 0.1, 3.5, 2, 4) + upper, **DOORS)
    ends = spread(0.5, DEPTH - 0.5, 3, 1.5, 7.2, 9.6, 2, 4)
    left_wall(m, "WhiteWall", -half, 0.0, DEPTH, 0.0, eave, ends, **STYLE)
    right_wall(m, "WhiteWall", half, 0.0, DEPTH, 0.0, eave, ends, **STYLE)
    for v in (0.0,):
        for a, b, z0, z1, *_ in upper:
            m.box("GreyTrim", a - 0.25, b + 0.25, v - 0.14, v, z0 - 0.2, z0, skip="Y")
            m.box("GreyTrim", a - 0.3, b + 0.3, v - 0.2, v, z1, z1 + 0.26, skip="Y")
            for x, sign in ((a - 0.05, -1), (b + 0.05, 1)):  # open shutters
                m.box("BrownShutter", x, x + sign * 0.62, v - 0.08, v, z0, z1, skip="Y")
    bands(m, "GreyTrim", -half, half, 0.0, DEPTH, 6.3, 6.55, 0.14)
    for u in steps_between(-half - 0.2, half + 0.2, 1.05):
        for v in (-0.75, DEPTH):
            m.box("WhiteTrim", u - 0.14, u + 0.14, v, v + 0.75, eave - 0.75, eave, skip="Z")
    m.box("WhiteTrim", -half - 0.9, half + 0.9, -0.9, DEPTH + 0.9, eave, eave + 0.34)
    m.box("GreyTrim", -half - 1.05, half + 1.05, -1.05, DEPTH + 1.05, eave + 0.34, eave + 0.5)
    hip_roof(m, "GreyRoof", -half, half, 0.0, DEPTH, eave + 0.5, 14.0, over=0.7, ridge_mat="RoofSeam", courses=10)
    for c, half_u in ((0.0, 1.9),):
        m.box("WhiteWall", c - half_u, c + half_u, -0.5, 1.2, eave + 0.5, eave + 1.9, skip="z")
        m.box("GreyTrim", c - half_u - 0.12, c + half_u + 0.12, -0.6, 1.3, eave + 1.9, eave + 2.1)


def wing(m, u0, u1, count):
    """Long low range with an arcade in front of the rooms."""
    eave = 5.4
    step = (u1 - u0) / count
    middles = [u0 + step * (i + 0.5) for i in range(count)]
    half = 1.15
    arcade(m, middles, half, 2.7, 1.2, u0, u1, eave, 0.45, 0.22)
    front_wall(m, "WhiteWall", u0, u1, 4.0, 0.0, eave, [(u - 0.8, u + 0.8, 0.1, 3.3, 2, 4) for u in middles], **DOORS)
    m.box("Soffit", u0, u1, 1.6, 4.0, eave - 0.6, eave - 0.5, skip="Z")
    for i, u in enumerate(middles):  # sun blinds in some of the arches
        if i % 3 != 1:
            m.box("OrangeBlind", u - half, u + half, 1.42, 1.48, 2.5, 3.85, skip="xX")
    back_wall(m, "WhiteWall", u0, u1, DEPTH, 0.0, eave, spread(u0, u1, count, 1.7, 0.1, 3.4, 2, 4), **DOORS)
    ends = spread(1.6, DEPTH, 3, 1.4, 1.0, 3.4, 2, 4)
    (left_wall if u0 < 0 else right_wall)(m, "WhiteWall", u0 if u0 < 0 else u1, 1.2, DEPTH, 0.0, eave, ends, **STYLE)
    inner = "r" if u0 < 0 else "l"
    bands(m, "GreyTrim", u0, u1, 1.2, DEPTH, eave - 0.45, eave - 0.2, 0.14, inner)
    bands(m, "WhiteTrim", u0, u1, 1.2, DEPTH, eave - 0.05, eave + 0.2, 0.42, inner)
    hip_roof(m, "GreyRoof", u0, u1, 1.2, DEPTH, eave + 0.2, 8.6, over=0.5, ridge_mat="RoofSeam", courses=8)


def model(m):
    m.material("WhiteWall", "#efeee8", 0.88)
    m.material("WhiteTrim", "#faf9f4", 0.8)
    m.material("GreyTrim", "#a9aca9", 0.8)
    m.material("Soffit", "#e2e0d8", 0.88)
    m.material("BrownShutter", "#54382a", 0.7)
    m.material("LetterBrown", "#5b3a26", 0.6)
    m.material("OrangeBlind", "#c9803f", 0.85)
    m.material("DarkWindow", "#2b3236", 0.2, 0.3)
    m.material("HallWindow", "#45423a", 0.22, 0.2)
    m.material("GreyRoof", "#70655d", 0.82)
    m.material("RoofSeam", "#5c524b", 0.82)
    m.material("LampGlow", "#fff1c4", 0.5)
    m.material("ShedRoof", "#8a8f90", 0.6, 0.2)
    m.material("ShedCeiling", "#b9b7ae", 0.85)
    m.material("ShedSteel", "#6f7f78", 0.5, 0.3)
    m.material("Leaves", "#3d7a3a", 0.9)
    m.material("Trunk", "#6b5440", 0.9)
    m.material("FlagRed", "#d3262b", 0.7)
    m.material("FlagWhite", "#f5f5f5", 0.7)
    with m.placed(-8.8 - DEPTH, 0.0, "-X"):
        central_block(m)
        wing(m, -44.0, -11.0, 8)
        wing(m, 11.0, 44.0, 8)
        portico(m, 0.0, 6.8, -7.5, 6.2, 2.1, 3, ("1881", "BOGOR"))
        portico(m, -36.5, 4.4, -2.2, 6.0, 1.7, 1)
        portico(m, 36.5, 4.4, -2.2, 6.0, 1.7, 1)
        for u in (-10.0, 10.0, -24.0, 24.0):
            potted_tree(m, "GreyTrim", "Leaves", "Trunk", u, -4.0, 2.8)
        flag_pole(m, "ShedSteel", 14.0, -9.0, 0.0, 11.0, "FlagRed", "FlagWhite")
        platform_shed(m, "ShedRoof", "ShedCeiling", "ShedSteel", -44.0, 44.0, DEPTH + 0.3, DEPTH + 11.05, 7.7, 11.4)


if __name__ == "__main__":
    run_station("bogor", model)
