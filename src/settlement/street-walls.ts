import { Point } from '../types/point.js';
import { boundsOfPoints, createBoundsIndex } from '../geom/bounds.js';
import { drySegments, nearestOnSegment } from '../generator/city-frontage.js';
import { clipHalfPlane } from '../village/dressing/parcel-cut.js';

export interface Segment {
  a: Point;
  b: Point;
}
interface Span {
  lo: number;
  hi: number;
}

const GATE_RADIUS = 3.5;
const VERGE = 2.6;

function arterial({ a, b }: Segment) {
  const axis = b.subtract(a).norm(),
    normal = axis.rotate90();
  const start = axis.dot(a),
    end = axis.dot(b),
    centre = normal.dot(a);
  const strip = (radius: number) => {
    const lo = start - radius,
      hi = end + radius;
    const p = axis.scale(lo).add(normal.scale(centre)),
      q = axis.scale(hi).add(normal.scale(centre));
    const offset = normal.scale(radius);
    return [p.subtract(offset), q.subtract(offset), q.add(offset), p.add(offset)];
  };
  return {
    normal,
    centre,
    surface: [strip(2.25)],
    gate: [strip(GATE_RADIUS)],
  };
}

type Road = ReturnType<typeof arterial>;

// Restore each block to just past its street centreline, so even staggered
// T-junctions dissolve in the union. Limit mitres at very acute corners.
function expand(poly: Point[], roads: Road[]): Point[] {
  const points = poly.filter((p, i) => Point.distance(p, poly[(i + 1) % poly.length]) > 1e-6);
  if (points.length < 3) return [];
  const normals = points.map((a, i) =>
    a
      .subtract(points[(i + 1) % points.length])
      .rotate90()
      .norm(),
  );
  let ring: Point[] = [];
  let prev = normals[normals.length - 1];
  for (const [i, p] of points.entries()) {
    const next = normals[i],
      scale = 1 + prev.dot(next);
    // Bevel mitres longer than 2.5 m, leaving clearance to other blocks
    // across a 2.9 m minor street. Both bevel tips lie on the offset lines.
    if (scale < 2 * (1.5 / 2.5) ** 2) {
      ring.push(p.add(prev.scale(1.5)).add(prev.rotate90().scale(2)));
      ring.push(p.add(next.scale(1.5)).subtract(next.rotate90().scale(2)));
    } else {
      ring.push(p.add(prev.add(next).scale(1.5 / scale)));
    }
    prev = next;
  }
  // Leave a wall along one-sided main roads, just outside the 4.5 m surface.
  for (const { normal, centre } of roads) {
    const projection = poly.map((p) => p.dot(normal) - centre);
    if (Math.min(...projection) >= VERGE) ring = clipHalfPlane(ring, -normal.x, -normal.y, -centre - VERGE);
    if (Math.max(...projection) <= -VERGE) ring = clipHalfPlane(ring, normal.x, normal.y, centre - VERGE);
  }
  return ring;
}

// Parameter interval of a -> b inside a convex neighbour. A shared outer
// edge is owned by the earlier cell, while opposed edges cancel on both.
function covered(a: Point, b: Point, cell: Point[], earlier: boolean): Span | undefined {
  let lo = 0,
    hi = 1,
    p = cell[cell.length - 1];
  for (const q of cell) {
    const dx = q.x - p.x,
      dy = q.y - p.y;
    const f = dx * (a.y - p.y) - dy * (a.x - p.x);
    const g = dx * (b.y - p.y) - dy * (b.x - p.x);
    if (Math.abs(f) < 1e-8 && Math.abs(g) < 1e-8) {
      if (!earlier && dx * (b.x - a.x) + dy * (b.y - a.y) > 0) return;
    } else if (f < 0 && g < 0) return;
    else if (f < 0) lo = Math.max(lo, f / (f - g));
    else if (g < 0) hi = Math.min(hi, f / (f - g));
    if (lo >= hi) return;
    p = q;
  }
  return { lo, hi };
}

// Bevels and tiny overlaps between offset cells often leave several
// corners within a metre of one another. Simplify before cutting gates
// and water so those openings remain exact. Keep the displacement below
// the block setback, even at a pointed corner.
function simplify(points: Point[]): Point[] {
  const kept = points.map((_, i) => i);
  // Check previously removed corners too, so a series of small steps
  // cannot pull a long replacement wall into the houses.
  const fits = (a: number, b: number) => {
    for (let j = (a + 1) % points.length; j !== b; j = (j + 1) % points.length) {
      const p = points[j];
      if (Point.distance(p, nearestOnSegment(p, points[a], points[b])) >= 1.2) return false;
    }
    return true;
  };
  let i = 0;
  while (kept.length > 3 && i < kept.length) {
    if (fits(kept.at(i - 1)!, kept[(i + 1) % kept.length])) {
      kept.splice(i, 1);
      i = Math.max(0, i - 1);
    } else i++;
  }
  return kept.map((j) => points[j]);
}

