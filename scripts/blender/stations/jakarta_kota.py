"""
Jakarta Kota (Beos): T-shaped head building across the end of twelve stub tracks.

Shapes and proportions follow photographs of the station (Wikimedia Commons, used as reference
only). The operator logo is left out on purpose.

Usage: blender --background --python scripts/blender/stations/jakarta_kota.py -- [--samples 64]
"""

import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from station_kit import StationMesh, arc_points, bake_occlusion, export_station  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../public/models/stations/jakarta_kota.glb")

FLOOR = 1.02  # platform level of the game
HALF_W = 47.0  # half length of the main hall, across all tracks
R = 11.0  # radius of both barrel vaults
AXIS_Y = R  # centre line of the main hall
SPRING = 11.4  # height where the vaults start
FACADE_Y = 56.0
SEG = 28


def vaults(m):
    """Two equal barrel vaults that meet along 45 degree groins."""
    for radius, mat, inward in ((R, "RoofSheet", False), (R - 0.4, "TimberCeiling", True)):
        arc = list(arc_points(radius, 0, 180, SEG))
        for (c0, s0), (c1, s1) in zip(arc, arc[1:]):
            z0, z1 = SPRING + s0, SPRING + s1
            y0, y1 = AXIS_Y + c0, AXIS_Y + c1
            strips = [(-HALF_W, -HALF_W, HALF_W, HALF_W)]
            if c0 + c1 > 0:
                g0, g1 = max(0.0, c0), max(0.0, c1)
                strips = [(-HALF_W, -HALF_W, -g1, -g0), (g0, g1, HALF_W, HALF_W)]
            for xa0, xa1, xb1, xb0 in strips:
                quad = [(xa0, y0, z0), (xb0, y0, z0), (xb1, y1, z1), (xa1, y1, z1)]
                m.poly(mat, quad if inward else quad[::-1])
            quad = [
                (c0, AXIS_Y + abs(c0), z0),
                (c0, FACADE_Y - 1.0, z0),
                (c1, FACADE_Y - 1.0, z1),
                (c1, AXIS_Y + abs(c1), z1),
            ]
            m.poly(mat, quad[::-1] if inward else quad)

    def arch(mat, place, r0, r1, half, start=0, end=180, segments=SEG):
        inner = list(arc_points(r0, start, end, segments))
        outer = list(arc_points(r1, start, end, segments))
        for i in range(segments):
            a, b, c, d = inner[i], outer[i], outer[i + 1], inner[i + 1]
            m.poly(mat, [place(p, -half) for p in (a, b, c, d)])
            m.poly(mat, [place(p, half) for p in (d, c, b, a)])
            m.poly(mat, [place(b, -half), place(b, half), place(c, half), place(c, -half)])
            m.poly(mat, [place(d, -half), place(d, half), place(a, half), place(a, -half)])

    # Riveted steel arches under the ceiling and raised seams on the roof
    for i in range(7):
        for side in (-1, 1):
            x = side * (R + 0.4 + i * (HALF_W - R - 1.0) / 6)
            arch("PaintedSteel", lambda p, t, x=x: (x + t, AXIS_Y + p[0], SPRING + p[1]), R - 0.95, R - 0.4, 0.16)
    for i in range(5):
        y = AXIS_Y + R + 3.0 + i * 6.8
        arch("PaintedSteel", lambda p, t, y=y: (-p[0], y + t, SPRING + p[1]), R - 0.95, R - 0.4, 0.16)
    x = -HALF_W + 1.5
    while x < HALF_W:
        full = abs(x) > R
        arch(
            "RoofSeam", lambda p, t, x=x: (x + t, AXIS_Y + p[0], SPRING + p[1]), R - 0.02, R + 0.07, 0.05,
            0 if full else 90, 180, SEG if full else SEG // 2,
        )
        x += 3.0
    for i in range(10):
        y = FACADE_Y - 3.0 - i * 3.0
        arch("RoofSeam", lambda p, t, y=y: (-p[0], y + t, SPRING + p[1]), R - 0.02, R + 0.07, 0.05)

    return arch


