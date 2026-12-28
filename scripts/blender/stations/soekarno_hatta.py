"""
Soekarno-Hatta airport station: terminus under a row of folded gable roofs, with the tallest one in
the middle.

The outline follows OpenStreetMap, slightly shortened; shapes follow photographs on Wikimedia
Commons, used as reference only. Heights are estimates and logos are left out. The skytrain station
in front of the building is not modelled.

Usage: blender --background --python scripts/blender/stations/soekarno_hatta.py -- [--samples 64]
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from building_shapes import (  # noqa: E402
    flag_pole, front_wall, glazed_front, hip_roof, left_wall, potted_tree, right_wall, sheet_roof,
    spread, steps_between,
)
from station_kit import run_station  # noqa: E402

DEPTH = 84.0  # street front to the concourse floor's edge
FLOOR = 1.02  # platform level of the game
HALF = 30.0
FOLDS = 6
STEP = 2 * HALF / FOLDS
EAVE, PEAK = 12.4, 16.6
STYLE = {"frame": "SteelWhite", "glass": "GreenGlass", "reveal": 0.2}


def fold_line(v_shift=0.0):
    """Zigzag of the folded roof from left to right."""
    line = []
    for i in range(FOLDS + 1):
        line.append((-HALF + STEP * i, EAVE + v_shift))
        if i < FOLDS:
            line.append((-HALF + STEP * (i + 0.5), PEAK + v_shift))
    return line


def dense(line, parts=4):
    out = []
    for (ua, za), (ub, zb) in zip(line, line[1:]):
        out += [(ua + (ub - ua) * k / parts, za + (zb - za) * k / parts) for k in range(parts)]
    return [*out, line[-1]]


def roofs(m):
    line = fold_line()
    sheet_roof(m, "RoofGrey", "Ceiling", line, -1.5, DEPTH - 2.0, 0.55, edge="RoofEdge")
    for v in steps_between(0.0, DEPTH - 4.0, 5.0):
        for (ua, za), (ub, zb) in zip(line, line[1:]):
            m.beam("RoofSeam", (ua, v, za + 0.03), (ub, v, zb + 0.03), 0.1, 0.07)
    # Tallest gable over the two middle bays, set back from the street
    half, base, top = 13.0, 13.2, 23.6
    big = [(-half, base), (0.0, top), (half, base)]
    sheet_roof(m, "RoofGrey", "Ceiling", big, 4.5, DEPTH * 0.62, 0.6, edge="RoofEdge")
    inner = dense([(-half + 1.2, base - 0.1), (0.0, top - 0.9), (half - 1.2, base - 0.1)], 6)
    rails = [base + 1.7 * k for k in range(1, 6)]
    glazed_front(m, "GreenGlass", "SteelWhite", inner, 6.5, base - 0.6, rails)
    glazed_front(m, "GreenGlass", "SteelWhite", inner, DEPTH * 0.62 - 1.5, base - 0.6, rails, facing=1)
    # Red tiled roofs over the low side ranges
    for side in (-1, 1):
        u0, u1 = sorted((side * HALF, side * (HALF + 9.0)))
        wall = left_wall if side < 0 else right_wall
        far = u0 if side < 0 else u1
        wall(m, "PanelGrey", far, 8.0, DEPTH - 14.0, 0.0, 7.6, spread(9.0, DEPTH - 15.0, 11, 4.0, 1.0, 5.6, 3, 3), **STYLE)
        front_wall(m, "PanelGrey", u0, u1, 8.0, 0.0, 7.6, spread(u0, u1, 2, 3.2, 1.0, 5.6, 3, 3), **STYLE)
        m.poly("PanelGrey", [(u1, DEPTH - 14.0, 0.0), (u0, DEPTH - 14.0, 0.0), (u0, DEPTH - 14.0, 7.6), (u1, DEPTH - 14.0, 7.6)])
        hip_roof(m, "RedTile", u0, u1, 8.0, DEPTH - 14.0, 7.6, 11.2, over=1.2, trim="RoofEdge", ridge_mat="RedRidge", courses=9)


def front(m):
    # Paired slender columns that branch below every valley of the roof
    for i in range(FOLDS + 1):
        u = -HALF + STEP * i
        for du in (-0.42, 0.42):
            m.box("SteelWhite", u + du - 0.17, u + du + 0.17, -0.6, -0.26, 0.0, EAVE - 0.5, skip="zZ")
        for z in (3.0, 6.0, 9.0):
            m.box("SteelWhite", u - 0.42, u + 0.42, -0.52, -0.36, z - 0.1, z + 0.1, skip="xX")
        for side in (-1, 1):
            if abs(u + side * 2.6) < HALF:
                rise = EAVE + (PEAK - EAVE) * 2.6 / (STEP / 2) - 0.7
                m.beam("SteelWhite", (u + side * 0.3, -0.4, 9.6), (u + side * 2.6, -0.4, rise), 0.2, 0.22)
                m.beam("SteelWhite", (u, -0.4, 10.4), (u + side * 1.8, 4.6, EAVE + 0.4), 0.18, 0.2)
    # Upper glass under the folds, behind the overhang
    line = dense([(u, z - 0.55) for u, z in fold_line()], 4)
    glazed_front(m, "GreenGlass", "SteelWhite", line, 5.0, 8.6, [10.0, 11.4, 12.8, 14.2])
    # Balcony level
    m.box("PanelGrey", -HALF, HALF, 0.4, 5.0, 5.0, 6.2, skip="Y")
    m.box("ClearPane", -HALF, HALF, 0.46, 0.5, 6.2, 7.25, skip="xXzZ")
    m.box("SteelWhite", -HALF, HALF, 0.42, 0.54, 7.25, 7.33)
    front_wall(m, "PanelGrey", -HALF, HALF, 5.0, 6.2, 8.6, spread(-HALF, HALF, 18, 2.7, 6.3, 8.3, 2, 1), **STYLE)
    front_wall(m, "PanelGrey", -HALF, HALF, 5.0, 0.0, 5.0, spread(-HALF, HALF, 12, 4.0, 0.15, 4.1, 3, 2), **{**STYLE, "glass": "HallGlass"})
    for v, wall, u in ((5.0, left_wall, -HALF), (5.0, right_wall, HALF)):
        wall(m, "PanelGrey", u, v, DEPTH - 10.0, 7.0, EAVE - 0.5, spread(6.0, DEPTH - 11.0, 14, 3.4, 11.0 - 0.9, 11.5, 3, 1), **STYLE)
    # Drive-in canopy hung from tie rods, with the name on it
    half, reach = 18.5, -8.6
    m.box("Ceiling", -half, half, reach, 0.4, 4.0, 4.1, skip="Z")
    m.box("PanelGrey", -half, half, reach, 0.4, 4.1, 4.75, skip="zY")
    m.box("SteelWhite", -half - 0.1, half + 0.1, reach - 0.12, reach, 3.95, 4.9)
    for u in (-14.0, -5.0, 5.0, 14.0):
        m.beam("SteelWhite", (u, 0.3, 9.0), (u, reach + 1.0, 4.8), 0.1, 0.1)
        m.box("LampGlow", u - 0.8, u + 0.8, -4.4, -4.1, 3.94, 4.0, skip="Z")
    m.text("SignBlue", "STASIUN KERETA", 1.35, (0.0, reach + 0.2, 6.25), 0.2, facing="-Y")
    m.text("SignBlue", "BANDARA SOEKARNO-HATTA", 0.95, (0.0, reach + 0.2, 5.0), 0.2, facing="-Y")
    for u in (-13.6, -4.5, 4.5, 13.6):
        m.box("Steel", u - 0.05, u + 0.05, reach + 0.3, reach + 0.4, 4.7, 7.4, skip="z")
    for z in (5.3, 6.6):
        m.box("Steel", -13.6, 13.6, reach + 0.3, reach + 0.38, z, z + 0.08)


def concourse(m):
    """Open hall between the head building and the buffer stops: glossy floor and branching trusses."""
    v0, v1 = 34.0, DEPTH
    m.box("HallFloor", -HALF, HALF, v0, v1, 0.0, FLOOR, skip="z")
    front_wall(m, "PanelGrey", -HALF, HALF, v0, 0.0, FLOOR)
    # Rooms on both sides of the passage; their backs face the platforms
    for u0, u1 in ((-HALF, -9.0), (9.0, HALF)):
        openings = spread(u0, u1, 4, 4.0, FLOOR + 0.1, FLOOR + 3.4, 3, 2)
        m.wall("PanelWhite", (u1, 62.0), (-1, 0), u1 - u0, FLOOR, 7.4, [(u1 - b, u1 - a, *o) for a, b, *o in openings], frame="SteelWhite", glass="HallGlass")
        m.box("SteelWhite", u0, u1, 62.0, 65.0, 6.9, 7.4)
        m.box("SignBlue", (u0 + u1) / 2 - 3.2, (u0 + u1) / 2 + 3.2, 65.0, 65.1, 6.75, 7.55)
    m.box("PanelWhite", -9.0, 9.0, 61.7, 62.0, 6.0, 7.4)
    for i in range(FOLDS + 1):
        u = -HALF + STEP * i
        for v in (68.0, 79.0):
            m.box("SteelWhite", u - 0.24, u + 0.24, v - 0.24, v + 0.24, FLOOR, 8.2, skip="zZ")
            for du, dv in ((-3.4, 0), (3.4, 0), (0, -3.6), (0, 3.6)):
                if abs(u + du) < HALF:
                    top = EAVE + abs(du) / (STEP / 2) * (PEAK - EAVE) - 0.7
                    m.beam("SteelWhite", (u, v, 8.0), (u + du, v + dv, top), 0.2, 0.22)
    for i in range(8):  # ticket gates
        u = -8.4 + 2.4 * i
        m.box("Steel", u - 0.15, u + 0.15, 70.5, 72.1, FLOOR, FLOOR + 1.0, skip="z")
        m.box("LampGlow", u - 0.1, u + 0.1, 71.9, 72.05, FLOOR + 1.0, FLOOR + 1.1, skip="z")
    m.box("SignBlue", -5.0, 5.0, 74.0, 74.25, 5.4, 6.3)
    m.text("SteelWhite", "SELAMAT DATANG", 0.6, (0.0, 74.22, 5.62), 0.1)
    # Side walls of the hall end where the platforms begin
    for u, wall in ((-HALF, left_wall), (HALF, right_wall)):
        wall(m, "PanelGrey", u, DEPTH - 14.0, DEPTH - 2.0, 0.0, EAVE - 0.5, spread(DEPTH - 13.5, DEPTH - 2.5, 2, 4.4, 2.0, 9.6, 3, 4), **STYLE)


def model(m):
    m.material("PanelGrey", "#b4b9bb", 0.7, 0.1)
    m.material("PanelWhite", "#eceeed", 0.7)
    m.material("SteelWhite", "#e6eaec", 0.45, 0.2)
    m.material("Steel", "#6d777d", 0.45, 0.35)
    m.material("RoofGrey", "#a3abb0", 0.5, 0.3)
    m.material("RoofSeam", "#8c959b", 0.5, 0.3)
    m.material("RoofEdge", "#dfe4e6", 0.5, 0.2)
    m.material("Ceiling", "#d9dcdb", 0.8)
    m.material("GreenGlass", "#3f7f7c", 0.12, 0.35)
    m.material("HallGlass", "#4a6462", 0.15, 0.25)
    m.material("ClearPane", "#b7d6d3", 0.15, 0.1, double_sided=True)
    m.material("RedTile", "#a8492f", 0.82)
    m.material("RedRidge", "#8b3a25", 0.82)
    m.material("HallFloor", "#cfd0cc", 0.22)
    m.material("LampGlow", "#fff6de", 0.5)
    m.material("SignBlue", "#1f4d96", 0.5)
    m.material("StoneGrey", "#8d8e8b", 0.92)
    m.material("Leaves", "#3d7a3a", 0.9)
    m.material("Trunk", "#6b5440", 0.9)
    with m.placed(0.0, DEPTH, "Y"):
        roofs(m)
        front(m)
        concourse(m)
        for u in (-24.0, -21.0, 21.0, 24.0):
            potted_tree(m, "StoneGrey", "Leaves", "Trunk", u, -5.0, 3.0)
        flag_pole(m, "Steel", -8.0, -12.0, 0.0, 13.0, "RedTile", "SteelWhite")


if __name__ == "__main__":
    run_station("soekarno_hatta", model)
