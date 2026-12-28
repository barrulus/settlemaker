/** Join downloadable drawings and the runtime registry without treating either as exhaustive. */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import {
  ARTWORK_GLYPHS, ARTWORK_INK, createSkin, SETTLEMAKER_VERSION, SKIN_SLOTS, SKIN_TOKENS, SKIN_VERSION,
} from '../dist/index.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = path => readFileSync(join(root, path), 'utf8');
const json = path => JSON.parse(read(path));
const drawings = {};
const slots = {};
const collections = ['village', 'city', 'landscape', 'greens', 'infrastructure', 'plans', 'markers'];

for (const collection of collections) {
  const folder = 'symbols/' + collection;
  const markers = collection === 'markers';
  const manifest = json(folder + (markers ? '/markers.json' : '/symbols.json'));
  const variants = ['city', 'village'].includes(collection) ? json(folder + '/housing-variants.json') : {};
  const directory = folder + (markers ? '/' : '/individual/');
  const expected = new Set();
  function svg(id, box) {
    const file = directory + id + '.svg';
    if (!read(file).includes('viewBox="' + box.join(' ') + '"')) throw Error('Wrong viewBox in ' + file);
    expected.add(id + '.svg');
    return file;
  }
  const entries = markers ? manifest.markers : manifest.symbols;
  for (const [id, meta] of Object.entries(entries)) {
    if (Object.hasOwn(drawings, id)) throw Error('Duplicate drawing ID ' + id);
    drawings[id] = {
      collection, category: meta.category, biome: meta.biome, family: meta.family ?? meta.kind,
      viewBox: meta.viewBox,
      file: svg(id, meta.viewBox),
      silhouette: meta.silhouette ? svg(meta.silhouette, meta.viewBox) : undefined,
      variants: variants[id]?.length,
    };
  }
  for (const id of Object.keys(variants)) {
    if (!entries[id] || !SKIN_SLOTS[id]) throw Error('Unmatched housing variants for ' + id);
  }
  for (const file of readdirSync(join(root, directory))) {
    if (file.endsWith('.svg') && (!markers || file.startsWith('mk-')) && !expected.has(file)) {
      throw Error('Undeclared drawing in ' + directory + file);
    }
  }
}
for (const [id, slot] of Object.entries(SKIN_SLOTS)) {
  if (!ARTWORK_GLYPHS[id]?.body) throw Error('Missing runtime artwork for ' + id);
  const { viewBox, anchor, footprint, rotation, zBand, minScale } = slot;
  slots[id] = {
    viewBox, anchor, footprint, rotation, zBand, minScale, inkBounds: ARTWORK_INK[id]?.bounds,
    biome: slot.biome, family: slot.family, category: slot.category,
  };
}

// Keep the established Moon Glass and Copperline download paths.
const files = ['docs/examples/moon-glass.skin.json', 'docs/examples/copperline.skin.json',
  ...readdirSync(join(root, 'artwork/sets')).filter(f => f.endsWith('.skin.json')).sort().map(f => 'artwork/sets/' + f)];
const sets = {};
for (const file of files) {
  const definition = json(file);
  const { id, name } = createSkin(definition);
  if (Object.hasOwn(sets, id)) throw Error('Duplicate skin ID ' + id);
  const layers = [definition, ...Object.values(definition.biomes ?? {})];
  const coverage = new Set(layers.flatMap(layer => Object.keys(layer.glyphs ?? {}))).size;
  sets[id] = { name, file, coverage, biomes: Object.keys(definition.biomes ?? {}) };
}
const index = {
  engineVersion: SETTLEMAKER_VERSION, skinVersion: SKIN_VERSION,
  symbolCredits: 'symbols/CREDITS', symbolLicence: 'symbols/LICENSE', notice: 'NOTICE',
  sets, drawings, slots, tokens: SKIN_TOKENS,
};
// Keep coordinate arrays on one line for readable diffs.
const content = JSON.stringify(index, null, 2).replace(/\[\s+(-?[\d.]+(?:,\s+-?[\d.]+)*)\s+\]/g,
  (_, values) => '[' + values.replace(/,\s+/g, ', ') + ']') + '\n';
const target = 'artwork/index.json';
if (process.argv.includes('--check')) {
  if (read(target) !== content) throw Error('Stale ' + target + '. Run npm run art:index.');
} else {
  writeFileSync(join(root, target), content);
}
const overlap = Object.keys(drawings).filter(id => Object.hasOwn(slots, id)).length;
console.log(Object.keys(drawings).length, 'drawings,', Object.keys(slots).length, 'skin slots,', overlap, 'shared IDs.');
