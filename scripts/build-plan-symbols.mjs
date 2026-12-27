// Generate the standalone drawings from the same functions used by the renderer.
import { mkdir, writeFile } from 'node:fs/promises';
import { BIOMES } from '../dist/appearance/biomes.js';
import { groups, label, stamp } from '../dist/caves/natural/stamps.js';

const root = new URL('../symbols/plans/', import.meta.url);
await mkdir(new URL('individual/', root), { recursive: true });
const symbols = {};
for (const [name, keys] of Object.entries(groups)) {
  const category = name.toLowerCase().replace(/ & /g, ' ').replaceAll(' ', '-');
  for (const key of keys) {
    for (const biome of BIOMES) {
      const id = 'sm-plan-' + key + '--' + biome;
      const tags = [name, key, 'plan'];
      if (name === 'Caverns') tags.push('cave', 'mine');
      if (name === 'Sanctuaries & ruins') tags.push('crypt', 'dungeon');
      if (name === 'Fortifications') tags.push('castle');
      if (name === 'Living quarters') tags.push('house');
      symbols[id] = { label: label(key), category, biome, tags, viewBox: [-50, -50, 100, 100] };
      await writeFile(new URL('individual/' + id + '.svg', root), stamp(key, biome) + '\n');
    }
  }
}
await writeFile(new URL('symbols.json', root), JSON.stringify({ symbols }, null, 2) + '\n');
console.log('Wrote ' + Object.keys(symbols).length + ' Natural plan symbols');
