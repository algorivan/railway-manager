"""
Malang: the enclosed bridge between the west and east entrances, with escalators to the platforms.

The model holds parts, not a whole bridge, because the number of platforms can change in the game.
`src/three3d/skybridge3D.ts` places them:
- `BridgeBay`: one piece of the corridor, BAY_M long, x from the middle.
- `BridgePortal`: the piece above a platform, open where the escalators arrive.
- `BridgeEscalator`: two escalators below glass and a roof, and the columns that carry the portal.
- `BridgeEnd`: the closed west end, x = 0 is the end of the corridor.
- `BridgePier`: a support beside the platforms.

Position and direction follow OpenStreetMap; shapes follow photographs, used as reference only.
Width and heights are estimates: the deck clears the overhead wires of the game.

Usage: blender --background --python scripts/blender/stations/malang_bridge.py -- [--samples 64] [--size 1024]
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from building_shapes import steps_between  # noqa: E402
from station_kit import run_station  # noqa: E402

BAY_M, PORTAL_M = 4.5, 4.4
HALF = 2.8  # half the width of the bridge
UNDER, DECK, EAVE, RIDGE = 5.9, 6.4, 8.85, 9.45
PLATFORM = 1.02
# Escalators, along +Y away from the bridge
TOP_Y, RUN_Y = 4.4, 9.32  # 30 degrees
FOOT_Y, END_Y = TOP_Y + RUN_Y, TOP_Y + RUN_Y + 1.6
LANES = (-0.84, 0.84)
WALL_X = 1.86


# ---------------------------------------------------------------- corridor


def roof(m, half_x):
    over = HALF + 0.45
    for s in (-1, 1):
        top = [(-half_x, s * over, EAVE), (half_x, s * over, EAVE), (half_x, 0.0, RIDGE), (-half_x, 0.0, RIDGE)]
        low = [(x, y, z - 0.12) for x, y, z in top]
        m.poly("BridgeRoof", top if s < 0 else top[::-1])
        m.poly("Ceiling", low[::-1] if s < 0 else low)
        edge = [low[0], low[1], top[1], top[0]]
        m.poly("Truss", edge if s < 0 else edge[::-1])
        for x in steps_between(-half_x + 0.25, half_x - 0.25, 0.5):  # ribs of the sheet
            m.beam("BridgeRoof", (x, s * over, EAVE + 0.02), (x, 0.0, RIDGE + 0.02), 0.09, 0.07)
    m.box("BridgeRoof", -half_x, half_x, -0.22, 0.22, RIDGE - 0.03, RIDGE + 0.06, skip="zxX")
    m.box("Lamp", -half_x + 0.7, half_x - 0.7, -0.09, 0.09, RIDGE - 0.42, RIDGE - 0.34)


def deck(m, half_x):
    m.box("Slab", -half_x, half_x, -HALF, HALF, UNDER + 0.1, DECK, skip="xXZ")
    m.poly("Floor", [(-half_x, -HALF, DECK), (half_x, -HALF, DECK), (half_x, HALF, DECK), (-half_x, HALF, DECK)])
    m.box("Tactile", -half_x, half_x, -0.16, 0.16, DECK, DECK + 0.012, skip="zxX")
    for x in steps_between(-half_x + 0.4, half_x - 0.4, 1.8):  # cross beams
        m.box("Truss", x - 0.08, x + 0.08, -HALF, HALF, UNDER, UNDER + 0.1, skip="Z")


def truss_side(m, half_x, s):
    """Steel frame outside, glass with white lines and a hand rail inside."""
    y = s * (HALF + 0.02)
    for z0, z1, w in ((UNDER, UNDER + 0.42, 0.13), (EAVE - 0.3, EAVE - 0.06, 0.11)):
        m.box("Truss", -half_x, half_x, y - w, y + w, z0, z1, skip="xX")
    low, high = UNDER + 0.4, EAVE - 0.28
    for x0, x1 in ((-half_x, -half_x + 0.09), (-0.08, 0.08), (half_x - 0.09, half_x)):
        m.box("Truss", x0, x1, y - 0.09, y + 0.09, low, high, skip="zZ")
    for e in (-1, 1):
        m.beam("Truss", (e * (half_x - 0.06), y, low), (0.0, y, high), 0.12, 0.13)
        plate = [(e * half_x, low), (e * (half_x - 0.55), low), (e * (half_x - 0.55), low + 0.22), (e * (half_x - 0.3), low + 0.5), (e * half_x, low + 0.5)]
        for d in (-0.075, 0.075):
            face = [(x, y + d, z) for x, z in plate]
            m.poly("Truss", face if (e * d > 0) else face[::-1])
    m.box("Truss", -0.42, 0.42, y - 0.075, y + 0.075, high - 0.3, high)
    pane = s * (HALF - 0.14)
    quad = [(-half_x, pane, DECK), (half_x, pane, DECK), (half_x, pane, EAVE - 0.1), (-half_x, pane, EAVE - 0.1)]
    m.poly("BridgePane", quad)
    for z, h in ((7.02, 0.03), (7.14, 0.03), (7.26, 0.05), (7.40, 0.09), (7.58, 0.05), (7.72, 0.03), (7.84, 0.03)):
        m.poly("Frost", [(-half_x, pane + s * 0.01, z), (half_x, pane + s * 0.01, z), (half_x, pane + s * 0.01, z + h), (-half_x, pane + s * 0.01, z + h)])
    rail = s * (HALF - 0.3)
    m.box("Rubber", -half_x, half_x, rail - 0.03, rail + 0.03, DECK + 0.94, DECK + 1.0, skip="xX")
    for x in (-half_x / 2, half_x / 2):
        m.box("Rubber", x - 0.02, x + 0.02, rail - 0.02, rail + 0.02, DECK, DECK + 0.94, skip="zZ")


def bay(m):
    half_x = BAY_M / 2
    deck(m, half_x)
    truss_side(m, half_x, -1)
    truss_side(m, half_x, 1)
    roof(m, half_x)


def portal(m):
    half_x = PORTAL_M / 2
    deck(m, half_x)
    truss_side(m, half_x, -1)
    roof(m, half_x)
    y = HALF + 0.02
    m.box("Truss", -half_x, half_x, y - 0.13, y + 0.13, UNDER, UNDER + 0.42, skip="xX")
    m.box("Truss", -half_x, half_x, y - 0.11, y + 0.11, EAVE - 0.3, EAVE - 0.06, skip="xX")
    for s in (-1, 1):
        m.box("Truss", s * WALL_X, s * half_x, y - 0.11, y + 0.11, UNDER + 0.42, EAVE - 0.3, skip="zZ")


def west_end(m):
    """Glazed wall that closes the corridor, seen from the old building."""
    for y0, y1 in ((-HALF - 0.1, -HALF + 0.15), (HALF - 0.15, HALF + 0.1), (-0.07, 0.07)):
        m.box("Truss", -0.16, 0.0, y0, y1, UNDER, EAVE)
    for z0, z1 in ((UNDER, DECK + 0.1), (7.6, 7.72), (EAVE - 0.24, EAVE)):
        m.box("Truss", -0.14, 0.0, -HALF, HALF, z0, z1)
    m.poly("BridgePane", [(-0.06, HALF, DECK), (-0.06, -HALF, DECK), (-0.06, -HALF, EAVE), (-0.06, HALF, EAVE)])
    gable = [(HALF + 0.45, EAVE - 0.1), (-HALF - 0.45, EAVE - 0.1), (-HALF - 0.45, EAVE), (0.0, RIDGE), (HALF + 0.45, EAVE)]
    m.poly("BridgeRoof", [(-0.17, y, z) for y, z in gable])
    m.poly("Ceiling", [(0.0, y, z) for y, z in gable[::-1]])
    m.poly("Ceiling", [(-0.17, HALF + 0.45, EAVE - 0.1), (0.0, HALF + 0.45, EAVE - 0.1), (0.0, -HALF - 0.45, EAVE - 0.1), (-0.17, -HALF - 0.45, EAVE - 0.1)])
    m.box("Sign", -0.24, -0.16, -2.3, 2.3, 7.78, 8.5, skip="X")
    m.text("SignWhite", "PINTU TIMUR", 0.5, (-0.26, 0.0, 7.97), 0.03, "-X")


# ---------------------------------------------------------------- escalators


def walk(y):
    """Height of the steps."""
    return DECK - (DECK - PLATFORM) * min(1.0, max(0.0, (y - TOP_Y) / RUN_Y))


def cover(y):
    """Height of the roof above the escalators."""
    return 8.72 - 4.95 * min(1.0, max(0.0, (y - TOP_Y - 0.3) / RUN_Y))


def strip(m, mat, x, ys, low, high, side=0):
    """Upright sheet along the escalator; `side` picks the visible face, 0 for a pane."""
    for a, b in zip(ys, ys[1:]):
        quad = [(x, a, low(a)), (x, b, low(b)), (x, b, high(b)), (x, a, high(a))]
        m.poly(mat, quad if side >= 0 else quad[::-1])


def lane(m, x):
    half, skirt = 0.5, 0.78
    ys = [HALF, TOP_Y, FOOT_Y, END_Y]
    count = 24
    run, rise = RUN_Y / count, (DECK - PLATFORM) / count
    for i in range(count):
        y, z = TOP_Y + run * i, DECK - rise * i
        m.poly("Step", [(x - half, y, z), (x + half, y, z), (x + half, y + run, z), (x - half, y + run, z)])
        m.poly("StepRiser", [(x - half, y + run, z), (x + half, y + run, z), (x + half, y + run, z - rise), (x - half, y + run, z - rise)])
    for y0, y1, z in ((HALF, TOP_Y, DECK), (FOOT_Y, END_Y, PLATFORM + 0.03)):
        m.box("Stainless", x - half, x + half, y0, y1, z - 0.03, z + 0.01, skip="zxX")
        edge = y1 - 0.12 if z == DECK else y0
        m.box("Tactile", x - half, x + half, edge, edge + 0.12, z + 0.01, z + 0.02, skip="zxX")
    for s in (-1, 1):
        inner, outer = x + s * half, x + s * skirt
        strip(m, "Stainless", inner, ys, walk, lambda y: walk(y) + 0.2, -s)
        strip(m, "Stainless", outer, ys, lambda y: walk(y) - 0.05, lambda y: walk(y) + 0.24, s)
        for a, b in zip(ys, ys[1:]):  # sloping top of the skirt
            quad = [(inner, a, walk(a) + 0.2), (outer, a, walk(a) + 0.24), (outer, b, walk(b) + 0.24), (inner, b, walk(b) + 0.2)]
            m.poly("Stainless", quad if s < 0 else quad[::-1])
        mid = x + s * 0.6
        guard = [HALF + 0.5, TOP_Y, FOOT_Y, END_Y - 0.5]
        strip(m, "BridgePane", mid, guard, lambda y: walk(y) + 0.22, lambda y: walk(y) + 0.92)
        rail = [(mid, y, walk(y) + 0.95) for y in guard]
        ends = [(guard[0], DECK, -1), (guard[-1], PLATFORM, 1)]
        curves = [[(mid, y0 + e * 0.36 * math.sin(a), z + 0.59 + 0.36 * math.cos(a)) for a in (0.0, 0.6, 1.2, 1.8, 2.5, math.pi)] for y0, z, e in ends]
        for path in (rail, *curves):
            for p, q in zip(path, path[1:]):
                m.beam("Rubber", p, q, 0.09, 0.07)


def body(m):
    """Clad underside of both escalators."""
    drop, cut = 1.1, TOP_Y + RUN_Y * (DECK - 1.1 - PLATFORM) / (DECK - PLATFORM)
    under = [(HALF, DECK - 0.75), (TOP_Y - 0.5, DECK - 0.75), (TOP_Y, DECK - drop), (cut, PLATFORM)]
    for s in (-1, 1):
        x = s * 1.66
        side = [(HALF, DECK), (TOP_Y, DECK), (FOOT_Y, PLATFORM), *under[::-1]]
        face = [(x, y, z) for y, z in side]
        m.poly("Cladding", face[::-1] if s > 0 else face)
        for y0, y1 in zip([HALF, TOP_Y], [TOP_Y, FOOT_Y]):
            m.beam("Truss", (x + s * 0.02, y0, walk(y0) - 0.08), (x + s * 0.02, y1, walk(y1) - 0.08), 0.1, 0.16)
    for (a, za), (b, zb) in zip(under, under[1:]):
        m.poly("Cladding", [(-1.66, a, za), (-1.66, b, zb), (1.66, b, zb), (1.66, a, za)])
    for x0, x1 in ((-1.66, LANES[0] - 0.78), (LANES[0] + 0.78, LANES[1] - 0.78), (LANES[1] + 0.78, 1.66)):
        for a, b in ((HALF, TOP_Y), (TOP_Y, FOOT_Y), (FOOT_Y, END_Y)):
            za, zb = walk(a) + 0.18, walk(b) + 0.18
            m.poly("Stainless", [(x0, a, za), (x1, a, za), (x1, b, zb), (x0, b, zb)])


def enclosure(m):
    """Glass walls and the roof that follows the slope."""
    ys = [HALF, TOP_Y + 0.3, FOOT_Y + 0.3, END_Y + 0.7]
    marks = [HALF + 0.15, *steps_between(TOP_Y + 0.3, FOOT_Y + 0.3, 1.9), END_Y + 0.1]
    for s in (-1, 1):
        x = s * WALL_X
        glass = [HALF, TOP_Y, TOP_Y + 0.3, FOOT_Y, FOOT_Y + 0.3, END_Y + 0.1]
        strip(m, "BridgePane", x, glass, walk, lambda y: cover(y) - 0.1)
        for y in marks:
            m.box("Truss", x - 0.06, x + 0.06, y - 0.06, y + 0.06, walk(y) - 0.2, cover(y) - 0.08, skip="zZ")
        for a, b in zip(ys, ys[1:]):
            m.beam("Truss", (x, a, cover(a) - 0.14), (x, b, cover(b) - 0.14), 0.12, 0.16)
        for a, b in ((HALF, TOP_Y), (TOP_Y, FOOT_Y), (FOOT_Y, END_Y + 0.1)):
            m.beam("Truss", (x, a, walk(a) + 0.02), (x, b, walk(b) + 0.02), 0.1, 0.14)
            for k, h in ((1.05, 0.03), (1.2, 0.07), (1.38, 0.03)):  # white lines on the glass
                m.poly("Frost", [(x + s * 0.01, a, walk(a) + k), (x + s * 0.01, b, walk(b) + k), (x + s * 0.01, b, walk(b) + k + h), (x + s * 0.01, a, walk(a) + k + h)])
    over = WALL_X + 0.24
    for a, b in zip(ys, ys[1:]):
        za, zb = cover(a), cover(b)
        m.poly("BridgeRoof", [(-over, a, za), (over, a, za), (over, b, zb), (-over, b, zb)])
        m.poly("Ceiling", [(-over, b, zb - 0.1), (over, b, zb - 0.1), (over, a, za - 0.1), (-over, a, za - 0.1)])
        for s in (-1, 1):
            quad = [(s * over, a, za - 0.1), (s * over, b, zb - 0.1), (s * over, b, zb), (s * over, a, za)]
            m.poly("Truss", quad if s > 0 else quad[::-1])
        for x in steps_between(-over + 0.2, over - 0.2, 0.42):
            m.beam("BridgeRoof", (x, a, za + 0.02), (x, b, zb + 0.02), 0.08, 0.06)
    y, z = ys[-1], cover(ys[-1])
    m.box("Truss", -over, over, y - 0.02, y + 0.04, z - 0.22, z + 0.04)
    m.box("Lamp", -0.08, 0.08, FOOT_Y, END_Y, z - 0.18, z - 0.12)
    m.box("Sign", -1.55, 1.55, END_Y + 0.42, END_Y + 0.54, z - 0.86, z - 0.26)
    m.text("SignWhite", "PINTU BARAT / TIMUR", 0.27, (0.0, END_Y + 0.56, z - 0.65), 0.02, "Y")


def columns(m):
    for x in (-1.5, 1.5):
        for y in (-1.9, HALF + 0.5):
            m.box("Concrete", x - 0.26, x + 0.26, y - 0.26, y + 0.26, PLATFORM, UNDER - 0.35, skip="zZ")
    for y in (-1.9, HALF + 0.5):
        m.box("Concrete", -2.0, 2.0, y - 0.34, y + 0.34, UNDER - 0.35, UNDER if y < 0 else DECK - 0.75)


def escalator(m):
    for x in LANES:
        lane(m, x)
    body(m)
    enclosure(m)
    columns(m)


def pier(m):
    for y in (-1.8, 1.8):
        m.box("Concrete", -0.36, 0.36, y - 0.36, y + 0.36, 0.0, UNDER - 0.6, skip="zZ")
        m.box("Concrete", -0.8, 0.8, y - 0.8, y + 0.8, 0.0, 0.35, skip="z")
    m.box("Concrete", -0.45, 0.45, -HALF, HALF, UNDER - 0.6, UNDER)


def model(m):
    m.material("Truss", "#59635f", 0.55, 0.35)
    m.material("BridgeRoof", "#8d9698", 0.6, 0.3)
    m.material("Ceiling", "#d4d8d8", 0.8, double_sided=True)
    m.material("Slab", "#8b9090", 0.8)
    m.material("Floor", "#d9d8d2", 0.35)
    m.material("Tactile", "#d9a02f", 0.7)
    m.material("BridgePane", "#a9c6d0", 0.12, 0.1, double_sided=True)
    m.material("Frost", "#eef3f4", 0.6, double_sided=True)
    m.material("Rubber", "#1f2224", 0.6)
    m.material("Stainless", "#b9bfc3", 0.32, 0.7)
    m.material("Cladding", "#a9afb0", 0.5, 0.4)
    m.material("Step", "#4b5054", 0.5, 0.5)
    m.material("StepRiser", "#33373a", 0.55, 0.4)
    m.material("Concrete", "#b9bab6", 0.88)
    m.material("Lamp", "#fff3d6", 0.4)
    m.material("Sign", "#22282d", 0.5)
    m.material("SignWhite", "#f6f5f0", 0.5)
    for name, part in (("BridgeBay", bay), ("BridgePortal", portal), ("BridgeEscalator", escalator), ("BridgeEnd", west_end), ("BridgePier", pier)):
        with m.grouped(name):
            part(m)


if __name__ == "__main__":
    run_station("malang_bridge", model, distance=2.0, clear=("BridgePane", "Frost"))
