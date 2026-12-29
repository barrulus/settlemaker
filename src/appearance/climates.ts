import { CLIMATE_TERRAIN } from './climate-terrain.js';
import type { AzgaarBurgInput } from '../input/azgaar-input.js';
import type { Biome, FMG_BIOMES } from './biomes.js';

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
function cover(region: Biome, plants: string[], bank: string[]) {
  const flora = plantSlots(region, plants);
  const wetFlora = plantSlots(region, bank);
  Object.freeze(flora);
  Object.freeze(wetFlora);
  return { region, flora, wetFlora };
}

// A biome keeps its cover density across climates. Repeated species weight
// the existing seeded draw. Each mix fits one regional street artwork bundle.
type Habitat = Lowercase<typeof FMG_BIOMES[number]['name']>;
type Cover = ReturnType<typeof cover>;
type Variants = Partial<Record<Habitat | 'fallback', Cover>>;
const woodland = cover('temperate', ['oak', 'beech', 'birch', 'wood-fern'], ['willow', 'reedbed']);
const rainforest = cover('tropical', ['rainforest-canopy', 'tree-fern', 'jungle-vines'], ['elephant-ear', 'wetland-reeds']);
const heath = cover('tundra', ['dwarf-willow', 'heather', 'moss-cushion'], ['sedge-tussock', 'cottongrass']);
const desert = cover('desert', ['thorn-scrub', 'dry-bunchgrass', 'succulent-rosette'], ['acacia', 'date-palm']);
const coldDesert = cover('desert', ['sage-scrub', 'saltbush', 'deadwood'], ['oasis-reeds']);
const coastal = cover('coastal', ['maritime-heath', 'dune-sedge', 'windswept-pine'], ['saltmarsh-rush', 'sea-lavender']);
const grassland = cover('temperate', ['meadow-flowers', 'bramble', 'hawthorn'], ['reedbed', 'willow']);
const taiga = cover('temperate', ['spruce', 'spruce', 'birch'], ['willow']);
const localCover: Record<Habitat, [number, Cover]> = {
  marine: [.7, coastal],
  'hot desert': [.3, desert],
  'cold desert': [.3, coldDesert],
  savanna: [.35, cover('tropical', ['fan-palm', 'understory-shrub', 'understory-shrub'], ['wetland-reeds'])],
  grassland: [.22, grassland],
  'tropical seasonal forest': [.8, cover('tropical', ['fig', 'bamboo', 'broadleaf-fern'], ['wetland-reeds'])],
  'temperate deciduous forest': [1, woodland],
  'tropical rainforest': [1, rainforest],
  'temperate rainforest': [1, cover('temperate', ['spruce', 'beech', 'wood-fern'], ['willow', 'reedbed'])],
  taiga: [.9, taiga],
  tundra: [.6, heath],
  glacier: [0, cover('tundra', [], [])],
  wetland: [.7, cover('temperate', ['birch', 'meadow-flowers'], ['willow', 'reedbed', 'reedbed'])],
};
const aliases = new Map<string, Habitat>([
  ['temperate', 'temperate deciduous forest'], ['tropical', 'tropical rainforest'],
  ['coastal', 'marine'], ['steppe', 'grassland'], ['desert', 'hot desert'],
]);

// Only replace a mix where the climate calls for different plants. Keep
// bank plants separate even on dry sites with irrigated or sheltered banks.
const tropical: Variants = {
  wetland: cover('tropical', ['broadleaf-fern', 'tree-fern', 'flowering-ginger'], ['elephant-ear', 'wetland-reeds', 'wetland-reeds']),
  savanna: cover('tropical', ['fan-palm', 'fig', 'understory-shrub'], ['wetland-reeds', 'elephant-ear']),
  'tropical seasonal forest': cover('tropical', ['fig', 'bamboo', 'rainforest-canopy', 'tree-fern'], ['elephant-ear', 'wetland-reeds']),
  grassland: cover('tropical', ['understory-shrub', 'understory-shrub', 'fan-palm'], ['wetland-reeds']),
  marine: cover('coastal', ['tamarisk', 'sea-kale', 'marram-grass'], ['glasswort', 'saltmarsh-rush']),
};
const dry: Variants = {
  wetland: cover('desert', ['saltbush', 'dry-bunchgrass'], ['oasis-reeds', 'oasis-reeds', 'acacia']),
  grassland: cover('desert', ['dry-bunchgrass', 'dry-bunchgrass', 'thorn-scrub'], ['oasis-reeds']),
  savanna: cover('desert', ['dry-bunchgrass', 'thorn-scrub'], ['acacia', 'oasis-reeds']),
  'tropical seasonal forest': cover('tropical', ['fig', 'fan-palm', 'understory-shrub'], ['wetland-reeds']),
  'tropical rainforest': cover('tropical', ['fig', 'rainforest-canopy', 'understory-shrub'], ['wetland-reeds']),
  'temperate deciduous forest': cover('temperate', ['oak', 'hawthorn', 'coppice'], ['willow']),
  marine: cover('coastal', ['tamarisk', 'sea-buckthorn', 'marram-grass'], ['glasswort', 'sea-lavender']),
};
const cool: Variants = {
  'tropical rainforest': cover('temperate', ['beech', 'birch', 'wood-fern'], ['willow', 'reedbed']),
  'tropical seasonal forest': woodland,
  savanna: grassland,
  'temperate deciduous forest': cover('temperate', ['birch', 'birch', 'coppice', 'wood-fern'], ['willow', 'reedbed']),
  'temperate rainforest': cover('temperate', ['spruce', 'spruce', 'birch', 'wood-fern'], ['willow']),
  grassland: cover('temperate', ['meadow-flowers', 'meadow-flowers', 'bramble'], ['reedbed']),
  wetland: cover('temperate', ['birch', 'wood-fern'], ['willow', 'willow', 'reedbed']),
  taiga: cover('temperate', ['spruce', 'birch', 'wood-fern'], ['willow']),
  tundra: cover('tundra', ['dwarf-birch', 'heather', 'bearberry', 'alpine-flowers'], ['sedge-tussock']),
};
const polar: Variants = {
  fallback: heath,
  wetland: cover('tundra', ['dwarf-willow', 'moss-cushion', 'moss-cushion'], ['sedge-tussock', 'cottongrass']),
  grassland: cover('tundra', ['alpine-flowers', 'heather', 'moss-cushion'], ['sedge-tussock']),
  tundra: cover('tundra', ['reindeer-lichen', 'rock-lichen', 'moss-cushion', 'crowberry'], ['cottongrass', 'sedge-tussock']),
  'cold desert': cover('tundra', ['rock-lichen', 'reindeer-lichen'], ['sedge-tussock']),
  marine: cover('tundra', ['rock-lichen', 'crowberry', 'moss-cushion'], ['sedge-tussock']),
  taiga: cover('tundra', ['dwarf-birch', 'prostrate-juniper', 'reindeer-lichen'], ['cottongrass']),
};

