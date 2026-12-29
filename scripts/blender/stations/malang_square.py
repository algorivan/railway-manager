"""
Malang: the junction and park in front of the west entrance, and the snack outlets beside it, in the
scene coordinates of the game (y = -z). Roads, pavements and trees come from the surroundings.

The traffic islands, the park and the statue follow OpenStreetMap; the three bronze lions follow
photographs, used as reference only. The outlets carry invented names and an estimated layout.

Usage: blender --background --python scripts/blender/stations/malang_square.py -- [--samples 64] [--size 1024]
"""

import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from building_shapes import cylinder, steps_between  # noqa: E402
from station_kit import run_station  # noqa: E402

ISLANDS = [
    # Corners (x, z) of the grass between the two carriageways, rounded off by the kerb
    [(-68.0, -55.9), (-49.6, -52.3), (-48.6, -47.0), (-49.6, -41.8), (-68.0, -45.8)],
    [(-82.0, -58.9), (-82.0, -48.9), (-168.0, -71.0), (-168.0, -81.4)],
]
FLOWERS = ("FlowerRed", "FlowerYellow", "FlowerPink")
KIOSKS = [
    ("ROTI KOPI", "AwningRed", "ProductBrown"),
    ("AYAM GORENG", "AwningOrange", "ProductOrange"),
    ("BAKSO MALANG", "AwningGreen", "ProductBrown"),
    ("KERIPIK TEMPE", "AwningBlue", "ProductYellow"),
    ("ES TEH", "AwningGreen", "ProductGreen"),
]


def inset(ring, by):
    cx = sum(p[0] for p in ring) / len(ring)
    cy = sum(p[1] for p in ring) / len(ring)
    out = []
    for x, y in ring:
        d = math.hypot(x - cx, y - cy)
        out.append((x + (cx - x) * by / d, y + (cy - y) * by / d))
    return out


def raised(m, kerb, top, ring, z, border=0.35):
    """Kerb around a raised bed; the ring runs counter-clockwise seen from above."""
    inner = inset(ring, border)
    for (a, b), (c, d), (p, q), (r, s) in zip(ring, ring[1:] + ring[:1], inner, inner[1:] + inner[:1]):
        m.poly(kerb, [(a, b, 0.0), (c, d, 0.0), (c, d, z), (a, b, z)])
        m.poly(kerb, [(a, b, z), (c, d, z), (r, s, z), (p, q, z)])
    m.poly(top, [(x, y, z - 0.02) for x, y in inner])
    return inner


def counter_clockwise(ring):
    area = sum(a * d - c * b for (a, b), (c, d) in zip(ring, ring[1:] + ring[:1]))
    return ring if area > 0 else ring[::-1]


def tuft(m, mat, x, y, z, r, h):
    """Low clipped bush or flower clump with six sides."""
    ring = [(x + r * math.cos(math.tau * i / 6), y + r * math.sin(math.tau * i / 6)) for i in range(6)]
    for (a, b), (c, d) in zip(ring, ring[1:] + ring[:1]):
        ta, tb = ((x + (p - x) * 0.6, y + (q - y) * 0.6) for p, q in ((a, b), (c, d)))
        m.poly(mat, [(a, b, z), (c, d, z), (*tb, z + h), (*ta, z + h)])
    m.poly(mat, [(x + (a - x) * 0.6, y + (b - y) * 0.6, z + h) for a, b in ring])


def hedge(m, p, q, z, width=0.55, height=0.6):
    (a, b), (c, d) = p, q
    m.beam("Hedge", (a, b, z + height / 2), (c, d, z + height / 2), width, height)


def islands(m, rng):
    for ring in ISLANDS:
        ring = counter_clockwise([(x, -z) for x, z in ring])
        inner = raised(m, "Kerb", "Lawn", ring, 0.3)
        line = inset(ring, 1.5)
        for p, q in zip(line, line[1:] + line[:1]):
            length = math.hypot(q[0] - p[0], q[1] - p[1])
            if length < 4:
                continue
            hedge(m, p, q, 0.28)
            for t in steps_between(0.06, 0.94, 1.5 / length):
                x, y = p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t
                cx = sum(c[0] for c in inner) / len(inner)
                cy = sum(c[1] for c in inner) / len(inner)
                d = math.hypot(cx - x, cy - y)
                tuft(m, rng.choice(FLOWERS), x + (cx - x) * 1.0 / d, y + (cy - y) * 1.0 / d, 0.28, rng.uniform(0.3, 0.45), rng.uniform(0.25, 0.4))


