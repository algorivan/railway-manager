"""
Manggarai: the white building of 1918 on the street, the grey entrance block next to it, and the big
hall with concourse and curved roof over both track levels.

Coordinates are the game's: x runs across the tracks and y is minus the game's z. The elevated deck
itself is part of the game scene. The plan follows OpenStreetMap; shapes follow photographs on
Wikimedia Commons, used as reference only. Heights are estimates and logos are left out.

Usage: blender --background --python scripts/blender/stations/manggarai.py -- [--samples 64]
"""

import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from station_kit import StationMesh, bake_occlusion, export_station  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../public/models/stations/manggarai.glb")

PLATFORM = 1.02
CONCOURSE = 7.7  # floor above the lower tracks and their wires
UPPER_FLOOR = 13.62  # platform level of the elevated deck
DECK_X = 11.5  # edge of the elevated deck, which lies above the four westernmost ground tracks
WEST_X = 43.6  # end of the concourse below the deck
DECK_UNDERSIDE = 10.8  # below the beams of the deck
ISLANDS = (5.0, 19.5, 34.0)
UPPER_ISLANDS = (19.5, 34.0)
COLUMN_YS = (-52.0, -34.0, -17.0, 0.0, 17.0, 34.0, 52.0)

# Roof: a shallow arc along the tracks
ROOF_X0, ROOF_X1 = -14.0, 49.0
ROOF_HALF, CROWN_Z, RISE = 58.0, 27.6, 6.4
RADIUS = (ROOF_HALF**2 + RISE**2) / (2 * RISE)


def roof_z(y):
    return CROWN_Z - RADIUS + math.sqrt(RADIUS**2 - y**2)


def roof(m):
    ys = [-ROOF_HALF + 2 * ROOF_HALF * i / 24 for i in range(25)]
    for a, b in zip(ys, ys[1:]):
        za, zb = roof_z(a), roof_z(b)
        is_glass = abs((a + b) / 2) < 3 or 27 < abs((a + b) / 2) < 31
        # Skylight bands above the tracks, solid sheets elsewhere
        for x0, x1, glass in ((ROOF_X0, 4.0, False), (4.0, 40.0, is_glass), (40.0, ROOF_X1, False)):
            m.poly("SkylightPane" if glass else "RoofSheet", [(x0, a, za), (x1, a, za), (x1, b, zb), (x0, b, zb)])
            m.poly("SkylightPane" if glass else "RoofCeiling", [(x0, b, zb - 0.18), (x1, b, zb - 0.18), (x1, a, za - 0.18), (x0, a, za - 0.18)])
        for x in (ROOF_X0, ROOF_X1):
            m.beam("RoofTrim", (x, a, za - 0.25), (x, b, zb - 0.25), 0.4, 0.75)
    for y in (-ROOF_HALF, ROOF_HALF):
        m.box("RoofTrim", ROOF_X0, ROOF_X1, y - 0.2, y + 0.2, roof_z(y) - 0.6, roof_z(y) + 0.1)
    x = ROOF_X0 + 3.5
    while x < ROOF_X1:
        for a, b in zip(ys[::2], ys[2::2]):
            m.beam("RoofTrim", (x, a, roof_z(a) + 0.05), (x, b, roof_z(b) + 0.05), 0.1, 0.12)
        x += 3.5

    # Lattice girders along the tracks, carried by columns on the islands and beside the deck
    for x in (-8.3, *ISLANDS, WEST_X + 1.0):
        nodes = [-55.0 + 110.0 * i / 20 for i in range(21)]
        for a, b in zip(nodes, nodes[1:]):
            mid = (a + b) / 2
            la, lb = roof_z(a) - 2.0, roof_z(b) - 2.0
            m.beam("HallSteel", (x, a, la), (x, b, lb), 0.24, 0.26)
            m.beam("HallSteel", (x, a, la), (x, mid, roof_z(mid) - 0.3), 0.13, 0.13)
            m.beam("HallSteel", (x, mid, roof_z(mid) - 0.3), (x, b, lb), 0.13, 0.13)
        for y in COLUMN_YS:
            base = PLATFORM if x in ISLANDS else 0.0
            m.box("ColumnClad", x - 0.45, x + 0.45, y - 0.45, y + 0.45, base, UPPER_FLOOR, skip="zZ")
            m.box("HallSteel", x - 0.24, x + 0.24, y - 0.24, y + 0.24, UPPER_FLOOR, roof_z(y) - 1.9, skip="zZ")
            for side in (-1, 1):
                m.beam("HallSteel", (x, y, roof_z(y) - 5.0), (x, y + side * 2.75, roof_z(y + side * 2.75) - 2.0), 0.16, 0.16)
    for y in COLUMN_YS:
        m.box("HallSteel", ROOF_X0 + 0.5, ROOF_X1 - 0.5, y - 0.12, y + 0.12, roof_z(y) - 0.75, roof_z(y) - 0.3)


