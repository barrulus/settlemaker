import { CLIMATE_TERRAIN } from './climate-terrain.js';
import type { AzgaarBurgInput } from '../input/azgaar-input.js';
import type { Biome } from './biomes.js';

function plantSlots(base: Biome, plants: string[]) {
  return plants.flatMap(kind => ['a', 'b', 'c'].map(v =>
    'sm-flora-' + kind + '-' + v + (base === 'tundra' && v === 'c' ? '-snow' : '') + '--' + base));
}

// Codes, labels and legend swatches follow FMG. Terrain, plants and crops
// are artistic defaults using the available Natural regional drawings.
function profile(code: keyof typeof CLIMATE_TERRAIN, name: string, color: string, base: Biome, plants: string[], crops: string[]) {
  const flora = plantSlots(base, plants);
  const fields = crops.map(kind => 'sm-field-' + kind + '--' + base);
  Object.freeze(flora);
  Object.freeze(fields);
  return Object.freeze({ code, name, color, base, flora, fields, terrain: CLIMATE_TERRAIN[code] });
}

export const KOPPEN_CLASSES = [
  profile('Af', 'Tropical rainforest', '#0000ff', 'tropical', ['rainforest-canopy','tree-fern','jungle-vines'], ['mixed-root-garden','banana-garden']),
  profile('Am', 'Tropical monsoon', '#0078ff', 'tropical', ['bamboo','rainforest-canopy','fig'], ['banana-garden','mixed-root-garden','resting-field']),
  profile('Aw', 'Tropical savanna', '#46aafa', 'tropical', ['fan-palm','understory-shrub','fig'], ['resting-field','mixed-root-garden']),
  profile('BWh', 'Hot desert', '#ff0000', 'desert', ['thorn-scrub','succulent-rosette','dry-bunchgrass'], ['date-grove','irrigated-grain']),
  profile('BWk', 'Cold desert', '#ff9696', 'desert', ['sage-scrub','deadwood','saltbush'], ['resting-basin','alfalfa-beds']),
  profile('BSh', 'Hot semi-arid', '#f5a500', 'desert', ['thorn-scrub','dry-bunchgrass','sage-scrub'], ['olive-grove','basin-garden']),
  profile('BSk', 'Cold semi-arid', '#ffdc64', 'desert', ['dry-bunchgrass','saltbush','sage-scrub'], ['alfalfa-beds','irrigated-grain']),
  profile('Csa', 'Hot-summer Mediterranean', '#ffff00', 'coastal', ['tamarisk','windswept-pine','sea-buckthorn'], ['sheltered-orchard','sheltered-grain']),
  profile('Csb', 'Warm-summer Mediterranean', '#c8c800', 'coastal', ['windswept-pine','windthorn','tamarisk'], ['sheltered-grain','sheltered-garden']),
  profile('Csc', 'Cold-summer Mediterranean', '#969600', 'coastal', ['windthorn','maritime-heath','dune-sedge'], ['coastal-pasture','cut-meadow']),
  profile('Cwa', 'Monsoon-influenced humid subtropical', '#96ff96', 'tropical', ['bamboo','fig','broadleaf-fern'], ['mixed-root-garden','resting-field']),
  profile('Cwb', 'Subtropical highland', '#64c864', 'temperate', ['oak','wood-fern','birch'], ['kitchen-garden','apple-orchard']),
  profile('Cwc', 'Cold subtropical highland', '#329632', 'temperate', ['spruce','hawthorn','wood-fern'], ['hay-meadow','ploughed-fallow']),
  profile('Cfa', 'Humid subtropical', '#c8ff50', 'temperate', ['oak','beech','wood-fern'], ['apple-orchard','grain-strips']),
  profile('Cfb', 'Temperate oceanic', '#64ff50', 'temperate', ['beech','oak','hawthorn'], ['hay-meadow','grain-strips','apple-orchard']),
  profile('Cfc', 'Subpolar oceanic', '#32c800', 'coastal', ['maritime-heath','dune-sedge','windswept-pine','maritime-heath'], ['coastal-pasture','cut-meadow']),
  profile('Dsa', 'Hot dry-summer continental', '#ff00ff', 'temperate', ['oak','hawthorn','meadow-flowers'], ['grain-strips','harvested-stubble']),
  profile('Dsb', 'Warm dry-summer continental', '#c800c8', 'temperate', ['birch','oak','bramble'], ['grain-strips','ploughed-fallow']),
  profile('Dsc', 'Dry-summer subarctic', '#963296', 'tundra', ['dwarf-birch','heather','reindeer-lichen'], ['summer-grazing','rested-grazing']),
  profile('Dsd', 'Very cold dry-summer subarctic', '#966496', 'tundra', ['bearberry','rock-lichen'], ['lichen-range']),
  profile('Dwa', 'Monsoon-influenced hot-summer continental', '#aaafff', 'temperate', ['oak','birch','wood-fern'], ['kitchen-garden','grain-strips']),
  profile('Dwb', 'Monsoon-influenced warm-summer continental', '#5a78dc', 'temperate', ['birch','spruce','wood-fern'], ['grain-strips','hay-meadow']),
  profile('Dwc', 'Monsoon-influenced subarctic', '#4b50b4', 'tundra', ['dwarf-willow','crowberry','moss-cushion'], ['wet-sedge-meadow','summer-grazing']),
  profile('Dwd', 'Monsoon-influenced very cold subarctic', '#320087', 'tundra', ['dwarf-willow','rock-lichen'], ['wet-sedge-meadow','lichen-range']),
  profile('Dfa', 'Hot-summer humid continental', '#00ffff', 'temperate', ['oak','beech','coppice'], ['grain-strips','apple-orchard','kitchen-garden']),
  profile('Dfb', 'Warm-summer humid continental', '#37c8ff', 'temperate', ['spruce','birch','beech'], ['hay-meadow','grain-strips']),
  profile('Dfc', 'Subarctic', '#007d7d', 'temperate', ['spruce','spruce','birch'], ['hay-meadow']),
  profile('Dfd', 'Very cold subarctic', '#00465f', 'tundra', ['dwarf-birch','reindeer-lichen','crowberry'], ['lichen-range','summer-grazing']),
  profile('ET', 'Tundra', '#b2b2b2', 'tundra', ['dwarf-willow','dwarf-birch','moss-cushion','heather'], ['summer-grazing','wet-sedge-meadow']),
  profile('EF', 'Ice cap', '#666666', 'tundra', [], []),
];

