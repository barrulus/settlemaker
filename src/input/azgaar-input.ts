import type { WallType } from './wall-type.js';
import type { SettlementEngine } from './settlement-engine.js';
import { normaliseVillageBiome } from '../village/theme.js';
import type { WaterContextV1 } from './water-context.js';
import { Point } from '../types/point.js';
import type { GenerationParams, RoadEntry, RouteKind, RouteRelief } from '../generator/generation-params.js';
import { toLegacyKind, type RouteType } from '../village/route-class.js';
import { densityCurve, perPatchDensity } from '../generator/generation-params.js';

/**
 * A road bearing either as a plain compass angle (back-compat) or a richer record
 * carrying the caller's route_id so questables-style consumers can round-trip
 * the matched route on each gate output feature.
 */
export type RoadBearingInput =
  | number
  | {
      bearing_deg: number;
      route_id?: string;
      /**
       * Either the legacy three-kind form or a real route class from the
       * seven-type vocabulary. Widened, never replaced — `road`, `foot` and
       * `sea` remain valid input forever (see src/village/route-class.ts).
       */
      kind?: RouteKind | RouteType | 'roads' | 'trails';
      group?: 'roads' | 'trails';
      /** Continuation/growth hint only. Supply every actual approach separately. */
      through?: boolean;
      relief?: RouteRelief;
      followsRiver?: boolean;
    };

/**
 * Input data from Azgaar's Fantasy Map Generator (maps_burgs table).
 */
export interface AzgaarBurgInput {
  /** Measured survey coverage or explicit unknown units, supported by both physical layouts. */
  waterContext?: WaterContextV1;
  /** FMG cell adjacency is a settlement relationship, not a surveyed marker offset.
   * Explicitly permits local waterfront inference while retaining source identity. */
  waterfront?: { riverId?: string; shoreKind?: 'ocean' | 'lake'; shoreFeatureId?: string };
  /** FMG burg group. Custom and ordinary names keep the standard layout. */
  group?: string;
  name: string;
  population: number;
  /** Defaults to auto: village through 1000 people, city above it. */
  engine?: SettlementEngine;
  port: boolean;
  citadel: boolean;
  walls: boolean;
  /** Material override. Omit to follow population and biome. */
  wallType?: WallType;
  plaza: boolean;
  temple: boolean;
  shanty: boolean;
  capital: boolean;
  culture?: string;
  elevation?: number;
  temperature?: number;
  /**
   * Compass bearings (degrees, 0=N clockwise) of roads approaching the burg.
   * Bare numbers work for back-compat; pass objects to have the matched
   * `route_id` echoed back on the gate output feature.
   */
  roadBearings?: RoadBearingInput[];
  /** Compass bearing (degrees, 0=N clockwise) to nearest ocean — fallback shoreline, independent of port */
  oceanBearing?: number;
  /** Generate a seeded local river in the absence of a supplied survey. */
  river?: boolean;
  /** Downstream compass bearing for a generated inland river. Omit for a seeded direction. */
  riverBearing?: number;
  /** True for fishing piers, beach for a shore landing. Omit to retain automatic FMG landings. */
  fishing?: boolean | 'beach';
  /** Request or suppress a stone circle. Omit for occasional village henges. */
  henge?: boolean;
  /** Requested harbour size when port is enabled. */
  harbourSize?: 'large' | 'small';
  /** Water used by this port; never inferred from the burg's "Naval" label. */
  harbourWaterKind?: 'ocean' | 'lake' | 'river';
  /** Source river used by a river port, matching rivers[].id. Prevents attaching
   * the town to an unrelated nearby channel. */
  harbourRiverId?: string;
  /** @deprecated Retained for old inputs. Use development.centreOccupancy and
   * development.edgeOccupancy; the physical planner reports this ignored field. */
  urbanDensity?: number;
  /**
   * @deprecated Retained for old inputs. Use development.corePopulation;
   * the physical planner reports this ignored field.
   */
  coreCapacity?: number;
  /** Regional name, FMG Köppen code or label, or a loaded pack biome. */
  biome?: string;
  /** FMG Köppen code or label for climate. A separate biome supplies local vegetation. */
  koppen?: string;
  /** Trade-center burg — guarantees a market/plaza ward (Azgaar wishlist). */
  trade?: boolean;
  /**
   * Water polygons surrounding the burg, in burg-local metres (origin at
   * burg centre; x east, y south) for both village and city layouts.
   * Each entry describes a filled water polygon (ocean, lake, river,
   * cove, etc.), not a shoreline or river centreline. Rings close implicitly.
   *
   * A nonempty array replaces the `oceanBearing` fallback with supplied geometry.
   * With measured waterContext, an explicit empty array declares no ocean/lake
   * water in the survey; without waterContext, an empty array allows the fallback.
   * `oceanBearing` remains an acceptable fallback when vector coastlines are
   * not available.
   */
  coastlineGeometry?: Array<Array<{ x: number; y: number }>>;
  /** River surveys in burg-local metres for both layouts, added to water polygons. The
   * generator bends coarse centrelines unless meander is explicitly false.
   * An explicit waterfront association separately permits local course and mouth inference. */
  rivers?: Array<{
    id?: string;
    centreline: Array<{ x: number; y: number }>;
    /** Full channel width in metres; fallback for readers without width profiles. */
    widthM: number;
    /** Full local widths, one for every centreline vertex. */
    widthsM?: number[];
    /** Estimated physical widths, independent of the map's display stroke. */
    widthSource?: 'fmg-local-width-model';
    /** FMG source course interpolated before clipping, then flattened in metres. */
    courseSource?: 'fmg-catmull-rom-0.1';
    meander?: boolean;
  }>;
}

