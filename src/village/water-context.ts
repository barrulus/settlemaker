import type { AzgaarBurgInput } from '../input/azgaar-input.js';
import { validateWaterContext, WaterContextError, type WaterContextResult } from '../input/water-context.js';
import { boundsOfPoints } from '../geom/bounds.js';
import { waterIndex } from '../generator/water-index.js';
import { Point } from '../types/point.js';
import { pointInPolygon } from '../geom/point-in-polygon.js';
import { bearingVector, closestPointOnSegment, dist } from './geometry.js';
import { prepareWaterBoundary, waterBoundarySegments } from './water-boundary.js';

export function prepareMeasuredInput(input: AzgaarBurgInput): { input: AzgaarBurgInput; result?: WaterContextResult } {
  validateWaterContext(input, 'village');
  const c = input.waterContext;
  if (!c) return input.rivers?.some(r => r.widthSource === 'fmg-local-width-model')
    ? { input, result: { version: 1, status: 'approximate', issues: [{ code: 'water-river-width-modelled' }] } }
    : { input };
  const result: WaterContextResult = { version: 1, status: c.status, issues: [] };
  if (c.status === 'unknown-units') {
    result.issues.push({ code: 'water-units-unknown' });
    return { input: { ...input, oceanBearing: undefined, port: false }, result };
  }
  if (c.omittedRivers?.length) result.issues.push({ code: 'water-river-local-width-unavailable' });
  if (input.rivers?.some(r => r.widthSource === 'fmg-local-width-model')) {
    result.status = 'approximate';
    result.issues.push({ code: 'water-river-width-modelled' });
  }
  let polygons = input.coastlineGeometry;
  if (!Object.hasOwn(input, 'coastlineGeometry')) {
    const relevant = c.bodies.filter(b => b.distanceM <= c.surveyRadiusM);
    polygons = [];
    if (relevant.length) {
      const b = relevant[0];
      if (relevant.length !== 1 || b.kind !== 'ocean' || b.coastApproximation !== 'simple-local-coast') {
        throw new WaterContextError('water-geometry-required', 'This coast or lake needs surveyed water polygons.');
      }
      // All points on this convex polyline are at least distanceM along the
      // seaward normal. Every segment, not just the vertices, therefore obeys
      // the minimum-distance bound. t=0 is the exact surveyed nearest point.
      const dir = bearingVector(b.bearingDeg), normal = new Point(-dir.y, dir.x), R = c.surveyRadiusM * 2;
      const shore = Array.from({ length: 201 }, (_, i) => {
        const t = (i - 100) * R / 100;
        const along = b.distanceM + 80 * (1 - Math.exp(-t * t / 160000));
        return new Point(dir.x * along + normal.x * t, dir.y * along + normal.y * t);
      });
      polygons = [[...shore, new Point(dir.x * R + normal.x * R, dir.y * R + normal.y * R),
        new Point(dir.x * R - normal.x * R, dir.y * R - normal.y * R)]];
      result.status = 'approximate';
    }
  }
  return { input: { ...input, oceanBearing: undefined, coastlineGeometry: polygons }, result };
}

/** Identify which exposed edges come from a particular source body. The
 * site index includes rivers and other bodies, so retain the ring filter
 * and the original exact distance test even for coincident shores. */
export function bankMatcher(water: Point[][], indices: number[]): (p: Point) => boolean {
  const tolerance = 1e-5;
  const index = waterIndex(water);
  const near = (p: Point, a: Point, b: Point) => dist(p, closestPointOnSegment(p, a, b)) < tolerance;
  if (!index) {
    return p => indices.some(i => water[i].some((a, j, ring) => near(p, a, ring[(j + 1) % ring.length])));
  }
  const owned = new Set(indices);
  return p => index.query(boundsOfPoints([p], tolerance)).some(({ ring, a, b }) => owned.has(ring) && near(p, a, b));
}

/** Validate summaries only against real, exposed banks belonging to that body. */
export function checkMeasuredWater(original: AzgaarBurgInput, water: Point[][], result?: WaterContextResult,
  centre: 'fixed' | 'movable' = 'fixed'): void {
  const c = original.waterContext;
  if (!c || c.status !== 'measured' || !result) return;
  prepareWaterBoundary(water, c.surveyRadiusM, 'survey', original.waterfront?.shoreKind ? original.coastlineGeometry : undefined);
  const conflict = () => { if (!result.issues.some(i => i.code === 'water-context-conflict')) result.issues.push({ code: 'water-context-conflict' }); };
  const origin = new Point(0, 0);
  const exposed = waterBoundarySegments(water);
  // Only a planner that finds its own dry centre can treat the origin as
  // a survey reference. Body summaries still refer to that original point.
  if (centre !== 'movable') {
    const onShore = exposed.some(([a, b]) => dist(origin, closestPointOnSegment(origin, a, b)) < 1e-7);
    if (!onShore && water.some(r => pointInPolygon(origin, r))) {
      throw new WaterContextError('water-context-conflict', 'The supplied burg position is in water. Correct its location or shoreline survey.');
    }
  }
  if (!Object.hasOwn(original, 'coastlineGeometry')) return;
  for (const b of c.bodies) {
    if (!b.polygonIndices?.length) { if (b.distanceM <= c.surveyRadiusM) conflict(); continue; }
    const onOwn = bankMatcher(water, b.polygonIndices);
    const reported = bearingVector(b.bearingDeg);
    const anchor = new Point(reported.x * b.distanceM, reported.y * b.distanceM);
    const matches = (segments: typeof exposed) => {
      // Only a segment nearer than the reported distance or within the
      // anchor tolerance can change the result. Avoid looking up owners
      // for every remote river edge for every surveyed body.
      const outside = b.distanceM > c.surveyRadiusM;
      const lower = Math.min(b.distanceM - 1, c.surveyRadiusM);
      let found = outside;
      for (const [a, z] of segments) {
        const distance = dist(origin, closestPointOnSegment(origin, a, z));
        if (distance >= lower && (found || distance > b.distanceM + 1)) continue;
        if (!onOwn(new Point((a.x + z.x) / 2, (a.y + z.y) / 2))) continue;
        if (distance < lower) return false;
        if (dist(anchor, closestPointOnSegment(anchor, a, z)) <= 1) found = true;
      }
      return found;
    };
    if (matches(exposed)) continue;
    // FMG measures coastlines before adding river mouths. A channel can
    // mask the nearest point. Check that point against the coast union
    // without opening the covered bank for construction or docking.
    const n = original.coastlineGeometry?.length ?? 0;
    if (centre === 'movable' && n && original.rivers?.length && b.distanceM <= c.surveyRadiusM &&
        water.slice(n).some(r => pointInPolygon(anchor, r))) {
      const coast = water.slice(0, n);
      prepareWaterBoundary(coast, c.surveyRadiusM);
      if (matches(waterBoundarySegments(coast))) continue;
    }
    conflict();
  }
}
