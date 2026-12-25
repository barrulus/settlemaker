import { harbourProvision } from '../wards/harbour-scale.js';
import { buildingAccessPaths } from '../village/access-paths.js';
import { roadJoinWidths } from '../village/road-surface.js';
import type { AzgaarBurgInput } from '../input/azgaar-input.js';
import { VILLAGE_POP_CEILING } from '../input/settlement-engine.js';
import { mapToGenerationParams, MAX_PATCHES } from '../input/azgaar-input.js';
import { Model } from '../generator/model.js';
import { nearestCoastEdge } from '../generator/origin-shift.js';
import { cityUrbanity } from '../generator/city-character.js';
import { neighbourhoodCharacter, isNaturalCommon } from '../generator/city-neighbourhoods.js';
import { timeGenerationStage, type GenerationTimingObserver } from '../generator/timing.js';
import type { DegradedFlag } from '../generator/generation-params.js';
import { meanBuildingArea, patchAreaForDemand } from '../generator/generation-params.js';
import { buildingIds } from '../output/id-allocator.js';
import { buildScene } from '../scene/build-scene.js';
import { SCENE_VERSION, type Scene, type ScenePoint } from '../scene/scene.js';
import { Point } from '../types/point.js';
import { WardType } from '../types/interfaces.js';
import { generateVillage } from '../village/village-model.js';
import { inkExtent } from '../village/glyphs.js';
import { roadCrossSection } from '../village/cross-section.js';
import { villageWall, villageWallBoundary } from '../village/walls.js';
import { riverPolygons } from '../village/rivers.js';
import { compoundGlyph } from '../input/burg-group.js';
import { resolveGlyphFor } from '../village/deck.js';
import { buildSite } from '../village/site.js';
import { pointInPolygon } from '../geom/point-in-polygon.js';
import type { Green, Site } from '../village/types.js';
import { residentialCapacity, type DevelopmentProfile } from './development.js';
import type { SettlementBuilding, SettlementDistrict, SettlementPlacement } from './model.js';
import { shapeVillageApproaches } from './approaches.js';
import { prepareWaterBoundary, waterBoundaryPaths, waterFillRings } from '../village/water-boundary.js';
import { recessedHarbour } from './recessed-harbour.js';
import { belongingBanks, portRiverBanks, riverfrontPlacement } from './waterfront-placement.js';

export interface Layout {
  scene: Scene;
  buildings: SettlementBuilding[];
  districts: SettlementDistrict[];
  site: Site;
  green: Green;
  diagnostics: string[];
  suburbAreaLimited?: boolean;
  degradedFlags?: DegradedFlag[];
  placement?: SettlementPlacement;
}

/** The block solver's mesh has a fixed engineering scale, independent of
 * population, frame padding, theme or the amount of surrounding farmland. */
const BLOCK_METRES_PER_UNIT = 3;

function scaleScene(scene: Scene, k: number): void {
  const point = (p: ScenePoint) => { p.x *= k; p.y *= k; };
  const ring = (r: ScenePoint[]) => r.forEach(point);
  const L = scene.layers;
  L.water.rings.forEach(ring);
  for (const f of L.fields) ring(f.ring);
  for (const g of L.ground ?? []) ring(g.ring);
  for (const g of L.greens) { ring(g.ring); g.paths?.forEach(ring); if (g.pathWidth !== undefined) g.pathWidth *= k; }
  for (const b of L.buildings) ring(b.ring);
  for (const p of L.piers) ring(p.ring);
  for (const harbour of L.harbours ?? []) {
    ring(harbour.basin); ring(harbour.entrance); ring(harbour.approach);
    if (harbour.beach) ring(harbour.beach);
    for (const q of harbour.quays) { ring(q.ring); ring(q.edge); }
    for (const b of harbour.breakwaters) { ring(b.ring); ring(b.path); b.width *= k; }
    for (const b of harbour.berths) ring(b.ring);
    harbour.access.forEach(ring);
    harbour.fixtures.forEach(f => point(f.at));
    harbour.navigationWidth *= k;
  }
  for (const r of L.roads) { ring(r.path); if (r.width !== undefined) r.width *= k; if (r.taper) r.taper = [r.taper[0]*k, r.taper[1]*k]; }
  for (const s of L.symbols) { point(s.at); s.scale *= k; if (s.scaleY !== undefined) s.scaleY *= k; }
  for (const v of L.vegetation) { point(v.at); v.scale *= k; }
  for (const w of L.walls) { w.polylines.forEach(ring); w.towers.forEach(point); for (const g of w.gates) { point(g.p1); point(g.p2); } }
  for (const b of L.bridges ?? []) { ring(b.path); b.width *= k; }
  for (const key of Object.keys(scene.bounds) as Array<keyof Scene['bounds']>) scene.bounds[key] *= k;
  scene.metersPerUnit = 1;
  delete scene.buildingCapacity;
}

