import type { AzgaarBurgInput } from './azgaar-input.js';
import { validateWaterContext, WaterContextError, type WaterContextResult } from './water-context.js';
import type { DevelopmentProfile } from '../settlement/development.js';
import { Point } from '../types/point.js';
import { nearestOnSegment } from '../generator/city-frontage.js';
import { pointInPolygon } from '../geom/point-in-polygon.js';
import { bearingVector, segmentIntersection } from '../village/geometry.js';
import { riverPolygons } from '../village/rivers.js';
import { refineRiverCourse, flareRiverMouth, floodsCentre, prepareShore } from './river-frontage.js';
import { preserveRiverJunctions, riverNetwork, transformCourse } from './river-junctions.js';
import { prepareWaterBoundary, waterBoundarySegments, waterFillPolygons } from '../village/water-boundary.js';

type Coordinate = { x: number; y: number };
const point = (p: Coordinate) => new Point(p.x, p.y);
const origin = new Point(0, 0);

/** Work against the dissolved wet area: a join between source polygons is not
 * a shoreline, and a centreline normal is not necessarily dry at a river bend. */
function boundary(rings: Coordinate[][], radius = Infinity, mode: 'survey' | 'trial' = 'survey', surveyKey?: Coordinate[][]) {
  const water = rings.map(r => r.map(point));
  prepareWaterBoundary(water, radius, mode, surveyKey);
  const segments = waterBoundarySegments(water);
  const polygons = waterFillPolygons(water)!;
  const wet = (p: Point) => polygons.some(poly => pointInPolygon(p, poly[0])
    && !poly.slice(1).some(hole => pointInPolygon(p, hole)));
  const nearest = (p: Point) => {
    let chosen: Point | undefined, distance = Infinity;
    for (const [a, b] of segments) {
      const q = nearestOnSegment(p, a, b), d = Point.distance(q, p);
      if (d < distance) { distance = d; chosen = q; }
    }
    return chosen!;
  };
  return { segments, wet, nearest };
}

/** The union cannot enter a disk missed by every source polygon. Winding
 * must be zero for each ring separately (including a twice-folded strip).
 * A raw edge near the disk is inconclusive: a retraced spur can disappear
 * when dissolved, so leave that decision to the full trial union. */
function missesDisk(banks: Point[][], radius: number): boolean {
  const limit = radius + 1e-6;
  if (!banks.length) return false;
  for (const ring of banks) {
    if (ring.length < 3) return false;
    let winding = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[j], b = ring[i];
      if (!Number.isFinite(b.x) || !Number.isFinite(b.y)) return false;
      if ((a.y > 0) !== (b.y > 0) && a.x + (b.x - a.x) * (-a.y) / (b.y - a.y) > 0) {
        winding += b.y > a.y ? 1 : -1;
      }
      if (a.x > limit && b.x > limit || a.x < -limit && b.x < -limit
        || a.y > limit && b.y > limit || a.y < -limit && b.y < -limit) continue;
      if (nearestOnSegment(origin, a, b).length <= limit) return false;
    }
    if (winding !== 0) return false;
  }
  return true;
}

