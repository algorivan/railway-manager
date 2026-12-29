"""
Malang: the parts of the painted river kampung, as nodes that `src/three3d/riverKampung3D.ts` repeats:
- `House1` to `House6`: x = 0, y = 0 is the middle of the house, the front looks towards -Y.
- `Stairs`: painted flight from one terrace to the next.
- `Umbrellas`: a string of umbrellas above an alley, along x.
- `Railing`: painted railing along the river, 3 m long.
- `Bush`, `Tree`, `Rocks`: the green slopes and the river bed.

The game tints the materials `PaintWall`, `PaintTrim` and `PaintRoof`, so they stay white here.
Shapes follow photographs, used as reference only; the houses are types, not copies of real ones.

Usage: blender --background --python scripts/blender/stations/malang_kampung.py -- [--samples 64] [--size 1024]
"""

import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from building_shapes import cylinder, flat_roof, gable_roof, hip_roof, steps_between, walls  # noqa: E402
from station_kit import run_station  # noqa: E402

STYLE = {"frame": "PaintTrim", "glass": "HouseWindow", "reveal": 0.12}
TERRACE_RISE_M = 3.2
DOOR_H = 2.15


def door(m, u, v, z=0.0, width=0.95):
    """Painted door with a frame and a step in front of it."""
    m.box("Door", u - width / 2, u + width / 2, v - 0.05, v, z + 0.05, z + DOOR_H, skip="Y")
    for a in (u - width / 2 - 0.08, u + width / 2):
        m.box("PaintTrim", a, a + 0.08, v - 0.09, v, z + 0.05, z + DOOR_H + 0.08, skip="Y")
    m.box("PaintTrim", u - width / 2, u + width / 2, v - 0.09, v, z + DOOR_H, z + DOOR_H + 0.08, skip="Y")
    if z == 0.0:
        m.box("Concrete", u - 0.75, u + 0.75, v - 0.5, v, 0.0, 0.14, skip="zY")


def window(u, z, width=1.0, height=1.05):
    return (u - width / 2, u + width / 2, z, z + height, 2, 1)


def railing(m, mat, u0, u1, v, z, height=0.9, spacing=0.45):
    for h in (height, height * 0.12):
        m.box(mat, u0, u1, v - 0.03, v + 0.03, z + h - 0.03, z + h + 0.03)
    for u in steps_between(u0 + 0.03, u1 - 0.03, spacing):
        m.box(mat, u - 0.018, u + 0.018, v - 0.018, v + 0.018, z, z + height, skip="zZ")


def balcony(m, u0, u1, v, z, out=1.1):
    m.box("Concrete", u0, u1, v - out, v, z - 0.14, z)
    railing(m, "PaintTrim", u0, u1, v - out + 0.05, z)
    for u in (u0 + 0.05, u1 - 0.05):
        m.box("PaintTrim", u - 0.03, u + 0.03, v - out, v, z + 0.87, z + 0.93)
    for u in (u0 + 0.1, u1 - 0.1):
        m.box("PaintTrim", u - 0.06, u + 0.06, v - out + 0.02, v - out + 0.14, 0.0, z - 0.14, skip="zZ")


def porch(m, u0, u1, v, z, reach=1.3):
    """Corrugated sheet above the door, on two thin posts."""
    m.poly("PaintRoof", [(u0, v - reach, z - 0.4), (u1, v - reach, z - 0.4), (u1, v, z), (u0, v, z)])
    m.poly("Shade", [(u0, v, z - 0.05), (u1, v, z - 0.05), (u1, v - reach, z - 0.45), (u0, v - reach, z - 0.45)])
    for u in steps_between(u0, u1, 0.45):
        m.beam("PaintRoof", (u, v - reach, z - 0.38), (u, v, z + 0.02), 0.08, 0.05)
    for u in (u0 + 0.08, u1 - 0.08):
        m.box("PaintTrim", u - 0.035, u + 0.035, v - reach + 0.06, v - reach + 0.13, 0.0, z - 0.42, skip="zZ")


def pots(m, rng, u0, u1, v, z=0.0):
    for i, u in enumerate(steps_between(u0, u1, 0.62)):
        cylinder(m, ("PotRed", "PotBlue", "PotYellow")[i % 3], u, v, z, z + 0.3, 0.12, 0.17, 7)
        leaves(m, "Leaf", u, v, z + 0.28, 0.24, rng.uniform(0.35, 0.6), 5)


