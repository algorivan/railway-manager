"""
Tanjung Priok: white head building of 1925 across the end of eight tracks, and the 184 m long steel
train shed over the first six of them.

The plan follows the station's outline in OpenStreetMap; shapes follow photographs on Wikimedia
Commons, used as reference only. Heights are estimates.

Usage: blender --background --python scripts/blender/stations/tanjung_priok.py -- [--samples 64]
"""

import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from station_kit import StationMesh, bake_occlusion, export_station  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../public/models/stations/tanjung_priok.glb")

FLOOR = 1.02  # platform level of the game

# Train shed: a flat arc on slender columns, running from the head building over the platforms
SHED_END_Y = -184.0
COLUMN_X = 24.8
EAVE_X, EAVE_Z, CROWN_Z = 26.3, 6.3, 17.5
RADIUS = (EAVE_X**2 + (CROWN_Z - EAVE_Z) ** 2) / (2 * (CROWN_Z - EAVE_Z))
SEG = 20
TRUSS_DEPTH = 1.5
SKYLIGHT = (8.4, 10.6)
MONITOR_X = 3.4

# Head building
HALF_W = 39.0
FRONT_Y = 34.5
WINDOW_ROWS = ((2.5, 5.0), (6.7, 9.2))


def roof_z(x, inset=0.0):
    return CROWN_Z - RADIUS + math.sqrt((RADIUS - inset) ** 2 - x**2)


