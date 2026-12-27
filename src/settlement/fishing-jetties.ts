import { drySegments, nearestOnSegment, overlapsWater, polygonsOverlap } from '../generator/city-frontage.js';
import { PlacementIndex, placementBounds } from '../generator/placement-index.js';
import { Polygon } from '../geom/polygon.js';
import { roadCorridor } from '../geom/road-corridor.js';
import type { AzgaarBurgInput } from '../input/azgaar-input.js';
import type { ScenePoint } from '../scene/scene.js';
import { Point } from '../types/point.js';
import { prepareWaterBoundary, waterBoundarySegments, waterFillRings } from '../village/water-boundary.js';
import type { Layout } from './layouts.js';
import { portBody, type Harbour } from './template-harbour.js';
import type { Site } from '../village/types.js';
import type { Link } from './template-plan.js';

type Frontage = {
  buildings: { ring: ScenePoint[] }[];
  roads: { path: ScenePoint[]; access?: boolean }[];
  walls: { polylines: ScenePoint[][] }[];
  bridges?: { path: ScenePoint[]; width: number }[];
  piers?: { ring: ScenePoint[] }[];
};

/** Match only exposed edges of the burg's own river, excluding survey caps. */
export function fishingBanks(site: Site, input?: AzgaarBurgInput) {
  const riverId = input?.waterfront?.riverId;
  if (!input || input.port || !riverId || !site.water.length) return [];
  if (!waterFillRings(site.water)) prepareWaterBoundary(site.water, site.surveyRadiusM ?? Infinity);
  const river = portBody(site, { ...input, harbourWaterKind: 'river', harbourRiverId: riverId });
  if (!river) return [];
  return waterBoundarySegments(site.water).filter(([a, b]) => river.owns(a.add(b).scale(.5)));
}

const point = (p: ScenePoint) => new Point(p.x, p.y);
const halfWidth = .85;
const pathWidth = 1.2;

interface Candidate {
  bank: Point;
  tangent: Point;
  root: Point;
  street: Point;
  score: number;
}

/** Measure the uninterrupted wet run on both sides of the deck. Leave at
 * least two thirds of the channel clear even on a narrow bend. */
function deck({ bank, tangent, root }: Candidate, water: Point[][], reach: number): Point[] | undefined {
  const inward = tangent.rotate90();
  const edge = tangent.scale(halfWidth);
  for (const offset of [edge, new Point(), edge.scale(-1)]) {
    const start = bank.add(offset).add(inward.scale(.25));
    const dry = drySegments(start, start.add(inward.scale(3 * reach)), water);
    if (dry.length) reach = Math.min(reach, Point.distance(start, dry[0][0]) / 3);
    if (reach < 2) return;
  }
  const a = root.subtract(edge), b = root.add(edge), tip = bank.add(inward.scale(reach));
  const sill = drySegments(a, b, water);
  if (sill.length !== 1 || sill[0][0] !== a || sill[0][1] !== b) return;
  return [a, b, tip.add(edge), tip.subtract(edge)];
}

function obstaclesFor(L: Frontage): PlacementIndex<Polygon> {
  const obstacles = new PlacementIndex<Polygon>();
  const reserve = (p: Polygon) => obstacles.insert(placementBounds(p.vertices), p);
  for (const b of L.buildings) reserve(new Polygon(b.ring.map(point)));
  for (const pier of L.piers ?? []) reserve(new Polygon(pier.ring.map(point)));
  for (const wall of L.walls) for (const path of wall.polylines)
    for (let i = 1; i < path.length; i++) reserve(roadCorridor(path[i - 1], path[i], 6));
  // Keep the dry approaches clear too, especially on oblique crossings.
  for (const bridge of L.bridges ?? []) for (let i = 1; i < bridge.path.length; i++) {
    const a = point(bridge.path[i - 1]), b = point(bridge.path[i]);
    const approach = b.subtract(a).norm(8);
    reserve(roadCorridor(a.subtract(approach), b.add(approach), bridge.width + 12));
  }

  return obstacles;
}

function landingCandidates(L: Frontage, banks: Point[][], centre: Point, radius: number, sillDepth: number, maxWalk: number): Candidate[] {
  const streets = new PlacementIndex<[Point, Point]>();
  for (const r of L.roads) if (!r.access) for (let i = 1; i < r.path.length; i++) {
    const segment: [Point, Point] = [point(r.path[i - 1]), point(r.path[i])];
    streets.insert(placementBounds(segment), segment);
  }

  const candidates: Candidate[] = [];
  // Union rings run with water on the left of each directed edge, including
  // islands. Sample long straight reaches as well as closely spaced bends.
  for (const [a, b] of banks) {
    const tangent = b.subtract(a).norm(), length = Point.distance(a, b);
    const near = Point.distance(a, nearestOnSegment(centre, a, b));
    const start = Math.max(0, near - radius), end = Math.min(length, near + radius);
    const count = Math.ceil((end - start) / 4);
    for (let i = 0; i < count; i++) {
      const bank = a.add(tangent.scale(start + (i + .5) * (end - start) / count));
      const root = bank.subtract(tangent.rotate90().scale(sillDepth));
      const distance = Point.distance(centre, bank);
      if (distance > radius) continue;
      const connections = streets.query(placementBounds([root], maxWalk)).map(([p, q]) => nearestOnSegment(root, p, q))
        .map(street => ({ street, walk: Point.distance(root, street) }))
        .filter(c => c.walk <= maxWalk).sort((u, v) => u.walk - v.walk);
      for (const { street, walk } of connections.slice(0, 3))
        candidates.push({ bank, tangent, root, street, score: walk + distance * .18 });
    }
  }

  return candidates.sort((a, b) => a.score - b.score);
}