def leaves(m, mat, x, y, z, r, h, sides=7):
    """Rounded clump of foliage from two rings and a tip."""
    rings = [(r * 0.75, z), (r, z + h * 0.45), (r * 0.6, z + h * 0.85)]
    turn = (x * 7.3 + y * 3.1) % 1.0
    at = lambda q, a, k: (x + q * math.cos(a) * (1 + 0.14 * ((k * 5) % 3 - 1)), y + q * math.sin(a) * (1 + 0.14 * ((k * 5) % 3 - 1)))  # noqa: E731
    angles = [math.tau * (k + turn) / sides for k in range(sides)]
    for (ra, za), (rb, zb) in zip(rings, rings[1:]):
        for k in range(sides):
            n = (k + 1) % sides
            m.poly(mat, [(*at(ra, angles[k], k), za), (*at(ra, angles[n], n), za), (*at(rb, angles[n], n), zb), (*at(rb, angles[k], k), zb)])
    for k in range(sides):
        n = (k + 1) % sides
        m.poly(mat, [(*at(rings[2][0], angles[k], k), rings[2][1]), (*at(rings[2][0], angles[n], n), rings[2][1]), (x, y, z + h)])


def laundry(m, u0, u1, v, z):
    m.beam("SteelDark", (u0, v, z), (u1, v, z), 0.02, 0.02)
    for u in (u0, u1):
        m.box("SteelDark", u - 0.03, u + 0.03, v - 0.03, v + 0.03, z - 1.6, z, skip="z")
    colors = ("PotRed", "SignWhite", "PotBlue", "PotYellow", "PotPink")
    for i, u in enumerate(steps_between(u0 + 0.3, u1 - 0.7, 0.62)):
        m.box(colors[i % 5], u, u + 0.48, v - 0.015, v + 0.015, z - 0.55 - 0.18 * (i % 3), z)


def water_tank(m, u, v, z):
    for a in (-0.4, 0.4):
        for b in (-0.4, 0.4):
            m.box("SteelDark", u + a - 0.04, u + a + 0.04, v + b - 0.04, v + b + 0.04, z, z + 1.0, skip="zZ")
    m.box("SteelDark", u - 0.55, u + 0.55, v - 0.55, v + 0.55, z + 1.0, z + 1.06)
    cylinder(m, "Tank", u, v, z + 1.06, z + 2.0, 0.5, 0.5, 12, cap=False)
    cylinder(m, "Tank", u, v, z + 2.0, z + 2.2, 0.5, 0.18, 12)


def petal_flower(m, mat, core, u, v, z, r):
    """Painted flower on a wall that faces -Y."""
    for k in range(6):
        a = math.tau * k / 6
        cu, cz = u + r * 0.62 * math.cos(a), z + r * 0.62 * math.sin(a)
        m.poly(mat, [(cu + r * 0.36 * math.cos(b), v - 0.012, cz + r * 0.36 * math.sin(b)) for b in (math.tau * i / 8 for i in range(8))])
    m.poly(core, [(u + r * 0.3 * math.cos(b), v - 0.02, z + r * 0.3 * math.sin(b)) for b in (math.tau * i / 8 for i in range(8))])


def triangles(m, u0, u1, v, z0, z1, count):
    """Mural of coloured triangles on a wall that faces -Y."""
    colors = ("MuralRed", "MuralYellow", "MuralBlue", "MuralGreen", "MuralPink", "MuralOrange")
    w = (u1 - u0) / count
    for i in range(count):
        a, b = u0 + i * w, u0 + (i + 1) * w
        m.poly(colors[i % 6], [(a, v - 0.012, z0), (b, v - 0.012, z0), (a, v - 0.012, z1)])
        m.poly(colors[(i + 2) % 6], [(b, v - 0.012, z0), (b, v - 0.012, z1), (a, v - 0.012, z1)])


def house_balcony(m, rng):
    """Two floors, a balcony across the front and a tin gable."""
    u, v = 3.2, 3.2
    walls(m, "PaintWall", -u, u, -v, v, 0, 5.7, front=[window(1.6, 1.0, 1.3), window(-1.7, 3.95), window(1.7, 3.95)], left=[window(0, 3.95)], right=[window(0.6, 3.95)], back=[window(-1.4, 1.1), window(1.5, 1.1), window(0.0, 3.95)], **STYLE)
    door(m, -1.4, -v)
    door(m, 0.0, -v, 2.95, 0.85)
    balcony(m, -u, u, -v, 2.95)
    gable_roof(m, "PaintRoof", -u, u, -v, v, 5.7, 7.0, "u", 0.5, 0.35, wall="PaintWall", trim="PaintTrim", courses=5)
    pots(m, rng, 0.6, 2.8, -v - 0.4)
    laundry(m, -2.7, -0.7, -v - 0.75, 4.55)


