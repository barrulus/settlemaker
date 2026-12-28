import { drySegments, nearestOnSegment, overlapsWater, polygonsOverlap } from '../generator/city-frontage.js';
import { PlacementIndex, placementBounds } from '../generator/placement-index.js';
import { Polygon } from '../geom/polygon.js';
import { roadCorridor } from '../geom/road-corridor.js';
import { VILLAGE_POP_CEILING } from '../input/settlement-engine.js';
import type { AzgaarBurgInput } from '../input/azgaar-input.js';
import type { ScenePoint } from '../scene/scene.js';
import { Point } from '../types/point.js';
import { prepareWaterBoundary, waterBoundarySegments, waterFillRings } from '../village/water-boundary.js';
import type { Layout } from './layouts.js';
import { portBody, type Harbour } from './template-harbour.js';
import type { Site } from '../village/types.js';
import type { Link } from './template-plan.js';

type Frontage = {
  plotAccess?: Point[];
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

// A haul-out occupies dry ground, with just the bow over the water.
// Check the full width of the sand and an open run for launching the boat.
function beachSite({ root, bank, tangent }: Candidate, water: Point[][]): Point[] | undefined {
  const inward = tangent.rotate90();
  const edge = tangent.scale(4);
  const lip = bank.subtract(inward.scale(.35));
  const ring = [root.subtract(edge), root.add(edge), lip.add(edge), lip.subtract(edge)];
  if (overlapsWater(new Polygon(ring), water)) return;
  for (const offset of [-1, 0, 1]) {
    const start = bank.add(tangent.scale(offset)).add(inward.scale(.25));
    if (drySegments(start, start.add(inward.scale(4)), water).length) return;
  }
  return ring;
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

function landingCandidates(L: Frontage, banks: Point[][], centre: Point, radius: number, sillDepth: number, maxWalk: number, connectionsPerSite: number): Candidate[] {
  const streets = new PlacementIndex<[Point, Point]>();
  for (const r of L.roads) if (!r.access) for (let i = 1; i < r.path.length; i++) {
    const segment: [Point, Point] = [point(r.path[i - 1]), point(r.path[i])];
    streets.insert(placementBounds(segment), segment);
  }

  for (const p of L.plotAccess ?? []) streets.insert(placementBounds([p]), [p, p]);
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
      for (const { street, walk } of connections.slice(0, connectionsPerSite))
        candidates.push({ bank, tangent, root, street, score: walk + distance * .18 });
    }
  }

  return candidates.sort((a, b) => a.score - b.score);
}

