import type { Biome } from '../../appearance/biomes.js';
import { flora } from './textures.js';

// Two pre-rendered 100-unit trees share a texture record per region.
export function planTrees(biome: Biome) {
  const pair = flora[biome];
  const split = pair.indexOf('<g id="plant1"');
  if (split < 0) throw Error('Missing second plan tree for ' + biome);
  return [pair.slice(0, split), pair.slice(split)];
}