export const LAND_GROWTH = 1.12;
// Detached outer districts devote about a third of gross land to roofs.
// The rest includes gardens, lanes and public space.
const SUBURBAN_COVERAGE = .36;
const BLOCK_PATCH_LIMIT = 1200;
const CORE_HOMES_PER_PATCH = 26;
const OUTER_HOMES_PER_PATCH = 24;

function physicalBlend(population: number): number {
  return Math.max(0, Math.min(1, (population - 2000) / 8000));
}

export interface HousingSupply {
  core: number;
  outer: number;
  boundSuburbs?: boolean;
  outerAreaM2?: number;
}

/** Estimate the number of homes to request before subdivision. The ordinary
 * outer neighbourhood mixes dense and detached housing. At a river mouth a
 * substantial suburb beyond a capped wall is split into strips along the banks.
 * Once it outgrows the core it forms whole districts with their own interiors.
 * Most homes there have edge occupancy, with further losses to quays and roads.
 * Allow 7% spare lots and one land increment, bounded by a normal supply retry.
 * Actual dwelling capacities still come from the finished neighbourhoods. */
export function estimateHousing(input: AzgaarBurgInput, profile: DevelopmentProfile) {
  const corePeople = profile.corePopulation ?? Math.ceil(input.population * .8);
  const outerPeople = input.population - corePeople;
  const mixed = outerPeople / ((profile.centreOccupancy + profile.edgeOccupancy) / 2);
  const core = corePeople / profile.centreOccupancy;
  const bankSuburb = profile.corePopulation !== null && corePeople < input.population * .8 && outerPeople <= corePeople
    && input.port && input.harbourSize === 'large' && input.harbourWaterKind === 'ocean'
    && input.waterfront?.shoreKind === 'ocean' && input.waterfront.riverId;
  // Beyond the regular mesh, one fringe cell can cover hundreds of ordinary
  // blocks. Keep the patch count as a work limit, but also size the land for
  // the outskirts at edge occupancy. Only a real shortage increases supply.
  // Explicit rural plans rely on the approach frontage of the original
  // urban footprint for siting hamlets. Keep that allocation independent.
  const fringeHomes = outerPeople > corePeople && !profile.ruralPopulation
    ? outerPeople / profile.edgeOccupancy : undefined;
  if (!bankSuburb) {
    // Beyond the mesh ceiling extra homes cannot buy extra cells. Estimate
    // their area before subdivision. Reserve one land increment on the
    // required area, then take the square root to scale linear distances.
    const available = BLOCK_PATCH_LIMIT - Math.ceil(core / CORE_HOMES_PER_PATCH) - 2;
    const slots = available * OUTER_HOMES_PER_PATCH;
    const overloaded = fringeHomes !== undefined && input.waterContext?.status === 'measured'
      && profile.corePopulation === 10000 && profile.centreOccupancy === 8 && profile.edgeOccupancy === 4
      && slots > 0 && mixed > slots;
    const land = overloaded ? Math.min(LAND_GROWTH ** 3, Math.sqrt(mixed / slots * LAND_GROWTH)) : 1;
    return { core, outer: mixed, land, fringeHomes };
  }
  const detached = Math.round(outerPeople / profile.edgeOccupancy * 1.07);
  return { core, outer: Math.min(2 * mixed, Math.max(mixed, detached)), land: LAND_GROWTH, fringeHomes };
}

