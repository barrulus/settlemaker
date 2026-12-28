import { drySegments, nearestOnSegment } from '../generator/city-frontage.js';
import { indexOwnedWater, snapshotWaterRings } from '../generator/water-index.js';
import type { AzgaarBurgInput } from '../input/azgaar-input.js';
import { Point } from '../types/point.js';
import type { Site } from '../village/types.js';
import { mapWaterBoundary, waterBoundarySegments, waterFillRings } from '../village/water-boundary.js';
import { bankMatcher } from '../village/water-context.js';

interface Mouth {
  corner: Point;
  width: number;
  coast: Point;
  outlet: Point;
  downstream: Point;
}

export type MouthSite = Site & { mouths?: Mouth[] };

export function coastRingCount(site: Site, input: AzgaarBurgInput) {
  const context = input.waterContext;
  const approximation = input.coastlineGeometry === undefined && context?.status === 'measured' &&
    context.bodies.some(b => b.coastApproximation && b.distanceM <= context.surveyRadiusM);
  return input.coastlineGeometry?.length || (site.syntheticCoast || approximation ? 1 : 0);
}

export function channelWidth(input: AzgaarBurgInput, corner: Point, id?: string) {
  let width = 0, distance = Infinity;
  for (const { centreline, widthsM, widthM, id: river } of input.rivers ?? []) {
    if (id && river !== id) continue;
    for (const [i, p] of centreline.entries()) {
      const d = Math.hypot(p.x - corner.x, p.y - corner.y);
      if (d >= distance) continue;
      distance = d;
      width = widthsM?.[i] ?? widthM;
    }
  }
  return width;
}

/** Cut each lip of a river back into the dry corner, following the
 * actual bank on both sides. Work in metres across as many survey
 * segments as necessary, including across the closing point of a ring. */
export function shapeMouths(site: Site, input?: AzgaarBurgInput): MouthSite {
  const fills = waterFillRings(site.water);
  if (!input?.rivers?.length || !fills) return site;
  const count = coastRingCount(site, input);
  if (count < 1) return site;
  const onCoast = bankMatcher(site.water, Array.from({ length: count }, (_, i) => i));
  // Exclude the artificial closing edges across surveyed channels.
  const caps = site.water.slice(count).flatMap(r => {
    const n = r.length / 2;
    return [[r[0], r.at(-1)!], ...(Number.isInteger(n) ? [[r[n - 1], r[n]]] : [])];
  });
  const exposed = new Set(waterBoundarySegments(site.water).map(([a]) => a));
  const original = snapshotWaterRings(fills);
  const mouths: Mouth[] = [];
  function round(ring: Point[]) {
    const n = ring.length - 1;
    const points = ring.slice(0, n);
    const coast = points.map((a, i) => onCoast(a.add(ring[i + 1]).scale(0.5)));
    const index = (i: number) => (i + n) % n;
    const cuts = new Map<number, Point[]>();
    const reserved = new Map<number, number>();
    const removed = new Set<number>();
    for (const [i, corner] of points.entries()) {
      const prev = index(i - 1);
      if (coast[prev] === coast[i] || !exposed.has(points[prev]) || !exposed.has(corner)) continue;
      const riverEdge = coast[i] ? prev : i;
      const mid = points[riverEdge].add(ring[riverEdge + 1]).scale(0.5);
      if (caps.some(([a, b]) => Point.distance(mid, nearestOnSegment(mid, a, b)) < 1e-5)) continue;
      const width = channelWidth(input!, corner);
      // Water is on the left of the exposed edge. Infer the direction
      // towards open water from the bank, independent of station order.
      const bank = ring[riverEdge + 1].subtract(points[riverEdge]).norm();
      const outlet = corner.add(bank.rotate90().scale(width / 2));
      const downstream = outlet.add(bank.scale((coast[i] ? 1 : -1) * Math.max(180, width)));
      const mouth = { corner, width, coast: corner, outlet, downstream };
      mouths.push(mouth);
      const reach = Math.min(185, 7 + width, 7.5 * Math.sqrt(width));
      function trace(side: number, length: number) {
        let j = i;
        for (let step = 0; step < n; step++) {
          const k = index(j + side);
          const edge = side === 1 ? j : k;
          if (!exposed.has(points[edge]) || coast[edge] !== coast[side === 1 ? i : prev]) return;
          const v = points[k].subtract(points[j]);
          // Two mouths may share a short piece of land.
          if (reserved.has(edge) && length + reserved.get(edge)! >= v.length - 1) return;
          if (length < v.length) return { p: points[j].add(v.norm(length)), dir: v.norm(), j, edge, length };
          if (removed.has(k) || cuts.has(k)) return;
          length -= v.length;
          j = k;
        }
      }
      for (const scale of [1, 0.6, 0.3, 0.15]) {
        const a = trace(-1, reach * scale), b = trace(1, reach * scale);
        if (!a || !b || a.dir.rotate90().dot(b.dir) < 0.1) continue;
        // Tangent controls ease into both banks without a kink. Shrink
        // the cut if it encounters another bend, inlet or nearby island.
        const handle = reach * scale * 0.52;
        const u = a.p.subtract(a.dir.scale(handle)), v = b.p.subtract(b.dir.scale(handle));
        const arc = Array.from({ length: 21 }, (_, j) => {
          const t = j / 20, s = 1 - t;
          return a.p.scale(s ** 3).add(u.scale(3 * s * s * t)).add(v.scale(3 * s * t * t)).add(b.p.scale(t ** 3));
        });
        if (arc.slice(1).some((p, j) => {
          const dry = drySegments(arc[j], p, original);
          return dry.length !== 1 || dry[0][0] !== arc[j] || dry[0][1] !== p;
        })) continue;
        mouth.coast = coast[i] ? b.p : a.p;
        reserved.set(a.edge, a.length);
        reserved.set(b.edge, b.length);
        for (let j = a.j; j !== b.j; j = index(j + 1)) removed.add(j);
        removed.add(b.j);
        cuts.set(i, arc);
        break;
      }
    }
    if (!cuts.size) return ring;
    const shaped = points.flatMap((p, i) => cuts.get(i) ?? (removed.has(i) ? [] : [p]));
    return [...shaped, shaped[0]];
  }
  const water = indexOwnedWater(site.water.slice());
  mapWaterBoundary(site.water, water, round);
  if (!mouths.length) return site;
  const shorelines = waterBoundarySegments(water).filter(([a, b]) => onCoast(a.add(b).scale(0.5)));
  return { ...site, water, shorelines, mouths };
}

// The two sides of a mouth face opposite ways. Project the nearest
// river lip onto this quay's axis so reflecting the map swaps the arm.
export function riverSide(site: MouthSite, shore: Point, along: Point) {
  let side = 0, distance = Infinity;
  for (const { corner, coast, width } of site.mouths ?? []) {
    const d = Point.distance(shore, coast);
    if (d >= distance || d > Math.max(320, width)) continue;
    side = Math.sign(corner.subtract(shore).dot(along));
    distance = d;
  }
  return side;
}

/** Reserve an extension of the channel beyond each bank even when the
 * supplied river strip stops just inside the receiving water. */
export function inOutflow(site: MouthSite, p: Point, clearance: number) {
  return site.mouths?.some(({ width, outlet, downstream }) =>
    Point.distance(p, nearestOnSegment(p, outlet, downstream)) < width / 2 + clearance
  ) ?? false;
}
