"""
Building parts shared by the station scripts: walls, arches, roofs and canopies.

Everything works in the local frame of `StationMesh.placed`: u runs to the right as seen from the
street, v runs into the building and z is up. Openings use the same absolute u or v values.
"""

import math


def front_wall(m, mat, u0, u1, v, z0, z1, openings=(), **style):
    m.wall(mat, (u0, v), (1, 0), u1 - u0, z0, z1, [(a - u0, b - u0, *o) for a, b, *o in openings], **style)


def back_wall(m, mat, u0, u1, v, z0, z1, openings=(), **style):
    m.wall(mat, (u1, v), (-1, 0), u1 - u0, z0, z1, [(u1 - b, u1 - a, *o) for a, b, *o in openings], **style)


def left_wall(m, mat, u, v0, v1, z0, z1, openings=(), **style):
    m.wall(mat, (u, v1), (0, -1), v1 - v0, z0, z1, [(v1 - b, v1 - a, *o) for a, b, *o in openings], **style)


def right_wall(m, mat, u, v0, v1, z0, z1, openings=(), **style):
    m.wall(mat, (u, v0), (0, 1), v1 - v0, z0, z1, [(a - v0, b - v0, *o) for a, b, *o in openings], **style)


def walls(m, mat, u0, u1, v0, v1, z0, z1, front=(), back=(), left=(), right=(), **style):
    front_wall(m, mat, u0, u1, v0, z0, z1, front, **style)
    back_wall(m, mat, u0, u1, v1, z0, z1, back, **style)
    left_wall(m, mat, u0, v0, v1, z0, z1, left, **style)
    right_wall(m, mat, u1, v0, v1, z0, z1, right, **style)


def spread(a, b, count, width, z0, z1, cols=2, rows=3):
    """Evenly spaced openings between a and b."""
    step = (b - a) / count
    return [(a + step * (i + 0.5) - width / 2, a + step * (i + 0.5) + width / 2, z0, z1, cols, rows) for i in range(count)]


def bands(m, mat, u0, u1, v0, v1, z0, z1, out, skip=""):
    """Moulding around a block. `skip` drops sides: f(ront), b(ack), l(eft), r(ight)."""
    if "f" not in skip:
        m.box(mat, u0 - out, u1 + out, v0 - out, v0, z0, z1, skip="Y")
    if "b" not in skip:
        m.box(mat, u0 - out, u1 + out, v1, v1 + out, z0, z1, skip="y")
    if "l" not in skip:
        m.box(mat, u0 - out, u0, v0, v1, z0, z1, skip="XyY")
    if "r" not in skip:
        m.box(mat, u1, u1 + out, v0, v1, z0, z1, skip="xyY")


def parapet(m, mat, u0, u1, v0, v1, deck, top, thick=0.3):
    m.box(mat, u0, u1, v0, v0 + thick, deck, top, skip="z")
    m.box(mat, u0, u1, v1 - thick, v1, deck, top, skip="z")
    m.box(mat, u0, u0 + thick, v0, v1, deck, top, skip="z")
    m.box(mat, u1 - thick, u1, v0, v1, deck, top, skip="z")


def flat_roof(m, mat, u0, u1, v0, v1, z):
    m.poly(mat, [(u0, v0, z), (u1, v0, z), (u1, v1, z), (u0, v1, z)])


def arch(m, wall, u, half, spring, rise, v=0.0, depth=0.4, ring=None, ring_width=0.45, segments=12):
    """Rounds the top of a wall opening that reaches from u-half to u+half and up to spring+rise."""
    top = spring + rise
    steps = [math.pi * i / segments for i in range(segments + 1)]
    curve = [(u + half * math.cos(a), spring + rise * math.sin(a)) for a in steps]
    outer = [(u + (half + ring_width) * math.cos(a), spring + (rise + ring_width) * math.sin(a)) for a in steps]
    for (ua, za), (ub, zb), (oa, ya), (ob, yb) in zip(curve, curve[1:], outer, outer[1:]):
        m.poly(wall, [(ub, v, zb), (ua, v, za), (ua, v, top), (ub, v, top)])
        m.poly(wall, [(ua, v, za), (ub, v, zb), (ub, v + depth, zb), (ua, v + depth, za)])
        if ring:
            f = v - 0.06
            m.poly(ring, [(ua, f, za), (oa, f, ya), (ob, f, yb), (ub, f, zb)])
            m.poly(ring, [(oa, f, ya), (oa, v, ya), (ob, v, yb), (ob, f, yb)])


