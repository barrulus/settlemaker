import { buildingLots, countrysidePlan } from './countryside.js';
import { Point } from '../types/point.js';
import { SeededRandom } from '../utils/random.js';
import type { ClimateTerrain } from '../appearance/climate-terrain.js';
import type { BiomeLandscape } from '../assets/skins.js';
import { ARTWORK_MANIFEST, floraKinds } from '../assets/artwork.js';
import { buildFields } from '../village/dressing/fields.js';
import { buildVegetation } from '../village/dressing/vegetation.js';
import { radialExtent } from '../village/dressing/extent.js';
import { clipPolylineToRect } from '../village/geometry.js';
import { drySegments, overlapsWater, polygonsOverlap } from '../generator/city-frontage.js';
import type { Lane } from '../village/types.js';
import type { Layout } from './layouts.js';
import polygonClipping from 'polygon-clipping';
import { waterFillPolygons, waterBoundaryPaths } from '../village/water-boundary.js';
import { growApronPath } from '../village/skeleton/apron.js';
import { Polygon } from '../geom/polygon.js';
import { roadCorridor } from '../geom/road-corridor.js';
import { PlacementIndex, placementBounds } from '../generator/placement-index.js';
import { harbourSolidRings } from '../scene/harbours.js';
import { coverageExceeded } from '../input/water-context.js';

/** Both layout techniques hand their occupied ground to the same field and
 * woodland planner. No pixel scale or population-to-diameter conversion. */