def arched_wall(m, place, half_w, z0, window_r, sill, mat, ring_mat, glass, bars):
    """Wall under a vault with one large arched window. `place(u, z, depth)` maps to the scene."""
    outer = [(half_w * c, SPRING + half_w * s) for c, s in (p for p in arc_points(1.0, 0, 180, SEG))]
    inner = list(arc_points(window_r, 0, 180, SEG))
    inner = [(c, SPRING + s) for c, s in inner]
    for i in range(SEG):
        a, b, c, d = inner[i], outer[i], outer[i + 1], inner[i + 1]
        m.poly(mat, [place(*p, 0) for p in (a, b, c, d)])
        m.poly(mat, [place(*a, 0.0), place(*d, 0.0), place(*d, 0.7), place(*a, 0.7)])
        m.poly(glass, [place(0, SPRING, 0.7), place(*a, 0.7), place(*d, 0.7)])
        # Frame ring around the window
        k0, k1 = (window_r + 0.55) / window_r, 1.0
        ring = [(u * k, SPRING + (z - SPRING) * k) for k in (k1, k0) for u, z in (a, d)]
        m.poly(ring_mat, [place(*ring[0], -0.12), place(*ring[2], -0.12), place(*ring[3], -0.12), place(*ring[1], -0.12)])
    for u0, u1 in ((-half_w, -window_r), (window_r, half_w)):
        m.poly(mat, [place(u0, z0, 0), place(u1, z0, 0), place(u1, SPRING, 0), place(u0, SPRING, 0)])
    m.poly(mat, [place(-window_r, z0, 0), place(window_r, z0, 0), place(window_r, sill, 0), place(-window_r, sill, 0)])
    m.poly(mat, [place(-window_r, sill, 0), place(window_r, sill, 0), place(window_r, sill, 0.7), place(-window_r, sill, 0.7)])
    m.poly(glass, [place(-window_r, sill, 0.7), place(window_r, sill, 0.7), place(window_r, SPRING, 0.7), place(-window_r, SPRING, 0.7)])
    for u in (-window_r, window_r):
        quad = [place(u, sill, 0), place(u, sill, 0.7), place(u, SPRING, 0.7), place(u, SPRING, 0)]
        m.poly(mat, quad if u < 0 else quad[::-1])
    # Glazing bars: strong verticals and thin horizontals
    for i in range(1, bars):
        u = -window_r + 2 * window_r * i / bars
        top = SPRING + math.sqrt(max(0.0, window_r**2 - u**2))
        w = 0.17
        m.poly(ring_mat if i % 2 else "WhiteTrim", [place(u - w, sill, 0.42), place(u + w, sill, 0.42), place(u + w, top, 0.42), place(u - w, top, 0.42)])
    z = sill + 1.1
    while z < SPRING + window_r - 0.5:
        half = window_r if z < SPRING else math.sqrt(window_r**2 - (z - SPRING) ** 2)
        m.poly("WhiteTrim", [place(-half, z - 0.05, 0.5), place(half, z - 0.05, 0.5), place(half, z + 0.05, 0.5), place(-half, z + 0.05, 0.5)])
        z += 1.1