function dryFrontage(water: ReturnType<typeof boundary>, station: Point, stand: number,
  seaDirection?: Point, refine: (candidate: Point, outward: Point, best: number) => Point | undefined = candidate => candidate): Point {
  let chosen: Point | undefined, best = Infinity;
  // Try nearby banks first. Mouth validation rebuilds physical water, so avoid
  // running it for every progressively nearer point along a regional reach.
  const ordered = water.segments.map(edge => ({ edge, distance: Point.distance(station, nearestOnSegment(station, ...edge)) }))
    .sort((a, b) => a.distance - b.distance);
  for (const { edge: [a, b] } of ordered) {
    const edge = b.subtract(a), length = edge.length;
    if (length < 1e-7) continue;
    const tangent = edge.scale(1 / length), normal = new Point(-tangent.y, tangent.x);
    const projected = nearestOnSegment(station, a, b), along = Point.distance(a, projected);
    const samples = [along, along - stand, along + stand, along - stand * 2, along + stand * 2,
      along - stand * 4, along + stand * 4, length / 2];
    // Short survey edges collapse several samples to the same endpoint.
    // Keep their original order but only refine each position once per edge.
    for (const t of new Set(samples.map(s => Math.max(0, Math.min(length, s))))) {
      const bank = a.add(tangent.scale(t));
      for (const side of [-1, 1]) {
        let candidate = bank.add(normal.scale(side * stand));
        const localDistance = Point.distance(candidate, station);
        // Prefer the original dry side; at a coast prefer a river that remains
        // inland/lateral to the town, rather than entirely submerged in the sea.
        const coastPenalty = seaDirection ? Math.max(0,
          (station.x - candidate.x) * seaDirection.x + (station.y - candidate.y) * seaDirection.y) * 4 : 0;
        let score = localDistance + candidate.length * .001 + coastPenalty;
        if (score >= best || water.wet(candidate)) continue;
        if (water.segments.some(([c, d]) => Point.distance(candidate, nearestOnSegment(candidate, c, d)) < stand - 1e-5)) continue;
        const adjusted = refine(candidate, normal.scale(side), best);
        if (!adjusted) continue;
        candidate = adjusted;
        score = Point.distance(candidate, station) + candidate.length * .001 + (seaDirection ? Math.max(0,
          (station.x - candidate.x) * seaDirection.x + (station.y - candidate.y) * seaDirection.y) * 4 : 0);
        if (score >= best) continue;
        chosen = candidate; best = score;
      }
    }
  }
  if (!chosen) throw new WaterContextError('water-geometry-required', 'The waterfront needs a usable dry bank.');
  return chosen;
}

/** Use the nearest real crossing, ignoring internal seams between pieces of
 * the same lake. A lake outlet needs its flare on the upstream side. */
function shoreCrossing(line: Coordinate[], shore: ReturnType<typeof prepareShore>) {
  let crossing: { distance: number; outlet: boolean } | undefined;
  for (let i = 1; i < line.length; i++) {
    const a = point(line[i - 1]), b = point(line[i]), step = b.subtract(a).norm();
    for (const edge of shore.along(a, b)) {
      const hit = segmentIntersection(a, b, edge.a, edge.b);
      if (!hit || crossing && hit.length >= crossing.distance) continue;
      const before = shore.wet(hit.subtract(step));
      if (before !== shore.wet(hit.add(step))) crossing = { distance: hit.length, outlet: before };
    }
  }
  return crossing;
}

/** Translate the local frontage, easing back to the original survey on both
 * sides. A cubic fade has peak slope 1.5, so three shift lengths give a
 * maximum displacement gradient of 0.5 and cannot fold the river network. */
function localShift(station: Point, shift: Point, reach: number) {
  const taper = Math.max(reach, 3 * shift.length);
  return (p: Point) => {
    const t = (Point.distance(p, station) - reach) / taper;
    return t >= 1 ? p : p.add(t <= 0 ? shift : shift.scale(1 - t * t * (3 - 2 * t)));
  };
}

/** A remote outlet that was submerged in the survey must travel with its
 * receiving body if local alignment would strand it. Correct the shared
 * transform, not an individual path, so coincident ends stay together. */
function keepOutletsWet(input: AzgaarBurgInput, placed: AzgaarBurgInput, connected: Set<number>,
  transform: (p: Point) => Point, clearance: number) {
  const context = input.waterContext;
  if (context?.status !== 'measured' || !input.coastlineGeometry?.length) return transform;
  for (const index of connected) {
    const river = input.rivers![index];
    if (!river.courseSource) continue;
    const tip = point(river.centreline.at(-1)!);
    if (tip.length >= context.surveyRadiusM) continue;
    const end = transform(tip);
    const ring = input.coastlineGeometry.findIndex(r => pointInPolygon(tip, r));
    if (ring < 0) continue;
    const body = context.bodies.find(b => b.polygonIndices?.includes(ring));
    const coast = placed.coastlineGeometry!;
    if (!body || body.polygonIndices!.some(i => pointInPolygon(end, coast[i]))) continue;
    const delta = tip.add(point(coast[ring][0]).subtract(point(input.coastlineGeometry[ring][0]))).subtract(end);
    // A smoothstep over twice the correction keeps the derivative below 1.
    // Never move the dry bank chosen for the settlement itself.
    const reach = 2 * delta.length;
    if (reach < .01 || reach + clearance >= end.length) continue;
    const previous = transform;
    transform = p => {
      const q = previous(p), t = Point.distance(q, end) / reach;
      return t >= 1 ? q : q.add(delta.scale(1 - t * t * (3 - 2 * t)));
    };
  }
  return transform;
}