export function dressSettlement(layout: Layout, seed: number, farmland = true, mix?: BiomeLandscape & { terrain?: ClimateTerrain }): void {
  const { scene, site, green } = layout;
  const L = scene.layers;
  const harbourGround = harbourSolidRings(L.harbours);
  if (site.water.length) {
    const supplied = waterFillPolygons(site.water);
    const rings = site.water.map(r => [r.map(p => [p.x, p.y] as [number, number])]);
    const polygons = supplied ?? polygonClipping.union(rings[0], ...rings.slice(1))
      .map(poly => poly.map(r => r.map(([x, y]) => new Point(x, y))));
    L.water.polygons = polygons;
    L.water.rings = polygons.flat();
    if (supplied) L.water.shorelines = waterBoundaryPaths(site.water);
    if (site.syntheticCoast) {
      L.water.synthetic = true;
      L.water.oceanContinuation = { ...site.syntheticCoast, otherWater: site.water.slice(1) };
    }
  }
  const lots=buildingLots(layout);
  const ruralIds=new Set(layout.buildings.filter(b=>b.settlementRole==='rural').map(b=>b.id));
  // Plan before extending the approach roads, as their length affects field siting.
  const countryside = farmland ? countrysidePlan(layout, seed) : undefined;
  const builtPoints = L.buildings.flatMap(b => b.ring.map(p => new Point(p.x, p.y)));
  // Rural homes reserve their actual footprints, not an empty radial envelope
  // around every hamlet. Fields remain interleaved with inhabited countryside.
  const urbanPoints = L.buildings.filter(b => !b.id || !ruralIds.has(b.id)).flatMap(b => b.ring.map(p => new Point(p.x,p.y)));
  const extent = radialExtent(green.centre, urbanPoints, Math.max(1, green.diameter / 2));
  // Extend external approaches before fields reserve ground; their final cut
  // happens after the landscape establishes the drawing boundary.
  for (const road of L.roads) if (road.kind === 'road' && road.path.length >= 2) {
    if (Point.distance(road.path[0] as Point, green.centre) > Point.distance(road.path.at(-1)! as Point, green.centre)) { road.path.reverse(); if (road.taper) road.taper.reverse(); }
  }
  // The final apron must honour the same occupied/protected ground as rural
  // placement, including a road which rural growth previously stopped.
  const approachClaims = new PlacementIndex<Polygon>();
  const claim = (p: Polygon) => { if (p.length>2) approachClaims.insert(placementBounds(p.vertices),p); };
  for (const ring of [...L.buildings.map(b=>b.ring),...L.greens.map(g=>g.ring),...L.piers.map(p=>p.ring),...harbourGround])
    claim(new Polygon(ring.map(p=>new Point(p.x,p.y))));
  for (const wall of L.walls) for (const path of wall.polylines) for (let i=1;i<path.length;i++)
    claim(roadCorridor(path[i-1],path[i],3));
  const key = (p: {x:number;y:number}) => `${p.x.toFixed(5)},${p.y.toFixed(5)}`;
  const owners = new Map<string,number>();
  for (const road of L.roads) for (const k of new Set(road.path.map(key))) owners.set(k,(owners.get(k)??0)+1);
  for (const [i,road] of L.roads.entries()) if (road.kind === 'road' && road.path.length >= 2) {
    // A village approach and its apron are separate connected paths. Extending
    // both used to draw a straight road through the existing curved apron.
    if ((owners.get(key(road.path.at(-1)!))??0)>1) continue;
    const continuation = growApronPath({id:`landscape:${seed}:${i}`,type:'local',widthM:road.width??3,
      points:road.path.map(p=>new Point(p.x,p.y))},extent.maxM*2+1000);
    for (let j=1;j<continuation.length;j++) {
      const a=continuation[j-1],b=continuation[j],dry=drySegments(a,b,site.water)[0];
      if (!dry || Point.distance(dry[0],a)>1e-6) break;
      const corridor=roadCorridor(a,dry[1],road.width??3);
      if (overlapsWater(corridor,site.water) || approachClaims.query(placementBounds(corridor.vertices)).some(p=>polygonsOverlap(corridor,p))) break;
      road.path.push(dry[1]);
      if (Point.distance(dry[1],b)>1e-6) break;
    }
  }
  const lanes: Lane[] = L.roads.map((r, i) => ({ id: `street:${i}`, type: 'local', points: r.path.map(p => new Point(p.x, p.y)), widthM: r.width ?? 3 }));
  const reservations = [...L.greens.map(g => g.ring), ...L.piers.map(p => p.ring), ...harbourGround,
    ...L.buildings.filter(b => b.id && ruralIds.has(b.id)).map(b => b.ring)].map(r => r.map(p => new Point(p.x, p.y)));
  const farmClaims = farmland
    ? L.buildings.filter(b => b.id?.startsWith('building:rural:')).map(b => b.ring.map(p => new Point(p.x,p.y)))
    : [];
  for(const road of L.roads.filter(r=>r.id?.startsWith('street:rural:')))for(let i=1;i<road.path.length;i++) {
    const corridor=roadCorridor(road.path[i-1],road.path[i],(road.width??3)+1).vertices;
    reservations.push(corridor);
    if (farmland) farmClaims.push(corridor);
  }
  const rng = new SeededRandom(seed ^ 0x51f15e);
  // Rural housing and water access are planned independently. Only subdivide
  // the hinterland and extend the frame when the countryside is requested.
  const fields = countryside ? buildFields(site, green, lanes, countryside.urbanLots, [], rng,
    new Set(countryside.urbanLots.map(l => l.id)), reservations, {
    regionPlan: countryside.plan,
    accessible: countryside.cultivable,
    ...(farmClaims.length?{refineAround:{claims:farmClaims,targetAreaM2:1200,maxDepth:5}}:{}),
    parcelAreaM2: 1200 * Math.max(1, site.population / 20000),
    maxCutDepth: 20,
    approachLaneIds: new Set(lanes.filter((_,i)=>L.roads[i].kind==='road').map(l=>l.id)),
  }) : {blocks: [], regionPolygon: []};
  L.fields = fields.blocks.map(f => ({ ring: f.polygon, glyph: f.glyph, angleDeg: f.furrowBearingDeg }));
  const landscapePoints = [...builtPoints, ...fields.blocks.flatMap(f => f.polygon), ...fields.regionPolygon];
  const edge = radialExtent(green.centre, landscapePoints, Math.max(1, green.diameter / 2));
  // City-scale landscapes use a coarser sampling grid, with actual tree sizes
  // retained. This bounds decorative output without changing housing or units.
  const samplingScale = Math.max(1, edge.maxM / 650);
  const vegetation = buildVegetation(site, green, lanes, lots, [], fields.blocks, extent, farmland ? edge : null, extent.maxM, rng, reservations, samplingScale);
  if (samplingScale > 1) layout.diagnostics.push(`landscape vegetation sampled at ${samplingScale.toFixed(2)} times the base spacing`);
  L.vegetation.push(...vegetation.map(v => ({ at: v.position, kind: v.glyph, scale: (ARTWORK_MANIFEST[v.glyph]?.footprint?.[0] ?? 7) * (v.scale ?? 1), rotationDeg: 0 })));
  // Keep the reserved ground and placement stream stable when artists change
  // the mix. A separate random stream makes repeated entries act as weights.
  if (mix) {
    if (mix.terrain) {
      const { cultivation, rate, plantScale } = mix.terrain;
      const keep = new SeededRandom(seed ^ 0xb397);
      L.fields = L.fields.filter(() => keep.float() < cultivation);
      L.vegetation = L.vegetation.filter(() => keep.float() < Math.min(1, rate / 26));
      for (const plant of L.vegetation) plant.scale *= plantScale;
    }
    const draw = new SeededRandom(seed ^ 0x56ac);
    const pick = (pool: string[]) => pool[draw.int(0, pool.length)];
    const dry = new Set(floraKinds(site.biome));
    if (mix.flora?.length === 0) L.vegetation.length = 0;
    if (mix.fields?.length === 0) L.fields.length = 0;
    for (const plant of L.vegetation) {
      const pool = dry.has(plant.kind) ? mix.flora : mix.wetFlora ?? (mix.terrain ? mix.flora : undefined);
      if (pool) plant.kind = pick(pool);
    }
    if (mix.fields) for (const field of L.fields) field.glyph = pick(mix.fields);
  }
  // Bounds include the full painted footprint of trees and symbols. Approach
  // lengths and off-map water polygons never decide the frame.
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const include = (x: number, y: number, pad = 0) => { minX = Math.min(minX, x - pad); minY = Math.min(minY, y - pad); maxX = Math.max(maxX, x + pad); maxY = Math.max(maxY, y + pad); };
  for (const p of landscapePoints) include(p.x, p.y);
  if (!farmland) {
    // A field boundary no longer encloses parks, piers or bridge landings.
    for (const feature of [...L.greens, ...L.piers, ...(L.ground ?? [])])
      for (const p of feature.ring) include(p.x, p.y);
    for (const bridge of L.bridges ?? []) for (const p of bridge.path) include(p.x, p.y, bridge.width / 2);
  }
  for (const v of L.vegetation) include(v.at.x, v.at.y, v.scale / 2);
  for (const s of L.symbols) include(s.at.x, s.at.y, Math.hypot(s.scale, s.scaleY ?? s.scale) / 2);
  for (const w of L.walls) for (const r of w.polylines) for (const p of r) include(p.x, p.y, 5);
  for (const p of harbourGround.flat()) include(p.x, p.y, 2);
  for (const h of L.harbours ?? []) for (const f of h.fixtures) include(f.at.x, f.at.y, 6);
  scene.bounds = { min_x: minX - 20, min_y: minY - 20, max_x: maxX + 20, max_y: maxY + 20 };
  const frame = { minX: scene.bounds.min_x, minY: scene.bounds.min_y, maxX: scene.bounds.max_x, maxY: scene.bounds.max_y };
  for (const r of L.roads) r.path = clipPolylineToRect(r.path.map(p => new Point(p.x, p.y)), frame);
  L.roads = L.roads.filter(r => r.path.length > 1);
  if (site.surveyRadiusM !== undefined) {
    const radius = Math.max(...[frame.minX, frame.maxX].flatMap(x => [frame.minY, frame.maxY].map(y => Math.hypot(x, y))));
    const harbourReach = Math.max(0, ...(L.harbours ?? []).flatMap(h => [...h.basin, ...h.approach]
      .map(p => Math.hypot(p.x, p.y) + h.navigationWidth / 2)));
    const required = Math.max(radius + 1000, harbourReach);
    if (required > site.surveyRadiusM) coverageExceeded(required);
  }
}
