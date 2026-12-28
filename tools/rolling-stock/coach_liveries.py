"""
Factory paint of the locomotive-hauled coaches. Positions are metres measured on the real side:
Y from the front end and Z above the floor line, so paint, doors and windows share one drawing.

No operator names, logos or registration numbers are drawn.
"""

import math

import numpy as np

BODY_H = 2.26
DOOR_CENTER = 0.98
BLACK_BAND = "#15191E"

# Door openings: width, bottom and top edge
SWING_DOOR = (1.04, 0.14, 1.94)
SLIDE_DOOR = (1.12, 0.14, 1.98)


def _rgb(hex_color):
    s = hex_color.lstrip("#")
    return tuple(int(s[i:i + 2], 16) / 255.0 for i in (0, 2, 4))


class SidePainter:
    """Paints shapes on one side band and records the same shapes as SVG."""

    def __init__(self, spec, rgb, orm, u, v, svg, y_off):
        self.length = float(spec["carbodyLengthMeters"])
        self.rgb, self.orm, self.svg, self.y_off = rgb, orm, svg, y_off
        self.y, self.z = u * self.length, v * BODY_H

    def _fill(self, mask, color, metal, rough):
        self.rgb[mask] = _rgb(color)
        self.orm[:, :, 1][mask] = rough
        self.orm[:, :, 2][mask] = metal

    def _points(self, pts):
        return " ".join(f"{y / self.length * 1000:.1f},{self.y_off + (1 - z / BODY_H) * 240:.1f}" for y, z in pts)

    def polygon(self, pts, color, metal=0.06, rough=0.35):
        """Convex polygon."""
        area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1]))
        mask = np.ones(self.y.shape, dtype=bool)
        for (y0, z0), (y1, z1) in zip(pts, pts[1:] + pts[:1]):
            cross = (y1 - y0) * (self.z - z0) - (z1 - z0) * (self.y - y0)
            mask &= cross * math.copysign(1.0, area) >= 0
        self._fill(mask, color, metal, rough)
        self.svg.append(f'    <polygon points="{self._points(pts)}" fill="{color}" />')

    def rect(self, y0, y1, z0, z1, color, metal=0.06, rough=0.35):
        self.polygon([(y0, z0), (y1, z0), (y1, z1), (y0, z1)], color, metal, rough)

    def wave(self, y0, y1, base, amplitude, phase, width, color, metal=0.06, rough=0.33):
        """Thin line that swings once along the coach and tapers at both ends."""
        t = np.clip((self.y - y0) / (y1 - y0), 0.0, 1.0)
        center = base + amplitude * np.sin(2 * math.pi * t + phase)
        half = width / 2 * np.clip(np.minimum(t, 1 - t) / 0.06, 0.15, 1.0)
        self._fill((self.y >= y0) & (self.y <= y1) & (np.abs(self.z - center) <= half), color, metal, rough)
        steps = [k / 60 for k in range(61)]
        pts = [(y0 + (y1 - y0) * k, base + amplitude * math.sin(2 * math.pi * k + phase)) for k in steps]
        self.svg.append(f'    <polyline points="{self._points(pts)}" fill="none" stroke="{color}" stroke-width="{width / BODY_H * 240:.1f}" />')


def _doors(spec):
    """(front edge, rear edge, bottom, top) of the painted doors."""
    width, z0, z1 = SLIDE_DOOR if spec["doorStyle"].startswith("modern_sliding") else SWING_DOOR
    length = float(spec["carbodyLengthMeters"])
    centers = [DOOR_CENTER] if spec["id"] in ("P_POWER", "MP_DINING_POWER") else [DOOR_CENTER, length - DOOR_CENTER]
    return [(c - width / 2 + 0.01, c + width / 2 - 0.01, z0, z1) for c in centers]


def _paint_doors(p, spec, metal=0.06, rough=0.35):
    for y0, y1, z0, z1 in _doors(spec):
        p.rect(y0, y1, z0, z1, spec["palette"]["door"], metal, rough)


def _paint_facet_doors(p, spec):
    """New Generation doors: large folded-paper triangles in three shades of one colour."""
    pal = spec["palette"]
    for y0, y1, z0, z1 in _doors(spec):
        w, h = y1 - y0, z1 - z0
        at = lambda a, b: (y0 + a * w, z0 + b * h)  # noqa: E731
        p.rect(y0, y1, z0, z1, pal["door"])
        p.polygon([at(0, 0), at(0.62, 0), at(1, 0.20), at(0, 0.30)], pal["secondary"])
        p.polygon([at(0, 0.30), at(0.55, 0.24), at(0, 0.62)], pal["accent"])
        p.polygon([at(1, 0.20), at(1, 0.58), at(0.40, 0.36)], pal["primary"])
        p.polygon([at(1, 0.70), at(1, 1), at(0.58, 1)], pal["accent"])
        p.polygon([at(0, 0.80), at(0.30, 1), at(0, 1)], pal["primary"])


