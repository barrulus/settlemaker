/*!
polygon-clipping
The MIT License (MIT)

Copyright (c) 2018 Mike Fogel <mike@fogel.ca> - covers everything not specially attributed to others below.

Copyright (c) 2016 Alexander Milevski <info@w8r.name> - covers all portions originally part of github:w8r/martinez, from which this project was forked on Febuary 2, 2018.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.


splaytree

The MIT License (MIT)

Copyright (c) 2019 Alexander Milevski <info@w8r.name>

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of
the Software, and to permit persons to whom the Software is furnished to do so,
subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.


robust-predicates
This is free and unencumbered software released into the public domain.

Anyone is free to copy, modify, publish, use, compile, sell, or
distribute this software, either in source code form or as a compiled
binary, for any purpose, commercial or non-commercial, and by any
means.

In jurisdictions that recognize copyright laws, the author or authors
of this software dedicate any and all copyright interest in the
software to the public domain. We make this dedication for the benefit
of the public at large and to the detriment of our heirs and
successors. We intend this dedication to be an overt act of
relinquishment in perpetuity of all present and future rights to this
software under copyright law.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS BE LIABLE FOR ANY CLAIM, DAMAGES OR
OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE,
ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR
OTHER DEALINGS IN THE SOFTWARE.

For more information, please refer to <http://unlicense.org>
*/
import polygonClipping from 'polygon-clipping';
import { Point } from '../types/point.js';
import { coverageExceeded, WaterContextError } from '../input/water-context.js';

interface WaterDomain { radius: number; paths: Point[][]; rings: Point[][]; polygons: Point[][][]; segments: Array<[Point, Point]>; }
const domains = new WeakMap<Point[][], WaterDomain>();
const ringDomains = new WeakMap<Point[], number>();
const same = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) < 1e-7;

type Sweep = (point: polygonClipping.Pair) => polygonClipping.Pair;
const reverseX: Sweep = ([x, y]) => [-x, y];
const north: Sweep = ([x, y]) => [-y, x];
const south: Sweep = ([x, y]) => [y, -x];

/** Nearly coincident joins can defeat a left-to-right clipping sweep.
 * Retry from the other three directions by swapping and negating axes.
 * These transforms are exact in floating point, including at survey cuts.
 * Reversing a reflected ring restores exterior and hole winding. */
export function clipWater(operation: 'union' | 'difference', polygons: polygonClipping.MultiPolygon,
  mode: 'survey' | 'trial' = 'survey'): polygonClipping.MultiPolygon {
  if (!polygons.length) return [];
  const clip = (water: polygonClipping.MultiPolygon) => polygonClipping[operation](water[0], ...water.slice(1));
  try {
    return clip(polygons);
  } catch {
    // Optional excavations and trial river mouths can be rejected cheaply.
    if (mode === 'survey') {
      for (const [forward, inverse] of [[north, south], [reverseX, reverseX], [south, north]]) {
        try {
          const result = clip(polygons.map(poly => poly.map(ring => ring.map(forward))));
          return result.map(poly => poly.map(ring => {
            const restored = ring.map(inverse);
            return forward === reverseX ? restored.reverse() : restored;
          }));
        } catch { /* Try the next sweep. */ }
      }
    }
    throw new WaterContextError('water-context-invalid', operation === 'union'
      ? 'Water polygon union could not be constructed.' : 'Dry ground could not be separated from water.');
  }
}

// Final waterfront inference and the physical planner use distinct Point
// objects for the same coast and rivers. The inferred coastline belongs to
// that one request. Verify every vertex, including the generated banks,
// before reusing a union. The radius-dependent clipping paths are rebuilt.
type SurveyKey = { x: number; y: number }[][];
const surveys = new WeakMap<SurveyKey, { source: polygonClipping.MultiPolygon; union: polygonClipping.MultiPolygon }>();

// FMG clips adjacent survey tiles independently. Round-off can leave a slit
// across open water, which then looks like the closest bank. Match coordinates
// per axis: a long tile edge can meet several shorter ones at a T-junction.
function alignSurveyTiles(source: polygonClipping.MultiPolygon): polygonClipping.MultiPolygon {
  if (source.length < 2) return source;
  // A five-decimal survey vertex can be up to 5 micrometres off the
  // corresponding clip intersection. Limit snapping to overlapping cuts
  // from different rings, well inside the bank ownership tolerance.
  const tolerance = 5.01e-6;
  type Edge = { ring: polygonClipping.Ring; a: polygonClipping.Pair; b: polygonClipping.Pair;
    level: number; start: number; end: number };
  const cuts: Edge[][] = [[], []];
  for (const [ring] of source) {
    let a = ring[ring.length - 1];
    for (const b of ring) {
      const dx = Math.abs(a[0] - b[0]), dy = Math.abs(a[1] - b[1]);
      if (Math.min(dx, dy) < tolerance && Math.max(dx, dy) > tolerance) {
        const axis = dx < dy ? 0 : 1;
        cuts[axis].push({ ring, a, b, level: Math.min(a[axis], b[axis]),
          start: Math.min(a[1 - axis], b[1 - axis]), end: Math.max(a[1 - axis], b[1 - axis]) });
      }
      a = b;
    }
  }
  const ends = new Set<polygonClipping.Pair>();
  for (const edges of cuts) {
    edges.sort((a, b) => a.level - b.level);
    // Sweep intervals along each cut so long rows of tiles stay O(n log n).
    for (let i = 0; i < edges.length;) {
      let j = i + 1;
      while (j < edges.length && edges[j].level - edges[i].level < tolerance) j++;
      const row = edges.slice(i, j).sort((a, b) => a.start - b.start);
      i = j;
      for (let first = 0; first < row.length;) {
        let end = row[first].end, next = first + 1, shared = false;
        while (next < row.length && row[next].start < end) {
          shared ||= row[next].ring !== row[first].ring;
          end = Math.max(end, row[next++].end);
        }
        if (shared) for (let k = first; k < next; k++) ends.add(row[k].a).add(row[k].b);
        first = next;
      }
    }
  }
  if (!ends.size) return source;
  const [xs, ys] = [0, 1].map(axis => {
    const values = new Set(Array.from(ends, point => point[axis]));
    const matches = new Map<number, number>();
    let anchor = -Infinity;
    for (const value of [...values].sort((a, b) => a - b)) {
      if (value - anchor < tolerance) matches.set(value, anchor);
      else anchor = value;
    }
    return matches;
  });
  if (!xs.size && !ys.size) return source;
  // Keep the exact survey for cache validation and bank ownership.
  return source.map(([ring]) => {
    const first = ring[0], last = ring.at(-1);
    if (last && first[0] === last[0] && first[1] === last[1] && (ends.has(first) || ends.has(last))) {
      ends.add(first).add(last);
    }
    return [ring.map(p => ends.has(p) ? [xs.get(p[0]) ?? p[0], ys.get(p[1]) ?? p[1]] : p)];
  });
}

