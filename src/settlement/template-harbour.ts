import { Point } from '../types/point.js';
import type { AzgaarBurgInput } from '../input/azgaar-input.js';
import { channelWidth, coastRingCount, inOutflow, type MouthSite as Site } from './street-mouths.js';
import { boundsOfPoints } from '../geom/bounds.js';
import { drySegments, nearestOnSegment } from '../generator/city-frontage.js';
import { createWaterIndex, inWater, waterIndex } from '../generator/water-index.js';
import { waterBoundarySegments } from '../village/water-boundary.js';
import { bankMatcher } from '../village/water-context.js';
import { riverPolygons } from '../village/rivers.js';

export interface Harbour {
  fishing?: boolean;
  /** A dry haul-out with a skiff and no built pier. */
  beach?: boolean;
  riverId?: string;
  kind: 'ocean' | 'lake' | 'river';
  landing: Point;
  shore: Point;
  inland: Point;
  quay: [Point, Point];
  piers: [Point, Point][];
  basin: { centre: Point; radius: number };
}

/** buildSite stores coast polygons first. An inferred mouth may add several
 * rings for one river, so count its pieces before selecting the named bank.
 * Seeded meanders change vertex positions but never the number of rings. */
export function portBody(site: Site, input: AzgaarBurgInput) {
  const bodies = input.waterContext?.status === 'measured' ? input.waterContext.bodies : [];
  const coast = coastRingCount(site, input);
  const rivers = input.rivers ?? [];
  const kind =
    input.harbourWaterKind ??
    (input.harbourRiverId ? 'river' : input.waterfront?.shoreKind) ??
    (bodies.length === 1
      ? bodies[0].kind
      : site.syntheticCoast
        ? 'ocean'
        : !coast && rivers.length
          ? 'river'
          : undefined);
  if (!kind) return;
  let indices: number[] = [];
  const closures: [Point, Point][] = [];
  if (kind === 'river') {
    const id = input.harbourRiverId ?? input.waterfront?.riverId;
    if (!id && rivers.length > 1 && (!rivers[0].id || rivers.some((r) => r.id !== rivers[0].id))) return;
    let offset = coast;
    for (const [i, river] of rivers.entries()) {
      const count =
        site.water.length === coast + rivers.length ? 1 : riverPolygons(input, 0, new Set([i])).length;
      if (count && (!id || river.id === id)) {
        // A surveyed strip closes across the channel at both endpoints.
        // Its two cap edges are not berths, even inside the survey frame.
        const ring = site.water[offset],
          n = ring.length / 2;
        closures.push([ring[0], ring.at(-1)!]);
        if (Number.isInteger(n)) closures.push([ring[n - 1], ring[n]]);
        indices.push(...Array.from({ length: count }, (_, j) => offset + j));
      }
      offset += count;
    }
  } else if (input.waterContext) {
    const id = input.waterfront?.shoreFeatureId;
    const matches = bodies.filter((b) => b.kind === kind && (!id || b.featureId === id));
    if (matches.length !== 1) return;
    const body = matches[0];
    indices = body.polygonIndices ?? (body.coastApproximation && input.coastlineGeometry === undefined && coast === 1 ? [0] : []);
  } else {
    if (site.syntheticCoast) {
      if (kind !== 'ocean') return;
      const ring = site.water[0];
      closures.push([ring.at(-3)!, ring.at(-2)!], [ring.at(-2)!, ring.at(-1)!], [ring.at(-1)!, ring[0]]);
    }
    indices = Array.from({ length: coast }, (_, i) => i);
  }
  if (!indices.length) return;
  const onBody = bankMatcher(site.water, indices);
  const owns = (p: Point) =>
    onBody(p) && !closures.some(([a, b]) => Point.distance(p, nearestOnSegment(p, a, b)) < 1e-5);
  return { kind, owns, coastRingCount: coast };
}

/** A wide river joining a lake can fill the whole preview. Trace a short
 * cross-section from town, stopping only on the same surveyed river. */