def _straight_belt(p, spec, z0, z1, stripe, ends):
    """Straight waist stripe between slanted cuts, with dark end pieces that run past the doors."""
    length = p.length
    slant = 0.32
    a, b = 2.35, length - 2.35
    p.polygon([(a + slant, z0), (b - slant, z0), (b, z1), (a, z1)], stripe)
    p.polygon([(0.0, z0), (a + slant - 0.16, z0), (a - 0.16, z1), (0.0, z1)], ends)
    p.polygon([(b - slant + 0.16, z0), (length, z0), (length, z1), (b + 0.16, z1)], ends)


def _window_band(p, spec, y0=None, y1=None):
    """Black glazing zone from door to door."""
    edge = DOOR_CENTER + SLIDE_DOOR[0] / 2 + 0.02
    y0 = edge if y0 is None else y0
    y1 = p.length - edge if y1 is None else y1
    p.rect(y0, y1, 1.00, 1.84, BLACK_BAND, 0.10, 0.24)
    return y0, y1


def _new_gen_stripes(p, spec, y0, y1):
    p.rect(y0, y1, 1.84, 1.92, spec["palette"]["primary"])
    p.rect(y0, y1, 0.82, 1.00, spec["palette"]["primary"])


def paint_coach(spec, rgb, orm, u, v, svg, y_off):
    """Paints one side; returns False for vehicles that have their own artwork elsewhere."""
    vid, pal = spec["id"], spec["palette"]
    p = SidePainter(spec, rgb, orm, u, v, svg, y_off)
    if vid in ("K3_STD", "K3_NG_V1", "M1_DINING", "MP_DINING_POWER", "P_POWER"):
        # White body with a straight orange belt and dark grey ends
        _straight_belt(p, spec, 0.34, 0.54, pal["primary"], pal["secondary"])
        _paint_doors(p, spec)
    elif vid == "K3_PREM":
        _window_band(p, spec)
        _straight_belt(p, spec, 0.42, 0.64, pal["primary"], pal["secondary"])
        _paint_doors(p, spec)
    elif vid == "K1_SS18":
        _window_band(p, spec)
        for base, phase, color in ((0.62, 0.4, "secondary"), (0.52, 0.2, "secondary"), (0.52, 3.3, "primary"), (0.42, 3.1, "primary")):
            p.wave(1.75, p.length - 1.75, base, 0.12, phase, 0.055, pal[color])
        _paint_doors(p, spec, 0.86, 0.36)
    elif vid in ("K3_NEWGEN", "K1_EXEC"):
        y0, y1 = _window_band(p, spec)
        _new_gen_stripes(p, spec, y0, y1)
        _paint_facet_doors(p, spec)
    elif vid == "K1_LUXURY":
        y0, y1 = _window_band(p, spec)
        for i in range(5):
            p.wave(y0, y1, 0.44 + 0.075 * i, 0.10 - 0.02 * i, 0.0, 0.045, pal["primary"], 0.55, 0.30)
        for i in range(4):
            p.wave(6.6, p.length - 6.6, 0.50 + 0.07 * i, 0.15, math.pi, 0.028, pal["secondary"], 0.6, 0.34)
        _paint_doors(p, spec, 0.86, 0.34)
    elif vid == "M1_SSNG":
        y0, y1 = _window_band(p, spec, y1=p.length / 2 + 0.35)
        _new_gen_stripes(p, spec, y0, y1)
        _paint_doors(p, spec, 0.86, 0.34)
    elif vid == "P_SSNG":
        p.rect(1.60, p.length - 1.60, 0.22, 0.38, pal["primary"])
        _paint_doors(p, spec, 0.86, 0.34)
    elif vid == "K3_PREM17":
        p.rect(1.60, p.length - 1.60, 0.0, 0.70, pal["primary"])
        p.wave(1.60, p.length - 1.60, 0.72, 0.05, 0.0, 0.10, pal["secondary"], 0.35, 0.32)
        _paint_doors(p, spec)
    elif vid in ("K1_GEN1", "K1_GEN2", "K1_NEWIMG"):
        p.wave(1.65, p.length - 1.65, 0.54, 0.11, 0.0, 0.19, pal["primary"])
        p.wave(1.65, p.length - 1.65, 0.36, 0.11, 0.0, 0.10, pal["secondary"])
        _paint_doors(p, spec)
    else:
        return False
    return True


SMOOTH_COACHES = {
    "K3_STD", "K3_NG_V1", "K3_PREM", "K3_PREM17", "K3_NEWGEN", "K1_GEN1", "K1_GEN2", "K1_NEWIMG", "K1_SS18", "K1_EXEC",
    "K1_LUXURY", "M1_DINING", "M1_SSNG", "MP_DINING_POWER", "P_POWER", "P_SSNG",
}
