"""
Malang: the old pedestrian tunnel below the tracks, with a flight of stairs on every platform.

Parts for `src/three3d/platformTunnel3D.ts`, which places them for any number of platforms:
- `TunnelStairs`: walls and steps below one platform, with the piece of the passage they lead to.
  x = 0 is the middle of the platform; y = 0 is the top step and the stairs go down towards -Y.
- `TunnelPassage`: PASSAGE_M of the passage below the tracks, x from the middle.
- `TunnelEnd`: closes the passage, seen from +X.

Shapes follow photographs, used as reference only: white tiled walls, yellow step edges and grey
posts with pipe rails. Depth, width and position are estimates.

Usage: blender --background --python scripts/blender/stations/malang_tunnel.py -- [--samples 64] [--size 1024]
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from building_shapes import steps_between  # noqa: E402
from station_kit import run_station  # noqa: E402

PLATFORM, FLOOR, CEILING = 1.02, -2.6, -0.32
HALF = 1.35  # half the width of the stairs
OPEN_M = 5.4  # length of the opening in the platform
STEPS = 21
RUN_M = 6.1
PASSAGE_W = 3.0
PASSAGE_M = 4.0
BOTTOM, FAR = -RUN_M, -RUN_M - PASSAGE_W  # near and far wall of the passage


def tiled_wall(m, corners_at, base, top):
    """Dark skirting, white tiles, a dark band and plaster; `corners_at(z)` gives the wall's line."""
    for mat, z0, z1 in (("Skirting", base, base + 0.16), ("Tile", base + 0.16, base + 1.45), ("Skirting", base + 1.45, base + 1.55), ("Plaster", base + 1.55, top)):
        a, b = corners_at
        m.poly(mat, [(*a, z0), (*b, z0), (*b, z1), (*a, z1)])


def passage_shell(m, x0, x1, near_wall=True):
    m.poly("TunnelFloor", [(x0, FAR, FLOOR), (x1, FAR, FLOOR), (x1, BOTTOM, FLOOR), (x0, BOTTOM, FLOOR)])
    m.poly("TunnelCeiling", [(x0, BOTTOM, CEILING), (x1, BOTTOM, CEILING), (x1, FAR, CEILING), (x0, FAR, CEILING)])
    tiled_wall(m, ((x1, FAR), (x0, FAR)), FLOOR, CEILING)
    if near_wall:
        tiled_wall(m, ((x0, BOTTOM), (x1, BOTTOM)), FLOOR, CEILING)
    mid = (BOTTOM + FAR) / 2
    m.box("TunnelLamp", (x0 + x1) / 2 - 0.6, (x0 + x1) / 2 + 0.6, mid - 0.07, mid + 0.07, CEILING - 0.09, CEILING, skip="Z")


def stairs(m):
    run, rise = RUN_M / STEPS, (PLATFORM - FLOOR) / STEPS
    for i in range(STEPS):
        y, z = -run * i, PLATFORM - rise * (i + 1)
        m.poly("StairRiser", [(HALF, y, z), (-HALF, y, z), (-HALF, y, z + rise), (HALF, y, z + rise)])
        m.poly("StairTread", [(-HALF, y - run, z), (HALF, y - run, z), (HALF, y, z), (-HALF, y, z)])
        m.box("StepEdge", -HALF, HALF, y - 0.01, y + 0.06, z + rise - 0.045, z + rise + 0.006, skip="zxX")
        for s in (-1, 1):  # sawtooth skirting along the walls
            x = s * (HALF - 0.005)
            tooth = [(x, y, z), (x, y, z + rise + 0.12), (x, y - run, z + 0.12), (x, y - run, z)]
            m.poly("Skirting", tooth if s < 0 else tooth[::-1])
    # Ramp for bicycles and suitcases
    m.poly("StepEdge", [(-0.2, 0.1, PLATFORM + 0.03), (-0.2, -RUN_M, FLOOR + 0.2), (0.2, -RUN_M, FLOOR + 0.2), (0.2, 0.1, PLATFORM + 0.03)])

    def tread(y):
        return PLATFORM + (FLOOR - PLATFORM) * min(1.0, -y / RUN_M)

    for s in (-1, 1):
        x = s * HALF
        wall = [(x, 0.0, tread(0.0)), (x, -RUN_M, FLOOR), (x, -RUN_M, 0.0), (x, -OPEN_M, 0.0), (x, -OPEN_M, PLATFORM), (x, 0.0, PLATFORM)]
        m.poly("Plaster", wall[::-1] if s < 0 else wall)
        for y0, y1 in zip([-0.15, -2.6], [-2.6, -5.9]):  # hand rail on the wall
            m.beam("Pipe", (x - s * 0.1, y0, tread(y0) + 0.95), (x - s * 0.1, y1, tread(y1) + 0.95), 0.06, 0.06)
    # Slab that the stairs run under
    m.poly("Plaster", [(HALF, -OPEN_M, 0.0), (-HALF, -OPEN_M, 0.0), (-HALF, -OPEN_M, PLATFORM), (HALF, -OPEN_M, PLATFORM)])
    m.poly("TunnelCeiling", [(-HALF, -OPEN_M, 0.0), (HALF, -OPEN_M, 0.0), (HALF, -RUN_M, 0.0), (-HALF, -RUN_M, 0.0)])
    m.poly("TunnelCeiling", [(HALF, BOTTOM, 0.0), (-HALF, BOTTOM, 0.0), (-HALF, BOTTOM, CEILING), (HALF, BOTTOM, CEILING)][::-1])
    passage_shell(m, -HALF, HALF, near_wall=False)