def louvres(m):
    """Open slats between the upper floor and the roof on the street side."""
    x = -12.4
    for i in range(23):
        y = -55.0 + 5.0 * i
        m.box("HallSteel", x - 0.1, x + 0.1, y - 0.1, y + 0.1, 11.6, roof_z(y) - 0.5, skip="zZ")
    z = 14.4
    while z < CROWN_Z - 0.8:
        reach = min(56.0, math.sqrt(max(0.0, RADIUS**2 - (z + 0.7 - CROWN_Z + RADIUS) ** 2)))
        m.box("LouvreSlat", x - 0.45, x - 0.1, -reach, reach, z, z + 0.16)
        z += 1.15
    # White concrete band below the slats, open towards the old building's roof
    m.box("ConcreteBand", x - 0.3, x + 0.3, -56.0, 56.0, 11.2, 13.7)
    for y in COLUMN_YS:
        m.box("ConcreteBand", x - 0.6, x + 0.6, y - 0.6, y + 0.6, 0.0, 11.2, skip="zZ")


def floor_slab(m, x0, x1, y0, y1, z0, z1, holes):
    """Floor with real holes (x0, x1, y0, y1) for the escalators, and its white underside."""
    xs = sorted({x0, x1, *(h[0] for h in holes), *(h[1] for h in holes)})
    ys = sorted({y0, y1, *(h[2] for h in holes), *(h[3] for h in holes)})
    for a, b in zip(xs, xs[1:]):
        for c, d in zip(ys, ys[1:]):
            if any(h[0] < (a + b) / 2 < h[1] and h[2] < (c + d) / 2 < h[3] for h in holes):
                continue
            m.poly("HallFloor", [(a, c, z1), (b, c, z1), (b, d, z1), (a, d, z1)])
            m.poly("ConcreteBand", [(a, d, z0), (b, d, z0), (b, c, z0), (a, c, z0)])
    m.box("ConcreteBand", x0, x1, y0, y1, z0, z1, skip="zZ")
    for a, b, c, d in holes:
        m.poly("ConcreteBand", [(a, c, z0), (a, c, z1), (a, d, z1), (a, d, z0)][::-1])
        m.poly("ConcreteBand", [(b, d, z0), (b, d, z1), (b, c, z1), (b, c, z0)][::-1])
        m.poly("ConcreteBand", [(b, c, z0), (b, c, z1), (a, c, z1), (a, c, z0)][::-1])
        m.poly("ConcreteBand", [(a, d, z0), (a, d, z1), (b, d, z1), (b, d, z0)][::-1])


def balustrade(m, x0, x1, y0, y1, z, open_side):
    """Glass around an escalator hole; `open_side` is the end where people step off: -1 or 1 in y."""
    for x in (x0, x1):
        m.box("RailPane", x - 0.02, x + 0.02, y0, y1, z, z + 1.05, skip="z")
        m.box("HallSteel", x - 0.04, x + 0.04, y0, y1, z + 1.05, z + 1.12)
    y = y0 if open_side > 0 else y1
    m.box("RailPane", x0, x1, y - 0.02, y + 0.02, z, z + 1.05, skip="z")
    m.box("HallSteel", x0, x1, y - 0.04, y + 0.04, z + 1.05, z + 1.12)