function landings(site: Site, banks: Point[][], centre: Point, L: Frontage, sillDepth: number,
  fishing: AzgaarBurgInput['fishing']) {
  const beach = fishing === 'beach';
  const explicit = !!fishing;
  const water = waterFillRings(site.water)!;
  const radius = explicit ? Math.max(125, 3 * Math.sqrt(site.population))
    : Math.min(180, 40 + 2 * Math.sqrt(site.population));
  const local = banks.filter(([a, b]) => Point.distance(centre, nearestOnSegment(centre, a, b)) <= radius);
  const placed: (Candidate & { ring: Point[]; bend?: Point })[] = [];
  if (!local.length) return placed;
  const obstacles = obstaclesFor(L);
  const blocked = (p: Polygon) => obstacles.query(placementBounds(p.vertices)).some(q => polygonsOverlap(p, q));
  const count = beach ? 1 : Math.min(5, Math.ceil(Math.sqrt(site.population) / 15));
  const walledVillage = explicit && site.population <= VILLAGE_POP_CEILING && L.walls.some(w => w.polylines.length);
  // The closest streets may all lie inside the curtain. Include approaches
  // outside the gates and allow a short turn around the wall as a last resort.
  const candidates = landingCandidates(L, local, centre, radius, beach ? 6 : sillDepth,
    walledVillage ? 120 : explicit ? 90 : 28, walledVillage ? 120 : 3);
  const clearPath = (a: Point, b: Point) => {
    const path = roadCorridor(a, b, pathWidth);
    return path.length && !blocked(path) && !overlapsWater(path, water);
  };
  const footprint = (candidate: Candidate) => {
    const ring = beach ? beachSite(candidate, water) : deck(candidate, water, [6, 5, 7][placed.length % 3]);
    if (!ring || blocked(new Polygon(ring)) || ring.some(p => p.length > (site.surveyRadiusM ?? Infinity))) return;
    return ring;
  };
  for (const candidate of candidates) {
    const { bank, root, street } = candidate;
    if (placed.some(p => Point.distance(p.bank, bank) < 21)) continue;
    // A bridge can bring a street within reach on the opposite bank.
    // Keep automatic FMG landings on the settlement's own side.
    if (!explicit && drySegments(centre, root, water)[0]?.[1] !== root) continue;
    if (!clearPath(street, root)) continue;
    const ring = footprint(candidate);
    if (!ring) continue;
    placed.push({ ...candidate, ring });
    if (placed.length === count) break;
  }
  if (walledVillage && !placed.length) {
    for (const candidate of candidates) {
      const { root, street } = candidate;
      const across = root.subtract(street).rotate90().norm();
      const middle = root.add(street).scale(.5);
      for (const offset of [10, -10, 22, -22, 35, -35]) {
        const bend = middle.add(across.scale(offset));
        if (bend.length > (site.surveyRadiusM ?? Infinity) || !clearPath(street, bend) || !clearPath(bend, root)) continue;
        const ring = footprint(candidate);
        if (!ring) break;
        return [{ ...candidate, bend, ring }];
      }
    }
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
  const beach = input.fishing === 'beach';
  for (const [i, { bank, ring, street, root, bend }] of decks.entries()) {
    const riverId = frontage.kindAt(bank) === 'river' ? input.waterfront?.riverId : undefined;
    L.piers.push({ ring, kind: beach ? 'beach-landing' : 'fishing-jetty', riverId });
    L.roads.push({ id: `access:${beach ? 'beach' : 'jetty'}:${i}`, kind: 'alley', role: 'service', access: true,
      width: pathWidth, path: bend ? [street, bend, root] : [street, root] });
  }
}

/** Small fishing piers and shore landings use the same dry access checks.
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
  // A single homestead may have no streets at all. Start just outside
  // its plot boundary, so the footpath never runs through the houses.
  const plotAccess: Point[] = [];
  if (!roads.length && input?.fishing && !walls.length) {
    for (const { polygon } of blocks) {
      const middle = polygon.reduce((sum, p) => sum.add(p), new Point()).scale(1 / polygon.length);
      for (const [i, a] of polygon.entries()) {
        const b = polygon[(i + 1) % polygon.length];
        const edge = a.add(b).scale(.5);
        const normal = b.subtract(a).rotate90().norm();
        plotAccess.push(edge.add(normal.scale(edge.subtract(middle).dot(normal) > 0 ? .8 : -.8)));
      }
    }
  }
  const decks = landings(site, banks, centre, {
    roads, plotAccess, buildings: [...blocks.map(b => ({ ring: b.polygon })), ...reserved.map(ring => ({ ring })),
      ...quays.flatMap(q => [q.quay, ...q.piers].map(([a, b]) => ({ ring: roadCorridor(a, b, 16).vertices })))],
    walls: [{ polylines: walls.map(w => [w.a, w.b]) }],
    bridges: links.flatMap(l => l.bridge ? [{ path: l.bridge, width: l.pathWidth ?? 4.5 }] : []),
  }, 3, input?.fishing); // Keep the road clearance behind the timber sill.
  return decks.map(({ bank, tangent, root, ring, street, bend }) => {
    const kind = kindAt(bank);
    const beach = input?.fishing === 'beach';
    const tip = beach ? bank.add(tangent.rotate90().scale(2)) : ring[2].add(ring[3]).scale(.5);
    const edge = tangent.scale(beach ? 4 : 2);
    if (bend) links.push({ a: street, b: bend, lane: true, pathWidth });
    links.push({ a: bend ?? street, b: root, lane: true, pathWidth });
    return {
      kind, fishing: true, riverId: kind === 'river' ? input?.waterfront?.riverId : undefined, landing: root, shore: bank,
      inland: tangent.rotate90().scale(-1), quay: [bank.subtract(edge), bank.add(edge)],
      ...(beach ? { beach: true } : {}), piers: beach ? [] : [[bank, tip]], basin: { centre: tip, radius: 1.5 },
    };
  });
}