export function oppositeRiverBank(
  site: Site,
  input: AzgaarBurgInput | undefined,
  core: Point,
  water: Point[][],
  harbour?: Harbour,
) {
  const id = input?.waterfront?.riverId;
  if (!input || !id || !harbour || harbour.kind === 'river' || !input.coastlineGeometry?.length) return;
  const river = portBody(site, { ...input, harbourWaterKind: 'river', harbourRiverId: id });
  if (!river) return;
  const reach = Math.max(80, Math.sqrt(site.population) * 3.55);
  const banks = waterBoundarySegments(site.water)
    .map(([a, b]) => ({ a, b, p: nearestOnSegment(core, a, b) }))
    .filter(({ a, b, p }) => Point.distance(core, p) <= reach && river.owns(a.add(b).scale(0.5)))
    .sort((a, b) => Point.distance(core, a.p) - Point.distance(core, b.p));
  for (const { a, b, p } of banks) {
    const inward = b.subtract(a).rotate90().norm();
    if (core.subtract(p).dot(inward) >= 0) continue;
    const start = p.add(inward.scale(0.5));
    if (!inWater(start, water)) continue;
    const far = drySegments(start, p.add(inward.scale(2 * reach)), water)[0]?.[0];
    if (far && far.length < (site.surveyRadiusM ?? Infinity) && river.owns(far)) return far;
  }
}

export function harbourReach(site: Site, input?: AzgaarBurgInput) {
  const marketWalk = 1.85 * Math.sqrt(site.population);
  const shoreReach = input?.harbourSize === 'large' && site.population >= 10000 ? 380 : 0;
  return { marketWalk, shoreReach };
}

/** A shore port can also belong to a river. Look for the nearest point
 * where its exposed bank meets the named shore, in either flow direction.
 * A nearby tributary or a survey end cap is not a river mouth. */
export function portJunction(site: Site, input: AzgaarBurgInput) {
  const id = input.waterfront?.riverId;
  if (!id || !site.shorelines) return;
  const shore = portBody(site, input);
  if (!shore || shore.kind === 'river') return;
  const river = portBody(site, { ...input, harbourWaterKind: 'river', harbourRiverId: id });
  if (!river) return;
  let nearest: Point | undefined;
  for (const [a, b] of site.shorelines) {
    if (!shore.owns(a.add(b).scale(0.5))) continue;
    for (const p of [a, b]) {
      if ((!nearest || p.length < nearest.length) && river.owns(p)) nearest = p;
    }
  }
  for (const { corner } of site.mouths ?? []) {
    if ((!nearest || corner.length < nearest.length) && river.owns(corner) && shore.owns(corner)) nearest = corner;
  }
  if (!nearest) return;
  // Keep the original marker if the junction is within a town's diameter
  // or there is too little surveyed land beyond it for a new centre.
  const { marketWalk, shoreReach } = harbourReach(site, input);
  const reach = Math.max(marketWalk, shoreReach);
  const distant = nearest.length > 2 * reach && nearest.length + reach < (site.surveyRadiusM ?? Infinity);
  // Use the local station for placement. Actual bridge spans are checked
  // against the exposed banks when connecting streets.
  const width = channelWidth(input, nearest, id);
  return { mouth: nearest, focus: distant ? nearest : undefined, width };
}

// A landing serving a hamlet needs room for one fishing skiff.
export const HAMLET_PORT_LIMIT = 180;
const skiffRadius = 1.5;
const skiffReach = 2.5;
const skiffClearance = 0.65;
export const MIN_LANDING_WIDTH = skiffReach + 2 * skiffRadius + skiffClearance;
const origin = new Point();

/** Work on exposed union edges only. The original, undissolved geometry
 * identifies the port's bank but cannot establish navigable clearance. */