function landings(site: Site, banks: Point[][], centre: Point, L: Frontage, sillDepth: number, explicit = false) {
  const water = waterFillRings(site.water)!;
  const radius = explicit ? Math.max(125, 3 * Math.sqrt(site.population))
    : Math.min(180, 40 + 2 * Math.sqrt(site.population));
  const local = banks.filter(([a, b]) => Point.distance(centre, nearestOnSegment(centre, a, b)) <= radius);
  const placed: (Candidate & { ring: Point[] })[] = [];
  if (!local.length) return placed;
  const obstacles = obstaclesFor(L);
  const blocked = (p: Polygon) => obstacles.query(placementBounds(p.vertices)).some(q => polygonsOverlap(p, q));
  const count = Math.min(5, Math.ceil(Math.sqrt(site.population) / 15));
  for (const candidate of landingCandidates(L, local, centre, radius, sillDepth, explicit ? 90 : 28)) {
    const { bank, root, street } = candidate;
    if (placed.some(p => Point.distance(p.bank, bank) < 21)) continue;
    // A bridge can bring a street within reach on the opposite bank.
    // Keep automatic FMG landings on the settlement's own side.
    if (!explicit && drySegments(centre, root, water)[0]?.[1] !== root) continue;
    const path = roadCorridor(street, root, pathWidth);
    if (!path.length || blocked(path) || overlapsWater(path, water)) continue;
    const ring = deck(candidate, water, [6, 5, 7][placed.length % 3]);
    if (!ring || blocked(new Polygon(ring))) continue;
    if (ring.some(p => p.length > (site.surveyRadiusM ?? Infinity))) continue;
    placed.push({ ...candidate, ring });
    if (placed.length === count) break;
  }
  return placed;
}

/** Automatic FMG jetties use associated rivers only. Explicit landings can
 * also use a harbour's own shore, outside the freight berths. */
function fishingFrontage(site: Site, input?: AzgaarBurgInput) {
  if (!input || input.fishing === false || !site.water.length) return;
  if (!input.fishing) return { kindAt: () => 'river' as const, banks: fishingBanks(site, input) };
  if (!waterFillRings(site.water)) prepareWaterBoundary(site.water, site.surveyRadiusM ?? Infinity);
  const body = portBody(site, input);
  if (!body) return;
  // An estuary can support fishing access on either side of the mouth.
  const river = input.river && body.kind !== 'river'
    ? portBody(site, { ...input, harbourWaterKind: 'river' }) : undefined;
  const banks = waterBoundarySegments(site.water).filter(([a, b]) => {
    const mid = a.add(b).scale(.5);
    return body.owns(mid) || river?.owns(mid);
  });
  const kindAt = (bank: Point) => river?.owns(bank) ? 'river' as const : body.kind;
  return { kindAt, banks };
}

export function addFishingJetties(layout: Layout, input: AzgaarBurgInput): void {
  const frontage = fishingFrontage(layout.site, input);
  if (!frontage?.banks.length) return;
  const L = layout.scene.layers;
  const decks = landings(layout.site, frontage.banks, layout.green.centre, L, 1.5, input.fishing);
  for (const [i, { bank, ring, street, root }] of decks.entries()) {
    L.piers.push({ ring, kind: 'fishing-jetty', riverId: frontage.kindAt(bank) === 'river' ? input.waterfront?.riverId : undefined });
    L.roads.push({ id: `access:jetty:${i}`, kind: 'alley', role: 'service', access: true,
      width: pathWidth, path: [street, root] });
  }
}

/** The street viewer paints a single short pier from each small timber sill.
 * These landings have no port, warehouse, excavation or breakwater. */
export function streetJetties(site: Site, input: AzgaarBurgInput | undefined, centre: Point,
  blocks: { polygon: Point[] }[], walls: { a: Point; b: Point }[], links: Link[], lanes: Float32Array,
  quays: Harbour[] = [], reserved: Point[][] = []): Harbour[] {
  const frontage = fishingFrontage(site, input);
  if (!frontage?.banks.length) return [];
  const { banks, kindAt } = frontage;
  const roads = links.map(l => ({ path: l.course ?? [l.a, l.b] }));
  for (let i = 0; i < lanes.length;) {
    const count = lanes[i++], path: Point[] = [];
    for (let j = 0; j < count; j++) path.push(new Point(lanes[i++], lanes[i++]));
    roads.push({ path });
  }
  const decks = landings(site, banks, centre, {
    roads, buildings: [...blocks.map(b => ({ ring: b.polygon })), ...reserved.map(ring => ({ ring })),
      ...quays.flatMap(q => [q.quay, ...q.piers].map(([a, b]) => ({ ring: roadCorridor(a, b, 16).vertices })))],
    walls: [{ polylines: walls.map(w => [w.a, w.b]) }],
    bridges: links.flatMap(l => l.bridge ? [{ path: l.bridge, width: l.pathWidth ?? 4.5 }] : []),
  }, 3, input?.fishing); // Keep the road clearance behind the timber sill.
  return decks.map(({ bank, tangent, root, ring, street }) => {
    const kind = kindAt(bank);
    const tip = ring[2].add(ring[3]).scale(.5);
    const edge = tangent.scale(2);
    links.push({ a: street, b: root, lane: true, pathWidth });
    return {
      kind, fishing: true, riverId: kind === 'river' ? input?.waterfront?.riverId : undefined, landing: root, shore: bank,
      inland: tangent.rotate90().scale(-1), quay: [bank.subtract(edge), bank.add(edge)],
      piers: [[bank, tip]], basin: { centre: tip, radius: 1.5 },
    };
  });
}
