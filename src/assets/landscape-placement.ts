import { artworkPaintRadius } from './artwork-bounds.js';
import { artworkBiome, floraId, selectFlora } from './artwork.js';

import { parkSpecies, standSpecies } from './flora-stands.js';
export { landscapeHash } from './flora-stands.js';

export function selectFloraAt(
  biome: string,
  x: number,
  y: number,
  seed: number,
  roll: number,
  wet = false,
): string {
  const b = artworkBiome(biome);
  if (wet && roll > 0.65) return selectFlora(b, roll, true);
  const kind = standSpecies(b, x, y, seed);
  const variant = Math.min(2, Math.floor(roll * 3));
  return floraId(kind, b, variant, b === 'tundra' && variant === 2);
}

export function selectParkTreeAt(biome: string, x: number, y: number, seed: number, roll: number): string {
  const b = artworkBiome(biome);
  const kind = parkSpecies(b, x, y, seed);
  const variant = Math.max(0, Math.min(2, Math.floor(roll * 3)));
  return floraId(kind, b, variant, b === 'tundra' && variant === 2);
}

/** Rotation-independent circle containing every measured painted corner.
 * `canvas` is the placed artwork width, in the caller's coordinate units. */
export function floraCanopyRadius(id: string, canvas: number): number {
  return artworkPaintRadius(id, canvas);
}
