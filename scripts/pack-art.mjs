import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readArtPack, readPlanPack } from '../dist/index.js';

const [, , directory, target = 'my-set.skin.json'] = process.argv;
if (!directory) throw Error('Usage: npm run art:pack -- folder [output.skin.json]');
const files = new Map();
async function visit(folder) {
  for (const item of await readdir(join(directory, folder), { withFileTypes: true })) {
    const path = folder + item.name;
    if (item.isDirectory() && /^(icons|biomes)(\/[^/]+)?$/.test(path)) await visit(path + '/');
    if (item.isFile() && (/\.svg$/i.test(path) || ['pack.json', 'natural.json'].includes(path))) {
      files.set(path, await readFile(join(directory, path), 'utf8'));
    }
  }
}
await visit('');
const read = JSON.parse(files.get('pack.json') ?? '{}').generator ? readPlanPack : readArtPack;
const definition = await read(files);
await writeFile(target, JSON.stringify(definition, null, 2) + '\n');
console.log('Validated', definition.name, 'and wrote', target);