def _courses(m, mat, lower, upper, count):
    """Raised tile courses across a slope between its lower and upper edge."""
    for i in range(1, count):
        t = i / count
        a, b = (tuple(p + (q - p) * t for p, q in zip(lower[k], upper[k])) for k in (0, 1))
        m.beam(mat, (a[0], a[1], a[2] + 0.02), (b[0], b[1], b[2] + 0.02), 0.07, 0.07)


def hip_roof(m, tile, u0, u1, v0, v1, eave, ridge, over=0.9, trim=None, ridge_mat=None, courses=0, steep=1.0):
    u0, u1, v0, v1 = u0 - over, u1 + over, v0 - over, v1 + over
    cu, cv = (u0 + u1) / 2, (v0 + v1) / 2
    run = min(u1 - u0, v1 - v0) / 2 * steep
    if u1 - u0 >= v1 - v0:
        a, b = (min(u0 + run, cu), cv, ridge), (max(u1 - run, cu), cv, ridge)
        sides = [((u0, v0), (u1, v0), b, a), ((u1, v1), (u0, v1), a, b), ((u0, v1), (u0, v0), a, a), ((u1, v0), (u1, v1), b, b)]
        hips = [((u0, v0), a), ((u0, v1), a), ((u1, v0), b), ((u1, v1), b)]
    else:
        a, b = (cu, min(v0 + run, cv), ridge), (cu, max(v1 - run, cv), ridge)
        sides = [((u0, v0), (u1, v0), a, a), ((u1, v1), (u0, v1), b, b), ((u0, v1), (u0, v0), a, b), ((u1, v0), (u1, v1), b, a)]
        hips = [((u0, v0), a), ((u1, v0), a), ((u0, v1), b), ((u1, v1), b)]
    for p, q, r, s in sides:
        p, q = (*p, eave), (*q, eave)
        m.poly(tile, [p, q, r] if r == s else [p, q, r, s])
        if courses:
            _courses(m, ridge_mat or tile, (p, q), (s, r), courses)
    if trim:
        m.box(trim, u0, u1, v0, v1, eave - 0.24, eave - 0.02, skip="Z")
    if ridge_mat:
        if a != b:
            m.beam(ridge_mat, a, b, 0.3, 0.26)
        for corner, end in hips:
            m.beam(ridge_mat, (*corner, eave), end, 0.24, 0.2)


def gable_roof(m, tile, u0, u1, v0, v1, eave, ridge, along="u", over_eave=0.8, over_end=0.6, wall=None, trim=None, courses=0):
    """Pitched roof with its ridge along u or v. `wall` closes the gable ends."""

    def at(p, q, z):  # p along the ridge, q across it
        return (p, q, z) if along == "u" else (q, p, z)

    p0, p1, q0, q1 = (u0, u1, v0, v1) if along == "u" else (v0, v1, u0, u1)
    mid = (q0 + q1) / 2
    drop = (ridge - eave) / (mid - q0) * over_eave
    a, b = p0 - over_end, p1 + over_end
    low = eave - drop
    flip = along == "v"
    for q, sign in ((q0 - over_eave, 1), (q1 + over_eave, -1)):
        quad = [at(a, q, low), at(b, q, low), at(b, mid, ridge), at(a, mid, ridge)]
        under = [(x, y, z - 0.14) for x, y, z in quad]
        outward = (sign > 0) != flip
        m.poly(tile, quad if outward else quad[::-1])
        m.poly(trim or tile, under[::-1] if outward else under)
        if courses:
            _courses(m, tile, (quad[0], quad[1]), (quad[3], quad[2]), courses)
        if trim:
            m.beam(trim, at(a, q, low - 0.06), at(b, q, low - 0.06), 0.12, 0.24)
            for p in (a, b):
                m.beam(trim, at(p, q, low - 0.08), at(p, mid, ridge - 0.08), 0.12, 0.3)
    if wall:
        for p, sign in ((p0, 1), (p1, -1)):
            tri = [at(p, q1, eave), at(p, q0, eave), at(p, mid, ridge - 0.1)]
            m.poly(wall, tri if (sign > 0) != flip else tri[::-1])
    m.beam(trim or tile, at(a, mid, ridge), at(b, mid, ridge), 0.3, 0.14)


