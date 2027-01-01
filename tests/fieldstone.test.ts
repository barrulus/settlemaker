import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import {
  BIOMES,
  CAVE_TYPES,
  UNDERGROUND_CONTENTS,
  UNDERGROUND_KINDS,
  createPlanArt,
  planUnderground,
  fieldstonePack,
  populateCave,
  renderUnderground,
  type PlanPackDefinition,
} from '../src/caves/index.js';

const dir = 'artwork/fieldstone';
const drawings = new Map(
  readdirSync(dir)
    .filter((f) => f.endsWith('.svg'))
    .map((file) => [
      file.slice(0, -4),
      readFileSync(dir + '/' + file, 'utf8'),
    ]),
);

function pack(generator: PlanPackDefinition['generator']): PlanPackDefinition {
  return fieldstonePack(generator, drawings);
}

function structure(svg: string) {
  return svg.match(
    /id="rim" d="[^"]+"|id="pool"><path d="[^"]+"|data-(?:level|symbol|shaft|feature)="[^"]+"/g,
  );
}

function validate(svg: string) {
  expect(/undefined|NaN|Infinity|--\d/.test(svg)).toBe(false);
  const ids = Array.from(svg.matchAll(/ id="([^"]+)"/g), (m) => m[1]);
  const defined = new Set(ids);
  expect(defined.size).toBe(ids.length);
  for (const [, id] of svg.matchAll(/(?:href="#|url\(#)([\w-]+)/g)) {
    if (!defined.has(id)) throw Error('Missing reference ' + id);
  }
}

it.each(UNDERGROUND_KINDS)(
  'validates %s masters without changing the survey, contents or links',
  (generator) => {
    const definition = pack(generator);
    const art = createPlanArt(definition);
    for (const name of Object.values(UNDERGROUND_CONTENTS[generator]).flat()) {
      for (const biome of BIOMES) expect(definition.glyphs?.['sm-plan-' + name + '--' + biome]).toBeDefined();
    }
    const plan = planUnderground({ kind: generator, seed: 17 });
    const contents = populateCave(plan);
    const original = renderUnderground(plan, contents);
    const render = () => renderUnderground(plan, { ...contents, art });
    const svg = render();
    validate(svg);
    expect(structure(svg)).toEqual(structure(original));
    expect(svg === original).toBe(false);
    expect(render() === svg).toBe(true);
    expect(renderUnderground(plan, contents) === original).toBe(true);
    if (generator === 'crypt') expect(svg.includes('flame')).toBe(false);
  },
);

it('activates the scene only by explicit request', () => {
  const plan = planUnderground({ kind: 'cave', seed: 381 });
  const def = { ...pack('cave'), scene: undefined, glyphs: {} };
  expect(renderUnderground(plan, { art: createPlanArt(def) }) === renderUnderground(plan)).toBe(true);
  expect(() => createPlanArt({ ...def, scene: 'other' } as unknown as PlanPackDefinition)).toThrow();
});

it.each(CAVE_TYPES)('supports dry and flooded %s caves without moving shorelines', (type) => {
  const art = createPlanArt(pack('cave'));
  for (const water of ['dry', 'flooded'] as const) {
    const plan = planUnderground({ kind: 'cave', seed: 381, type, water, size: 'small' });
    const svg = renderUnderground(plan, { art, grid: 1, numbers: true, biome: 'desert' });
    validate(svg);
    expect(structure(svg)).toEqual(structure(renderUnderground(plan)));
    expect(svg.includes('id="fs-lake"')).toBe(water === 'flooded');
  }
});
