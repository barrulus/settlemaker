import type { Model } from './model.js';
import type { Patch } from './patch.js';
import { Point } from '../types/point.js';
import { Polygon } from '../geom/polygon.js';
import { drySegments, overlapsWater, polygonsOverlap, nearestOnSegment, blocksAccess } from './city-frontage.js';
import { roadCorridor } from '../geom/road-corridor.js';
import { Harbour } from '../wards/harbour.js';

interface WetRun { length: number; before: number; after: number; start: Point; end: Point; straightened: Point[]; }
type DryIntervals = (a: Point, b: Point) => Array<[Point, Point]>;

/** Routes to neighbouring patches share long stretches of street. Keep
 * intersections for one planning pass only, in their original direction. */
function streetIntervals(water: Point[][]): DryIntervals {
  const streets = new WeakMap<Point, WeakMap<Point, Array<[Point, Point]>>>();
  return (a, b) => {
    let outgoing = streets.get(a);
    if (!outgoing) {
      outgoing = new WeakMap();
      streets.set(a, outgoing);
    }
    const cached = outgoing.get(b);
    if (cached) return cached;
    const intervals = drySegments(a, b, water);
    outgoing.set(b, intervals);
    return intervals;
  };
}

function crossing(path: Point[], dry: DryIntervals): WetRun | null {
  const runs: Array<{ wet: boolean; length: number; points: Point[] }> = [];
  const append = (wet: boolean, a: Point, b: Point) => {
    const length = Point.distance(a, b);
    if (length < 1e-6) return;
    if (runs.at(-1)?.wet === wet) { runs.at(-1)!.length += length; runs.at(-1)!.points.push(b); }
    else runs.push({ wet, length, points: [a, b] });
  };
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    let previous = a;
    for (const [start, end] of dry(a, b)) {
      append(true, previous, start); append(false, start, end); previous = end;
    }
    append(true, previous, b);
    if (runs.length > 3 || runs[0]?.wet) return null;
  }
  // Runs alternate. Exactly one dry approach, span and dry departure.
  if (runs.length !== 3) return null;
  const wet = runs[1], straightened: Point[] = [];
  for (const run of runs) for (const p of run.wet ? [run.points[0], run.points.at(-1)!] : run.points)
    if (!straightened.length || Point.distance(straightened.at(-1)!, p) > 1e-6) straightened.push(p);
  return { length: wet.length, before: runs[0].length, after: runs[2].length,
    start: wet.points[0], end: wet.points.at(-1)!, straightened };
}

/** Minimise the structural span locally; the mesh only supplies the dry road
 * approaches. A perpendicular bank projection avoids long diagonal bridges. */
function shortestBridge(path: Point[], run: WetRun, segments: Array<{ a: Point; b: Point }>, dry: DryIntervals,
  k: number, maxSpan: number, forbidden: Polygon[], border: Polygon): { path: Point[]; run: WetRun } | null {
  const direction = run.end.subtract(run.start).norm();
  const near = segments.filter(s => Point.distance(run.start, nearestOnSegment(run.start, s.a, s.b)) < 50 / k);
  const far = segments.filter(s => Point.distance(run.end, nearestOnSegment(run.end, s.a, s.b)) < 50 / k);
  const stations: Array<{ at: Point; tangent: Point }> = [];
  for (const s of near) for (const at of [nearestOnSegment(run.start, s.a, s.b), s.a, s.b]) {
    if (Point.distance(at, run.start) > 50 / k || stations.some(p => Point.distance(p.at, at) < 2 / k)) continue;
    stations.push({ at, tangent: s.b.subtract(s.a).norm() });
  }
  stations.sort((a, b) => Point.distance(a.at, run.start) - Point.distance(b.at, run.start));
  const pairs: Array<{ a: Point; b: Point; length: number }> = [];
  for (const station of stations.slice(0, 24)) for (const s of far) {
    const b = nearestOnSegment(station.at, s.a, s.b), span = b.subtract(station.at), length = span.length;
    if (length < run.length * .5 || length > maxSpan || Point.distance(b, run.end) > 50 / k) continue;
    const axis = span.norm(), tangent = s.b.subtract(s.a).norm();
    if (axis.dot(direction) < .5 || Math.abs(axis.dot(station.tangent)) > .35 || Math.abs(axis.dot(tangent)) > .35) continue;
    pairs.push({ a: station.at, b, length });
  }
  pairs.sort((a, b) => a.length - b.length
    || Point.distance(a.a, run.start) + Point.distance(a.b, run.end) - Point.distance(b.a, run.start) - Point.distance(b.b, run.end));
  const startIndex = path.findIndex(p => Point.distance(p, run.start) < 1e-5);
  const endIndex = path.findIndex(p => Point.distance(p, run.end) < 1e-5);
  if (startIndex < 1 || endIndex < 0 || endIndex >= path.length - 1) return null;
  for (const pair of pairs.slice(0, 48)) {
    const axis = pair.b.subtract(pair.a).norm(), landing = 5 / k;
    const a = pair.a.subtract(axis.scale(landing)), b = pair.b.add(axis.scale(landing));
    const trial = [...path.slice(0, startIndex), a, b, ...path.slice(endIndex + 1)];
    const joins = [[path[startIndex - 1], a], [b, path[endIndex + 1]]] as const;
    if (joins.some(([p, q]) => blocksAccess(p, q, border))) continue;
    if (forbidden.length && trial.slice(1).some((q, i) => {
      const corridor = roadCorridor(trial[i], q, 6 / k);
      return forbidden.some(p => p.length > 2 && polygonsOverlap(corridor, p));
    })) continue;
    const span = crossing(trial, dry);
    if (!span || Math.abs(span.length - pair.length) > 1e-4) continue;
    // The joining land approaches must stay dry and lead into this span;
    // reject a shortcut that enters another river bend before the bridge.
    if (Point.distance(span.start, pair.a) > 1e-4 || Point.distance(span.end, pair.b) > 1e-4) continue;
    return { path: trial, run: span };
  }
  return null;
}

