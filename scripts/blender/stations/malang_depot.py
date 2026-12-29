"""
Malang: the railway buildings around the station, as nodes that `src/three3d/depotYard3D.ts` moves:
- `CarriageShed`: long shed beside the platforms. x = 0 is the depot track of the game.
- `SignalHouse`: signal house B. x = 0 is the depot track of the game.
- `LocoDepot`: locomotive shed, workshop, office and fuel point. x = 0 is its middle track.
- `Turntable`: turntable in its pit around the origin; it reaches below the ground.

y runs north, so the ground plan matches the game (z = -y). Outlines of the sheds follow
OpenStreetMap; shapes follow photographs, used as reference only. Heights are estimates, the signal
house and the turntable stand closer to the station than in reality.

Usage: blender --background --python scripts/blender/stations/malang_depot.py -- [--samples 64] [--size 1024]
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from building_shapes import cylinder, dome, hip_roof, steps_between, walls  # noqa: E402
from station_kit import run_station  # noqa: E402

STYLE = {"frame": "SashWhite", "glass": "DepotWindow", "reveal": 0.18}


def sheet_gable(m, x0, x1, y0, y1, eave, ridge, over=0.7, vent=2.0):
    """Corrugated gable roof along y with a raised vent on the ridge and light panels."""
    mid = (x0 + x1) / 2
    half = (x1 - x0) / 2 + over
    a, b = y0 - over, y1 + over

    def height(x):
        return ridge - (ridge - eave) * abs(x - mid) / half

    for s in (-1, 1):
        low, top = mid + s * half, mid + s * (vent * 0.7)
        bays = steps_between(a, b, 6.0)
        for i, (p, q) in enumerate(zip(bays, bays[1:])):
            for k, (u0, u1) in enumerate(((0.0, 0.42), (0.42, 0.62), (0.62, 1.0))):
                xa, xb = low + (top - low) * u0, low + (top - low) * u1
                mat = "LightPanel" if k == 1 and i % 2 else ("SheetOld" if (i + k) % 5 == 2 else "Sheet")
                quad = [(xa, p, height(xa)), (xb, p, height(xb)), (xb, q, height(xb)), (xa, q, height(xa))]
                m.poly(mat, quad if s < 0 else quad[::-1])
        quad = [(low, a, eave - 0.1), (top, a, height(top) - 0.1), (top, b, height(top) - 0.1), (low, b, eave - 0.1)]
        m.poly("RoofInside", quad[::-1] if s < 0 else quad)
        for y in steps_between(a + 0.3, b - 0.3, 1.1):  # ribs
            m.beam("Sheet", (low, y, eave + 0.03), (top, y, height(top) + 0.03), 0.1, 0.06)
        m.box("Gutter", low - 0.12, low + 0.12, a, b, eave - 0.2, eave + 0.02, skip="")
        # Vent
        x = mid + s * vent * 0.7
        m.box("VentDark", x - 0.04, x + 0.04, a + 2, b - 2, height(top) - 0.1, ridge + 0.55, skip="zZ")
        for z in (0.0, 0.22, 0.44):
            m.box("Gutter", x - 0.1, x + 0.1, a + 2, b - 2, height(top) + 0.12 + z, height(top) + 0.18 + z)
        cap = [(mid + s * vent, a + 1.6, ridge + 0.45), (mid, a + 1.6, ridge + 1.0), (mid, b - 1.6, ridge + 1.0), (mid + s * vent, b - 1.6, ridge + 0.45)]
        m.poly("Sheet", cap if s < 0 else cap[::-1])
        m.poly("RoofInside", [(p, q, r - 0.06) for p, q, r in (cap[::-1] if s < 0 else cap)])
    for y, flip in ((a + 1.6, False), (b - 1.6, True)):
        end = [(mid - vent, y, ridge + 0.45), (mid - vent * 0.7, y, height(mid - vent * 0.7)), (mid + vent * 0.7, y, height(mid + vent * 0.7)), (mid + vent, y, ridge + 0.45), (mid, y, ridge + 1.0)]
        m.poly("SheetOld", end[::-1] if flip else end)
    return height


def gable_front(m, height, x0, x1, y, sill, north, mat="FrontSheet"):
    """Sheeted gable above the open bays, with upright boards."""
    mid = (x0 + x1) / 2
    face = [(x0, y, sill), (x1, y, sill), (x1, y, height(x1)), (mid, y, height(mid)), (x0, y, height(x0))]
    m.poly(mat, face[::-1] if north else face)
    m.poly("RoofInside", [(x, y - (0.12 if north else -0.12), z) for x, _, z in (face if north else face[::-1])])
    out = 1 if north else -1
    for x in steps_between(x0 + 0.3, x1 - 0.3, 0.62):
        m.box(mat, x - 0.04, x + 0.04, y, y + out * 0.07, sill, height(x) - 0.12, skip="zZ")
    m.box("SteelBlue", x0, x1, y - 0.12, y + 0.16, sill - 0.3, sill)


def trusses(m, height, x0, x1, ys, tie):
    mid = (x0 + x1) / 2
    for y in ys:
        m.box("SteelBlue", x0, x1, y - 0.07, y + 0.07, tie - 0.12, tie + 0.06, skip="xX")
        for s, edge in ((-1, x0), (1, x1)):
            m.box("SteelBlue", edge - 0.13, edge + 0.13, y - 0.13, y + 0.13, 0.0, tie + 0.3, skip="zZ")
            m.beam("SteelBlue", (edge, y, height(edge) - 0.25), (mid, y, height(mid) - 0.35), 0.12, 0.16)
            for t in (0.33, 0.66):
                x = mid + (edge - mid) * t
                m.beam("SteelBlue", (x, y, tie), (x, y, height(x) - 0.25), 0.08, 0.08)
                m.beam("SteelBlue", (x, y, tie), (mid + (edge - mid) * (t - 0.33), y, height(mid + (edge - mid) * (t - 0.33)) - 0.3), 0.07, 0.07)


def side_wall(m, x, y0, y1, top, s):
    """Plastered foot, ribbon of steel windows and sheet above."""
    def strip(mat, z0, z1, a=y0, b=y1, d=0.0):
        quad = [(x + s * d, a, z0), (x + s * d, b, z0), (x + s * d, b, z1), (x + s * d, a, z1)]
        m.poly(mat, quad if s > 0 else quad[::-1])
        m.poly("InsideWall", [(p - s * 0.1, q, r) for p, q, r in (quad[::-1] if s > 0 else quad)])
    strip("DepotPlinth", 0.0, 0.5)
    strip("DepotWall", 0.5, 1.7)
    strip("DepotWindow", 1.7, 3.1)
    strip("SheetOld", 3.1, top)
    m.box("DepotWall", x - 0.04, x + s * 0.1, y0, y1, 1.62, 1.74)
    for y in steps_between(y0, y1, 1.5):
        m.box("SashWhite", x - 0.02, x + s * 0.06, y - 0.035, y + 0.035, 1.7, 3.1, skip="zZ")
    m.box("SashWhite", x - 0.02, x + s * 0.05, y0, y1, 2.38, 2.44)
    for y in steps_between(y0, y1, 3.0):
        m.box("SheetOld", x, x + s * 0.06, y - 0.05, y + 0.05, 3.1, top, skip="zZ")


def buffer_stop(m, x, y, facing):
    for s in (-0.53, 0.53):
        m.beam("StopRed", (x + s, y, 0.2), (x + s, y, 1.35), 0.14, 0.16)
        m.beam("SteelDark", (x + s, y + facing * 1.5, 0.25), (x + s, y, 1.2), 0.12, 0.12)
    m.box("StopRed", x - 1.0, x + 1.0, y - 0.12, y + 0.12, 1.0, 1.36)
    for k in range(5):
        m.box("SignWhite", x - 0.95 + k * 0.42, x - 0.75 + k * 0.42, y - 0.14, y + 0.14, 1.02, 1.34, skip="xXzZ")


def carriage_shed(m):
    x0, x1, y0, y1 = -4.3, 14.3, -29.0, 34.0
    height = sheet_gable(m, x0, x1, y0, y1, 5.7, 9.0)
    gable_front(m, height, x0, x1, y1, 5.1, True)
    gable_front(m, height, x0, x1, y0, 5.1, False)
    trusses(m, height, x0, x1, steps_between(y0 + 0.2, y1 - 0.2, 9.0), 5.4)
    side_wall(m, x1, y0, y1, 5.7, 1)
    m.box("Slab", 1.75, 3.35, y0, y1, 0.0, 0.55, skip="z")  # work platforms between the tracks
    m.box("Slab", 6.75, 8.3, y0, y1, 0.0, 0.55, skip="z")
    for x in (2.5, 7.5):
        for y in steps_between(y0 + 4, y1 - 4, 9.0):
            m.box("SteelBlue", x - 0.1, x + 0.1, y - 0.1, y + 0.1, 0.55, 5.4, skip="zZ")
            m.box("DepotLamp", x - 0.6, x + 0.6, y - 0.08, y + 0.08, 5.1, 5.2)
    for x in (5.0, 10.0):
        buffer_stop(m, x, -41.0, -1)


def signal_house(m):
    """White house from the 1930s: the upper floor leans out over the tracks below a flat red edge."""
    x0, x1, y0, y1 = -6.4, -3.0, 117.0, 124.0
    small = [(1.0, 2.0, 1.0, 2.2, 2, 2), (4.6, 5.6, 1.0, 2.2, 2, 2)]
    m.box("DepotPlinth", x0 - 0.05, x1 + 0.05, y0 - 0.05, y1 + 0.05, 0.0, 0.5, skip="z")
    walls(m, "HouseWall", x0, x1, y0, y1, 0.0, 4.3, [(0.7, 1.7, 0.1, 2.3, 1, 2)], [], [], [(y0 + a, y0 + b, *r) for a, b, *r in small], **STYLE)
    walls(m, "HouseWall", x0, x1, y0, y1, 4.3, 7.9, **STYLE)
    # Bay at both ends of the upper floor
    for s, y in ((-1, y0), (1, y1)):
        out = s * 0.95
        low = [(x0 + 0.5, y, 3.2), (x1 - 0.2, y, 3.2), (x1 - 0.2, y + out, 4.5), (x0 + 0.5, y + out, 4.5)]
        m.poly("HouseWall", low if s < 0 else low[::-1])
        a, b = sorted((y, y + out))
        m.box("HouseWall", x0 + 0.5, x1 - 0.2, a, b, 4.5, 5.2, skip="zZ")
        m.box("DepotWindow", x0 + 0.55, x1 - 0.25, a, b, 5.2, 6.5, skip="zZ")
        m.box("HouseWall", x0 + 0.5, x1 - 0.2, a, b, 6.5, 6.8, skip="z")
        for x in steps_between(x0 + 0.55, x1 - 0.25, 0.7):
            m.box("SashWhite", x - 0.04, x + 0.04, y + out - 0.03 * s, y + out + 0.05 * s, 5.2, 6.5, skip="zZ")
    # Ribbon window over the tracks
    m.box("DepotWindow", x1 - 0.02, x1 + 0.03, y0 + 0.5, y1 - 0.5, 5.2, 6.5, skip="xzZ")
    m.box("HouseWall", x1, x1 + 0.12, y0 + 0.4, y1 - 0.4, 5.08, 5.2, skip="x")
    for y in steps_between(y0 + 0.5, y1 - 0.5, 1.0):
        m.box("SashWhite", x1, x1 + 0.07, y - 0.04, y + 0.04, 5.2, 6.5, skip="xzZ")
    m.box("SashWhite", x1, x1 + 0.06, y0 + 0.5, y1 - 0.5, 5.82, 5.88, skip="x")
    # Two roof edges and the low attic with vents
    m.box("RoofRed", x0 - 0.6, x1 + 0.75, y0 - 1.3, y1 + 1.3, 6.8, 6.96)
    m.box("SheetOld", x0 - 0.5, x1 + 0.65, y0 - 1.2, y1 + 1.2, 6.96, 7.0, skip="z")
    m.box("RoofRed", x0 - 0.25, x1 + 0.3, y0 - 0.3, y1 + 0.3, 7.9, 8.06)
    for y in (y0 + 1.6, y0 + 4.0):
        m.box("VentDark", x1, x1 + 0.03, y, y + 1.2, 7.45, 7.68, skip="x")
    m.box("SteelDark", x0 - 0.05, x0, y0 + 2, y0 + 3, 0.1, 2.3)
    for mat, z, size in (("Letter", 7.08, 0.62),):  # letter on both street ends
        m.text(mat, "B", size, ((x0 + x1) / 2, y1 + 0.02, z), 0.05, "Y")
        m.text(mat, "B", size, ((x0 + x1) / 2, y0 - 0.02, z), 0.05, "-Y")
    # Signal wires run off in a low channel
    m.box("Slab", x1 + 0.35, x1 + 0.75, y0 - 24, y1 + 6, 0.0, 0.16, skip="z")


def loco_shed(m):
    x0, x1, y0, y1 = -9.4, 9.4, 23.0, 62.3
    height = sheet_gable(m, x0, x1, y0, y1, 6.0, 9.6)
    gable_front(m, height, x0, x1, y1, 5.4, True, "FrontBlue")
    m.poly("DepotWall", [(x0, y0, 0.0), (x1, y0, 0.0), (x1, y0, 5.4), (x0, y0, 5.4)])
    m.poly("InsideWall", [(x1, y0 + 0.12, 0.0), (x0, y0 + 0.12, 0.0), (x0, y0 + 0.12, 5.4), (x1, y0 + 0.12, 5.4)])
    gable_front(m, height, x0, x1, y0, 5.4, False, "FrontSheet")
    trusses(m, height, x0, x1, steps_between(y0 + 0.2, y1 - 0.2, 7.8), 5.7)
    side_wall(m, x0, y0, y1, 6.0, -1)
    m.poly("Slab", [(x0, y0, 0.03), (x1, y0, 0.03), (x1, y1 + 2.0, 0.03), (x0, y1 + 2.0, 0.03)])
    for x in (-2.75, 2.75):
        for y in steps_between(y0 + 7.8, y1 - 0.2, 7.8):
            m.box("SteelBlue", x - 0.12, x + 0.12, y - 0.12, y + 0.12, 0.0, 5.7, skip="zZ")
        for y in steps_between(y0 + 6, y1 - 6, 9.0):
            m.box("DepotLamp", x - 0.09, x + 0.09, y - 0.7, y + 0.7, 5.35, 5.45)
    for k, x in enumerate((-5.5, 0.0, 5.5)):
        buffer_stop(m, x, y0 + 1.6, -1)
        m.box("Sign", x - 0.45, x + 0.45, y1 + 0.17, y1 + 0.22, 5.62, 6.4)
        m.text("SignWhite", str(k + 1), 0.6, (x, y1 + 0.24, 5.78), 0.03, "Y")
    m.text("SignWhite", "DIPO LOKOMOTIF", 0.72, (0.0, y1 + 0.12, 7.0), 0.06, "Y")
    # Overhead crane
    m.box("CraneYellow", x0 + 0.4, x1 - 0.4, 41.6, 42.3, 5.0, 5.5)
    m.box("CraneYellow", 3.0, 4.4, 41.4, 42.5, 4.6, 5.0)
    m.beam("SteelDark", (3.7, 41.95, 4.6), (3.7, 41.95, 3.0), 0.06, 0.06)
    # Workshop with a flat roof along the east side
    doors = [(a, a + 3.0, 0.05, 3.1, 4, 3) for a in (26.0, 38.0, 50.0)] + [(a, a + 2.4, 1.2, 2.8, 3, 2) for a in (31.5, 34.6, 43.5, 46.6, 55.5, 58.6)]
    walls(m, "DepotWall", x1, 16.0, y0, y1, 0.0, 4.4, [(11.2, 12.6, 0.05, 2.3, 1, 2)], [(11.0, 14.0, 0.05, 3.0, 3, 2)], [], doors, **STYLE)
    m.box("SheetOld", x1 - 0.1, 16.6, y0 - 0.5, y1 + 0.5, 4.4, 4.62)
    m.box("DepotPlinth", 16.0, 16.05, y0, y1, 0.0, 0.5, skip="xz")


def office(m):
    """Long tiled building beside the sheds."""
    x0, x1, y0, y1 = 18.6, 25.6, 61.0, 89.0
    rows = [(y0 + 1.2 + k * 3.4, y0 + 2.6 + k * 3.4, 1.0, 2.6, 2, 3) for k in range(8)]
    side = [(a, b, 0.1 if k == 3 else c, *r) for k, (a, b, c, *r) in enumerate(rows)]
    walls(m, "HouseWall", x0, x1, y0, y1, 0.0, 3.7, [(21.0, 22.4, 1.0, 2.6, 2, 3)], [(21.0, 22.4, 1.0, 2.6, 2, 3)], side, side, **STYLE)
    m.box("DepotPlinth", x0 - 0.05, x1 + 0.05, y0 - 0.05, y1 + 0.05, 0.0, 0.55, skip="zZ")
    hip_roof(m, "RoofTile", x0, x1, y0, y1, 3.7, 6.2, over=0.9, trim="SashWhite", ridge_mat="RoofTile", courses=5)


def fuel_point(m):
    """Fuel tanks in a bund and a filling stand for the locomotives."""
    for y in (72.0, 78.5):
        m.box("Slab", -15.4, -9.8, y - 2.6, y + 2.6, 0.0, 0.25, skip="z")
        for s in (-1.7, 1.7):
            m.box("Slab", -14.8, -10.4, y + s - 0.2, y + s + 0.2, 0.25, 1.1, skip="z")
        ring = [(y + 1.35 * math.cos(math.tau * i / 18), 2.2 + 1.35 * math.sin(math.tau * i / 18)) for i in range(18)]
        for (a, b), (c, d) in zip(ring, ring[1:] + ring[:1]):
            m.poly("TankWhite", [(-15.0, a, b), (-15.0, c, d), (-10.2, c, d), (-10.2, a, b)])
        m.poly("TankWhite", [(-10.2, a, b) for a, b in ring])
        m.poly("TankWhite", [(-15.0, a, b) for a, b in ring][::-1])
        m.box("StopRed", -13.0, -12.2, y - 1.37, y + 1.37, 2.0, 2.4, skip="zZ")
    m.box("Slab", -4.0, -2.4, 71.0, 84.0, 0.0, 0.9, skip="z")
    for y in (74.0, 81.0):
        m.box("SteelBlue", -3.3, -3.1, y - 0.1, y + 0.1, 0.9, 4.9, skip="zZ")
        m.box("StopRed", -3.6, -2.8, y - 1.2, y - 0.6, 0.9, 2.2)
        m.beam("SteelDark", (-3.2, y - 0.9, 2.2), (-2.0, y - 0.9, 3.4), 0.09, 0.09)
    m.box("Sheet", -4.6, -1.8, 71.5, 83.5, 4.9, 5.05)
    # Sand and water: tank on a steel frame
    for x in (-13.6, -11.6):
        for y in (85.0, 87.0):
            m.box("SteelBlue", x - 0.1, x + 0.1, y - 0.1, y + 0.1, 0.0, 6.6, skip="zZ")
    for z in (2.2, 4.4):
        for a, b in (((-13.6, 85.0), (-11.6, 87.0)), ((-13.6, 87.0), (-11.6, 85.0))):
            m.beam("SteelBlue", (*a, z), (*b, z), 0.08, 0.08)
    m.box("SteelBlue", -14.1, -11.1, 84.5, 87.5, 6.6, 6.75)
    cylinder(m, "TankOrange", -12.6, 86.0, 6.75, 9.1, 1.25, segments=18)
    dome(m, "TankOrange", -12.6, 86.0, 9.1, 1.25, 0.4, 18, 3)


def turntable(m):
    radius, floor, n = 8.5, -1.45, 40
    ring = [(math.cos(math.tau * i / n), math.sin(math.tau * i / n)) for i in range(n)]
    pairs = list(zip(ring, ring[1:] + ring[:1]))
    m.poly("PitFloor", [(radius * a, radius * b, floor) for a, b in ring])
    for i, ((a, b), (c, d)) in enumerate(pairs):
        def at(r, z, p=(a, b), q=(c, d)):
            return (r * p[0], r * p[1], z), (r * q[0], r * q[1], z)
        near = abs((a + c) / 2) < 0.24  # gaps for the tracks at both ends
        p, q = at(radius, floor), at(radius, 0.12)
        m.poly("PitWall", [p[1], p[0], q[0], q[1]])
        p, q = at(radius, 0.12), at(radius + 0.45, 0.12)
        m.poly("SignWhite" if i % 2 else "PitDark", [p[0], q[0], q[1], p[1]])
        p, q = at(radius + 0.45, 0.0), at(radius + 0.45, 0.12)
        m.poly("PitWall", [p[0], p[1], q[1], q[0]])
        if not near:  # low white wall around the pit
            p, q, r, s = at(radius + 1.6, 0.0), at(radius + 1.6, 0.85), at(radius + 1.85, 0.85), at(radius + 1.85, 0.0)
            m.poly("HouseWall", [p[1], p[0], q[0], q[1]])
            m.poly("DepotPlinth", [q[0], r[0], r[1], q[1]])
            m.poly("HouseWall", [s[0], s[1], r[1], r[0]])
        if i % 2 == 0:  # concrete ribs on the floor
            m.beam("PitWall", (1.6 * a, 1.6 * b, floor + 0.08), ((radius - 0.2) * a, (radius - 0.2) * b, floor + 0.16), 0.22, 0.18)
    p = radius - 0.75
    for (a, b), (c, d) in pairs:  # ring rail
        m.beam("RailSteel", (p * a, p * b, floor + 0.24), (p * c, p * d, floor + 0.24), 0.08, 0.12)
    cylinder(m, "PitWall", 0.0, 0.0, floor, floor + 0.55, 1.1, 0.9, 16)
    # Bridge: blue plate girders, deck plates with yellow and black stripes, rails and push bars
    end = radius - 0.12
    for s in (-1, 1):
        x = s * 0.53
        side = [(-end, -0.35), (-end * 0.5, -1.1), (end * 0.5, -1.1), (end, -0.35), (end, 0.12), (-end, 0.12)]
        for d in (-0.07, 0.07):
            face = [(x + d, y, z) for y, z in side]
            m.poly("GirderBlue", face if d > 0 else face[::-1])
        for (ya, za), (yb, zb) in zip(side, side[1:] + side[:1]):
            m.beam("GirderBlue", (x, ya, za), (x, yb, zb), 0.26, 0.05)
        for y in steps_between(-end + 0.6, end - 0.6, 1.25):
            m.box("GirderBlue", x - 0.12, x + 0.12, y - 0.03, y + 0.03, -0.75, 0.1, skip="zZ")
        m.box("RailSteel", x - 0.035, x + 0.035, -end, end, 0.15, 0.316)
        for k, y in enumerate(steps_between(-end, end, 0.62)[:-1]):
            step = 2 * end / (len(steps_between(-end, end, 0.62)) - 1)
            outer = s * 1.75
            a, b = sorted((s * 0.72, outer))
            m.box("DeckYellow" if k % 2 else "PitDark", a, b, y, y + step, 0.08, 0.14, skip="yY")
        for y in (-end + 0.8, end - 0.8):
            m.beam("SteelDark", (s * 1.35, y, 0.1), (s * 1.35, y, 0.95), 0.14, 0.14)
            m.beam("PushBar", (s * 1.35, y, 0.95), (s * 3.9, y, 0.98), 0.12, 0.12)
        for y in (-end + 0.5, end - 0.5):
            cylinder(m, "SteelDark", s * 0.95, y, floor + 0.3, floor + 0.75, 0.24, segments=10)
    for y in steps_between(-end + 0.3, end - 0.3, 1.25):
        m.box("GirderBlue", -0.5, 0.5, y - 0.06, y + 0.06, -0.12, 0.06, skip="xX")


def model(m):
    m.material("Sheet", "#8f9a9f", 0.6, 0.3)
    m.material("SheetOld", "#7f8482", 0.75, 0.2)
    m.material("LightPanel", "#c9d3d2", 0.4)
    m.material("RoofInside", "#6f7677", 0.9)
    m.material("Gutter", "#6a7276", 0.6, 0.3)
    m.material("VentDark", "#33393c", 0.8)
    m.material("FrontSheet", "#8b8f8c", 0.75, 0.15)
    m.material("FrontBlue", "#6f8c99", 0.65, 0.2)
    m.material("SteelBlue", "#5b7d8f", 0.5, 0.4)
    m.material("SteelDark", "#3a3f43", 0.55, 0.4)
    m.material("DepotWall", "#e4e1d6", 0.88)
    m.material("InsideWall", "#a9a89f", 0.92)
    m.material("DepotPlinth", "#74766f", 0.85)
    m.material("DepotWindow", "#3d4a50", 0.25, 0.2)
    m.material("SashWhite", "#dfe3e1", 0.6)
    m.material("Slab", "#a5a39a", 0.9)
    m.material("DepotLamp", "#fff3d6", 0.4)
    m.material("StopRed", "#b23a2c", 0.6)
    m.material("SignWhite", "#f6f5f0", 0.5)
    m.material("Sign", "#22282d", 0.5)
    m.material("Letter", "#2b3036", 0.6)
    m.material("HouseWall", "#ebe9df", 0.88)
    m.material("RoofRed", "#b4573a", 0.75)
    m.material("RoofTile", "#a9512f", 0.8)
    m.material("CraneYellow", "#d9a02f", 0.5, 0.2)
    m.material("TankWhite", "#dfe2e0", 0.45, 0.2)
    m.material("TankOrange", "#cf6a2c", 0.5)
    m.material("PitFloor", "#8e8a7f", 0.9)
    m.material("PitWall", "#b2aea3", 0.88)
    m.material("PitDark", "#2f3234", 0.7)
    m.material("GirderBlue", "#1f6f9c", 0.45, 0.3)
    m.material("DeckYellow", "#d8b02c", 0.6)
    m.material("RailSteel", "#9a948c", 0.35, 0.7)
    m.material("PushBar", "#7a3b2e", 0.6, 0.2)
    with m.grouped("CarriageShed"):
        carriage_shed(m)
    with m.grouped("SignalHouse"):
        signal_house(m)
    with m.grouped("LocoDepot"):
        loco_shed(m)
        office(m)
        fuel_point(m)
    with m.grouped("Turntable"):
        turntable(m)


if __name__ == "__main__":
    run_station("malang_depot", model, distance=4.0, clear=("LightPanel",))
