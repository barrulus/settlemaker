/** Render a skin against the same fixed inputs as its unmodified comparison maps. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createSkin, generateSettlement, SETTLEMAKER_VERSION } from '../dist/index.js';

const [, , source, biome = 'temperate'] = process.argv;
if (!source) throw Error('Usage: npm run art:preview -- my-set.skin.json [biome]');
const file = source;
const skin = createSkin(JSON.parse(readFileSync(file, 'utf8')));
const out = resolve('output', 'skin-preview', skin.id);
mkdirSync(out, { recursive: true });
console.log(skin.name, 'validated with SettleMaker', SETTLEMAKER_VERSION);
for (const engine of ['village', 'city']) {
  const city = engine === 'city';
  const burg = { name: 'Beacon', population: city ? 3000 : 300, biome,
    port: false, citadel: city, walls: false, plaza: true, temple: true, shanty: false,
    capital: city, roadBearings: [18, 142, 267] };
  const options = { engine, seed: 42, farmland: true };
  const base = generateSettlement(burg, options);
  const result = generateSettlement(burg, { ...options, skin });
  for (const [name, svg] of [['default', base.svg], ['skin', result.svg]]) {
    writeFileSync(resolve(out, engine + '-' + name + '.svg'), svg);
  }
  console.log(engine, result.svg === base.svg ? 'unchanged for this input' : 'SVG changed');
}
console.log('Compare the four SVGs in', out);