const coldSteppe = cover('desert', ['dry-bunchgrass', 'dry-bunchgrass', 'sage-scrub'], ['oasis-reeds']);
const coldMarsh = cover('desert', ['saltbush', 'sage-scrub'], ['oasis-reeds']);
const boreal: Variants = {
  ...polar, fallback: taiga, taiga, tundra: heath, 'temperate rainforest': cool['temperate rainforest'],
  'temperate deciduous forest': cool['temperate deciduous forest'],
};
const arid: Variants = {
  fallback: desert,
  grassland: dry.grassland, savanna: dry.savanna, wetland: dry.wetland, marine: dry.marine,
  'cold desert': coldDesert,
};
const steppe: Variants = {
  fallback: coldDesert, grassland: coldSteppe, savanna: coldSteppe, wetland: coldMarsh,
};
const seasonal: Variants = {
  ...dry, wetland: tropical.wetland, marine: tropical.marine,
};
const monsoon: Variants = {
  ...tropical, 'tropical rainforest': cover('tropical', ['rainforest-canopy', 'bamboo', 'fig', 'tree-fern'],
    ['wetland-reeds', 'elephant-ear']),
};

// Keep the biome's mix unless a climate has a more suitable one. At the
// limits of tree growth the fallback also excludes unsuitable forest trees.
const variants: Record<keyof typeof CLIMATE_TERRAIN, Variants> = {
  Af: tropical, Am: monsoon, Aw: seasonal,
  BWh: arid, BWk: steppe, BSh: arid, BSk: steppe,
  Csa: dry, Csb: dry, Csc: cool, Cwa: monsoon, Cwb: {}, Cwc: cool, Cfa: {}, Cfb: {}, Cfc: cool,
  Dsa: cool, Dsb: cool, Dsc: boreal, Dsd: boreal,
  Dwa: cool, Dwb: cool, Dwc: boreal, Dwd: boreal,
  Dfa: cool, Dfb: cool, Dfc: boreal, Dfd: boreal,
  ET: polar, EF: {},
};

type Landscape = Partial<typeof KOPPEN_CLASSES[number]> & { flora: string[]; wetFlora?: string[]; floraRegion?: Biome };

export function settlementLandscape(region?: string, localBiome?: string): Landscape | undefined {
  const climate = climateProfile(region);
  const key = typeof localBiome === 'string' ? localBiome.trim().toLowerCase() : region?.trim().toLowerCase();
  if (!key || (climate && !climate.flora.length)) return climate;
  // Unpaired regional presets and climate codes keep their own plant lists.
  if (!localBiome && (aliases.has(key) || key === 'tundra')) return climate;
  const name = aliases.get(key) ?? key;
  if (!Object.hasOwn(localCover, name)) return climate;
  const habitat = name as Habitat;
  const [density, local] = localCover[habitat];
  if (!climate) {
    return { flora: local.flora, wetFlora: local.wetFlora, floraRegion: local.region,
      ...(!density && { fields: [] }) };
  }
  const { code, terrain } = climate;
  const choices = variants[code];
  const mix = density ? choices[habitat] ?? choices.fallback ?? local : local;
  return {
    ...climate, flora: mix.flora, wetFlora: mix.wetFlora, floraRegion: density ? mix.region : undefined,
    fields: density ? climate.fields : [],
    terrain: { ...terrain, rate: terrain.rate * density, dense: density < .5 ? .14 : terrain.dense },
  };
}