def kiosk(m, x, y, w, d, floor):
    m.box("LightPanel", x - w / 2, x + w / 2, y - d / 2, y + d / 2, floor, floor + 2.9, skip="z")
    m.box("SignBlue", x - w / 2 - 0.08, x + w / 2 + 0.08, y - d / 2 - 0.08, y + d / 2 + 0.08, floor + 2.3, floor + 2.8)
    m.box("ShopWindow", x - w / 2 + 0.5, x + w / 2 - 0.5, y - d / 2 - 0.05, y + d / 2 + 0.05, floor + 0.5, floor + 2.1, skip="zZ")


def bench(m, x, y, floor):
    m.box("SignBlue", x - 1.5, x + 1.5, y - 0.25, y + 0.25, floor + 0.42, floor + 0.54)
    m.box("HallSteel", x - 1.3, x + 1.3, y - 0.1, y + 0.1, floor, floor + 0.42, skip="zZ")


def floors(m):
    # Concourse between the ground tracks and the deck
    y0, y1 = -34.0, 34.0
    ground_holes = [(x - 1.1, x + 1.1, *sorted((side * 21.0, side * 30.5))) for x in ISLANDS for side in (-1, 1)]
    floor_slab(m, -12.0, WEST_X, y0, y1, CONCOURSE - 0.55, CONCOURSE, ground_holes)
    for x in (2.2, 7.8, 16.7, 22.3, 31.2, 36.8):
        m.box("LampGlow", x - 0.1, x + 0.1, y0 + 2, y1 - 2, CONCOURSE - 0.6, CONCOURSE - 0.55, skip="Z")
    # Glazed fronts: up to the waiting hall on one side, only up to the beams below the deck
    for a, b, top, count in ((-12.0, DECK_X, 12.7, 6), (DECK_X, WEST_X, DECK_UNDERSIDE, 9)):
        step = (b - a) / count
        bays = [(i * step + 0.2, (i + 1) * step - 0.2, CONCOURSE + 0.5, top - 0.5, 2, 2) for i in range(count)]
        for y, direction, origin_x in ((y1, -1, b), (y0, 1, a)):
            m.wall("GreyPanel", (origin_x, y), (direction, 0), b - a, CONCOURSE - 0.55, top, bays, reveal=0.2, frame="HallSteel", glass="ConcourseGlass")
    bays = [(i * 4.86 + 0.2, (i + 1) * 4.86 - 0.2, CONCOURSE + 0.5, DECK_UNDERSIDE - 0.5, 2, 2) for i in range(14)]
    m.wall("GreyPanel", (WEST_X, y0), (0, 1), y1 - y0, CONCOURSE - 0.55, DECK_UNDERSIDE, bays, reveal=0.2, frame="HallSteel", glass="ConcourseGlass")
    for i in range(12):  # ticket gates
        gx = -9.0 + i * 1.6
        m.box("HallSteel", gx - 0.14, gx + 0.14, 15.0, 16.7, CONCOURSE, CONCOURSE + 1.0, skip="z")
        m.box("SignRed", gx - 0.15, gx + 0.15, 15.0, 15.3, CONCOURSE + 1.0, CONCOURSE + 1.1)
    for x, y, w, d in ((26.75, 27.0, 6.0, 5.0), (26.75, -27.0, 6.0, 5.0), (12.2, -27.0, 6.0, 5.0), (40.2, 0.0, 3.4, 9.0)):
        kiosk(m, x, y, w, d, CONCOURSE)
    for y in (-14.0, 14.0):
        bench(m, 26.75, y, CONCOURSE)

    # Waiting hall beside the deck, one floor above the concourse
    hall_x = DECK_X - 0.45
    floor_slab(m, -12.0, hall_x, -50.0, 50.0, 12.7, UPPER_FLOOR, [(0.9, 3.1, -4.4, 5.4)])
    for x in (-6.0, 6.0):
        m.box("LampGlow", x - 0.12, x + 0.12, y0 + 1, y1 - 1, 12.64, 12.7, skip="Z")
    for y in (-49.8, 49.8):
        m.box("RailPane", -12.0, hall_x, y - 0.03, y + 0.03, UPPER_FLOOR, UPPER_FLOOR + 1.1, skip="z")
        m.box("HallSteel", -12.0, hall_x, y - 0.05, y + 0.05, UPPER_FLOOR + 1.1, UPPER_FLOOR + 1.18)
    m.box("RailPane", hall_x - 0.1, hall_x - 0.04, -49.8, 49.8, UPPER_FLOOR, UPPER_FLOOR + 1.1, skip="z")
    m.box("HallSteel", hall_x - 0.12, hall_x - 0.02, -49.8, 49.8, UPPER_FLOOR + 1.1, UPPER_FLOOR + 1.18)
    for x in (-5.5, 6.5):
        for y in (-29.0, -21.0, 21.0, 29.0):
            bench(m, x, y, UPPER_FLOOR)
    for x, y, w, d in ((-7.5, 40.0, 6.0, 5.0), (-7.5, -40.0, 6.0, 5.0), (5.0, 42.0, 8.0, 4.0), (5.0, -42.0, 8.0, 4.0), (-6.5, 8.0, 5.0, 5.0), (-6.5, -8.0, 5.0, 5.0)):
        kiosk(m, x, y, w, d, UPPER_FLOOR)

    # Escalators: ground platforms to the concourse, and from there to the hall and the deck
    for x in ISLANDS:
        for side in (-1, 1):
            flight(m, x, side * 32.0, side * 20.8, PLATFORM, CONCOURSE)
            balustrade(m, x - 1.1, x + 1.1, *sorted((side * 21.0, side * 30.5)), CONCOURSE, -side)
    flight(m, 2.0, -5.0, 5.6, CONCOURSE, UPPER_FLOOR)
    balustrade(m, 0.9, 3.1, -4.4, 5.4, UPPER_FLOOR, 1)
    for x in UPPER_ISLANDS:
        for side in (-1, 1):
            flight(m, x, side * 4.0, side * 14.6, CONCOURSE, UPPER_FLOOR)
            balustrade(m, x - 1.1, x + 1.1, *sorted((side * 5.4, side * 14.4)), UPPER_FLOOR, side)