/** Larger towns can support a longer bridge, but still need surveyed banks,
 * dry landings and a real connected road. This is a total crossing length,
 * rather than an unsupported single arch or a decorative bridge symbol. */
export function riverCrossingLimitM(population: number): number {
  return Math.min(400, Math.max(80, Math.sqrt(population) * 1.1));
}

/** Demand responds to planned urban area as well as population. Sparse,
 * extensive towns need crossings for walking distance; dense cities for load.
 * Geometry and minimum spacing can still reduce this target. */
export function riverCrossingTarget(population: number, urbanAreaM2: number): number {
  return Math.min(6, Math.max(1, Math.ceil(population / 8000), Math.ceil(Math.sqrt(urbanAreaM2) / 400)));
}

/** Reserve river bridges and a connected outer neighbourhood before
 * drawing its houses. The walled core remains on its original dry bank. */
export function planRiverSuburb(model: Model, budget: number): { roads: Polygon[]; patches: Patch[] } | null {
  const banks = model.params.riverShorelines ?? (model.params.harbourWaterKind === 'river'
    && model.params.harbourSize ? model.params.harbourShorelines ?? model.getWaterShorelines?.() : undefined);
  if (!model.params.development || !banks?.length || !model.topology || !model.border || budget < 2) return null;
  const k = model.params.development.metresPerUnit, water = model.getWaterRings();
  const radius = model.border!.getRadius(), origin = new Point(0, 0);
  const wetLimit = riverCrossingLimitM(model.params.population) / k, landing = 10 / k;
  const radialIntervals: DryIntervals = (a, b) => drySegments(a, b, water);
  const viable = model.patches.filter(p => !p.withinCity && !p.ward && !model.waterbody.includes(p)
    && p.shape.center.length < radius * 3 && !overlapsWater(p.shape, water));
  const across = viable.filter(p => {
    const run = crossing([origin, p.shape.center], radialIntervals);
    return run && run.length <= wetLimit && run.after >= landing;
  }).sort((a, b) => a.shape.center.length - b.shape.center.length);
  if (across.length < 2) return null;
  const eligible = new Set(across);
  const segments = banks.flatMap(bank => bank.slice(1).map((b, i) => ({ a: bank[i], b })));
  const dry = streetIntervals(water);
  const pathsByEnd = new Map<Point, Map<Point, Point[]>>();
  const forbidden = model.harbour?.ward instanceof Harbour && model.harbour.ward.plan
    ? [...model.harbour.ward.plan.quays.map(q => new Polygon(q.ring)), ...model.harbour.ward.plan.warehouses,
      ...model.harbour.ward.plan.breakwaters.map(b => new Polygon(b.ring)),
      new Polygon(model.harbour.ward.plan.basin)] : [];
  const count = Math.min(budget, Math.max(2, Math.ceil(budget * .7)));
  // Share the land allowance in the same proportion as the district count.
  // Only the land actually claimed here is charged to the main bank.
  const areaLimit = (model.params.development.outerArea ?? Infinity) * count / budget;
  let selected: Patch[] = [];
  let target = 1;
  const candidates: Array<{ road: Polygon; run: WetRun }> = [];
  const roads: Polygon[] = [], spans: WetRun[] = [];
  const spacing = 80 / k;
  for (const patch of across.slice(0, 48)) {
    // Every extra crossing serves the same connected, budgeted neighbourhood.
    if (selected.length && !selected.includes(patch)) continue;
    // A lone patch can never anchor a suburb. Check this before consuming
    // routes at a vertex that a connected patch may also use.
    if (!selected.length && !model.getNeighbours(patch).some(p => eligible.has(p)
      && Math.abs(p.shape.square) + Math.abs(patch.shape.square) <= areaLimit)) continue;
    const centre = patch.shape.center;
    const gates = model.gates.slice().sort((a, b) => Point.distance(a, centre) - Point.distance(b, centre));
    for (const gate of gates) {
      const ends = patch.shape.vertices.slice().sort((a, b) => Point.distance(a, gate) - Point.distance(b, gate));
      for (const end of ends) {
        // Adjacent patches share vertices. Preserve gate and endpoint
        // preference order, but only test a given route once.
        let paths = pathsByEnd.get(end);
        if (!paths) {
          paths = model.topology.buildPaths(end, model.gates, model.topology.inner);
          pathsByEnd.set(end, paths);
        }
        const route = paths.get(gate);
        if (!route || route.length < 2) continue;
        paths.delete(gate);
        const initial = crossing(route, dry);
        if (!initial || initial.length > wetLimit || initial.before < landing || initial.after < landing) continue;
        const bridge = shortestBridge(initial.straightened, crossing(initial.straightened, dry) ?? initial,
          segments, dry, k, wetLimit, forbidden, model.border.shape);
        if (!bridge || bridge.run.length > wetLimit) continue;
        const { path, run } = bridge;
        if (spans.some(s => Math.min(Point.distance(s.start, run.start), Point.distance(s.start, run.end),
          Point.distance(s.end, run.start), Point.distance(s.end, run.end)) < spacing)) continue;
        if (selected.length) {
          candidates.push({ road: new Polygon(path), run });
          continue;
        }
        selected = [patch];
        let area = Math.abs(patch.shape.square);
        for (let i = 0; i < selected.length && selected.length < count; i++) {
          const neighbours = model.getNeighbours(selected[i]).filter(p => eligible.has(p) && !selected.includes(p))
            .sort((a, b) => Point.distance(a.shape.center, centre) - Point.distance(b.shape.center, centre));
          for (const neighbour of neighbours) {
            const next = area + Math.abs(neighbour.shape.square);
            if (next > areaLimit) continue;
            selected.push(neighbour);
            area = next;
            if (selected.length === count) break;
          }
        }
        const areaM2 = [...model.inner, ...selected].reduce((sum, p) => sum + Math.abs(p.shape.square) * k * k, 0);
        target = riverCrossingTarget(model.params.population, areaM2);
        roads.push(new Polygon(path)); spans.push(run);
        if (target === 1) return { roads, patches: selected };
      }
    }
  }
  // Spread crossings over the neighbourhood instead of accepting adjacent
  // mesh paths that all converge on the first bridge's landings.
  const separation = (run: WetRun) => Math.min(...spans.flatMap(s => [
    Point.distance(s.start, run.start), Point.distance(s.start, run.end),
    Point.distance(s.end, run.start), Point.distance(s.end, run.end),
  ]));
  while (roads.length < target && candidates.length) {
    candidates.sort((a, b) => separation(b.run) - separation(a.run) || a.run.length - b.run.length);
    const next = candidates.shift()!;
    if (separation(next.run) < spacing) break;
    // Non-overlapping landings alone are insufficient on winding rivers.
    if (spans.some(s => polygonsOverlap(roadCorridor(s.start, s.end, 6 / k),
      roadCorridor(next.run.start, next.run.end, 6 / k)))) continue;
    roads.push(next.road); spans.push(next.run);
  }
  return roads.length ? { roads, patches: selected } : null;
}
