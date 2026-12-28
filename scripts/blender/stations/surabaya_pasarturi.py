"""
Surabaya Pasarturi: long low building under large green roofs, with a porch on stone pillars.

The plan follows OpenStreetMap; shapes follow photographs on Wikimedia Commons, used as reference
only. Heights, the wings and the platform hall are estimates and logos are left out.

Usage: blender --background --python scripts/blender/stations/surabaya_pasarturi.py -- [--samples 64]
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from building_shapes import (  # noqa: E402
    bands, cylinder, flag_pole, hip_roof, platform_shed, posts, potted_tree, spread, steps_between,
    walls,
)
from station_kit import run_station  # noqa: E402

DEPTH = 22.0
HALL = (-34.0, 12.0)
STYLE = {"frame": "OrangeFrame", "glass": "DarkWindow", "reveal": 0.3}
DOORS = {**STYLE, "glass": "HallWindow"}


def flared_fascia(m, u0, u1, v0, v1, z, height=0.9, lift=0.5):
    """Thick salmon roof edge whose corners turn upwards."""
    reach = 2.6
    for a, b, fixed, along_u in ((u0, u1, v0, True), (u0, u1, v1, True), (v0, v1, u0, False), (v0, v1, u1, False)):
        for p, q, za, zb in ((a, a + reach, lift, 0.0), (a + reach, b - reach, 0.0, 0.0), (b - reach, b, 0.0, lift)):
            ends = [(p, fixed), (q, fixed)] if along_u else [(fixed, p), (fixed, q)]
            m.beam("Salmon", (*ends[0], z + height / 2 + za), (*ends[1], z + height / 2 + zb), 0.34, height)
            m.beam("OrangeFrame", (*ends[0], z + height + za), (*ends[1], z + height + zb), 0.44, 0.12)


def joglo_roof(m, u0, u1, v0, v1, eave, knee, ridge, inset):
    """Shallow lower roof and a steep upper one with a long flat ridge."""
    top = knee
    outer = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
    inner = [(u0 + inset, v0 + inset), (u1 - inset, v0 + inset), (u1 - inset, v1 - inset), (u0 + inset, v1 - inset)]
    for i in range(4):
        a, b, c, d = outer[i], outer[(i + 1) % 4], inner[(i + 1) % 4], inner[i]
        m.poly("GreenMetal", [(*a, eave), (*b, eave), (*c, top), (*d, top)])
        count = max(4, int((abs(b[0] - a[0]) + abs(b[1] - a[1])) / 1.3))
        for k in range(count + 1):
            t = k / count
            p = [a[j] + (b[j] - a[j]) * t for j in (0, 1)]
            q = [d[j] + (c[j] - d[j]) * t for j in (0, 1)]
            m.beam("GreenSeam", (*p, eave + 0.03), (*q, top + 0.03), 0.08, 0.06)
        m.beam("GreenSeam", (*a, eave + 0.05), (*d, top + 0.05), 0.26, 0.2)
    m.box("Salmon", u0 + inset, u1 - inset, v0 + inset, v1 - inset, top - 0.1, top + 0.55, skip="zZ")
    hip_roof(m, "GreenMetal", u0 + inset, u1 - inset, v0 + inset, v1 - inset, top + 0.55, ridge, over=0.5,
             trim="OrangeFrame", ridge_mat="GreenSeam", courses=7, steep=0.8)


def main_hall(m):
    u0, u1 = HALL
    eave = 6.6
    front = spread(u0 + 1.0, u1 - 1.0, 9, 3.3, 0.1, 4.6, 3, 4)
    walls(m, "CreamWall", u0, u1, 0.0, DEPTH, 0.0, eave, front, spread(u0, u1, 9, 3.4, 0.15, 3.9, 3, 3), **DOORS)
    # Pointed heads over the tall windows
    for a, b, *_ in front:
        c = (a + b) / 2
        m.poly("DarkWindow", [(a, -0.05, 4.75), (b, -0.05, 4.75), (c, -0.05, 6.0)])
        for u in (a, b):
            m.beam("OrangeFrame", (u, -0.08, 4.7), (c, -0.08, 6.05), 0.12, 0.2)
            m.box("OrangeFrame", u - 0.12, u + 0.12, -0.14, 0.0, 0.0, 4.75, skip="YzZ")
    bands(m, "Salmon", u0, u1, 0.0, DEPTH, 0.0, 0.7, 0.08, "f")
    m.box("Soffit", u0 - 2.0, u1 + 2.0, -2.0, DEPTH - 0.4, eave, eave + 0.12, skip="Z")
    flared_fascia(m, u0 - 2.0, u1 + 2.0, -2.0, DEPTH - 0.4, eave)
    joglo_roof(m, u0 - 1.8, u1 + 1.8, -1.8, DEPTH - 0.6, eave + 0.9, 10.2, 17.0, 6.2)


def wing(m, u0, u1, count):
    eave = 4.9
    openings = [(a, b, 0.9 if i % 3 else 0.1, 3.4, 2, 3) for i, (a, b, *_) in enumerate(spread(u0, u1, count, 2.0, 0, 1))]
    walls(m, "CreamWall", u0, u1, 3.0, DEPTH, 0.0, eave, openings, spread(u0, u1, count, 2.2, 0.15, 3.4, 2, 3),
          spread(4.0, DEPTH, 4, 1.8, 0.9, 3.4, 2, 3), spread(4.0, DEPTH, 4, 1.8, 0.9, 3.4, 2, 3), **STYLE)
    bands(m, "Salmon", u0, u1, 3.0, DEPTH, 0.0, 0.7, 0.08)
    bands(m, "OrangeFrame", u0, u1, 3.0, DEPTH, 3.7, 3.95, 0.06)
    # Covered walk along the street front
    m.poly("GreenMetal", [(u0, 0.4, 3.9), (u1, 0.4, 3.9), (u1, 3.0, 4.6), (u0, 3.0, 4.6)])
    m.poly("Soffit", [(u1, 0.4, 3.82), (u0, 0.4, 3.82), (u0, 3.0, 4.5), (u1, 3.0, 4.5)])
    m.box("Salmon", u0, u1, 0.3, 0.45, 3.65, 3.95)
    posts(m, "CreamWall", steps_between(u0 + 0.5, u1 - 0.5, 5.0), 0.8, 0.0, 3.8, 0.36)
    hip_roof(m, "GreenMetal", u0, u1, 3.0, DEPTH, eave, 10.4, over=0.9, trim="Salmon", ridge_mat="GreenSeam", courses=9)


def porch(m):
    u0, u1, v0, top = -36.0, 10.0, -9.0, 5.2
    m.box("Soffit", u0, u1, v0, -0.2, top, top + 0.14, skip="Z")
    m.poly("GreenMetal", [(u0, v0, top + 0.8), (u1, v0, top + 0.8), (u1, -0.2, top + 1.3), (u0, -0.2, top + 1.3)])
    flared_fascia(m, u0, u1, v0, -0.4, top)
    for u in steps_between(u0 + 1.4, u1 - 1.4, 7.2):
        for v in (v0 + 1.2,):
            m.box("StonePillar", u - 0.55, u + 0.55, v - 0.55, v + 0.55, 0.0, 3.6, skip="z")
            m.box("CreamWall", u - 0.4, u + 0.4, v - 0.4, v + 0.4, 3.6, top, skip="zZ")
            m.box("Salmon", u - 0.62, u + 0.62, v - 0.62, v + 0.62, 3.5, 3.72)
        m.box("LampGlow", u + 2.4, u + 4.6, -4.8, -4.4, top - 0.06, top, skip="Z")
    # Drive-through in the middle under a grey pyramid roof
    c, half = -12.0, 7.5
    for u in (c - 6.2, c + 6.2):
        for v in (-15.8, -10.2):
            m.box("StonePillar", u - 0.7, u + 0.7, v - 0.7, v + 0.7, 0.0, 4.6, skip="z")
            m.box("Salmon", u - 0.8, u + 0.8, v - 0.8, v + 0.8, 4.4, 4.65)
            m.box("CreamWall", u - 0.5, u + 0.5, v - 0.5, v + 0.5, 4.6, 6.2, skip="zZ")
    m.box("Soffit", c - half, c + half, -17.2, -8.6, 6.2, 6.34, skip="Z")
    flared_fascia(m, c - half, c + half, -17.2, -8.6, 6.2, 1.0, 0.55)
    hip_roof(m, "GreyRoof", c - half + 0.4, c + half - 0.4, -16.8, -9.0, 7.2, 11.2, over=0.0, ridge_mat="GreenSeam", courses=6, steep=1.7)
    cylinder(m, "OrangeFrame", c, -12.9, 11.1, 12.2, 0.16, 0.02, 8, cap=False)
    m.box("SignRed", c - 5.6, c + 5.6, -17.72, -17.42, 6.2, 7.5)
    m.text("SignWhite", "SURABAYA PASARTURI", 0.86, (c, -17.76, 6.52), 0.1, facing="-Y")


def forecourt(m):
    """Stone wall with the name in large letters at the street."""
    m.box("StonePillar", -27.0, 3.0, -46.0, -45.0, 0.0, 1.5, skip="z")
    m.box("Salmon", -27.2, 3.2, -46.1, -44.9, 1.5, 1.65)
    m.text("SignBlue", "Surabaya Pasarturi", 2.6, (-12.0, -45.5, 1.85), 0.4, facing="-Y")
    for u in (-31.0, 7.0):
        potted_tree(m, "Salmon", "Leaves", "Trunk", u, -45.5, 3.0)
    flag_pole(m, "ShedSteel", 18.0, -14.0, 0.0, 11.0, "FlagRed", "SignWhite")


def model(m):
    m.material("CreamWall", "#efe6cf", 0.85)
    m.material("Salmon", "#d98b66", 0.75)
    m.material("OrangeFrame", "#c8693a", 0.6)
    m.material("Soffit", "#e8e2d4", 0.85)
    m.material("GreenMetal", "#3f7a55", 0.55, 0.15)
    m.material("GreenSeam", "#326447", 0.55, 0.15)
    m.material("GreyRoof", "#82888b", 0.7)
    m.material("StonePillar", "#8c857a", 0.95)
    m.material("DarkWindow", "#2d383d", 0.2, 0.3)
    m.material("HallWindow", "#4b4a40", 0.22, 0.2)
    m.material("LampGlow", "#fff1c4", 0.5)
    m.material("SignRed", "#a3221f", 0.5)
    m.material("SignWhite", "#f6f5f0", 0.5)
    m.material("SignBlue", "#1f56a5", 0.45)
    m.material("ShedRoof", "#8f979b", 0.6, 0.2)
    m.material("ShedCeiling", "#bcc2c4", 0.8)
    m.material("ShedSteel", "#70848f", 0.5, 0.3)
    m.material("Leaves", "#3d7a3a", 0.9)
    m.material("Trunk", "#6b5440", 0.9)
    m.material("FlagRed", "#d3262b", 0.7)
    with m.placed(-9.0 - DEPTH, 0.0, "-X"):
        main_hall(m)
        wing(m, -66.0, HALL[0], 8)
        wing(m, HALL[1], 69.0, 14)
        porch(m)
        forecourt(m)
        platform_shed(m, "ShedRoof", "ShedCeiling", "ShedSteel", -80.0, 71.0, DEPTH + 0.5, DEPTH + 11.25, 7.7, 10.4)


if __name__ == "__main__":
    run_station("surabaya_pasarturi", model)
