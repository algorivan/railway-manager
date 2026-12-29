"""
Builds the real surroundings of a station (buildings, streets, canals, trees) from OpenStreetMap.

The data comes from the public Overture Maps release on S3, which republishes OpenStreetMap; rows
from any other source are dropped. The result is one small JSON file per station that the game
loads from its own files, so the game never calls a map server.

The output is a derived database under the ODbL 1.0: (c) OpenStreetMap contributors.

Usage: pip install pyarrow shapely && python scripts/osm/build_station_surroundings.py JAKK
"""

import json
import math
import os
import sys
import zlib
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import pyarrow.compute as pc
import pyarrow.fs as pafs
import pyarrow.parquet as pq
import shapely
from shapely.geometry import box

RELEASE = "2026-12-16.0"
BUCKET = "overturemaps-us-west-2"
OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../public/models/surroundings")

# `heading` is the direction of the open tracks in degrees, counter-clockwise from east.
# `origin` is the game position (x, z) of the reference point. `keep_out` are game rectangles
# (x0, z0, x1, z1) owned by the station itself. `widen` (x, metres) moves everything beyond x away
# from the station, where the game's yard is wider than the real one.
STATIONS = {
    "JAKK": {
        "lon": 106.8146, "lat": -6.1376, "heading": 17.5, "origin": (35.2, -150.0),
        "keep_out": [(-12.0, -136.0, 116.0, 400.0), (-12.5, -198.0, 87.5, -130.0)],
        "bounds": (-250.0, -430.0, 330.0, 300.0),
    },
    "TPK": {
        "lon": 106.8815, "lat": -6.1107, "heading": 218.2, "origin": (18.5, -120.5),
        "keep_out": [(-12.0, -136.0, 60.0, 400.0), (-20.0, -136.0, -8.0, -68.0), (-30.0, -183.0, 61.0, -130.0)],
        "bounds": (-250.0, -430.0, 330.0, 300.0),
    },
    "MRI": {
        "lon": 106.8502, "lat": -6.2099, "heading": 125.0, "origin": (-13.7, 0.0),
        "keep_out": [(-12.0, -400.0, 100.0, 400.0), (-34.0, -100.0, -8.0, 92.0)],
        "bounds": (-250.0, -300.0, 330.0, 300.0),
    },
    "BD": {
        "lon": 107.602528, "lat": -6.913740, "heading": -4.95, "origin": (83.8, 0.0),
        "keep_out": [(-12.0, -400.0, 66.0, 400.0), (-26.0, -125.0, -8.0, 72.0), (60.0, -50.0, 108.0, 50.0)],
        "bounds": (-250.0, -300.0, 330.0, 300.0),
    },
    "ML": {
        "lon": 112.637049, "lat": -7.977513, "heading": -85.63, "origin": (-15.2, -55.0),
        "keep_out": [(-12.0, -400.0, 58.0, 400.0), (-22.0, -103.0, -8.0, -5.0), (-32.0, -72.0, -8.0, -46.0), (56.0, 14.0, 93.0, 115.0)],
        "bounds": (-250.0, -300.0, 330.0, 300.0),
        # The river south of the station with its bridges and the painted kampung. It is really about
        # 640 m away: everything beyond the river moves by `shift`, the ground in between is left
        # out. `river` holds x, z and half the width of the valley. The first points, west of the
        # road bridge, do not follow the map, because the real river turns back towards the station.
        "valley": {
            "shift": (-87.0, -310.0),
            "river": [
                (-318, 166, 22), (-262, 163, 22), (-205, 158, 22), (-162, 160, 22), (-136, 174, 21), (-119, 190, 20.5),
                (-101, 214, 25), (-82, 235, 33), (-66, 256, 37.5), (-50, 278, 38), (-37, 296, 37), (-20, 314, 35),
                (4.5, 327, 31.5), (28, 333, 33), (52, 329, 32), (76, 315, 30), (100, 309, 28), (130, 313, 26),
                (162, 333, 25), (200, 350, 25), (255, 356, 24), (318, 352, 24),
            ],
            "keep_out": [(-3.5, 280.0, 12.5, 600.0)],
            "bounds": (-318.0, 150.0, 318.0, 590.0),
            # The road bridge, joined to the street that is nearest to it in the game
            "links": [(11.0, [(-147.0, 242.5), (-129.8, 208.0), (-102.8, 154.3)])],
            # The street that dips below the railway: from ramp to ramp
            "underpass": [(-44.5, 384.3), (44.5, 470.6)],
        },
    },
    "YK": {
        "lon": 110.363213, "lat": -7.789663, "heading": -4.61, "origin": (-17.8, 0.0),
        "keep_out": [(-12.0, -400.0, 80.0, 400.0), (-30.0, -75.0, -8.0, 114.0), (-45.0, 7.0, -28.0, 33.0)],
        "bounds": (-250.0, -300.0, 330.0, 300.0),
    },
    "SLO": {
        "lon": 110.821304, "lat": -7.557055, "heading": 12.25, "origin": (-14.8, 0.0),
        "keep_out": [(-12.0, -400.0, 64.0, 400.0), (-28.0, -88.0, -8.0, 28.0), (-37.0, 4.0, -26.0, 15.0), (-39.0, -54.0, -26.0, -29.0)],
        "bounds": (-250.0, -300.0, 330.0, 300.0),
    },
    "SMT": {
        "lon": 110.427830, "lat": -6.964453, "heading": 40.35, "origin": (-18.7, 0.0),
        "keep_out": [(-12.0, -400.0, 62.0, 400.0), (-34.0, -93.0, -8.0, 89.0), (-40.0, 1.0, -31.0, 22.0)],
        "bounds": (-250.0, -300.0, 330.0, 300.0),
    },
    "SGU": {
        "lon": 112.751986, "lat": -7.265446, "heading": 85.03, "origin": (37.4, 0.0),
        "keep_out": [(-12.0, -400.0, 72.0, 400.0), (-47.0, -38.0, -8.0, 69.0), (-55.0, 6.0, -44.0, 30.0)],
        "widen": (46.0, 26.0),
        "bounds": (-250.0, -300.0, 330.0, 300.0),
    },
    "SBI": {
        "lon": 112.731152, "lat": -7.248241, "heading": 39.90, "origin": (-18.0, 0.0),
        "keep_out": [(-12.0, -400.0, 66.0, 400.0), (-34.0, -84.0, -8.0, 72.0), (-52.0, -40.0, -30.0, 14.0)],
        "widen": (36.0, 16.0),
        "bounds": (-250.0, -300.0, 330.0, 300.0),
    },
    "JNG": {
        "lon": 106.870286, "lat": -6.214898, "heading": 0.63, "origin": (21.3, 0.0),
        "keep_out": [(-12.0, -400.0, 66.0, 400.0), (-30.0, -50.0, -8.0, 38.0)],
        "bounds": (-250.0, -300.0, 330.0, 300.0),
    },
    "BOO": {
        "lon": 106.790314, "lat": -6.595593, "heading": 84.13, "origin": (41.0, -147.0),
        "keep_out": [(-12.0, -400.0, 80.0, 400.0), (-32.0, -48.0, -8.0, 48.0)],
        "widen": (44.0, 24.0),
        "bounds": (-250.0, -300.0, 330.0, 300.0),
    },
    "SI": {
        "lon": 106.929625, "lat": -6.924965, "heading": 165.99, "origin": (-15.0, 0.0),
        "keep_out": [(-12.0, -400.0, 66.0, 400.0), (-27.0, -36.0, -8.0, 36.0)],
        "widen": (16.0, 30.0),
        "bounds": (-250.0, -300.0, 330.0, 300.0),
    },
    "CLP": {
        "lon": 109.007058, "lat": -7.736086, "heading": 89.83, "origin": (-11.0, 0.0),
        "keep_out": [(-12.0, -400.0, 66.0, 400.0), (-33.0, -48.0, -8.0, 46.0)],
        "widen": (22.0, 24.0),
        "bounds": (-250.0, -300.0, 330.0, 300.0),
    },
    "TNG": {
        "lon": 106.631991, "lat": -6.176753, "heading": 179.98, "origin": (-15.6, 0.0),
        "keep_out": [(-12.0, -400.0, 66.0, 400.0), (-34.0, -34.0, -8.0, 34.0)],
        "widen": (30.0, 14.0),
        "bounds": (-250.0, -300.0, 330.0, 300.0),
    },
    "BST": {
        "lon": 106.652944, "lat": -6.127133, "heading": 201.0, "origin": (16.9, -264.0),
        "keep_out": [(-12.0, -136.0, 60.0, 400.0), (-28.0, -290.0, 60.0, -130.0)],
        "bounds": (-250.0, -430.0, 330.0, 300.0),
    },
}

