import { Point } from '../types/point.js';
import { boundsOfPoints, createBoundsIndex } from '../geom/bounds.js';
import { pointInPolygon } from '../geom/point-in-polygon.js';

export function createWaterIndex(water: Point[][]) {
  return createBoundsIndex(water.flatMap(r => r.map((a, i) => {
    const b = r[(i + 1) % r.length];
    return { value: { a, b }, bounds: boundsOfPoints([a, b]) };
  })));
}

const indexes = new WeakMap<Point[][], ReturnType<typeof createWaterIndex>>();

/** Only index immutable model geometry. Temporary parcel exclusions and
 * caller-owned arrays are mutable and must keep using the exact scan. */
export function snapshotWaterRings(source: Point[][]): Point[][] {
  const water = source.filter(ring => ring.length >= 3).map(ring => {
    const points = ring.map(p => Object.freeze(new Point(p.x, p.y)));
    Object.freeze(points);
    return points;
  });
  Object.freeze(water);
  // Tiny rings are faster to scan than to query and sort.
  if (water.reduce((n, r) => n + r.length, 0) >= 64) {
    indexes.set(water, createWaterIndex(water));
  }
  return water;
}

export function waterIndex(water: Point[][]) {
  return indexes.get(water);
}

/** Point-in-polygon parity over the whole water domain. Use precisely the
 * same half-open rule and arithmetic direction as pointInPolygon. */
export function inWater(p: Point, water: Point[][]): boolean {
  const index = indexes.get(water);
  let wet = false;
  if (!index) {
    for (const ring of water) if (pointInPolygon(p, ring)) wet = !wet;
  } else {
    for (const { a, b } of index.query({ min_x: p.x, max_x: Infinity, min_y: p.y, max_y: p.y })) {
      if ((b.y > p.y) !== (a.y > p.y) && p.x < (a.x - b.x) * (p.y - b.y) / (a.y - b.y) + b.x) wet = !wet;
    }
  }
  return wet;
}