/** Hard footprint cap, chosen from round-4 calibration against the ≤8 s
 * generation budget (see docs/superpowers/plans/2026-08-05-fidelity-round-4.md
 * and task-2-report.md, including its "Fix round 1" section). Latitude
 * [120, 400]. Calibration surfaced a pre-existing (not Task-2-introduced)
 * `findCircumference` defect: its boundary walk (`model.ts`'s
 * `findCircumference`, ~line 1071) could enter a cycle that never revisits
 * index 0, growing its result array unboundedly — observed as an 11.2 s
 * hang ending in `RangeError: Invalid array length` at cap 250. That, not
 * per-retry cost, was the actual 8 s-budget tail (an earlier pass at this
 * comment mis-attributed it to O(n²) retry cost; a terminating enclosure
 * retry costs single-digit milliseconds). Fixed with a termination guard in
 * the walk itself (throws into the existing retry ladder instead of
 * spinning) plus an enclosure check in `Model.buildWalls` for the rarer case
 * where the walk terminates but on the wrong (too-small) boundary. With both
 * guards in place, a 60-seed stress test at pop 200000 (which always
 * saturates the cap) at MAX_PATCHES=220 measured a worst case of 4.9 s and
 * 0/60 over-budget runs — see task-2-report.md for the full table. 220 was
 * chosen over a smaller value in the latitude because it's the smallest cap
 * that still keeps pop 70000 (uncapped nPatches 195) strictly below pop
 * 200000's (capped at 220), preserving the Aldford series' distinct
 * footprints all the way to the top of the calibrated population range. */
export const MAX_PATCHES = 220;

/** People a walled core holds unless the caller says otherwise. */
export const DEFAULT_CORE_CAPACITY = 10000;

/**
 * Patch count derives from the household target (pop / urbanDensity) so the
 * settlement's footprint scales with how many buildings it must hold —
 * "looks like a home for X people". Floor 3 keeps tiny meshes viable
 * (Voronoi with <3 patches degenerates); cap MAX_PATCHES bounds cost for
 * metropolises, where the adaptive minSq refinement makes up the rest.
 */
function populationToPatches(population: number, urbanDensity?: number): number {
  const households = Math.max(2, Math.round(population / (urbanDensity ?? densityCurve(population))));
  return Math.max(3, Math.min(MAX_PATCHES, Math.ceil(households / perPatchDensity(population))));
}