function surveyUnion(water: Point[][], mode: 'survey' | 'trial', key?: SurveyKey): polygonClipping.MultiPolygon {
  const cached = key && mode === 'survey' && surveys.get(key);
  if (cached && cached.source.length === water.length && water.every((ring, i) => {
    const points = cached.source[i][0];
    return points.length === ring.length && ring.every((p, j) => p.x === points[j][0] && p.y === points[j][1]);
  })) return cached.union;
  const source: polygonClipping.MultiPolygon = water.map(r => [r.map(p => [p.x, p.y])]);
  const union = clipWater('union', alignSurveyTiles(source), mode);
  if (key && mode === 'survey') surveys.set(key, { source, union });
  return union;
}

/** Cache the dissolved union once per immutable site. Rings include their closing
 * point; exposed paths can be open where the survey square cuts the water. */
export function prepareWaterBoundary(water: Point[][], radius: number, mode: 'survey' | 'trial' = 'survey',
  surveyKey?: SurveyKey): void {
  const union = surveyUnion(water, mode, surveyKey);
  const polygons = union.map(poly => poly.map(r => r.map(([x, y]) => new Point(x, y))));
  storeBoundary(water, radius, polygons);
}

/** A local illustration may reshape exposed banks while retaining the
 * original body indices and survey limits for ownership checks. */
export function mapWaterBoundary(source: Point[][], water: Point[][], mapRing: (ring: Point[]) => Point[]) {
  const { radius, polygons } = domains.get(source)!;
  storeBoundary(water, radius, polygons.map(poly => poly.map(mapRing)));
}

function storeBoundary(water: Point[][], radius: number, polygons: Point[][][]) {
  const rings = polygons.flat();
  const paths: Point[][] = [];
  const crop = (a: Point, b: Point) => [a.x, a.y].some((v, axis) =>
    Math.abs(Math.abs(v) - radius) < 1e-6 && Math.abs(v - (axis === 0 ? b.x : b.y)) < 1e-6);
  for (const ring of rings) {
    const count = ring.length - 1;
    const cut = ring.slice(0, -1).findIndex((a, i) => crop(a, ring[i + 1]));
    if (cut < 0) { paths.push(ring); continue; }
    let path: Point[] = [];
    for (let k = 1; k <= count; k++) {
      const i = (cut + k) % count, a = ring[i], b = ring[i + 1];
      if (crop(a, b)) { if (path.length > 1) paths.push(path); path = []; }
      else { if (!path.length) path.push(a); path.push(b); }
    }
    if (path.length > 1) paths.push(path);
  }
  for (const ring of water) ringDomains.set(ring, radius);
  domains.set(water, { radius, paths, rings, polygons, segments: paths.flatMap(r => r.slice(1).map((b, i): [Point, Point] => [r[i], b])) });
}
export function waterBoundaryPaths(water: Point[][]): Point[][] {
  return domains.get(water)?.paths ?? water.filter(r => r.length > 1).map(r => same(r[0], r.at(-1)!) ? r : [...r, r[0]]);
}
export function waterBoundarySegments(water: Point[][]): Array<[Point, Point]> {
  return domains.get(water)?.segments ?? waterBoundaryPaths(water).flatMap(r => r.slice(1).map((b, i): [Point, Point] => [r[i], b]));
}
export function waterFillRings(water: Point[][]): Point[][] | undefined { return domains.get(water)?.rings; }
export function waterSurveyRadius(water: Point[][]): number { return domains.get(water)?.radius ?? Infinity; }
export function assertWaterQuery(water: Point[][], point: Point, margin = 0): void {
  const domain = domains.get(water);
  if (domain && Math.hypot(point.x, point.y) + margin > domain.radius + 1e-7) {
    coverageExceeded(Math.hypot(point.x, point.y) + margin);
  }
}

export function assertWaterRingQuery(ring: Point[], point: Point, margin: number): void {
  const radius = ringDomains.get(ring);
  if (radius !== undefined && Math.hypot(point.x, point.y) + margin > radius) {
    coverageExceeded(Math.hypot(point.x, point.y) + margin);
  }
}

export function waterFillPolygons(water: Point[][]): Point[][][] | undefined { return domains.get(water)?.polygons; }
