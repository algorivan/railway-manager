"""
CC206 (GE CM20EMP) dual-cab builder.

Shapes follow photographs of the real locomotive: full-width cabs with a raked windshield above a
nose ledge, a narrower hood between them with a walkway on both sides, a taller radiator section
behind the first cab, and a red pilot plate under a dark lamp beam. No operator marks are modelled.

Heights (`z`) are measured from the walkway deck, distances (`d`) from the end of the locomotive.
"""

import math

import bmesh

from components.bogies import add_bogie
from components.couplers import add_coupler_and_hoses
from components.interior import add_loco_cab_interior
from components.mesh_utils import (
    VehicleAssembly,
    apply_box_uv,
    apply_dual_side_uv,
    bevel_box,
    cyl_mesh,
    finalize_mesh,
    is_ultra,
    link_obj,
    tube_mesh,
)
from components.ultra_detail import add_ultra_bogies, apply_painted_uv, domes_mesh, fan_guard
from components.ultra_fittings import add_ultra_bogie_frames
from components.wheelsets import RAIL_TOP_Z

DECK = RAIL_TOP_Z + 1.18
BODY_H = 2.34
CAB_BACK = 2.15
LEDGE = 1.28
BROW = 2.00
CAB_TOP = 2.36
RAKE = 0.25
CORNER = 0.09
HOOD_X = 0.95
HOOD_EAVE = 1.90
WINDSHIELDS = ((-1.22, -0.10), (0.10, 1.22))
WINDSHIELD_Z = (1.38, 1.91)
SIDE_WINDOW_D = (0.88, 1.88)
SIDE_WINDOW_Z = (1.40, 1.90)


def _front(z):
    if z < LEDGE:
        return 0.10
    if z <= BROW:
        return 0.20 + RAKE * (z - LEDGE)
    return 0.38 + (z - BROW) * 1.05


def _half_width(z, half_w):
    if z <= LEDGE:
        return half_w
    if z <= BROW:
        return half_w - 0.10 * (z - LEDGE) / (BROW - LEDGE)
    return half_w - 0.10 - 0.52 * (z - BROW) / (CAB_TOP - BROW)


def _grid(bm, point, a_cuts, b_cuts, holes):
    """Quads between the cut lines, leaving out cells inside a hole `(a0, a1, b0, b1)`."""
    verts = {}

    def vert(i, j):
        if (i, j) not in verts:
            verts[(i, j)] = bm.verts.new(point(i, a_cuts[i], b_cuts[j]))
        return verts[(i, j)]

    for i in range(len(a_cuts) - 1):
        for j in range(len(b_cuts) - 1):
            a, b = (a_cuts[i] + a_cuts[i + 1]) / 2, (b_cuts[j] + b_cuts[j + 1]) / 2
            if any(a0 < a < a1 and b0 < b < b1 for a0, a1, b0, b1 in holes):
                continue
            bm.faces.new((vert(i, j), vert(i + 1, j), vert(i + 1, j + 1), vert(i, j + 1)))


def _orient_outward(bm, center):
    bm.normal_update()
    for face in bm.faces:
        if (face.calc_center_median() - center).dot(face.normal) < 0:
            face.normal_flip()
    bm.normal_update()


def _cab_mesh(name, end, half_l, half_w, mat, open_windows):
    from mathutils import Vector

    bm = bmesh.new()
    wx = [(a, b, *WINDSHIELD_Z) for a, b in WINDSHIELDS] if open_windows else []
    sw = [(*SIDE_WINDOW_D, *SIDE_WINDOW_Z)] if open_windows else []

    def y(d):
        return end * (half_l - d)

    x_cuts = [-9.0] + ([v for pair in WINDSHIELDS for v in pair] if open_windows else []) + [9.0]
    d_cuts = [-9.0] + (list(SIDE_WINDOW_D) if open_windows else []) + [CAB_BACK]
    upper = [LEDGE + 0.001] + (list(WINDSHIELD_Z) if open_windows else []) + [BROW]
    upper_s = [LEDGE + 0.001] + (list(SIDE_WINDOW_Z) if open_windows else []) + [BROW]

    def front(i, x, z):
        hx = _half_width(z, half_w) - CORNER
        return (max(-hx, min(hx, x)), y(_front(z)), z)

    for z_cuts, holes in (([0.0, LEDGE - 0.001], []), (upper, wx)):
        _grid(bm, front, x_cuts, z_cuts, holes)
    for side in (-1.0, 1.0):
        def wall(i, d, z, side=side):
            return (side * _half_width(z, half_w), y(max(d, _front(z) + CORNER)), z)

        for z_cuts, holes in (([0.0, LEDGE - 0.001], []), (upper_s, sw)):
            _grid(bm, wall, d_cuts, z_cuts, holes)
            for z0, z1 in ((z_cuts[0], z_cuts[-1]),):
                bm.faces.new([bm.verts.new(p) for p in (
                    (side * (_half_width(z0, half_w) - CORNER), y(_front(z0)), z0),
                    (side * _half_width(z0, half_w), y(_front(z0) + CORNER), z0),
                    (side * _half_width(z1, half_w), y(_front(z1) + CORNER), z1),
                    (side * (_half_width(z1, half_w) - CORNER), y(_front(z1)), z1),
                )])
    # Ledge under the windshield and the rear wall
    lo, hi = _front(0.0), _front(LEDGE + 0.001)
    hx = half_w - CORNER
    bm.faces.new([bm.verts.new((x, y(d), LEDGE)) for x, d in ((-hx, lo), (hx, lo), (half_w, lo + CORNER), (half_w, hi + CORNER), (hx, hi), (-hx, hi), (-half_w, hi + CORNER), (-half_w, lo + CORNER))])
    back = [(-half_w, 0.0), (half_w, 0.0), (half_w, LEDGE), (_half_width(BROW, half_w), BROW), (-_half_width(BROW, half_w), BROW), (-half_w, LEDGE)]
    bm.faces.new([bm.verts.new((x, y(CAB_BACK), z)) for x, z in back])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0008)
    _orient_outward(bm, Vector((0, y(1.2), 1.0)))
    apply_dual_side_uv(bm, -half_l, half_l, 0.0, BODY_H)
    return finalize_mesh(name, bm, mat, auto_smooth_deg=20.0)