def flight(m, x, y0, y1, z0, z1):
    """Escalator with steps, side panels and black handrails."""
    count = 26
    for i in range(count):
        ya, yb = (y0 + (y1 - y0) * t / count for t in (i, i + 1))
        za, zb = (z0 + (z1 - z0) * t / count for t in (i, i + 1))
        low, high = min(ya, yb), max(ya, yb)
        m.poly("EscalatorDark", [(x - 0.62, low, zb), (x + 0.62, low, zb), (x + 0.62, high, zb), (x - 0.62, high, zb)])
        riser = [(x - 0.62, ya, za), (x + 0.62, ya, za), (x + 0.62, ya, zb), (x - 0.62, ya, zb)]
        m.poly("HallSteel", riser if y1 > y0 else riser[::-1])
    m.beam("HallSteel", (x, y0, z0 - 0.35), (x, y1, z1 - 0.35), 1.5, 0.3)
    for s in (-1, 1):
        m.beam("LightPanel", (x + s * 0.75, y0, z0 + 0.1), (x + s * 0.75, y1, z1 + 0.1), 0.16, 0.8)
        m.beam("RailPane", (x + s * 0.75, y0, z0 + 0.7), (x + s * 0.75, y1, z1 + 0.7), 0.04, 0.6)
        m.beam("EscalatorDark", (x + s * 0.75, y0, z0 + 1.03), (x + s * 0.75, y1, z1 + 1.03), 0.1, 0.08)


