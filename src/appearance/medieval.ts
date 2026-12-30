import { blend, cssHex, type RenderTheme } from '../output/render-theme.js';
import { normaliseBiome, type Biome } from './biomes.js';
import { climateProfile } from './climates.js';
import { CLIMATE_TERRAIN } from './climate-terrain.js';

// Local washes use the existing landscape pigments, never the saturated
// legend swatches. The climate still determines the regional building kit.
const washes = new Map<string, keyof typeof CLIMATE_TERRAIN>([
  ['desert', 'BWh'], ['hot desert', 'BWh'], ['cold desert', 'BWk'],
  ['steppe', 'BSk'], ['grassland', 'BSh'], ['savanna', 'Aw'],
  ['tropical', 'Af'], ['tropical rainforest', 'Af'], ['tropical seasonal forest', 'Am'],
  ['temperate deciduous forest', 'Cfb'], ['temperate rainforest', 'Cfa'],
  ['taiga', 'Dfc'], ['tundra', 'ET'], ['glacier', 'EF'],
  ['coastal', 'Csb'], ['marine', 'Csc'], ['wetland', 'Cwa'],
]);

const materials: Record<Biome, [string, string, string]> = {
  // Roof, masonry, civic slate
  temperate: ['#b85c35', '#d9b67c', '#504b43'],
  desert: ['#d89c52', '#edcb92', '#53726a'],
  tundra: ['#647187', '#cfbda1', '#414858'],
  tropical: ['#be8034', '#ca9f62', '#773d2a'],
  coastal: ['#996052', '#dec7a1', '#355860'],
};

export function medievalMaterials(
  biome?: string, localBiome?: string, terrain = climateProfile(biome)?.terrain,
): Partial<RenderTheme> {
  const name = (localBiome || biome || '').trim().toLowerCase();
  const preset = localBiome && name === 'temperate' ? 'Cfb' : washes.get(name);
  const local = preset && CLIMATE_TERRAIN[preset].paints;
  const paints = terrain?.paints ?? local;
  if (!paints) return {};
  const mix = (a: string, b: string, t: number) => cssHex(blend(parseInt(a.slice(1), 16), parseInt(b.slice(1), 16), t));
  const wash = (key: keyof typeof paints) => local && terrain && terrain.cover !== 'ice'
    ? mix(paints[key], local[key], 0.6) : paints[key];
  const region = normaliseBiome(biome);
  const [roof, stone, slate] = materials[region === 'steppe' ? 'temperate' : region as Biome];
  const frost = region === 'tundra';
  const ground = wash('paper');
  const water = mix('#83a69b', wash('water'), 0.81);
  const tree = mix('#655e28', wash('treeFill'), 0.83);
  return {
    paper: mix('#efd092', ground, 0.62),
    water, waterEdge: mix(water, '#463821', 0.38),
    greenFill: mix('#b6a14e', ground, 0.72),
    fieldFill: mix('#eaa64a', wash('fieldFill'), 0.68),
    treeFill: tree, smCanopy1: mix(tree, '#332b18', 0.24), smCanopy2: tree,
    roadCore: mix('#ffe0ab', ground, 0.24),
    roadCasing: mix('#886135', ground, 0.27),
    smStone: mix(stone, ground, 0.16),
    buildingFill: mix(roof, paints.buildingFill, frost ? 0.37 : 0.26),
    landmarkFill: slate,
  };
}