/** Calibrated against measured FMG towns. Small blocks lose a disproportionate
 * share of sites to public space and water. Their walled cores typically yield
 * ~70% of demand, unwalled towns ~80%, and detached suburbs ~50%. Taper the
 * correction as the mesh reaches its full physical scale. Keep the separate
 * river-mouth and large-fringe budgets and user-specified densities intact. */
export function surveyedTownSupply(input: AzgaarBurgInput, profile: DevelopmentProfile) {
  if (profile.preset !== 'city' || input.waterContext?.status !== 'measured'
    || (input.port && !input.waterfront)
    || input.population <= VILLAGE_POP_CEILING || input.population > 20000
    || profile.ruralPopulation || profile.centreOccupancy !== 8 || profile.edgeOccupancy !== 4) return;
  const estimate = estimateHousing(input, profile);
  if (estimate.land !== 1 || estimate.fringeHomes !== undefined) return;
  const compact = 1 - physicalBlend(input.population);
  const capped = profile.corePopulation !== null && profile.corePopulation < input.population * .8;
  return {
    core: 1 + (input.walls ? Math.max(.04, .30 * compact) : .15 * compact),
    outer: input.walls ? (capped ? 1.75 : 2) : 1.3,
    land: 1 + (LAND_GROWTH - 1) * compact,
    boundSuburbs: capped,
    outerHomes: estimate.outer,
  };
}

/** A suburb retry at unchanged land scale must buy at least one new patch. */
export function nextSuburbSupply(homes: number, supply: number): number {
  const patches = Math.max(2, Math.ceil(homes * supply / OUTER_HOMES_PER_PATCH));
  return (patches * OUTER_HOMES_PER_PATCH + 1) / homes;
}