def hip_roof(m, x0, x1, y0, y1, eave, ridge, over=0.9):
    x0, x1, y0, y1 = x0 - over, x1 + over, y0 - over, y1 + over
    half = (x1 - x0) / 2
    cx = (x0 + x1) / 2
    ya, yb = y0 + half * 0.8, y1 - half * 0.8
    m.poly("TileRoof", [(x1, y0, eave), (x1, y1, eave), (cx, yb, ridge), (cx, ya, ridge)])
    m.poly("TileRoof", [(x0, y1, eave), (x0, y0, eave), (cx, ya, ridge), (cx, yb, ridge)])
    m.poly("TileRoof", [(x0, y0, eave), (x1, y0, eave), (cx, ya, ridge)])
    m.poly("TileRoof", [(x1, y1, eave), (x0, y1, eave), (cx, yb, ridge)])
    m.box("OldTrim", x0, x1, y0, y1, eave - 0.2, eave - 0.02, skip="Z")
    m.beam("TileRidge", (cx, ya, ridge), (cx, yb, ridge), 0.3, 0.25)
    for x, y in ((x0, y0), (x1, y0)):
        m.beam("TileRidge", (x, y, eave), (cx, ya, ridge), 0.24, 0.2)
    for x, y in ((x0, y1), (x1, y1)):
        m.beam("TileRidge", (x, y, eave), (cx, yb, ridge), 0.24, 0.2)


def old_building(m):
    """Symmetrical station building of 1918: raised middle part between two low wings."""
    x0, x1 = -23.5, -13.4
    parts = ((-22.0, 2.0, 5.2, 8.6), (22.0, 46.0, 5.2, 8.6))
    for y0, y1, eave, ridge in parts:
        width = y1 - y0
        openings = [(1.4 + i * 3.75, 2.9 + i * 3.75, 1.7, 3.9, 2, 3) for i in range(6)]
        m.wall("OldWall", (x0, y1), (0, -1), width, 0.0, eave, openings, frame="OldTrim", glass="OldWindow")
        m.wall("OldWall", (x1, y0), (0, 1), width, 0.0, eave, openings, frame="OldTrim", glass="OldWindow")
        m.wall("OldWall", (x0, y0), (1, 0), x1 - x0, 0.0, eave, [(2.0, 3.6, 1.7, 3.9, 2, 3), (6.4, 8.0, 1.7, 3.9, 2, 3)], frame="OldTrim", glass="OldWindow")
        m.wall("OldWall", (x1, y1), (-1, 0), x1 - x0, 0.0, eave, [(2.0, 3.6, 1.7, 3.9, 2, 3), (6.4, 8.0, 1.7, 3.9, 2, 3)], frame="OldTrim", glass="OldWindow")
        m.box("OldPlinth", x0 - 0.1, x0, y0, y1, 0.0, 0.9, skip="X")
        hip_roof(m, x0, x1, y0, y1, eave, ridge)
    # Middle part with the ticket hall
    y0, y1, fx = 2.0, 22.0, -25.5
    top = 9.0
    small = [(1.6 + i * 2.95 + k * 0.85, 2.2 + i * 2.95 + k * 0.85, 6.5, 7.9, 1, 2) for i in range(6) for k in range(2) if i not in (2, 3)]
    doors = [(3.0 + i * 5.2, 6.6 + i * 5.2, 0.3, 3.7, 2, 1) for i in range(3)]
    m.wall("OldWall", (fx, y1), (0, -1), y1 - y0, 0.0, top, small + doors, frame="OldTrim", glass="OldWindow")
    m.wall("OldWall", (x1, y0), (0, 1), y1 - y0, 0.0, top, small, frame="OldTrim", glass="OldWindow")
    m.wall("OldWall", (fx, y0), (1, 0), x1 - fx, 0.0, top)
    m.wall("OldWall", (x1, y1), (-1, 0), x1 - fx, 0.0, top)
    hip_roof(m, fx, x1, y0, y1, top, 13.0, over=1.1)
    cy = (y0 + y1) / 2
    disc = [(math.cos(math.tau * i / 16), math.sin(math.tau * i / 16)) for i in range(16)]
    m.poly("OldWindow", [(fx - 0.05, cy - 0.8 * a, 7.2 + 0.8 * b) for a, b in disc])
    m.box("SignPlate", fx - 0.12, fx, cy - 3.6, cy + 3.6, 5.0, 6.1, skip="X")
    m.text("SignBlue", "MANGGARAI", 0.95, (fx - 0.16, cy, 5.2), 0.08, facing="-X")
    # Tiled canopy above the entrance
    a, b = fx - 3.6, fx
    m.poly("TileRoof", [(a, y1 + 0.8, 3.9), (a, y0 - 0.8, 3.9), (b, y0 - 0.8, 4.9), (b, y1 + 0.8, 4.9)])
    m.poly("OldTrim", [(a, y0 - 0.8, 3.8), (a, y1 + 0.8, 3.8), (b, y1 + 0.8, 4.8), (b, y0 - 0.8, 4.8)])
    m.box("OldTrim", a - 0.08, a, y0 - 0.8, y1 + 0.8, 3.72, 3.98)
    for i in range(6):
        y = y0 + 0.4 + i * (y1 - y0 - 0.8) / 5
        m.box("OldWall", a + 0.2, a + 0.55, y - 0.18, y + 0.18, 0.0, 3.85, skip="zZ")
    # Small lantern on the ridge
    cx = (fx + x1) / 2
    m.box("OldWall", cx - 0.9, cx + 0.9, cy - 0.9, cy + 0.9, 12.3, 14.0, skip="z")
    m.poly("TileRoof", [(cx - 1.3, cy - 1.3, 14.0), (cx + 1.3, cy - 1.3, 14.0), (cx, cy, 15.0)])
    m.poly("TileRoof", [(cx + 1.3, cy - 1.3, 14.0), (cx + 1.3, cy + 1.3, 14.0), (cx, cy, 15.0)])
    m.poly("TileRoof", [(cx + 1.3, cy + 1.3, 14.0), (cx - 1.3, cy + 1.3, 14.0), (cx, cy, 15.0)])
    m.poly("TileRoof", [(cx - 1.3, cy + 1.3, 14.0), (cx - 1.3, cy - 1.3, 14.0), (cx, cy, 15.0)])