def house_low(m, rng):
    """One floor with a porch and a mural beside the door."""
    u, v = 3.0, 3.1
    walls(m, "PaintWall", -u, u, -v, v, 0, 3.1, front=[window(-1.7, 1.0, 1.1)], left=[window(0.5, 1.1)], right=[window(-0.5, 1.1)], back=[window(-1.2, 1.1), window(1.2, 1.1)], **STYLE)
    door(m, -0.3, -v)
    triangles(m, 0.6, 2.8, -v, 0.35, 1.9, 4)
    porch(m, -u, 0.5, -v, 2.75)
    gable_roof(m, "PaintRoof", -u, u, -v, v, 3.1, 4.6, "u", 0.6, 0.4, wall="PaintWall", trim="PaintTrim", courses=5)
    pots(m, rng, -2.8, -1.2, -v - 0.35)


def house_flat(m, rng):
    """Two floors with a roof terrace, laundry and a water tank."""
    u, v = 3.3, 3.2
    walls(m, "PaintWall", -u, u, -v, v, 0, 6.0, front=[window(1.5, 1.0, 1.4), window(-1.8, 3.9), window(0.0, 3.9), window(1.8, 3.9)], left=[window(0, 3.9)], right=[window(0, 3.9)], back=[window(-1.6, 1.1), window(1.4, 3.9)], **STYLE)
    door(m, -1.3, -v)
    m.box("PaintTrim", -u - 0.04, u + 0.04, -v - 0.06, -v, 2.9, 3.15, skip="Y")
    flat_roof(m, "Concrete", -u, u, -v, v, 6.0)
    for a, b, c, d in ((-u, u, -v, -v + 0.14), (-u, u, v - 0.14, v), (-u, -u + 0.14, -v, v), (u - 0.14, u, -v, v)):
        m.box("PaintTrim", a, b, c, d, 6.0, 6.75, skip="z")
    m.box("PaintWall", 0.9, u - 0.2, 0.8, v - 0.2, 6.0, 8.2, skip="z")
    m.box("PaintRoof", 0.7, u + 0.05, 0.6, v + 0.05, 8.2, 8.32)
    laundry(m, -2.8, 0.6, -0.6, 7.6)
    water_tank(m, -2.2, 2.1, 6.0)
    porch(m, -2.6, 0.2, -v, 2.75, 1.0)


def house_narrow(m, rng):
    """Narrow house with its gable to the river and painted bands."""
    u, v = 2.3, 3.2
    walls(m, "PaintWall", -u, u, -v, v, 0, 6.0, front=[window(1.0, 1.0, 1.1), window(-0.9, 3.9), window(0.9, 3.9)], left=[window(0.8, 3.9)], right=[window(-0.8, 3.9)], back=[window(0, 1.1), window(0, 3.9)], **STYLE)
    door(m, -1.1, -v)
    for i, mat in enumerate(("MuralYellow", "MuralOrange", "MuralRed", "MuralPink")):
        m.box(mat, -u, u, -v - 0.02, -v, 2.6 + i * 0.22, 2.82 + i * 0.22, skip="Y")
    gable_roof(m, "PaintRoof", -u, u, -v, v, 6.0, 7.5, "v", 0.4, 0.5, wall="PaintWall", trim="PaintTrim", courses=6)
    petal_flower(m, "MuralPink", "MuralYellow", 0.0, -v, 6.35, 0.42)
    pots(m, rng, 0.2, 2.0, -v - 0.35)


def house_flowers(m, rng):
    """Two floors under a hipped roof, with large flowers painted on the front."""
    u, v = 3.4, 3.2
    walls(m, "PaintWall", -u, u, -v, v, 0, 5.6, front=[window(-2.2, 1.0, 1.1), window(0.0, 3.8, 1.3)], left=[window(0, 3.8)], right=[window(0, 3.8)], back=[window(-1.6, 1.1), window(1.6, 1.1), window(0.0, 3.8)], **STYLE)
    door(m, -0.7, -v)
    petal_flower(m, "MuralRed", "MuralYellow", 1.9, -v, 1.75, 0.95)
    petal_flower(m, "MuralBlue", "SignWhite", -2.1, -v, 4.15, 0.75)
    petal_flower(m, "MuralOrange", "MuralPink", 2.1, -v, 4.2, 0.7)
    m.box("PaintTrim", -u, u, -v - 0.05, -v, 2.8, 2.98, skip="Y")
    hip_roof(m, "PaintRoof", -u, u, -v, v, 5.6, 7.3, 0.5, trim="PaintTrim", ridge_mat="PaintRoof")
    pots(m, rng, 0.8, 3.0, -v - 0.4)