# Blobs of a lion that looks along +x: x, y, z, radii, tilt. Feet at z = 0.
TRUNK = [
    (-0.78, 0.0, 1.0, 0.42, 0.33, 0.42), (-0.25, 0.0, 0.98, 0.6, 0.3, 0.34), (0.3, 0.0, 1.05, 0.5, 0.36, 0.46),
]


def mane():
    """Collar of thick locks around the head, longest on the chest."""
    locks = [(0.7, 0.0, 1.46, 0.36, 0.52, 0.56, 12), (0.46, 0.0, 1.26, 0.44, 0.44, 0.56, 20)]
    for i in range(12):
        a = math.tau * i / 12
        y, z = math.sin(a), math.cos(a)
        long = 1.0 + 0.16 * (i % 2)
        locks.append((0.84 - 0.1 * z, 0.4 * y * long, 1.48 + 0.42 * z * long, 0.2, 0.16, 0.2))
        locks.append((0.52 - 0.14 * z, 0.42 * y * long, 1.34 + 0.5 * z * long, 0.26, 0.18, 0.24))
    locks += [(0.76, y, z, 0.17, 0.13, 0.26) for y, z in ((-0.16, 0.9), (0.0, 0.8), (0.16, 0.9))]
    return locks


def head(is_roaring):
    face = [(1.08, 0.0, 1.56, 0.36, 0.34, 0.36), (1.0, 0.3, 1.86, 0.09, 0.1, 0.12), (1.0, -0.3, 1.86, 0.09, 0.1, 0.12)]
    face += [(1.33, s * 0.14, 1.7, 0.1, 0.1, 0.08) for s in (-1, 1)]  # brows
    if is_roaring:
        return face + [(1.42, 0.0, 1.62, 0.26, 0.2, 0.13, -14), (1.63, 0.0, 1.7, 0.09, 0.12, 0.08), (1.36, 0.0, 1.27, 0.24, 0.15, 0.09, 24)]
    return face + [(1.44, 0.0, 1.47, 0.25, 0.21, 0.18), (1.64, 0.0, 1.55, 0.08, 0.12, 0.08), (1.45, 0.0, 1.32, 0.17, 0.15, 0.1)]


def leg(x, y, top, bend=0.0):
    return [(x, y, top, 0.21, 0.17, 0.38), (x + bend, y, top * 0.52, 0.14, 0.13, 0.34), (x + bend, y, 0.24, 0.12, 0.12, 0.26), (x + bend + 0.1, y, 0.09, 0.23, 0.16, 0.12)]


def tail(points):
    return [*((x, y, z, 0.1, 0.1, 0.12) for x, y, z in points), (*points[-1], 0.16, 0.16, 0.2)]


def lion(m, at, turn, pose, scale):
    blobs = [*TRUNK, *mane(), *head(pose == "roaring")]
    if pose == "lying":
        blobs = [(x, y, z - 0.62, *rest) for x, y, z, *rest in blobs]
        for s in (-1, 1):
            blobs += [(0.85, s * 0.3, 0.14, 0.5, 0.15, 0.16), (1.32, s * 0.3, 0.1, 0.22, 0.16, 0.12), (-0.68, s * 0.38, 0.28, 0.42, 0.2, 0.32), (-0.3, s * 0.46, 0.1, 0.32, 0.14, 0.12)]
        blobs += tail([(-1.15, 0.05, 0.3), (-1.28, 0.12, 0.18), (-1.38, 0.24, 0.12), (-1.43, 0.38, 0.12), (-1.42, 0.52, 0.12), (-1.36, 0.66, 0.13)])
    else:
        step = 0.16 if pose == "standing" else 0.05
        blobs += [*leg(0.45 + step, 0.23, 0.82), *leg(0.45 - step, -0.23, 0.82), *leg(-0.85 + step, 0.23, 0.86, -0.08), *leg(-0.85 - step, -0.23, 0.86, -0.08)]
        blobs += tail([(-1.15, 0, 1.1), (-1.27, 0.02, 1.0), (-1.36, 0.04, 0.88), (-1.42, 0.06, 0.74), (-1.46, 0.08, 0.6), (-1.5, 0.1, 0.46)])
    blobs = [(x * scale, y * scale, z * scale, rx * scale, ry * scale, rz * scale, *tilt) for x, y, z, rx, ry, rz, *tilt in blobs]
    m.organic("Bronze", blobs, at, turn, detail=0.055 * scale, faces=1900)