Object.freeze(KOPPEN_CLASSES);
const index = new Map(KOPPEN_CLASSES.flatMap(entry =>
  [entry.code, entry.name].map(label => [label.toLowerCase(), entry] as const)));

export function koppenFor(value?: string) {
  return typeof value === 'string' ? index.get(value.trim().toLowerCase()) : undefined;
}

/** Preserve the established regional preset when explicitly named. */
export function climateProfile(value?: string) {
  return value?.trim().toLowerCase() === 'tundra' ? undefined : koppenFor(value);
}

/** Planners use the climate's regional kit. Retain local ecology separately. */
export function planningClimate(burg: AzgaarBurgInput) {
  const climate = koppenFor(burg.koppen);
  return climate
    ? { input: { ...burg, biome: climate.code }, localBiome: burg.biome }
    : { input: burg, localBiome: undefined };
}

// Local cover changes the number and mix of plants within a climate's
// growing conditions. Wet species remain restricted to waterside sites.
function cover(region: Biome, density: number, plants: string[], bank: string[]) {
  const flora = plantSlots(region, plants);
  const wetFlora = plantSlots(region, bank);
  Object.freeze(flora);
  Object.freeze(wetFlora);
  return { region, density, flora, wetFlora };
}

const woodland = cover('temperate', 1, ['oak', 'beech', 'birch', 'wood-fern'], ['willow', 'reedbed']);
const rainforest = cover('tropical', 1, ['rainforest-canopy', 'tree-fern', 'jungle-vines'], ['elephant-ear', 'wetland-reeds']);
const heath = cover('tundra', .6, ['dwarf-willow', 'heather', 'moss-cushion'], ['sedge-tussock', 'cottongrass']);
const desert = cover('desert', .3, ['thorn-scrub', 'dry-bunchgrass'], ['acacia', 'date-palm']);
const coastal = cover('coastal', .7, ['maritime-heath', 'dune-sedge', 'windswept-pine'], ['saltmarsh-rush', 'sea-lavender']);
const grassland = cover('temperate', .22, ['meadow-flowers', 'bramble', 'hawthorn'], ['reedbed', 'willow']);
const localCover = new Map([
  ['temperate deciduous forest', woodland], ['temperate', woodland],
  ['temperate rainforest', cover('temperate', 1, ['spruce', 'beech', 'wood-fern'], ['willow', 'reedbed'])],
  ['taiga', cover('temperate', .9, ['spruce', 'spruce', 'birch'], ['willow'])],
  ['wetland', cover('temperate', .7, ['birch', 'meadow-flowers'], ['willow', 'reedbed', 'reedbed'])],
  ['grassland', grassland], ['steppe', grassland],
  ['tropical rainforest', rainforest], ['tropical', rainforest],
  ['tropical seasonal forest', cover('tropical', .8, ['fig', 'bamboo', 'broadleaf-fern'], ['wetland-reeds'])],
  ['savanna', cover('tropical', .35, ['fan-palm', 'understory-shrub'], ['wetland-reeds'])],
  ['hot desert', desert], ['desert', desert],
  ['cold desert', cover('desert', .3, ['sage-scrub', 'saltbush', 'deadwood'], ['oasis-reeds'])],
  ['marine', coastal], ['coastal', coastal], ['tundra', heath],
  ['glacier', cover('tundra', 0, [], [])],
]);

/** Apply local ecology only when a separate, recognised climate was supplied. */
export function settlementLandscape(region?: string, localBiome?: string):
  (typeof KOPPEN_CLASSES[number] & { wetFlora?: string[]; floraRegion?: Biome }) | undefined {
  const climate = climateProfile(region);
  const local = typeof localBiome === 'string' && localCover.get(localBiome.trim().toLowerCase());
  if (!climate || !local || !climate.flora.length) return climate;
  const { density, flora, wetFlora } = local;
  const { rate, dense } = climate.terrain;
  return {
    ...climate, flora, wetFlora, floraRegion: density ? local.region : undefined, fields: density ? climate.fields : [],
    terrain: { ...climate.terrain, rate: rate * density, dense: density < .5 ? .14 : dense },
  };
}