def main_hall(m, arch):
    m.box("HallFloor", -HALF_W, HALF_W, 0.0, 22.0, 0.0, FLOOR, skip="z")
    m.box("HallFloor", -R, R, 22.0, FACADE_Y - 1.0, 0.0, FLOOR, skip="zy")
    # Track side: open colonnade, beam and louvred clerestory
    m.box("PaintedSteel", -HALF_W, HALF_W, -0.25, 0.25, 7.4, 8.1)
    m.box("PaintedSteel", -HALF_W, HALF_W, -0.3, 0.3, SPRING - 0.35, SPRING + 0.1)
    bays = 14
    for i in range(bays + 1):
        x = -HALF_W + 0.3 + (2 * HALF_W - 0.6) * i / bays
        m.box("PaintedSteel", x - 0.24, x + 0.24, -0.24, 0.24, FLOOR, SPRING, skip="zZ")
        m.box("GreyBand", x - 0.42, x + 0.42, -0.42, 0.42, FLOOR, FLOOR + 1.1, skip="z")
        for side in (-1, 1):
            if abs(x + side * 1.7) < HALF_W:
                m.beam("PaintedSteel", (x, 0, 5.6), (x + side * 0.7, 0, 6.9), 0.2, 0.22)
                m.beam("PaintedSteel", (x + side * 0.7, 0, 6.9), (x + side * 1.8, 0, 7.45), 0.2, 0.22)
    m.wall(
        "HallLouvre", (-HALF_W, 0.0), (1, 0), 2 * HALF_W, 8.1, SPRING - 0.35,
    )
    m.wall("HallLouvre", (HALF_W, 0.05), (-1, 0), 2 * HALF_W, 8.1, SPRING - 0.35)
    n = 94
    for i in range(n + 1):
        x = -HALF_W + 2 * HALF_W * i / n
        m.box("PaintedSteel", x - 0.04, x + 0.04, -0.09, 0.12, 8.1, SPRING - 0.35, skip="zZ")
    # Street side of the hall: two storeys of offices behind the wall
    for side in (-1, 1):
        x0 = R if side > 0 else -HALF_W
        width = HALF_W - R
        openings = []
        for b in range(7):
            u = 1.1 + b * (width - 2.0) / 7
            openings += [(u + 0.6, u + 3.4, 2.0, 4.6, 2, 1), (u + 0.9, u + 3.1, 6.6, 9.0, 2, 2)]
        m.wall("Stucco", (x0, 22.0), (1, 0), width, FLOOR, SPRING, openings, frame="WhiteTrim", glass="OfficeWindow")
        m.box("GreyBand", x0, x0 + width, 21.8, 22.0, 5.4, 5.8, skip="Y")
        # Gable ends with the stained glass window
        ex = side * HALF_W

        def place(u, z, depth, side=side, ex=ex):
            return (ex - side * depth, AXIS_Y + side * u, z)

        arched_wall(m, place, R, 0.0, 5.2, 8.4, "Stucco", "GreyBand", "StainedWindow", 8)

        def place_in(u, z, depth, side=side, ex=ex):
            return (ex - side * (0.75 - depth), AXIS_Y - side * u, z)

        arched_wall(m, place_in, R - 0.4, 0.0, 5.2, 8.4, "Stucco", "GreyBand", "StainedWindow", 8)
        arch("GreyBand", lambda p, t, ex=ex: (ex + t, AXIS_Y + p[0], SPRING + p[1]), R - 0.1, R + 0.45, 0.45)
        # Side walls of the front wing
        m.wall("Stucco", (side * (R - 0.4), 22.0 if side < 0 else FACADE_Y - 1), (0, 1 if side < 0 else -1), FACADE_Y - 23.0, FLOOR, SPRING,
               [(3 + k * 5.6, 6 + k * 5.6, 2.0, 4.4, 2, 1) for k in range(5)] + [(3.4 + k * 5.6, 5.6 + k * 5.6, 6.6, 9.0, 2, 2) for k in range(5)],
               frame="WhiteTrim", glass="OfficeWindow")