ROAD_WIDTH_M = {
    "primary": 11.0, "secondary": 8.5, "tertiary": 8.0, "residential": 5.5, "living_street": 4.0,
    "service": 4.0, "unclassified": 5.5, "pedestrian": 6.0, "footway": 2.0,
}
PAVED_FOR_WALKING = {"pedestrian", "footway"}
THEMES = {
    "building": ("buildings", ["num_floors", "class", "height"]),
    "segment": ("transportation", ["class", "subtype"]),
    "water": ("base", ["class"]),
    "land": ("base", ["class"]),
}


def read_osm_rows(kind, bbox):
    """Reads the rows of one Overture type inside a lon/lat box, using row group statistics."""
    theme, columns = THEMES[kind]
    west, south, east, north = bbox
    options = {"anonymous": True, "region": "us-west-2"}
    if os.environ.get("HTTPS_PROXY"):
        options["proxy_options"] = os.environ["HTTPS_PROXY"]
    if os.environ.get("SSL_CERT_FILE"):
        options["tls_ca_file_path"] = os.environ["SSL_CERT_FILE"]
    s3 = pafs.S3FileSystem(**options)
    base = f"{BUCKET}/release/{RELEASE}/theme={theme}/type={kind}"
    paths = [f.path for f in s3.get_file_info(pafs.FileSelector(base)) if f.size]

    def matching_groups(path):
        meta = pq.ParquetFile(s3.open_input_file(path)).metadata
        names = [meta.schema.column(i).path for i in range(meta.num_columns)]
        index = {k: names.index(f"bbox.{k}") for k in ("xmin", "xmax", "ymin", "ymax")}
        groups = []
        for g in range(meta.num_row_groups):
            s = {k: meta.row_group(g).column(i).statistics for k, i in index.items()}
            if s["xmin"].min <= east and s["xmax"].max >= west and s["ymin"].min <= north and s["ymax"].max >= south:
                groups.append(g)
        return path, groups

    with ThreadPoolExecutor(16) as pool:
        hits = [h for h in pool.map(matching_groups, paths) if h[1]]
    rows = []
    for path, groups in hits:
        source = pq.ParquetFile(s3.open_input_file(path))
        for batch in source.iter_batches(row_groups=groups, columns=["id", "bbox", "geometry", "sources", *columns]):
            b = batch.column("bbox")
            inside = pc.and_(
                pc.and_(pc.less_equal(pc.struct_field(b, "xmin"), east), pc.greater_equal(pc.struct_field(b, "xmax"), west)),
                pc.and_(pc.less_equal(pc.struct_field(b, "ymin"), north), pc.greater_equal(pc.struct_field(b, "ymax"), south)),
            )
            for row in batch.filter(inside).to_pylist():
                if {s["dataset"] for s in row["sources"] or []} == {"OpenStreetMap"}:
                    row["geometry"] = shapely.from_wkb(row["geometry"])
                    rows.append(row)
    return sorted(rows, key=lambda r: r["id"])


