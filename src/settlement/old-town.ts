import { Point } from '../types/point.js';
import { SeededRandom } from '../utils/random.js';
import { boundsOfPoints } from '../geom/bounds.js';
import type { createWaterIndex } from '../generator/water-index.js';
import { nearestOnSegment } from '../generator/city-frontage.js';
import { clipHalfPlane, polygonArea } from '../village/dressing/parcel-cut.js';
import type { Segment } from './street-walls.js';

// Keep a continuous strip of clear ground for the curtain, its towers
// and patrol path. Only the main approaches pass through this strip.
const verge = 5.5;
// Gross area includes lanes, courts, the market and the wall itself.
// Use the same estimate when choosing a port site and fitting its walls.
export function oldTownRadius(houses: number) {
  return Math.max(34, Math.sqrt((houses * 91) / Math.PI) + Math.max(0, 10 - houses * 0.04));
}

export function oldTown(
  core: Point,
  houses: number,
  seed: number,
  heading: number,
  edges: ReturnType<typeof createWaterIndex>,
  limit: number,
) {
  const radius = Math.min(oldTownRadius(houses), (limit - core.length - 5) / 2);
  if (radius < 20) return;
  const rng = new SeededRandom(seed);
  const unit = (angle: number) => new Point(Math.cos(angle), Math.sin(angle));
  const banks = edges
    .query(boundsOfPoints([core], 2 * radius + 18))
    .map((e) => ({ ...e, distance: Point.distance(core, nearestOnSegment(core, e.a, e.b)) }))
    .sort((a, b) => a.distance - b.distance);
  const frame = Array.from({ length: 8 }, (_, i) => ({
    n: unit(heading + ((i + 0.53 * rng.float()) * 2 * Math.PI) / 8),
    reach: radius * (0.76 + rng.float() * 0.34),
  }));
  // Prefer a compact site. In a river bend or beside a dock, try extending
  // inland while keeping the market on its original spot inside the walls.
  let ring: Point[] = [],
    best = 0;
  for (let i = -1; i < (banks.length ? 12 : 0); i++) {
    const shift = i < 0 ? new Point() : unit(heading + (i * Math.PI) / 6).scale(0.62 * radius);
    const centre = core.add(shift);
    const r = radius * 2;
    let poly = [new Point(-r, -r), new Point(r, -r), new Point(r, r), new Point(-r, r)].map((p) =>
      core.add(p),
    );
    for (const { n, reach } of frame) poly = clipHalfPlane(poly, n.x, n.y, centre.dot(n) + reach);
    const full = polygonArea(poly);
    // Every nearby bank segment is separated from the entire enclosure by
    // one plane. This also excludes channels wholly inside the initial frame.
    for (const { a, b, distance } of banks) {
      const clearance = Math.min(17, distance * 0.45);
      if (clearance < 4) return;
      const tangent = b.subtract(a).rotate90().norm();
      if (a.subtract(core).dot(tangent) < 0) tangent.scaleEq(-1);
      const normals = [
        tangent,
        nearestOnSegment(centre, a, b).subtract(centre).norm(),
        nearestOnSegment(core, a, b).subtract(core).norm(),
      ];
      let retained: Point[] | undefined,
        largest = 0;
      for (const n of normals) {
        const d = Math.min(a.dot(n), b.dot(n)) - clearance;
        if (d - core.dot(n) < Math.min(20, distance * 0.5)) continue;
        if (poly.every((p) => p.dot(n) <= d)) {
          retained = poly;
          break;
        }
        const candidate = clipHalfPlane(poly, n.x, n.y, d);
        const area = polygonArea(candidate);
        if (area > largest) {
          retained = candidate;
          largest = area;
        }
      }
      if (!retained) return;
      poly = retained;
    }
    const size = polygonArea(poly);
    const score = size * (i < 0 ? 1.1 : 1);
    // Several inland shifts can retain the entire enclosure. Keep the
    // first when their areas agree to a square millimetre across engines.
    if (score > best + 1e-6) {
      best = score;
      ring = poly;
    }
    if (i < 0 && size > 0.88 * full) break;
  }
  if (best < 800) return;
  const walls: Segment[] = ring.map((a, i) => ({ a, b: ring[(i + 1) % ring.length] }));
  const planes = walls.map(({ a, b }) => {
    const n = a.subtract(b).rotate90().norm();
    return { n, d: a.dot(n) };
  });
  const bounds = boundsOfPoints(ring, verge);
  // Split before laying out the terraces. Each successive cut releases
  // an exterior piece and leaves the remainder for the next face.
  function divide(poly: Point[], emit: (piece: Point[], inside: boolean) => void) {
    if (planes.some(({ n, d }) => poly.every((p) => p.dot(n) >= d + verge))) {
      emit(poly, false);
      return;
    }
    let rest = poly;
    for (const { n, d } of planes) {
      if (!rest.length) return;
      if (rest.every((p) => p.dot(n) <= d - verge)) continue;
      const outer = clipHalfPlane(rest, -n.x, -n.y, -d - verge);
      if (polygonArea(outer) > 100) emit(outer, false);
      rest = clipHalfPlane(rest, n.x, n.y, d + verge);
    }
    // Inset only the inner piece. Cutting both sides on every pass
    // would leave empty strips extending far past the wall corners.
    for (const { n, d } of planes) {
      if (!rest.length) return;
      rest = clipHalfPlane(rest, n.x, n.y, d - verge);
    }
    if (polygonArea(rest) > 100) emit(rest, true);
  }
  // The shared frontages end at this same inset. Run a patrol lane
  // through their ends, keeping the strip between it and the towers free.
  let patrol = ring;
  for (const { n, d } of planes) {
    if (!patrol.length) break;
    patrol = clipHalfPlane(patrol, n.x, n.y, d - verge);
  }
  return { walls, bounds, divide, patrol };
}

// A settlement with no outbound road still needs a gate. Reserve a short
// local lane to the outer plots. Do not assign an additional FMG bearing.
export function gateApproach(
  core: Point,
  walls: Segment[],
  links: Segment[],
  clear: (a: Point, b: Point) => boolean,
) {
  const inside = (p: Point) =>
    walls.every(({ a, b }) => (b.x - a.x) * (p.y - a.y) >= (b.y - a.y) * (p.x - a.x));
  if (links.some(({ a, b }) => inside(a) !== inside(b))) return;
  const faces = walls.slice().sort((p, q) => Point.distance(q.a, q.b) - Point.distance(p.a, p.b));
  for (const length of [42, 18, 8]) {
    for (const { a, b } of faces) {
      const gate = a.add(b).scale(0.5);
      const end = gate.add(gate.subtract(core).norm(length));
      if (clear(core, end)) return { a: core, b: end, lane: true };
    }
  }
}