def office_wings(m):
    """Two storey wings with flat roofs on both sides of the entrance."""
    top = 12.6
    for side in (-1, 1):
        x_in, x_out = side * R, side * HALF_W
        y_front = 41.0
        width = HALF_W - 18.0
        openings = []
        for b in range(6):
            u = 0.9 + b * (width - 1.2) / 6
            for k in (0.0, 2.0):
                openings += [(u + 0.3 + k, u + 1.9 + k, 2.3, 4.7, 2, 1), (u + 0.3 + k, u + 1.9 + k, 7.2, 9.7, 2, 2)]
        x_right = -HALF_W + width if side < 0 else HALF_W
        m.wall("Stucco", (x_right, y_front), (-1, 0), width, 0.0, top, openings, frame="WhiteTrim", glass="OfficeWindow")
        # Outer end wall
        ends = [(1.6 + k * 4.4, 4.2 + k * 4.4, h0, h1, 2, 1) for k in range(4) for h0, h1 in ((2.3, 4.7), (7.2, 9.7))]
        depth = y_front - 22.0
        origin = (x_out, 22.0) if side > 0 else (x_out, y_front)
        m.wall("Stucco", origin, (0, side), depth, 0.0, top, ends, frame="WhiteTrim", glass="OfficeWindow")
        # Roof terrace, parapet, cornices and the sun shade between the floors
        x0, x1 = min(x_in, x_out), max(x_in, x_out)
        m.poly("FlatRoof", [(x0, 22.0, top - 0.5), (x1, 22.0, top - 0.5), (x1, y_front, top - 0.5), (x0, y_front, top - 0.5)])
        m.box("GreyBand", x0, x1 + 0.0, y_front - 0.35, y_front + 0.45, top - 0.15, top + 0.35)
        m.box("GreyBand", x_out - 0.4, x_out + 0.4, 22.0, y_front + 0.45, top - 0.15, top + 0.35)
        m.box("Stucco", x0, x1, y_front - 0.35, y_front, top - 0.6, top - 0.15, skip="Z")
        m.box("GreyBand", x0, x1, y_front, y_front + 0.14, 10.3, 10.75, skip="y")
        m.box("GreyBand", x0, x1, y_front, y_front + 0.14, 6.5, 6.8, skip="y")
        m.box("GreyBand", x0, x1, y_front, y_front + 1.5, 5.35, 5.6, skip="y")
        m.box("GreyBand", x0, x1, y_front, y_front + 0.2, 0.0, 1.5, skip="yz")
        for i in range(7):
            x = x_right - i * width / 6
            m.box("Stucco", x - 0.35, x + 0.35, y_front, y_front + 0.28, 5.6, top - 0.15, skip="yzZ")
        # Paved forecourt strip with clipped hedges in front of the wing
        m.box("HallFloor", side * 18.0, x_out, y_front, FACADE_Y + 0.2, 0.0, 0.08, skip="z")
        for i in range(5):
            x = side * (21.5 + i * 5.6)
            m.box("GreyBand", x - 2.3, x + 2.3, y_front + 2.4, y_front + 4.0, 0.08, 0.5, skip="z")
            m.box("Hedge", x - 2.1, x + 2.1, y_front + 2.6, y_front + 3.8, 0.5, 1.25, skip="z")
        # Roof clutter: tanks and air conditioning
        for i in range(4):
            x = side * (20.0 + i * 7.0)
            m.box("FlatRoof", x - 1.1, x + 1.1, 27.0, 29.0, top - 0.5, top + 1.0, skip="z")
            m.box("PaintedSteel", x + 2.4, x + 3.5, 33.0, 34.2, top - 0.5, top + 0.5, skip="z")