def train_shed(m):
    xs = sorted({-EAVE_X + 2 * EAVE_X * i / SEG for i in range(SEG + 1)} | {s * v for v in (*SKYLIGHT, MONITOR_X) for s in (-1, 1)})
    y0, y1 = SHED_END_Y, 1.0
    for a, b in zip(xs, xs[1:]):
        mid = abs(a + b) / 2
        if mid < MONITOR_X:
            continue
        is_glass = SKYLIGHT[0] < mid < SKYLIGHT[1]
        outer, inner = ("SkylightPane", "SkylightPane") if is_glass else ("ShedRoof", "ShedCeiling")
        za, zb = roof_z(a), roof_z(b)
        m.poly(outer, [(a, y0, za), (b, y0, zb), (b, y1, zb), (a, y1, za)])
        m.poly(inner, [(a, y1, za - 0.12), (b, y1, zb - 0.12), (b, y0, zb - 0.12), (a, y0, za - 0.12)])
    # Raised ventilation ridge with glazed sides
    base, top = roof_z(MONITOR_X) - 0.12, CROWN_Z + 1.25
    for side in (-1, 1):
        x = side * MONITOR_X
        quad = [(x, y0, base), (x, y1, base), (x, y1, top), (x, y0, top)]
        m.poly("SkylightPane", quad if side > 0 else quad[::-1])
        m.poly("SkylightPane", quad[::-1] if side > 0 else quad)
        eave = side * (MONITOR_X + 0.7)
        roof = [(0, y0, top + 0.7), (eave, y0, top), (eave, y1, top), (0, y1, top + 0.7)]
        m.poly("ShedRoof", roof if side > 0 else roof[::-1])
        m.poly("ShedCeiling", roof[::-1] if side > 0 else roof)
    m.poly("ShedRoof", [(-MONITOR_X, y0, base), (MONITOR_X, y0, base), (MONITOR_X, y0, top), (0, y0, top + 0.7), (-MONITOR_X, y0, top)])

    # Seams of the roof sheets
    y = y0 + 0.3
    while y < y1:
        for a, b in zip(xs, xs[1:]):
            if abs(a + b) / 2 > MONITOR_X:
                m.beam("RoofSeam", (a, y, roof_z(a) + 0.02), (b, y, roof_z(b) + 0.02), 0.12, 0.1)
        y += 5.75

    # Lattice arches on spreading columns
    count = 17
    nodes = [-21.0 + 42.0 * i / 14 for i in range(15)]
    for i in range(count):
        y = y0 + 0.6 + i * (y1 - y0 - 1.6) / (count - 1)
        lower = [(x, y, roof_z(x * RADIUS / (RADIUS - TRUSS_DEPTH) if abs(x) < 20 else x) - TRUSS_DEPTH) for x in nodes]
        upper = [((a[0] + b[0]) / 2, y, roof_z((a[0] + b[0]) / 2) - 0.2) for a, b in zip(lower, lower[1:])]
        for a, b, top_point in zip(lower, lower[1:], upper):
            m.beam("ShedSteel", a, b, 0.22, 0.24)
            m.beam("ShedSteel", a, top_point, 0.12, 0.12)
            m.beam("ShedSteel", top_point, b, 0.12, 0.12)
        for side in (-1, 1):
            x = side * COLUMN_X
            m.box("ConcreteBase", x - 0.45, x + 0.45, y - 0.55, y + 0.55, 0.0, FLOOR + 0.55, skip="z")
            m.box("ShedSteel", x - 0.17, x + 0.17, y - 0.22, y + 0.22, FLOOR + 0.55, EAVE_Z + 0.4, skip="zZ")
            m.beam("ShedSteel", (x, y, 3.4), lower[-1] if side > 0 else lower[0], 0.22, 0.24)
            m.beam("ShedSteel", (x, y, 3.4), lower[-3] if side > 0 else lower[2], 0.18, 0.2)
            m.beam("ShedSteel", (x, y, EAVE_Z), lower[-1] if side > 0 else lower[0], 0.14, 0.14)
            if i + 1 < count:
                step = (y1 - y0 - 1.6) / (count - 1)
                m.beam("ShedSteel", (x, y, 3.6), (x, y + step / 2, EAVE_Z - 0.1), 0.13, 0.13)
                m.beam("ShedSteel", (x, y + step / 2, EAVE_Z - 0.1), (x, y + step, 3.6), 0.13, 0.13)
    for x in (-21.0, -15.0, -11.4, -7.6, 7.6, 11.4, 15.0, 21.0):
        m.box("ShedSteel", x - 0.08, x + 0.08, y0, y1, roof_z(x) - 0.42, roof_z(x) - 0.16)
    for side in (-1, 1):
        x = side * COLUMN_X
        m.box("ShedSteel", x - 0.14, x + 0.14, y0, y1, EAVE_Z - 0.25, EAVE_Z + 0.1)
        m.box("ShedSteel", side * EAVE_X - 0.12, side * EAVE_X + 0.12, y0, y1, EAVE_Z - 0.28, EAVE_Z + 0.04)
        for face in (0, 1):
            origin = (x + 0.02 * side, y0 if (side > 0) != bool(face) else y1)
            direction = (0, 1) if (side > 0) != bool(face) else (0, -1)
            m.wall("SideLouvre", origin, direction, y1 - y0, 4.9, EAVE_Z - 0.2)

    # Glazed gable above the concourse and an open one towards the yard
    sill = 8.4
    half = math.sqrt(max(0.0, RADIUS**2 - (sill - CROWN_Z + RADIUS) ** 2))
    points = [(-half + 2 * half * i / 24) for i in range(25)]
    y = y1 - 0.2
    for a, b in zip(points, points[1:]):
        quad = [(a, y, sill), (b, y, sill), (b, y, roof_z(b)), (a, y, roof_z(a))]
        m.poly("GableWindow", quad)
        m.poly("GableWindow", quad[::-1])
        m.box("ShedSteel", b - 0.07, b + 0.07, y - 0.12, y + 0.02, sill, roof_z(b), skip="zZ")
    for z in (10.6, 12.8, 15.0):
        w = math.sqrt(RADIUS**2 - (z - CROWN_Z + RADIUS) ** 2)
        m.box("ShedSteel", -w, w, y - 0.12, y + 0.02, z - 0.07, z + 0.07)
    for a, b in zip(xs, xs[1:]):
        m.beam("ShedSteel", (a, y0, roof_z(a) - 0.2), (b, y0, roof_z(b) - 0.2), 0.3, 0.5)


