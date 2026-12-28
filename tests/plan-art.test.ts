import { expect, it } from 'vitest';
import {
  BIOMES, CAVE_TYPES, HOUSE_PRESETS, UNDERGROUND_KINDS, UNDERGROUND_CONTENTS,
  caveSymbol, createPlanArt, defaultLevels, firstLevel, planSlots, planUnderground, readPlanPack,
  renderUnderground, type PlanPackDefinition, type PlanArt,
} from '../src/caves/index.js';

const mark = '<circle cx="5" cy="3" r="15" fill="#ef143b"/>';
const base: PlanPackDefinition = { version: 1, generator: 'cave', id: 'ruby', name: 'Ruby' };

it.each(UNDERGROUND_KINDS)('replaces %s artwork in a single region, preserving Natural elsewhere', async generator => {
  const plan = planUnderground({ seed: 17, kind: generator });
  const item = UNDERGROUND_CONTENTS[generator].items[0];
  const id = 'sm-plan-' + item + '--desert';
  const files = new Map([
    ['pack.json', JSON.stringify({ ...base, generator })],
    ['icons/' + id + '.svg', '<svg viewBox="-50 -50 100 100">' + mark + '</svg>'],
  ]);
  const definition = await readPlanPack(files);
  expect(definition.glyphs).toEqual({ [id]: { body: mark } });
  const art = createPlanArt(JSON.parse(JSON.stringify(definition)));
  expect(caveSymbol(item, 'desert', art)).toContain(mark);
  expect(renderUnderground(plan, { items: [item], biome: 'desert', art })).toContain(mark);
  expect(renderUnderground(plan, { items: [item], art }) === renderUnderground(plan, { items: [item] })).toBe(true);
  expect(planSlots(generator).length % BIOMES.length).toBe(0);
});

it('rejects incompatible packs, invalid boxes, forged handles and non-local paints', async () => {
  const cave = planUnderground({ kind: 'cave', seed: 17 });
  const slot = 'sm-plan-bat--temperate';
  expect(() => renderUnderground(cave, { art: createPlanArt({ ...base, generator: 'castle' }) })).toThrow(/cave/);
  expect(() => renderUnderground(cave, { art: base as unknown as PlanArt })).toThrow(/validated/);
  expect(() => createPlanArt({ ...base, glyphs: { 'sm-plan-bed--desert': { body: mark } } })).toThrow(/unknown slot/);
  for (const body of ['<script/>', '<path fill="url(https://example.org)"/>', '<path fill="url(#missing)"/>']) {
    expect(() => createPlanArt({ ...base, glyphs: { [slot]: { body } } })).toThrow();
  }
  await expect(readPlanPack(new Map([
    ['pack.json', JSON.stringify(base)], ['icons/' + slot + '.svg', '<svg viewBox="0 0 64 64"></svg>'],
  ]))).rejects.toThrow(/viewBox/);
});

it('scopes local paints and replaces foliage, ruins and specialist furniture', () => {
  const names = ['tree-a', 'debris', 'fallen-door', 'split-altar'];
  const body = '<defs><linearGradient id="oak"><stop stop-color="#124534"/></linearGradient></defs><path fill="url(#oak)"/>';
  const glyphs = Object.fromEntries(names.map(id => ['sm-plan-' + id + '--temperate', { body }]));
  const art = createPlanArt({ ...base, generator: 'house', glyphs });
  const plan = planUnderground({ kind: 'house', preset: 'church', size: 'large', level: 1, seed: 381 });
  const svg = renderUnderground(plan, { condition: 'ruined', art });
  for (const name of names) {
    const id = 'custom-sm-plan-' + name + '--temperate-oak';
    expect(svg.split('id="' + id + '"').length, name).toBe(2);
    expect(svg.includes('url(#' + id + ')')).toBe(true);
  }
});

it.each(UNDERGROUND_KINDS)('covers placed %s stamps across floors, damage states and presets', kind => {
  const slots = new Set(planSlots(kind));
  const presets = kind === 'house' ? HOUSE_PRESETS : ['house'] as const;
  for (const preset of presets) {
    const levels = defaultLevels(kind, preset, 'large');
    for (let level = firstLevel(kind, levels, preset); level <= levels; level++) {
      for (const type of kind === 'cave' ? CAVE_TYPES : [CAVE_TYPES[0]]) {
        const plan = planUnderground({ kind, seed: 381, size: 'large', level, levels, preset, type });
        for (const condition of ['intact', 'ruined'] as const) {
          const svg = renderUnderground(plan, { condition });
          for (const [, id] of svg.matchAll(/xlink:href="#s-([a-z-]+)"/g))
            expect(slots.has('sm-plan-' + id + '--temperate'), preset + ' ' + id).toBe(true);
        }
      }
    }
  }
}, 20000);
