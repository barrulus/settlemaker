import { cityUrbanity } from '../generator/city-character.js';
import { gateOpeningHalfWidth } from './gate-opening.js';
import { cityLocalStreets } from '../generator/city-streets.js';
import { MAIN_STREET } from '../wards/ward.js';
import { edgeInsetScale } from '../generator/generation-params.js';
import { selectFloraAt } from '../assets/landscape-placement.js';
import { fieldKinds, ARTWORK_MANIFEST } from '../assets/artwork.js';
import { cityCrossings } from './crossings.js';
import { Point } from '../types/point.js';
import { WardType } from '../types/interfaces.js';
import type { Model } from '../generator/model.js';
import type { CurtainWall } from '../generator/curtain-wall.js';
import { computeLocalBounds } from '../generator/bounds.js';
import { applyOutputShift, NO_SHIFT, type OriginShift } from '../generator/origin-shift.js';
import { Farm } from '../wards/farm.js';
import { Harbour } from '../wards/harbour.js';
import { Castle } from '../wards/castle.js';
import { Park } from '../wards/park.js';
import { SeededRandom } from '../utils/random.js';
import { pointInPolygon } from '../geom/point-in-polygon.js';
import { Polygon } from '../geom/polygon.js';
import { canopyKindsFor } from '../assets/asset-sets.js';
import { buildingIds } from '../output/id-allocator.js';
import { cityMetersPerUnit } from '../generator/city-glyphs.js';
import { resolveGlyphFor } from '../village/deck.js';
import { scoreBuildings, scoringReference } from '../poi/poi-selector.js';
import {
  SCENE_VERSION,
  type Scene, type ScenePoint, type RoadFeature, type BuildingFeature,
  type WallFeature, type WallGate,
} from './scene.js';

const LANDMARK_TYPES = new Set<WardType>([WardType.Castle, WardType.Cathedral, WardType.Market]);
const GATE_BAR_HALF = 2.7; // THICK_STROKE(1.8) * 1.5 — matches prior renderGate geometry

export interface BuildSceneOptions {
  shift?: OriginShift;
  padding?: number;
}

