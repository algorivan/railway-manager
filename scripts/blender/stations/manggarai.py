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
DECK_X = 45.0  # edge of the elevated deck
ISLANDS = (5.0, 19.5, 34.0)
COLUMN_YS = (-52.0, -34.0, -17.0, 0.0, 17.0, 34.0, 52.0)

# Roof: a shallow arc along the tracks
ROOF_X0, ROOF_X1 = -14.0, 84.0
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
        for x0, x1, glass in ((ROOF_X0, 4.0, False), (4.0, 38.0, is_glass), (38.0, 50.0, False), (50.0, 72.0, is_glass), (72.0, ROOF_X1, False)):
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
    for x in (-8.3, *ISLANDS, 44.2, 76.4):
        nodes = [-55.0 + 110.0 * i / 20 for i in range(21)]
        for a, b in zip(nodes, nodes[1:]):
            mid = (a + b) / 2
            la, lb = roof_z(a) - 2.0, roof_z(b) - 2.0
            m.beam("HallSteel", (x, a, la), (x, b, lb), 0.24, 0.26)
            m.beam("HallSteel", (x, a, la), (x, mid, roof_z(mid) - 0.3), 0.13, 0.13)
            m.beam("HallSteel", (x, mid, roof_z(mid) - 0.3), (x, b, lb), 0.13, 0.13)
        for y in COLUMN_YS:
            base = 0.0 if x in (44.2, 76.4) else PLATFORM if x > 0 else 0.0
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


def floors(m):
    # Concourse above the lower tracks
    y0, y1 = -34.0, 34.0
    m.box("HallFloor", -12.0, DECK_X - 0.4, y0, y1, CONCOURSE - 0.12, CONCOURSE, skip="z")
    m.box("ConcreteBand", -12.0, DECK_X - 0.4, y0, y1, CONCOURSE - 0.55, CONCOURSE - 0.12, skip="Z")
    for x in (2.2, 7.8, 16.7, 22.3, 31.2, 36.8):
        m.box("LampGlow", x - 0.1, x + 0.1, y0 + 2, y1 - 2, CONCOURSE - 0.6, CONCOURSE - 0.55, skip="Z")
    for y, direction, origin_x in ((y1, -1, DECK_X - 0.4), (y0, 1, -12.0)):
        width = DECK_X - 0.4 + 12.0
        bays = [(0.4 + i * 3.52, 3.72 + i * 3.52, CONCOURSE + 0.5, 11.9, 2, 2) for i in range(16)]
        m.wall("GreyPanel", (origin_x, y), (direction, 0), width, CONCOURSE - 0.55, 12.7, bays, reveal=0.2, frame="HallSteel", glass="ConcourseGlass")
    # Upper floor: waiting hall next to the elevated platforms
    m.box("HallFloor", -12.0, DECK_X - 0.4, -50.0, 50.0, UPPER_FLOOR - 0.12, UPPER_FLOOR, skip="z")
    m.box("ConcreteBand", -12.0, DECK_X - 0.4, -50.0, 50.0, 12.7, UPPER_FLOOR - 0.12, skip="Z")
    for x in (0.0, 12.0, 24.0, 36.0):
        m.box("LampGlow", x - 0.12, x + 0.12, y0 + 1, y1 - 1, 12.64, 12.7, skip="Z")
    for y in (-49.8, 49.8):
        m.box("RailPane", -12.0, DECK_X - 0.4, y - 0.03, y + 0.03, UPPER_FLOOR, UPPER_FLOOR + 1.1, skip="z")
        m.box("HallSteel", -12.0, DECK_X - 0.4, y - 0.05, y + 0.05, UPPER_FLOOR + 1.1, UPPER_FLOOR + 1.18)
    m.box("RailPane", DECK_X - 0.5, DECK_X - 0.44, -49.8, 49.8, UPPER_FLOOR, UPPER_FLOOR + 1.1, skip="z")
    m.box("HallSteel", DECK_X - 0.52, DECK_X - 0.42, -49.8, 49.8, UPPER_FLOOR + 1.1, UPPER_FLOOR + 1.18)
    for i in range(6):
        x, y = -6.0 + i * 9.0, 0.0
        for side in (-1, 1):
            by = y + side * 24.0
            m.box("SignBlue", x - 1.5, x + 1.5, by - 0.25, by + 0.25, UPPER_FLOOR + 0.42, UPPER_FLOOR + 0.54)
            m.box("HallSteel", x - 1.3, x + 1.3, by - 0.1, by + 0.1, UPPER_FLOOR, UPPER_FLOOR + 0.42, skip="zZ")
    # Shops and ticket gates on the upper floor
    for x, y, w, d in ((-7.0, 38.0, 6.0, 5.0), (-7.0, -38.0, 6.0, 5.0), (10.0, 40.0, 8.0, 4.0), (10.0, -40.0, 8.0, 4.0), (28.0, 40.0, 8.0, 4.0), (28.0, -40.0, 8.0, 4.0), (0.0, 8.0, 5.0, 5.0), (0.0, -8.0, 5.0, 5.0)):
        m.box("LightPanel", x - w / 2, x + w / 2, y - d / 2, y + d / 2, UPPER_FLOOR, UPPER_FLOOR + 3.2, skip="z")
        m.box("SignBlue", x - w / 2 - 0.08, x + w / 2 + 0.08, y - d / 2 - 0.08, y + d / 2 + 0.08, UPPER_FLOOR + 2.4, UPPER_FLOOR + 2.95)
        m.box("ShopWindow", x - w / 2 + 0.5, x + w / 2 - 0.5, y - d / 2 - 0.05, y + d / 2 + 0.05, UPPER_FLOOR + 0.5, UPPER_FLOOR + 2.2, skip="zZ")
    for i in range(12):
        gx = 20.0 + i * 1.6
        m.box("HallSteel", gx - 0.14, gx + 0.14, 15.0, 16.7, UPPER_FLOOR, UPPER_FLOOR + 1.0, skip="z")
        m.box("SignRed", gx - 0.15, gx + 0.15, 15.0, 15.3, UPPER_FLOOR + 1.0, UPPER_FLOOR + 1.1)
    # Escalators from the islands to the concourse, and from there to the upper floor
    for x in ISLANDS:
        for side in (-1, 1):
            flight(m, x, side * 32.0, side * 20.5, PLATFORM, CONCOURSE)
    for x in (12.0, 27.0, 41.0):
        flight(m, x, -5.0, 5.4, CONCOURSE, UPPER_FLOOR)


def flight(m, x, y0, y1, z0, z1):
    for dx, w, mat, lift in ((0.0, 1.5, "EscalatorDark", 0.0), (-0.85, 0.16, "HallSteel", 0.75), (0.85, 0.16, "HallSteel", 0.75)):
        m.beam(mat, (x + dx, y0, z0 + lift), (x + dx, y1, z1 + lift), w, 0.35 if lift == 0 else 0.9)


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
