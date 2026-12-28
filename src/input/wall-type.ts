import { normaliseBiome } from '../appearance/biomes.js';
import { VILLAGE_POP_CEILING } from './settlement-engine.js';

export const WALL_TYPES = ['palisade', 'rubble', 'curtain'] as const;
export type WallType = typeof WALL_TYPES[number];

export function isWallType(value: unknown): value is WallType {
  return WALL_TYPES.some(type => type === value);
}

/** Material follows the resident count independently of the chosen layout. */
export function resolveWallType(population: number, biome?: string, requested?: WallType): WallType {
  if (isWallType(requested)) return requested;
  if (population > VILLAGE_POP_CEILING) return 'curtain';
  return normaliseBiome(biome) === 'desert' ? 'rubble' : 'palisade';
}
