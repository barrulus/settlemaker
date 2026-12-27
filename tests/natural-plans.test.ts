import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import {
  BIOMES,
  CAVE_TYPES,
  UNDERGROUND_KINDS,
  HOUSE_PRESETS,
  caveSymbol,
  planUnderground,
  renderUnderground,
  populateCave,
  supportsRuins,
} from '../src/caves/index.js';
import { ids, stamp } from '../src/caves/natural/stamps.js';
import { boundaries } from '../src/caves/contours.js';
import { openEntry } from '../src/caves/natural/entrances.js';

function check(svg: string) {
  expect(svg).not.toMatch(/undefined|NaN|Infinity|href="(?!#|data:image\/png;base64,[a-zA-Z0-9+/]+=*")/);
  const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  const known = new Set(ids);
  expect(known.size).toBe(ids.length);
  for (const [, id] of svg.matchAll(/(?:href="#|url\(#)([\w-]+)/g)) {
    if (!known.has(id)) throw Error('Missing SVG reference ' + id);
  }
}

describe('Natural plans', () => {
  it('publishes exactly the regional drawings used by the renderer', () => {
    const manifest = JSON.parse(readFileSync('symbols/plans/symbols.json', 'utf8'));
    expect(new Set(ids).size).toBe(81);
    expect(Object.keys(manifest.symbols)).toHaveLength(ids.length * BIOMES.length);
    for (const biome of BIOMES)
      for (const id of ids) {
        const key = 'sm-plan-' + id + '--' + biome;
        const draw = stamp(id, biome);
        check(draw);
        expect(manifest.symbols[key].biome).toBe(biome);
        expect(readFileSync('symbols/plans/individual/' + key + '.svg', 'utf8').trim()).toBe(draw);
      }
    expect(() => caveSymbol('missing' as 'key')).toThrow(RangeError);
    check(caveSymbol('pickaxe', 'tundra'));
    expect(caveSymbol('supplies', 'coastal')).not.toBe(caveSymbol('supplies', 'temperate'));
  });
  it.each(UNDERGROUND_KINDS)('switches %s artwork without changing the survey or contents', (kind) => {
    const p = planUnderground({ kind, seed: 381, size: 'small' });
    const slots = populateCave(p);
    const plain = renderUnderground(p, slots);
    const marks = (s: string) => s.match(/id="rim" d="[^"]+"|data-(?:level|symbol)="[^"]+"/g);
    const palette = new Set();
    for (const biome of BIOMES) {
      const svg = renderUnderground(p, { ...slots, biome });
      check(svg);
      expect(marks(svg)).toEqual(marks(plain));
      if (biome === 'temperate') expect(svg).toBe(plain);
      palette.add(svg.match(/id="rock".+?stop-color="(#[\da-f]+)"/)?.[1]);
      if (kind === 'crypt') expect(svg).not.toMatch(/flame|#s-brazier/);
      if (supportsRuins(kind)) {
        const ruined = renderUnderground(p, { biome, condition: 'ruined', items: ['campfire', 'lantern'] });
        check(ruined);
        expect(ruined).not.toMatch(/flame|#s-brazier|#ffae3c/);
      }
    }
    expect(palette.size).toBe(BIOMES.length);
  });
  it('keeps the west approach open in each first-level survey', () => {
    for (const kind of ['cave', 'mine', 'dungeon', 'crypt'] as const)
      for (const seed of [0, 42, 381, 4294967295]) {
        const p = planUnderground({ kind, seed });
        const rings = boundaries(p, 1, supportsRuins(kind));
        const [rim] = openEntry({ ...p, rings, pools: [], furnished: true, ruined: false }, rings);
        for (const dy of [-0.65, 0, 0.65]) {
          const y = p.entrance.y + dy;
          const hits: number[] = [];
          rim.forEach((a, i) => {
            const b = rim[(i + 1) % rim.length];
            if (a.y > y !== b.y > y) hits.push(a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y));
          });
          expect(Math.min(...hits)).toBeLessThan(0);
          expect(hits.every((x) => x < 0 || x > p.entrance.x)).toBe(true);
        }
        const svg = renderUnderground(p);
        expect(svg).toContain('data-feature="entrance"');
        expect(svg.includes('data-feature="stone-descent"')).toBe(kind === 'crypt');
      }
  });
  it('keeps growth off walls and confines seams to ore faces', () => {
    for (const biome of BIOMES)
      for (const type of [...CAVE_TYPES, 'mine'] as const) {
        const p = planUnderground({
          seed: 381,
          size: 'small',
          ...(type === 'mine' ? { kind: type } : { kind: 'cave', type }),
        });
        const svg = renderUnderground(p, { biome });
        expect(svg).not.toMatch(/#s-(moss|mushrooms)|#plant\d/);
        expect(svg.match(/#s-(ore|ice|limestone|basalt)"/g)?.length).toBe(
          p.kind === 'mine' ? p.chambers.filter((c) => c.use === 'Ore face').length : 2,
        );
        expect((svg.match(/#s-scree"/g) ?? []).length).toBeLessThanOrEqual(type === 'mine' ? 35 : 20);
      }
  });
  it.each(HOUSE_PRESETS)('renders every %s level including machinery and open galleries', (preset) => {
    for (let level = preset === 'inn' ? 0 : 1; level <= 5; level++) {
      const p = planUnderground({ kind: 'house', preset, level, levels: 5, seed: 42 });
      const svg = renderUnderground(p, {
        biome: BIOMES[level % 5],
        condition: level % 2 ? 'intact' : 'ruined',
        ...populateCave(p),
      });
      check(svg);
      expect(svg).not.toContain('planter');
    }
  });
});