export function blockLayout(input: AzgaarBurgInput, seed: number, profile: DevelopmentProfile, supply: HousingSupply = { core: 1, outer: 1 }, landScale = 1, onStageTiming?: GenerationTimingObserver): Layout {
  const site = buildSite({ ...input, engine: 'village' }, seed);
  const estimate = estimateHousing(input, profile);
  const coreBuildings = Math.ceil(estimate.core * supply.core);
  const outerBuildings = Math.ceil(estimate.outer * supply.outer);
  const target = Math.max(2, coreBuildings + outerBuildings);
  const k = BLOCK_METRES_PER_UNIT;
  const params = mapToGenerationParams({
    ...input, engine: 'city', waterContext: undefined, rivers: undefined,
    // The common site reader has already constructed water in metres.
    coastlineGeometry: site.water.map(r => r.map(p => ({ x: p.x / k, y: p.y / k }))),
    oceanBearing: undefined, urbanDensity: input.population / target,
  }, seed);
  params.cityLayout = true;
  if (site.group) {
    params.civicGlyph = resolveGlyphFor(site.biome, compoundGlyph(site.group));
    params.templeNeeded = true;
    if (site.group === 'fort') params.citadelNeeded = false;
  }
  // Physical street houses have a finer grain than the legacy city texture.
  // More households require more roofs, not larger merged roof symbols.
  params.textureScaleOverride = .3;
  // Keep neighbourhoods at a street-block scale when the outer city is much
  // larger than its historic core. The legacy 220-patch cap otherwise forces
  // outskirts into enormous precincts or stretches growth along distant roads.
  const patchLimit = Math.max(MAX_PATCHES, Math.min(BLOCK_PATCH_LIMIT, Math.ceil(target / CORE_HOMES_PER_PATCH) + 2));
  // On surveyed shores a citadel and a wall can block all street connections
  // in an eight-cell core. Leave more cells between them at the same land area.
  const minCore = input.population < 100 ? 4 : input.walls && input.citadel
    && input.waterContext?.status === 'measured' && input.population > VILLAGE_POP_CEILING ? 11 : 8;
  params.nCore = Math.min(patchLimit - (outerBuildings > 0 ? 1 : 0), Math.max(minCore, Math.ceil(coreBuildings / CORE_HOMES_PER_PATCH) + 2));
  params.nPatches = Math.min(patchLimit, params.nCore + (outerBuildings > 0 ? Math.max(2, Math.ceil(outerBuildings / OUTER_HOMES_PER_PATCH)) : 0));
  // Size the enclosure for the actual bounded house grain and net coverage.
  // The old calibration assumed tiny fringe roofs and repeatedly rebuilt the
  // whole city after the first physical capacity estimate came up short.
  const houseArea = meanBuildingArea(10000) * params.textureScaleOverride / .6 * .85;
  const physicalScale = Math.max(.25, Math.sqrt(coreBuildings / Math.max(1, params.nCore - 2)
    * houseArea / (.6 * patchAreaForDemand(10000))));
  // Small towns retain their compact, reviewed enclosure; their local supply
  // correction is cheap. Blend into the physical estimate before large-city
  // retries become expensive, rather than introducing a population threshold.
  const compactScale = .8 * Math.sqrt(.5 * Math.max(.16, coreBuildings / Math.max(1, params.nCore - 2) / 30));
  const blend = physicalBlend(input.population);
  // Even a forced city of a few residents needs one full civic lot.
  const demandScale = Math.max(site.group ? .75 : 0, compactScale + (physicalScale-compactScale)*blend);
  // A constrained shore can divert growth all the way to oversized fringe
  // cells even before the suburb outgrows the core. Limit gross land too.
  const fringeHomes = estimate.fringeHomes ?? (supply.boundSuburbs ? estimate.outer : undefined);
  const outerArea = fringeHomes === undefined ? undefined
    : supply.outerAreaM2 !== undefined ? supply.outerAreaM2 / (k * k)
    : fringeHomes * supply.outer * houseArea / SUBURBAN_COVERAGE;
  params.development = { coreBuildings, texturePopulation: 10000, metresPerUnit: k, landScale: landScale * estimate.land * demandScale,
    outerLandScale: Math.sqrt(1.7), outerArea };
  // A direction-only ocean is an illustration, not surveyed geography. The
  // shared site's village standoff scales with sqrt(population), whereas city
  // housing uses a much denser physical footprint. Align that illustrated
  // coast with the actual city enclosure before classifying any land or water.
  // Keep the generated bay's shape, and leave explicit/measured shores and
  // rivers exactly where their caller put them.
  const syntheticOcean = site.syntheticCoast !== undefined;
  if (syntheticOcean && site.water[0]) {
    const radius = new Model({ ...params, coastlineGeometry: undefined, harbourSize: undefined }).probeWallRadius() * k;
    const nearest = nearestCoastEdge([site.water[0]]);
    if (nearest && nearest.distance > radius * .4) {
      const pull = nearest.distance - radius * .4;
      // The site reader may already have indexed this water array.
      const ocean = site.water[0].map(p => new Point(p.x - nearest.bearing.x * pull, p.y - nearest.bearing.y * pull));
      site.water = [ocean, ...site.water.slice(1)];
      if (site.syntheticCoast) site.syntheticCoast.shoreline = ocean.slice(0, -2);
    }
  }
  // Dissolve overlapping sea/river pieces before the city uses even-odd water
  // tests. Physical bank queries must never select internal or survey edges.
  if (!waterFillRings(site.water)) prepareWaterBoundary(site.water, site.surveyRadiusM ?? Infinity);
  params.coastlineGeometry = waterFillRings(site.water)!.map(r => r.map(p => new Point(p.x / k, p.y / k)));
  params.waterShorelines = waterBoundaryPaths(site.water).map(r => r.map(p => new Point(p.x / k, p.y / k)));
  if (syntheticOcean) site.shorelines = belongingBanks(waterBoundaryPaths(site.water), [site.water[0]]);
  params.coastalShorelines = site.shorelines?.map(path => path.map(p => p.scale(1 / k)));
  params.waterSurveyRadius = site.surveyRadiusM === undefined ? undefined : site.surveyRadiusM / k;
  const bodies = input.waterContext?.status === 'measured' ? input.waterContext.bodies : [];
  params.harbourWaterKind = input.harbourWaterKind ?? (site.syntheticCoast ? 'ocean'
    : bodies.length === 1 ? bodies[0].kind : !bodies.length && input.rivers?.length && !input.coastlineGeometry?.length ? 'river' : undefined);
  // A river mouth is one connected water union, but a sea port must berth on
  // its sea bank. Keep every bank for collision checks and filter only the
  // candidate berthing edges by the caller's explicit body associations.
  const owned = bodies.filter(b => b.kind === params.harbourWaterKind).flatMap(b => b.polygonIndices ?? []);
  const riverBanks = portRiverBanks(input, seed);
  // Crossings also serve river towns with no port designation. An explicit
  // river association (including a missing one) still takes precedence.
  const crossingBanks = riverBanks ?? riverPolygons(input, seed);
  if (crossingBanks.length) params.riverShorelines = belongingBanks(waterBoundaryPaths(site.water), crossingBanks)
    .map(path => path.map(p => p.scale(1 / k)));
  const portBanks = owned.length ? owned.map(i => site.water[i]) : params.harbourWaterKind === 'river' ? riverBanks : undefined;
  if (portBanks) params.harbourShorelines = belongingBanks(waterBoundaryPaths(site.water), portBanks)
    .map(path => path.map(p => p.scale(1 / k)));
  const radius = input.port && input.harbourWaterKind === 'river'
    ? new Model({ ...params, coastlineGeometry: undefined, harbourSize: undefined }).probeWallRadius() * k : 0;
  const placement = riverfrontPlacement(input, site, radius, seed);
  const offset = placement ? new Point(placement.offsetM.x, placement.offsetM.y) : new Point(0, 0);
  if (placement) {
    const shift = (rings: Point[][]) => rings.map(r => r.map(p => p.subtract(offset.scale(1 / k))));
    params.coastlineGeometry = shift(params.coastlineGeometry!);
    params.waterShorelines = shift(params.waterShorelines!);
    if (params.harbourShorelines) params.harbourShorelines = shift(params.harbourShorelines);
    if (params.riverShorelines) params.riverShorelines = shift(params.riverShorelines);
    if (params.coastalShorelines) params.coastalShorelines = shift(params.coastalShorelines);
    if (site.surveyRadiusM !== undefined) {
      params.waterSurveyRadius = Math.max(0, site.surveyRadiusM - offset.length) / k;
      params.waterSurveyOriginOffsetM = offset.length;
    }
  }
  const canRecess = harbourProvision(input.population) === 'port' && input.port && input.harbourSize === 'large' && params.harbourWaterKind === 'ocean'
    && (site.syntheticCoast !== undefined || input.waterfront?.shoreKind === 'ocean');
  let model = canRecess ? recessedHarbour(params, site, k, onStageTiming) : null;
  const recessed = model !== null;
  if (!model) {
    model = new Model(params);
    model.onStageTiming = onStageTiming;
    model.generate();
  }
  const scene = timeGenerationStage('scene', onStageTiming, () => buildScene(model, { shift: { dx: offset.x / k, dy: offset.y / k, source: placement ? 'riverfront' : 'none' } }));
  scene.layers.water.synthetic = syntheticOcean;
  // Outer commons can retain a natural grove rather than a formal civic lawn.
  // Their ground was reserved by createWards, before residential subdivision.
  const natural = new Set(model.patches.filter(p => p.ward?.type === WardType.Park && isNaturalCommon(model,p))
    .flatMap(p => p.ward!.geometry.map(g => `${g.vertices[0]?.x + offset.x / k},${g.vertices[0]?.y + offset.y / k}`)));
  for (const g of scene.layers.greens) if (natural.has(`${g.ring[0]?.x},${g.ring[0]?.y}`)) g.purpose = 'natural';
  scaleScene(scene, k);
  const ids = buildingIds(model);
  const excluded = new Set([WardType.Castle, WardType.Cathedral, WardType.Market, WardType.Harbour, WardType.Park, WardType.Water, WardType.Empty]);
  const footprints = new Map(scene.layers.buildings.map(b => [b.id, b.ring]));
  const buildings: SettlementBuilding[] = [];
  const districts: SettlementDistrict[] = [];
  for (const [i, patch] of model.patches.entries()) {
    if (!patch.ward || (!patch.ward.geometry.length && !patch.withinCity)
      || [WardType.Water,WardType.Empty].includes(patch.ward.type)) continue;
    const urbanity = patch.zone === 'core' ? 1 : cityUrbanity(model, patch);
    const id = `district:${i}`;
    const insideWalls = model.wall !== null && patch.withinWalls;
    const settlementRole = patch.ward.type === WardType.Farm ? 'rural' as const : 'urban' as const;
    districts.push({ id, urbanity, insideWalls, settlementRole,
      character: patch.ward.type === WardType.Park ? 'green' : settlementRole === 'rural' ? 'rural'
        : excluded.has(patch.ward.type) ? 'civic' : neighbourhoodCharacter(model, patch),
      occupiedAreaM2: patch.ward.type === WardType.Park ? 0 : patch.ward.geometry.reduce((sum,b) => sum + Math.abs(b.square) * k * k, 0),
      areaM2: Math.abs(patch.shape.square) * k * k,
      boundary: patch.shape.vertices.map(p => ({ x: p.x * k + offset.x, y: p.y * k + offset.y })) });
    // Public neighbourhoods are still part of the city land area. Their
    // buildings contribute no residential capacity, but omitting the district
    // makes parks, squares and temple precincts look like holes in the city.
    if (excluded.has(patch.ward.type)) continue;
    for (const building of patch.ward.geometry) {
      const buildingId = ids.get(building)!;
      buildings.push({ id: buildingId, districtId: id, footprint: footprints.get(buildingId)!, urbanity, settlementRole,
        insideWalls, capacity: residentialCapacity(profile, urbanity), residents: 0 });
    }
  }
  const plaza = (model.plaza?.ward?.publicSpace ?? model.plaza?.shape)?.vertices.map(p => new Point(p.x * k + offset.x, p.y * k + offset.y));
  const diagnostics = [...model.degradedFlags].map(f => `layout could not place ${f}`);
  if (site.group) {
    const main = scene.layers.symbols.find(s => s.id === params.civicGlyph);
    const building = main && scene.layers.buildings.find(b => b.id === main.buildingId);
    if (building) building.kind = site.group;
    else diagnostics.push(`No suitable civic site for ${site.group}.`);
  }
  if (canRecess) diagnostics.push(recessed
    ? 'Harbour basin recessed into the locally inferred shoreline.'
    : 'A recessed harbour basin could not fit this waterfront; retained the available shoreline infrastructure.');
  if (placement) diagnostics.push(`River-port town anchored ${Math.round(offset.length)} metres toward its declared river bank; water geography is unchanged.`);
  if (input.port && input.harbourSize) {
    const harbour = scene.layers.harbours?.[0];
    if (!harbour) {
      diagnostics.push('Harbour requested, but no accessible waterfront with room for a quay could be placed.');
      if (site.waterContextResult && !site.waterContextResult.issues.some(i => i.code === 'water-harbour-unavailable'))
        site.waterContextResult.issues.push({ code: 'water-harbour-unavailable' });
    } else if (harbourProvision(input.population) === 'port' && input.harbourSize === 'large' && harbour.kind === 'landing') {
      diagnostics.push('The available waterfront fits a landing, but not a navigable harbour basin.');
    }
  }
  return { scene, buildings, districts, site, suburbAreaLimited: model.suburbAreaLimited, ...(placement ? { placement } : {}),
    green: { centre: offset, diameter: 0, bearingDeg: 0, shape: 'sm-green-round', variant: 'a', ...(plaza ? { outline: plaza } : {}) },
    degradedFlags: [...model.degradedFlags], diagnostics };
}