/** Cell adjacency authorizes a local waterfront interpretation. Exact surveys
 * without that relationship never enter this path. Source inputs stay immutable. */
export function inferWaterfront(input: AzgaarBurgInput, profile: DevelopmentProfile, seed = 0,
  oppositeOf?: Coordinate): {
  input: AzgaarBurgInput; adjustments: NonNullable<WaterContextResult['adjustments']>;
} {
  validateWaterContext(input);
  const relation = input.waterfront, context = input.waterContext;
  if (context?.status === 'unknown-units') return { input, adjustments: [] };
  const surveyedRivers = (survey = input) => survey.rivers && survey.rivers.length > 1
    ? { ...survey, rivers: preserveRiverJunctions(survey, survey.rivers, p => p, seed) } : survey;
  if (!relation) return { input: surveyedRivers(), adjustments: [] };
  const adjustments: NonNullable<WaterContextResult['adjustments']> = [];
  const people = profile.corePopulation ?? Math.ceil(input.population * .8);
  const stand = profile.preset === 'city'
    ? Math.max(12, Math.min(65, 2 * Math.sqrt(people / profile.centreOccupancy)))
    : Math.max(8, Math.min(30, 2 * Math.sqrt(input.population / profile.edgeOccupancy)));
  let result = { ...input }, seaDirection: Point | undefined;
  let sourceShore: ReturnType<typeof prepareShore> | undefined;
  let shoreRings: Coordinate[][] = [];
  if (relation.shoreKind) {
    const bodies = context?.status === 'measured' ? context.bodies : [];
    const body = bodies.find(b => b.kind === relation.shoreKind
      && (!relation.shoreFeatureId || b.featureId === relation.shoreFeatureId));
    const indices = body?.polygonIndices ?? (!context ? input.coastlineGeometry?.map((_, i) => i) : undefined);
    if (indices?.length) {
      // FMG pieces can disagree at a shared clipping seam by a few micrometres.
      // Normalize only an explicitly inferred shore, well below survey error,
      // so those numerical cracks cannot become shorelines or printed strokes.
      const normalized = new Map(indices.map(i => [i, input.coastlineGeometry![i].map(p =>
        new Point(Math.round(p.x * 10000) / 10000, Math.round(p.y * 10000) / 10000))]));
      shoreRings = indices.map(i => normalized.get(i)!);
      if (relation.riverId) sourceShore = prepareShore(shoreRings);
      const radius = context?.status === 'measured' ? context.surveyRadiusM : Infinity;
      const coast = boundary(shoreRings, radius), nearest = coast.nearest(origin);
      if (!nearest) throw new WaterContextError('water-geometry-required', 'The waterfront needs a usable shoreline.');
      const inside = coast.wet(origin);
      const dry = inside || nearest.length < 1e-7 || nearest.length > stand
        ? dryFrontage(coast, nearest, stand) : origin;
      const shift = dry.scale(-1);
      seaDirection = coast.nearest(dry)!.subtract(dry).norm();
      result.coastlineGeometry = input.coastlineGeometry!.map((r, i) => indices.includes(i)
        ? normalized.get(i)!.map(p => point(p).add(shift)) : r);
      shoreRings = indices.map(i => result.coastlineGeometry![i]);
      adjustments.push({ kind: relation.shoreKind, sourceId: body?.featureId, offsetM: shift });
      if (context?.status === 'measured') {
        const surveyRadiusM = context.surveyRadiusM - shift.length;
        if (surveyRadiusM < 3000) throw new WaterContextError('water-coverage-exceeded',
          'Waterfront placement needs a larger source survey.', Math.ceil((shift.length + 3000) / 1000) * 1000);
        result.waterContext = { ...context, surveyRadiusM, bodies: context.bodies.map(b => {
          if (b !== body) return b;
          const p = coast.nearest(dry)!.add(shift);
          return { ...b, distanceM: p.length, bearingDeg: (Math.atan2(p.x, -p.y) * 180 / Math.PI + 360) % 360 };
        }) };
      }
    } else if (!context && input.oceanBearing !== undefined) {
      // Direction-only shores are already generated beside their settlement.
      seaDirection = new Point(Math.sin(input.oceanBearing * Math.PI / 180), -Math.cos(input.oceanBearing * Math.PI / 180));
    } else throw new WaterContextError('water-geometry-required', 'The associated shoreline is missing from the source survey.');
  }
  const shore = prepareShore(shoreRings);
  const source = input.rivers ?? [];
  const selected = source.filter(r => r.id === relation.riverId);
  const crossings = source.map(r => sourceShore && r.courseSource && r.id === relation.riverId
    ? shoreCrossing(r.centreline, sourceShore) : undefined);
  // A port can share a cell with a tributary without being its mouth. Keep
  // the measured channel in place when there is no surveyed crossing.
  const separate = sourceShore && selected.length && selected.every(r => r.courseSource) && !crossings.some(Boolean);
  const network = riverNetwork(input);
  // A sea or lake port can sit downstream of a surveyed tributary. Only its
  // documented receiving channel can supply that frontage. Do not redirect
  // a named river harbour or move a disconnected neighbouring watercourse.
  const receiving = separate && input.port && input.harbourWaterKind === relation.shoreKind
    ? network.joins.filter(j => source[j.tributary].id === relation.riverId && source[j.parent].courseSource)
    : [];
  const join = receiving.length === 1 ? receiving[0] : undefined;
  if (join && sourceShore) crossings[join.parent] = shoreCrossing(source[join.parent].centreline, sourceShore);
  const riverId = separate ? join && crossings[join.parent] && source[join.parent].id : relation.riverId;
  if (!riverId) {
    result = surveyedRivers(result);
  } else {
    const placement = riverId === relation.riverId ? input : { ...input, waterfront: { ...relation, riverId } };
    result.waterfront = placement.waterfront;
    const rivers = source.map(r => r.id === riverId ? refineRiverCourse(r, input.population, seed) : r);
    const courseRefined = rivers.some((r, i) => r !== source[i]);
    const associated = rivers.filter(r => r.id === riverId);
    let closest: Point | undefined;
    for (const r of associated) for (let i = 1; i < r.centreline.length; i++) {
      const a = point(r.centreline[i - 1]), b = point(r.centreline[i]);
      if (Point.distance(a, b) < 1e-7) continue;
      const p = nearestOnSegment(origin, a, b);
      if (!closest || p.length < closest.length) closest = p;
    }
    if (!closest) throw new WaterContextError('water-geometry-required', 'The associated river is missing from the source survey.');
    const station = closest, margin = stand - 1e-5;
    const river = boundary(riverPolygons({ ...input, rivers: associated.map(r => ({ ...r, meander: false })) }, 0));
    // Moving the selected bank across a different river would create a new
    // confluence. An unrelated watercourse cannot be moved out of the way.
    const obstructed = !seaDirection && !input.port && source.some((r, i) => !network.connected.has(i) && r.courseSource
      && r.centreline.some((p, j) => j > 0 && segmentIntersection(origin, station, point(r.centreline[j - 1]), point(p))));
    if (obstructed) return { input: surveyedRivers(), adjustments };
    let mouthFlared = false;
    const reach = Math.max(1400, Math.min(3200, Math.sqrt(input.population) * 10));
    const placeRivers = (shift: Point, trialRadius?: number, rigidReach = reach) => {
      mouthFlared = false;
      const local = localShift(station, shift, rigidReach);
      const transform = trialRadius !== undefined ? local : keepOutletsWet(input, result, network.connected, local, stand);
      const placed = rivers.map((r, i) => {
        if (r.id !== riverId) return r;
        const { centreline, widthsM } = transformCourse(r, transform);
        const end = centreline.at(-1)!;
        if (!r.courseSource && r === associated.at(-1) && !network.joins.some(j => j.tributary === i)
          && seaDirection && shoreRings.length && !shore.wet(end)) {
          const reach = end.add(seaDirection.scale(20000));
          const hits = shore.along(end, reach).flatMap(({ a, b }) => {
            const hit = segmentIntersection(end, reach, a, b);
            return hit ? [hit] : [];
          }).sort((a, b) => Point.distance(end, a) - Point.distance(end, b));
          if (hits[0]) {
            centreline.push(hits[0].add(seaDirection.scale((widthsM?.at(-1) ?? r.widthM) / 2)));
            widthsM?.push(widthsM.at(-1)!);
          }
        }
        // Shape an outlet against the same physical banks as a mouth, then
        // restore the surveyed flow order. Only these private arrays reverse.
        const reverse = crossings[i]?.outlet;
        if (reverse) { centreline.reverse(); widthsM?.reverse(); }
        const shaped = flareRiverMouth({ ...r, centreline, ...(widthsM ? { widthsM } : {}), meander: false },
          shore, undefined, trialRadius);
        if (reverse) { shaped.river.centreline.reverse(); shaped.river.widthsM?.reverse(); }
        mouthFlared ||= shaped.flared;
        return shaped.river;
      });
      return preserveRiverJunctions({ ...placement, coastlineGeometry: result.coastlineGeometry }, placed, transform, seed, network, trialRadius !== undefined);
    };
    // Extending a mouth changes the buffered corner at its last source point.
    // Verify the final channel too, so that corner cannot cover the town.
    // The original candidate in survey coordinates was the negative of
    // its translation. On a housing retry search only the opposite bank.
    const previousSide = oppositeOf && point(oppositeOf).scale(-1).subtract(station);
    const dry = dryFrontage(river, station, stand, seaDirection, (candidate, outward, best) => {
      if (previousSide && candidate.subtract(station).dot(previousSide) >= 0) return undefined;
      if ((!seaDirection || !shoreRings.length) && network.connected.size === associated.length) return candidate;
      // Lower-bound each term of the frontage score independently over the
      // remaining correction interval. The closest points need not coincide,
      // so this can only discard placements that cannot beat the current one.
      const competitive = (low: number, high: number) => {
        if (!Number.isFinite(best)) return true;
        const a = candidate.add(outward.scale(low)), b = candidate.add(outward.scale(high));
        const distance = Point.distance(station, nearestOnSegment(station, a, b));
        const penalty = seaDirection ? Math.max(0, Math.min(station.subtract(a).dot(seaDirection), station.subtract(b).dot(seaDirection))) * 4 : 0;
        return distance + nearestOnSegment(origin, a, b).length * .001 + penalty <= best + 1e-6;
      };
      const clearance = (p: Point, screen = false) => {
        try {
          const placed = placeRivers(p.scale(-1), margin);
          const banks = riverPolygons({ ...input, rivers: placed }, seed, network.connected);
          if (floodsCentre(banks, margin)) return -1;
          if (screen && missesDisk(banks, margin)) return margin;
          const final = boundary(banks, Infinity, 'trial');
          return final.wet(origin) ? -1 : final.nearest(origin).length;
        } catch (error) {
          // A trial mouth can fold its transition against a tight source bend.
          // Reject that candidate, not the already validated source survey.
          if (error instanceof WaterContextError && error.waterContextResult.issues.some(i => i.code === 'water-context-invalid')) return -1;
          throw error;
        }
      };
      const initial = clearance(candidate);
      if (initial >= margin && initial <= stand + .1) return candidate;
      // Only intermediate probes need a yes/no answer. Always check the
      // selected correction with the original union, and repeat this search
      // with full unions if clipping rejects the provisional placement.
      const correct = (rejected?: number): Point | undefined => {
        // A rounded mouth can share nearly coincident edges with the river.
        // Even a distant patch can invalidate a clipping sweep and change
        // the next bisection interval. Keep every coastal trial exact.
        const screen = rejected === undefined && !shoreRings.length;
        const at = (t: number) => candidate.add(outward.scale(t));
        const safe = (t: number) => t !== rejected && clearance(at(t), screen) >= margin;
        let low = 0, high = stand;
        if (initial >= margin) {
          low = -Math.min(stand, initial - stand + 10);
          high = 0;
          if (clearance(at(low)) >= margin) return candidate;
        } else {
          // Flared banks can consume the initial dry margin. Find the smallest
          // outward correction that preserves it in the final physical channel.
          while (high < 2000 && !safe(high)) {
            low = high;
            if (!competitive(low, 2000)) return undefined;
            high *= 2;
          }
          if (high >= 2000) return undefined;
        }
        for (let i = 0; i < 10; i++) {
          if (!competitive(low, high)) return undefined;
          const middle = (low + high) / 2;
          if (safe(middle)) high = middle; else low = middle;
        }
        const corrected = at(high);
        if (screen && high !== 0 && clearance(corrected) < margin) return correct(high);
        return corrected;
      };
      return correct();
    });
    const shift = dry.scale(-1);
    result.rivers = placeRivers(shift);
    // A nearby unassociated lake or coast retains its surveyed nearest point.
    // If a translated bend newly covers that point, start easing the shift
    // just beyond the working banks, keeping the same bounded gradient.
    if (!seaDirection && context?.status === 'measured' && context.bodies.length) {
      const anchors = context.bodies.filter(b => b.polygonIndices?.length && b.distanceM <= context.surveyRadiusM)
        .map(b => bearingVector(b.bearingDeg).scale(b.distanceM));
      const covered = (p: Point, banks: Point[][]) => banks.some(r => pointInPolygon(p, r));
      const banks = riverPolygons(result, seed, network.connected);
      if (anchors.some(p => covered(p, banks) && !covered(p, riverPolygons(input, seed, network.connected)))) {
        const compact = placeRivers(shift, undefined, Math.max(stand * 2, ...associated.map(r => r.widthM)));
        const trial = riverPolygons({ ...result, rivers: compact }, seed, network.connected);
        if (!floodsCentre(trial, margin) && !anchors.some(p => covered(p, trial))) result.rivers = compact;
      }
    }
    if (join) {
      const tip = point(source[join.tributary].centreline.at(-1)!);
      const placed = point(result.rivers[join.tributary].centreline.at(-1)!);
      adjustments.push({ kind: 'river', sourceId: relation.riverId, offsetM: placed.subtract(tip) });
    }
    adjustments.push({ kind: 'river', sourceId: riverId, offsetM: shift,
      ...(courseRefined ? { courseRefined: true } : {}),
      ...(mouthFlared ? { mouthFlared: true } : {}) });
  }
  // A river mouth can cover the previously nearest sea bank. Reconcile the
  // inferred body's summary against the final exposed union, so normal survey
  // validation remains active for this body and every unrelated water body.
  if (relation.shoreKind && shoreRings.length && result.waterContext?.status === 'measured') {
    const final = boundary([...(result.coastlineGeometry ?? []), ...riverPolygons(result, seed)],
      result.waterContext.surveyRadiusM, 'survey', result.coastlineGeometry);
    const banks = final.segments.filter(([a, b]) => shore.near(a.add(b).scale(.5)));
    const nearest = banks.map(([a, b]) => nearestOnSegment(origin, a, b)).sort((a, b) => a.length - b.length)[0];
    if (nearest) {
      const selected = result.waterContext.bodies.find(b => b.kind === relation.shoreKind
        && (!relation.shoreFeatureId || b.featureId === relation.shoreFeatureId));
      result.waterContext = { ...result.waterContext, bodies: result.waterContext.bodies.map(b => b === selected
        ? { ...b, distanceM: nearest.length, bearingDeg: (Math.atan2(nearest.x, -nearest.y) * 180 / Math.PI + 360) % 360 } : b) };
    }
  }
  return { input: result, adjustments };
}