/** Pure extraction: Model → semantic Scene in OUTPUT coordinates. */
export function buildScene(model: Model, options: BuildSceneOptions = {}): Scene {
  const shift = options.shift ?? NO_SHIFT;
  const padding = options.padding ?? 20;
  const sc = (p: { x: number; y: number }): ScenePoint => {
    const [x, y] = applyOutputShift(p.x, p.y, shift);
    return { x, y };
  };
  const ring = (pts: ReadonlyArray<{ x: number; y: number }>): ScenePoint[] => pts.map(sc);
  const ids = buildingIds(model);

  const scene: Scene = {
    version: SCENE_VERSION,
    seed: model.params.seed,
    population: model.params.population,
    ...(model.usesCityLayout ? { buildingCapacity: model.getBuildingCapacity() } : {}),
    metersPerUnit: cityMetersPerUnit(model),
    ...(model.params.biome != null ? { biome: model.params.biome } : {}),
    bounds: computeLocalBounds(model, padding, shift),
    layers: {
      water: {
        rings: model.getWaterRings().map(r => ring(r)),
        synthetic: model.syntheticCoast !== null,
      },
      fields: [], furrows: [], greens: [], vegetation: [],
      symbols: model.symbols.map(s => ({
        id: resolveGlyphFor(model.params.biome ?? 'temperate', s.id),
        ...(s.materialVariant?{materialVariant:s.materialVariant}:{}),
        ...(s.artworkVariant!==undefined?{artworkVariant:s.artworkVariant}:{}),
        at: sc(s.at), scale: s.scale, rotationDeg: s.rotationDeg, zBand: s.zBand,
        ...(s.scaleY !== undefined ? { scaleY: s.scaleY } : {}),
        ...(s.building && ids.has(s.building) ? { buildingId: ids.get(s.building) } : {}),
        ...(s.buildings ? { buildingIds: s.buildings.flatMap(b => ids.has(b) ? [ids.get(b)!] : []) } : {}),
      })),
      roads: [], buildings: [], piers: [], walls: [],
    },
  };

  const plannedCrossings = new Set<RoadFeature>();
  for (const artery of model.arteries) {
    scene.layers.roads.push({ path: ring(artery.vertices), kind: 'artery', role: 'trunk',
      ...(model.usesCityLayout ? { width: MAIN_STREET * edgeInsetScale(model.params.development?.texturePopulation ?? model.params.population) } : {}),
    } as RoadFeature);
    if (model.riverSuburbRoads.includes(artery)) plannedCrossings.add(scene.layers.roads.at(-1)!);
  }
  for (const road of model.roads) {
    scene.layers.roads.push({ path: ring(road.vertices), kind: 'road', role: 'approach',
      ...(model.usesCityLayout ? { width: MAIN_STREET * edgeInsetScale(model.params.development?.texturePopulation ?? model.params.population) } : {}),
    } as RoadFeature);
    if (model.riverSuburbRoads.includes(road)) plannedCrossings.add(scene.layers.roads.at(-1)!);
  }

  for (const street of cityLocalStreets(model)) {
    scene.layers.roads.push({ path: ring([street.a, street.b]), kind: 'alley', role: 'street', width: street.width });
  }

  for (const patch of model.patches) {
    const ward = patch.ward;
    if (!ward) continue;
    for (const lane of ward.lanes) scene.layers.roads.push({ path: ring([lane.a, lane.b]), kind: 'alley', role: 'service', width: lane.width });
    if (ward instanceof Farm) {
      for (let i = 0; i < ward.subPlots.length; i++) {
        const plot = ward.subPlots[i];
        if (plot.length >= 3) {
          const crops = fieldKinds(model.params.biome, model.params.biome === 'desert' || (model.params.riverPath?.length ?? 0) > 1);
          scene.layers.fields.push({
            ...(crops.length ? {glyph:crops[(scene.layers.fields.length+Math.abs(model.params.seed))%crops.length]} : {}),
            ring: ring(plot),
            angleDeg: ward.plotAngles[i] ?? 0,
            ...(i === ward.millPlotIndex ? { hatch: false } : {}),
          });
        }
      }
      // furrows layer stays empty — see Furrow deprecation note in scene.ts.
      // Farm buildings still land in `buildings` via the geometry loop below.
    }
    if (ward.type === WardType.Park) {
      for (const grove of ward.geometry) {
        scene.layers.greens.push({ purpose: 'public', ring: ring(grove.vertices), ...(ward instanceof Park && ward.paths.length
          ? { paths: ward.paths.map(ring), pathWidth: ward.pathWidth } : {}) });
      }
      continue; // groves are greens, not buildings
    }
    if(model.usesCityLayout && ward.type!==WardType.Farm && ward.geometry.length && cityUrbanity(model,patch)>=.75)
      (scene.layers.ground??=[]).push({surface:'paved',ring:ring(patch.shape.vertices)});
    for(const garden of ward.gardens)scene.layers.greens.push({purpose: 'private',...(garden.surface?{surface:garden.surface}:{}),ring:ring(garden.ring.vertices),paths:garden.access.length?[ring(garden.access)]:[],pathWidth:.3});
    for(const compound of ward.compounds)for(const court of compound.courts)
      scene.layers.greens.push({purpose:'private',surface:'paved',ring:ring(court.vertices)});
    if(ward.publicSpace)scene.layers.greens.push({purpose:'civic',surface:'paved',ring:ring(ward.publicSpace.vertices)});
    for (const poly of ward.geometry) {
      scene.layers.buildings.push({
        id: ids.get(poly),
        ring: ring(poly.vertices),
        kind: String(ward.type),
        landmark: LANDMARK_TYPES.has(ward.type) && !(ward.type === WardType.Market && ward.publicSpace)
          && (ward.type !== WardType.Cathedral || !ward.principalBuilding || poly === ward.principalBuilding),
        ...(model.usesCityLayout || model.glyphBackedBuildings.has(poly)
          ? { glyphBacked: model.glyphBackedBuildings.has(poly) } : {}),
      } as BuildingFeature);
    }
    if (ward instanceof Harbour) {
      const harbourId = ward.plan ? `harbour:${scene.layers.harbours?.length ?? 0}` : undefined;
      if (ward.plan) {
        const p = ward.plan;
        (scene.layers.harbours ??= []).push({ id: harbourId!, kind: p.kind,
          basin: ring(p.basin), ...(p.beach ? { beach: ring(p.beach) } : {}), entrance: [sc(p.entrance[0]), sc(p.entrance[1])], approach: ring(p.approach),
          quays: p.quays.map(q => ({ ring: ring(q.ring), edge: ring(q.edge) })),
          breakwaters: p.breakwaters.map(b => ({ ring: ring(b.ring), path: ring(b.path), width: b.width })),
          berths: p.berths.map(b => ({ ring: ring(b.vertices) })), access: p.access.map(ring),
          fixtures: p.fixtures.map(f => ({ ...f, at: sc(f.at) })), navigationWidth: p.navigationWidth,
        });
      }
      for (const pier of ward.piers) {
        scene.layers.piers.push({ ring: ring(pier.vertices), ...(harbourId ? { harbourId } : {}) });
      }
    }
  }

  if (model.wall !== null) {
    scene.layers.walls.push(wallFeature(model.wall, false, sc, model, scene.layers.roads));
  }
  if (model.citadel !== null && model.citadel.ward instanceof Castle) {
    scene.layers.walls.push(wallFeature(model.citadel.ward.wall, true, sc, model, scene.layers.roads));
  }

  // Church mark: identifies the cathedral's principal building. Anchored to
  // the SAME building the cathedral POI adopts (tier-1-first ⇒ usedBuildings
  // empty ⇒ scoreBuildings[0]); scaled to the building's short axis per the
  // manifest scaleTo contract; locked upright.
  // This mark's single-ward `.find()` and the POI's pooled `patchesWithWard`
  // read coincide only because Cathedral is a singleton ward (at most one
  // patch carries it per burg) — a ward-distribution invariant, not
  // something this code enforces itself.
  const cathedralWard = model.patches.find(p => p.ward?.type === WardType.Cathedral)?.ward;
  if (cathedralWard != null && cathedralWard.geometry.length > 0) {
    const building = scoreBuildings(cathedralWard.geometry, scoringReference(model))[0];
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const v of building.vertices) {
      if (v.x < minX) minX = v.x;
      if (v.y < minY) minY = v.y;
      if (v.x > maxX) maxX = v.x;
      if (v.y > maxY) maxY = v.y;
    }
    const shortSide = Math.min(maxX - minX, maxY - minY);
    scene.layers.symbols.push({
      id: 'sm-mark-church',
      at: sc(building.centroid),
      scale: Math.max(2, shortSide * 0.55), // lot-short-axis*0.55 per manifest, floored for legibility
      rotationDeg: 0,                        // rotation: locked
      zBand: 'overlay',
    });
  }

  scene.layers.bridges = cityCrossings(scene.layers.roads, scene.layers.water.rings, plannedCrossings);
  scatterVegetation(model, scene, sc);

  return scene;
}

