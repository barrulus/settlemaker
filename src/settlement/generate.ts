import { resolveWallType } from '../input/wall-type.js';
import { withBuilderRiver } from './builder-river.js';
import type { AzgaarBurgInput } from '../input/azgaar-input.js';
import { seedFromString } from '../input/azgaar-input.js';
import { resolveSettlementEngine, VILLAGE_POP_CEILING, type SettlementEngine } from '../input/settlement-engine.js';
import { inferWaterfront } from '../input/waterfront.js';
import { coverageExceeded, WaterContextError } from '../input/water-context.js';
import { paletteForTheme, type ThemeName } from '../output/palette.js';
import type { RenderTheme } from '../output/render-theme.js';
import type { SettlementSkin } from '../assets/skins.js';
import { koppenFor, planningClimate, settlementLandscape } from '../appearance/climates.js';
import { biomeLandscape, skinBiomeFor } from '../assets/skins.js';
import { resolveDevelopment, type DevelopmentOptions } from './development.js';
import { allocateResidents, type SettlementModel } from './model.js';
import { blockLayout, frontageLayout, LAND_GROWTH, nextSuburbSupply, surveyedTownSupply, type HousingSupply, type Layout } from './layouts.js';
import { addFishingJetties } from './fishing-jetties.js';
import { dressSettlement } from './landscape.js';
import { addRuralHousing } from './rural.js';
import { countrysidePlan, pruneUnreachableRural } from './countryside.js';
import { Point } from '../types/point.js';
import { timeGenerationStage, type GenerationTimingObserver } from '../generator/timing.js';
import { exportSettlement, renderSettlement, type SettlementGeoJson, type SettlementRenderOptions } from './output.js';

export interface SettlementOptions {
  /** Physical layout and occupancy controls. Defaults to the selected engine preset. */
  development?: DevelopmentOptions;
  /** Preset shorthand when development is omitted; overrides input.engine. */
  engine?: SettlementEngine;
  seed?: number;
  /** Include fields and outer woodland. Defaults to true through 1,000 residents. */
  farmland?: boolean;
  fieldBorders?: SettlementRenderOptions['fieldBorders'];
  theme?: ThemeName;
  style?: Partial<RenderTheme>;
  skin?: SettlementSkin;
  render?: Pick<SettlementRenderOptions, 'width' | 'bounds' | 'detail'>;
  /** Optional profiling events, excluded from deterministic model/export data. */
  onStageTiming?: GenerationTimingObserver;
}
const MAX_HOUSING_RETRIES = 4;
const MIN_SUPPLY_GROWTH = 1.08;
const YIELD_MARGIN = 1.04;

/** A narrow channel can cut through a block without covering a single
 * vertex. Use the same dry-ground components and actual road connections
 * as the farms before accepting a town split across such a channel. */
function isolatedHousing(layout: Layout, seed: number): boolean {
  const { accessible } = countrysidePlan(layout, seed);
  return layout.buildings.some(b => {
    if (!b.residents || b.settlementRole !== 'urban') return false;
    const p = b.footprint[0];
    return !accessible(new Point(p.x, p.y));
  });
}

export type GenerateSettlementOptions = SettlementOptions;
export interface PlannedSettlement {
  kind: 'planned';
  model: SettlementModel;
  svg: string;
  geojson: SettlementGeoJson;
}

/** One physical planning pipeline. The development preset selects a layout
 * technique, followed by common resident, landscape, rendering and export stages. */
