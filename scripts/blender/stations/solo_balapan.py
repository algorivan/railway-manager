"""
Solo Balapan: the southern building on the street, with its patterned entrance porch, the hall with
the small tower behind it and the open pavilion to the west.

The plan follows OpenStreetMap; shapes follow photographs on Wikimedia Commons, used as reference
only. Heights are estimates, the long wings are simplified and logos are left out.

Usage: blender --background --python scripts/blender/stations/solo_balapan.py -- [--samples 64]
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from building_shapes import (  # noqa: E402
    back_wall, bands, cylinder, disc, front_wall, gable_roof, hip_roof, left_wall, posts, right_wall,
    spread, steps_between, walls,
)
from station_kit import run_station  # noqa: E402

BACK = 18.2  # platform side
PORCH = 9.25  # centre of the entrance porch along the tracks
STYLE = {"frame": "WindowBar", "glass": "HallWindow", "reveal": 0.25}


def patterned_pier(m, u, v, half, top):
    """Square pier with the diamond pattern of the entrance porch."""
    m.box("StoneBase", u - half - 0.12, u + half + 0.12, v - half - 0.12, v + half + 0.12, 0.0, 0.9, skip="z")
    m.box("PierCream", u - half, u + half, v - half, v + half, 0.9, top, skip="zZ")
    rows = 7
    height = (top - 1.1) / rows
    for k in range(rows):
        z = 1.0 + height * (k + 0.5)
        for size, mat, out in ((0.88, "PatternBrown", 0.02), (0.46, "PatternGold", 0.035)):
            du, dz = half * size, height * 0.5 * size
            m.poly(mat, [(u - du, v - half - out, z), (u, v - half - out, z - dz), (u + du, v - half - out, z), (u, v - half - out, z + dz)])
            for side in (-1, 1):
                corners = [(u + side * (half + out), v - du, z), (u + side * (half + out), v, z - dz), (u + side * (half + out), v + du, z), (u + side * (half + out), v, z + dz)]
                m.poly(mat, corners if side > 0 else corners[::-1])
    m.box("PatternBrown", u - half - 0.1, u + half + 0.1, v - half - 0.1, v + half + 0.1, top - 0.2, top, skip="zZ")


def entrance_porch(m):
    u0, u1, v0, v1 = PORCH - 4.75, PORCH + 4.75, -9.4, -1.0
    for u in (u0 + 0.75, u1 - 0.75):
        for v in (v0 + 0.75, v1 - 0.75):
            patterned_pier(m, u, v, 0.62, 5.1)
    m.box("WhiteTrim", u0 - 0.35, u1 + 0.35, v0 - 0.35, v1 + 0.3, 5.1, 6.35)
    bands(m, "PatternBrown", u0 - 0.35, u1 + 0.35, v0 - 0.35, v1 + 0.3, 5.1, 5.26, 0.05, "b")
    bands(m, "PatternBrown", u0 - 0.35, u1 + 0.35, v0 - 0.35, v1 + 0.3, 6.2, 6.4, 0.08, "b")
    m.text("SignBlue", "SOLO BALAPAN", 0.86, (PORCH, v0 - 0.38, 5.72), 0.14, facing="-Y")
    for u in steps_between(u0 + 0.2, u1 - 0.2, 0.62):  # carved fringe under the eave
        m.poly("PatternGold", [(u - 0.26, v0 - 0.37, 5.1), (u, v0 - 0.37, 4.82), (u + 0.26, v0 - 0.37, 5.1)])
    # Two-step pyramid roof with a finial
    cu, cv = PORCH, (v0 + v1) / 2
    hip_roof(m, "RedTile", u0 - 0.3, u1 + 0.3, v0 - 0.3, v1 + 0.3, 6.4, 8.1, over=0.9, trim="WhiteTrim", ridge_mat="TileRidge", courses=6)
    hip_roof(m, "RedTile", cu - 2.3, cu + 2.3, cv - 2.1, cv + 2.1, 7.5, 10.6, over=0.35, trim="WhiteTrim", ridge_mat="TileRidge", courses=8)
    cylinder(m, "PatternGold", cu, cv, 10.4, 10.9, 0.3, 0.2, 8)
    cylinder(m, "PatternGold", cu, cv, 10.9, 11.9, 0.16, 0.02, 8)
    for i in range(2):
        m.box("StoneBase", u0 + 1.6, u1 - 1.6, v0 - 0.5 - i * 0.4, v1, 0.0, 0.26 - i * 0.12, skip="z")


def tower(m):
    """Raised room over the entrance with a hipped roof and a white crest."""
    u0, u1, v0, v1 = PORCH - 5.0, PORCH + 5.0, 3.0, 13.0
    walls(m, "WhiteWall", u0, u1, v0, v1, 7.0, 10.9, spread(u0 + 0.8, u1 - 0.8, 4, 1.5, 8.4, 10.1, 2, 2), spread(u0 + 0.8, u1 - 0.8, 4, 1.5, 8.4, 10.1, 2, 2),
          spread(v0 + 0.8, v1 - 0.8, 4, 1.5, 8.4, 10.1, 2, 2), spread(v0 + 0.8, v1 - 0.8, 4, 1.5, 8.4, 10.1, 2, 2), **STYLE)
    bands(m, "WhiteTrim", u0, u1, v0, v1, 10.6, 10.95, 0.25)
    hip_roof(m, "RedTile", u0, u1, v0, v1, 10.9, 13.4, over=1.1, trim="WhiteTrim", ridge_mat="TileRidge", courses=8, steep=0.72)
    m.box("WhiteTrim", PORCH - 1.7, PORCH + 1.7, 7.0, 9.0, 12.6, 13.9)
    m.box("GrilleDark", PORCH - 1.4, PORCH + 1.4, 6.95, 7.0, 12.95, 13.55, skip="Y")
    hip_roof(m, "RedTile", PORCH - 1.7, PORCH + 1.7, 7.0, 9.0, 13.9, 14.7, over=0.35, trim="WhiteTrim", ridge_mat="TileRidge")


def main_hall(m):
    u0, middle, u1 = -32.0, 3.0, 25.0
    # Stone cladding and glass behind the flat canopy
    openings = spread(u0, 3.4, 9, 2.9, 0.15, 3.5, 3, 2) + [(PORCH - 3.4, PORCH + 3.4, 0.1, 3.6, 6, 2)] + spread(15.2, u1, 3, 2.5, 0.15, 3.5, 3, 2)
    front_wall(m, "StoneClad", u0, u1, 0.0, 0.0, 4.2, openings, **STYLE)
    front_wall(m, "WhiteWall", u0, u1, 0.0, 4.2, 6.6, spread(u0, 3.4, 9, 2.6, 5.35, 6.2, 4, 1) + spread(15.2, u1, 3, 2.4, 5.35, 6.2, 4, 1), **STYLE)
    side = spread(0.0, BACK, 4, 2.2, 1.0, 3.3, 2, 2)
    left_wall(m, "WhiteWall", u0, 0.0, BACK, 0.0, 6.6, side, **STYLE)
    right_wall(m, "WhiteWall", u1, 0.0, BACK, 0.0, 6.6, side, **STYLE)
    back_wall(m, "WhiteWall", u0, u1, BACK, 0.0, 6.6, spread(u0, u1, 11, 2.6, 0.15, 3.3, 3, 2), **STYLE)

    # West part: steel shed with sun slats; east part: tiled roof
    gable_roof(m, "SteelRoof", u0, middle, 0.0, BACK, 6.6, 10.2, over_eave=1.3, over_end=0.7, wall="WhiteWall", trim="WhiteTrim")
    for u in steps_between(u0, middle - 0.4, 2.7):
        drop = 3.6 / (BACK / 2) * 1.3
        for v in (-1.3, BACK + 1.3):
            m.beam("RoofSeam", (u, v, 6.63 - drop), (u, BACK / 2, 10.23), 0.1, 0.07)
    for k in range(5):
        m.box("SlatGrey", u0 + 0.5, middle - 1.0, -0.62, -0.5, 5.32 + k * 0.22, 5.42 + k * 0.22)
    hip_roof(m, "RedTile", middle, u1, 0.0, BACK, 6.6, 10.6, over=1.2, trim="WhiteTrim", ridge_mat="TileRidge", courses=12)
    tower(m)

    # Flat concrete canopy band on slim posts
    for a, b in ((u0 - 1.0, PORCH - 5.1), (PORCH + 5.1, u1 + 1.0)):
        m.box("WhiteTrim", a, b, -5.5, 0.0, 4.05, 5.05)
        m.box("SignBlue", a, b, -5.54, -5.5, 4.25, 4.45, skip="Y")
        posts(m, "PostGrey", steps_between(a + 1.2, b - 1.2, 5.4), -4.7, 0.0, 4.05, 0.38)
        for u in steps_between(a + 2.4, b - 2.4, 5.4):
            m.box("LampGlow", u - 0.6, u + 0.6, -2.9, -2.6, 4.0, 4.05, skip="Z")
    m.box("WhiteTrim", PORCH - 5.1, PORCH + 5.1, -1.0, 0.0, 4.05, 5.05)
    disc(m, "ClockFace", 20.5, -5.6, 5.9, 0.75)
    m.box("PostGrey", 20.4, 20.6, -5.5, -5.3, 5.05, 5.4, skip="z")


def pavilion(m):
    """Open pendopo with a steep two-tier roof."""
    u0, u1, v0, v1 = -52.0, -34.5, -11.0, 4.5
    m.box("StoneBase", u0 + 0.6, u1 - 0.6, v0 + 0.6, v1 - 0.6, 0.0, 0.3, skip="z")
    for u in steps_between(u0 + 1.4, u1 - 1.4, 5.0):
        for v in steps_between(v0 + 1.4, v1 - 1.4, 6.4):
            m.box("Timber", u - 0.17, u + 0.17, v - 0.17, v + 0.17, 0.3, 4.0, skip="zZ")
            m.box("StoneBase", u - 0.3, u + 0.3, v - 0.3, v + 0.3, 0.3, 0.75, skip="z")
    m.box("CeilingTimber", u0, u1, v0, v1, 3.95, 4.1, skip="Z")
    bands(m, "Timber", u0 + 0.9, u1 - 0.9, v0 + 0.9, v1 - 0.9, 3.55, 3.95, 0.12)
    hip_roof(m, "RedTile", u0, u1, v0, v1, 4.1, 6.4, over=0.8, trim="WhiteTrim", ridge_mat="TileRidge", courses=9)
    cu, cv = (u0 + u1) / 2, (v0 + v1) / 2
    hip_roof(m, "RedTile", cu - 4.6, cu + 4.6, cv - 3.6, cv + 3.6, 5.6, 9.4, over=0.3, trim="WhiteTrim", ridge_mat="TileRidge", courses=9, steep=0.8)


def long_wing(m, u0, u1, v0, eave, ridge, count):
    openings = spread(u0, u1, count, 2.0, 1.0, 3.1, 2, 2)
    walls(m, "WhiteWall", u0, u1, v0, BACK, 0.0, eave, openings, spread(u0, u1, count, 1.9, 0.15, 3.0, 2, 2), **STYLE)
    bands(m, "StoneClad", u0, u1, v0, BACK, 0.0, 0.8, 0.06)
    gable_roof(m, "RedTile", u0, u1, v0, BACK, eave, ridge, over_eave=1.0, wall="WhiteWall", trim="WhiteTrim", courses=9)
    for u in steps_between(u0 + 3, u1 - 3, 7.5):
        m.box("PostGrey", u - 0.1, u + 0.1, v0 - 1.0, v0 - 0.85, 0.0, eave - 0.45, skip="zZ")


def model(m):
    m.material("WhiteWall", "#efeee9", 0.85)
    m.material("WhiteTrim", "#fafaf7", 0.7)
    m.material("WindowBar", "#d9d9d4", 0.55, 0.2)
    m.material("HallWindow", "#3a4850", 0.22, 0.25)
    m.material("StoneClad", "#a89b86", 0.9)
    m.material("StoneBase", "#7d7a74", 0.9)
    m.material("PierCream", "#efe3c4", 0.8)
    m.material("PatternBrown", "#7a3b22", 0.7)
    m.material("PatternGold", "#d9a63c", 0.55, 0.15)
    m.material("SignBlue", "#1d3f86", 0.5)
    m.material("RedTile", "#a84f2d", 0.84)
    m.material("TileRidge", "#8a4024", 0.84)
    m.material("SteelRoof", "#7c858b", 0.55, 0.25)
    m.material("RoofSeam", "#929a9f", 0.55, 0.25)
    m.material("SlatGrey", "#a9afb3", 0.5, 0.3)
    m.material("GrilleDark", "#5b6063", 0.85)
    m.material("PostGrey", "#8b9195", 0.55, 0.2)
    m.material("Timber", "#6b3f25", 0.75)
    m.material("CeilingTimber", "#8a5b38", 0.8)
    m.material("LampGlow", "#fff1c4", 0.5)
    m.material("ClockFace", "#fbfbf6", 0.4)
    with m.placed(-26.8, 0.0, "-X"):
        main_hall(m)
        entrance_porch(m)
        pavilion(m)
        long_wing(m, -84.0, -32.0, 7.0, 4.6, 8.0, 12)


if __name__ == "__main__":
    run_station("solo_balapan", model)
