"""
Malang: stalls beside the railway line, as nodes that `src/three3d/tracksideStalls3D.ts` repeats.
Every stall is at most 5 m wide around x = 0, sells towards -Y and has its back to the rails:
- `CoffeeStall`: coffee booth with a seating strip behind it, bordered by red painted stones.
- `MeatballStall`: tent with cooking pots, benches and a cloth banner.
- `FruitStall`, `RiceStall`, `PhoneStall`, `ThriftStall`: fruit, rice dishes, phone credit with a
  tyre repair corner, and second-hand goods.
- `Fence`: 3 m of low wall between the stalls and the rails.

The coffee booth follows a description of a real one beside the rails; everything else is a typical
stall. All names are generic. The game tints the material `PaintCloth`.

Usage: blender --background --python scripts/blender/stations/malang_stalls.py -- [--samples 64] [--size 1024]
"""

import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from building_shapes import cylinder, dome, steps_between  # noqa: E402
from station_kit import run_station  # noqa: E402


def frame(m, u, v0, v1, front, back, mat="Bamboo"):
    """Four posts with beams on top."""
    for x in (-u, u):
        m.box(mat, x - 0.05, x + 0.05, v0 - 0.05, v0 + 0.05, 0.0, front, skip="zZ")
        m.box(mat, x - 0.05, x + 0.05, v1 - 0.05, v1 + 0.05, 0.0, back, skip="zZ")
        m.beam(mat, (x, v0, front), (x, v1, back), 0.08, 0.08)
    for v, z in ((v0, front), (v1, back)):
        m.beam(mat, (-u, v, z), (u, v, z), 0.08, 0.08)


def cover(m, mat, u, v0, v1, front, back, sag=0.0, ribs=0.0):
    """Sloping roof of cloth or corrugated sheet, seen from both sides."""
    rows = 4 if sag else 1
    line = []
    for i in range(rows + 1):
        t = i / rows
        line.append((v0 + (v1 - v0) * t, front + (back - front) * t - sag * math.sin(math.pi * t)))
    for (a, za), (b, zb) in zip(line, line[1:]):
        m.poly(mat, [(-u, a, za), (u, a, za), (u, b, zb), (-u, b, zb)])
        m.poly("Shade", [(-u, b, zb - 0.03), (u, b, zb - 0.03), (u, a, za - 0.03), (-u, a, za - 0.03)])
    if ribs:
        for x in steps_between(-u, u, ribs):
            m.beam(mat, (x, v0, front + 0.02), (x, v1, back + 0.02), 0.09, 0.05)


def valance(m, mat, u, v, z, drop=0.35, step=0.4):
    """Scalloped cloth edge that hangs from the front of the roof."""
    for a, b in zip(steps_between(-u, u, step), steps_between(-u, u, step)[1:]):
        m.poly(mat, [(a, v, z - drop * 0.75), ((a + b) / 2, v, z - drop), (b, v, z - drop * 0.75), (b, v, z), (a, v, z)])


def banner(m, body, u0, u1, v, z0, z1, size, mat="PaintCloth"):
    m.box(mat, u0, u1, v - 0.02, v + 0.02, z0, z1)
    m.text("Lettering", body, size, ((u0 + u1) / 2, v - 0.03, (z0 + z1) / 2 - size * 0.34), 0.01, "-Y")


def stool(m, x, y, mat, r=0.16, h=0.45):
    cylinder(m, mat, x, y, 0.0, h, r * 1.1, r, 8)


def bench(m, x0, x1, y, h=0.45):
    m.box("Wood", x0, x1, y - 0.14, y + 0.14, h - 0.05, h)
    for x in (x0 + 0.15, x1 - 0.15):
        m.box("Wood", x - 0.03, x + 0.03, y - 0.12, y + 0.12, 0.0, h - 0.05, skip="zZ")


def table(m, x0, x1, y0, y1, h=0.74, mat="Wood"):
    m.box(mat, x0, x1, y0, y1, h - 0.05, h)
    for x in (x0 + 0.08, x1 - 0.08):
        for y in (y0 + 0.08, y1 - 0.08):
            m.box("Wood", x - 0.03, x + 0.03, y - 0.03, y + 0.03, 0.0, h - 0.05, skip="zZ")


