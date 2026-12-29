"""
Malang: the bridges south of the station, as nodes that `src/three3d/riverBridges3D.ts` places. Every
bridge runs along y and has its deck at z = 0:
- `RailSpan`: plate girder of the railway bridge over the Brantas, a third of its length.
- `RailPierA`, `RailPierB`: its two tall painted piers. `RailAbutment`: masonry at both ends.
- `RoadBridge`: concrete arch of Jalan Gatot Subroto (Embong Brantas).
- `GlassBridge`: yellow cable-stayed footbridge with a glass deck between the two kampungs.
- `StreetBridge`: truss of the railway bridge over the street further south.

Lengths follow OpenStreetMap, shapes and colours follow photographs, used as reference only. All
heights, the number of girders and the sizes of the steel are estimates.

Usage: blender --background --python scripts/blender/stations/malang_river.py -- [--samples 64] [--size 1024]
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from building_shapes import cylinder, steps_between  # noqa: E402
from station_kit import run_station  # noqa: E402

RAIL_BRIDGE_M = 67.0
RAIL_SPAN_M = RAIL_BRIDGE_M / 3
ROAD_BRIDGE_M = 41.4
GLASS_SPAN_M = 25.0
GLASS_REACH_M = 19.2
STREET_SPAN_M = 17.0
BED_Z = -17.4


def handrail(m, mat, x, y0, y1, z, height=1.0, spacing=1.6, rails=(1.0, 0.55), size=0.05):
    for t in rails:
        m.box(mat, x - size / 2, x + size / 2, y0, y1, z + height * t - size / 2, z + height * t + size / 2)
    for y in steps_between(y0 + size, y1 - size, spacing):
        m.box(mat, x - size / 2, x + size / 2, y - size / 2, y + size / 2, z, z + height, skip="zZ")


def rail_span(m):
    a, b = -RAIL_SPAN_M / 2 + 0.06, RAIL_SPAN_M / 2 - 0.06
    m.box("GirderWhite", -2.35, 2.35, a, b, -0.3, -0.02)
    for s in (-1, 1):
        x = s * 1.25
        m.box("GirderWhite", x - 0.03, x + 0.03, a, b, -2.05, -0.3, skip="zZ")
        for z in (-2.12, -0.42):  # flanges
            m.box("GirderWhite", x - 0.24, x + 0.24, a, b, z, z + 0.08)
        for y in steps_between(a + 0.1, b - 0.1, 1.6):  # stiffeners
            m.box("GirderWhite", x + s * 0.03, x + s * 0.21, y - 0.03, y + 0.03, -2.04, -0.42, skip="zZ")
        for y in steps_between(a + 0.4, b - 0.4, 3.2):  # brackets of the walkway
            m.beam("GirderWhite", (x + s * 0.05, y, -1.3), (s * 2.6, y, -0.32), 0.08, 0.1)
        m.box("SteelGrey", s * 2.0, s * 2.85, a, b, -0.06, 0.0)
        handrail(m, "SteelGrey", s * 2.8, a, b, 0.0)
    ties = steps_between(a + 0.4, b - 0.4, 3.2)
    for y, q in zip(ties, ties[1:]):  # bracing between the girders
        m.beam("GirderWhite", (-1.2, y, -1.95), (1.2, q, -1.95), 0.1, 0.08)
        m.beam("GirderWhite", (-1.2, y, -0.6), (1.2, y, -1.95), 0.08, 0.08)


def rail_pier(m, front, side):
    """Slender pier that widens towards the river, with another colour on its narrow sides."""
    top, foot = -2.45, BED_Z
    a = (1.9, 0.75)
    b = (2.9, 1.5)
    ring = ((-1, -1), (1, -1), (1, 1), (-1, 1))
    levels = steps_between(0.0, 1.0, 0.25)
    for t0, t1 in zip(levels, levels[1:]):
        for k in range(4):
            (p, q), (r, s) = ring[k], ring[(k + 1) % 4]
            at = lambda i, j, t: (i * (b[0] + (a[0] - b[0]) * t), j * (b[1] + (a[1] - b[1]) * t), foot + (top - foot) * t)  # noqa: E731
            m.poly(front if k % 2 == 0 else side, [at(p, q, t0), at(r, s, t0), at(r, s, t1), at(p, q, t1)])
    m.box("Concrete", -2.3, 2.3, -1.05, 1.05, top, top + 0.33)
    m.box("Concrete", -3.3, 3.3, -1.9, 1.9, foot - 0.6, foot + 0.7, skip="z")


def rail_abutment(m):
    """Masonry at the end of the bridge: the span rests on it at y = 0 and the bank lies towards +y."""
    m.box("Masonry", -3.4, 3.4, 0.0, 3.2, -9.0, -2.2, skip="zY")
    m.box("Masonry", -3.4, 3.4, 0.7, 3.2, -2.2, -0.04, skip="zY")
    m.box("Concrete", -3.55, 3.55, -0.1, 0.8, -2.45, -2.13)
    for s in (-1, 1):
        x = s * 3.4
        for flip in (1, -1):
            wing = [(x + flip * 0.3, 0.4, -9.0), (x + flip * 0.3, 7.0, -9.0), (x + flip * 0.3, 7.0, 0.35), (x + flip * 0.3, 0.4, 0.35)]
            m.poly("Masonry", wing if flip > 0 else wing[::-1])
        m.box("Concrete", x - 0.38, x + 0.38, 0.3, 7.0, 0.35, 0.5)
        m.box("Masonry", x - 0.3, x + 0.3, 0.34, 0.42, -9.0, 0.35, skip="zZY")
    for z in steps_between(-8.4, -2.8, 0.8):  # courses
        m.box("Joint", -3.42, 3.42, -0.02, 0.0, z, z + 0.05, skip="Y")


def road_bridge(m):
    """Shallow concrete arch below two carriageways."""
    half, w = ROAD_BRIDGE_M / 2, 7.6
    m.box("Concrete", -w, w, -half - 2, half + 2, -0.75, -0.03)
    span, spring, crown = 15.6, -10.5, -1.6
    n = 20
    line = [(-span + 2 * span * i / n, spring + (crown - spring) * (1 - (2 * i / n - 1) ** 2)) for i in range(n + 1)]
    for x0, x1 in ((-w + 0.4, -w + 3.4), (-1.5, 1.5), (w - 3.4, w - 0.4)):  # three ribs
        for (ya, za), (yb, zb) in zip(line, line[1:]):
            m.poly("ArchGreen", [(x0, yb, zb - 0.45), (x0, ya, za - 0.45), (x1, ya, za - 0.45), (x1, yb, zb - 0.45)][::-1])
            m.poly("ArchGreen", [(x0, ya, za + 0.45), (x1, ya, za + 0.45), (x1, yb, zb + 0.45), (x0, yb, zb + 0.45)])
            m.poly("ArchGreen", [(x1, ya, za - 0.45), (x1, yb, zb - 0.45), (x1, yb, zb + 0.45), (x1, ya, za + 0.45)])
            m.poly("ArchGreen", [(x0, yb, zb - 0.45), (x0, ya, za - 0.45), (x0, ya, za + 0.45), (x0, yb, zb + 0.45)])
        for i in range(2, n - 1, 2):  # columns between the arch and the deck
            y, z = line[i]
            if z < -2.4:
                m.box("ArchGreen", x0 + 0.3, x1 - 0.3, y - 0.25, y + 0.25, z + 0.3, -0.75, skip="zZ")
    for s in (-1, 1):
        m.box("Masonry", -w - 0.3, w + 0.3, s * span, s * (half + 1.5), -17.5, -0.75, skip="zZ")
        for z in steps_between(-16.6, -1.6, 0.75):  # courses of the stone
            m.box("Joint", -w - 0.32, w + 0.32, s * (span - 0.02), s * (half + 1.52), z, z + 0.045, skip="")
        for x in (-w - 0.4, w + 0.4):  # corner pillars
            m.box("Concrete", x - 0.35, x + 0.35, s * (span - 0.12), s * (span + 0.7), -17.5, -0.75, skip="zZ")
        m.box("ArchGreen", s * w, s * (w + 0.22), -half - 2, half + 2, -1.15, 0.06)
        m.box("Paving", s * (w - 1.7), s * w, -half - 2, half + 2, -0.03, 0.16, skip="z")
        edges = steps_between(-half - 2, half + 2, 1.0)
        for i, (a, b) in enumerate(zip(edges, edges[1:])):  # striped kerb
            m.box("Yellow" if i % 2 else "SteelDark", s * (w - 1.86), s * (w - 1.7), a, b, -0.03, 0.18, skip="zyY")
        handrail(m, "Yellow", s * (w - 0.1), -half - 2, half + 2, 0.16, 1.05, 1.5, (1.0, 0.66, 0.33), 0.08)
        for y in steps_between(-half - 2, half + 2, 9.08):
            m.box("ArchGreen", s * (w - 0.1) - 0.2, s * (w - 0.1) + 0.2, y - 0.2, y + 0.2, 0.16, 1.45, skip="z")
        for y in (-half * 0.55, half * 0.55):  # street lamps
            x = s * (w - 0.35)
            cylinder(m, "SteelDark", x, y, 0.16, 7.2, 0.1, 0.06, 7)
            m.beam("SteelDark", (x, y, 7.1), (x - s * 1.7, y, 7.5), 0.08, 0.08)
            m.box("LampLight", x - s * 1.4, x - s * 2.1, y - 0.12, y + 0.12, 7.4, 7.5)


def glass_bridge(m):
    span, reach, w, top = GLASS_SPAN_M / 2, GLASS_REACH_M, 0.85, 8.6
    for s in (-1, 1):
        x = s * (w + 0.12)
        m.box("Yellow", x - 0.11, x + 0.11, -reach, reach, -0.5, 0.05)
        handrail(m, "Yellow", x, -reach, reach, 0.05, 1.1, 1.25, (1.0, 0.52, 0.1), 0.07)
    for y in steps_between(-reach, reach, 1.25):
        m.box("Yellow", -w, w, y - 0.07, y + 0.07, -0.3, -0.03, skip="xX")
    m.box("GlassDeck", -w + 0.12, w - 0.12, -span, span, -0.03, 0.02)
    for s in (-1, 1):
        m.box("Yellow", s * (w - 0.12), s * w, -span, span, -0.03, 0.03, skip="z")
        m.box("Paving", -w, w, s * span, s * reach, -0.03, 0.03)
        y = s * span
        m.box("Concrete", -2.2, 2.2, y - 1.1, y + 1.1, -7.5, -5.6)
        for x in (-1, 1):  # legs lean in to one point above the deck
            m.beam("Yellow", (x * 1.7, y, -5.7), (x * 1.15, y, 2.4), 0.36, 0.36)
            m.beam("Yellow", (x * 1.15, y, 2.3), (x * 0.12, y, top), 0.32, 0.32)
            for k, t in enumerate((0.92, 0.72, 0.52, 0.32)):  # stays to the span and to the bank
                z = top - 0.35 - 0.45 * k
                pull = 0.12 + (top - z) / (top - 2.4) * 1.03
                m.beam("Cable", (x * pull, y, z), (x * (w + 0.12), y - s * span * t, 0.1), 0.045, 0.045)
                m.beam("Cable", (x * pull, y, z), (x * (w + 0.12), y + s * (reach - span) * t, 0.1), 0.045, 0.045)
        m.beam("Yellow", (-1.4, y, -2.0), (1.4, y, -2.0), 0.26, 0.3)
        m.beam("Yellow", (-1.05, y, 3.1), (1.05, y, 3.1), 0.2, 0.24)
        m.beam("Yellow", (-0.65, y, 5.6), (0.65, y, 5.6), 0.16, 0.2)


def street_bridge(m):
    """Low riveted truss beside the track, with the striped height gauge in front of it."""
    a, b, h = -STREET_SPAN_M / 2, STREET_SPAN_M / 2, 2.3
    m.box("TrussBlue", -2.3, 2.3, a, b, -0.5, -0.04)
    panels = steps_between(a, b, 2.1)
    for s in (-1, 1):
        x = s * 2.45
        for z in (-0.35, h):
            m.box("TrussBlue", x - 0.17, x + 0.17, a if z < 0 else panels[1], b if z < 0 else panels[-2], z - 0.17, z + 0.17)
        for y in panels[1:-1]:
            m.box("TrussBlue", x - 0.09, x + 0.09, y - 0.11, y + 0.11, -0.2, h - 0.15, skip="zZ")
        m.beam("TrussBlue", (x, a, -0.2), (x, panels[1], h), 0.3, 0.26)
        m.beam("TrussBlue", (x, b, -0.2), (x, panels[-2], h), 0.3, 0.26)
        for i, (p, q) in enumerate(zip(panels[1:-1], panels[2:-1])):
            up = (i % 2 == 0)
            m.beam("TrussBlue", (x, p, -0.2 if up else h), (x, q, h if up else -0.2), 0.16, 0.14)
        for y in panels[1:-1]:  # gusset plates
            for z in (-0.2, h):
                m.box("TrussBlue", x - 0.2, x + 0.2, y - 0.3, y + 0.3, z - 0.24, z + 0.24)
    for i, y in enumerate(steps_between(a, b, 0.85)[:-1]):  # warning stripes for lorries
        for s in (-1, 1):
            m.box("Yellow" if i % 2 else "SteelDark", s * 2.62, s * 2.66, y, y + 0.85, -0.52, -0.02)
    for s in (-1, 1):
        m.box("Masonry", -3.4, 3.4, s * STREET_SPAN_M / 2, s * (STREET_SPAN_M / 2 + 1.6), -6.2, -0.04, skip="z")


def model(m):
    m.material("GirderWhite", "#cfd3d2", 0.55, 0.2)
    m.material("SteelGrey", "#8f979b", 0.5, 0.4)
    m.material("SteelDark", "#33383c", 0.55, 0.3)
    m.material("Concrete", "#b3aea2", 0.9)
    m.material("Paving", "#b9ab95", 0.9)
    m.material("Masonry", "#8c857a", 0.95)
    m.material("Joint", "#5f5a52", 0.95)
    m.material("PierBlue", "#2b6fc0", 0.8)
    m.material("PierOrange", "#ec7a22", 0.8)
    m.material("PierGreen", "#23925c", 0.8)
    m.material("PierYellow", "#efc22e", 0.8)
    m.material("ArchGreen", "#3f8b86", 0.75)
    m.material("Yellow", "#e9ad1f", 0.5, 0.1)
    m.material("TrussBlue", "#5f87b0", 0.55, 0.2)
    m.material("Cable", "#d9cfa8", 0.4, 0.4)
    m.material("GlassDeck", "#a9d3cf", 0.12, 0.1)
    m.material("LampLight", "#ffedc4", 0.4)
    for name, part in (
        ("RailSpan", rail_span),
        ("RailPierA", lambda k: rail_pier(k, "PierOrange", "PierBlue")),
        ("RailPierB", lambda k: rail_pier(k, "PierYellow", "PierGreen")),
        ("RailAbutment", rail_abutment),
        ("RoadBridge", road_bridge),
        ("GlassBridge", glass_bridge),
        ("StreetBridge", street_bridge),
    ):
        with m.grouped(name):
            part(m)


if __name__ == "__main__":
    run_station("malang_river", model, distance=3.0)