def make_projection(cfg):
    """Longitude/latitude to the game's ground plane (x, z)."""
    a = math.radians(cfg["heading"])
    kx, ky = 111320 * math.cos(math.radians(cfg["lat"])), 110574
    ox, oz = cfg["origin"]
    split, extra = cfg.get("widen", (math.inf, 0.0))

    def to_game(coords):
        east = (coords[:, 0] - cfg["lon"]) * kx
        north = (coords[:, 1] - cfg["lat"]) * ky
        along = east * math.cos(a) + north * math.sin(a)
        left = -east * math.sin(a) + north * math.cos(a)
        x = left + ox
        return np.column_stack([x + extra * (x > split), along + oz])

    return lambda geometry: shapely.transform(geometry, to_game)


def flat(coords):
    """Decimetre integers: x0, z0, x1, z1, ..."""
    return [int(round(v * 10)) for point in coords for v in point]


def polygons(geometry):
    return [p for p in shapely.get_parts(geometry) if p.geom_type == "Polygon" and not p.is_empty]


def estimate_floors(row, area):
    """OpenStreetMap knows the floors of few buildings here; the rest is a guess from the footprint."""
    if row["num_floors"]:
        return min(int(row["num_floors"]), 40)
    roll = zlib.crc32(row["id"].encode()) % 100
    if area < 45:
        return 1 if roll < 55 else 2
    if area < 160:
        return 2 if roll < 60 else 3
    if area < 900:
        return 2 if roll < 35 else 3 if roll < 80 else 4
    return 2 if roll < 40 else 3


def smooth_river(points, step=6.0):
    """Catmull-Rom curve through (x, z, half width), with a point about every `step` metres."""
    p = np.array(points, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        count = max(1, round(math.hypot(*(c - b)[:2]) / step))
        for i in range(count):
            t = i / count
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3))
    out.append(p[-2])
    return np.array(out)