export function frontageLayout(input: AzgaarBurgInput, seed: number, profile: DevelopmentProfile): Layout {
  const village = generateVillage({ ...input, engine: 'village' }, seed, undefined, { landscape: false, occupancy: profile.edgeOccupancy });
  const scene: Scene = { version: SCENE_VERSION, seed, name: input.name, population: input.population,
    biome: village.site.biome, metersPerUnit: 1,
    bounds: { min_x: village.frame.minX, min_y: village.frame.minY, max_x: village.frame.maxX, max_y: village.frame.maxY },
    layers: { water: { rings: village.site.water.map(r => r.map(p => ({ ...p }))), synthetic: input.oceanBearing !== undefined && !input.coastlineGeometry?.length },
      fields: [], furrows: [], greens: [], vegetation: [], symbols: [], roads: [], buildings: [], piers: [], walls: [] } };
  const L = scene.layers;
  for (const lane of village.lanes) L.roads.push({ id: lane.id, path: lane.points.map(p => ({ ...p })), kind: lane.routeRole === 'approach' ? 'road' : 'alley', width: roadCrossSection(lane).surfaceM, routeIds: lane.sourceRouteIds });
  // Water-routed approaches already encode their bank/bridge constraints.
  if (!village.site.water.length) L.roads = shapeVillageApproaches(L.roads,seed);
  const surfaceLanes = L.roads.map((r, i) => ({ id: String(i), type: 'local' as const,
    widthM: r.width!, surfaceWidthM: r.width!, sourceRouteIds: r.routeIds, points: r.path.map(p => new Point(p.x, p.y)) }));
  const tapers = roadJoinWidths(surfaceLanes);
  for (const [i, road] of L.roads.entries()) {
    const widths = tapers.get(String(i));
    if (widths) road.taper = widths;
  }
  for (const access of buildingAccessPaths(village)) L.roads.push({
    id: `access:${access.buildingId}`, path: access.points.map(p => ({...p})), kind: 'alley', role: 'service', width: .8, access: true,
  });
  for (const b of village.buildings) L.symbols.push({ artworkVariant:b.artworkVariant, id: b.glyph, at: { ...b.position }, scale: b.footprint[0], scaleY: b.footprint[1], rotationDeg: b.bearingDeg, zBand: 'structure', buildingId: b.id });
  for (const b of village.buildings) {
    const ink = inkExtent(b.glyph, b.footprint);
    const hw = ink.width / 2, hd = ink.depth / 2;
    const angle = b.bearingDeg * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
    const ring = [[-hw,-hd],[hw,-hd],[hw,hd],[-hw,hd]].map(([x,y]) => ({
      x: b.position.x + x*c - y*s, y: b.position.y + x*s + y*c,
    }));
    const group = b.lotId.startsWith('landmark:compound:') ? village.site.group : undefined;
    L.buildings.push({ id: b.id, ring, kind: group ?? 'Craftsmen', landmark: !!group || b.occupancy === 0, glyphBacked: true });
  }
  const green = village.green;
  const outline = green.outline ?? Array.from({ length: 32 }, (_, i) => new Point(green.centre.x + Math.cos(i * Math.PI / 16) * green.diameter / 2, green.centre.y + Math.sin(i * Math.PI / 16) * green.diameter / 2));
  L.greens.push({ ring: outline.map(p => ({ ...p })), purpose: 'civic', surface: 'paved' });
  let boundary: Point[] = [];
  if (input.walls) {
    const ordered = [...village.buildings].sort((a, b) => a.position.length - b.position.length || a.id.localeCompare(b.id));
    let capacity = 0;
    const enclosed = ordered.filter(b => {
      if (capacity >= (profile.corePopulation ?? input.population)) return false;
      capacity += b.occupancy;
      return true;
    });
    boundary = villageWallBoundary(enclosed, [], outline);
    L.walls.push(villageWall(boundary, surfaceLanes, village.site.water, village.site.biome));
  }
  L.bridges = village.bridges.filter(b => b.centreline && b.narrow).map(b => ({ id: b.id, path: b.centreline!, width: roadCrossSection(village.lanes.find(l => l.id === b.laneId)!).surfaceM }));
  const footprints = new Map(L.buildings.map(b => [b.id, b.ring]));
  const buildings = village.buildings.map(b => ({ id: b.id, districtId: 'district:frontage', footprint: footprints.get(b.id)!,
    capacity: b.occupancy, residents: 0, urbanity: 0, insideWalls: input.walls && pointInPolygon(b.position, boundary) }));
  for (const b of buildings) b.districtId = b.insideWalls ? 'district:frontage:inside' : 'district:frontage:outside';
  return { scene, buildings, districts: [true, false].flatMap(insideWalls => {
    const members = village.buildings.filter(b => buildings.find(account => account.id === b.id)!.insideWalls === insideWalls);
    return members.length ? [{ id: `district:frontage:${insideWalls ? 'inside' : 'outside'}`, boundary: villageWallBoundary(members, [], outline), urbanity: 0, insideWalls }] : [];
  }),
    site: village.site, green, diagnostics: village.diagnostics.filter(d => !d.startsWith('water strangled')) };
}