def entrance(m, arch):
    y = FACADE_Y

    def place(u, z, depth):
        return (-u, y - depth, z)

    arched_wall(m, place, R, 6.6, 7.3, 8.1, "Stucco", "GreyBand", "EntranceWindow", 10)

    def place_in(u, z, depth):
        return (u, y - 1.4 + depth, z)

    arched_wall(m, place_in, R - 0.4, 6.6, 7.3, 8.1, "Stucco", "GreyBand", "EntranceWindow", 10)
    arch("GreyBand", lambda p, t: (-p[0], y - 0.35 + t, SPRING + p[1]), R - 0.15, R + 0.75, 0.75)
    arch("WhiteTrim", lambda p, t: (-p[0], y + 0.1 + t, SPRING + p[1]), R - 1.0, R - 0.55, 0.12)
    for side in (-1, 1):
        x0, x1 = sorted((side * (R - 0.15), side * (R + 0.75)))
        m.box("GreyBand", x0, x1, y - 1.1, y + 0.4, 6.6, SPRING, skip="zZ")
        # Pylon with lattice strip and lamp
        p0, p1 = sorted((side * (R + 0.75), side * 18.0))
        m.box("Stucco", p0, p1, 41.0, y + 0.2, 0.0, 17.6, skip="z")
        m.box("GreyBand", p0 - 0.12, p1 + 0.12, 40.9, y + 0.34, 14.4, 15.3)
        m.box("WhiteTrim", p0 - 0.15, p1 + 0.15, 40.9, y + 0.36, 17.5, 17.85)
        cx = side * 15.2
        m.box("OfficeWindow", cx - 0.5, cx + 0.5, y + 0.2, y + 0.24, 7.4, 14.0, skip="y")
        for k in range(26):
            z = 7.5 + k * 0.25
            m.box("WhiteTrim", cx - 0.55, cx + 0.55, y + 0.2, y + 0.34, z, z + 0.1, skip="y")
        for dx in (-0.6, 0.6):
            m.box("GreyBand", cx + dx - 0.09, cx + dx + 0.09, y + 0.2, y + 0.4, 7.4, 14.1, skip="y")
        lx = side * 12.2
        m.box("GreyBand", lx - 0.28, lx + 0.28, y + 0.2, y + 0.95, 11.8, 13.4)
        m.box("LampGlow", lx - 0.2, lx + 0.2, y + 0.95, y + 1.0, 12.0, 13.2, skip="y")
        # Dark plinth, planters and flag poles
        m.box("DarkBase", p0 - 0.05, p1 + 0.05, y, y + 0.3, 0.0, 5.4, skip="yz")
        m.box("DarkBase", side * 10.4, side * 12.2, y + 5.2, y + 6.6, 0.0, 1.7, skip="z")
        m.box("PaintedSteel", side * 10.3 - 0.07, side * 10.3 + 0.07, y + 0.9, y + 1.04, 7.0, 21.5)
    # Entrance canopy and the recessed doors below it
    m.box("GreyBand", -18.4, 18.4, y + 0.2, y + 5.4, 6.15, 6.75)
    m.box("WhiteTrim", -17.9, 17.9, y + 0.3, y + 4.9, 5.95, 6.15, skip="Z")
    m.box("LampGlow", -9.0, 9.0, y + 2.4, y + 2.75, 5.9, 5.95, skip="Z")
    m.wall(
        "DarkBase", (R + 0.75, y), (-1, 0), 2 * R + 1.5, FLOOR, 6.6,
        [(2.0, 6.4, FLOOR, 4.6, 3, 1), (8.4, 15.1, FLOOR, 4.6, 1, 1), (17.1, 21.5, FLOOR, 4.6, 3, 1)], reveal=1.4,
        frame="PaintedSteel",
    )
    m.wall("Stucco", (-R, y - 1.4), (1, 0), 2 * R, FLOOR, 6.6,
           [(1.25, 5.65, FLOOR, 4.6, 1, 1), (7.65, 14.35, FLOOR, 4.6, 1, 1), (16.35, 20.75, FLOOR, 4.6, 1, 1)], reveal=0.05)
    for px in (-9.4, -4.0, 4.0, 9.4):
        m.box("DarkBase", px - 0.75, px + 0.75, y, y + 0.7, FLOOR, 5.95, skip="yz")
        m.box("WhiteTrim", px - 0.78, px + 0.78, y, y + 0.76, 5.0, 5.12, skip="y")
        m.box("WhiteTrim", px - 0.78, px + 0.78, y, y + 0.76, 5.4, 5.52, skip="y")
    # Steps and wheelchair ramps
    for k in range(6):
        depth = 1.6 + k * 0.42
        m.box("HallFloor", -10.4, 10.4, y - 1.0, y + depth, 0.0, FLOOR * (1 - k / 6), skip="zy")
    m.text("WhiteTrim", "JAKARTA KOTA", 1.9, (0.0, y + 4.9, 6.95), 0.25)


