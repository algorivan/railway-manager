"""
Bandung: the Art Deco south building on the street and the north building beyond the tracks.

The plan follows OpenStreetMap; shapes follow photographs on Wikimedia Commons, used as reference
only. Heights are estimates and logos are left out. The north building is the node `FarSide`: x = 0
is its side towards the tracks, so that the game can place it behind any number of tracks.

Usage: blender --background --python scripts/blender/stations/bandung.py -- [--samples 64]
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from building_shapes import (  # noqa: E402
    arch, back_wall, bands, cylinder, disc, flag_pole, flat_roof, front_wall, hip_roof, left_wall,
    parapet, posts, right_wall, spread, steps_between, tube, walls,
)
from station_kit import run_station  # noqa: E402

BACK = 10.2  # platform side of the south building
STYLE = {"frame": "WindowBar", "glass": "SteelWindow", "reveal": 0.22}


def deco_block(m, u0, u1, v0, top, front=(), back=(), left=(), right=(), v1=BACK, skip=""):
    """White block with a flat roof and the green lines along its parapet."""
    walls(m, "Stucco", u0, u1, v0, v1, 0.0, top, front, back, left, right, **STYLE)
    flat_roof(m, "FlatRoof", u0, u1, v0, v1, top - 0.45)
    parapet(m, "Stucco", u0, u1, v0, v1, top - 0.45, top + 0.02)
    bands(m, "GreenTrim", u0, u1, v0, v1, top - 0.16, top + 0.06, 0.12, skip)
    bands(m, "GreenTrim", u0, u1, v0, v1, top - 0.95, top - 0.83, 0.05, skip)
    bands(m, "Plinth", u0, u1, v0, v1, 0.0, 0.7, 0.06, skip)


def awning(m, u0, u1, v0, v1):
    """White corrugated canopy with a rolled front edge on slim posts."""
    line = [(v1, 3.95), (v0 + 1.6, 3.9), (v0 + 0.7, 3.75), (v0 + 0.15, 3.4), (v0, 3.0)]
    for (va, za), (vb, zb) in zip(line, line[1:]):
        m.poly("Awning", [(u0, vb, zb), (u1, vb, zb), (u1, va, za), (u0, va, za)])
        m.poly("Awning", [(u0, va, za - 0.05), (u1, va, za - 0.05), (u1, vb, zb - 0.05), (u0, vb, zb - 0.05)])
    for u in steps_between(u0 + 0.4, u1 - 0.4, 1.3):
        for (va, za), (vb, zb) in zip(line, line[1:]):
            m.beam("AwningRib", (u, va, za + 0.02), (u, vb, zb + 0.02), 0.07, 0.06)
    for u in steps_between(u0 + 0.5, u1 - 0.5, 5.6):
        m.box("Steel", u - 0.09, u + 0.09, v0 + 0.5, v0 + 0.68, 0.0, 3.7, skip="zZ")
        m.beam("Steel", (u, v0 + 0.6, 3.6), (u, v1, 3.78), 0.1, 0.14)


def south_building(m):
    # Entrance hall with the tall timber window
    top = 12.6
    window = [(-4.7, 4.7, 5.3, 10.1, 8, 5)]
    doors = [(-4.7 + i * 3.2, -1.7 + i * 3.2, 0.15, 3.4, 2, 2) for i in range(3)]
    front_wall(m, "Stucco", -8.2, 8.2, -6.6, 0.0, top, window, reveal=0.55, frame="Timber", glass="HallWindow")
    for a, b, z0, z1, cols, rows in doors:
        m.box("Timber", a - 0.12, b + 0.12, -6.72, -6.6, z0, z1 + 0.12, skip="Yz")
        m.poly("DoorWindow", [(a, -6.74, z0), (b, -6.74, z0), (b, -6.74, z1), (a, -6.74, z1)])
        for c in range(cols + 1):
            u = a + (b - a) * c / cols
            m.box("Timber", u - 0.06, u + 0.06, -6.8, -6.74, z0, z1, skip="Yz")
    back_wall(m, "Stucco", -8.2, 8.2, BACK, 0.0, top, spread(-8.2, 8.2, 3, 3.0, 0.2, 3.6, 3, 3) + spread(-8.2, 8.2, 3, 3.4, 6.4, 9.6, 4, 4), **STYLE)
    left_wall(m, "Stucco", -8.2, -6.6, BACK, 0.0, top)
    right_wall(m, "Stucco", 8.2, -6.6, BACK, 0.0, top)
    flat_roof(m, "FlatRoof", -8.2, 8.2, -6.6, BACK, top - 0.45)
    parapet(m, "Stucco", -8.2, 8.2, -6.6, BACK, top - 0.45, top)
    bands(m, "GreenTrim", -8.2, 8.2, -6.6, BACK, top - 0.18, top + 0.08, 0.14)
    bands(m, "GreenTrim", -8.2, 8.2, -6.6, BACK, top - 1.75, top - 1.62, 0.06)
    for u in steps_between(-7.9, 7.9, 0.62):  # fluted frieze
        m.box("Stucco", u - 0.14, u + 0.14, -6.72, -6.6, top - 1.6, top - 0.2, skip="YzZ")
    m.box("Stucco", -6.2, 6.2, -6.4, BACK - 3, top - 0.45, top + 0.85, skip="z")
    flat_roof(m, "FlatRoof", -5.9, 5.9, -6.1, BACK - 3.3, top + 0.87)
    bands(m, "GreenTrim", -6.2, 6.2, -6.4, BACK - 3, top + 0.7, top + 0.92, 0.1)
    for side in (-1, 1):  # frame around the big window
        m.box("Stucco", side * 5.0 - 0.28, side * 5.0 + 0.28, -6.95, -6.6, 4.5, 10.8, skip="Yz")
    m.box("Stucco", -5.28, 5.28, -6.95, -6.6, 10.12, 10.5, skip="Y")
    disc(m, "ClockFace", 0.0, -6.78, 11.55, 0.62)
    clock_hands(m, 0.0, -6.76, 11.55)
    for u in (-7.4, 7.4):
        flag_pole(m, "Steel", u, -5.4, top, top + 5.4)

    # Entrance canopy and lettering
    m.box("Stucco", -7.4, 7.4, -11.4, -6.6, 3.95, 4.35)
    bands(m, "GreenTrim", -7.4, 7.4, -11.4, -6.6, 4.05, 4.4, 0.08, "b")
    m.box("LampGlow", -5.0, 5.0, -9.3, -9.0, 3.9, 3.95, skip="Z")
    posts(m, "Stucco", (-6.8, -2.3, 2.3, 6.8), -10.9, 0.0, 3.95, 0.4)
    m.text("SignOrange", "BANDUNG", 1.15, (0.0, -11.2, 4.45), 0.16, facing="-Y")

    # Stepped shoulders on both sides
    ribbon = lambda a, b, n, z0, z1: spread(a, b, n, 1.9, z0, z1, 3, 2)
    for side in (-1, 1):
        a, b = sorted((side * 8.2, side * 14.4))
        deco_block(m, a, b, -4.6, 9.2, front=ribbon(a + 0.2, b - 0.2, 3, 6.0, 7.4) + ribbon(a + 0.2, b - 0.2, 3, 1.2, 3.0),
                   back=ribbon(a, b, 3, 6.0, 7.4) + spread(a, b, 2, 1.6, 0.2, 3.0, 2, 3), skip="r" if side < 0 else "l")
        a, b = sorted((side * 14.4, side * 21.0))
        deco_block(m, a, b, -2.4, 7.0, front=ribbon(a + 0.2, b - 0.2, 3, 4.6, 5.8), back=ribbon(a, b, 3, 4.4, 5.6) + spread(a, b, 2, 1.6, 0.2, 3.0, 2, 3),
                   skip="r" if side < 0 else "l")

    # Long office wings with horizontal steel windows
    wings = ((-51.0, -21.0, 0.0, 5.6, 6), (21.0, 41.0, 1.4, 5.6, 4), (41.0, 66.5, 5.0, 4.8, 5))
    for u0, u1, v0, height, count in wings:
        deco_block(m, u0, u1, v0, height, front=spread(u0, u1, count, 3.4, 1.1, 2.7, 4, 2) + spread(u0, u1, count, 3.4, height - 1.65, height - 1.1, 4, 1),
                   back=spread(u0, u1, count, 1.7, 0.2, 2.8, 2, 3) + spread(u0, u1, count * 2, 1.5, 3.3, 4.0, 2, 1), skip="")
    u0, u1 = -121.0, -51.0
    deco_block(m, u0, u1, -7.5, 6.6, front=spread(u0, u1, 14, 3.6, 1.2, 2.8, 4, 2) + spread(u0, u1, 14, 3.6, 4.0, 5.2, 4, 2),
               back=spread(u0, u1, 14, 1.8, 0.2, 2.9, 2, 3) + spread(u0, u1, 14, 3.2, 4.0, 5.2, 4, 2),
               left=spread(-7.5, BACK, 3, 3.2, 4.0, 5.2, 4, 2) + spread(-7.5, BACK, 3, 3.2, 1.2, 2.8, 4, 2),
               right=spread(-7.5, 0.0, 1, 3.2, 4.0, 5.2, 4, 2))
    for u in (-112.0, -92.0, -72.0, -36.0, 30.0):  # roof lights and plant
        m.box("Stucco", u - 2.2, u + 2.2, 3.4, 6.4, 5.0, 7.5, skip="z")
        m.box("GreenTrim", u - 2.3, u + 2.3, 3.3, 6.5, 7.5, 7.65)
    awning(m, -50.5, -21.2, -5.8, 0.0)
    awning(m, 21.2, 40.8, -4.6, 1.4)


def clock_hands(m, u, v, z):
    """Hands of the clock above the entrance."""
    m.box("Timber", u - 0.03, u + 0.03, v - 0.05, v - 0.03, z, z + 0.45)
    m.box("Timber", u, u + 0.32, v - 0.05, v - 0.03, z - 0.03, z + 0.03)


def monument(m, u, v):
    """Small steam locomotive on the round flower bed in front of the entrance."""
    cylinder(m, "Plinth", u, v, 0.0, 0.45, 6.4, 6.2, 28)
    cylinder(m, "Lawn", u, v, 0.45, 0.5, 5.9, 5.8, 28)
    for i in range(28):
        a, b = math.tau * i / 28, math.tau * (i + 1) / 28
        p, q = ((u + 6.0 * math.cos(t), v + 6.0 * math.sin(t)) for t in (a, b))
        m.box("GreenTrim", p[0] - 0.06, p[0] + 0.06, p[1] - 0.06, p[1] + 0.06, 0.45, 1.3)
        m.beam("GreenTrim", (*p, 1.2), (*q, 1.2), 0.06, 0.08)
        m.beam("GreenTrim", (*p, 0.85), (*q, 0.85), 0.05, 0.05)
    base = 0.75
    m.box("Plinth", u - 4.0, u + 4.0, v - 1.0, v + 1.0, 0.45, base)
    m.box("LocoRed", u - 3.6, u + 3.6, v - 0.9, v + 0.9, base + 0.85, base + 1.1)
    for w in (-2.2, -0.8, 0.6, 2.0):
        for side in (-0.75, 0.75):
            wheel(m, u + w, v + side, base + 0.55, 0.5)
    tube(m, "LocoBlack", u - 0.7, u + 3.3, v, base + 1.95, 0.72)
    for t in (0.4, 1.5, 2.6):
        tube(m, "LocoRed", u + t, u + t + 0.07, v, base + 1.95, 0.75)
    m.box("LocoBlack", u - 0.6, u + 2.4, v - 1.0, v + 1.0, base + 1.1, base + 1.95)
    m.box("LocoBlack", u - 3.4, u - 0.7, v - 1.05, v + 1.05, base + 1.1, base + 2.1)
    for cu in (-3.3, -0.85):
        for side in (-0.95, 0.95):
            m.box("LocoBlack", u + cu - 0.08, u + cu + 0.08, v + side - 0.08, v + side + 0.08, base + 2.1, base + 3.1)
    m.box("LocoBlack", u - 3.6, u - 0.5, v - 1.2, v + 1.2, base + 3.1, base + 3.25)
    cylinder(m, "LocoBlack", u + 2.7, v, base + 2.6, base + 3.6, 0.2, 0.3, 12)
    cylinder(m, "LocoRed", u + 1.0, v, base + 2.6, base + 2.95, 0.3, 0.2, 12)
    m.box("LocoRed", u + 3.55, u + 3.7, v - 1.05, v + 1.05, base + 0.7, base + 1.15)


def wheel(m, u, v, z, radius):
    ring = [(u + radius * math.cos(math.tau * i / 14), z + radius * math.sin(math.tau * i / 14)) for i in range(14)]
    for y, flip in ((v - 0.06, False), (v + 0.06, True)):
        pts = [(a, y, b) for a, b in ring]
        m.poly("LocoRed", pts[::-1] if flip else pts)
    for (a, b), (c, d) in zip(ring, ring[1:] + ring[:1]):
        m.poly("LocoBlack", [(c, v - 0.06, d), (a, v - 0.06, b), (a, v + 0.06, b), (c, v + 0.06, d)][::-1])


def north_building(m):
    """Modern hall with a wide hipped roof, a half-round window and a glazed walkway in front."""
    c = 2.0
    style = {"frame": "GreyTrim", "glass": "ShopWindow", "reveal": 0.35}
    # Low halls under tiled roofs
    halls = ((c - 16.0, c + 16.0, 3.0, 36.5, 4.4, 8.4), (c + 16.0, c + 41.0, 9.0, 30.0, 4.2, 7.6), (c - 38.0, c - 16.0, 9.0, 33.0, 4.2, 7.6))
    for u0, u1, v0, v1, eave, ridge in halls:
        is_main = v0 < 5
        n = round((u1 - u0) / 4.4)
        front = [(c - 3.4, c + 3.4, 0.15, 3.5, 4, 1)] if is_main else spread(u0, u1, n, 3.2, 0.3, 3.2, 2, 1)
        if is_main:
            front += [(c + s * 6.2 - 1.7, c + s * 6.2 + 1.7, 0.15, 3.7, 2, 1) for s in (-1, 1)]
            front += [(c + s * 12.0 - 2.6, c + s * 12.0 + 2.6, 0.4, 3.3, 3, 1) for s in (-1, 1)]
        walls(m, "Cream", u0, u1, v0, v1, 0.0, eave, front, spread(u0, u1, n, 2.6, 0.2, 3.2, 2, 2),
              spread(v0, v1, 5, 2.4, 0.8, 3.0, 2, 2), spread(v0, v1, 5, 2.4, 0.8, 3.0, 2, 2), **style)
        if is_main:
            for s in (-1, 1):
                arch(m, "Cream", c + s * 6.2, 1.7, 2.0, 1.7, v0, 0.35, ring="GreyTrim", ring_width=0.22)
        hip_roof(m, "BrownTile", u0, u1, v0, v1, eave, ridge, over=1.4, trim="Cream", ridge_mat="BrownRidge", courses=9)
    # Raised hall
    u0, u1, v0, v1, top = c - 9.6, c + 9.6, 5.0, 24.0, 10.0
    walls(m, "GreyPanel", u0, u1, v0, v1, 4.4, top)
    for s in (-1, 1):
        m.box("Cream", c + s * 6.9 - 1.9, c + s * 6.9 + 1.9, v0 - 0.12, v0, 5.4, 8.9, skip="Y")
        m.box("GreyTrim", c + s * 6.9 - 1.5, c + s * 6.9 + 1.5, v0 - 0.16, v0 - 0.12, 5.8, 8.5, skip="Y")
        m.box("Cream", c + s * 6.9 - 1.35, c + s * 6.9 + 1.35, v0 - 0.2, v0 - 0.16, 5.95, 8.35, skip="Y")
    for u in (c - 9.6, c - 4.6, c + 4.6, c + 9.6):
        m.box("GreyTrim", u - 0.3, u + 0.3, v0 - 0.4, v0 + 0.1, 4.4, top, skip="zZ")
    front_wall(m, "Cream", c - 4.3, c + 4.3, v0 - 0.3, 5.0, 9.1, [(c - 3.7, c + 3.7, 5.3, 8.7, 5, 1)], reveal=0.3, frame="Cream", glass="ArchWindow")
    arch(m, "Cream", c, 3.7, 5.3, 3.4, v0 - 0.31, 0.28, ring="GreyTrim", ring_width=0.18, segments=18)
    hip_roof(m, "BrownTile", u0, u1, v0, v1, top + 0.55, 13.6, over=3.0, ridge_mat="BrownRidge", courses=10, steep=0.86)
    m.box("BlueFascia", u0 - 3.05, u1 + 3.05, v0 - 3.05, v1 + 3.05, top, top + 0.6, skip="")
    hip_roof(m, "BlueFascia", c - 1.8, c + 1.8, 11.2, 17.8, 13.4, 15.2, over=0.3, courses=0)
    cylinder(m, "GreyTrim", c, 14.5, 15.0, 16.6, 0.1, 0.02, 8)
    # Glazed walkway along the street
    for v in (-5.0, 0.8):
        for z in (4.1, 5.3):
            m.beam("BlueSteel", (c - 40.0, v, z), (c + 40.0, v, z), 0.22, 0.3)
        for u in steps_between(c - 40.0, c + 40.0, 6.7):
            m.box("BlueSteel", u - 0.2, u + 0.2, v - 0.2, v + 0.2, 0.0, 5.3, skip="zZ")
    for u in steps_between(c - 40.0, c + 40.0, 3.35):
        m.beam("BlueSteel", (u, -5.0, 5.35), (u, 0.8, 5.35), 0.1, 0.16)
    m.poly("CanopyPane", [(c - 40.0, -5.2, 5.5), (c + 40.0, -5.2, 5.5), (c + 40.0, 1.0, 5.5), (c - 40.0, 1.0, 5.5)])
    m.poly("CanopyPane", [(c - 40.0, 1.0, 5.46), (c + 40.0, 1.0, 5.46), (c + 40.0, -5.2, 5.46), (c - 40.0, -5.2, 5.46)])
    m.text("SignOrange", "BANDUNG", 1.3, (c, -5.25, 4.2), 0.14, facing="-Y")


def model(m):
    m.material("Stucco", "#f0eee6", 0.84)
    m.material("GreenTrim", "#5f9f83", 0.6)
    m.material("Plinth", "#8b8b84", 0.88)
    m.material("FlatRoof", "#8f8f88", 0.93)
    m.material("WindowBar", "#e4e3dc", 0.6)
    m.material("SteelWindow", "#2d4450", 0.2, 0.3)
    m.material("HallWindow", "#5a3f22", 0.3, 0.1)
    m.material("DoorWindow", "#30302c", 0.25, 0.2)
    m.material("Timber", "#5e3722", 0.7)
    m.material("ClockFace", "#f6f3e8", 0.5)
    m.material("Awning", "#e6e8e8", 0.55, 0.15)
    m.material("AwningRib", "#c9cdce", 0.55, 0.15)
    m.material("Steel", "#9aa1a6", 0.5, 0.5)
    m.material("SignOrange", "#e2701f", 0.5)
    m.material("LampGlow", "#fff1c4", 0.5)
    m.material("Lawn", "#4f8a3a", 0.95)
    m.material("LocoBlack", "#23262a", 0.45, 0.3)
    m.material("LocoRed", "#b3281f", 0.5, 0.1)
    m.material("Cream", "#ece8dd", 0.85)
    m.material("GreyPanel", "#80858f", 0.8)
    m.material("GreyTrim", "#565c66", 0.7)
    m.material("ShopWindow", "#2c3138", 0.25, 0.2)
    m.material("ArchWindow", "#33434f", 0.2, 0.3)
    m.material("BrownTile", "#6f5a48", 0.85)
    m.material("BrownRidge", "#5b4939", 0.85)
    m.material("BlueFascia", "#3e6f9c", 0.6)
    m.material("BlueSteel", "#76889a", 0.5, 0.4)
    m.material("CanopyPane", "#b9c9d2", 0.25, 0.1)
    with m.placed(-19.2, 0.0, "-X"):
        south_building(m)
        monument(m, 2.0, -23.0)
    with m.grouped("FarSide"), m.placed(38.0, 0.0, "X"):
        north_building(m)


if __name__ == "__main__":
    run_station("bandung", model)
