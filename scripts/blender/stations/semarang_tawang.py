"""
Semarang Tawang: the colonial building with its arched porch, the tall tiled hall and the white dome
on an octagonal drum, between two long low wings.

The plan follows OpenStreetMap; shapes follow photographs on Wikimedia Commons, used as reference
only. Heights are estimates and logos are left out.

Usage: blender --background --python scripts/blender/stations/semarang_tawang.py -- [--samples 64]
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from building_shapes import (  # noqa: E402
    arch, back_wall, bands, cylinder, dome, flat_roof, front_wall, gable_roof, hip_roof, left_wall,
    right_wall, spread, steps_between, walls,
)
from station_kit import run_station  # noqa: E402

BACK = 23.6  # platform side
CENTER = 11.6  # middle of the porch and dome along the tracks
STYLE = {"frame": "WindowBar", "glass": "TallWindow", "reveal": 0.3}


def tile_line(m, u0, u1, v, z, size=0.32):
    """Band of glazed tiles in alternating green and yellow."""
    m.box("TileGreen", u0, u1, v - 0.05, v, z, z + size, skip="Y")
    count = max(1, round((u1 - u0) / (size * 2)))
    step = (u1 - u0) / count
    for i in range(count):
        u = u0 + step * (i + 0.5)
        m.poly("TileYellow", [(u - size * 0.42, v - 0.06, z + size / 2), (u, v - 0.06, z + 0.03), (u + size * 0.42, v - 0.06, z + size / 2), (u, v - 0.06, z + size - 0.03)])


def porch(m):
    c, half, v0, top = CENTER, 9.2, -6.4, 5.4
    arches = [(c, 2.15, 2.35, 2.15), (c - 5.9, 1.5, 2.45, 1.5), (c + 5.9, 1.5, 2.45, 1.5)]
    front_wall(m, "WhiteWall", c - half, c + half, v0, 0.0, top, [(u - r, u + r, 0.0, spring + rise, 0, 0) for u, r, spring, rise in arches], reveal=0.55)
    for u, r, spring, rise in arches:
        arch(m, "WhiteWall", u, r, spring, rise, v0, 0.55, ring="RedBrick", ring_width=0.42, segments=14)
        for side in (-1, 1):
            m.box("Impost", u + side * (r + 0.34) - 0.34, u + side * (r + 0.34) + 0.34, v0 - 0.1, v0, spring - 0.28, spring, skip="Y")
    sides = [(v0 + 1.7, v0 + 4.7, 0.0, 3.95, 0, 0)]
    left_wall(m, "WhiteWall", c - half, v0, 0.0, 0.0, top, sides, reveal=0.55)
    right_wall(m, "WhiteWall", c + half, v0, 0.0, 0.0, top, sides, reveal=0.55)
    for a, b in ((c - half, c - 2.75), (c + 2.75, c + half)):
        tile_line(m, a, b, v0, 4.75)
    for u in (c - 3.35, c + 3.35, c - half + 0.55, c + half - 0.55):  # corner piers
        m.box("WhiteTrim", u - 0.5, u + 0.5, v0 - 0.16, v0, 0.0, top + 0.95, skip="Yz")
        m.box("Impost", u - 0.5, u + 0.5, v0 - 0.2, v0, 0.0, 0.85, skip="Yz")
        m.box("WhiteTrim", u - 0.62, u + 0.62, v0 - 0.28, v0 + 0.5, top + 0.85, top + 1.05)
        m.box("TileGreen", u - 0.26, u + 0.26, v0 - 0.2, v0 - 0.16, 4.72, 5.24, skip="Y")
    bands(m, "WhiteTrim", c - half, c + half, v0, 0.0, top - 0.2, top + 0.12, 0.2, "b")
    flat_roof(m, "FlatRoof", c - half, c + half, v0, 0.0, top + 0.1)
    # Balustrade
    for a, b in ((c - half + 1.1, c - 3.9), (c + 3.9, c + half - 1.1)):
        for u in steps_between(a, b, 0.42):
            m.box("WhiteTrim", u - 0.09, u + 0.09, v0 + 0.05, v0 + 0.22, top + 0.1, top + 0.72, skip="zZ")
        m.box("WhiteTrim", a - 0.2, b + 0.2, v0, v0 + 0.28, top + 0.72, top + 0.88)
    for side in (-1, 1):
        for v in steps_between(v0 + 0.8, -0.4, 0.42):
            m.box("WhiteTrim", c + side * (half - 0.14) - 0.09, c + side * (half - 0.14) + 0.09, v - 0.09, v + 0.09, top + 0.1, top + 0.72, skip="zZ")
        m.box("WhiteTrim", c + side * (half - 0.14) - 0.14, c + side * (half - 0.14) + 0.14, v0 + 0.5, 0.0, top + 0.72, top + 0.88)
    m.box("SignBoard", c - 2.85, c + 2.85, v0 - 0.1, v0 + 0.12, top + 0.02, top + 0.95)
    m.text("WhiteLetter", "SEMARANG TAWANG", 0.56, (c, v0 - 0.12, top + 0.48), 0.06, facing="-Y")
    for i in range(3):
        m.box("StoneBase", c - 8.4 + i * 0.2, c + 8.4 - i * 0.2, v0 - 1.1 + i * 0.36, v0, 0.0, 0.1 + i * 0.09, skip="z")


def hall(m):
    c, half, depth, eave = CENTER, 8.9, 17.0, 10.7
    windows = [(c, 1.55, 8.0, 1.2), (c - 5.2, 1.15, 7.9, 1.0), (c + 5.2, 1.15, 7.9, 1.0)]
    openings = [(u - r, u + r, 6.55, spring + rise, 3, 3) for u, r, spring, rise in windows]
    doors = [(c - 1.7, c + 1.7, 0.1, 3.7, 3, 2), (c - 6.9, c - 4.9, 0.9, 3.3, 2, 2), (c + 4.9, c + 6.9, 0.9, 3.3, 2, 2)]
    front_wall(m, "WhiteWall", c - half, c + half, 0.0, 0.0, eave, doors + openings, **STYLE)
    for u, r, spring, rise in windows:
        arch(m, "WhiteWall", u, r, spring, rise, 0.0, 0.3, ring="RedBrick", ring_width=0.3, segments=12)
        m.box("WhiteTrim", u - r - 0.3, u + r + 0.3, -0.18, 0.0, 6.35, 6.55, skip="Y")
    high = [(depth * 0.5 - 1.4, depth * 0.5 + 1.4, 6.9, 9.0, 3, 2)]
    left_wall(m, "WhiteWall", c - half, 0.0, depth, 0.0, eave, high, **STYLE)
    right_wall(m, "WhiteWall", c + half, 0.0, depth, 0.0, eave, high, **STYLE)
    back_wall(m, "WhiteWall", c - half, c + half, depth, 0.0, eave, spread(c - half + 1, c + half - 1, 3, 2.4, 6.9, 9.0, 3, 2), **STYLE)
    tile_line(m, c - half, c + half, 0.0, 9.75)
    bands(m, "WhiteTrim", c - half, c + half, 0.0, depth, 10.25, 10.5, 0.14)
    for u in steps_between(c - half + 0.3, c + half - 0.3, 1.18):  # eave brackets
        m.box("Timber", u - 0.09, u + 0.09, -0.95, 0.0, 10.38, 10.62, skip="Y")
    for side in (-1, 1):
        for v in steps_between(0.6, depth - 0.6, 1.3):
            m.box("Timber", c + side * half, c + side * (half + 0.95), v - 0.09, v + 0.09, 10.38, 10.62)
    hip_roof(m, "RedTile", c - half, c + half, 0.0, depth, eave, 14.4, over=1.15, trim="WhiteTrim", ridge_mat="TileRidge", courses=14, steep=0.95)

    # Octagonal drum with windows and the white dome
    cv, r = depth / 2, 3.5
    cylinder(m, "WhiteTrim", c, cv, 12.3, 12.95, r + 0.35, r + 0.35, 8)
    cylinder(m, "DrumWindow", c, cv, 12.9, 15.0, r - 0.12, r - 0.12, 8, cap=False)
    cylinder(m, "WhiteTrim", c, cv, 15.0, 15.45, r + 0.25, r + 0.45, 8)
    ring = [(c + r * x, cv + r * y) for x, y in ((1, 0), (0.7071, 0.7071), (0, 1), (-0.7071, 0.7071), (-1, 0), (-0.7071, -0.7071), (0, -1), (0.7071, -0.7071))]
    for (ua, va), (ub, vb) in zip(ring, ring[1:] + ring[:1]):
        m.box("WhiteTrim", ua - 0.24, ua + 0.24, va - 0.24, va + 0.24, 12.9, 15.0, skip="zZ")
        for t in (0.25, 0.5, 0.75):
            m.beam("WhiteTrim", (ua + (ub - ua) * t, va + (vb - va) * t, 12.9), (ua + (ub - ua) * t, va + (vb - va) * t, 15.0), 0.12, 0.12)
        m.beam("WhiteTrim", (ua, va, 14.1), (ub, vb, 14.1), 0.1, 0.1)
    dome(m, "DomeWhite", c, cv, 15.45, r + 0.2, 2.9, 24, 7)
    cylinder(m, "WhiteTrim", c, cv, 18.25, 18.75, 0.35, 0.28, 10)
    cylinder(m, "Impost", c, cv, 18.75, 20.2, 0.08, 0.02, 8)


def wing(m, u0, u1, count):
    """Long low wing with a black steel verandah and a band of frosted glass above it."""
    v0, eave, ridge = 1.6, 5.0, 10.0
    front = spread(u0, u1, count, 2.2, 0.15, 2.9, 2, 2)
    walls(m, "WhiteWall", u0, u1, v0, BACK, 0.0, eave, front, spread(u0, u1, count, 2.2, 0.15, 3.0, 2, 2), spread(v0, BACK, 4, 1.8, 1.0, 3.0, 2, 2), spread(v0, BACK, 4, 1.8, 1.0, 3.0, 2, 2), **STYLE)
    m.box("FrostedGlass", u0 + 0.3, u1 - 0.3, v0 - 0.07, v0 - 0.02, 3.3, 4.85, skip="Y")
    for u in steps_between(u0 + 0.3, u1 - 0.3, 1.45):
        m.box("BlackSteel", u - 0.04, u + 0.04, v0 - 0.11, v0 - 0.02, 3.3, 4.85, skip="YzZ")
    for z in (3.26, 4.05, 4.82):
        m.box("BlackSteel", u0 + 0.3, u1 - 0.3, v0 - 0.12, v0 - 0.02, z, z + 0.08, skip="Y")
    m.poly("VerandahRoof", [(u0, v0 - 3.4, 2.95), (u1, v0 - 3.4, 2.95), (u1, v0, 3.28), (u0, v0, 3.28)])
    m.poly("VerandahRoof", [(u0, v0, 3.22), (u1, v0, 3.22), (u1, v0 - 3.4, 2.89), (u0, v0 - 3.4, 2.89)])
    m.box("BlackSteel", u0, u1, v0 - 3.46, v0 - 3.34, 2.72, 2.98)
    for u in steps_between(u0 + 0.6, u1 - 0.6, 5.8):
        m.box("BlackSteel", u - 0.08, u + 0.08, v0 - 3.4, v0 - 3.24, 0.0, 2.8, skip="zZ")
        for side in (-1, 1):
            m.beam("BlackSteel", (u, v0 - 3.32, 2.1), (u + side * 0.7, v0 - 3.32, 2.8), 0.07, 0.07)
    bands(m, "Impost", u0, u1, v0, BACK, 0.0, 0.7, 0.06, "lr")
    gable_roof(m, "RedTile", u0, u1, v0, BACK, eave, ridge, over_eave=1.0, wall="WhiteWall", trim="WhiteTrim", courses=14)
    mid = (v0 + BACK) / 2
    for u in steps_between(u0 + 9, u1 - 9, 17.0):  # roof ventilators
        m.box("WhiteWall", u - 1.7, u + 1.7, mid - 0.9, mid + 0.9, ridge - 0.6, ridge + 0.65, skip="z")
        for k in range(4):
            m.box("Timber", u - 1.55, u + 1.55, mid - 0.96, mid - 0.9, ridge - 0.12 + k * 0.18, ridge - 0.02 + k * 0.18, skip="Y")
        gable_roof(m, "RedTile", u - 1.7, u + 1.7, mid - 0.9, mid + 0.9, ridge + 0.65, ridge + 1.35, over_eave=0.4, over_end=0.35, wall="WhiteWall", trim="WhiteTrim")


def back_link(m):
    """Low part between the hall and the platform."""
    a, b, v0 = CENTER - 9.2, CENTER + 9.2, 17.0
    back_wall(m, "WhiteWall", a, b, BACK, 0.0, 5.4, spread(a, b, 3, 3.4, 0.1, 3.8, 3, 2), **STYLE)
    flat_roof(m, "FlatRoof", a, b, v0, BACK, 5.4)
    m.box("WhiteTrim", a, b, BACK - 0.2, BACK + 0.15, 5.2, 5.8)


def model(m):
    m.material("WhiteWall", "#f2f0ea", 0.85)
    m.material("WhiteTrim", "#fbfaf6", 0.7)
    m.material("DomeWhite", "#f4f4f1", 0.55)
    m.material("FlatRoof", "#939491", 0.93)
    m.material("WindowBar", "#e6e4dc", 0.6)
    m.material("TallWindow", "#3a4950", 0.22, 0.25)
    m.material("DrumWindow", "#6e7f86", 0.25, 0.2)
    m.material("FrostedGlass", "#c9d6d8", 0.4)
    m.material("RedBrick", "#a8452f", 0.85)
    m.material("TileGreen", "#2f7a58", 0.35)
    m.material("TileYellow", "#e2b93f", 0.35)
    m.material("Impost", "#2f3132", 0.6)
    m.material("StoneBase", "#7c7974", 0.9)
    m.material("SignBoard", "#1f3f73", 0.5)
    m.material("WhiteLetter", "#ffffff", 0.5)
    m.material("RedTile", "#a34a2b", 0.84)
    m.material("TileRidge", "#853c23", 0.84)
    m.material("Timber", "#5a4031", 0.8)
    m.material("BlackSteel", "#26292b", 0.5, 0.35)
    m.material("VerandahRoof", "#8f979b", 0.55, 0.2)
    with m.placed(-32.4, 0.0, "-X"):
        porch(m)
        hall(m)
        back_link(m)
        wing(m, -91.0, CENTER - 9.2, 18)
        wing(m, CENTER + 9.2, 87.0, 13)


if __name__ == "__main__":
    run_station("semarang_tawang", model)