def house_shed(m, rng):
    """One floor and an attic under a single slope, with a carport of tin."""
    u, v = 2.7, 3.1
    walls(m, "PaintWall", -u, u, -v, v, 0, 4.0, front=[window(1.3, 1.0, 1.4)], left=[window(0, 1.1)], right=[window(0, 1.1)], back=[window(-1.1, 1.1), window(1.1, 1.1)], **STYLE)
    door(m, -1.1, -v)
    for i in range(9):  # painted fence boards below the window
        a = 0.45 + i * 0.24
        m.box(("MuralGreen", "MuralYellow", "MuralBlue")[i % 3], a, a + 0.2, -v - 0.03, -v, 0.12, 0.9, skip="Y")
    a, b, lo, hi = -v - 0.5, v + 0.2, 3.95, 5.0
    m.poly("PaintRoof", [(-u - 0.3, a, lo), (u + 0.3, a, lo), (u + 0.3, b, hi), (-u - 0.3, b, hi)])
    m.poly("Shade", [(-u - 0.3, b, hi - 0.08), (u + 0.3, b, hi - 0.08), (u + 0.3, a, lo - 0.08), (-u - 0.3, a, lo - 0.08)])
    for x in steps_between(-u - 0.3, u + 0.3, 0.5):
        m.beam("PaintRoof", (x, a, lo + 0.03), (x, b, hi + 0.03), 0.09, 0.06)
    m.box("PaintWall", -u, u, v - 0.12, v, 4.0, 4.92, skip="z")
    for x, flip in ((-u, True), (u, False)):
        side = [(x, -v, 4.0), (x, v, 4.0), (x, v, 4.92)]
        m.poly("PaintWall", side[::-1] if flip else side)
    porch(m, -2.4, 0.2, -v, 2.8, 1.1)
    laundry(m, 0.6, 2.4, -v - 0.6, 1.62)


def stairs(m):
    """Steps in rainbow colours up to the next terrace; the foot is at y = -4.2, the top at y = 4.2."""
    colors = ("MuralRed", "MuralOrange", "MuralYellow", "MuralGreen", "MuralBlue", "MuralPurple", "MuralPink")
    n, run, rise = 18, 6.6 / 18, TERRACE_RISE_M / 18
    for i in range(n):
        y = -2.4 + i * run
        m.poly(colors[i % 7], [(-1.0, y, i * rise), (1.0, y, i * rise), (1.0, y, (i + 1) * rise), (-1.0, y, (i + 1) * rise)])
        m.poly("Concrete", [(-1.0, y, (i + 1) * rise), (1.0, y, (i + 1) * rise), (1.0, y + run, (i + 1) * rise), (-1.0, y + run, (i + 1) * rise)])
    for x, s in ((-1.12, -1), (1.12, 1)):
        for flip in (s, -s):
            face = [(x + flip * 0.1, -2.6, 0.0), (x + flip * 0.1, 4.2, 0.0), (x + flip * 0.1, 4.2, TERRACE_RISE_M + 0.3), (x + flip * 0.1, -2.6, 0.35)]
            m.poly("MuralBlue" if s < 0 else "MuralYellow", face if flip > 0 else face[::-1])
        m.beam("SignWhite", (x, -2.6, 0.35), (x, 4.2, TERRACE_RISE_M + 0.3), 0.24, 0.06)
        for t in steps_between(0.0, 1.0, 0.2):
            y, z = -2.5 + 6.6 * t, 0.36 + (TERRACE_RISE_M - 0.06) * t
            m.box("SteelDark", x - 0.025, x + 0.025, y - 0.025, y + 0.025, z, z + 0.8, skip="zZ")
        m.beam("MuralYellow", (x, -2.5, 1.16), (x, 4.1, TERRACE_RISE_M + 1.1), 0.06, 0.06)


def umbrellas(m):
    colors = ("MuralRed", "MuralYellow", "MuralBlue", "MuralGreen", "MuralPink", "MuralOrange")
    m.beam("SteelDark", (-3.6, 0, 3.5), (3.6, 0, 3.5), 0.02, 0.02)
    for x in (-3.6, 3.6):
        m.box("SignWhite", x - 0.04, x + 0.04, -0.04, 0.04, 0.0, 3.6, skip="z")
    for i in range(6):
        x, z, r = -3.0 + i * 1.2, 3.02 + 0.1 * (i % 2), 0.56
        m.box("SteelDark", x - 0.012, x + 0.012, -0.012, 0.012, z - 0.4, 3.5, skip="zZ")
        for k in range(8):
            a, b = math.tau * k / 8, math.tau * (k + 1) / 8
            p, q = (x + r * math.cos(a), r * math.sin(a), z), (x + r * math.cos(b), r * math.sin(b), z)
            m.poly(colors[i], [p, q, (x, 0.0, z + 0.26)])
            m.poly(colors[i], [q, p, (x, 0.0, z + 0.24)])