def window_groups(width, groups, rows=WINDOW_ROWS, count=3, pane=0.95, gap=0.42):
    """Openings for evenly spread groups of tall narrow windows."""
    openings = []
    group_w = count * pane + (count - 1) * gap
    for g in range(groups):
        start = width * (g + 0.5) / groups - group_w / 2
        for c in range(count):
            u = start + c * (pane + gap)
            openings += [(u, u + pane, z0, z1, 1, 3) for z0, z1 in rows]
    return openings


def block(m, x0, x1, y0, y1, top, front=(), back=(), left=(), right=(), z0=0.0, plinth=True, skip=""):
    """White block with cornice, parapet, flat roof and dark plinth. `skip` drops hidden sides."""
    w, d = x1 - x0, y1 - y0
    sides = {
        "f": ((x1, y1), (-1, 0), w, front), "b": ((x0, y0), (1, 0), w, back),
        "r": ((x1, y0), (0, 1), d, right), "l": ((x0, y1), (0, -1), d, left),
    }
    for key, (origin, direction, width, openings) in sides.items():
        if key in skip:
            continue
        m.wall("WhiteWall", origin, direction, width, z0, top, openings, frame="WindowFrame", glass="TallWindow")
    deck = top - 0.7
    m.poly("FlatRoof", [(x0, y0, deck), (x1, y0, deck), (x1, y1, deck), (x0, y1, deck)])
    m.box("WhiteTrim", x0 - 0.06, x1 + 0.06, y0 - 0.06, y0 + 0.3, deck, top + 0.1, skip="z")
    m.box("WhiteTrim", x0 - 0.06, x1 + 0.06, y1 - 0.3, y1 + 0.06, deck, top + 0.1, skip="z")
    m.box("WhiteTrim", x0 - 0.06, x0 + 0.3, y0, y1, deck, top + 0.1, skip="z")
    m.box("WhiteTrim", x1 - 0.3, x1 + 0.06, y0, y1, deck, top + 0.1, skip="z")

    def ring(mat, za, zb, out, faces):
        if "f" not in faces:
            m.box(mat, x0 - out, x1 + out, y1, y1 + out, za, zb, skip="y")
        if "b" not in faces:
            m.box(mat, x0 - out, x1 + out, y0 - out, y0, za, zb, skip="Y")
        if "l" not in faces:
            m.box(mat, x0 - out, x0, y0, y1, za, zb, skip="X")
        if "r" not in faces:
            m.box(mat, x1, x1 + out, y0, y1, za, zb, skip="x")

    ring("WhiteTrim", top - 1.15, top - 0.8, 0.42, skip)
    ring("WhiteTrim", top - 1.45, top - 1.15, 0.2, skip)
    if plinth:
        ring("Plinth", 0.0, 1.5, 0.14, skip)
        ring("RedStripe", 1.5, 1.68, 0.17, skip)


def pilasters(m, along_x, fixed, positions, z0, z1, out):
    for p in positions:
        if along_x:
            m.box("WhiteWall", p - 0.4, p + 0.4, fixed, fixed + out, z0, z1, skip="yzZ" if out > 0 else "YzZ")
        else:
            m.box("WhiteWall", fixed, fixed + out, p - 0.4, p + 0.4, z0, z1, skip="xzZ" if out > 0 else "XzZ")