function perimeter(cells: Point[][]): Point[][] {
  const index = createBoundsIndex(cells.map((ring, value) => ({ value, bounds: boundsOfPoints(ring) })));
  const key = (p: Point) => Math.round(p.x * 1e6) + ',' + Math.round(p.y * 1e6);
  const edges = new Map<string, Segment[]>();
  const add = (a: Point, b: Point) => {
    const start = key(a);
    if (start === key(b)) return;
    const list = edges.get(start);
    if (list) list.push({ a, b });
    else edges.set(start, [{ a, b }]);
  };
  for (const [i, cell] of cells.entries()) {
    const nearby = index.query(boundsOfPoints(cell));
    let a = cell[cell.length - 1];
    for (const b of cell) {
      const cuts: Span[] = [];
      for (const j of nearby) {
        if (i === j) continue;
        const cut = covered(a, b, cells[j], j < i);
        if (cut) cuts.push(cut);
      }
      cuts.sort((u, v) => u.lo - v.lo);
      const at = (t: number) => new Point(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
      let t = 0;
      for (const { lo, hi } of cuts) {
        if (lo > t + 1e-8) add(at(t), at(lo));
        t = Math.max(t, hi);
      }
      if (t < 1 - 1e-8) add(at(t), b);
      a = b;
    }
  }

  // Trace the surviving directed edges. Enclosed courts wind backwards.
  const rings: Point[][] = [];
  const corner = (p: Point, a: Point, b: Point) =>
    Math.abs((a.x - p.x) * (b.y - a.y) - (a.y - p.y) * (b.x - a.x)) > 1e-7;
  for (const [start, outgoing] of edges)
    while (outgoing.length) {
      const ring: Point[] = [];
      let area = 0,
        current = start;
      do {
        const { a, b } = edges.get(current)!.pop()!;
        area += a.x * b.y - b.x * a.y;
        const p = ring.at(-1);
        if (!p || corner(p, a, b)) ring.push(a);
        current = key(b);
        if (current !== start && !edges.get(current)?.length) {
          // Never close a numerically broken chain through a block.
          rings.push([...ring, b]);
          break;
        }
      } while (current !== start);
      if (current !== start || area <= 0 || ring.length < 3) continue;
      if (!corner(ring.at(-1)!, ring[0], ring[1])) ring.shift();
      const points = simplify(ring).map(
        (p) => new Point(Math.round(p.x * 1e6) / 1e6, Math.round(p.y * 1e6) / 1e6),
      );
      rings.push([...points, points[0]]);
    }
  return rings;
}

// Restore the street between facing block edges, including those left by
// the continuation of a road beyond a bend or a quay. Work in the frame
// of the first edge so a long frontage can meet several shorter ones.
function joins(cells: Point[][], water: Point[][]): Point[][] {
  // Allow for a main street plus the wedge between two bearings.
  // Wider gaps remain outside the fortifications.
  const width = 13;
  const index = createBoundsIndex(cells.map((cell, value) => ({ value, bounds: boundsOfPoints(cell) })));
  const result: Point[][] = [];
  for (const [i, cell] of cells.entries()) {
    let a = cell[cell.length - 1];
    for (const b of cell) {
      const dir = b.subtract(a),
        axis = dir.norm(),
        normal = axis.rotate90();
      for (const j of index.query(boundsOfPoints([a, b], width))) {
        if (j <= i) continue;
        const other = cells[j];
        for (let k = 0; k < other.length; k++) {
          const p = other[k].subtract(a),
            q = other[(k + 1) % other.length].subtract(a);
          const start = q.dot(axis),
            end = p.dot(axis);
          const lo = Math.max(0, start),
            hi = Math.min(dir.length, end);
          if (hi - lo < 1 || end - start < 0.82 * Point.distance(p, q)) continue;
          const slope = (p.dot(normal) - q.dot(normal)) / (end - start);
          const side = (t: number) => q.dot(normal) + slope * (t - start);
          const u = side(lo),
            v = side(hi);
          if (Math.min(u, v) < -width || Math.max(u, v) > -0.02) continue;
          const x = a.add(axis.scale(lo)),
            y = a.add(axis.scale(hi));
          // Extend 10 cm into both blocks for a clean union.
          const strip = [
            y.add(normal.scale(0.1)),
            x.add(normal.scale(0.1)),
            x.add(normal.scale(u - 0.1)),
            y.add(normal.scale(v - 0.1)),
          ];
          if (
            water.length &&
            strip.some((p, k) => {
              const q = strip[(k + 1) % 4];
              return drySegments(p, q, water)[0]?.[1] !== q;
            })
          )
            continue;
          result.push(strip);
        }
      }
      a = b;
    }
  }
  return result;
}

/** Fortify the outside of the developed blocks, leaving enclosed courts open. */
export function streetWalls(blocks: { polygon: Point[] }[], links: Segment[], water: Point[][]): Segment[] {
  const roads = links.filter((l) => Point.distance(l.a, l.b) > 1e-6).map(arterial);
  const index = createBoundsIndex(roads.map((value) => ({ value, bounds: boundsOfPoints(value.gate[0]) })));
  const cells: Point[][] = [];
  for (const { polygon } of blocks) {
    if (polygon.length < 3) continue;
    const nearby = index.query(boundsOfPoints(polygon, 1.5));
    const ring = expand(polygon, nearby);
    if (ring.length < 3) continue;
    cells.push(ring);
  }
  cells.push(...joins(cells, water));
  const walls: Segment[] = [];
  for (const points of perimeter(cells)) {
    for (let i = 1; i < points.length; i++) {
      const start = points[i - 1],
        end = points[i];
      let parts = drySegments(start, end, water);
      for (const road of index.query(boundsOfPoints([start, end]))) {
        // Leave exposed verges intact, even at a bend where the next
        // road's gate envelope grazes the wall. Only a road surface that
        // meets the wall needs a gate.
        const dry = drySegments(start, end, road.surface);
        if (dry.length === 1 && dry[0][0] === start && dry[0][1] === end) continue;
        parts = parts.flatMap(([a, b]) => drySegments(a, b, road.gate));
      }
      for (const [a, b] of parts) if (Point.distance(a, b) > 0.01) walls.push({ a, b });
    }
  }
  return walls;
}