def parapet(m):
    """White wall with grey posts and pipe rails around the opening."""
    top, out = PLATFORM + 0.55, 0.16
    for s in (-1, 1):
        x0, x1 = s * HALF, s * (HALF + out)
        m.box("Plaster", x0, x1, -OPEN_M - out, 0.0, PLATFORM, top, skip="zZ")
        m.box("Post", x0 - s * 0.02, x1 + s * 0.02, -OPEN_M - out, 0.0, top, top + 0.07)
        for y in steps_between(-OPEN_M, -0.12, 1.75):
            m.box("Post", x0, x1, y - 0.12, y + 0.12, top, top + 0.52, skip="z")
        for z in (top + 0.24, top + 0.42):
            m.box("Pipe", (x0 + x1) / 2 - 0.03, (x0 + x1) / 2 + 0.03, -OPEN_M, -0.1, z - 0.03, z + 0.03)
    m.box("Plaster", -HALF, HALF, -OPEN_M - out, -OPEN_M, PLATFORM, top, skip="zxX")
    m.box("Post", -HALF, HALF, -OPEN_M - out - 0.02, -OPEN_M + 0.02, top, top + 0.07, skip="xX")
    for z in (top + 0.24, top + 0.42):
        m.box("Pipe", -HALF, HALF, -OPEN_M - out / 2 - 0.03, -OPEN_M - out / 2 + 0.03, z - 0.03, z + 0.03, skip="xX")
    # Sign above the stairs, seen when walking up to them
    for x in (-HALF - 0.08, HALF + 0.08):
        m.box("Post", x - 0.05, x + 0.05, -0.12, -0.02, PLATFORM, PLATFORM + 2.72, skip="z")
    m.box("Sign", -HALF - 0.1, HALF + 0.1, -0.13, -0.01, PLATFORM + 2.2, PLATFORM + 2.72)
    m.text("SignWhite", "TEROWONGAN", 0.25, (0.0, 0.01, PLATFORM + 2.37), 0.02, "Y")


def tunnel_end(m):
    """Closes the passage on either side: one face for the first platform, one for the last."""
    tiled_wall(m, ((0.0, FAR), (0.0, BOTTOM)), FLOOR, CEILING)
    tiled_wall(m, ((-0.05, BOTTOM), (-0.05, FAR)), FLOOR, CEILING)


def model(m):
    m.material("Tile", "#e9e8e0", 0.25)
    m.material("Plaster", "#e6e5df", 0.85)
    m.material("Skirting", "#4c5154", 0.7)
    m.material("TunnelFloor", "#77746c", 0.5)
    m.material("TunnelCeiling", "#c9c8c1", 0.9)
    m.material("TunnelLamp", "#ffffff", 0.4)
    m.material("StairTread", "#6f6a61", 0.8)
    m.material("StairRiser", "#565249", 0.85)
    m.material("StepEdge", "#d9a02f", 0.7)
    m.material("Post", "#7d8789", 0.6)
    m.material("Pipe", "#8d969a", 0.4, 0.5)
    m.material("Sign", "#22282d", 0.5)
    m.material("SignWhite", "#f6f5f0", 0.5)
    with m.grouped("TunnelStairs"):
        stairs(m)
        parapet(m)
    with m.grouped("TunnelPassage"):
        passage_shell(m, -PASSAGE_M / 2, PASSAGE_M / 2)
    with m.grouped("TunnelEnd"):
        tunnel_end(m)


if __name__ == "__main__":
    run_station("malang_tunnel", model, distance=2.5)