export function harbourCandidates(
  site: Site,
  input: AzgaarBurgInput,
  water: Point[][],
  focus = origin,
): Harbour[] {
  if (!site.flags.port || !input.port || !water.length) return [];
  const body = portBody(site, input);
  if (!body) return [];
  const { kind, owns } = body;
  const limit = site.surveyRadiusM ?? Infinity;
  const custom = site.syntheticCoast || input.river;
  const hamlet = site.population < HAMLET_PORT_LIMIT && !(custom && input.harbourSize === 'large');
  const large = !hamlet && input.harbourSize === 'large';
  const edges = waterIndex(water) ?? createWaterIndex(water);
  const clear = (p: Point, r: number) =>
    p.length + r <= limit &&
    !edges
      .query(boundsOfPoints([p], r))
      .some(({ a, b }) => Point.distance(p, nearestOnSegment(p, a, b)) <= r);
  const dry = (a: Point, b: Point) => {
    const parts = drySegments(a, b, water);
    return parts.length === 1 && parts[0][0] === a && parts[0][1] === b;
  };
  const banks = kind !== 'river' && site.shorelines ? site.shorelines : waterBoundarySegments(site.water);
  const ordered = banks
    .map(([a, b]) => {
      const nearest = nearestOnSegment(focus, a, b);
      return { a, b, nearest, distance: Point.distance(focus, nearest) };
    })
    .sort((x, y) => x.distance - y.distance);
  const ranked: { harbour: Harbour; cost: number }[] = [];
  const sizes = hamlet
    ? [6, 3, skiffRadius]
    : kind === 'river'
      ? [...(large && input.river ? [14] : []), 10, 6, 3, skiffRadius]
      : large
        ? [28, 18, 10]
        : [12, 7, 4];
  for (const { a, b, nearest, distance } of ordered) {
    if (ranked.length >= 20 || (ranked.length >= 8 && distance > 1000)) break;
    if (nearest.length >= limit) continue;
    const length = Point.distance(a, b);
    if (length < 4) continue;
    // The dissolved rings wind around water, including around dry islands.
    const along = b.subtract(a).norm(),
      inland = along.rotate90().scale(-1);
    const half = Math.min(hamlet ? 5 : large ? 32 : 12, length / 2 - 0.25);
    const station = Point.distance(a, nearest);
    // A long, straight surveyed bank must offer alternatives to a narrow
    // inland approach without resampling an entire regional coastline.
    const smallMole = site.mouths && kind !== 'river' && !large;
    for (const offset of [0, ...(smallMole ? [32, -32] : []), 48, -48, 112, -112, 208, -208, 336, -336]) {
      const t = Math.max(half, Math.min(length - half, station + offset));
      if (offset && Math.abs(t - station - offset) > 1) continue;
      const shore = a.add(along.scale(t));
      if (ranked.some((r) => Point.distance(r.harbour.shore, shore) < 16) || !owns(shore)) continue;
      const quay: Harbour['quay'] = [shore.subtract(along.scale(half)), shore.add(along.scale(half))];
      if (quay.some((p) => p.length >= limit || !owns(p))) continue;
      // Keep the quay off the flare. A freight basin also needs 56 m
      // beyond its outer quay and 14 m for the breakwater footing.
      const margin = large && site.population >= 55000 ? 70 : hamlet ? 3 : 6;
      if (kind !== 'river' && site.mouths?.some(({ coast, width }) =>
        Point.distance(shore, coast) < (Math.max(half + margin, Math.min(large ? 90 : 52, width)))
      )) continue;
      const landing = shore.add(inland.scale(large ? 14 : 10));
      if (!clear(landing, 3) || !dry(shore, landing)) continue;
      const count = Math.min(large ? 4 : 2, Math.max(1, Math.floor(half / 4)));
      for (const radius of sizes) {
        // A skiff landing needs a short jetty and a clear three-metre
        // turning circle. Retain clearance on both sides of the channel.
        const skiff = radius === skiffRadius;
        const reach = skiff ? skiffReach : radius * 1.25;
        const centre = shore.subtract(inland.scale(reach + radius + (skiff ? skiffClearance : 2)));
        if (kind !== 'river' && inOutflow(site, centre, radius)) continue;
        if (!clear(centre, radius) || !inWater(centre, water) || drySegments(shore, centre, water).length)
          continue;
        const piers: Harbour['piers'] = [];
        const berths = skiff ? 1 : count;
        for (let i = 0; i < berths; i++) {
          const root = shore.add(along.scale(half * ((2 * i + 1) / berths - 1)));
          const tip = root.subtract(inland.scale(reach));
          if (kind !== 'river' && inOutflow(site, tip, 4)) break;
          if (!owns(root) || !clear(tip, 2.3) || drySegments(root, tip, water).length) break;
          piers.push([root, tip]);
        }
        if (piers.length !== berths) continue;
        const harbour = { kind, shore, landing, inland, quay, piers, basin: { centre, radius } };
        ranked.push({ harbour, cost: Point.distance(focus, landing) - radius * 2 - berths * 8 });
        break;
      }
    }
  }
  return ranked
    .sort((a, b) => a.cost - b.cost)
    .slice(0, 20)
    .map((r) => r.harbour);
}
