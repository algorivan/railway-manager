"""
Yogyakarta: the old station building between the tracks, with its Art Deco front towards the open
end, and the long building on the street side of track 1.

Coordinates are the game's: x runs across the tracks and y is minus the game's z. The plan follows
OpenStreetMap; shapes follow photographs on Wikimedia Commons, used as reference only. Heights are
estimates, the street building is simplified and logos are left out.

Usage: blender --background --python scripts/blender/stations/yogyakarta.py -- [--samples 64]
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from building_shapes import (  # noqa: E402
    arch, back_wall, bands, barrel_roof, flag_pole, flat_roof, gable_roof, hip_roof, left_wall,
    parapet, potted_tree, right_wall, spread, steps_between, walls,
)
from station_kit import run_station  # noqa: E402

FRONT_Z = 64.0  # game z of the Art Deco front
CENTER_X = 30.8  # keep in step with src/three3d/yogyakartaStation.ts
HALF = 9.2
STYLE = {"frame": "WindowBar", "glass": "TallWindow", "reveal": 0.25}


def louvres(m, u0, u1, v, z0, z1, count, mat="DarkLouvre"):
    """Group of slim vertical windows with rounded stone strips between them."""
    step = (u1 - u0) / count
    for i in range(count):
        a, b = u0 + step * (i + 0.16), u0 + step * (i + 0.84)
        m.poly(mat, [(a, v - 0.02, z0), (b, v - 0.02, z0), (b, v - 0.02, z1), (a, v - 0.02, z1)])
        mid = (a + b) / 2
        m.box("BrassBar", mid - 0.03, mid + 0.03, v - 0.06, v - 0.02, z0, z1, skip="Yz")
        for z in steps_between(z0, z1, 0.62)[1:-1]:
            m.box("BrassBar", a, b, v - 0.05, v - 0.02, z - 0.02, z + 0.02, skip="Y")
    for i in range(count + 1):
        u = u0 + step * i
        m.box("WhiteWall", u - step * 0.16, u + step * 0.16, v - 0.14, v, z0 - 0.05, z1 + 0.05, skip="Y")


def pierced_panel(m, u0, u1, v, z0, z1, cols, rows):
    """Ornamental concrete grille: dark openings in a white panel."""
    m.box("WhiteTrim", u0 - 0.06, u1 + 0.06, v - 0.08, v, z0 - 0.06, z1 + 0.06, skip="Y")
    du, dz = (u1 - u0) / cols, (z1 - z0) / rows
    for i in range(cols):
        for k in range(rows):
            cu, cz = u0 + du * (i + 0.5), z0 + dz * (k + 0.5)
            a, b = du * 0.36, dz * 0.4
            m.poly("GrilleDark", [(cu - a, v - 0.09, cz), (cu, v - 0.09, cz - b), (cu + a, v - 0.09, cz), (cu, v - 0.09, cz + b)])


def art_deco_front(m):
    wing, middle, depth = 8.6, 10.4, 13.0
    walls(m, "WhiteWall", -HALF, HALF, 0.0, depth, 0.0, wing, left=spread(1.0, depth - 0.5, 3, 1.8, 1.2, 3.0, 3, 2) + spread(1.0, depth - 0.5, 3, 1.8, 4.2, 6.6, 3, 4),
          right=spread(1.0, depth - 0.5, 3, 1.8, 1.2, 3.0, 3, 2) + spread(1.0, depth - 0.5, 3, 1.8, 4.2, 6.6, 3, 4), **STYLE)
    flat_roof(m, "FlatRoof", -HALF, HALF, 0.0, depth, wing - 0.6)
    parapet(m, "WhiteWall", -HALF, HALF, 0.0, depth, wing - 0.6, wing)
    bands(m, "WhiteTrim", -HALF, HALF, 0.0, depth, wing - 0.12, wing + 0.12, 0.16)
    bands(m, "WhiteTrim", -HALF, HALF, 0.0, depth, wing - 1.15, wing - 1.0, 0.1)
    bands(m, "WhiteTrim", -HALF, HALF, 0.0, depth, 0.0, 0.75, 0.14)
    for side in (-1, 1):
        for u in steps_between(3.95, HALF - 0.2, 0.4):  # small dentils in the parapet
            m.box("WhiteTrim", side * u - 0.1, side * u + 0.1, -0.06, 0.0, wing - 0.95, wing - 0.2, skip="YzZ")
        c = side * 6.4
        m.box("WhiteTrim", c - 1.7, c + 1.7, -0.1, 0.0, 0.9, 6.9, skip="Y")
        for k in (-1, 0, 1):
            pierced_panel(m, c + k * 1.02 - 0.36, c + k * 1.02 + 0.36, -0.1, 3.95, 6.55, 2, 9)
        louvres(m, c - 1.5, c + 1.5, -0.1, 1.15, 3.0, 3)
        m.box("WhiteTrim", c - 1.8, c + 1.8, -0.28, -0.1, 0.85, 1.0, skip="Y")

    # Raised middle part with flanking piers and a low pediment
    v0 = -0.9
    m.box("WhiteWall", -3.9, -2.75, v0, 1.0, 0.0, middle - 0.75, skip="z")
    m.box("WhiteWall", 2.75, 3.9, v0, 1.0, 0.0, middle - 0.75, skip="z")
    m.box("WhiteWall", -2.75, 2.75, v0 + 0.35, 1.0, 6.75, middle - 0.75, skip="z")
    top = [(-3.9, middle - 0.75), (3.9, middle - 0.75), (3.6, middle - 0.2), (0.0, middle + 0.45), (-3.6, middle - 0.2)]
    m.poly("WhiteWall", [(u, v0, z) for u, z in top])
    m.poly("WhiteWall", [(u, 6.0, z) for u, z in top][::-1])
    for (a, za), (b, zb) in zip(top[1:], top[2:] + top[:1]):
        m.poly("WhiteTrim", [(a, v0, za), (a, 6.0, za), (b, 6.0, zb), (b, v0, zb)])
    m.box("WhiteWall", -3.9, 3.9, 1.0, 6.0, wing - 0.6, middle - 0.75, skip="z")
    m.box("WhiteTrim", -4.05, 4.05, v0 - 0.12, v0, middle - 0.95, middle - 0.75, skip="Y")
    m.box("WhiteTrim", -0.55, 0.55, v0 + 0.2, v0 + 0.36, 8.35, 9.5, skip="Y")
    m.box("GrilleDark", -0.4, 0.4, v0 + 0.14, v0 + 0.2, 8.5, 9.35, skip="Y")
    m.text("SignOrange", "YOGYAKARTA", 0.8, (0.0, v0 + 0.27, 7.3), 0.16, facing="-Y")
    for side in (-1, 1):
        m.box("WhiteTrim", side * 3.3 - 0.42, side * 3.3 + 0.42, v0 - 0.12, v0, 0.0, 1.2, skip="Y")
        for k in range(3):
            m.box("WhiteTrim", side * 3.32 - 0.36 + k * 0.28, side * 3.32 - 0.24 + k * 0.28, v0 - 0.08, v0, 1.6, middle - 1.3, skip="Y")
        pierced_panel(m, side * 2.42 - 0.24, side * 2.42 + 0.24, v0 + 0.4, 3.9, 6.55, 1, 9)
        pierced_panel(m, side * 2.42 - 0.24, side * 2.42 + 0.24, v0 + 0.4, 0.6, 3.0, 1, 8)
    louvres(m, -2.05, 2.05, 0.0, 3.85, 6.6, 6)
    m.box("WhiteWall", -2.75, 2.75, v0 + 0.35, 0.0, 3.3, 3.75)
    m.box("WhiteTrim", -3.3, 3.3, v0 - 1.3, 0.0, 3.2, 3.42)
    m.box("LampGlow", -1.6, 1.6, v0 - 0.7, v0 - 0.5, 3.16, 3.2, skip="Z")
    m.poly("DoorWindow", [(-1.95, -0.03, 0.05), (1.95, -0.03, 0.05), (1.95, -0.03, 3.1), (-1.95, -0.03, 3.1)])
    for u in (-1.95, -0.98, 0.0, 0.98, 1.95):
        m.box("BrassBar", u - 0.05, u + 0.05, -0.12, -0.03, 0.05, 3.1, skip="Yz")
    m.box("BrassBar", -1.95, 1.95, -0.12, -0.03, 2.35, 2.43, skip="Y")
    for i in range(3):
        m.box("WhiteTrim", -2.75, 2.75, v0 - 0.3 - i * 0.35, v0 + 0.05, 0.0, 0.24 - i * 0.08, skip="z")
    flag_pole(m, "PostGreen", 3.2, 4.0, middle - 0.75, middle + 4.0)


def island_hall(m):
    """Hall behind the front with a shallow curved roof, then offices under tiled roofs."""
    v0, v1, eave = 13.0, 78.0, 6.2
    openings = spread(v0, v1, 13, 2.2, 1.05, 3.6, 2, 3) + spread(v0, v1, 13, 2.6, 4.5, 5.6, 3, 1)
    left_wall(m, "WhiteWall", -HALF, v0, v1, 0.0, eave, openings, **STYLE)
    right_wall(m, "WhiteWall", HALF, v0, v1, 0.0, eave, openings, **STYLE)
    line = barrel_roof(m, "HallRoof", "HallCeiling", -HALF, HALF, v0, v1, eave, 9.3, over=0.7)
    gable = [(u, z) for u, z in line if -HALF - 0.8 <= u <= HALF + 0.8]
    m.poly("WhiteWall", [(u, v1 - 0.1, z - 0.1) for u, z in gable][::-1])
    back_wall(m, "WhiteWall", -HALF, HALF, v1 - 0.1, 0.0, eave)
    for v in steps_between(v0 + 0.5, v1 - 0.5, 5.4):
        for (ua, za), (ub, zb) in zip(line, line[1:]):
            m.beam("RoofSeam", (ua, v, za + 0.03), (ub, v, zb + 0.03), 0.14, 0.08)
    for v in steps_between(22.0, 70.0, 12.0):  # ridge ventilators
        m.box("RoofSeam", -1.1, 1.1, v - 1.6, v + 1.6, 9.0, 9.75)
    for side in (-1, 1):
        m.box("PostGreen", side * HALF - 0.12, side * HALF + 0.12, v0, v1, 3.85, 4.15, skip="")
        for v in steps_between(v0 + 2.5, v1 - 2.5, 5.0):
            m.box("PostGreen", side * (HALF + 0.05) - 0.14, side * (HALF + 0.05) + 0.14, v - 0.14, v + 0.14, 0.0, eave, skip="zZ")
    for a, b, height, ridge in ((78.0, 98.0, 5.0, 8.4), (98.0, 118.0, 4.4, 7.4)):
        half = HALF - 0.8 if a < 90 else HALF - 2.2
        sides = spread(a, b, 5, 1.6, 1.05, 3.2, 2, 3)
        walls(m, "WhiteWall", -half, half, a, b, 0.0, height, back=spread(-half, half, 3, 1.8, 1.2, 3.2, 2, 3), left=sides, right=sides, **STYLE)
        hip_roof(m, "RedTile", -half, half, a, b, height, ridge, over=0.9, trim="WhiteTrim", ridge_mat="TileRidge", courses=8)


def forecourt(m):
    """Lawn, flag pole and potted trees between the tracks, in front of the Art Deco building."""
    m.box("WhiteTrim", -2.6, 2.6, -46.0, -12.0, 0.0, 0.22, skip="z")
    m.box("Lawn", -2.3, 2.3, -45.7, -12.3, 0.2, 0.3, skip="z")
    flag_pole(m, "WhiteTrim", 0.0, -14.5, 0.2, 13.5, "FlagRed", "FlagWhite")
    for side in (-1, 1):
        m.box("DarkPaving", side * 4.6 - 0.8, side * 4.6 + 0.8, -46.0, -3.0, 0.0, 0.07, skip="z")
        for v in (-4.0, -9.0, -14.0, -20.0, -27.0, -34.0):
            potted_tree(m, "PotDark", "Leaves", "Trunk", side * 7.6, v, 2.9)
        for v in (-24.0, -40.0):
            m.box("PostGreen", side * 6.0 - 0.07, side * 6.0 + 0.07, v - 0.07, v + 0.07, 0.0, 4.2)
            m.box("LampGlow", side * 6.0 - 0.22, side * 6.0 + 0.22, v - 0.22, v + 0.22, 4.2, 4.7)


def street_building(m):
    """Long low building beside track 1 with the modern canopy over the southern entrance."""
    back, eave = 20.2, 5.2
    u0, u1 = -72.0, 66.0
    n = 23
    front = spread(u0, u1, n, 2.6, 0.2, 3.5, 2, 2)
    walls(m, "WhiteWall", u0, u1, 0.0, back, 0.0, eave, front, spread(u0, u1, n, 2.2, 0.2, 3.3, 2, 3) + spread(u0, u1, n, 2.2, 3.9, 4.7, 3, 1),
          spread(0.0, back, 4, 2.0, 1.2, 3.2, 2, 3), spread(0.0, back, 4, 2.0, 1.2, 3.2, 2, 3), **STYLE)
    for a, b, *_ in front:
        arch(m, "WhiteWall", (a + b) / 2, 1.3, 2.7, 0.8, 0.0, 0.25, ring="WhiteTrim", ring_width=0.18, segments=8)
    gable_roof(m, "HallRoof", u0, u1, 0.0, back, eave + 0.1, 9.2, over_eave=1.2, wall="WhiteWall", trim="PostGreen", courses=0)
    for u in steps_between(u0, u1, 6.0):
        for v in (-1.2, back + 1.2):
            drop = (9.2 - eave - 0.1) / (back / 2) * 1.2
            m.beam("RoofSeam", (u, v, eave + 0.13 - drop), (u, back / 2, 9.23), 0.12, 0.07)
    for u in (-52.0, -28.0, 48.0):
        m.box("WhiteWall", u - 5.0, u + 5.0, back / 2 - 1.5, back / 2 + 1.5, 8.6, 10.0, skip="z")
        gable_roof(m, "HallRoof", u - 5.0, u + 5.0, back / 2 - 1.5, back / 2 + 1.5, 10.0, 10.9, over_eave=0.6, over_end=0.4, wall="WhiteWall", trim="PostGreen")
        for k in range(8):
            m.box("GrilleDark", u - 4.5 + k * 1.15, u - 3.6 + k * 1.15, back / 2 - 1.53, back / 2 - 1.5, 8.95, 9.7, skip="Y")
    # Projecting offices
    for a, b, v0 in ((-5.0, 6.0, -6.4), (34.0, 66.0, -5.6)):
        walls(m, "WhiteWall", a, b, v0, 0.0, 0.0, 4.4, spread(a, b, round((b - a) / 3.6), 2.2, 1.0, 3.2, 3, 2), left=spread(v0, 0.0, 1, 2.2, 1.0, 3.2, 3, 2), right=spread(v0, 0.0, 1, 2.2, 1.0, 3.2, 3, 2), **STYLE)
        flat_roof(m, "FlatRoof", a, b, v0, 0.0, 4.2)
        bands(m, "PostGreen", a, b, v0, 0.0, 4.1, 4.55, 0.2, "b")
    # Wide canopy with thick columns
    a, b, v0, v1 = 8.5, 31.5, -15.0, -0.4
    m.box("PanelGrey", a, b, v0, v1, 5.1, 6.5, skip="z")
    m.box("SoffitDark", a + 0.15, b - 0.15, v0 + 0.15, v1, 5.0, 5.1, skip="Z")
    for z in (5.55, 6.02):
        bands(m, "PanelJoint", a, b, v0, v1, z, z + 0.05, 0.02, "b")
    for u in (a + 2.4, (a + b) / 2 - 3.2, (a + b) / 2 + 3.2, b - 2.4):
        for v in (v0 + 2.2, v0 + 9.6):
            m.box("PanelGrey", u - 0.6, u + 0.6, v - 0.6, v + 0.6, 0.0, 5.0, skip="zZ")
            m.box("SignBlue", u - 0.64, u + 0.64, v - 0.64, v + 0.64, 1.3, 3.6, skip="zZ")
    for u in steps_between(a + 3, b - 3, 5.6):
        m.box("LampGlow", u - 0.7, u + 0.7, v0 + 5.6, v0 + 5.9, 4.95, 5.0, skip="Z")
    m.text("SignBlue", "YOGYAKARTA", 1.7, ((a + b) / 2, v0 + 0.3, 6.6), 0.2, facing="-Y")
    # Commuter hall at the open end
    u0, u1, v0 = 70.0, 111.0, 6.0
    walls(m, "PanelGrey", u0, u1, v0, back, 0.0, 5.2, spread(u0, u1, 8, 4.2, 0.2, 3.9, 3, 2), spread(u0, u1, 8, 4.0, 0.2, 3.6, 3, 2), spread(v0, back, 2, 4.0, 0.2, 3.6, 3, 2), spread(v0, back, 2, 4.0, 0.2, 3.6, 3, 2), **STYLE)
    flat_roof(m, "FlatRoof", u0, u1, v0, back, 5.0)
    bands(m, "SignBlue", u0, u1, v0, back, 4.3, 4.9, 0.15)


def model(m):
    m.material("WhiteWall", "#f1f1ee", 0.82)
    m.material("WhiteTrim", "#fbfbf8", 0.7)
    m.material("FlatRoof", "#8c8e8e", 0.93)
    m.material("WindowBar", "#e9e8e2", 0.6)
    m.material("TallWindow", "#33424a", 0.2, 0.3)
    m.material("DoorWindow", "#6b4a22", 0.3, 0.1)
    m.material("DarkLouvre", "#33291f", 0.45, 0.1)
    m.material("BrassBar", "#8a5f33", 0.5, 0.3)
    m.material("GrilleDark", "#6e7478", 0.85)
    m.material("SignOrange", "#d2512a", 0.5)
    m.material("SignBlue", "#1f4f8f", 0.5)
    m.material("PostGreen", "#1f5346", 0.55, 0.1)
    m.material("HallRoof", "#575f66", 0.6, 0.2)
    m.material("HallCeiling", "#9aa09f", 0.85)
    m.material("RoofSeam", "#6d757b", 0.6, 0.2)
    m.material("RedTile", "#a5532f", 0.84)
    m.material("TileRidge", "#8b4426", 0.84)
    m.material("PanelGrey", "#c9ced2", 0.45, 0.25)
    m.material("PanelJoint", "#9ea5ab", 0.5, 0.25)
    m.material("SoffitDark", "#3b3f44", 0.8)
    m.material("LampGlow", "#fff1c4", 0.5)
    m.material("Lawn", "#4f8a3a", 0.95)
    m.material("DarkPaving", "#6d7a78", 0.75)
    m.material("PotDark", "#2f3a42", 0.5)
    m.material("Trunk", "#6a4e36", 0.9)
    m.material("Leaves", "#2f6a34", 0.9)
    m.material("FlagRed", "#d3262b", 0.7)
    m.material("FlagWhite", "#f5f5f5", 0.7)
    with m.placed(CENTER_X, -FRONT_Z, "-Y"):
        art_deco_front(m)
        island_hall(m)
        forecourt(m)
    with m.placed(-28.8, 0.0, "-X"):
        street_building(m)


if __name__ == "__main__":
    run_station("yogyakarta", model)
