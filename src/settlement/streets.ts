import { planningClimate } from '../appearance/climates.js';
import { withBuilderRiver } from './builder-river.js';
import { seedFromString, type AzgaarBurgInput } from '../input/azgaar-input.js';
import { VILLAGE_POP_CEILING } from '../input/settlement-engine.js';
import type { DevelopmentOptions } from './development.js';
import { planStreets } from './street-plan.js';
import { illustrateRivers } from './street-rivers.js';
import { templateSite } from './template-site.js';

export interface StreetOptions {
  seed?: number;
  development?: DevelopmentOptions;
  farmland?: boolean;
  /** Set false to retain the original surveyed river stations. */
  bends?: boolean;
}

/** Local metres, anchored at the supplied burg. Includes the final banks
 * used for siting, so a renderer never needs to reconstruct the survey. */
export function planStreetSettlement(burg: AzgaarBurgInput, options: StreetOptions = {}) {
  const { input, localBiome } = planningClimate(burg);
  const seed = options.seed ?? seedFromString(input.name);
  if (!Number.isSafeInteger(seed)) throw new RangeError('seed must be a safe integer');
  const survey = withBuilderRiver(options.bends === false ? input : illustrateRivers(input, seed), seed);
  const site = templateSite(survey, seed);
  const farmland = options.farmland ?? site.population <= VILLAGE_POP_CEILING;
  const plan = planStreets(site, seed, survey, true, options.development, farmland);
  return {
    ...plan,
    seed,
    name: input.name,
    population: site.population,
    group: site.group,
    biome: input.biome ?? site.biome,
    ...(localBiome && { localBiome }),
    surveyRadiusM: site.surveyRadiusM,
    farmland,
  };
}

export type StreetSettlement = ReturnType<typeof planStreetSettlement>;
