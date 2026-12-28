"""
CC201, CC203, CC205, BB303 and BB304 builders.

Shapes follow photographs of the real locomotives: one cab at the front end and an engine hood
behind it (CC201, CC203, CC205, BB303), or a full-width body with a cab at each end (BB304).
No operator marks are modelled.

Heights (`z`) are measured from the deck, distances (`d`) from the front end of the locomotive,
widths (`x`) from its centre line.
"""

import math

import bmesh

from components.bogies import add_bogie
from components.interior import add_loco_cab_interior
from components.mesh_utils import apply_dual_side_uv, finalize_mesh, is_ultra, tube_mesh
from components.ultra_detail import domes_mesh, fan_guard
from vehicles.loco_cc206 import BODY_H, DECK, LocoBuilder, _extrude, _grid, _loft, _orient_outward, _rounded_rect, apply_dual_side_uv_mesh

CORNER = 0.09

# front: (z, d) of the cab face; width: (z, half width) of cab; windows are (x0, x1, z0, z1) or (d0, d1, z0, z1)
SHAPES = {
    "CC201": {
        "front": ((0.0, 1.62), (2.46, 1.62)),
        "width": ((0.0, 1.45), (1.95, 1.45), (2.46, 0.74)),
        "back": 3.72,
        "seat": 2.62,
        "nose": ((0.0, 0.82, 0.52), (1.30, 0.82, 0.52), (1.42, 0.79, 0.56), (1.47, 0.70, 0.68)),
        "windshields": ((0.05, 0.64, 1.56, 2.03), (0.92, 1.32, 1.02, 1.90)),
        "side_windows": ((1.86, 2.32, 1.28, 1.88), (2.38, 2.96, 1.28, 1.88), (3.02, 3.48, 1.28, 1.88)),
        "lamps": (1.62, 2.24),
        "discs": 0.60,
        "hood": ((3.72, 13.72, 0.96, 1.93, ((0.88, 2.08), (0.70, 2.21), (0.45, 2.29))),),
        "tank": 1.95,
        "louvres": ((4.02, 4.46, 0.14, 1.82), (5.86, 6.30, 0.14, 1.82), (4.80, 5.16, 0.14, 0.72), (5.34, 5.62, 0.14, 0.60)),
        "screens": ((4.72, 5.62, 1.32, 1.84), (9.70, 10.12, 1.10, 1.66), (10.95, 11.45, 0.26, 1.22), (11.62, 13.25, 0.26, 1.40)),
        "grids": ((11.10, 13.30, 0.62),),
        "fans": (),
        "exhaust": 8.1,
        "ladders": (0.16, 0.16),
        "loops": True,
        "rungs": 7.9,
    },
    "CC203": {
        "front": ((0.0, 0.10), (1.10, 0.10), (2.16, 1.45)),
        "width": ((0.0, 1.45), (1.10, 1.45), (2.16, 1.30)),
        "roof": ((2.16, 1.45, 1.30), (2.38, 1.75, 0.92), (2.43, 1.95, 0.70)),
        "back": 3.30,
        "seat": 1.90,
        "windshields": ((0.07, 1.14, 1.36, 2.02),),
        "side_windows": ((0.80, 1.86, 1.42, 1.96, 1.05), (1.92, 2.42, 1.42, 1.96), (2.48, 3.02, 1.42, 1.96)),
        "lamps": (1.50, 2.28),
        "discs": 0.72,
        "nose_lamps": True,
        "hood": ((3.30, 14.72, 1.02, 1.95, ((0.93, 2.10), (0.74, 2.24), (0.48, 2.32))),),
        "tank": 2.05,
        "louvres": ((3.62, 4.04, 0.14, 1.84), (5.46, 5.92, 0.14, 1.84), (4.48, 4.80, 0.14, 0.78), (6.06, 6.28, 0.14, 0.62)),
        "screens": ((4.44, 5.18, 1.30, 1.86), (10.30, 10.76, 0.98, 1.46), (11.62, 12.02, 0.12, 0.60), (12.40, 14.10, 0.12, 0.60)),
        "grids": ((12.00, 14.30, 0.64),),
        "fans": (),
        "exhaust": 8.6,
        "ladders": (3.44, 0.16),
        "loops": False,
        "rungs": 8.3,
    },
    "CC205": {
        "front": ((0.0, 0.74), (2.50, 0.74)),
        "width": ((0.0, 1.46), (1.86, 1.46), (2.50, 0.80)),
        "back": 3.00,
        "seat": 1.72,
        "nose": ((0.0, 0.94, 0.24), (1.42, 0.94, 0.24), (1.50, 0.91, 0.29)),
        "windshields": ((0.05, 0.72, 1.58, 2.08), (1.00, 1.34, 1.14, 1.80)),
        "side_windows": ((1.22, 1.78, 1.16, 1.78), (1.84, 2.40, 1.16, 1.78)),
        "lamps": (0.74, 2.27),
        "visor": True,
        "hood": (
            (3.00, 13.70, 1.02, 1.84, ((0.62, 2.40),)),
            (13.70, 18.32, 1.14, 1.98, ((0.72, 2.40),)),
        ),
        "tank": 2.70,
        "louvres": ((3.30, 3.86, 0.40, 1.70),),
        "screens": ((14.10, 15.10, 1.00, 1.84), (15.26, 16.26, 1.00, 1.84), (12.70, 13.40, 1.10, 1.72)),
        "grids": (),
        "blocks": ((6.30, 8.10, 1.10, 0.16), (9.40, 11.20, 1.30, 0.22)),
        "fans": ((15.10, 0.66), (16.75, 0.66)),
        "exhaust": 8.75,
        "ladders": (0.16, 0.16),
        "loops": True,
        "rungs": 12.2,
    },
    "BB303": {
        "front": ((0.0, 0.86), (1.26, 0.86), (2.02, 1.00), (2.52, 1.24)),
        "width": ((0.0, 1.36), (2.02, 1.36), (2.52, 0.80)),
        "back": 3.05,
        "seat": 1.92,
        "nose": ((0.0, 0.98, 0.22), (1.18, 0.98, 0.22), (1.23, 0.96, 0.25)),
        "windshields": ((0.05, 1.20, 1.34, 1.96), (1.05, 1.24, 0.56, 1.02)),
        "side_windows": ((1.22, 2.02, 1.30, 1.92),),
        "side_door": (2.22, 2.80, 1.92),
        "lamps": (1.10, 2.28),
        "hood": ((3.05, 12.10, 1.30, 1.90, ((1.05, 2.06), (0.60, 2.16))),),
        "tank": 1.50,
        "louvres": ((3.90, 4.70, 1.40, 1.80), (3.20, 3.80, 0.10, 0.38), (3.90, 4.70, 0.10, 0.38), (8.10, 8.80, 0.10, 0.38), (8.90, 9.60, 0.10, 0.38)),
        "screens": ((4.95, 5.90, 0.14, 1.78), (9.90, 11.50, 0.34, 1.70)),
        "grids": (),
        "fans": ((10.70, 0.62),),
        "stacks": 7.4,
        "ladders": (0.16, 0.16),
        "loops": True,
        "bars": True,
    },
    "BB304": {
        "front": ((0.0, 0.14), (0.95, 0.14), (2.02, 0.40), (2.26, 0.50), (2.42, 0.62)),
        "width": ((0.0, 1.41), (2.02, 1.41), (2.26, 1.02), (2.42, 0.42)),
        "back": 2.00,
        "seat": 1.36,
        "dual": True,
        "windshields": ((0.17, 1.18, 1.32, 1.93),),
        "side_windows": ((0.60, 1.16, 1.32, 1.90),),
        "side_door": (1.28, 1.80, 1.92),
        "stacked_lamps": True,
        "hood": ((2.00, 11.40, 1.41, 2.02, ((1.02, 2.26), (0.42, 2.42))),),
        "tank": 1.70,
        "louvres": ((9.62, 10.22, 1.16, 1.86), (9.62, 10.22, 0.24, 0.94)),
        "screens": tuple((d, d + 0.56, z, z + 0.72) for d in (2.20, 2.86, 3.52) for z in (0.20, 1.16)) + ((4.86, 5.46, 1.16, 1.88),),
        "windows": ((4.26, 4.70, 1.18, 1.86), (6.30, 6.86, 1.22, 1.84), (8.40, 8.96, 1.22, 1.84)),
        "grids": ((2.60, 4.40, 0.55),),
        "fans": ((3.50, 0.56),),
        "exhaust": 6.9,
        "ladders": (1.10, 1.10),
        "loops": False,
        "bars": True,
    },
}