def head_building(m):
    top = 11.0
    # Rear range towards the concourse, with doors and offices under the glazed gable
    doors = []
    for i in range(13):
        u = 3.2 + i * 5.8
        doors += [(u, u + 2.2, FLOOR, 4.2, 2, 3), (u + 0.1, u + 2.1, 5.2, 7.2, 2, 2)]
    side_w = window_groups(20.0, 3)
    block(m, -HALF_W, HALF_W, 6.0, 26.0, top, back=doors, left=side_w, right=side_w, skip="f")
    # Street front between the corner pavilions and the entrance
    for side in (-1, 1):
        x0, x1 = sorted((side * 13.5, side * 26.0))
        block(m, x0, x1, 26.0, FRONT_Y, top, front=window_groups(12.5, 2), skip="blr")
        pilasters(m, True, FRONT_Y, [side * 13.9, side * 19.75, side * 25.4], 1.68, top - 1.45, 0.3)
        # Corner pavilion: slightly taller and further forward
        x0, x1 = sorted((side * 26.0, side * (HALF_W + 0.6)))
        ends = window_groups(11.5, 1, pane=1.05)
        inner = [(o[0] + 6.4, o[1] + 6.4, *o[2:]) for o in window_groups(4.4, 0)]
        block(m, x0, x1, 26.0, 37.5, top + 0.9, front=window_groups(x1 - x0, 2),
              left=ends if side < 0 else inner, right=ends if side > 0 else inner, back=(), skip="")
        for px in (x0 + 0.5, x1 - 0.5):
            pilasters(m, True, 37.5, [px], 1.68, top - 0.55, 0.28)
        # Side entrance with a flat canopy on square piers
        xa, xb = sorted((side * HALF_W, side * (HALF_W + 5.0)))
        m.box("WhiteTrim", xa, xb, 11.0, 21.0, 5.0, 5.8)
        m.box("LampGlow", (xa + xb) / 2 - 0.2, (xa + xb) / 2 + 0.2, 13.0, 19.0, 4.95, 5.0, skip="Z")
        for y in (11.6, 20.4):
            px = side * (HALF_W + 4.4)
            m.box("WhiteWall", px - 0.5, px + 0.5, y - 0.5, y + 0.5, 1.5, 5.0, skip="zZ")
            m.box("Plinth", px - 0.6, px + 0.6, y - 0.6, y + 0.6, 0.0, 1.5, skip="z")

    # Entrance hall: tall central block with a stepped parapet
    high = [(u, u + 1.0, 12.4, 14.4, 1, 2) for g in range(5) for u in (2.2 + g * 7.2, 3.6 + g * 7.2, 5.0 + g * 7.2)]
    ends = [(u, u + 1.0, 12.4, 14.4, 1, 2) for g in range(3) for u in (2.0 + g * 7.0, 3.4 + g * 7.0, 4.8 + g * 7.0)]
    block(m, -19.0, 19.0, 9.0, 31.5, 17.0, front=high, back=high, left=ends, right=ends, z0=top - 0.7, plinth=False)
    block(m, -15.5, 15.5, 12.0, 28.5, 18.6, z0=16.3, plinth=False)
    block(m, -9.0, 9.0, 15.5, 25.0, 19.8, z0=17.9, plinth=False)
    for x in (-17.6, 17.6):
        m.box("ShedSteel", x - 0.06, x + 0.06, 30.0, 30.12, 17.0, 25.0, skip="z")
    # Wall of the hall behind the portico
    m.wall("WhiteWall", (13.5, FRONT_Y), (-1, 0), 27.0, 0.0, top,
           [(2.6 + k * 8.0, 8.4 + k * 8.0, FLOOR, 5.4, 4, 3) for k in range(3)]
           + [(u, u + 1.0, 8.6, 10.0, 1, 2) for k in range(3) for u in (3.6 + k * 8.0, 5.0 + k * 8.0, 6.4 + k * 8.0)],
           reveal=0.5, frame="WindowFrame", glass="EntranceWindow")
    m.poly("FlatRoof", [(-13.5, 26, top - 0.7), (13.5, 26, top - 0.7), (13.5, FRONT_Y, top - 0.7), (-13.5, FRONT_Y, top - 0.7)])
    m.box("WhiteTrim", -13.5, 13.5, FRONT_Y - 0.3, FRONT_Y + 0.4, top - 1.0, top + 0.1)


