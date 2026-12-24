import type { AzgaarBurgInput } from './azgaar-input.js';
import { Point } from '../types/point.js';
import { nearestOnSegment } from '../generator/city-frontage.js';
import { shapeRiverJunctions } from '../village/rivers.js';

type River = NonNullable<AzgaarBurgInput['rivers']>[number];
type Transform = (p: Point) => Point;
type Join = { tributary: number; parent: number };
const point = (p: { x: number; y: number }) => new Point(p.x, p.y);

// FMG rounds each clipped path independently to centimetres. Even a wide
// bank overlap is insufficient evidence unless the centrelines coincide.
const tolerance = .02;
function nearest(end: Point, other: River, limit = Infinity, verticesOnly = false) {
  let best: Point | undefined;
  const line = other.centreline;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    if (end.x < Math.min(a.x, b.x) - limit || end.x > Math.max(a.x, b.x) + limit
      || end.y < Math.min(a.y, b.y) - limit || end.y > Math.max(a.y, b.y) + limit) continue;
    if (verticesOnly && i === line.length - 1) continue;
    const q = verticesOnly ? point(b) : nearestOnSegment(end, point(a), point(b));
    const d = Point.distance(end, q);
    if (d <= limit) { best = q; limit = d; }
  }
  return best;
}

/** Path indices distinguish disconnected clips of the same river. Only the
 * downstream end can be an outlet. Two outlets can share a position (e.g.
 * in a lake) and should travel together, but neither proves a receiving bank. */
export function riverNetwork(input: AzgaarBurgInput) {
  const rivers = input.rivers ?? [], connected = new Set<number>(), joins: Join[] = [];
  const pairs: [number, number][] = [];
  const neighbours = rivers.map(() => new Set<number>());
  const radius = input.waterContext?.status === 'measured' ? input.waterContext.surveyRadiusM : Infinity;
  rivers.forEach((r, tributary) => {
    if (!r.id) return;
    if (r.id === input.waterfront?.riverId) connected.add(tributary);
    const end = point(r.centreline.at(-1)!);
    // FMG clips a padded rectangle, so an authored confluence may fall
    // outside the guaranteed disc. Beyond it, accept only an interior
    // vertex, never an endpoint that merely lands across another segment.
    const outside = end.length > radius;
    if (Math.abs(end.length - radius) <= tolerance || outside && !r.courseSource) return;
    rivers.forEach((other, parent) => {
      if (!other.id || other.id === r.id || outside && !other.courseSource || !nearest(end, other, tolerance, outside)) return;
      if (Point.distance(end, point(other.centreline[0])) <= tolerance) return;
      neighbours[tributary].add(parent);
      neighbours[parent].add(tributary);
      if (Point.distance(end, point(other.centreline.at(-1)!)) > tolerance) joins.push({ tributary, parent });
      else if (tributary < parent) pairs.push([tributary, parent]);
    });
  });
  // Set iteration visits newly added entries, including indirect tributaries.
  for (const i of connected) for (const j of neighbours[i]) connected.add(j);
  // Two tributaries can enter the same trunk at the very same station.
  // In that case the trunk already supplies the receiving banks for both.
  const outlets = pairs.filter(([a, b]) => !joins.some(j => j.tributary === a || j.tributary === b));
  return { joins, connected, outlets };
}

/** Sample a local displacement even on very sparse FMG reaches. Additional
 * stations carry linearly interpolated survey widths. Leave straight chords
 * intact wherever the transform is rigid or has fallen away entirely. */
export function transformCourse(river: River, transform: Transform) {
  const points = river.centreline.map(point), centreline = [transform(points[0])];
  const widthsM = river.widthsM && [river.widthsM[0]];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const dx = b.x - a.x, dy = b.y - a.y;
    const steps = Math.min(512, Math.ceil(Math.sqrt(dx * dx + dy * dy) / 50));
    const end = transform(b);
    let previous = centreline.at(-1)!, current = previous;
    for (let j = 1; j <= steps; j++) {
      const fraction = j / steps;
      const next = j === steps ? end : transform(new Point(a.x + dx * fraction, a.y + dy * fraction));
      // Keep the last unchanged sample before each transition as well.
      // Otherwise a long chord starts bending outside the affected area.
      if (j > 1 && Point.distance(current, previous.add(next).scale(.5)) > 1e-7) {
        centreline.push(current);
        const t = (j - 1) / steps;
        if (widthsM) widthsM.push(river.widthsM![i - 1] * (1 - t) + river.widthsM![i] * t);
      }
      previous = current;
      current = next;
    }
    centreline.push(end);
    widthsM?.push(river.widthsM![i]);
  }
  return { ...river, centreline, ...(widthsM ? { widthsM } : {}) };
}

export function preserveRiverJunctions(input: AzgaarBurgInput, placed: River[], transform: Transform,
  seed: number, network = riverNetwork(input), trial = false): River[] {
  const { connected, joins, outlets } = network;
  const selected = input.waterfront?.riverId;
  const moving = placed !== input.rivers;
  const rivers = placed.map((r, i) => moving && connected.has(i) && r.id !== selected ? transformCourse(r, transform) : r);
  // The shared displacement preserves the source graph. Local bend refinement
  // or a shaped estuary on the selected channel can still shift the receiving
  // station. Ease the terminal reach onto that final course, parent first.
  const adjusted = new Set<number>();
  const adjust = (i: number) => {
    if (adjusted.has(i) || !connected.has(i) || rivers[i].id === selected) return;
    adjusted.add(i);
    const join = joins.find(j => j.tributary === i);
    if (!join) return;
    adjust(join.parent);
    const tip = point(rivers[i].centreline.at(-1)!);
    const delta = nearest(tip, rivers[join.parent])!.subtract(tip);
    if (delta.length <= tolerance) return;
    const reach = Math.max(200, delta.length * 4);
    rivers[i] = transformCourse(rivers[i], p => {
      const t = Math.min(1, Point.distance(p, tip) / reach);
      return p.add(delta.scale(1 - t * t * (3 - 2 * t)));
    });
  };
  if (moving) for (const { tributary } of joins) adjust(tributary);
  if (!trial && (joins.length || outlets.length)) {
    // Derived banks are keyed by river identity. Never cache them on the
    // source survey, including when it had no waterfront association.
    for (const i of [...joins.map(j => j.tributary), ...outlets.flat()]) {
      if (rivers[i] === input.rivers![i]) rivers[i] = { ...rivers[i] };
    }
    shapeRiverJunctions({ ...input, rivers }, joins, seed, outlets);
  }
  return rivers;
}