/**
 * Fraction of `population` that lives outside the walls even when the
 * settlement is nowhere near `coreCapacity`. Faubourgs outside the gates
 * and ribbon development along the approach roads were normal at every
 * size, not just above the cap — `min(population, coreCapacity)` and
 * `population` are the SAME expression for any burg at or below the cap,
 * so without this a naive core sizing makes the sprawl budget
 * (`nPatches - nCore`) evaluate to exactly zero and every settlement under
 * `coreCapacity` becomes 100% intramural (a real defect in the first
 * implementation — 84 measured runs across pop 400-10000 x seeds 1-12
 * produced zero suburb/satellite patches).
 *
 * `~10%` outside at population 300, rising log-linearly to `20%` at
 * population 10000 (`DEFAULT_CORE_CAPACITY`), where the cap itself takes
 * over as the binding constraint — continuous across that boundary, so
 * nothing changes abruptly there.
 *
 * Owner decision 2026-08-09 (replaces the 20-45% curve from round 4 task 6):
 * most people stay INSIDE the walls at below-cap sizes, and the walled
 * interior packs tight (Saint-Malo-style), rather than a large share
 * draining out to a suburb ring. Growth outside the walls is sparse and
 * asymmetric, not a uniform skirt. See
 * docs/superpowers/sdd/2026-08-09-round-cores-faubourgs/ for the full spec.
 */
export function extramuralShare(population: number): number {
  // 10% at pop 300 rising log-linearly to 20% at DEFAULT_CORE_CAPACITY
  // (10 000), where the capacity ceiling takes over as the binding
  // constraint. Owner decision 2026-08-09 (replaces the 20-45% curve):
  // most people stay inside; growth outside is sparse and asymmetric.
  const raw = 0.10 + 0.0657 * (Math.log10(population) - Math.log10(300));
  return Math.min(0.20, Math.max(0.10, raw));
}

/**
 * Patches in the walled core. `coreCapacity` is a ceiling, not a target.
 *
 * Fix round 3: the first version computed this as
 * `populationToPatches(min(population * (1 - extramuralShare(population)),
 * coreCapacity))` — a SECOND, independently-rounded call to
 * `populationToPatches` against a scaled-down population. Because
 * `nPatches` (the caller's own `populationToPatches(population)`) and this
 * value round `households / perPatchDensity` at different granularities,
 * their difference (the sprawl budget, `nPatches - nCore`) could land on
 * exactly zero even when `extramuralShare` was clearly non-zero — measured:
 * 11 of 140 populations swept 100-14000 in steps of 100 hit `nCore >=
 * nPatches`, and every walled burg in those bands produced gate-ward
 * outskirts only, no real corridor sprawl, at ANY seed.
 *
 * Fixed at the root: derive the sprawl patch count directly from `nPatches
 * * extramuralShare(population)`, floored at 1, and subtract that from
 * `nPatches` — a single rounding step that can never land on zero while
 * the share is non-zero. `coreCapacity`'s ceiling is then a SEPARATE,
 * population-independent cap (`populationToPatches(coreCapacity)` — patches
 * for a settlement whose population IS the capacity, not further scaled by
 * `extramuralShare`): the smaller of the two governs, so the ceiling still
 * binds once `population` runs far enough past `coreCapacity` that the
 * share-based core would otherwise keep growing (a 250000-person city's
 * core does not grow past what `coreCapacity` alone allows).
 */
export function corePatchCount(
  population: number,
  coreCapacity: number,
  urbanDensity?: number,
): number {
  const nPatches = populationToPatches(population, urbanDensity);
  const sprawlPatches = Math.max(1, Math.round(nPatches * extramuralShare(population)));
  const shareBasedCore = nPatches - sprawlPatches;
  const capacityCeiling = populationToPatches(coreCapacity, urbanDensity);
  // Clamped to nPatches too (belt-and-braces, per the existing
  // non-monotonicity guard in mapToGenerationParams) — shareBasedCore is
  // already <= nPatches - 1 by construction, but capacityCeiling alone
  // (populationToPatches on a different population) is not.
  return Math.min(shareBasedCore, capacityCeiling, nPatches);
}

/**
 * Convert Azgaar burg data into generation parameters.
 * Uses a hash of the burg name as the random seed for deterministic output.
 */