def portico(m):
    y0, y1 = FRONT_Y, 42.5
    m.box("WhiteTrim", -13.6, 13.6, y0, y1 + 0.3, 6.6, 7.0)
    m.box("WhiteWall", -13.4, 13.4, y0, y1, 7.0, 8.3, skip="yz")
    m.box("WhiteTrim", -13.7, 13.7, y0, y1 + 0.35, 8.3, 8.6)
    for side in (-1, 1):
        x0, x1 = sorted((side * 10.6, side * 14.0))
        m.box("WhiteWall", x0, x1, y1 - 3.2, y1 + 0.7, 0.0, 9.2, skip="z")
        m.box("WhiteTrim", x0 - 0.14, x1 + 0.14, y1 - 3.3, y1 + 0.84, 9.0, 9.35)
        m.box("Plinth", x0 - 0.12, x1 + 0.12, y1 - 3.3, y1 + 0.82, 0.0, 1.5, skip="z")
        m.box("RedStripe", x0 - 0.15, x1 + 0.15, y1 - 3.33, y1 + 0.85, 1.5, 1.68)
        # Iron lanterns on both sides of the steps
        lx = side * 11.4
        m.box("ShedSteel", lx - 0.05, lx + 0.05, y1 + 0.7, y1 + 1.5, 6.3, 6.4)
        m.box("LampGlow", lx - 0.24, lx + 0.24, y1 + 1.2, y1 + 1.7, 5.3, 6.2)
        m.box("ShedSteel", lx - 0.32, lx + 0.32, y1 + 1.12, y1 + 1.78, 6.2, 6.35)
        m.box("WhiteWall", side * 13.4 - 0.4, side * 13.4 + 0.4, y0, y0 + 0.8, FLOOR, 6.6, skip="yzZ")
    for x in (-3.8, 3.8):
        m.box("WhiteWall", x - 0.75, x + 0.75, y1 - 1.5, y1, FLOOR, 6.6, skip="zZ")
        m.box("WhiteTrim", x - 0.85, x + 0.85, y1 - 1.6, y1 + 0.1, 6.1, 6.35)
        m.box("LampGlow", x - 0.1, x + 0.1, y0 + 1.5, y1 - 2.5, 6.54, 6.6, skip="Z")
    m.box("HallFloor", -10.6, 10.6, y0, y1 - 1.0, 0.0, FLOOR, skip="zy")
    for k in range(6):
        m.box("HallFloor", -10.6, 10.6, y1 - 1.0, y1 + 0.2 + k * 0.42, 0.0, FLOOR * (1 - k / 6), skip="zy")
    m.text("SignRed", "STASIUN", 1.05, (0.0, y1 - 0.2, 9.95), 0.18)
    m.text("SignRed", "TANJUNG PRIOK", 1.15, (0.0, y1 - 0.2, 8.7), 0.18)
    # Clock pillar in front of the corner pavilion
    x, y = 24.0, 42.0
    for half, za, zb in ((1.0, 0.0, 0.9), (0.62, 0.9, 3.6), (0.48, 3.6, 5.0)):
        m.box("WhiteWall", x - half, x + half, y - half, y + half, za, zb, skip="z")
    ring = [(0.62 * math.cos(math.tau * i / 16), 0.62 * math.sin(math.tau * i / 16)) for i in range(16)]
    for sign in (-1, 1):
        face = [(x + a, y + sign * 0.2, 5.75 + b) for a, b in ring]
        m.poly("ClockFace", face if sign < 0 else face[::-1])
        for (a, b), (c, d) in ((((0, 0)), (0.0, 0.42)), ((0, 0), (0.3, 0.1))):
            m.beam("ShedSteel", (x + a, y + sign * 0.23, 5.75 + b), (x + c, y + sign * 0.23, 5.75 + d), 0.03, 0.06)
    for (a, b), (c, d) in zip(ring, ring[1:] + ring[:1]):
        m.poly("ShedSteel", [(x + a, y - 0.2, 5.75 + b), (x + a, y + 0.2, 5.75 + b), (x + c, y + 0.2, 5.75 + d), (x + c, y - 0.2, 5.75 + d)][::-1])