function wallFeature(
  wall: CurtainWall,
  large: boolean,
  sc: (p: { x: number; y: number }) => ScenePoint,
  model: Model,
  roads: RoadFeature[],
): WallFeature {
  const gates: WallGate[] = wall.gates.map(gate => {
    const dir = wall.shape.next(gate).subtract(wall.shape.prev(gate));
    const half = model.usesCityLayout ? gateOpeningHalfWidth(sc(gate),
      [sc(wall.shape.prev(gate)),sc(wall.shape.next(gate))], roads, cityMetersPerUnit(model), large) : GATE_BAR_HALF;
    dir.normalize(half);
    const meta = model.border?.gateMeta.get(gate);
    return {
      p1: sc(gate.subtract(dir)),
      p2: sc(gate.add(dir)),
      routeIds: (meta?.routes ?? []).flatMap(r => (r.routeId != null ? [r.routeId] : [])),
    };
  });
  return {
    polylines: activeWallPolylines(wall).map(pl => pl.map(sc)),
    towers: wall.towers.map(sc),
    gates,
    large,
  };
}

/** Group consecutive active wall segments into polylines (moved from svg-builder). */
export function activeWallPolylines(wall: CurtainWall): Point[][] {
  const len = wall.shape.length;
  if (wall.segments.every(s => s)) {
    return [[...wall.shape.vertices, wall.shape.vertices[0]]];
  }
  const polylines: Point[][] = [];
  let current: Point[] | null = null;
  for (let i = 0; i < len; i++) {
    if (wall.segments[i]) {
      if (current === null) current = [wall.shape.vertices[i]];
      current.push(wall.shape.vertices[(i + 1) % len]);
    } else if (current !== null) {
      polylines.push(current);
      current = null;
    }
  }
  if (current !== null) {
    if (polylines.length > 0 && polylines[0][0] === current[current.length - 1]) {
      current.pop();
      polylines[0] = [...current, ...polylines[0]];
    } else {
      polylines.push(current);
    }
  }
  return polylines;
}

/**
 * Deterministic tree scatter in park groves. Uses its own SeededRandom
 * derived arithmetically from the model seed so the generation stream is
 * untouched: scenes can be rebuilt any number of times with identical
 * results and zero effect on layout.
 */
function scatterVegetation(
  model: Model,
  scene: Scene,
  sc: (p: { x: number; y: number }) => ScenePoint,
): void {
  const rng = new SeededRandom((model.params.seed ^ 0x5eed) >>> 0 || 1);
  const kinds = canopyKindsFor(model.params.biome);
  for (const patch of model.patches) {
    const ward = patch.ward;
    if (!ward || ward.type !== WardType.Park || !ward.geometry.length) continue;
    if (ward instanceof Park && model.usesCityLayout) {
      for (const tree of ward.trees) scene.layers.vegetation.push({ ...tree, at: sc(tree.at) });
      continue;
    }
    for (const grove of ward.geometry) {
      const poly = new Polygon(grove.vertices);
      const area = Math.abs(poly.square);
      const n = Math.min(24, Math.floor(area / 12));
      if (n === 0) continue;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const v of grove.vertices) {
        if (v.x < minX) minX = v.x;
        if (v.y < minY) minY = v.y;
        if (v.x > maxX) maxX = v.x;
        if (v.y > maxY) maxY = v.y;
      }
      let placed = 0;
      for (let attempt = 0; attempt < n * 10 && placed < n; attempt++) {
        const p = new Point(minX + rng.float() * (maxX - minX), minY + rng.float() * (maxY - minY));
        if (!pointInPolygon(p, grove.vertices)) continue;
        const kind=selectFloraAt(model.params.biome??'temperate',p.x*(scene.metersPerUnit??1),p.y*(scene.metersPerUnit??1),model.params.seed,rng.float());
        scene.layers.vegetation.push({
          at: sc(p), kind,
          scale: (1.6 + rng.float() * 1.2)*Math.min(1,(ARTWORK_MANIFEST[kind]?.footprint?.[0]??7)/7),
          rotationDeg: Math.round(rng.float() * 360),
        });
        placed++;
      }
    }
  }
}