def lion_rock(m, rng):
    """Three lions on a rock in a round flower bed, at the statue of the map."""
    cx, cy = -62.0, 76.0
    ring = [(cx + 6.2 * math.cos(math.tau * i / 28), cy + 6.2 * math.sin(math.tau * i / 28)) for i in range(28)]
    raised(m, "Kerb", "Lawn", ring, 0.42, 0.4)
    for i in range(44):
        a = math.tau * i / 44
        r = 5.1 + 0.3 * (i % 2)
        tuft(m, FLOWERS[i // 2 % 3], cx + r * math.cos(a), cy + r * math.sin(a), 0.4, 0.34, 0.34)
    rock = [(0, 0, 0.5, 2.6, 2.3, 1.3), (0.3, 0.2, 1.5, 1.7, 1.4, 1.1), (1.9, -1.2, 0.4, 1.7, 1.4, 0.95), (1.7, 1.7, 0.35, 1.7, 1.4, 0.8), (-1.8, 0.9, 0.5, 1.5, 1.3, 1.1), (-0.9, -1.9, 0.4, 1.5, 1.2, 0.9)]
    rock += [(rng.uniform(-2.6, 2.6), rng.uniform(-2.3, 2.3), rng.uniform(0.2, 0.7), rng.uniform(0.5, 0.9), rng.uniform(0.4, 0.8), rng.uniform(0.4, 0.8)) for _ in range(9)]
    m.organic("Rock", rock, (cx, cy, 0.3), detail=0.3, faces=1300)
    # The station lies towards +x, the street corner towards the south-east
    lion(m, (cx + 0.1, cy + 0.1, 2.5), -20, "roaring", 1.15)
    lion(m, (cx + 2.2, cy - 1.7, 1.35), -48, "standing", 1.05)
    lion(m, (cx + 2.1, cy + 1.9, 1.15), 22, "lying", 1.1)


def park(m, rng):
    """Lawn beds, clipped shrubs, benches and lamps along the street side of the park."""
    beds = [
        [(-50.6, -97.0), (-50.6, -128.0), (-60.0, -128.0), (-60.0, -97.0)],
        [(-50.6, -134.0), (-50.6, -166.0), (-62.0, -166.0), (-62.0, -134.0)],
    ]
    for ring in beds:
        ring = counter_clockwise([(x, -z) for x, z in ring])
        raised(m, "Kerb", "Lawn", ring, 0.22, 0.25)
        x0, x1 = min(p[0] for p in ring), max(p[0] for p in ring)
        y0, y1 = min(p[1] for p in ring), max(p[1] for p in ring)
        hedge(m, (x1 - 0.8, y0 + 1), (x1 - 0.8, y1 - 1), 0.2)
        hedge(m, (x0 + 0.8, y0 + 1), (x0 + 0.8, y1 - 1), 0.2)
        for y in steps_between(y0 + 1.4, y1 - 1.4, 1.5):
            tuft(m, FLOWERS[int(y) % 3], x1 - 1.7 + rng.uniform(-0.1, 0.1), y, 0.2, 0.36, 0.34)
        for _ in range(10):
            tuft(m, "Hedge", rng.uniform(x0 + 2.4, x1 - 2.8), rng.uniform(y0 + 1.5, y1 - 1.5), 0.2, rng.uniform(0.45, 0.8), rng.uniform(0.5, 0.95))
        for y in (y0 + 6, (y0 + y1) / 2, y1 - 6):  # benches on the pavement
            x = x1 + 0.75
            m.box("Wood", x - 0.22, x + 0.22, y - 0.9, y + 0.9, 0.42, 0.5)
            for s in (-0.7, 0.7):
                m.box("SteelDark", x - 0.18, x + 0.18, y + s - 0.05, y + s + 0.05, 0.0, 0.42, skip="zZ")


def street_name(m, x, y, name):
    m.box("SteelDark", x - 0.05, x + 0.05, y - 0.05, y + 0.05, 0.0, 2.9, skip="z")
    m.box("SignGreen", x - 0.03, x + 0.03, y - 1.35, y + 1.35, 2.42, 2.86)
    with m.placed(x, y, "-X"):
        m.text("SignWhite", name, 0.26, (0.0, -0.05, 2.55), 0.02, "-Y")
    with m.placed(x, y, "X"):
        m.text("SignWhite", name, 0.26, (0.0, -0.05, 2.55), 0.02, "-Y")


def street(m):
    # Zebra crossing from the park to the forecourt
    for x in steps_between(-45.4, -36.4, 1.0)[:-1]:
        m.box("SignWhite", x + 0.15, x + 0.7, 86.2, 89.8, 0.09, 0.118, skip="z")
    # Bus stop on the station side
    x0, x1, y0, y1 = -36.2, -34.6, 79.5, 86.5
    m.box("Kerb", x0 - 0.1, x1 + 0.1, y0 - 0.2, y1 + 0.2, 0.0, 0.2, skip="z")
    for y in (y0 + 0.3, (y0 + y1) / 2, y1 - 0.3):
        m.box("SteelDark", x1 - 0.1, x1, y - 0.05, y + 0.05, 0.2, 2.7, skip="zZ")
    m.box("AwningBlue", x0 - 0.2, x1 + 0.2, y0, y1, 2.7, 2.84)
    m.box("Glass", x1 - 0.06, x1 - 0.02, y0 + 0.4, y1 - 0.4, 0.6, 2.4)
    m.box("Wood", x1 - 0.65, x1 - 0.2, y0 + 0.8, y1 - 0.8, 0.6, 0.68)
    m.text("SignWhite", "HALTE", 0.32, (x0 - 0.22, (y0 + y1) / 2, 2.86), 0.03, "-X")
    street_name(m, -47.6, 50.0, "JL. KERTANEGARA")
    street_name(m, -48.0, 71.5, "JL. TRUNOJOYO")


def awning(m, mat, u0, u1, v, z, reach=1.7, drop=0.65):
    """Striped cloth awning with a scalloped edge."""
    edges = steps_between(u0, u1, 0.5)
    for i, (a, b) in enumerate(zip(edges, edges[1:])):
        stripe = mat if i % 2 == 0 else "SignWhite"
        m.poly(stripe, [(a, v - reach, z - drop), (b, v - reach, z - drop), (b, v, z), (a, v, z)])
        m.poly("Cloth", [(a, v, z - 0.02), (b, v, z - 0.02), (b, v - reach, z - drop - 0.02), (a, v - reach, z - drop - 0.02)])
        m.poly(stripe, [(a, v - reach, z - drop - 0.24), ((a + b) / 2, v - reach, z - drop - 0.32), (b, v - reach, z - drop - 0.24), (b, v - reach, z - drop), (a, v - reach, z - drop)])


def kiosk(m, u, name, cloth, product):
    """Open shop front, 5.4 m wide and 4 m deep: counter, display, shelves and a lit menu."""
    u0, u1, v1, top = u - 2.7, u + 2.7, 4.0, 3.5
    m.box("KioskWall", u0, u0 + 0.14, 0.0, v1, 0.0, top, skip="zZ")
    m.box("KioskWall", u1 - 0.14, u1, 0.0, v1, 0.0, top, skip="zZ")
    m.box("KioskWall", u0, u1, v1 - 0.12, v1, 0.0, top, skip="zZ")
    m.box("KioskRoof", u0 - 0.12, u1 + 0.12, -0.15, v1 + 0.1, top, top + 0.16)
    m.box("KioskFloor", u0, u1, -0.1, v1, 0.0, 0.12, skip="zY")
    m.box("Sign", u0 + 0.1, u1 - 0.1, -0.22, -0.02, top - 0.55, top + 0.45)
    m.text("MenuLight", name, 0.52, (u, -0.24, top - 0.24), 0.04, "-Y")
    awning(m, cloth, u0, u1, -0.02, top - 0.6)
    # Counter with a glass display
    m.box("Wood", u0 + 0.5, u1 - 1.3, 0.35, 1.05, 0.12, 1.05, skip="z")
    m.box("KioskRoof", u0 + 0.42, u1 - 1.22, 0.28, 1.12, 1.05, 1.11)
    m.box("Glass", u0 + 0.7, u0 + 2.4, 0.45, 0.95, 1.11, 1.55, skip="z")
    for i in range(6):
        m.box(product, u0 + 0.78 + i * 0.27, u0 + 0.98 + i * 0.27, 0.55, 0.85, 1.12, 1.26, skip="z")
    m.box("SteelDark", u1 - 2.1, u1 - 1.6, 0.5, 0.9, 1.11, 1.42)
    # Shelves and the lit menu on the back wall
    for z in (1.0, 1.45):
        m.box("Wood", u0 + 0.5, u1 - 0.5, v1 - 0.5, v1 - 0.12, z, z + 0.05)
        for i, a in enumerate(steps_between(u0 + 0.6, u1 - 0.8, 0.36)):
            m.box((product, "SignWhite", cloth)[i % 3], a, a + 0.24, v1 - 0.42, v1 - 0.18, z + 0.05, z + 0.32, skip="z")
    for i in range(3):
        m.box("MenuLight", u0 + 0.6 + i * 1.45, u0 + 1.9 + i * 1.45, v1 - 0.17, v1 - 0.13, 2.05, 2.85)
        for k in range(4):
            m.box("Sign", u0 + 0.7 + i * 1.45, u0 + 1.5 + i * 1.45 - 0.1 * (k % 3), v1 - 0.18, v1 - 0.17, 2.15 + k * 0.16, 2.2 + k * 0.16, skip="Y")
    for a in (u - 1.4, u, u + 1.4):  # lamps above the counter
        m.box("SteelDark", a - 0.015, a + 0.015, 0.68, 0.71, 2.6, top, skip="zZ")
        cylinder(m, "MenuLight", a, 0.7, 2.42, 2.6, 0.16, 0.08, 8)


def table_set(m, u, v, cloth):
    cylinder(m, "SteelDark", u, v, 0.05, 0.09, 0.35, segments=10)
    cylinder(m, "SteelDark", u, v, 0.09, 2.5, 0.035, segments=6)
    cylinder(m, "Wood", u, v, 0.72, 0.77, 0.5, segments=12)
    n, r = 8, 1.45
    for i in range(n):
        a, b = math.tau * i / n, math.tau * (i + 1) / n
        p = (u + r * math.cos(a), v + r * math.sin(a), 2.15)
        q = (u + r * math.cos(b), v + r * math.sin(b), 2.15)
        m.poly(cloth if i % 2 else "SignWhite", [p, q, (u, v, 2.6)])
        m.poly("Cloth", [q, p, (u, v, 2.57)])
    for i in range(4):
        a = math.tau * (i + 0.5) / 4
        x, y = u + 0.95 * math.cos(a), v + 0.95 * math.sin(a)
        cylinder(m, cloth, x, y, 0.05, 0.46, 0.17, 0.2, 8)


def food_cart(m, x, y, name, cloth, product):
    """Pushcart with a glass box, two large wheels and a small roof; it faces the street."""
    with m.placed(x, y, "-X"):
        m.box(cloth, -1.0, 1.0, 0.0, 0.8, 0.45, 1.05)
        m.box("Glass", -0.95, 0.5, 0.06, 0.74, 1.05, 1.65, skip="z")
        for i in range(5):
            m.box(product, -0.85 + i * 0.26, -0.67 + i * 0.26, 0.2, 0.6, 1.06, 1.25, skip="z")
        cylinder(m, "SteelLight", 0.76, 0.4, 1.05, 1.4, 0.2, segments=10)
        for a, b in ((-0.97, 0.03), (0.97, 0.03), (-0.97, 0.77), (0.97, 0.77)):
            m.box("Wood", a - 0.03, a + 0.03, b - 0.03, b + 0.03, 1.05, 2.15, skip="zZ")
        m.box(cloth, -1.25, 1.25, -0.25, 1.05, 2.15, 2.23)
        m.box("SignWhite", -1.0, 1.0, -0.27, -0.24, 1.86, 2.15)
        m.text("Sign", name, 0.2, (0.0, -0.28, 1.93), 0.01, "-Y")
        for v in (-0.06, 0.86):  # spoked wheels
            for i in range(12):
                a, b = math.tau * i / 12, math.tau * (i + 1) / 12
                m.beam("SteelDark", (0.36 * math.cos(a), v, 0.38 + 0.36 * math.sin(a)), (0.36 * math.cos(b), v, 0.38 + 0.36 * math.sin(b)), 0.05, 0.05)
            for i in range(3):
                a = math.pi * i / 3
                m.beam("SteelLight", (0.34 * math.cos(a), v, 0.38 + 0.34 * math.sin(a)), (-0.34 * math.cos(a), v, 0.38 - 0.34 * math.sin(a)), 0.03, 0.03)
        m.beam("Wood", (1.0, 0.1, 0.95), (1.55, 0.1, 1.0), 0.05, 0.05)
        m.beam("Wood", (1.0, 0.7, 0.95), (1.55, 0.7, 1.0), 0.05, 0.05)
    cylinder(m, "AwningBlue", x - 0.7, y - 1.5, 0.05, 0.45, 0.16, 0.19, 8)
    cylinder(m, "AwningRed", x - 0.9, y - 2.1, 0.05, 0.45, 0.16, 0.19, 8)


def outlets(m):
    with m.placed(-25.2, 27.5, "-X"):
        for i, (name, cloth, product) in enumerate(KIOSKS):
            kiosk(m, -12.4 + i * 6.2, name, cloth, product)
        for i, u in enumerate((-13.5, -9.3, -4.6, 0.2, 4.9, 9.6, 13.4)):
            table_set(m, u, -3.9 - 0.7 * (i % 2), KIOSKS[i % 5][1])
    food_cart(m, -33.2, 28.0, "CILOK", "AwningBlue", "ProductBrown")
    food_cart(m, -33.2, 34.5, "GORENGAN", "AwningRed", "ProductOrange")
    food_cart(m, -33.2, 41.0, "ES DAWET", "AwningGreen", "ProductGreen")


def model(m):
    rng = random.Random(7)
    m.material("Kerb", "#b9b6ac", 0.85)
    m.material("Lawn", "#5f8a3a", 0.95)
    m.material("Hedge", "#3f6e2c", 0.95)
    m.material("FlowerRed", "#c9402f", 0.9)
    m.material("FlowerYellow", "#e2b52e", 0.9)
    m.material("FlowerPink", "#d077a4", 0.9)
    m.material("Rock", "#7d776c", 0.95)
    m.material("Bronze", "#8a6a3a", 0.42, 0.65)
    m.material("Wood", "#8a5f3a", 0.7)
    m.material("SteelDark", "#3a3f43", 0.5, 0.4)
    m.material("SteelLight", "#b9bfc2", 0.35, 0.6)
    m.material("Glass", "#9fb9bf", 0.12, 0.1)
    m.material("Sign", "#22282d", 0.5)
    m.material("SignGreen", "#1f6b45", 0.5)
    m.material("SignWhite", "#f6f5f0", 0.6)
    m.material("MenuLight", "#ffedc4", 0.4)
    m.material("KioskWall", "#d9d2c3", 0.85)
    m.material("KioskRoof", "#5c6265", 0.7)
    m.material("KioskFloor", "#a89f8f", 0.8)
    m.material("Cloth", "#cfc6b4", 0.95)
    m.material("AwningRed", "#b8372c", 0.85)
    m.material("AwningOrange", "#d57a24", 0.85)
    m.material("AwningGreen", "#2f7a52", 0.85)
    m.material("AwningBlue", "#2f6396", 0.8)
    m.material("ProductBrown", "#a86a35", 0.8)
    m.material("ProductOrange", "#d18432", 0.8)
    m.material("ProductYellow", "#dcb64a", 0.8)
    m.material("ProductGreen", "#7fae4f", 0.8)
    islands(m, rng)
    lion_rock(m, rng)
    park(m, rng)
    street(m)
    outlets(m)


if __name__ == "__main__":
    run_station("malang_square", model, distance=2.0, clear=("Glass",))