def entrance_block(m):
    """Grey block with a dark glass front beside the old building."""
    x0, x1, y0, y1 = -28.0, -12.8, -68.0, -25.0
    base, high, low = 5.4, 16.2, 13.4
    length = y1 - y0
    openings = [(2.0 + i * 4.6, 4.4 + i * 4.6, 1.6, 3.9, 2, 2) for i in range(4)]
    openings += [(21.0 + i * 7.2, 27.0 + i * 7.2, 0.1, 3.9, 1, 7) for i in range(3)]
    m.wall("LightPanel", (x0, y1), (0, -1), length, 0.0, base, openings, reveal=0.25, frame="HallSteel", glass="OfficeWindow")
    for origin, direction in (((x0, y0), (1, 0)), ((x1, y1), (-1, 0))):
        m.wall("LightPanel", origin, direction, x1 - x0, 0.0, base)
    # The roof line falls away from the hall
    a, b = x0 - 0.5, x1
    glass = [(a, y1, base + 0.5), (a, y0, base + 0.5), (a, y0, low - 0.6), (a, y1, high - 0.6)]
    m.poly("CurtainPane", glass)
    cols, rows = 14, 5
    for i in range(cols + 1):
        t = i / cols
        y = y1 - length * t
        z_top = high - 0.6 - (high - low) * t
        m.box("HallSteel", a - 0.09, a, y - 0.06, y + 0.06, base + 0.5, z_top, skip="X")
    for k in range(1, rows):
        t = k / rows
        m.beam("HallSteel", (a - 0.05, y1, base + 0.5 + (high - base - 1.1) * t), (a - 0.05, y0, base + 0.5 + (low - base - 1.1) * t), 0.09, 0.1)
    m.box("GreyPanel", a - 0.15, b, y0 - 0.2, y1 + 0.2, base, base + 0.5)
    m.beam("GreyPanel", (a + 0.1, y1 + 0.2, high - 0.3), (a + 0.1, y0 - 0.2, low - 0.3), 0.6, 0.7)
    for y, top in ((y0, low), (y1, high)):
        quad = [(a, y, base), (b, y, base), (b, y, top), (a, y, top)]
        m.poly("GreyPanel", quad if y == y0 else quad[::-1])
    m.poly("GreyPanel", [(b, y0, base), (b, y1, base), (b, y1, high), (b, y0, low)])
    m.poly("FlatRoof", [(a, y0, low - 0.05), (b, y0, low - 0.05), (b, y1, high - 0.05), (a, y1, high - 0.05)])
    m.text("SignRed", "STASIUN MANGGARAI", 1.9, (a - 0.25, (y0 + y1) / 2 - 3.0, 10.4), 0.22, facing="-X")


