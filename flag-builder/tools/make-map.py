"""Turns a Natural Earth world map into map.js: one SVG path per UN region.

Run once (no packages needed, plain Python 3):
    python3 tools/make-map.py <countries-110m.json> <all.csv> > map.js

Sources (both downloaded by hand, not part of the game):
- countries-110m.json: Natural Earth 1:110m countries (public domain), via the npm package
  world-atlas 2.0.2 on cdn.jsdelivr.net. Format: TopoJSON.
- all.csv: github.com/lukes/ISO-3166-Countries-with-Regional-Codes (UN M49 regions per country code).

What happens:
1. TopoJSON stores borders once as "arcs" (shared by two neighbours), as whole numbers that
   each count from the previous point. Decoding = adding them up and scaling back to degrees.
2. Each point goes through the Natural Earth projection (degrees -> x/y on a flat map).
3. Countries are grouped by region; every region becomes one SVG path.
4. Per region a "focus circle" around its biggest piece of land and whatever lies close to it
   (so French Guiana, which belongs to France, doesn't stretch Western Europe across the ocean).
   The game draws it around small regions that would otherwise be hard to spot.
"""

import csv
import json
import math
import sys

WIDTH = 1000  # the SVG coordinate system; the browser scales it to any size
NEARBY = 120  # pieces whose centre is this close to the biggest piece count for the focus circle


def natural_earth(lon, lat):
    """Natural Earth projection (Šavrič et al. 2011), the same formula as d3's geoNaturalEarth1."""
    lam, phi = math.radians(lon), math.radians(lat)
    p2 = phi * phi
    p4 = p2 * p2
    x = lam * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)))
    y = phi * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)))
    return x, y


def decode_arcs(topo):
    """Delta-encoded whole numbers -> lists of (lon, lat)."""
    (sx, sy), (tx, ty) = topo['transform']['scale'], topo['transform']['translate']
    arcs = []
    for arc in topo['arcs']:
        x = y = 0
        points = []
        for dx, dy in arc:
            x += dx
            y += dy
            points.append((x * sx + tx, y * sy + ty))
        arcs.append(points)
    return arcs


def ring_points(ring, arcs):
    """A ring is a list of arc numbers; ~n (negative) means arc n backwards."""
    points = []
    for i in ring:
        arc = arcs[i] if i >= 0 else list(reversed(arcs[~i]))
        points.extend(arc if not points else arc[1:])  # the first point repeats the previous arc's last
    return points


def clip(ring, keep, cross):
    """Sutherland-Hodgman against one straight line: keep(p) says which side stays,
    cross(a, b) gives the point where the edge a-b crosses the line."""
    out = []
    for i, current in enumerate(ring):
        previous = ring[i - 1]
        if keep(current):
            if not keep(previous):
                out.append(cross(previous, current))
            out.append(current)
        elif keep(previous):
            out.append(cross(previous, current))
    return out


def at_lon(lon):
    """The point on edge a-b where the longitude equals lon."""
    def cross(a, b):
        t = (lon - a[0]) / (b[0] - a[0])
        return (lon, a[1] + t * (b[1] - a[1]))
    return cross


def split_at_antimeridian(ring):
    """Russia and Fiji cross the 180° line: in the data they jump from +180 to -180, which would
    draw a line across the whole map. Make the longitudes continuous, then cut at ±180."""
    unwrapped = [ring[0]]
    for lon, lat in ring[1:]:
        prev = unwrapped[-1][0]
        while lon - prev > 180:
            lon -= 360
        while lon - prev < -180:
            lon += 360
        unwrapped.append((lon, lat))
    low, high = min(p[0] for p in unwrapped), max(p[0] for p in unwrapped)
    if low >= -180 and high <= 180:
        return [ring]
    left_of_180 = lambda p: p[0] <= 180
    right_of_minus_180 = lambda p: p[0] >= -180
    if high > 180:  # sticks out on the right: keep the part up to 180, move the rest 360° to the left
        here = clip(unwrapped, left_of_180, at_lon(180))
        there = clip([(lon - 360, lat) for lon, lat in unwrapped], right_of_minus_180, at_lon(-180))
    else:  # sticks out on the left: the other way round
        here = clip(unwrapped, right_of_minus_180, at_lon(-180))
        there = clip([(lon + 360, lat) for lon, lat in unwrapped], left_of_180, at_lon(180))
    return [r for r in (here, there) if len(r) >= 3]