def west_wing(m):
    """Long two storey office wing beside the first platform."""
    x0, x1, y0, y1 = -33.4, -25.7, -62.0, 6.0
    length = y1 - y0
    outer = window_groups(length, 11)
    inner = [(1.6 + i * 6.0, 3.6 + i * 6.0, FLOOR, 4.1, 2, 3) for i in range(11)]
    block(m, x0, x1, y0, y1, 9.8, left=outer, right=inner, back=window_groups(x1 - x0, 1), skip="f")
    pilasters(m, False, x0, [y0 + 0.4 + i * (length - 0.8) / 11 for i in range(12)], 1.68, 8.35, -0.26)


def concourse(m):
    m.box("HallFloor", -HALF_W, HALF_W, -0.2, 6.0, 0.0, FLOOR, skip="zY")
    for i in range(8):
        x = -7.0 + i * 2.0
        m.box("ShedSteel", x - 0.15, x + 0.15, 3.0, 4.6, FLOOR, FLOOR + 1.0, skip="z")
        m.box("SignRed", x - 0.16, x + 0.16, 3.0, 3.3, FLOOR + 1.0, FLOOR + 1.12)
    m.box("RedStripe", -HALF_W + 0.1, HALF_W - 0.1, 5.84, 6.0, FLOOR + 1.3, FLOOR + 1.46, skip="Y")
    for x in (-19.0, 19.0):
        m.box("SignBlue", x - 3.0, x + 3.0, 5.5, 5.9, 4.4, 5.0)
        m.box("LampGlow", x - 2.8, x + 2.8, 5.45, 5.6, 4.32, 4.4)
        m.box("SignBlue", x - 2.0, x + 2.0, 1.6, 2.1, FLOOR + 0.42, FLOOR + 0.54)
        m.box("ShedSteel", x - 1.8, x + 1.8, 1.75, 1.95, FLOOR, FLOOR + 0.42, skip="zZ")


def define_materials(m):
    m.material("WhiteWall", "#efeee9", 0.84)
    m.material("WhiteTrim", "#fbfaf6", 0.72)
    m.material("Plinth", "#6d7d8d", 0.75)
    m.material("RedStripe", "#b34a30", 0.7)
    m.material("FlatRoof", "#a3a19b", 0.92)
    m.material("ShedRoof", "#6b655f", 0.72, 0.15)
    m.material("RoofSeam", "#575250", 0.72, 0.15)
    m.material("ShedCeiling", "#8c7c69", 0.88)
    m.material("ShedSteel", "#7d8a94", 0.52, 0.3)
    m.material("ConcreteBase", "#b8b4aa", 0.88)
    m.material("SideLouvre", "#b9c4c8", 0.5, 0.05)
    m.material("SkylightPane", "#dfe8ea", 0.35)
    m.material("GableWindow", "#cfdcdf", 0.3, 0.05)
    m.material("TallWindow", "#2c3a44", 0.18, 0.35)
    m.material("EntranceWindow", "#3d3a33", 0.2, 0.25)
    m.material("WindowFrame", "#e4e4de", 0.6)
    m.material("HallFloor", "#c4bfb4", 0.4)
    m.material("LampGlow", "#fff1c4", 0.5)
    m.material("SignRed", "#9c3522", 0.55)
    m.material("SignBlue", "#1f5f9e", 0.5)
    m.material("ClockFace", "#f7f6ef", 0.4)


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    samples = int(argv[argv.index("--samples") + 1]) if "--samples" in argv else 64
    bpy.ops.wm.read_factory_settings(use_empty=True)
    m = StationMesh()
    define_materials(m)
    train_shed(m)
    head_building(m)
    portico(m)
    west_wing(m)
    concourse(m)
    objects = m.build()
    tris = sum(len(p.vertices) - 2 for ob in objects for p in ob.data.polygons)
    print(f"[STATION] {tris} triangles, {len(objects)} materials")
    bake_occlusion(objects, samples)
    if "--blend" in argv:
        bpy.ops.wm.save_as_mainfile(filepath=argv[argv.index("--blend") + 1])
    export_station(os.path.normpath(OUT))


if __name__ == "__main__":
    main()
