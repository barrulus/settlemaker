// Read the editable 100-unit masters once. The v1 files can also be used by
// earlier importers, which paint their own cave edges, floors and portals.
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { BIOMES, UNDERGROUND_KINDS, createPlanArt, fieldstonePack } from '../dist/index.js';

const output = resolve(process.argv[2] ?? 'output/fieldstone');
const source = new URL('../artwork/fieldstone/', import.meta.url);
const masters = new Map();
for (const file of (await readdir(source)).sort()) {
  if (!file.endsWith('.svg')) continue;
  masters.set(file.slice(0, -4), await readFile(new URL(file, source), 'utf8'));
}

const used = new Set();
for (const generator of UNDERGROUND_KINDS) {
  const full = fieldstonePack(generator, masters);
  const { scene, ...portable } = full;
  const slots = Object.keys(full.glyphs);
  for (const slot of slots) used.add(slot.slice('sm-plan-'.length).split('--')[0]);
  for (const [folder, def] of [
    ['portable', portable],
    ['full', full],
  ]) {
    createPlanArt(def);
    await mkdir(join(output, folder), { recursive: true });
    await writeFile(
      join(output, folder, 'fieldstone.' + generator + '.json'),
      JSON.stringify(def, null, 2) + '\n',
    );
  }
  console.log(generator, slots.length / BIOMES.length, 'drawings in', BIOMES.length, 'biomes');
}
for (const name of masters.keys()) if (!used.has(name)) throw Error('Unused drawing ' + name);