def _along(points, z):
    """Linear interpolation in a list of (z, value)."""
    if z <= points[0][0]:
        return points[0][1]
    for (z0, v0), (z1, v1) in zip(points, points[1:]):
        if z <= z1:
            return v0 + (v1 - v0) * (z - z0) / (z1 - z0)
    return points[-1][1]


class HoodLocoBuilder(LocoBuilder):
    def __init__(self, spec, mats, lod_level):
        super().__init__(spec, mats, lod_level)
        self.shape = SHAPES[spec["id"]]
        self.AXLES = {"loco_cc_ge": (-1.26, 0.0, 1.26), "loco_cc_emd": (-1.32, 0.0, 1.32)}.get(spec["bogieStyle"], (-0.82, 0.82))
        self.bogie_style = spec["bogieStyle"]
        self.LADDER_D = dict(zip((-1.0, 1.0), self.shape["ladders"]))
        self.BEAM_LAMPS = not self.shape.get("bars")
        self.cab_ends = (-1.0, 1.0) if self.shape.get("dual") else (-1.0,)

    def y(self, d, end=-1.0):
        return end * (self.half_l - d)

    def front(self, z):
        return _along(self.shape["front"], z)

    def width(self, z):
        return _along(self.shape["width"], z)

    # ------------------------------------------------------------------ cab

    def _cab_shell(self, end, open_windows):
        from mathutils import Vector

        shape, bm = self.shape, bmesh.new()
        top = shape["front"][-1][0]
        breaks = {z for z, _ in shape["front"]} | {z for z, _ in shape["width"] if z <= top}
        shields = [(s * a, s * b, z0, z1) for a, b, z0, z1 in shape["windshields"] for s in (1.0, -1.0)] if open_windows else []
        shields = [(min(a, b), max(a, b), z0, z1) for a, b, z0, z1 in shields]
        sides = [(w + (0.0,))[:5] for w in shape["side_windows"]] if open_windows else []
        back = shape["back"]

        def face(i, x, z):
            hx = self.width(z) - CORNER
            return (max(-hx, min(hx, x)), self.y(self.front(z), end), z)

        x_cuts = sorted({-9.0, 9.0} | {v for w in shields for v in w[:2]})
        z_cuts = sorted(breaks | {v for w in shields for v in w[2:]})
        _grid(bm, face, x_cuts, z_cuts, shields)
        # A window may have a leading edge that leans back with the windshield
        lean = {w[0]: w for w in sides if w[4]}
        d_cuts = sorted({-9.0, back} | {v for w in sides for v in w[:2]})
        z_side = sorted(breaks | {v for w in sides for v in w[2:4]})
        for side in (-1.0, 1.0):
            def wall(i, d, z, side=side):
                if d in lean:
                    w = lean[d]
                    d = d + w[4] * (max(w[2], min(w[3], z)) - w[2])
                return (side * self.width(z), self.y(min(back, max(d, self.front(z) + CORNER)), end), z)

            _grid(bm, wall, d_cuts, z_side, [w[:4] for w in sides])
            zs = sorted(breaks)
            for z0, z1 in zip(zs, zs[1:]):
                bm.faces.new([bm.verts.new(p) for p in (
                    (side * (self.width(z0) - CORNER), self.y(self.front(z0), end), z0),
                    (side * self.width(z0), self.y(self.front(z0) + CORNER, end), z0),
                    (side * self.width(z1), self.y(self.front(z1) + CORNER, end), z1),
                    (side * (self.width(z1) - CORNER), self.y(self.front(z1), end), z1),
                )])
        profile = [(self.width(z), z) for z in sorted(breaks)]
        bm.faces.new([bm.verts.new((x, self.y(back, end), z)) for x, z in profile + [(-x, z) for x, z in reversed(profile)]])
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0008)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=0.0008)
        _orient_outward(bm, Vector((0, self.y((self.front(0.0) + back) / 2, end), 1.0)))
        apply_dual_side_uv(bm, -self.half_l, self.half_l, 0.0, BODY_H)
        return finalize_mesh(f"Cab{self._tag(end)}", bm, self.mats["livery"], auto_smooth_deg=20.0)

    @staticmethod
    def _tag(end):
        return "A" if end < 0 else "B"

    def _window(self, name, surface, rect, outward, glass, bucket="glass", trim=True):
        """Rounded pane on a curved or leaning wall; `surface(a, b)` gives the point.

        The thin metal trim is kept in LOD1 when `trim` is True, in LOD0 when False, only in ultra when None.
        """
        a0, a1, b0, b1 = rect
        steps = 6 if is_ultra() else (2 if self.lod == 0 and trim else 1)
        ring = [(px + (a0 + a1) / 2, pz + (b0 + b1) / 2) for px, pz in _rounded_rect(a1 - a0 + 0.03, b1 - b0 + 0.03, min(0.07, (a1 - a0) * 0.3), steps)]
        points = [surface(a, b) for a, b in ring]
        rows = [[tuple(p[i] + outward[i] * t for i in range(3)) for p in points] for t in (-0.006, 0.010)]
        self.add(bucket, _loft(f"{name}Pane", rows, self.mats[glass]))
        if is_ultra() or (self.lod == 0 and trim is not None) or (self.lod == 1 and trim):
            rim = [tuple(p[i] + outward[i] * 0.006 for i in range(3)) for p in points]
            self.add("body", tube_mesh(f"{name}Trim", rim, 0.018, self.mats["mech_steel"], self.tube_segs, closed=True))

    def cab(self, end):
        shape, mats = self.shape, self.mats
        open_windows = self.lod == 0
        glass = "glass" if open_windows else "glass_opaque"
        tag, back = self._tag(end), shape["back"]
        self.add("body", self._cab_shell(end, open_windows))
        top = shape["front"][-1][0]
        if "roof" in shape:
            rings = []
            for z, d, hx in shape["roof"]:
                rings.append([(-hx, self.y(back, end), z), (hx, self.y(back, end), z), (hx, self.y(d + CORNER, end), z), (hx - CORNER, self.y(d, end), z), (-hx + CORNER, self.y(d, end), z), (-hx, self.y(d + CORNER, end), z)])
            self.add("roof", _loft(f"CabRoof{tag}", rings, mats["roof"], smooth=20.0))
        else:
            # Thin roof skin over the painted gable
            zs = [z for z, _ in shape["width"] if z >= 1.86]
            outer = [(self.width(z) + (0.016 if z < top else 0.0), z + 0.012) for z in zs]
            outer[0] = (outer[0][0], zs[0] - 0.01)
            section = outer + [(-x, z) for x, z in reversed(outer)]
            rows = [[(x, self.y(max(self.front(z) + 0.10, d), end), z) for x, z in section] for d in (0.0, back + 0.03)]
            self.add("roof", _loft(f"CabRoof{tag}", rows, mats["roof"], smooth=20.0))

        slope = 0.0
        for a, b, z0, z1 in shape["windshields"]:
            slope = (self.front(z1) - self.front(z0)) / (z1 - z0)
            norm = math.hypot(1.0, slope)
            for s in (-1.0, 1.0):
                x0, x1 = min(s * a, s * b), max(s * a, s * b)
                self._window(f"Shield{tag}", lambda x, z: (x, self.y(self.front(z), end), z), (x0, x1, z0, z1), (0.0, end / norm, slope / norm), glass)
        for window in shape["side_windows"]:
            d0, d1, z0, z1, lean = (window + (0.0,))[:5]
            for side in (-1.0, 1.0):
                def surface(d, z, side=side):
                    t = max(0.0, min(1.0, (d1 - d) / (d1 - d0)))
                    return (side * self.width(z), self.y(d + lean * (z - z0) * t, end), z)

                self._window(f"SideWindow{tag}", surface, (d0, d1, z0, z1), (side, 0.0, 0.0), glass, trim=False)
        if "nose" in shape:
            wall = self.front(0.0) + 0.02
            rows = []
            for z, hx, d in shape["nose"]:
                r = 0.10
                arc = [(hx - r + r * math.cos(a), d + r - r * math.sin(a)) for a in (math.pi / 2 * k / 3 for k in range(4))]
                ring = [(hx, wall)] + arc
                rows.append([(x, self.y(dd, end), z) for x, dd in ring] + [(-x, self.y(dd, end), z) for x, dd in reversed(ring)])
            self.add("body", _loft(f"Nose{tag}", rows, mats["livery"], self.half_l))

        self._lamps(end)
        if "side_door" in shape:
            d0, d1, z1 = shape["side_door"]
            for side in (-1.0, 1.0):
                rect = (d0 + 0.10, d1 - 0.10, 1.10, z1 - 0.12)
                self._window(f"DoorWindow{tag}", lambda d, z, side=side: (side * self.width(z), self.y(d, end), z), rect, (side, 0.0, 0.0), "glass_opaque", "doors", None)
                if self.lod <= 1:
                    for d in (d0 - 0.07, d1 + 0.07):
                        pts = [(side * 1.36, self.y(d, end), 0.02), (side * 1.45, self.y(d, end), 0.06), (side * 1.45, self.y(d, end), 1.50), (side * 1.36, self.y(d, end), 1.54)]
                        self.tube("body", "DoorRail", pts, 0.016, "int_headrest_cream", self.tube_segs)
        else:
            # Doors on the rear wall of the cab, opening onto the walkway
            hood_x = shape["hood"][0][2]
            width = self.width(0.0) - hood_x - 0.06
            for side in (-1.0, 1.0):
                x = side * (hood_x + 0.03 + width / 2)
                self.box("doors", f"CabDoor{tag}", (width, 0.04, 1.72), (x, self.y(back + 0.012, end), 0.92), "work_gray", 0.015)

    def _lamps(self, end):
        """Headlights and marker discs above the windshield."""
        shape = self.shape
        segs = 32 if is_ultra() else (10 if self.lod == 0 else 6)
        if shape.get("stacked_lamps"):
            for z, d in ((1.98, 0.38), (2.17, 0.45)):
                self.cyl("body", "LampCup", 0.115, 0.12, (0, self.y(d, end), z), "mech_steel", segs, "Y")
                self.cyl("decals", "HeadLamp", 0.092, 0.05, (0, self.y(d - 0.05, end), z), "headlight", segs, "Y")
                if is_ultra():
                    self._ring("body", 0, self.y(d - 0.07, end), z, 0.100, 0.014)
            return
        d, z = shape["lamps"]
        self.box("roof", "LampPod", (0.60, 0.30, 0.25), (0, self.y(d + 0.06, end), z), "underframe", 0.03)
        for x in (-0.145, 0.145):
            self.cyl("decals", "HeadLamp", 0.100, 0.05, (x, self.y(d - 0.105, end), z), "headlight", segs, "Y")
            if is_ultra():
                self._ring("roof", x, self.y(d - 0.13, end), z, 0.108, 0.016)
        if "discs" in shape and self.lod <= 1:
            for x in (-shape["discs"], shape["discs"]):
                self.cyl("body", "Disc", 0.135, 0.035, (x, self.y(d - 0.10, end), z - 0.02), "int_headrest_cream", segs, "Y")
                self.box("body", "DiscArm", (0.05, 0.14, 0.04), (x, self.y(d - 0.02, end), z - 0.02), "mech_steel")
        if shape.get("visor"):
            section = [(-0.80, 2.50), (0.80, 2.50), (0.80, 2.42), (0.44, 2.14), (0.36, 2.14), (0.30, 2.40), (-0.30, 2.40), (-0.36, 2.14), (-0.44, 2.14), (-0.80, 2.42)]
            self.add("body", _extrude("Visor", section, self.y(d - 0.20, end), self.y(d - 0.16, end), self.mats["livery"]))
            self.box("body", "VisorTop", (1.56, 0.24, 0.03), (0, self.y(d - 0.09, end), 2.50), "livery")
        if shape.get("nose_lamps") and self.lod == 0:
            for side in (-1.0, 1.0):
                self.box("body", "NoseRecess", (0.24, 0.05, 0.18), (side * 1.20, self.y(self.front(1.20) - 0.01, end), 1.20), "work_gray", rot=(end * math.atan(1.27), 0, 0))
                self.cyl("body", "NoseLamp", 0.070, 0.10, (side * 1.20, self.y(self.front(1.20) - 0.01, end), 1.20), "int_headrest_cream", segs, "Y")

    # ------------------------------------------------------------------ hood and frame

    def structure(self):
        shape, mats, half_l, half_w = self.shape, self.mats, self.half_l, self.half_w
        self.box("underframe", "Deck", (2 * half_w, 2 * half_l - 0.30, 0.24), (0, 0, -0.12), "underframe", 0.02)
        self.box("underframe", "Spine", (1.30, 2 * half_l - 1.6, 0.22), (0, 0, -0.34), "underframe")
        t = shape["tank"]
        tank = [(-1.24, -0.32), (1.24, -0.32), (1.24, -0.74), (1.04, -0.96), (-1.04, -0.96), (-1.24, -0.74)]
        self.add("underframe", _extrude("FuelTank", tank, -t, t, mats["underframe"]))
        if self.lod <= 1:
            for side in (-1.0, 1.0):
                self.cyl("underframe", "AirTank", 0.15, 1.7, (side * 1.20, 0, -0.22), "mech_steel", 24 if is_ultra() else 8, "Y")
        for d0, d1, hx, eave, slope in shape["hood"]:
            section = [(-hx, 0.0), (hx, 0.0), (hx, eave), (-hx, eave)]
            self.add("body", _extrude("Hood", section, self.y(d0), self.y(d1), mats["livery"], half_l))
            roof = [(hx + 0.012, eave)] + list(slope)
            roof = roof + [(-x, z) for x, z in reversed(roof)]
            self.add("roof", _extrude("HoodRoof", roof, self.y(d0), self.y(d1 + (0 if shape.get("dual") else 0.02)), mats["roof"]))
        top = shape["hood"][0][4][-1][1]
        segs = 40 if is_ultra() else (14 if self.lod == 0 else 8)
        for d, r in shape["fans"]:
            self.cyl("roof", "Fan", r, 0.12, (0, self.y(d), top + 0.04), "roof", segs)
            if self.lod <= 1:
                self.cyl("roof", "FanCore", r - 0.08, 0.14, (0, self.y(d), top + 0.04), "grille", segs)
            if is_ultra():
                fan_guard("UFan", 0.0, self.y(d), DECK + top + 0.11, r - 0.04, mats, self.asm.bucket("roof"))
        for d0, d1, hx in shape["grids"]:
            self.box("roof", "RoofGrid", (2 * hx, d1 - d0, 0.08), (0, self.y((d0 + d1) / 2), top + 0.01), "roof", 0.02)
            if self.lod <= 1:
                self.box("roof", "RoofGridVent", (2 * hx - 0.12, d1 - d0 - 0.12, 0.02), (0, self.y((d0 + d1) / 2), top + 0.06), "grille")
        for d0, d1, w, h in shape.get("blocks", ()):
            self.box("roof", "RoofBlock", (w, d1 - d0, h + 0.04), (0, self.y((d0 + d1) / 2), top + h / 2 - 0.02), "roof", 0.03)
        if "exhaust" in shape:
            self.box("roof", "Exhaust", (0.56, 0.90, 0.16), (0, self.y(shape["exhaust"]), top + 0.05), "underframe", 0.03)
        if "stacks" in shape:
            for k in (-0.26, 0.26):
                self.cyl("roof", "Stack", 0.17, 0.42, (0, self.y(shape["stacks"] + k), top + 0.18), "mech_steel", 32 if is_ultra() else 10)
        for side in (-1.0, 1.0):
            for d0, d1, z0, z1 in shape["screens"]:
                self.box("body", "Screen", (0.05, d1 - d0, z1 - z0), (side * self._hood_x(d0), self.y((d0 + d1) / 2), (z0 + z1) / 2), "grille")
            for rect in shape.get("windows", ()):
                self._window("BodyWindow", lambda d, z, side=side: (side * self._hood_x(d), self.y(d), z), rect, (side, 0.0, 0.0), "glass_opaque", trim=None)
        if not shape.get("dual"):
            self._rear_face()

    def _hood_x(self, d):
        for d0, d1, hx, _, _ in self.shape["hood"]:
            if d0 <= d <= d1:
                return hx
        return self.shape["hood"][-1][2]

    def _rear_face(self):
        """Lamps and discs on the hood end."""
        d1, hx, eave = self.shape["hood"][-1][1:4]
        y, segs = self.y(d1), 32 if is_ultra() else (10 if self.lod == 0 else 6)
        z = eave + 0.12
        self.box("body", "RearLampPod", (0.54, 0.10, 0.25), (0, y + 0.05, z), "underframe", 0.02)
        for x in (-0.13, 0.13):
            self.cyl("decals", "RearLamp", 0.095, 0.04, (x, y + 0.11, z), "headlight", segs, "Y")
            if is_ultra():
                self._ring("body", x, y + 0.13, z, 0.102, 0.016)
        if "discs" in self.shape and self.lod <= 1:
            for x in (-0.56, 0.56):
                self.cyl("body", "RearDisc", 0.135, 0.035, (x, y + 0.12, z), "int_headrest_cream", segs, "Y")
                self.box("body", "RearDiscArm", (0.05, 0.12, 0.04), (x, y + 0.06, z), "mech_steel")

    def platform_rails(self, end):
        """Tall hand loops on the end platform, on both sides of the coupler."""
        if self.lod > 1 or (not self.shape["loops"] and end < 0) or self.shape.get("dual"):
            return
        for side in (-1.0, 1.0):
            for x0, x1 in ((0.98, 1.30),):
                pts = [(side * x, self.y(0.20, end), z) for x, z in ((x0, -0.02), (x0, 0.94), (x0 + 0.06, 1.02), (x1 - 0.06, 1.02), (x1, 0.94), (x1, -0.02))]
                self.tube("body", "PlatformRail", pts, 0.021, "int_headrest_cream", self.tube_segs)

    def pilot_extras(self, end):
        """Lamp pods of the German locomotives and the bars under their pilot."""
        if not self.shape.get("bars"):
            return
        key = "coupler_front" if end < 0 else "coupler_rear"
        segs = 24 if is_ultra() else 7
        if self.lod == 0:
            for k in range(9):
                self.box(key, "PilotBar", (0.05, 0.05, 0.24), (-0.80 + 0.20 * k, self.y(0.10, end), -1.02), "pilot_red")
            self.box(key, "PilotFoot", (1.72, 0.06, 0.05), (0, self.y(0.10, end), -1.14), "pilot_red")
        if self.lod <= 1:
            # On the body of the BB304, on the beam of the BB303
            z = 0.22 if self.shape.get("dual") else -0.15
            for x, w in ((-1.06, 0.42), (0.0, 0.40), (1.06, 0.42)):
                self.box("body", "LampStrip", (w, 0.10, 0.17), (x, self.y(0.10 if z > 0 else 0.06, end), z), "work_gray" if z > 0 else "pilot_red", 0.03)
                for dx, mat in ((-0.10, "marker_red" if x == 0 else "marker_green"), (0.10, "marker_red" if x == 0 else "headlight")):
                    self.cyl("decals", "StripLamp", 0.058, 0.04, (x + dx, self.y(0.035 if z > 0 else -0.005, end), z), mat, segs, "Y")

    def heritage_front(self, end):
        """Green lower half of the cream front, with one thin line above it."""
        if "heritage_green" not in self.mats:
            return
        self.box("body", "GreenFront", (2.62, 0.012, 0.42), (0, self.y(0.136, end), 0.21), "heritage_green")
        for side in (-1.0, 1.0):
            self.box("body", "GreenLine", (0.90, 0.012, 0.030), (side * 0.86, self.y(0.136, end), 0.50), "heritage_green")

    # ------------------------------------------------------------------ high-poly master

    def _hood_doors(self):
        """Fills the hood between screens, louvres and windows with doors of about half a metre."""
        shape = self.shape
        busy = sorted((d0, d1) for d0, d1, *_ in shape["screens"] + shape["louvres"] + shape.get("windows", ()))
        spans = []
        for start, stop, *_ in shape["hood"]:
            at = start + 0.10
            for d0, d1 in busy + [(stop - 0.08, stop)]:
                if d1 <= start or d0 >= stop:
                    continue
                if d0 - at > 0.26:
                    n = max(1, round((d0 - at) / 0.56))
                    spans += [(at + (d0 - at) * k / n, at + (d0 - at) * (k + 1) / n) for k in range(n)]
                at = max(at, d1)
        return spans

    def ultra_hood(self):
        shape, mats = self.shape, self.mats
        top = shape["hood"][0][4][-1][1]
        for side in (-1.0, 1.0):
            for d0, d1 in self._hood_doors():
                self.hood_door(side, side * (self._hood_x((d0 + d1) / 2) + 0.004), self.y(d0) + 0.02, self.y(d1) - 0.02, 0.10, 1.78)
            for d0, d1, z0, z1 in shape["louvres"]:
                x = side * (self._hood_x((d0 + d1) / 2) + 0.004)
                self.louvres(side, x, self.y(d0) + 0.04, self.y(d1) - 0.04, z0 + 0.05, z1 - 0.05)
            for d0, d1, z0, z1 in shape["screens"]:
                self.screen_wires(side, self._hood_x(d0), self.y(d0), self.y(d1), z0, z1)
            if "rungs" in shape:
                x = side * self._hood_x(shape["rungs"])
                for z in (0.42, 0.80, 1.18, 1.56):
                    y = self.y(shape["rungs"])
                    self.tube("body", "URung", [(x, y - 0.13, z), (x + side * 0.08, y - 0.13, z), (x + side * 0.08, y + 0.13, z), (x, y + 0.13, z)], 0.013, "mech_steel", 8)
            for d0, d1, hx, eave, _ in shape["hood"]:
                n = int((d1 - d0) / 0.16)
                self.add("body", domes_mesh("UEaveBolts", [(side * (hx + 0.001), self.y(d0 + 0.08 + 0.16 * k), eave - 0.04) for k in range(n)], 0.010, 0.008, (side, 0, 0), mats["mech_steel"], 6))
            n = int((2 * self.half_l - 0.8) / 0.20)
            self.add("underframe", domes_mesh("USillBolts", [(side * (self.half_w + 0.001), self.y(0.4 + 0.20 * k), -0.12) for k in range(n + 1)], 0.014, 0.012, (side, 0, 0), mats["mech_steel"], 6))
            t = shape["tank"]
            for k in range(3):
                self.tube("underframe", "UPipe", [(side * (1.26 + 0.055 * k), -t - 0.4, -0.28 - 0.03 * k), (side * (1.26 + 0.055 * k), t + 0.4, -0.28 - 0.03 * k)], 0.020, "mech_steel")
            for k in range(5):
                self.box("underframe", "UTankRib", (0.03, 0.06, 0.40), (side * 1.245, t * (0.42 * k - 0.84), -0.53), "mech_steel", 0.006)
            self.cyl("underframe", "UFiller", 0.08, 0.10, (side * 1.27, -t * 0.62, -0.42), "mech_steel", 24, "X")
            self.cyl("underframe", "UGauge", 0.055, 0.03, (side * 1.26, t * 0.62, -0.50), "int_headrest_cream", 24, "X")
        for d0, d1, hx, eave, slope in shape["hood"]:
            section = [(hx + 0.014, eave)] + [(x + 0.004, z + 0.006) for x, z in slope]
            section = section + [(-x, z) for x, z in reversed(section)]
            n = max(2, round((d1 - d0) / 1.35))
            for k in range(1, n):
                y = self.y(d0 + (d1 - d0) * k / n)
                self.tube("roof", "URoofBand", [(x, y, z) for x, z in section], 0.016, "roof", 8)
                for x in (-0.30, 0.30):
                    self.tube("roof", "URoofEye", [(x, y + 0.24, top - 0.01), (x, y + 0.25, top + 0.08), (x, y + 0.35, top + 0.08), (x, y + 0.36, top - 0.01)], 0.014, "mech_steel", 8)
        for d0, d1, hx in shape["grids"]:
            n = int((d1 - d0 - 0.16) / 0.055)
            for k in range(n + 1):
                self.box("roof", "UGridSlat", (2 * hx - 0.14, 0.012, 0.035), (0, self.y(d0 + 0.08 + 0.055 * k), top + 0.075), "mech_steel")
        if "exhaust" in shape:
            self.tube("roof", "UExhaustLip", [(x, self.y(shape["exhaust"]) + y, top + 0.135) for x, y in _rounded_rect(0.42, 0.74, 0.08, 5)], 0.020, "mech_steel", 8, closed=True)
        if not shape.get("dual"):
            d1, hx, eave = shape["hood"][-1][1:4]
            y = self.y(d1) + 0.004
            seam = tube_mesh("URearDoor", [(x, y, z) for x, z in ((-0.36, 0.14), (0.36, 0.14), (0.36, eave - 0.16), (-0.36, eave - 0.16))], 0.008, mats["livery"], 6, closed=True)
            apply_dual_side_uv_mesh(seam, self.half_l)
            self.add("body", seam)
            self.cyl("body", "URearLatch", 0.040, 0.03, (0.24, y + 0.01, 0.95), "mech_steel", 24, "Y")
            for x in (-0.60, 0.60):
                self.tube("body", "URearGrab", [(x, y, 0.80), (x, y + 0.07, 0.82), (x, y + 0.07, 1.44), (x, y, 1.46)], 0.015, "int_headrest_cream")

    def ultra_cab(self, end):
        shape, mats = self.shape, self.mats
        back = shape["back"]
        a, b, z0, z1 = shape["windshields"][0]
        for s in (-1.0, 1.0):
            xm = s * (a + b) / 2
            # Wipers
            hub = z1 + 0.05 if "roof" not in shape else z0 - 0.06
            far = z0 + 0.10 if hub > z1 else z1 - 0.12
            mid = (hub + far) / 2
            self.tube("body", "UWiperArm", [(xm, self.y(self.front(hub) - 0.03, end), hub), (xm + s * 0.06, self.y(self.front(mid) - 0.05, end), mid)], 0.011, "rubber", 8)
            self.tube("body", "UWiperBlade", [(xm + s * 0.03, self.y(self.front(mid + 0.17) - 0.04, end), mid + 0.17), (xm + s * 0.09, self.y(self.front(mid - 0.17) - 0.04, end), mid - 0.17)], 0.012, "rubber", 6)
            self.cyl("body", "UWiperHub", 0.028, 0.05, (xm, self.y(self.front(hub) - 0.01, end), hub), "mech_steel", 16, "Y")
            # Front bolts, gutter, armrest, cab side bolts
            side = s
            eave = 1.95 if "roof" in shape else [z for z, _ in shape["width"] if z >= 1.86][0]
            x = side * (self.width(eave) + 0.014)
            self.tube("body", "UGutter", [(x, self.y(self.front(eave) + 0.14, end), eave + 0.01), (x, self.y(back, end), eave + 0.01)], 0.015, "roof", 8)
            d0, d1 = shape["side_windows"][0][0], shape["side_windows"][-1][1]
            w0 = shape["side_windows"][0][2] - 0.07
            x = side * self.width(w0)
            self.tube("body", "UArmRail", [(x, self.y(d0, end), w0), (x + side * 0.05, self.y(d0 + 0.03, end), w0), (x + side * 0.05, self.y(d1 - 0.03, end), w0), (x, self.y(d1, end), w0)], 0.013, "int_headrest_cream", 8)
            start = self.front(0.0) + 0.16
            n = int((back - start - 0.10) / 0.15)
            bolts = [(side * (self.width(0.06) + 0.001), self.y(start + 0.15 * k, end), 0.06) for k in range(n + 1)]
            bolts += [(side * (self.width(0.3) + 0.001), self.y(d, end), 0.20 + 0.15 * k) for d in (start, back - 0.08) for k in range(6)]
            self.add("body", domes_mesh("UCabBolts", bolts, 0.011, 0.009, (side, 0, 0), mats["mech_steel"], 6))
            if "side_door" in shape:
                da, db, zt = shape["side_door"]
                y0, y1 = sorted((self.y(da, end), self.y(db, end)))
                self.hood_door(side, side * (self.width(0.5) + 0.004), y0, y1, 0.03, zt)
        # Panels, latch and grab irons on the nose or the flat lower face
        if "nose" in shape:
            z_top, hx, d_nose = shape["nose"][1]
        else:
            z_top, hx, d_nose = 1.0, self.width(0.5) - 0.12, self.front(0.0)
        y = self.y(d_nose - 0.004, end)
        panels = [(-hx + 0.14, -0.02, 0.36, z_top - 0.12), (0.02, hx - 0.14, 0.36, z_top - 0.12)] if not shape.get("dual") else [(-1.10, 1.10, 0.66, 0.92)]
        for x0, x1, za, zb in panels:
            seam = tube_mesh("UNoseSeam", [(x0, y, za), (x1, y, za), (x1, y, zb), (x0, y, zb)], 0.007, mats["livery"], 6, closed=True)
            apply_dual_side_uv_mesh(seam, self.half_l)
            self.add("body", seam)
            for z in (za + 0.12, zb - 0.12):
                self.cyl("body", "UNoseHinge", 0.015, 0.11, (x0 if x0 < -0.1 else x1, y, z), "mech_steel", 12)
        if not shape.get("dual"):
            self.cyl("body", "UNoseLatch", 0.040, 0.03, (0.10, y + end * 0.01, 0.80), "mech_steel", 24, "Y")
        for x in (-0.58, 0.58):
            z = 1.14 if shape.get("dual") else 0.24
            d = self.front(z) if shape.get("dual") else d_nose
            self.tube("body", "UNoseGrab", [(x - 0.22, self.y(d, end), z), (x - 0.22, self.y(d - 0.07, end), z), (x + 0.22, self.y(d - 0.07, end), z), (x + 0.22, self.y(d, end), z)], 0.014, "int_headrest_cream")
        # Horns, antenna and hatch
        roof = shape["roof"][-1][0] if "roof" in shape else shape["front"][-1][0]
        for k, (x, length) in enumerate(((-0.13, 0.40), (0.0, 0.48), (0.13, 0.34))):
            self.cyl("roof", f"UHorn{k}", 0.075, length, (x, self.y(back - 0.62, end), roof + 0.15), "mech_steel", 24, "Y", rot=(0, 0, math.pi if end < 0 else 0), r2=0.022)
        self.box("roof", "UHornBase", (0.40, 0.08, 0.14), (0, self.y(back - 0.55, end), roof + 0.06), "mech_steel", 0.015)
        self.box("roof", "URoofHatch", (0.62, 0.42, 0.05), (0.0, self.y(back - 0.26, end), roof + 0.02), "roof", 0.015)
        self.tube("roof", "UAntenna", [(0.36, self.y(back - 0.9, end), roof), (0.36, self.y(back - 0.9, end), roof + 0.36)], 0.009, "rubber", 8)

    def build(self):
        mats = self.mats
        self.structure()
        self.asm.set_bogie_pivots(self.bogie_y)
        for end, name, key in ((-1.0, "FrontBogie", "bogie_front"), (1.0, "RearBogie", "bogie_rear")):
            add_bogie(name, end * self.bogie_y, self.bogie_style, mats, self.asm.bucket(key), lod_level=self.lod)
            self.end_gear(end)
            self.platform_rails(end)
            self.pilot_extras(end)
            if end in self.cab_ends:
                self.cab(end)
                self.heritage_front(end)
            if is_ultra():
                self.ultra_pilot(end)
                if end in self.cab_ends:
                    self.ultra_cab(end)
        add_loco_cab_interior([self.y(self.shape["seat"], end) for end in self.cab_ends], DECK, mats, self.asm.bucket("interior"), lod_level=self.lod)
        if is_ultra():
            self.ultra_hood()
            self.ultra_bogies()