def define_materials(m):
    m.material("RoofSheet", "#d9dcdc", 0.55, 0.2)
    m.material("RoofTrim", "#c3c7c8", 0.55, 0.2)
    m.material("RoofCeiling", "#b9b7ae", 0.85)
    m.material("SkylightPane", "#dfe8ea", 0.35)
    m.material("HallSteel", "#c6c4ba", 0.55, 0.2)
    m.material("LouvreSlat", "#b3ab9b", 0.65, 0.1)
    m.material("ConcreteBand", "#d5d3cc", 0.86)
    m.material("ColumnClad", "#e6e6e2", 0.6)
    m.material("GreyPanel", "#767d85", 0.6, 0.15)
    m.material("LightPanel", "#b4bac0", 0.65, 0.1)
    m.material("CurtainPane", "#39444f", 0.18, 0.4)
    m.material("ConcourseGlass", "#5e7f93", 0.16, 0.3)
    m.material("RailPane", "#a9bcc4", 0.2, 0.2)
    m.material("ShopWindow", "#4a4438", 0.3, 0.1)
    m.material("OfficeWindow", "#2a3947", 0.2, 0.35)
    m.material("HallFloor", "#c8c6bf", 0.38)
    m.material("FlatRoof", "#9b9a94", 0.92)
    m.material("EscalatorDark", "#4a4f55", 0.6, 0.2)
    m.material("LampGlow", "#fff1c4", 0.5)
    m.material("SignRed", "#e23a2e", 0.5)
    m.material("SignBlue", "#1f5f9e", 0.5)
    m.material("SignPlate", "#f3f3ee", 0.6)
    m.material("OldWall", "#efece3", 0.86)
    m.material("OldTrim", "#dcd6c8", 0.75)
    m.material("OldPlinth", "#8d8779", 0.86)
    m.material("OldWindow", "#33414a", 0.2, 0.3)
    m.material("TileRoof", "#c0592f", 0.82)
    m.material("TileRidge", "#a94c28", 0.82)


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    samples = int(argv[argv.index("--samples") + 1]) if "--samples" in argv else 64
    bpy.ops.wm.read_factory_settings(use_empty=True)
    m = StationMesh()
    define_materials(m)
    roof(m)
    louvres(m)
    floors(m)
    old_building(m)
    entrance_block(m)
    objects = m.build()
    tris = sum(len(p.vertices) - 2 for ob in objects for p in ob.data.polygons)
    print(f"[STATION] {tris} triangles, {len(objects)} materials")
    bake_occlusion(objects, samples)
    if "--blend" in argv:
        bpy.ops.wm.save_as_mainfile(filepath=argv[argv.index("--blend") + 1])
    export_station(os.path.normpath(OUT))


if __name__ == "__main__":
    main()