def bulbs(m, u, v, z):
    m.beam("SteelDark", (-u, v, z), (u, v, z), 0.02, 0.02)
    for x in steps_between(-u + 0.3, u - 0.3, 1.1):
        cylinder(m, "LampLight", x, v, z - 0.24, z - 0.06, 0.07, 0.04, 6)


def jars(m, x0, x1, y, z, mats, step=0.2):
    for i, x in enumerate(steps_between(x0, x1, step)):
        cylinder(m, mats[i % len(mats)], x, y, z, z + 0.2 + 0.05 * (i % 2), 0.07, 0.06, 5)


def coffee(m, rng):
    u, v0, v1 = 2.3, -1.3, 1.1
    for x0, x1, y0, y1 in ((-u, u, v1 - 0.06, v1), (-u, -u + 0.06, v0 + 0.9, v1), (u - 0.06, u, v0 + 0.9, v1)):
        m.box("Bamboo", x0, x1, y0, y1, 0.1, 2.5)
    for x in steps_between(-u, u, 0.46):  # woven strips of the back wall
        m.box("Wood", x - 0.02, x + 0.02, v1, v1 + 0.03, 0.1, 2.5, skip="yzZ")
    frame(m, u, v0, v1, 2.75, 2.5, "Wood")
    cover(m, "Sheet", u + 0.35, v0 - 0.9, v1 + 0.5, 2.95, 2.5, ribs=0.32)
    m.box("Wood", -u + 0.1, u - 0.1, v0 + 0.05, v0 + 0.65, 0.0, 1.0, skip="z")
    m.box("PaintCloth", -u + 0.1, u - 0.1, v0 + 0.02, v0 + 0.05, 0.08, 0.92, skip="Y")
    m.box("Wood", -u, u, v0 - 0.05, v0 + 0.7, 1.0, 1.05)
    jars(m, -1.9, 0.0, v0 + 0.35, 1.05, ("Coffee", "Glass", "Coffee"))
    for x, r in ((0.7, 0.2), (1.25, 0.15)):  # kettle and burner
        m.box("SteelDark", x - 0.24, x + 0.24, v0 + 0.15, v0 + 0.6, 1.05, 1.17)
        cylinder(m, "SteelLight", x, v0 + 0.38, 1.17, 1.17 + r * 1.5, r, r * 0.7, 9)
    for z in (1.5, 1.9):
        m.box("Wood", -u + 0.2, u - 0.2, v1 - 0.32, v1 - 0.06, z, z + 0.04)
        jars(m, -1.9, 1.9, v1 - 0.18, z + 0.04, ("Coffee", "PaintCloth", "White", "Glass"), 0.27)
    banner(m, "WARUNG KOPI", -2.0, 2.0, v0 - 0.92, 2.42, 2.92, 0.36, "White")
    for i, x in enumerate((-1.7, -0.6, 0.5, 1.6)):
        stool(m, x, v0 - 0.45, ("Red", "Blue")[i % 2])
    bulbs(m, u, v0 - 0.4, 2.62)
    # Seats towards the rails behind a row of red stones, 6 m by 1.5 m
    for x in (-1.9, 0.0, 1.9):
        table(m, x - 0.3, x + 0.3, v1 + 0.65, v1 + 1.15, 0.6)
        for s in (-1, 1):
            stool(m, x + s * 0.58, v1 + 0.9, "Wood", 0.17, 0.42)
    for x in steps_between(-2.45, 2.45, 0.35):
        r = rng.uniform(0.13, 0.18)
        dome(m, "Red", x, v1 + 1.62 + rng.uniform(-0.04, 0.04), 0.0, r, r * 1.2, 6, 2)