export function createSettlementModel(burg: AzgaarBurgInput, options: SettlementOptions = {}): SettlementModel {
  const { input: source, localBiome } = planningClimate(burg);
  for (const key of ['svg', 'geojson', 'village'] as const) {
    if ((options as Record<string, unknown>)[key] !== undefined) {
      throw new TypeError(`The ${key} generation option is retired. Use theme, style, skin and render for physical output; GeoJSON always uses settlemaker/physical-plan.`);
    }
  }
  if (options.farmland !== undefined && typeof options.farmland !== 'boolean') throw new RangeError('farmland must be boolean');
  const farmland = options.farmland ?? (source.population <= VILLAGE_POP_CEILING);
  const preset = resolveSettlementEngine(source.population, options.engine ?? source.engine);
  const development = resolveDevelopment(source.population, source.walls, options.development ?? { preset });
  if (options.theme !== undefined) paletteForTheme(options.theme);
  const seed = options.seed ?? seedFromString(source.name);
  if (!Number.isSafeInteger(seed)) throw new RangeError('seed must be a safe integer');
  const input = withBuilderRiver(source, seed);
  let frontage = inferWaterfront(input, development, seed);
  try {
    const effective = options.skin ? { ...frontage.input, biome: skinBiomeFor(options.skin, input.biome).base } : frontage.input;
    const urbanInput = development.ruralPopulation ? { ...effective, population: input.population-development.ruralPopulation } : effective;
    const observe = options.onStageTiming;
    const automaticCore = options.development?.corePopulation === undefined;
    const initial = automaticCore ? surveyedTownSupply(urbanInput, development) : undefined;
    const supply: HousingSupply = { core: initial?.core ?? 1, outer: initial?.outer ?? 1, boundSuburbs: initial?.boundSuburbs };
    let land = initial?.land ?? 1;
    let attempt = 0;
    const createLayout = (scale = land, site = urbanInput) => timeGenerationStage('layout', observe, () => {
      const layout = development.preset === 'village'
        ? frontageLayout(site, seed, development) : blockLayout(site, seed, development, supply, scale,
          observe ? timing => observe({ ...timing, attempt }) : undefined);
      // Access pruning may initialize the shared countryside plan. Its demand
      // includes the rural residents who will be placed after the urban layout.
      layout.site.population = input.population;
      pruneUnreachableRural(layout, seed);
      return layout;
    }, attempt);
    let layout = createLayout();
    // When the topology ladder drops a wall there are no interior sites.
    // Release only automatic quotas, and re-evaluate if a retry restores it.
    const effectiveCore = () => automaticCore && layout.degradedFlags?.includes('walls') ? null : development.corePopulation;
    const assign = () => allocateResidents(layout.buildings, input.population, effectiveCore(), development.ruralPopulation);
    let residents = assign();
    // A connected confluence can leave the village on a narrow spit. Only
    // try the other bank after ordinary growth exhausts the available land.
    // Keep the same seed, road contract, water network and household sizes.
    if (development.preset === 'village' && residents.unassigned && !input.port &&
        !input.waterfront?.shoreKind && (input.rivers?.length ?? 0) > 1) {
      const river = frontage.adjustments.find(a => a.kind === 'river');
      if (river) {
        try {
          const alternate = inferWaterfront(input, development, seed, river.offsetM);
          attempt++;
          const other = createLayout(land, { ...urbanInput, rivers: alternate.input.rivers });
          const census = allocateResidents(other.buildings, input.population, effectiveCore(), development.ruralPopulation);
          if (census.unassigned < residents.unassigned) {
            frontage = alternate;
            layout = other;
            residents = census;
          }
        } catch (error) {
          // An unusable second bank must leave the validated first choice intact.
          if (!(error instanceof WaterContextError)) throw error;
        }
      }
    }
    // Supply and land are increased before acceptance. Existing capacities are
    // never inflated to hide under-production or a constrained site.
    while (development.preset === 'city' && (residents.urban?.unassigned ?? residents.unassigned) > 0 && attempt < MAX_HOUSING_RETRIES) {
      // More interior lots cannot meet an explicit enclosure requirement
      // without a wall. Report that shortage, without inflating the town.
      if (layout.degradedFlags?.includes('walls') && !residents.outsideWalls.unassigned) break;
      const adjustPatches = initial && attempt === 0 && residents.insideWalls.assigned > 0;
      for (const [key, account] of [['core', residents.insideWalls], ['outer', residents.outsideWalls]] as const) {
        if (key === 'core' && layout.degradedFlags?.includes('walls')) continue;
        const requested = account.requested - (key === 'outer' && development.ruralPopulation ? development.ruralPopulation : 0);
        const capacity = account.capacity - (key === 'outer' && development.ruralPopulation ? residents.rural?.capacity ?? 0 : 0);
        // A larger mesh and a higher patch count otherwise compound on a
        // retry. Estimate gross suburban land from the actual yield, allowing
        // 8% for whole-block rounding and changes to the road network. Leave
        // the final attempt free to use the ordinary supply fallback.
        if (key === 'outer' && !development.ruralPopulation && development.corePopulation !== null && requested > development.corePopulation) {
          const area = layout.districts.reduce((sum, d) => sum +
            (!d.insideWalls && d.settlementRole !== 'rural' ? d.areaM2 ?? 0 : 0), 0);
          supply.outerAreaM2 = area > 0 && capacity > 0 && attempt + 1 < MAX_HOUSING_RETRIES
            ? area * requested / capacity * MIN_SUPPLY_GROWTH : undefined;
        }
        if (requested > capacity) {
          const next = supply[key] * Math.min(2, Math.max(MIN_SUPPLY_GROWTH, requested / Math.max(1, capacity) * YIELD_MARGIN));
          supply[key] = key === 'outer' && adjustPatches
            ? Math.max(next, nextSuburbSupply(initial.outerHomes, supply.outer)) : next;
        }
      }
      // If only the new suburb limit bound us, raise that allowance first.
      // Scaling the whole mesh can push an already viable wall into water.
      const growSuburbsOnly = attempt === 0 && layout.suburbAreaLimited
        && residents.insideWalls.unassigned === 0 && supply.outerAreaM2 !== undefined;
      if (!growSuburbsOnly && !adjustPatches) land *= LAND_GROWTH;
      attempt++;
      layout = createLayout();
      residents = assign();
    }
    // A changed mesh can supply a valid crossing or keep the homes together.
    // Never move a surveyed bank, add an unvalidated span or sacrifice a
    // successful enclosure or port for an optional alternative.
    if (initial && input.waterfront?.riverId && !layout.scene.layers.bridges?.length
      && !residents.unassigned && isolatedHousing(layout, seed)) {
      for (const factor of [LAND_GROWTH, YIELD_MARGIN]) {
        if (attempt >= MAX_HOUSING_RETRIES) break;
        attempt++;
        let alternative: Layout;
        try {
          alternative = createLayout(land * factor);
        } catch (error) {
          // The optional larger footprint may exceed the supplied survey.
          if (error instanceof WaterContextError) continue;
          throw error;
        }
        if (alternative.degradedFlags?.length ||
          (layout.scene.layers.harbours?.length && !alternative.scene.layers.harbours?.length)) continue;
        const assigned = allocateResidents(alternative.buildings, input.population, development.corePopulation);
        if (assigned.unassigned || isolatedHousing(alternative, seed)) continue;
        layout = alternative;
        break;
      }
    }
    layout.site.population = input.population;
    layout.scene.population = input.population;
    for (const wall of layout.scene.layers.walls) {
      wall.material = resolveWallType(input.population, layout.site.biome, input.wallType);
    }
    timeGenerationStage('rural', observe, () => addRuralHousing(layout, development, seed));
    residents = timeGenerationStage('residents', observe, assign);
    addFishingJetties(layout, frontage.input);
    const landscape = options.skin ? biomeLandscape(options.skin, input.biome, localBiome) : settlementLandscape(input.biome, localBiome);
    if (landscape?.code) layout.scene.climate = landscape.code;
    if (localBiome) layout.scene.localBiome = localBiome;
    else if (!landscape?.code && input.biome && input.biome !== layout.scene.biome) layout.scene.localBiome = input.biome;
    timeGenerationStage('landscape', observe, () => dressSettlement(layout, seed, farmland, landscape));
    const diagnostics = [...layout.diagnostics];
    if (frontage.adjustments.length) {
      const result = layout.site.waterContextResult ??= { version: 1, status: 'approximate', issues: [] };
      result.status = 'approximate';
      result.issues.push({ code: 'water-frontage-inferred' });
      result.adjustments = frontage.adjustments;
    }
    if (input.urbanDensity !== undefined) diagnostics.push('urbanDensity is retired and ignored; use development.centreOccupancy and development.edgeOccupancy for physical building capacities.');
    if (input.coreCapacity !== undefined) diagnostics.push('coreCapacity is retired and ignored; use development.corePopulation to request residents inside walls.');
    if (residents.unassigned) diagnostics.push(`${residents.unassigned} residents could not be accommodated within the requested enclosure and available land`);
    const model: SettlementModel = { version: 1, generatorRevision: 'physical-layout-24', name: input.name, seed,
      development: { ...development, corePopulation: effectiveCore() }, coordinateSystem: 'local_metres_y_down',
      scene: layout.scene, buildings: layout.buildings, districts: layout.districts, residents, diagnostics,
      ...(layout.placement ? { placement: layout.placement } : {}),
      ...(layout.site.surveyRadiusM !== undefined ? { surveyRadiusM: layout.site.surveyRadiusM } : {}),
      ...(layout.site.waterContextResult ? { waterContextResult: layout.site.waterContextResult } : {}),
      degradedFlags: layout.degradedFlags ?? [] };
    return model;
  } catch (error) {
    if (error instanceof WaterContextError && input.waterContext?.status === 'measured'
      && frontage.input.waterContext?.status === 'measured') {
      const allowance = input.waterContext.surveyRadiusM - frontage.input.waterContext.surveyRadiusM;
      const issue = error.waterContextResult.issues.find(i => i.code === 'water-coverage-exceeded');
      if (allowance > 0 && issue?.requiredSurveyRadiusM !== undefined) {
        // The sender expands the original survey, whereas planners query the
        // smaller circle guaranteed after moving the associated coastline.
        coverageExceeded(issue.requiredSurveyRadiusM + allowance);
      }
    }
    throw error;
  }
}

/** Convenience outputs; use createSettlementModel when exports are not needed. */
export function planSettlement(input: AzgaarBurgInput, options: SettlementOptions = {}): PlannedSettlement {
  const model = createSettlementModel(input, options);
  const palette = options.theme === undefined ? undefined : paletteForTheme(options.theme);
  return { kind: 'planned', model,
    svg: timeGenerationStage('svg', options.onStageTiming, () => renderSettlement(model, { ...options.render, palette, fieldBorders: options.fieldBorders, theme: options.style, skin: options.skin, skinBiome: koppenFor(input.koppen)?.code ?? input.biome })),
    geojson: timeGenerationStage('geojson', options.onStageTiming, () => exportSettlement(model)) };
}