def posts(m, mat, us, v, z0, z1, size=0.3):
    for u in us:
        m.box(mat, u - size / 2, u + size / 2, v - size / 2, v + size / 2, z0, z1, skip="zZ")


def steps_between(a, b, spacing):
    count = max(1, round((b - a) / spacing))
    return [a + (b - a) * i / count for i in range(count + 1)]


def disc(m, mat, u, v, z, radius, segments=20):
    """Round plate that faces the street."""
    ring = [(u + radius * math.cos(math.tau * i / segments), v, z + radius * math.sin(math.tau * i / segments)) for i in range(segments)]
    m.poly(mat, ring)


def cylinder(m, mat, u, v, z0, z1, r0, r1=None, segments=16, cap=True):
    """Upright cylinder or cone."""
    r1 = r0 if r1 is None else r1
    ring = [(math.cos(math.tau * i / segments), math.sin(math.tau * i / segments)) for i in range(segments)]
    for (a, b), (c, d) in zip(ring, ring[1:] + ring[:1]):
        m.poly(mat, [(u + r0 * a, v + r0 * b, z0), (u + r0 * c, v + r0 * d, z0), (u + r1 * c, v + r1 * d, z1), (u + r1 * a, v + r1 * b, z1)])
    if cap and r1 > 0.01:
        m.poly(mat, [(u + r1 * a, v + r1 * b, z1) for a, b in ring])


def tube(m, mat, u0, u1, v, z, radius, segments=14):
    """Lying cylinder along u with closed ends."""
    ring = [(v + radius * math.cos(math.tau * i / segments), z + radius * math.sin(math.tau * i / segments)) for i in range(segments)]
    for (a, b), (c, d) in zip(ring, ring[1:] + ring[:1]):
        m.poly(mat, [(u0, a, b), (u1, a, b), (u1, c, d), (u0, c, d)][::-1])
    m.poly(mat, [(u1, a, b) for a, b in ring])
    m.poly(mat, [(u0, a, b) for a, b in ring][::-1])


def dome(m, mat, u, v, z, radius, rise, segments=16, rows=5):
    for k in range(rows):
        a, b = math.pi / 2 * k / rows, math.pi / 2 * (k + 1) / rows
        cylinder(m, mat, u, v, z + rise * math.sin(a), z + rise * math.sin(b), radius * math.cos(a), radius * math.cos(b), segments, cap=False)


def barrel_roof(m, mat, ceiling, u0, u1, v0, v1, eave, crown, segments=12, over=0.5):
    """Shallow curved roof whose axis runs along v."""
    half, rise = (u1 - u0) / 2 + over, crown - eave
    radius = (half**2 + rise**2) / (2 * rise)
    mid = (u0 + u1) / 2
    line = []
    for i in range(segments + 1):
        d = -half + 2 * half * i / segments
        line.append((mid + d, crown - radius + math.sqrt(radius**2 - d**2)))
    for (ua, za), (ub, zb) in zip(line, line[1:]):
        m.poly(mat, [(ua, v0, za), (ub, v0, zb), (ub, v1, zb), (ua, v1, za)])
        m.poly(ceiling, [(ua, v1, za - 0.18), (ub, v1, zb - 0.18), (ub, v0, zb - 0.18), (ua, v0, za - 0.18)])
    return line


def potted_tree(m, pot, leaves, trunk, u, v, height=3.0):
    """Cloud-pruned tree in a large round pot."""
    cylinder(m, pot, u, v, 0.0, 0.95, 0.55, 0.85, 12)
    cylinder(m, trunk, u, v, 0.95, height * 0.8, 0.09, 0.05, 6, cap=False)
    for du, dv, z, r in ((0.0, 0.0, height, 0.85), (0.75, 0.2, height * 0.72, 0.6), (-0.7, -0.25, height * 0.62, 0.65), (0.1, 0.7, height * 0.55, 0.5)):
        dome(m, leaves, u + du, v + dv, z - 0.2, r, r * 0.75, 9, 3)
        cylinder(m, leaves, u + du, v + dv, z - 0.42, z - 0.2, r * 0.6, r, 9, cap=False)


def flag_pole(m, steel, u, v, z0, z1, red=None, white=None):
    cylinder(m, steel, u, v, z0, z1, 0.09, 0.05, 8)
    if red:
        for mat, a, b in ((red, z1 - 0.9, z1 - 0.15), (white, z1 - 1.65, z1 - 0.9)):
            m.box(mat, u + 0.06, u + 2.2, v - 0.02, v + 0.02, a, b)