def _loft(name, rings, mat, painted_half_l=None, smooth=35.0):
    """Closed shell through rings of equal length, given as world points around the section."""
    from mathutils import Vector

    bm = bmesh.new()
    loops = [[bm.verts.new(p) for p in ring] for ring in rings]
    n = len(rings[0])
    for a, b in zip(loops, loops[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(loops[0])
    bm.faces.new(loops[-1])
    pts = [Vector(p) for ring in rings for p in ring]
    _orient_outward(bm, sum(pts, Vector()) / len(pts))
    if painted_half_l is not None:
        apply_dual_side_uv(bm, -painted_half_l, painted_half_l, 0.0, BODY_H)
    else:
        apply_box_uv(bm)
    return finalize_mesh(name, bm, mat, auto_smooth_deg=smooth)


def _extrude(name, section, y0, y1, mat, painted_half_l=None):
    return _loft(name, [[(x, y, z) for x, z in section] for y in (y0, y1)], mat, painted_half_l)


def _rounded_rect(w, h, r, steps):
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for k in range(steps + 1):
            a = math.radians(a0 + 90 * k / steps)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


class LocoBuilder:
    """Placing helpers and the parts every diesel locomotive shares; the CC206 body is built on top."""

    LADDER_D = {-1.0: 2.42, 1.0: 2.42}
    AXLES = (-1.26, 0.0, 1.26)
    BEAM_LAMPS = True

    def __init__(self, spec, mats, lod_level):
        self.mats, self.lod = mats, lod_level
        self.half_l = float(spec["lengthMeters"]) / 2.0
        self.half_w = float(spec["widthMeters"]) / 2.0 - 0.02
        self.bogie_y = float(spec["bogiePivotOffsetMeters"])
        self.asm = VehicleAssembly(spec["id"])
        self.count = 0
        self.tube_segs = 10 if is_ultra() else (4 if lod_level == 0 else 3)

    def add(self, bucket, mesh, x=0.0, y=0.0, z=0.0, rot=(0.0, 0.0, 0.0)):
        """Places a mesh at height `z` above the deck."""
        self.count += 1
        link_obj(f"{mesh.name}_{self.count}", mesh, (x, y, DECK + z), rot=rot, static_list=self.asm.bucket(bucket))

    def box(self, bucket, name, size, at, mat, bevel=0.0, rot=(0.0, 0.0, 0.0)):
        self.add(bucket, bevel_box(name, *size, self.mats[mat], bevel if self.lod == 0 else 0.0), *at, rot=rot)

    def cyl(self, bucket, name, r, depth, at, mat, segs, axis="Z", rot=(0.0, 0.0, 0.0), r2=None):
        self.add(bucket, cyl_mesh(name, r, depth, self.mats[mat], segs, axis, r2=r2), *at, rot=rot)

    def tube(self, bucket, name, pts, r, mat, segs=None, closed=False):
        self.add(bucket, tube_mesh(name, pts, r, self.mats[mat], segs or (10 if is_ultra() else 5), closed=closed))

    # ------------------------------------------------------------------ structure

    def structure(self):
        m, half_l, half_w = self.mats, self.half_l, self.half_w
        self.box("underframe", "Deck", (2 * half_w, 2 * half_l - 0.30, 0.24), (0, 0, -0.12), "underframe", 0.02)
        self.box("underframe", "Spine", (1.30, 2 * half_l - 1.6, 0.22), (0, 0, -0.34), "underframe")
        tank = [(-1.24, -0.32), (1.24, -0.32), (1.24, -0.74), (1.04, -0.96), (-1.04, -0.96), (-1.24, -0.74)]
        self.add("underframe", _extrude("FuelTank", tank, -1.95, 1.95, m["underframe"]))
        if self.lod <= 1:
            for side in (-1.0, 1.0):
                self.cyl("underframe", f"AirTank{int(side)}", 0.15, 1.7, (side * 1.20, 0, -0.22), "mech_steel", 24 if is_ultra() else 8, "Y")
        # Hood: taller radiator section behind the first cab, engine hood after it
        hood_end = half_l - CAB_BACK + 0.01
        for name, y0, y1, top in (("Radiator", -hood_end, -2.25, 2.42), ("Engine", -2.25, hood_end, 2.28)):
            side = [(-HOOD_X, 0.0), (HOOD_X, 0.0), (HOOD_X, HOOD_EAVE), (-HOOD_X, HOOD_EAVE)]
            self.add("body", _extrude(f"Hood{name}", side, y0, y1, m["livery"], half_l))
            if name == "Radiator":
                roof = [(HOOD_X + 0.02, HOOD_EAVE), (HOOD_X + 0.02, HOOD_EAVE + 0.10), (0.68, top), (-0.68, top), (-HOOD_X - 0.02, HOOD_EAVE + 0.10), (-HOOD_X - 0.02, HOOD_EAVE)]
            else:
                roof = [(HOOD_X + 0.01, HOOD_EAVE), (0.88, 2.07), (0.72, 2.20), (0.48, top), (-0.48, top), (-0.72, 2.20), (-0.88, 2.07), (-HOOD_X - 0.01, HOOD_EAVE)]
            self.add("roof", _extrude(f"Roof{name}", roof, y0, y1 - (0.02 if name == "Radiator" else 0), m["roof"]))
        fan_segs = 40 if is_ultra() else (14 if self.lod == 0 else 8)
        for i, y in enumerate((-4.75, -3.25)):
            self.cyl("roof", f"Fan{i}", 0.58, 0.10, (0, y, 2.45), "roof", fan_segs)
            if self.lod <= 1:
                self.cyl("roof", f"FanCore{i}", 0.50, 0.12, (0, y, 2.45), "grille", fan_segs)
            if is_ultra():
                fan_guard(f"U206Fan{i}", 0.0, y, DECK + 2.51, 0.54, m, self.asm.bucket("roof"))
        self.box("roof", "Exhaust", (0.62, 0.95, 0.16), (0, 1.35, 2.34), "underframe", 0.03)
        self.box("roof", "BrakeGrid", (1.20, 1.30, 0.10), (0, 4.75, 2.30), "roof", 0.02)
        if self.lod <= 1:
            self.box("roof", "BrakeGridVent", (1.00, 1.10, 0.02), (0, 4.75, 2.36), "grille")
        for side in (-1.0, 1.0):
            # Black radiator screens, vent window, rear equipment grille
            for y0, y1, z0, z1 in ((-5.62, -5.30, 0.28, 1.78), (-5.14, -4.16, 0.28, 1.78), (-4.02, -3.42, 0.28, 1.78), (-3.28, -2.86, 0.62, 1.78), (-1.98, -1.42, 1.28, 1.80), (4.55, 5.45, 1.05, 1.82)):
                self.box("body", "Screen", (0.05, y1 - y0, z1 - z0), (side * HOOD_X, (y0 + y1) / 2, (z0 + z1) / 2), "grille")
            if self.lod == 0:
                self.box("body", "VentHood", (0.16, 0.62, 0.05), (side * (HOOD_X + 0.05), -1.70, 1.84), "livery")

    def cab(self, end):
        m, half_l, half_w = self.mats, self.half_l, self.half_w
        open_windows = self.lod == 0
        tag = "A" if end < 0 else "B"

        def y(d):
            return end * (half_l - d)

        self.add("body", _cab_mesh(f"Cab{tag}", end, half_l, half_w, m["livery"], open_windows))
        rings = []
        for z in (BROW, CAB_TOP):
            hx, f = _half_width(z, half_w), _front(z)
            rings.append([(-hx, y(CAB_BACK), z), (hx, y(CAB_BACK), z), (hx, y(f + CORNER), z), (hx - CORNER, y(f), z), (-hx + CORNER, y(f), z), (-hx, y(f + CORNER), z)])
        self.add("roof", _loft(f"CabRoof{tag}", rings, m["roof"], smooth=20.0))

        # Windshields and side windows; only the detailed cab has a visible interior
        glass = "glass" if open_windows else "glass_opaque"
        tilt = (end * math.atan(RAKE), 0.0, 0.0)
        z_mid = sum(WINDSHIELD_Z) / 2
        steps = 6 if is_ultra() else 2
        win_h = (WINDSHIELD_Z[1] - WINDSHIELD_Z[0]) * math.hypot(1.0, RAKE)
        for x0, x1 in WINDSHIELDS:
            w, x = x1 - x0, (x0 + x1) / 2
            outer = _rounded_rect(w + 0.05, win_h + 0.05, 0.11, steps)
            pane = _loft(f"Windshield{tag}", [[(px, t, pz) for px, pz in outer] for t in (-0.008, 0.008)], m[glass])
            self.add("glass", pane, x, y(_front(z_mid) - 0.004), z_mid, tilt)
            if self.lod <= 1:
                seal = tube_mesh(f"WindshieldSeal{tag}", [(px, end * 0.004, pz) for px, pz in _rounded_rect(w + 0.05, win_h + 0.05, 0.11, max(2, steps))], 0.020, m["mech_steel"], self.tube_segs, closed=True)
                self.add("body", seal, x, y(_front(z_mid)), z_mid, tilt)
        lean = math.atan(0.10 / (BROW - LEDGE))
        d_mid, sz = sum(SIDE_WINDOW_D) / 2, sum(SIDE_WINDOW_Z) / 2
        w, h = SIDE_WINDOW_D[1] - SIDE_WINDOW_D[0], SIDE_WINDOW_Z[1] - SIDE_WINDOW_Z[0]
        for side in (-1.0, 1.0):
            x = side * _half_width(sz, half_w)
            rot = (0.0, -side * lean, 0.0)
            self.box("glass", f"SideGlass{tag}", (0.014, w, h), (x, y(d_mid), sz), glass, rot=rot)
            if self.lod <= 1:
                frame = [(0, w / 2, 0, 0.05, h + 0.09), (0, -w / 2, 0, 0.05, h + 0.09), (0, 0, 0, 0.045, h), (0, 0, h / 2, w + 0.09, 0.05), (0, 0, -h / 2, w + 0.09, 0.05)]
                for _, dy, dz, sy, sz_ in frame:
                    self.box("body", f"SideFrame{tag}", (0.05, sy, sz_), (x - side * math.sin(lean) * dz, y(d_mid) + dy, sz + dz), "mech_steel", 0.008 if is_ultra() else 0.0, rot)
            # Cab door on the rear wall, opening onto the walkway
            door_x = side * (HOOD_X + (half_w - HOOD_X) / 2 + 0.01)
            self.box("doors", f"CabDoor{tag}", (0.42, 0.05, 1.74), (door_x, y(CAB_BACK + 0.012), 0.93), "work_gray", 0.02)
            if self.lod <= 1:
                pane = _loft(f"CabDoorPane{tag}", [[(px, t, pz) for px, pz in _rounded_rect(0.28, 0.62, 0.13, steps)] for t in (-0.008, 0.008)], m["glass_opaque"])
                self.add("doors", pane, door_x, y(CAB_BACK + 0.042), 1.42)

        # Headlight pod between two marker discs
        self.box("roof", f"LampPod{tag}", (0.74, 0.34, 0.27), (0, y(0.50), 2.21), "underframe", 0.03)
        lamp_segs = 32 if is_ultra() else (10 if self.lod == 0 else 6)
        for x in (-0.16, 0.16):
            self.cyl("decals", f"HeadLamp{tag}", 0.105, 0.06, (x, y(0.33), 2.21), "headlight", lamp_segs, "Y")
        if self.lod <= 1:
            for x in (-0.66, 0.66):
                self.cyl("body", f"Disc{tag}", 0.155, 0.035, (x, y(0.36), 2.17), "int_headrest_cream", lamp_segs, "Y")
                self.box("body", f"DiscArm{tag}", (0.30, 0.035, 0.035), (x * 0.76, y(0.40), 2.17), "mech_steel")
        # Corner recesses with their round lamps
        if self.lod == 0:
            for side in (-1.0, 1.0):
                x = side * (half_w - 0.17)
                self.box("body", f"NoseRecess{tag}", (0.30, 0.03, 0.24), (x, y(0.098), 1.06), "work_gray")
                self.cyl("body", f"NoseLamp{tag}", 0.085, 0.10, (x, y(0.06), 1.07), "int_headrest_cream", lamp_segs, "Y", r2=0.075)

    def end_gear(self, end):
        """Lamp beam, pilot plate, plough, coupler and the ladders behind the cab."""
        m, half_l, half_w = self.mats, self.half_l, self.half_w
        key, tag = ("coupler_front", "FrontEnd") if end < 0 else ("coupler_rear", "RearEnd")

        def y(d):
            return end * (half_l - d)

        self.box(key, f"{tag}_Beam", (2 * half_w - 0.10, 0.26, 0.30), (0, y(0.20), -0.14), "underframe", 0.02)
        plate = [(-half_w, -0.02), (-half_w, -0.62), (-half_w + 0.20, -0.74), (-half_w + 0.20, -1.00), (half_w - 0.20, -1.00), (half_w - 0.20, -0.74), (half_w, -0.62), (half_w, -0.02), (half_w - 0.14, -0.02), (half_w - 0.14, -0.29), (-half_w + 0.14, -0.29), (-half_w + 0.14, -0.02)]
        rows = [[(x, y(d), z) for x, z in plate] for d in (0.12, 0.17)]
        self.add(key, _loft(f"{tag}_Pilot", rows, m["pilot_red"]))
        plough = [[(x, y(d), z) for x, d, z in ((-0.86, 0.14, zt), (0.0, dt, zt), (0.86, 0.14, zt), (0.86, 0.18, zt), (0.0, dt + 0.05, zt), (-0.86, 0.18, zt))] for zt, dt in ((-0.70, 0.08), (-1.06, -0.20))]
        self.add(key, _loft(f"{tag}_Plough", plough, m["pilot_red"]))
        add_coupler_and_hoses(tag, end, half_l - 0.02, m, self.asm.bucket(key), lod_level=self.lod)
        if self.lod <= 1 and self.BEAM_LAMPS:
            segs = 32 if is_ultra() else (10 if self.lod == 0 else 6)
            for x in (-1.14, 1.14):
                self.cyl(key, f"{tag}_Lamp", 0.105, 0.06, (x, y(0.055), -0.15), "headlight", segs, "Y")
        if self.lod == 0 and self.BEAM_LAMPS:
            small = 24 if is_ultra() else 7
            colors = ("marker_amber", "marker_green", "marker_red", "marker_green", "marker_red", "marker_red", "marker_green", "marker_amber")
            for x, mat in zip((-0.80, -0.61, -0.42, -0.16, 0.05, 0.36, 0.57, 0.78), colors):
                self.cyl(key, f"{tag}_Marker", 0.062, 0.05, (x, y(0.06), -0.15), mat if is_ultra() or mat == "marker_red" else "headlight", small, "Y")
        # Walkway ladder with its two hand loops
        ladder = self.LADDER_D[end]
        for side in (-1.0, 1.0):
            if self.lod <= 1:
                for d in ((ladder, ladder + 0.70) if ladder > 0.5 else (ladder + 0.62,)):
                    x0, x1 = side * (half_w - 0.05), side * (half_w - 0.05)
                    pts = [(x0, y(d), -0.05), (x0, y(d), 0.96), (x0, y(d + 0.05), 1.03), (x1, y(d + 0.23), 1.03), (x1, y(d + 0.28), 0.96), (x1, y(d + 0.28), -0.05)]
                    self.tube("body", f"{tag}_Loop", pts, 0.021, "int_headrest_cream", self.tube_segs)
                for k in range(3):
                    self.box("underframe", f"{tag}_Rung", (0.24, 0.42, 0.03), (side * (half_w - 0.13), y(ladder + 0.50), -0.32 - 0.24 * k), "mech_steel")
            if self.lod == 0:
                for d in (ladder + 0.28, ladder + 0.72):
                    self.box("underframe", f"{tag}_Stile", (0.22, 0.03, 0.70), (side * (half_w - 0.13), y(d), -0.50), "underframe")

    # ------------------------------------------------------------------ high-poly master

    def hood_door(self, side, x, y0, y1, z0, z1):
        """Seam in the body paint, two latches and two hinges."""
        yc, half = (y0 + y1) / 2, (y1 - y0) / 2 - 0.015
        seam = tube_mesh("USeam", [(x, yc - half, z0), (x, yc + half, z0), (x, yc + half, z1), (x, yc - half, z1)], 0.008, self.mats["livery"], 6, closed=True)
        apply_painted_uv(seam, self.half_l, BODY_H, 0.0)
        self.add("body", seam)
        for z in (z0 + 0.20, z1 - 0.25):
            self.box("body", "ULatch", (0.022, 0.050, 0.110), (x, y1 - 0.08, z), "mech_steel", 0.006)
            self.cyl("body", "ULatchKnob", 0.020, 0.05, (x + side * 0.012, y1 - 0.08, z + 0.02), "mech_steel", 14, "X")
            self.cyl("body", "UHinge", 0.015, 0.12, (x + side * 0.008, y0 + 0.012, z), "mech_steel", 12)

    def louvres(self, side, x, y0, y1, z0, z1):
        """Slanted slats in the body paint."""
        slat = bevel_box("ULouvre", 0.045, y1 - y0, 0.022, self.mats["livery"], 0.006)
        n = max(2, round((z1 - z0) / 0.063))
        for k in range(n):
            mesh = slat.copy()
            mesh.transform(_translation(x, (y0 + y1) / 2, z0 + (z1 - z0) * k / (n - 1)) @ _rotation_y(side * 0.55))
            apply_painted_uv(mesh, self.half_l, BODY_H, 0.0)
            self.add("body", mesh)

    def screen_wires(self, side, x, y0, y1, z0, z1):
        """Steel frame, fine wires and a divider over a radiator screen."""
        xs = side * (x + 0.030)
        self.tube("body", "UScreenRim", [(xs, y0, z0), (xs, y1, z0), (xs, y1, z1), (xs, y0, z1)], 0.020, "mech_steel", 8, closed=True)
        horizontal = z1 - z0 < 0.9
        n = int(((z1 - z0) if horizontal else (y1 - y0)) / 0.055)
        for k in range(1, n):
            if horizontal:
                self.box("body", "UWire", (0.045, y1 - y0, 0.014), (xs, (y0 + y1) / 2, z0 + (z1 - z0) * k / n), "mech_steel", rot=(0, side * 0.6, 0))
            else:
                self.box("body", "UWire", (0.016, 0.012, z1 - z0), (xs, y0 + (y1 - y0) * k / n, (z0 + z1) / 2), "mech_steel")
        if not horizontal:
            self.box("body", "UScreenBar", (0.030, y1 - y0, 0.035), (xs + side * 0.004, (y0 + y1) / 2, (z0 + z1) / 2), "mech_steel", 0.006)

    def ultra_hood(self):
        m = self.mats
        for side in (-1.0, 1.0):
            x = side * (HOOD_X + 0.004)
            # Doors: (from, to, louvred)
            doors = [(-2.20, -1.20, False)]
            doors += [(-1.20 + 0.54 * i, -0.66 + 0.54 * i, False) for i in range(7)]
            doors += [(2.58, 2.86, True), (2.86, 3.52, True), (3.52, 4.18, True), (4.18, 4.46, False), (4.46, 5.02, False), (5.02, 5.58, False)]
            for y0, y1, vented in doors:
                top = 1.00 if y0 > 4.2 else (1.20 if y0 < -1.5 else 1.84)
                self.hood_door(side, x, y0, y1, 0.10, top)
                if vented:
                    self.louvres(side, x, y0 + 0.06, y1 - 0.14, 0.24, top - 0.16)
            for y0, y1, z0, z1 in ((-5.62, -5.30, 0.28, 1.78), (-5.14, -4.16, 0.28, 1.78), (-4.02, -3.42, 0.28, 1.78), (-3.28, -2.86, 0.62, 1.78), (-1.98, -1.42, 1.28, 1.80), (4.55, 5.45, 1.05, 1.82)):
                self.screen_wires(side, HOOD_X, y0, y1, z0, z1)
            # Climbing rungs, eave rail with brackets, bolts
            for z in (0.42, 0.80, 1.18, 1.56):
                for y in (0.96, 1.26):
                    pts = [(x, y - 0.10, z), (x + side * 0.08, y - 0.10, z), (x + side * 0.08, y + 0.10, z), (x, y + 0.10, z)]
                    self.tube("body", "URung", pts, 0.013, "mech_steel", 8)
            for y0, y1 in ((-2.1, -1.3), (-1.1, 0.7), (0.9, 2.5), (2.7, 4.3), (4.5, 5.5)):
                pts = [(x - side * 0.01, y0, 1.955), (x + side * 0.05, y0 + 0.03, 1.955), (x + side * 0.05, y1 - 0.03, 1.955), (x - side * 0.01, y1, 1.955)]
                self.tube("roof", "UEaveRail", pts, 0.016, "int_headrest_cream", 8)
            bolts = [(x, -5.70 + 0.16 * k, 1.87) for k in range(72)]
            self.add("body", domes_mesh("UEaveBolts", bolts, 0.010, 0.008, (side, 0, 0), m["mech_steel"], 6))
            sill = [(side * (self.half_w + 0.001), -5.6 + 0.20 * k, -0.12) for k in range(57)]
            self.add("underframe", domes_mesh("USillBolts", sill, 0.014, 0.012, (side, 0, 0), m["mech_steel"], 6))
            for k in range(3):
                pts = [(side * (1.26 + 0.055 * k), -2.35, -0.28 - 0.03 * k), (side * (1.26 + 0.055 * k), 2.35, -0.28 - 0.03 * k)]
                self.tube("underframe", "UPipe", pts, 0.020, "mech_steel")
            # Tank: straps, gauge, filler, seam bolts
            for y in (-1.6, -0.8, 0.0, 0.8, 1.6):
                self.box("underframe", "UTankRib", (0.03, 0.06, 0.40), (side * 1.245, y, -0.53), "mech_steel", 0.006)
            self.cyl("underframe", "UFiller", 0.08, 0.10, (side * 1.27, -1.2, -0.42), "mech_steel", 24, "X")
            self.cyl("underframe", "UGauge", 0.055, 0.03, (side * 1.26, 1.2, -0.50), "int_headrest_cream", 24, "X")
            seam = [(side * 1.241, -1.85 + 0.185 * k, z) for k in range(21) for z in (-0.37, -0.70)]
            self.add("underframe", domes_mesh("UTankBolts", seam, 0.012, 0.010, (side, 0, 0), m["mech_steel"], 6))
        # Roof: section bands, clamps, lifting eyes, exhaust lip
        for y in (-1.3, -0.1, 1.95, 2.9, 3.85):
            pts = [(HOOD_X + 0.012, y, HOOD_EAVE), (0.885, y, 2.075), (0.722, y, 2.207), (0.482, y, 2.287), (-0.482, y, 2.287), (-0.722, y, 2.207), (-0.885, y, 2.075), (-HOOD_X - 0.012, y, HOOD_EAVE)]
            self.tube("roof", "URoofBand", pts, 0.018, "roof", 8)
        for y in (-1.7, -0.9, -0.4, 0.4, 2.2, 2.6, 3.3, 3.7):
            for x in (-0.30, 0.30):
                pts = [(x, y - 0.06, 2.28), (x, y - 0.05, 2.37), (x, y + 0.05, 2.37), (x, y + 0.06, 2.28)]
                self.tube("roof", "URoofEye", pts, 0.014, "mech_steel", 8)
        self.tube("roof", "UExhaustLip", [(x, 1.35 + y, 2.425) for x, y in _rounded_rect(0.46, 0.78, 0.08, 5)], 0.022, "mech_steel", 8, closed=True)
        for k in range(20):
            self.box("roof", "UGridSlat", (0.94, 0.012, 0.035), (0, 4.26 + 0.052 * k, 2.385), "mech_steel")

    def ultra_cab(self, end):
        m, half_l, half_w = self.mats, self.half_l, self.half_w

        def y(d):
            return end * (half_l - d)

        for x in (-0.16, 0.16):
            self._ring("roof", x, y(0.295), 2.21, 0.112, 0.018)
        for x in (-0.66, 0.66):
            self._ring("body", x, y(0.345), 2.17, 0.155, 0.010)
        # Wipers hang from the brow
        for x in (-0.62, 0.62):
            top = (x * 0.92, y(_front(1.97) - 0.03), 1.97)
            pts = [top, (x * 0.80, y(_front(1.72) - 0.055), 1.72)]
            self.tube("body", "UWiperArm", pts, 0.011, "rubber", 8)
            blade = [(x * 0.80 - 0.05, y(_front(1.86) - 0.045), 1.86), (x * 0.80 + 0.05, y(_front(1.46) - 0.045), 1.46)]
            self.tube("body", "UWiperBlade", blade, 0.013, "rubber", 6)
            self.cyl("body", "UWiperHub", 0.030, 0.05, (top[0], y(_front(1.97) - 0.01), 1.97), "mech_steel", 16, "Y")
            # Grab iron on the ledge
            pts = [(x - 0.22, y(0.17), LEDGE), (x - 0.22, y(0.15), LEDGE + 0.07), (x + 0.22, y(0.15), LEDGE + 0.07), (x + 0.22, y(0.17), LEDGE)]
            self.tube("body", "ULedgeGrab", pts, 0.014, "int_headrest_cream")
        # Nose: double equipment door, hinges, latch, grab irons and tool lockers
        for x0, x1, z0, z1 in ((-0.42, 0.0, 0.42, 1.02), (0.0, 0.42, 0.42, 1.02), (-1.34, -0.74, 0.10, 0.36), (0.74, 1.34, 0.10, 0.36), (-0.70, 0.70, 0.10, 1.14)):
            pts = [(x, y(0.098), z) for x, z in ((x0 + 0.006, z0), (x1 - 0.006, z0), (x1 - 0.006, z1), (x0 + 0.006, z1))]
            seam = tube_mesh("UNoseSeam", pts, 0.007, m["livery"], 6, closed=True)
            apply_dual_side_uv_mesh(seam, half_l)
            self.add("body", seam)
        for x, z in ((-0.42, 0.55), (-0.42, 0.90), (0.42, 0.55), (0.42, 0.90), (-1.30, 0.23), (1.30, 0.23), (-0.78, 0.23), (0.78, 0.23)):
            self.cyl("body", "UNoseHinge", 0.015, 0.11, (x, y(0.09), z), "mech_steel", 12)
        self.cyl("body", "UNoseLatch", 0.050, 0.03, (0, y(0.085), 0.92), "mech_steel", 24, "Y")
        self.box("body", "UNoseLatchBar", (0.025, 0.04, 0.12), (0, y(0.07), 0.90), "mech_steel", 0.006)
        for x in (-0.60, 0.60):
            pts = [(x, y(0.10), 0.46), (x, y(0.03), 0.48), (x, y(0.03), 0.98), (x, y(0.10), 1.00)]
            self.tube("body", "UNoseGrab", pts, 0.017, "int_headrest_cream")
        for side in (-1.0, 1.0):
            x = side * (half_w - 0.17)
            self._ring("body", x, y(0.012), 1.07, 0.078, 0.008)
            # Rain gutter, wind deflector, window rail and cab side bolts
            pts = [(side * (_half_width(BROW, half_w) + 0.012), y(0.50), BROW), (side * (_half_width(BROW, half_w) + 0.012), y(CAB_BACK), BROW)]
            self.tube("body", "UGutter", pts, 0.017, "roof", 8)
            xd = side * (_half_width(1.65, half_w) + 0.12)
            self.box("glass", "UDeflector", (0.20, 0.012, 0.50), (xd, y(0.84), 1.65), "glass", rot=(0, 0, side * end * 0.45))
            for z in (1.42, 1.88):
                pts = [(side * _half_width(z, half_w), y(0.86), z), (side * (_half_width(z, half_w) + 0.20), y(0.80), z)]
                self.tube("body", "UDeflectorArm", pts, 0.010, "mech_steel", 8)
            pts = [(side * (half_w - 0.02), y(1.92), 1.33), (side * (half_w + 0.03), y(1.90), 1.33), (side * (half_w + 0.03), y(0.86), 1.33), (side * (half_w - 0.02), y(0.84), 1.33)]
            self.tube("body", "UArmRail", pts, 0.013, "int_headrest_cream", 8)
            bolts = [(side * (half_w + 0.001), y(d), z) for d in (0.24, 2.08) for z in [0.12 + 0.15 * k for k in range(8)]]
            bolts += [(side * (half_w + 0.001), y(0.24 + 0.153 * k), 0.06) for k in range(13)]
            self.add("body", domes_mesh("UCabBolts", bolts, 0.011, 0.009, (side, 0, 0), m["mech_steel"], 6))
            door_x = side * (HOOD_X + (half_w - HOOD_X) / 2 + 0.01)
            self.tube("doors", "UDoorSeal", [(door_x + px, y(CAB_BACK + 0.045), 1.42 + pz) for px, pz in _rounded_rect(0.30, 0.64, 0.14, 6)], 0.014, "rubber", 8, closed=True)
            self.tube("doors", "UDoorSeam", [(door_x + px, y(CAB_BACK + 0.036), 0.93 + pz) for px, pz in _rounded_rect(0.43, 1.75, 0.06, 4)], 0.012, "rubber", 8, closed=True)
            self.box("doors", "UDoorLever", (0.14, 0.035, 0.030), (door_x - side * 0.10, y(CAB_BACK + 0.06), 0.92), "mech_steel", 0.008)
        # Three-trumpet horn cluster, antenna and roof hatch
        for k, (x, length) in enumerate(((-0.13, 0.40), (0.0, 0.48), (0.13, 0.34))):
            self.cyl("roof", f"UHorn{k}", 0.075, length, (x, y(1.45 - length / 2 + 0.2), CAB_TOP + 0.14), "mech_steel", 24, "Y", rot=(0, 0, math.pi if end < 0 else 0), r2=0.022)
        self.box("roof", "UHornBase", (0.40, 0.08, 0.10), (0, y(1.50), CAB_TOP + 0.05), "mech_steel", 0.015)
        self.box("roof", "URoofHatch", (0.62, 0.42, 0.05), (0.0, y(1.88), CAB_TOP + 0.02), "roof", 0.015)
        self.tube("roof", "UAntenna", [(0.55, y(1.7), CAB_TOP), (0.55, y(1.7), CAB_TOP + 0.36)], 0.009, "rubber", 8)

    def _ring(self, bucket, x, y, z, r, thick, mat="mech_steel"):
        """Bezel around a lamp that faces along the track."""
        pts = [(x + r * math.cos(a), y, z + r * math.sin(a)) for a in (2 * math.pi * k / 32 for k in range(32))]
        self.tube(bucket, "UBezel", pts, thick, mat, 8, closed=True)

    def ultra_pilot(self, end):
        m, half_l, half_w = self.mats, self.half_l, self.half_w
        key = "coupler_front" if end < 0 else "coupler_rear"

        def y(d):
            return end * (half_l - d)

        # Lamp beam: square lamp boxes, chrome rings, marker bezels
        for x in (-1.14, 1.14) if self.BEAM_LAMPS else ():
            self._ring(key, x, y(0.02), -0.15, 0.108, 0.014)
            self.box(key, "ULampBox", (0.30, 0.03, 0.27), (x, y(0.065), -0.15), "underframe", 0.012)
            for dx in (-0.12, 0.12):
                for dz in (-0.105, 0.105):
                    self.add(key, domes_mesh("ULampBolt", [(x + dx, y(0.048), -0.15 + dz)], 0.012, 0.010, (0, end, 0), m["mech_steel"], 8))
        for x in (-0.80, -0.61, -0.42, -0.16, 0.05, 0.36, 0.57, 0.78) if self.BEAM_LAMPS else ():
            self._ring(key, x, y(0.032), -0.15, 0.066, 0.011, "int_headrest_cream")
        # Cut lever along the pilot, hoses, safety chains
        lever = [(-1.30, y(0.06), -0.62), (-1.30, y(0.05), -0.38), (-0.24, y(0.05), -0.36), (-0.18, y(0.02), -0.44), (0.18, y(0.02), -0.44), (0.24, y(0.05), -0.36), (1.30, y(0.05), -0.38), (1.30, y(0.06), -0.62)]
        self.tube(key, "UCutLever", lever, 0.016, "pilot_red")
        hoses = ((-0.86, -0.42, -0.34), (-0.46, -0.10, -0.24), (-0.36, 0.02, -0.20), (0.36, 0.05, -0.20), (0.46, 0.16, -0.24), (0.86, 0.44, -0.34))
        for x0, x1, reach in hoses:
            pts = []
            for q in range(17):
                t = q / 16
                pts.append((x0 + (x1 - x0) * t ** 1.8, y(0.10 + reach * math.sin(math.pi * min(1.0, t * 0.80))), -0.46 - 0.46 * math.sin(math.pi / 2 * t ** 0.8)))
            self.tube(key, "UHose", pts, 0.024, "rubber", 12)
            self.box(key, "UHoseValve", (0.09, 0.09, 0.10), (x0, y(0.09), -0.43), "pilot_red", 0.015)
            self.cyl(key, "UHoseCuff", 0.031, 0.05, pts[2], "mech_steel", 16)
            self.box(key, "UGladhand", (0.11, 0.055, 0.075), pts[-1], "mech_steel", 0.015)
        for x in (-0.62, 0.62):
            for k in range(8):
                self.add(key, _chain_link(m["mech_steel"]), x, y(0.02), -0.45 - 0.075 * k, (0, 0, 0 if k % 2 else math.pi / 2))
        self.box(key, "UKnuckle", (0.30, 0.22, 0.32), (0, y(-0.20), -0.40), "mech_steel", 0.05)
        for side in (-1.0, 1.0):
            for d in (self.LADDER_D[end] + 0.30, self.LADDER_D[end] + 0.70):
                for z in (-0.30, -0.54, -0.78):
                    self.add("underframe", domes_mesh("UStepBolt", [(side * (half_w - 0.018), y(d), z)], 0.013, 0.010, (side, 0, 0), m["mech_steel"], 8))

    def ultra_bogies(self):
        """Brake cylinders with rods, dampers and hangers on the outside of both bogies."""
        axles = self.AXLES
        reach = max(axles) + 0.36
        cylinders = ((-reach, 1), (-0.30, -1), (reach, -1)) if len(axles) == 3 else ((-reach, 1), (reach, -1))
        add_ultra_bogies(self.asm, self.bogie_y, self.mats, axles)
        add_ultra_bogie_frames(self.asm, self.bogie_y, self.mats, axles, is_loco=True)
        z_ax = RAIL_TOP_Z + 0.43 - DECK
        for key, y0 in (("bogie_front", -self.bogie_y), ("bogie_rear", self.bogie_y)):
            for side in (-1.0, 1.0):
                x = side * 1.22
                for y, way in cylinders:
                    self.cyl(key, "UBrakeCyl", 0.115, 0.30, (x, y0 + y, z_ax + 0.36), "underframe", 28, "Y")
                    for k in (-0.15, 0.15):
                        self.cyl(key, "UBrakeFlange", 0.130, 0.025, (x, y0 + y + k, z_ax + 0.36), "mech_steel", 28, "Y")
                    pts = [(x, y0 + y + way * 0.15, z_ax + 0.36), (x, y0 + y + way * 0.42, z_ax + 0.36)]
                    self.tube(key, "UBrakeRod", pts, 0.022, "mech_steel")
                    pts = [(x, y0 + y + way * 0.42, z_ax + 0.42), (x - side * 0.02, y0 + y + way * 0.36, z_ax - 0.04)]
                    self.tube(key, "UBrakeHanger", pts, 0.028, "underframe", 8)
                    self.box(key, "UBrakeShoe", (0.10, 0.07, 0.30), (side * 0.56, y0 + y + way * 0.30, z_ax), "mech_steel", 0.02)
                pts = [(x + side * 0.03, y0 - reach - 0.13, z_ax + 0.50), (x + side * 0.03, y0 - 0.4, z_ax + 0.52), (x + side * 0.03, y0 + 0.4, z_ax + 0.52), (x + side * 0.03, y0 + reach + 0.13, z_ax + 0.50)]
                self.tube(key, "UBogiePipe", pts, 0.015, "mech_steel", 8)

    def build(self):
        m = self.mats
        self.structure()
        self.asm.set_bogie_pivots(self.bogie_y)
        for sign, name, key in ((-1.0, "FrontBogie", "bogie_front"), (1.0, "RearBogie", "bogie_rear")):
            add_bogie(name, sign * self.bogie_y, "loco_cc_ge", m, self.asm.bucket(key), lod_level=self.lod)
            self.cab(sign)
            self.end_gear(sign)
            if is_ultra():
                self.ultra_cab(sign)
                self.ultra_pilot(sign)
        cabs = [-(self.half_l - 1.18), self.half_l - 1.18]
        add_loco_cab_interior(cabs, DECK, m, self.asm.bucket("interior"), lod_level=self.lod)
        if is_ultra():
            self.ultra_hood()
            self.ultra_bogies()


def _translation(x, y, z):
    from mathutils import Matrix

    return Matrix.Translation((x, y, z))


def _rotation_y(angle):
    from mathutils import Matrix

    return Matrix.Rotation(angle, 4, "Y")


def _chain_link(mat):
    pts = [(px, 0.0, pz) for px, pz in _rounded_rect(0.066, 0.115, 0.032, 4)]
    return tube_mesh("UChainLink", pts, 0.012, mat, 8, closed=True)


def apply_dual_side_uv_mesh(mesh, half_l):
    bm = bmesh.new()
    bm.from_mesh(mesh)
    # Parts on the nose sample the plain body paint of the atlas gutter
    layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            loop[layer].uv = (0.02 + co.x * 0.004 + co.y * 0.001, 0.50 + co.z * 0.002)
    bm.to_mesh(mesh)
    bm.free()
