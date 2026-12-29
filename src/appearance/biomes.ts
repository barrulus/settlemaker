import { climateProfile } from './climates.js';

/** Shared regional defaults for village and city rendering. */
/** Regional surface and shadow colours shared by both renderers. */
export interface BiomeTheme {
  /** The paper the settlement stands on (`data-bg="paper"`'s fill). */
  ground: string;
  water: string;
  waterEdge: string;
  shadowColor: string;
  shadowOpacity: number;
  /**
   * Overrides for the refined symbol library's material tokens — the colours
   * the GLYPHS paint themselves with (`--sm-ink`, `--sm-snow`, `--sm-stone`
   * and the rest). Ground alone cannot express a night scene or snow-covered
   * roofs; those live here. Merged over the library's own values, so a theme
   * names only what it changes.
   */
  tokens?: Record<string, string | number>;
}

export const TEMPERATE_THEME: BiomeTheme = {
  ground: '#a3c98d',
  water: '#85bcb2',
  waterEdge: '#6a968e',
  shadowColor: '#46303c',
  shadowOpacity: 0.2,
};

export const BIOMES = ['temperate', 'desert', 'tundra', 'tropical', 'coastal'] as const;

export type Biome = typeof BIOMES[number];

const BIOME_THEMES: Record<string, Partial<BiomeTheme>> = {
  temperate: {},
  desert: {
    // Sand, and the pale washed-out sky that goes with it. The dwellings
    // already resolve to `--desert` mud-brick variants.
    ground: '#dcc9a0',
    water: '#7fb3ad',
    waterEdge: '#638e89',
    shadowColor: '#6b5136',
    tokens: {
      '--sm-yard': '#e6d8b4', '--sm-common': '#c9bd83',
      '--sm-olive': '#9a9c72', '--sm-olive-b': '#b6b48c',
      '--sm-dry': '#c2b884', '--sm-dry-b': '#d6cba0',
      '--sm-frond': '#6f8a4f', '--sm-needle': '#5e7452', '--sm-needle-b': '#7a8f68',
      '--sm-leaf': '#6b7a4c',
    },
  },
  tundra: {
    // Snow. The library ships `--sm-snow` for the roofs; the ground has to
    // agree with them or the houses float on grass.
    ground: '#e4eaee',
    water: '#9fc0cc',
    waterEdge: '#7b98a3',
    shadowColor: '#4a5566',
    tokens: { '--sm-common': '#cfd9de', '--sm-crop': '#d8dee2' },
  },
  tropical: {
    // Wetter, greener, and darker under canopy.
    ground: '#8ec27c',
    water: '#6fb5a8',
    waterEdge: '#568e84',
    shadowColor: '#3a4a33',
    tokens: {
      '--sm-common': '#9ec96a',
      '--sm-leaf': '#1d4f26', '--sm-frond': '#266b2c',
      '--sm-canopy-a': '#2f6b32', '--sm-canopy-b': '#4d8a3a',
      '--sm-tamarisk': '#3d6f3d', '--sm-tamarisk-b': '#5f8a58',
    },
  },
  coastal: {
    // Temperate, but bleached toward the sea and with more of it about.
    ground: '#a8c795',
    water: '#8bc0bb',
    waterEdge: '#6d9995',
    shadowColor: '#41414a',
  },
};

// FMG legend colours identify the biome without repainting Natural terrain.
export const FMG_BIOMES = [
  { id: 0, name: 'Marine', color: '#466eab', base: 'coastal' },
  { id: 1, name: 'Hot desert', color: '#fbe79f', base: 'desert' },
  { id: 2, name: 'Cold desert', color: '#b5b887', base: 'desert' },
  { id: 3, name: 'Savanna', color: '#d2d082', base: 'tropical' },
  { id: 4, name: 'Grassland', color: '#c8d68f', base: 'temperate' },
  { id: 5, name: 'Tropical seasonal forest', color: '#b6d95d', base: 'tropical' },
  { id: 6, name: 'Temperate deciduous forest', color: '#29bc56', base: 'temperate' },
  { id: 7, name: 'Tropical rainforest', color: '#7dcb35', base: 'tropical' },
  { id: 8, name: 'Temperate rainforest', color: '#409c43', base: 'temperate' },
  { id: 9, name: 'Taiga', color: '#4b6b32', base: 'tundra' },
  { id: 10, name: 'Tundra', color: '#96784b', base: 'tundra' },
  { id: 11, name: 'Glacier', color: '#d5e7eb', base: 'tundra' },
  { id: 12, name: 'Wetland', color: '#0b9131', base: 'coastal' },
] as const satisfies readonly { id: number; name: string; color: string; base: Biome }[];

const FMG_BIOME_MAP = new Map(FMG_BIOMES.map(b => [b.name.toLowerCase(), b.base]));

const EXTRA_CANONICAL_BIOMES = new Set(['steppe']);

export function normaliseBiome(biome?: string): string {
  if (biome == null) return 'temperate';
  const key = biome.trim().toLowerCase();
  if (key === '') return 'temperate';
  if ((BIOMES as readonly string[]).includes(key)) return key;
  if (EXTRA_CANONICAL_BIOMES.has(key)) return key;
  const climate = climateProfile(key);
  if (climate) return climate.base;
  return FMG_BIOME_MAP.get(key) ?? 'temperate';
}

export function biomeThemeFor(biome?: string): BiomeTheme {
  // Normalised here as well as in `buildSite` so the exported helper is
  // correct on its own: a consumer handing it a raw FMG name straight off a
  // map gets the right ground rather than a silent temperate.
  const key = normaliseBiome(biome);
  const over = Object.hasOwn(BIOME_THEMES, key) ? BIOME_THEMES[key] : {};
  const paints = climateProfile(biome)?.terrain.paints;
  return {
    ...TEMPERATE_THEME, ...over,
    ...(paints && { ground: paints.paper, water: paints.water }),
  };
}