def meatballs(m, rng):
    u, v0, v1 = 2.4, -1.5, 1.5
    frame(m, u, v0, v1, 2.6, 2.3)
    cover(m, "PaintCloth", u + 0.2, v0 - 0.4, v1 + 0.2, 2.68, 2.32, sag=0.12)
    valance(m, "White", u + 0.2, v0 - 0.41, 2.68)
    m.poly("PaintCloth", [(u, v1, 0.5), (-u, v1, 0.5), (-u, v1, 2.3), (u, v1, 2.3)])
    m.poly("Shade", [(-u, v1 - 0.02, 0.5), (u, v1 - 0.02, 0.5), (u, v1 - 0.02, 2.3), (-u, v1 - 0.02, 2.3)])
    # Cart with a glass box, pots and a gas burner
    m.box("Blue", -2.1, -0.3, -1.35, -0.65, 0.4, 1.0)
    m.box("SteelLight", -2.15, -0.25, -1.4, -0.6, 1.0, 1.04)
    m.box("Glass", -2.1, -1.3, -1.32, -0.7, 1.04, 1.7, skip="z")
    for i in range(6):
        dome(m, "Meat", -1.98 + 0.13 * i, -1.0 + 0.12 * (i % 2), 1.04, 0.08, 0.13, 7, 2)
    for x, r in ((-0.95, 0.27), (-0.5, 0.17)):
        cylinder(m, "SteelLight", x, -1.0, 1.04, 1.45, r, r, 12)
        cylinder(m, "SteelDark", x, -1.0, 1.45, 1.49, r * 1.05, r * 0.5, 12)
    for x in (-1.85, -0.55):
        for y in (-1.38, -0.62):
            m.beam("SteelDark", (x, y, 0.0), (x, y, 0.42), 0.07, 0.07)
    table(m, 0.1, 2.1, -1.15, -0.55)
    table(m, -1.9, 1.9, 0.35, 0.95)
    bench(m, 0.1, 2.1, -1.42)
    bench(m, -1.9, 1.9, 0.05)
    bench(m, -1.9, 1.9, 1.24)
    for x in (-1.2, 0.0, 1.2):
        cylinder(m, "Red", x, 0.65, 0.74, 0.92, 0.045, 0.03, 6)
        cylinder(m, "White", x + 0.3, 0.6, 0.74, 0.82, 0.07, 0.11, 8)
    banner(m, "BAKSO MALANG", -2.0, 2.0, v0 - 0.44, 1.95, 2.45, 0.38, "Yellow")
    bulbs(m, u, 0.3, 2.3)