def regions_of(cfg, to_game):
    """
    Regions of the ground as (area, keep_out, projection), and the river of a station that has a
    valley: then the far side of the river is a region of its own, pulled closer.
    """
    area = box(*cfg["bounds"])
    keep_out = shapely.union_all([box(*r) for r in cfg["keep_out"]])
    valley = cfg.get("valley")
    if not valley:
        return [(area, keep_out, to_game)], None
    river = smooth_river(valley["river"])
    line = shapely.LineString(river[:, :2])
    gap = shapely.union_all([
        shapely.LineString([a[:2], b[:2]]).buffer(max(a[2], b[2]) + 2.5) for a, b in zip(river, river[1:])
    ])
    x0, z0, x1, z1 = valley["bounds"]
    south = shapely.Polygon([*line.coords, (x1, z1), (x0, z1)])
    street = shapely.LineString(valley["underpass"]).buffer(6.5, cap_style="flat")
    far_keep_out = shapely.union_all([gap, street, *(box(*r) for r in valley["keep_out"])])
    move = valley["shift"]
    return [
        (area.difference(south), shapely.union_all([keep_out, gap]), to_game),
        (south, far_keep_out, lambda geometry: shapely.transform(to_game(geometry), lambda c: c + move)),
    ], river


def build(station_id):
    cfg = STATIONS[station_id]
    to_game = make_projection(cfg)
    margin = 0.009 if "valley" in cfg else 0.0048
    bbox = (cfg["lon"] - margin, cfg["lat"] - margin, cfg["lon"] + margin, cfg["lat"] + margin)
    regions, river = regions_of(cfg, to_game)

    buildings = []
    for row in read_osm_rows("building", bbox):
        for part, area, keep_out in ((p, *r[:2]) for r in regions for p in polygons(r[2](row["geometry"]))):
            if not area.contains(part.centroid) or part.area < 12 or part.intersects(keep_out):
                continue
            outline = part.simplify(0.6)
            if outline.geom_type != "Polygon" or outline.area < 12:
                continue
            frame = shapely.minimum_rotated_rectangle(outline)
            is_pitched = outline.area / frame.area > 0.88 and outline.area < 700
            ring = shapely.orient_polygons(frame if is_pitched else outline).exterior.coords[:-1]
            buildings.append([estimate_floors(row, outline.area), int(is_pitched), flat(ring)])

    roads = []
    for row in read_osm_rows("segment", bbox):
        width = ROAD_WIDTH_M.get(row["class"])
        if row["subtype"] != "road" or not width:
            continue
        lines = [to(row["geometry"]).intersection(area).difference(blocked.buffer(width / 2)) for area, blocked, to in regions]
        for part in (part for line in lines for part in shapely.get_parts(line)):
            if part.geom_type == "LineString" and part.length > 1:
                roads.append([int(width * 10), int(row["class"] in PAVED_FOR_WALKING), flat(part.simplify(0.3).coords)])

    water = []
    for row in read_osm_rows("water", bbox):
        for part in (p for area, blocked, to in regions for p in polygons(to(row["geometry"]).intersection(area).difference(blocked))):
            if part.area > 60:
                water.append(flat(shapely.orient_polygons(part.simplify(0.4)).exterior.coords[:-1]))

    trees = []
    for row in read_osm_rows("land", bbox):
        for area, blocked, to in regions:
            shape = to(row["geometry"])
            found = []
            if row["class"] == "tree" and shape.geom_type == "Point":
                found = [shape]
            elif row["class"] == "tree_row" and shape.geom_type == "LineString":
                found = [shape.interpolate(d) for d in np.arange(0, shape.length, 9.0)]
            trees += [t for t in found if area.contains(t) and not blocked.contains(t)]

    os.makedirs(OUT_DIR, exist_ok=True)
    path = os.path.normpath(os.path.join(OUT_DIR, f"{station_id}.json"))
    data = {
        "attribution": "(c) OpenStreetMap contributors, ODbL 1.0, via Overture Maps",
        "buildings": buildings, "roads": roads, "water": water,
        "trees": flat([(t.x, t.y) for t in trees]),
    }
    if river is not None:
        data["roads"] += [[int(width * 10), 0, flat(line)] for width, line in cfg["valley"]["links"]]
        data["valley"] = {"river": flat(river), "underpass": flat(cfg["valley"]["underpass"])}
    with open(path, "w") as out:
        json.dump(data, out, separators=(",", ":"))
    print(f"{path}: {len(buildings)} buildings, {len(roads)} roads, {len(water)} water, {len(trees)} trees, "
          f"{os.path.getsize(path) / 1024:.0f} KB")


if __name__ == "__main__":
    for station in sys.argv[1:] or STATIONS:
        build(station)