def river_railing(m):
    colors = ("MuralRed", "MuralYellow", "MuralGreen", "MuralBlue", "MuralPink", "MuralOrange")
    for i, x in enumerate(steps_between(-1.5, 1.5, 0.25)[:-1]):
        m.box(colors[i % 6], x, x + 0.17, -0.03, 0.03, 0.06, 0.95)
    for z in (0.25, 0.8):
        m.box("SignWhite", -1.5, 1.5, 0.03, 0.08, z, z + 0.08, skip="xX")


def greenery(m, rng):
    with m.grouped("Bush"):
        for x, y, r, h in ((0, 0, 0.95, 1.3), (0.9, 0.4, 0.7, 0.9), (-0.8, 0.5, 0.8, 1.0), (0.3, -0.8, 0.6, 0.7)):
            leaves(m, "Leaf" if x else "LeafDark", x, y, -0.25, r, h + 0.25, 7)
    with m.grouped("Tree"):
        cylinder(m, "Trunk", 0, 0, -0.6, 3.6, 0.24, 0.14, 7, cap=False)
        m.beam("Trunk", (0, 0, 2.4), (1.0, 0.4, 3.8), 0.12, 0.12)
        m.beam("Trunk", (0, 0, 2.6), (-0.9, -0.5, 4.0), 0.12, 0.12)
        for x, y, z, r, h in ((0, 0, 3.6, 2.0, 2.6), (1.3, 0.6, 3.2, 1.4, 1.8), (-1.3, -0.6, 3.3, 1.5, 1.9), (0.2, 1.3, 3.0, 1.3, 1.6), (-0.2, -1.4, 3.1, 1.3, 1.7)):
            leaves(m, "Leaf" if x > 0 else "LeafDark", x, y, z, r, h, 9)
    with m.grouped("Rocks"):
        blobs = [(rng.uniform(-1.6, 1.6), rng.uniform(-1.2, 1.2), 0.0, *(rng.uniform(0.3, 0.75) for _ in range(2)), rng.uniform(0.25, 0.55)) for _ in range(7)]
        m.organic("Rock", blobs, detail=0.22, faces=260)


def model(m):
    rng = random.Random(11)
    for name in ("PaintWall", "PaintTrim", "PaintRoof"):
        m.material(name, "#ffffff", 0.82 if name != "PaintRoof" else 0.6)
    m.material("Door", "#7c4a2c", 0.7)
    m.material("HouseWindow", "#34454f", 0.2, 0.1)
    m.material("Concrete", "#a9a498", 0.92)
    m.material("Shade", "#8d8a84", 0.9)
    m.material("SteelDark", "#3a3f43", 0.5, 0.4)
    m.material("SignWhite", "#f6f5f0", 0.7)
    m.material("Tank", "#e07a24", 0.55)
    m.material("Leaf", "#5b9138", 0.95)
    m.material("LeafDark", "#3d6d2a", 0.95)
    m.material("Trunk", "#6a5540", 0.95)
    m.material("Rock", "#6f6b63", 0.95)
    m.material("PotRed", "#c8452f", 0.8)
    m.material("PotBlue", "#2f74b8", 0.8)
    m.material("PotYellow", "#e8b92c", 0.8)
    m.material("PotPink", "#dd6f9d", 0.8)
    for name, color in (("Red", "#d9382c"), ("Orange", "#ee7f22"), ("Yellow", "#f6cb2e"), ("Green", "#3aa655"), ("Blue", "#2a7fd0"), ("Purple", "#7a4bb0"), ("Pink", "#e8649f")):
        m.material(f"Mural{name}", color, 0.8)
    for i, house in enumerate((house_balcony, house_low, house_flat, house_narrow, house_flowers, house_shed)):
        with m.grouped(f"House{i + 1}"):
            house(m, rng)
    with m.grouped("Stairs"):
        stairs(m)
    with m.grouped("Umbrellas"):
        umbrellas(m)
    with m.grouped("Railing"):
        river_railing(m)
    greenery(m, rng)


if __name__ == "__main__":
    run_station("malang_kampung", model, distance=1.6)