def crates(m, rng, x0, x1, y0, y1, z0, z1, mats):
    """Tilted crates full of fruit."""
    step = (x1 - x0) / len(mats)
    for i, mat in enumerate(mats):
        a, b = x0 + i * step + 0.03, x0 + (i + 1) * step - 0.03
        m.box("Wood", a, b, y0, y1, 0.0, z0, skip="z")
        m.poly("Wood", [(a, y0, z0), (b, y0, z0), (b, y1, z1), (a, y1, z1)])
        for k in range(12):
            t = (k // 4 + 0.5) / 3
            r = rng.uniform(0.075, 0.095)
            z = z0 + (z1 - z0) * t
            cylinder(m, mat, a + (b - a) * ((k % 4) + 0.5) / 4, y0 + (y1 - y0) * t, z, z + r * 1.1, r, r * 0.55, 6)


def fruit(m, rng):
    u, v0, v1 = 2.4, -1.4, 1.3
    frame(m, u, v0, v1, 2.55, 2.25)
    cover(m, "PaintCloth", u + 0.25, v0 - 0.5, v1 + 0.3, 2.62, 2.25, sag=0.16)
    crates(m, rng, -2.3, 2.3, -1.5, -0.75, 0.55, 0.85, ("Orange", "Apple", "Mango", "Red", "Orange", "Melon"))
    crates(m, rng, -2.3, 2.3, -0.7, 0.0, 0.95, 1.25, ("Melon", "Yellow", "Apple", "Orange", "Mango", "Apple"))
    for i, x in enumerate(steps_between(-2.0, 2.0, 0.5)):  # bananas on strings
        m.beam("SteelDark", (x, v0 - 0.2, 2.5), (x, v0 - 0.2, 2.15), 0.015, 0.015)
        for k in range(5):
            a = math.tau * k / 5
            m.beam("Yellow", (x, v0 - 0.2, 2.18), (x + 0.12 * math.cos(a), v0 - 0.2 + 0.12 * math.sin(a), 1.92), 0.05, 0.05)
    banner(m, "BUAH SEGAR", -1.5, 1.5, 0.35, 1.7, 2.12, 0.3, "Green")
    stool(m, 1.9, 0.8, "Blue")
    for x in (-1.8, -1.1):
        m.box("Wood", x - 0.3, x + 0.3, 0.5, 1.0, 0.0, 0.35, skip="z")


def rice(m, rng):
    u, v0, v1 = 2.45, -1.6, 1.5
    frame(m, u, v0, v1, 2.5, 2.35)
    cover(m, "PaintCloth", u + 0.15, v0 - 0.1, v1 + 0.1, 2.56, 2.38, sag=0.1)
    # Printed cloth hangs around the lower half, as tent stalls have it
    m.box("White", -u, u, v0 - 0.02, v0 + 0.02, 0.75, 1.75)
    m.box("PaintCloth", -u, u, v0 - 0.03, v0 + 0.03, 0.75, 0.9)
    m.box("PaintCloth", -u, u, v0 - 0.03, v0 + 0.03, 1.62, 1.75)
    m.text("Red", "NASI PECEL", 0.46, (0.0, v0 - 0.04, 1.08), 0.01, "-Y")
    for s in (-1, 1):
        m.box("White", s * u - 0.02, s * u + 0.02, v0, v0 + 1.6, 0.75, 1.75)
    m.box("Mat", -2.2, 2.2, 0.1, 1.45, 0.02, 0.07)
    for x in (-1.3, 0.1, 1.5):
        table(m, x - 0.45, x + 0.45, 0.5, 1.0, 0.34)
        cylinder(m, "White", x - 0.15, 0.75, 0.34, 0.38, 0.1, 0.13, 8)
        cylinder(m, "Green", x + 0.2, 0.7, 0.34, 0.48, 0.05, 0.05, 6)
    table(m, -2.1, 2.1, -1.35, -0.75, 0.8)
    for i, x in enumerate(steps_between(-1.8, 1.8, 0.45)):
        cylinder(m, "SteelLight", x, -1.05, 0.8, 0.9, 0.17, 0.2, 9, cap=False)
        cylinder(m, ("Green", "Meat", "Yellow", "Coffee")[i % 4], x, -1.05, 0.8, 0.88, 0.17, 0.18, 9)
    bulbs(m, u, -0.6, 2.3)


def phone(m, rng):
    u, v0, v1 = 1.5, -0.9, 0.9
    for x0, x1, y0, y1 in ((-u, u, v1 - 0.06, v1), (-u, -u + 0.06, v0, v1), (u - 0.06, u, v0, v1)):
        m.box("PaintCloth", x0, x1, y0, y1, 0.0, 2.5, skip="z")
    cover(m, "Sheet", u + 0.25, v0 - 0.8, v1 + 0.2, 2.75, 2.5, ribs=0.3)
    m.box("White", -u + 0.06, u - 0.06, v0, v0 + 0.5, 0.0, 0.85, skip="z")
    m.box("Glass", -u + 0.06, u - 0.06, v0 + 0.02, v0 + 0.48, 0.85, 1.15, skip="z")
    for i, x in enumerate(steps_between(-1.2, 1.2, 0.2)):
        m.box(("Blue", "Red", "Yellow", "Green")[i % 4], x - 0.06, x + 0.06, v0 + 0.1, v0 + 0.36, 0.86, 0.89, skip="z")
        for z in (1.45, 1.75, 2.05):
            m.box(("Red", "White", "Blue", "Yellow", "Green")[(i + int(z * 10)) % 5], x - 0.07, x + 0.07, v1 - 0.09, v1 - 0.06, z, z + 0.22, skip="Y")
    banner(m, "PULSA", -1.4, 1.4, v0 - 0.82, 2.22, 2.7, 0.38, "Red")
    # Tyre repair next to it
    for i, (x, z) in enumerate(((1.85, 0.0), (1.85, 0.14), (1.85, 0.28), (2.35, 0.0), (2.35, 0.14))):
        cylinder(m, "Rubber", x, 0.1 + 0.03 * (i % 2), z, z + 0.13, 0.27, 0.27, 12)
    m.box("Red", 1.65, 2.2, -0.75, -0.35, 0.12, 0.42)
    cylinder(m, "Red", 2.32, -0.55, 0.0, 0.7, 0.13, 0.13, 9)
    m.box("Wood", 2.44, 2.5, 0.62, 0.68, 0.0, 1.5, skip="z")
    banner(m, "TAMBAL BAN", 1.62, 2.5, 0.6, 1.25, 1.55, 0.13, "Yellow")


def thrift(m, rng):
    u, v0, v1 = 2.4, -1.4, 1.2
    frame(m, u, v0, v1, 2.45, 2.2)
    cover(m, "PaintCloth", u + 0.2, v0 - 0.3, v1 + 0.2, 2.5, 2.2, sag=0.2)
    m.box("Mat", -2.3, 2.3, v0 - 0.1, -0.1, 0.02, 0.06)
    colors = ("Red", "Blue", "Green", "Yellow", "White", "Coffee")
    for i, x in enumerate(steps_between(-2.1, 2.1, 0.36)):  # goods on the mat
        h = rng.uniform(0.08, 0.32)
        m.box((*colors, "SteelLight", "SteelDark")[rng.randrange(8)], x - 0.12, x + 0.12, -1.3, -1.02, 0.06, 0.06 + h, skip="z")
        if i % 3 == 0:
            cylinder(m, "SteelLight", x, -0.7, 0.06, 0.3 + h, 0.13, 0.08, 8)
        else:
            m.box(colors[i % 6], x - 0.14, x + 0.1, -0.82, -0.55, 0.06, 0.16 + h * 0.6, skip="z")
    m.beam("SteelDark", (-2.3, 0.7, 1.85), (2.3, 0.7, 1.85), 0.04, 0.04)
    for i, x in enumerate(steps_between(-2.1, 2.1, 0.17)):  # clothes on a rail
        m.box(colors[(i * 5) % 6], x - 0.035, x + 0.035, 0.42, 0.98, 0.85 + 0.12 * (i % 3), 1.82)
    banner(m, "BARANG LOAK", -1.6, 1.6, v0 - 0.34, 2.05, 2.42, 0.28, "Blue")


def fence(m):
    m.box("Concrete", -1.5, 1.5, -0.07, 0.07, 0.0, 0.85, skip="zxX")
    m.box("White", -1.5, 1.5, -0.1, 0.1, 0.85, 0.94, skip="xX")
    for x in (-1.5, 0.0):
        m.box("White", x - 0.1, x + 0.1, -0.12, 0.12, 0.0, 1.1, skip="z")


def model(m):
    rng = random.Random(23)
    m.material("PaintCloth", "#ffffff", 0.9)
    m.material("Bamboo", "#c49a5a", 0.85)
    m.material("Wood", "#8a5f3a", 0.8)
    m.material("Sheet", "#9aa3a5", 0.55, 0.35)
    m.material("Shade", "#8f8a80", 0.95)
    m.material("Mat", "#b98f52", 0.95)
    m.material("Concrete", "#b1aca0", 0.92)
    m.material("Glass", "#a9c3c7", 0.15, 0.1)
    m.material("SteelDark", "#3a3f43", 0.5, 0.4)
    m.material("SteelLight", "#bcc3c6", 0.35, 0.6)
    m.material("Rubber", "#26282a", 0.95)
    m.material("LampLight", "#ffedc4", 0.4)
    m.material("Lettering", "#22282d", 0.7)
    m.material("White", "#f4f2ea", 0.8)
    m.material("Red", "#c93a2b", 0.8)
    m.material("Blue", "#2b69ad", 0.75)
    m.material("Green", "#3d8f4d", 0.8)
    m.material("Yellow", "#eebc2c", 0.8)
    m.material("Orange", "#ec8a24", 0.8)
    m.material("Apple", "#b8443a", 0.7)
    m.material("Mango", "#a9b83c", 0.8)
    m.material("Melon", "#4d7f3a", 0.8)
    m.material("Meat", "#8d6146", 0.8)
    m.material("Coffee", "#4a3022", 0.8)
    for name, stall in (("CoffeeStall", coffee), ("MeatballStall", meatballs), ("FruitStall", fruit), ("RiceStall", rice), ("PhoneStall", phone), ("ThriftStall", thrift)):
        with m.grouped(name):
            stall(m, rng)
    with m.grouped("Fence"):
        fence(m)


if __name__ == "__main__":
    run_station("malang_stalls", model, distance=1.2, clear=("Glass",))
