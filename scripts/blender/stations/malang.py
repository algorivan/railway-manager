"""
Malang: the 1941 building on the west street and the 2021 building beyond the tracks.

The plan follows OpenStreetMap; shapes follow photographs on Wikimedia Commons, used as reference
only. Heights and the platform sides are estimates, and logos are left out. The new building is the
node `FarSide`: x = 0 is its side towards the tracks, so that the game can place it behind any
number of tracks.

Usage: blender --background --python scripts/blender/stations/malang.py -- [--samples 64] [--size 1024]
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from building_shapes import (  # noqa: E402
    back_wall, bands, flag_pole, flat_roof, front_wall, left_wall, posts, right_wall, round_clock,
    spread, steps_between, walls,
)
from station_kit import run_station  # noqa: E402

OLD_BACK = 10.9  # platform side of the old building
OLD_STYLE = {"frame": "Louvre", "glass": "OldWindow", "reveal": 0.25}
NEW_STYLE = {"frame": "Frame", "glass": "HallGlass", "reveal": 0.2}

FRONT, BACK = 5.4, 29.6  # walls of the new building
FLOOR = 0.6
UPPER = 5.5
LEFT, RIGHT = -43.0, 40.0
BAYS = [LEFT + 13.5 * i for i in range(5)]  # valleys of the small roofs


# ---------------------------------------------------------------- old building


def slab_roof(m, u0, u1, v0, v1, z, over, thick=0.34):
    m.box("OldTrim", u0 - over, u1 + over, v0 - over, v1 + over, z, z + thick, skip="Z")
    flat_roof(m, "OldRoof", u0 - over, u1 + over, v0 - over, v1 + over, z + thick)


def old_block(m):
    """Tall middle block with the louvred window frame, the clock and the name on the roof."""
    u0, u1, v0, top = -14.0, 14.0, -2.6, 11.6
    small = [(s * 9.6 - 0.85, s * 9.6 + 0.85, z, z + 1.6, 2, 3) for s in (-1, 1) for z in (5.4, 8.3)]
    slots = [(s * u - 0.12, s * u + 0.12, 9.5, 10.2, 1, 1) for s in (-1, 1) for u in (11.6, 12.8)]
    front_wall(m, "Stucco", u0, u1, v0, 0.0, top, small, **OLD_STYLE)
    for a, b, z0, z1, *_ in slots:
        m.box("VentPane", a, b, v0 - 0.03, v0, z0, z1, skip="Y")
    back = spread(u0, u1, 7, 2.4, 0.1, 3.3, 2, 3) + spread(u0, u1, 9, 1.7, 6.6, 9.0, 2, 3)
    back_wall(m, "Stucco", u0, u1, OLD_BACK, 0.0, top, back, **OLD_STYLE)
    side = [(1.0, 2.6, 7.4, 9.2, 2, 3), (5.4, 7.0, 7.4, 9.2, 2, 3)]
    left_wall(m, "Stucco", u0, v0, OLD_BACK, 0.0, top, side, **OLD_STYLE)
    right_wall(m, "Stucco", u1, v0, OLD_BACK, 0.0, top, side, **OLD_STYLE)
    slab_roof(m, u0, u1, v0, OLD_BACK, top, 1.0)
    for a in (u0, u1):
        m.box("Plinth", a - 0.05, a + 0.05, v0, OLD_BACK, 0.0, 0.8, skip="z")

    # Projecting frame with three groups of vertical louvres on two floors
    f = v0 - 0.55
    for z in (4.75, 7.35, 9.95):
        m.box("OldTrim", -6.9, 6.9, f - 0.25, v0, z, z + 0.24, skip="Y")
    for u in (-6.75, -2.35, 2.35, 6.75):
        m.box("Stucco", u - 0.22, u + 0.22, f, v0, 4.9, 9.95, skip="YzZ")
    for a, b in ((-6.53, -2.57), (-2.13, 2.13), (2.57, 6.53)):
        for z0, z1 in ((4.99, 7.35), (7.59, 9.95)):
            m.poly("OldWindow", [(a, v0 - 0.04, z0), (b, v0 - 0.04, z0), (b, v0 - 0.04, z1), (a, v0 - 0.04, z1)])
            m.box("Louvre", a, b, v0 - 0.3, v0 - 0.2, z0, z0 + 0.55, skip="zxX")
            for u in steps_between(a + 0.1, b - 0.1, 0.42):
                m.box("Louvre", u - 0.045, u + 0.045, v0 - 0.42, v0 - 0.06, z0, z1, skip="YzZ")
    m.box("Louvre", -0.95, 0.95, f - 0.02, v0, 7.75, 9.75, skip="Y")
    round_clock(m, "ClockFace", "OldTrim", "Louvre", 0.0, f - 0.04, 8.75, 0.72)
    m.box("SignBlue", -3.9, 3.9, f - 0.42, f - 0.27, 6.2, 7.55, skip="Y")
    m.text("SignWhite", "MALANG", 0.95, (0.0, f - 0.46, 6.52), 0.06, "-Y")

    m.text("RoofLetters", "STASIUN MALANG", 1.45, (0.0, v0 - 0.4, top + 0.85), 0.2, "-Y")
    m.beam("Steel", (-6.6, v0 - 0.25, top + 0.8), (6.6, v0 - 0.25, top + 0.8), 0.1, 0.12)
    for u in steps_between(-6.4, 6.4, 2.13):
        m.beam("Steel", (u, v0 - 0.2, top + 0.3), (u, v0 - 0.2, top + 1.9), 0.07, 0.07)
        m.beam("Steel", (u, v0 + 1.0, top + 0.3), (u, v0 - 0.2, top + 1.6), 0.06, 0.06)
    for u in (-8.2, 8.2):
        flag_pole(m, "Steel", u, v0 - 0.7, top + 0.3, top + 5.2, "FlagRed" if u < 0 else None, "FlagWhite")

    # One-storey entrance under a deep flat canopy
    doors = spread(-8.0, 8.0, 4, 3.0, 0.15, 3.2, 3, 2)
    walls(m, "Stucco", -8.6, 8.6, -5.6, v0, 0.0, 4.2, front=doors, frame="Frame", glass="HallGlass", reveal=0.3)
    slab_roof(m, -8.6, 8.6, -5.6, v0, 4.2, 0.0, 0.3)
    m.box("Canopy", -11.0, 11.0, -10.2, -5.0, 3.72, 4.05, skip="Z")
    flat_roof(m, "OldRoof", -11.0, 11.0, -10.2, -5.0, 4.05)
    posts(m, "Frame", steps_between(-10.2, 10.2, 5.1), -9.6, 0.0, 3.75, 0.22)
    for k in range(2):
        m.box("Paving", -9.4 + k * 0.4, 9.4 - k * 0.4, -7.2 + k * 0.4, -5.6, 0.0, 0.08 * (k + 1), skip="zY")


def old_wing(m, u0, u1, bay=None):
    top = 5.4
    count = max(2, round((u1 - u0) / 4.2))
    front = [o for o in spread(u0, u1, count, 1.9, 1.3, 3.4, 2, 3) if not bay or o[1] < bay[0] or o[0] > bay[1]]
    back = spread(u0, u1, count, 2.2, 0.1, 3.2, 2, 3)
    walls(m, "Stucco", u0, u1, 0.0, OLD_BACK, 0.0, top, front, back, **OLD_STYLE)
    slab_roof(m, u0, u1, 0.0, OLD_BACK, top, 0.75)
    bands(m, "Plinth", u0, u1, 0.0, OLD_BACK, 0.0, 0.8, 0.06, "lr")
    m.box("OldTrim", u0, u1, -0.5, 0.0, 3.62, 3.76, skip="Y")
    for u in steps_between(u0 + 1.0, u1 - 1.0, 1.9):
        m.box("VentPane", u - 0.1, u + 0.1, -0.03, 0.0, 4.4, 4.9, skip="Y")


def round_bay(m, mid, half, reach):
    """Rounded bay at the south end of the building, with a ribbon window."""
    steps = [math.pi * i / 14 for i in range(15)]
    at = [(mid - half * math.cos(a), -reach * math.sin(a) ** 0.8) for a in steps]
    for (ua, va), (ub, vb) in zip(at, at[1:]):
        for mat, z0, z1 in (("Plinth", 0.0, 0.8), ("Stucco", 0.8, 1.3), ("OldWindow", 1.3, 3.5), ("Stucco", 3.5, 5.4)):
            m.poly(mat, [(ua, va, z0), (ub, vb, z0), (ub, vb, z1), (ua, va, z1)])
        m.beam("Louvre", (ua, va - 0.03, 1.3), (ua, va - 0.03, 3.5), 0.12, 0.12)
        m.beam("OldTrim", (ua, va - 0.12, 3.6), (ub, vb - 0.12, 3.6), 0.34, 0.14)
    edge = [(mid + (u - mid) * 1.1, v - 0.75) for u, v in at]
    for (ua, va), (ub, vb) in zip(edge, edge[1:]):
        m.poly("OldTrim", [(ua, va, 5.4), (ub, vb, 5.4), (ub, vb, 5.74), (ua, va, 5.74)])
        m.poly("OldRoof", [(ua, va, 5.74), (ub, vb, 5.74), (ub, 0.0, 5.74), (ua, 0.0, 5.74)])
        m.poly("OldTrim", [(ua, 0.0, 5.4), (ub, 0.0, 5.4), (ub, vb, 5.4), (ua, va, 5.4)])


def old_building(m):
    old_block(m)
    old_wing(m, -37.9, -14.0)
    old_wing(m, 14.0, 52.1, bay=(38.0, 50.2))
    round_bay(m, 44.1, 5.6, 2.9)


# ---------------------------------------------------------------- new building


def roof_lines():
    """Front and back edge of the folded roof: four small folds and the tall one, from left to right."""
    front, back = [], []
    for a in BAYS[:-1]:
        front += [(a, 3.0, 8.8), (a + 3.6, 1.6, 11.7)]
        back += [(a, 30.6, 8.8), (a + 3.6, 30.6, 10.6)]
    front += [(BAYS[-1], 3.0, 8.8), (BAYS[-1] + 3.4, 0.2, 17.0), (25.9, -0.8, 19.6), (35.4, 2.2, 9.5), (43.4, 2.2, 10.2)]
    back += [(BAYS[-1], 30.6, 8.8), (BAYS[-1] + 3.4, 30.6, 12.0), (25.9, 30.6, 13.8), (35.4, 30.6, 9.5), (43.4, 30.6, 10.2)]
    return front, back


def roof_at(front, back, u, v):
    """Height of the roof above a point of the plan."""
    for (a, va, za), (b, vb, zb), (_, wa, ya), (_, wb, yb) in zip(front, front[1:], back, back[1:]):
        if a <= u <= b:
            t = (u - a) / (b - a)
            near, far = (va + (vb - va) * t, za + (zb - za) * t), (wa + (wb - wa) * t, ya + (yb - ya) * t)
            return near[1] + (far[1] - near[1]) * (v - near[0]) / (far[0] - near[0])
    raise ValueError(u)


def folded_roof(m, front, back, thick=0.55):
    def low(p):
        return (p[0], p[1], p[2] - thick)

    def between(p, q, t):
        return tuple(x + (y - x) * t for x, y in zip(p, q))

    for a, b, c, d in zip(front, front[1:], back[1:], back):
        # Strips between the standing seams, because a fold is not flat where its ridge falls to the back
        count = max(1, round(math.hypot(b[0] - a[0], b[2] - a[2]) / 1.25))
        lines = [(between(a, b, i / count), between(d, c, i / count)) for i in range(count + 1)]
        for (p, q), (r, s) in zip(lines, lines[1:]):
            m.poly("Roof", [p, r, s, q])
            m.poly("Soffit", [low(q), low(s), low(r), low(p)])
        for p, q in lines[1:-1]:
            m.beam("RoofSeam", (p[0], p[1] + 0.1, p[2] + 0.03), (q[0], q[1] - 0.1, q[2] + 0.03), 0.08, 0.09)
        m.poly("RoofEdge", [low(a), low(b), b, a])
        m.poly("RoofEdge", [low(c), low(d), d, c])
    for p, q, flip in ((front[0], back[0], False), (front[-1], back[-1], True)):
        end = [low(q), low(p), p, q]
        m.poly("RoofEdge", end[::-1] if flip else end)


def roof_wall(m, mat, front, back, u0, u1, v, sill, facing, drop=0.5):
    """Wall from `sill` up to the folded roof."""
    us = sorted({u0, u1, *(p[0] for p in front if u0 < p[0] < u1)})
    for a, b in zip(us, us[1:]):
        za, zb = (roof_at(front, back, u, v) - drop for u in (a, b))
        quad = [(a, v, sill), (b, v, sill), (b, v, max(zb, sill)), (a, v, max(za, sill))]
        m.poly(mat, quad if facing < 0 else quad[::-1])


def tall_gable(m, front, back):
    """Timber-clad gable with the station name, over a band of dark trusses."""
    v, sill, u0, u1 = FRONT - 0.2, 9.0, BAYS[-1] + 0.3, 35.2
    roof_wall(m, "Timber", front, back, u0, u1, v, sill, -1)
    for i, u in enumerate(steps_between(u0 + 0.5, u1 - 0.5, 0.52)):
        top = roof_at(front, back, u, v) - 0.7
        if top > sill + 0.4:
            m.box("TimberDark" if i % 3 else "Timber", u - 0.1, u + 0.1, v - 0.1 - 0.05 * (i % 2), v, sill, top, skip="YzZ")
    m.box("RoofEdge", u0, u1, v - 0.3, v + 0.2, sill - 0.3, sill, skip="")
    m.text("SignWhite", "STASIUN", 1.45, (23.6, v - 0.3, 13.0), 0.16, "-Y")
    m.text("SignWhite", "MALANG", 2.05, (23.6, v - 0.3, 10.7), 0.16, "-Y")
    for u in steps_between(u0 + 0.6, u1 - 0.6, 3.7)[:-1]:  # open trusses above the balcony
        m.beam("Strut", (u, v, 7.4), (u + 1.85, v, sill - 0.3), 0.12, 0.14)
        m.beam("Strut", (u + 1.85, v, sill - 0.3), (u + 3.7, v, 7.4), 0.12, 0.14)
    m.beam("Strut", (u0, v, 7.4), (u1, v, 7.4), 0.12, 0.14)


def street_canopy(m):
    """Continuous canopy over the drop-off zone, on black raking struts."""
    u0, u1, v0, v1, z = LEFT - 1.6, RIGHT + 4.4, -0.6, FRONT + 0.4, 4.75
    m.box("Fascia", u0, u1, v0, v1, z + 0.02, z + 0.62, skip="zZ")
    m.poly("Soffit", [(u0, v1, z), (u1, v1, z), (u1, v0, z), (u0, v0, z)])
    m.poly("CanopyTop", [(u0, v0, z + 0.62), (u1, v0, z + 0.62), (u1, v1, z + 0.62), (u0, v1, z + 0.62)])
    for v in steps_between(v0 + 0.6, v1 - 0.6, 0.8):
        m.box("SoffitLine", u0 + 0.1, u1 - 0.1, v - 0.02, v + 0.02, z - 0.015, z, skip="xXyYZ")
    for u in steps_between(LEFT + 0.6, RIGHT + 0.4, 6.75):
        m.beam("Strut", (u, 3.4, FLOOR - 0.1), (u, 0.7, z + 0.1), 0.26, 0.34)
        m.box("Lamp", u + 3.2, u + 3.5, 2.0, 2.3, z - 0.05, z, skip="Z")


def ground_floor(m):
    # Raised floor with steps along the street
    for k in range(4):
        m.box("Paving", LEFT - 0.6 - (3 - k) * 0.35, RIGHT + 1.0 + (3 - k) * 0.35, 2.7 - (3 - k) * 0.38, BACK + 0.6, 0.0, FLOOR * (k + 1) / 4, skip="z")
    wall = FRONT + 5.2
    shops = [(u0, u1, FLOOR + 0.1, 3.7, 4, 2) for u0, u1, *_ in spread(LEFT, 12.0, 8, 5.4, 0, 0)]
    shops += [(14.0, 22.4, FLOOR + 0.05, 3.9, 6, 2), (24.2, 32.6, FLOOR + 0.05, 3.9, 6, 2)]
    front_wall(m, "White", LEFT, RIGHT, wall, FLOOR, UPPER, shops, **NEW_STYLE)
    for a, b, *_ in shops[:8]:
        m.box("ShopSign", a, b, wall - 0.28, wall, 3.75, 4.45, skip="Y")
    m.poly("Soffit", [(LEFT, wall, 4.9), (RIGHT, wall, 4.9), (RIGHT, FRONT, 4.9), (LEFT, FRONT, 4.9)])
    for u in steps_between(LEFT + 3.0, 33.0, 5.2):  # rows of seats
        for v in (FRONT + 1.6, FRONT + 2.9):
            m.box("Strut", u - 1.4, u + 1.4, v - 0.25, v + 0.25, FLOOR + 0.4, FLOOR + 0.48)
            m.box("Strut", u - 1.4, u + 1.4, v + 0.2, v + 0.27, FLOOR + 0.48, FLOOR + 0.92)
            for s in (-1.2, 1.2):
                m.box("Strut", u + s - 0.04, u + s + 0.04, v - 0.2, v + 0.2, FLOOR, FLOOR + 0.4, skip="zZ")
    back = spread(LEFT, RIGHT, 13, 4.2, FLOOR + 0.1, 3.8, 3, 2)
    back_wall(m, "White", LEFT, RIGHT, BACK, 0.0, UPPER, back, **NEW_STYLE)
    sides = [(FRONT + 8.0, FRONT + 11.0, 1.8, 3.6, 3, 1), (FRONT + 14.0, FRONT + 17.0, 1.8, 3.6, 3, 1)]
    left_wall(m, "White", LEFT, wall, BACK, 0.0, UPPER, sides, **NEW_STYLE)
    right_wall(m, "White", RIGHT, wall, BACK, 0.0, UPPER, sides, **NEW_STYLE)


def upper_floor(m, front, back):
    m.box("Fascia", LEFT, RIGHT, FRONT, BACK, UPPER - 0.6, UPPER, skip="z")
    wall = FRONT + 3.4
    roof_wall(m, "BalconyPane", front, back, LEFT, 35.2, wall, UPPER, -1)
    roof_wall(m, "White", front, back, 35.2, RIGHT, wall, UPPER, -1)
    for u in steps_between(LEFT, 35.0, 2.25):
        top = roof_at(front, back, u, wall) - 0.5
        m.box("Frame", u - 0.06, u + 0.06, wall - 0.12, wall, UPPER, top, skip="YzZ")
    m.box("Frame", LEFT, 35.2, wall - 0.12, wall, 7.9, 8.02, skip="Y")
    # Balcony rail
    m.box("Strut", LEFT, RIGHT, FRONT + 0.1, FRONT + 0.16, UPPER + 1.02, UPPER + 1.1)
    for u in steps_between(LEFT + 0.1, RIGHT - 0.1, 1.15):
        m.box("Strut", u - 0.025, u + 0.025, FRONT + 0.1, FRONT + 0.15, UPPER, UPPER + 1.02, skip="zZ")
    for z in (0.35, 0.68):
        m.box("Strut", LEFT, RIGHT, FRONT + 0.11, FRONT + 0.14, UPPER + z, UPPER + z + 0.03, skip="xX")
    # Columns through both floors
    for u in [*BAYS[:-1], *(b - 6.75 for b in BAYS[1:]), BAYS[-1], 19.0, 27.0, 35.3, RIGHT - 0.2]:
        u = max(u, LEFT + 0.35)
        top = 9.0 if u in (19.0, 27.0) else roof_at(front, back, u, FRONT) - 0.5  # below the timber gable
        m.box("Column", u - 0.32, u + 0.32, FRONT - 0.3, FRONT + 0.34, FLOOR, top, skip="zZ")
    # Side and platform walls
    top = [roof_at(front, back, u, BACK) - 0.5 for u in (LEFT, RIGHT)]
    ribbon = [(FRONT + 5.0, FRONT + 20.0, 6.6, 8.0, 10, 1)]
    left_wall(m, "White", LEFT, wall, BACK, UPPER, top[0], ribbon, **NEW_STYLE)
    right_wall(m, "White", RIGHT, wall, BACK, UPPER, top[1], ribbon, **NEW_STYLE)
    back_wall(m, "White", LEFT, RIGHT, BACK, UPPER, 8.3, spread(LEFT, RIGHT, 13, 5.2, 6.2, 7.9, 4, 1), **NEW_STYLE)
    roof_wall(m, "Timber", front, back, LEFT, RIGHT, BACK, 8.3, 1)


def outside_stairs(m):
    """Steel stairs at the north end."""
    u0, u1, start, end = RIGHT + 0.2, RIGHT + 1.9, FRONT + 11.0, FRONT + 1.6
    count = 26
    for i in range(count):
        t = i / count
        v, z = start + (end - start) * t, FLOOR + (UPPER - FLOOR) * (i + 1) / count
        m.box("Column", u0, u1, v - 0.34, v, z - 0.06, z)
    for u in (u0, u1):
        m.beam("Strut", (u, start, FLOOR), (u, end, UPPER), 0.1, 0.3)
        m.beam("Strut", (u, start, FLOOR + 1.0), (u, end, UPPER + 1.0), 0.06, 0.06)
        for t in steps_between(0.0, 1.0, 0.125):
            v, z = start + (end - start) * t, FLOOR + (UPPER - FLOOR) * t
            m.beam("Strut", (u, v, z), (u, v, z + 1.0), 0.04, 0.04)
    m.box("Column", RIGHT, u1, FRONT + 0.3, end, UPPER - 0.2, UPPER)


def platform_canopy(m):
    """Low roof along the side facing the tracks, where the passage from the platforms comes up."""
    m.box("Fascia", LEFT + 4.0, RIGHT - 6.0, BACK, BACK + 1.4, 4.3, 4.6, skip="yz")
    m.poly("Soffit", [(LEFT + 4.0, BACK + 1.4, 4.3), (RIGHT - 6.0, BACK + 1.4, 4.3), (RIGHT - 6.0, BACK, 4.3), (LEFT + 4.0, BACK, 4.3)])


def new_building(m):
    front, back = roof_lines()
    ground_floor(m)
    upper_floor(m, front, back)
    street_canopy(m)
    folded_roof(m, front, back)
    tall_gable(m, front, back)
    outside_stairs(m)
    platform_canopy(m)
    flag_pole(m, "Steel", 6.0, -4.6, 0.0, 9.5, "FlagRed", "FlagWhite")


def model(m):
    # Old building
    m.material("Stucco", "#efece1", 0.9)
    m.material("OldTrim", "#c2cbc2", 0.8)
    m.material("OldRoof", "#8f9291", 0.95)
    m.material("Plinth", "#6d6f6c", 0.85)
    m.material("Louvre", "#5f5743", 0.7)
    m.material("OldWindow", "#39434a", 0.25, 0.2)
    m.material("VentPane", "#3a3f42", 0.7)
    m.material("SignBlue", "#1f3f78", 0.5)
    m.material("SignWhite", "#f6f5f0", 0.5)
    m.material("RoofLetters", "#b5402c", 0.55)
    m.material("ClockFace", "#f4f1e6", 0.5)
    m.material("Canopy", "#3b3f44", 0.6, 0.2)
    m.material("Paving", "#b1aca2", 0.9)
    m.material("Steel", "#8d959b", 0.45, 0.5)
    m.material("FlagRed", "#c1272d", 0.8)
    m.material("FlagWhite", "#f2f2ee", 0.8)
    # New building
    m.material("Roof", "#9d8a7f", 0.7, 0.15)
    m.material("RoofSeam", "#87756b", 0.7, 0.15)
    m.material("RoofEdge", "#555a5f", 0.55, 0.3)
    m.material("Soffit", "#cf7c50", 0.6)
    m.material("SoffitLine", "#a85f3a", 0.7)
    m.material("Timber", "#ab6d51", 0.75)
    m.material("TimberDark", "#8f5741", 0.75)
    m.material("Fascia", "#c9cdce", 0.6, 0.1)
    m.material("CanopyTop", "#9a9fa2", 0.8)
    m.material("Column", "#a8a7a2", 0.8)
    m.material("White", "#eceae4", 0.85)
    m.material("Frame", "#2f3439", 0.5, 0.4)
    m.material("Strut", "#26282b", 0.5, 0.3)
    m.material("HallGlass", "#4a5a62", 0.2, 0.2)
    m.material("BalconyPane", "#3c464c", 0.2, 0.3)
    m.material("ShopSign", "#2b3036", 0.5)
    m.material("Lamp", "#fff3d6", 0.4)
    with m.placed(-19.9, 59.6, "-X"):
        old_building(m)
    with m.grouped("FarSide"), m.placed(31.0, -65.5, "X"):
        new_building(m)


if __name__ == "__main__":
    run_station("malang", model)