def interior(m):
    """Ticket gates, counters, benches, signs and hanging lamps."""
    for i in range(9):
        x = -8.0 + i * 2.0
        m.box("PaintedSteel", x - 0.15, x + 0.15, 17.6, 19.3, FLOOR, FLOOR + 1.0, skip="z")
        m.box("SignOrange", x - 0.16, x + 0.16, 17.6, 17.9, FLOOR + 1.0, FLOOR + 1.12)
    for side in (-1, 1):
        for i in range(4):
            x = side * (16.0 + i * 8.0)
            m.box("DarkBase", x - 2.6, x + 2.6, 19.6, 21.6, FLOOR, FLOOR + 1.1, skip="z")
            m.box("SignBlue", x - 2.6, x + 2.6, 19.6, 19.8, FLOOR + 2.5, FLOOR + 3.1)
            m.box("LampGlow", x - 2.4, x + 2.4, 19.9, 20.1, FLOOR + 2.42, FLOOR + 2.5)
        for i in range(5):
            x = side * (14.0 + i * 7.0)
            m.box("SignBlue", x - 1.3, x + 1.3, 9.0, 9.5, FLOOR + 0.42, FLOOR + 0.52)
            m.box("SignBlue", x - 1.3, x + 1.3, 9.5, 9.6, FLOOR + 0.52, FLOOR + 1.0)
            m.box("PaintedSteel", x - 1.1, x + 1.1, 9.15, 9.35, FLOOR, FLOOR + 0.42, skip="zZ")
        for i in range(4):
            x = side * (6.0 + i * 11.5)
            m.box("PaintedSteel", x - 0.03, x + 0.03, AXIS_Y - 0.03, AXIS_Y + 0.03, 13.0, SPRING + R - 0.4, skip="zZ")
            m.box("LampGlow", x - 0.45, x + 0.45, AXIS_Y - 0.45, AXIS_Y + 0.45, 12.7, 13.0)


def define_materials(m):
    m.material("Stucco", "#eceae3", 0.84)
    m.material("WhiteTrim", "#f6f5f0", 0.7)
    m.material("GreyBand", "#59616f", 0.72)
    m.material("DarkBase", "#3a3f4a", 0.66)
    m.material("RoofSheet", "#7b5a4c", 0.7, 0.12)
    m.material("RoofSeam", "#664a3f", 0.7, 0.12)
    m.material("TimberCeiling", "#7a6550", 0.86)
    m.material("PaintedSteel", "#b9c0c6", 0.5, 0.25)
    m.material("FlatRoof", "#9b9a94", 0.92)
    m.material("HallFloor", "#c9c2b4", 0.42)
    m.material("Hedge", "#4f7a3a", 0.95)
    m.material("OfficeWindow", "#2a3947", 0.18, 0.35)
    m.material("HallLouvre", "#8d9aa3", 0.45, 0.1)
    m.material("StainedWindow", "#d9a441", 0.3, 0.05)
    m.material("EntranceWindow", "#4a4740", 0.2, 0.25)
    m.material("LampGlow", "#fff1c4", 0.5)
    m.material("SignBlue", "#1f5f9e", 0.5)
    m.material("SignOrange", "#e07a1f", 0.5)


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    samples = int(argv[argv.index("--samples") + 1]) if "--samples" in argv else 64
    bpy.ops.wm.read_factory_settings(use_empty=True)
    m = StationMesh()
    define_materials(m)
    arch = vaults(m)
    main_hall(m, arch)
    office_wings(m)
    entrance(m, arch)
    interior(m)
    objects = m.build()
    tris = sum(len(p.vertices) - 2 for ob in objects for p in ob.data.polygons)
    print(f"[STATION] {tris} triangles, {len(objects)} materials")
    bake_occlusion(objects, samples)
    if "--blend" in argv:
        bpy.ops.wm.save_as_mainfile(filepath=argv[argv.index("--blend") + 1])
    export_station(os.path.normpath(OUT))


if __name__ == "__main__":
    main()
