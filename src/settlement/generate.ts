import type { AzgaarBurgInput } from '../input/azgaar-input.js';
import { seedFromString } from '../input/azgaar-input.js';
import { resolveSettlementEngine, VILLAGE_POP_CEILING, type SettlementEngine } from '../input/settlement-engine.js';
import { inferWaterfront } from '../input/waterfront.js';
import { coverageExceeded, WaterContextError } from '../input/water-context.js';
import { paletteForTheme, type ThemeName } from '../output/palette.js';
import type { RenderTheme } from '../output/render-theme.js';
import type { SettlementSkin } from '../assets/skins.js';
import { skinBiomeFor } from '../assets/skins.js';
import { resolveDevelopment, type DevelopmentOptions } from './development.js';
import { allocateResidents, type SettlementModel } from './model.js';
import { blockLayout, frontageLayout, LAND_GROWTH, type HousingSupply } from './layouts.js';
import { dressSettlement } from './landscape.js';
import { addRuralHousing } from './rural.js';
import { pruneUnreachableRural } from './countryside.js';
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
  theme?: ThemeName;
  style?: Partial<RenderTheme>;
  skin?: SettlementSkin;
  render?: Pick<SettlementRenderOptions, 'width' | 'bounds' | 'detail'>;
  /** Optional profiling events, excluded from deterministic model/export data. */
  onStageTiming?: GenerationTimingObserver;
}
const MAX_HOUSING_RETRIES = 4;
const MIN_SUPPLY_GROWTH = 1.08;

export type GenerateSettlementOptions = SettlementOptions;
export interface PlannedSettlement {
  kind: 'planned';
  model: SettlementModel;
  svg: string;
  geojson: SettlementGeoJson;
}

/** One physical planning pipeline. The development preset selects a layout
 * technique, followed by common resident, landscape, rendering and export stages. */
export function createSettlementModel(input: AzgaarBurgInput, options: SettlementOptions = {}): SettlementModel {
  for (const key of ['svg', 'geojson', 'village'] as const) {
    if ((options as Record<string, unknown>)[key] !== undefined) {
      throw new TypeError(`The ${key} generation option is retired. Use theme, style, skin and render for physical output; GeoJSON always uses settlemaker/physical-plan.`);
    }
  }
  if (options.farmland !== undefined && typeof options.farmland !== 'boolean') throw new RangeError('farmland must be boolean');
  const farmland = options.farmland ?? (input.population <= VILLAGE_POP_CEILING);
  const preset = resolveSettlementEngine(input.population, options.engine ?? input.engine);
  const development = resolveDevelopment(input.population, input.walls, options.development ?? { preset });
  if (options.theme !== undefined) paletteForTheme(options.theme);
  const seed = options.seed ?? seedFromString(input.name);
  if (!Number.isSafeInteger(seed)) throw new RangeError('seed must be a safe integer');
  const frontage = inferWaterfront(input, development, seed);
  try {
    const effective = options.skin ? { ...frontage.input, biome: skinBiomeFor(options.skin, input.biome).base } : frontage.input;
    const urbanInput = development.ruralPopulation ? { ...effective, population: input.population-development.ruralPopulation } : effective;
    const observe = options.onStageTiming;
    const supply: HousingSupply = { core: 1, outer: 1 };
    let land = 1;
    const createLayout = (attempt: number) => timeGenerationStage('layout', observe, () => {
      const layout = development.preset === 'village'
        ? frontageLayout(urbanInput, seed, development) : blockLayout(urbanInput, seed, development, supply, land,
          observe ? timing => observe({ ...timing, attempt }) : undefined);
      // Access pruning may initialize the shared countryside plan. Its demand
      // includes the rural residents who will be placed after the urban layout.
      layout.site.population = input.population;
      pruneUnreachableRural(layout, seed);
      return layout;
    }, attempt);
    let layout = createLayout(0);
    let residents = allocateResidents(layout.buildings, input.population, development.corePopulation, development.ruralPopulation);
    // Supply and land are increased before acceptance. Existing capacities are
    // never inflated to hide under-production or a constrained site.
    for (let attempt = 0; development.preset === 'city' && (residents.urban?.unassigned ?? residents.unassigned) > 0 && attempt < MAX_HOUSING_RETRIES; attempt++) {
      for (const [key, account] of [['core', residents.insideWalls], ['outer', residents.outsideWalls]] as const) {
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
        if (requested > capacity) supply[key] *= Math.min(2, Math.max(MIN_SUPPLY_GROWTH, requested / Math.max(1, capacity) * 1.04));
      }
      // If only the new suburb limit bound us, raise that allowance first.
      // Scaling the whole mesh can push an already viable wall into water.
      const growSuburbsOnly = attempt === 0 && layout.suburbAreaLimited
        && residents.insideWalls.unassigned === 0 && supply.outerAreaM2 !== undefined;
      if (!growSuburbsOnly) land *= LAND_GROWTH;
      layout = createLayout(attempt+1);
      residents = allocateResidents(layout.buildings, input.population, development.corePopulation, development.ruralPopulation);
    }
    layout.site.population = input.population;
    layout.scene.population = input.population;
    timeGenerationStage('rural', observe, () => addRuralHousing(layout, development, seed));
    residents = timeGenerationStage('residents', observe, () => allocateResidents(layout.buildings, input.population, development.corePopulation, development.ruralPopulation));
    timeGenerationStage('landscape', observe, () => dressSettlement(layout, seed, farmland));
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
    const model: SettlementModel = { version: 1, generatorRevision: 'physical-layout-21', name: input.name, seed, development, coordinateSystem: 'local_metres_y_down',
      scene: layout.scene, buildings: layout.buildings, districts: layout.districts, residents, diagnostics,
      ...(layout.placement ? { placement: layout.placement } : {}),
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
    svg: timeGenerationStage('svg', options.onStageTiming, () => renderSettlement(model, { ...options.render, palette, theme: options.style, skin: options.skin, skinBiome: input.biome })),
    geojson: timeGenerationStage('geojson', options.onStageTiming, () => exportSettlement(model)) };
}