export function mapToGenerationParams(
  burg: AzgaarBurgInput,
  seedOverride?: number,
): GenerationParams {
  const seed = seedOverride ?? seedFromString(burg.name);

  const roadEntryPoints: RoadEntry[] | undefined = burg.roadBearings?.map(b => {
    const bearingDeg = typeof b === 'number' ? b : b.bearing_deg;
    const rad = bearingDeg * Math.PI / 180;
    const point = new Point(Math.sin(rad), -Math.cos(rad));
    if (typeof b === 'number') return { point, bearingDeg };
    return { point, bearingDeg, routeId: b.route_id, kind: toLegacyKind(b.kind), group: b.group, through: b.through, relief: b.relief, followsRiver: b.followsRiver };
  });

  const nPatches = populationToPatches(burg.population, burg.urbanDensity);
  const nCoreUnclamped = corePatchCount(
    burg.population,
    burg.coreCapacity ?? DEFAULT_CORE_CAPACITY,
    burg.urbanDensity,
  );
  // Clamp nCore to not exceed nPatches. populationToPatches is not monotonic
  // in population: households = round(p / density) and perPatchDensity(p) step
  // at different granularities, so a clamped (smaller) population can land on
  // a local peak and yield more patches than the unclamped version.
  const nCore = Math.min(nCoreUnclamped, nPatches);

  return {
    nPatches,
    nCore,
    population: burg.population,
    plazaNeeded: burg.plaza || burg.trade === true,
    citadelNeeded: burg.citadel,
    wallsNeeded: burg.walls,
    templeNeeded: burg.temple,
    shantyNeeded: burg.shanty,
    capitalNeeded: burg.capital,
    seed,
    ...(roadEntryPoints != null ? { roadEntryPoints } : {}),
    // OWNER'S RULING, 2026-09-08 — THIS REVERSES WHAT THIS BLOCK USED TO DO.
    // It previously gated ocean data on `port`, so a coastal-but-portless
    // burg rendered as a plain inland town. That was wrong: a burg on a
    // harbour cell with no docks is a common thing on an FMG map — a beach
    // settlement — and it genuinely has a coastline and an ocean direction.
    // What it lacks is harbour INFRASTRUCTURE. "No docks" is not "no sea".
    //
    // So `oceanBearing` and `coastlineGeometry` are ungated, and only
    // `harbourSize` still requires `port`.
    //
    // Note what that combination now means downstream: FMG NEVER omits
    // `harbourSize` for a coastal burg — its `readHydrology` sets it from
    // `isPort || cellsHarbor[center] > 0`, so a portless harbour-adjacent
    // burg already arrives carrying `"small"`. The shape "coastline present,
    // harbourSize absent" is therefore created ENTIRELY BY THIS GATE, and
    // after this change it is the normal shape for every coastal non-port
    // burg rather than a rarity. Nothing downstream may infer "this burg is
    // coastal" from `harbourSize` being present. The raw value is still on
    // `burg.harbourSize` if a future consumer would rather have FMG's floor
    // value than nothing — it is deliberately dropped here, not missing.
    ...(burg.oceanBearing != null ? { oceanBearing: burg.oceanBearing } : {}),
    ...(burg.port === true && burg.harbourSize != null ? { harbourSize: burg.harbourSize } : {}),
    ...(burg.harbourWaterKind ? { harbourWaterKind: burg.harbourWaterKind } : {}),
    ...(burg.urbanDensity != null ? { urbanDensity: burg.urbanDensity } : {}),
    ...(burg.engine === 'city' ? { cityLayout: true } : {}),
    ...(burg.biome != null ? { biome: normaliseVillageBiome(burg.biome) } : {}),
    ...(burg.coastlineGeometry != null
      ? { coastlineGeometry: burg.coastlineGeometry.map(ring => ring.map(p => new Point(p.x, p.y))) }
      : {}),
  };
}

/** Stable default seed for a settlement name, shared by clients and generation. */
export function seedFromString(s: string): number {
  let hash = 5381;
  for (let i = 0; i < s.length; i++) {
    hash = ((hash << 5) + hash + s.charCodeAt(i)) & 0x7fffffff;
  }
  return hash || 1; // avoid zero seed
}
