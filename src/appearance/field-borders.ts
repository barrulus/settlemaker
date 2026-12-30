import { climateProfile } from './climates.js';

export type FieldBorders = 'auto' | 'open' | 'hedges' | 'trees';

export function isFieldBorders(value: unknown): value is FieldBorders {
  return value === 'auto' || value === 'open' || value === 'hedges' || value === 'trees';
}

// Use the raw local cover as well as the climate. Normalising either to a
// building kit first would, for example, turn taiga into temperate farmland.
const farmland = new Set([
  '',
  'temperate',
  'coastal',
  'grassland',
  'temperate deciduous forest',
  'temperate rainforest',
]);
const mixed = new Set(['Cfb', 'Cfa', 'Dfa', 'Dfb']);
const rows = new Set(['Csa', 'Csb', 'Dsa', 'Dsb']);

/** The regional choices are drawing defaults, not a change to crop planning. */
export function resolveFieldBorders(biome?: string, localBiome?: string, mode: FieldBorders = 'auto') {
  const code = climateProfile(biome)?.code;
  const cover = (localBiome || (code ? '' : biome) || '').trim().toLowerCase();
  if (mode === 'open' || !farmland.has(cover)) return 'open';
  if (code && !mixed.has(code) && !rows.has(code)) return 'open';
  if (mode !== 'auto') return mode;
  if (code && rows.has(code)) return 'trees';
  return cover === 'coastal' ? 'hedges' : 'mixed';
}