def area(points):
    """Shoelace formula: the area of a polygon from its corner points."""
    return abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(points, points[1:] + points[:1]))) / 2


def centre(points):
    xs, ys = [x for x, _ in points], [y for _, y in points]
    return (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2


def focus_circle(rings):
    """[x, y, radius] around the biggest ring and the rings near it."""
    biggest = max(rings, key=area)
    bx, by = centre(biggest)
    near = [r for r in rings if math.dist(centre(r), (bx, by)) <= NEARBY]
    xs = [x for r in near for x, _ in r]
    ys = [y for r in near for _, y in r]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    radius = max(math.dist((cx, cy), p) for r in near for p in r)
    return [round(cx), round(cy), round(radius)]


def polygons(geometry):
    if geometry['type'] == 'Polygon':
        return [geometry['arcs']]
    if geometry['type'] == 'MultiPolygon':
        return geometry['arcs']
    return []


def main(topo_path, csv_path):
    topo = json.load(open(topo_path, encoding='utf-8'))
    arcs = decode_arcs(topo)

    # Country code (as in the map, e.g. '372') -> region. The smallest UN level that has a name:
    # "Western Africa" and "Caribbean" are intermediate regions, "Northern Europe" is a sub-region.
    region_of = {}
    for row in csv.DictReader(open(csv_path, encoding='utf-8')):
        region_of[row['country-code']] = row['intermediate-region'] or row['sub-region']

    shapes = []  # (region, [rings of projected points])
    unknown = []
    for country in topo['objects']['countries']['geometries']:
        name = country.get('properties', {}).get('name', '?')
        if name == 'Antarctica':
            continue  # no game country there, and it takes a lot of room
        region = region_of.get(country.get('id'))
        if not region:
            unknown.append(name)
            region = 'other'
        rings = [
            [natural_earth(*p) for p in piece]
            for poly in polygons(country)
            for ring in poly
            for piece in split_at_antimeridian(ring_points(ring, arcs))
        ]
        shapes.append((region, rings))

    # Fit everything into WIDTH, with y downwards (SVG) instead of upwards (maps).
    xs = [x for _, rings in shapes for ring in rings for x, _ in ring]
    ys = [y for _, rings in shapes for ring in rings for _, y in ring]
    scale = WIDTH / (max(xs) - min(xs))
    height = round((max(ys) - min(ys)) * scale)

    paths = {}
    pieces = {}  # region -> rings in SVG coordinates, for the focus circle
    for region, rings in shapes:
        for ring in rings:
            points = []
            for x, y in ring:
                p = (round((x - min(xs)) * scale), round((max(ys) - y) * scale))
                if not points or p != points[-1]:  # whole pixels: drop points that land on the same spot
                    points.append(p)
            if len(points) < 3:
                continue  # an island smaller than a pixel
            d = 'M' + 'L'.join(f'{x} {y}' for x, y in points) + 'Z'
            paths[region] = paths.get(region, '') + d
            pieces.setdefault(region, []).append(points)

    if unknown:
        print(f'// No region found (drawn grey): {", ".join(sorted(unknown))}', file=sys.stderr)

    print('// Generated by tools/make-map.py from Natural Earth (public domain). Do not edit by hand.')
    print('// One SVG path per UN M49 region; "other" = places without a country code in the map data.')
    print(f'export const MAP_VIEWBOX = \'0 0 {WIDTH} {height}\';')
    print('export const MAP_REGIONS = {')
    for region in sorted(paths):
        print(f'  {json.dumps(region)}: {json.dumps(paths[region])},')
    print('};')
    print('// [x, y, radius] around the main part of each region')
    print('export const MAP_FOCUS = {')
    for region in sorted(pieces):
        print(f'  {json.dumps(region)}: {json.dumps(focus_circle(pieces[region]))},')
    print('};')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
