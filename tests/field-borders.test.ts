import { expect, it } from 'vitest';
import { createSettlementSession, parseSettlementUrl, resolveFieldBorders } from '../src/index.js';
import { fieldBorderPlants } from '../src/output/field-borders.js';

it('checks both climate and local habitat before planting fields', () => {
  expect(resolveFieldBorders()).toBe('mixed');
  expect(resolveFieldBorders('Temperate deciduous forest')).toBe('mixed');
  expect(resolveFieldBorders('Cfb', 'Grassland')).toBe('mixed');
  expect(resolveFieldBorders('Dfb', 'temperate', 'hedges')).toBe('hedges');
  expect(resolveFieldBorders('Csb', 'temperate')).toBe('trees');
  expect(resolveFieldBorders('Cfb', 'coastal')).toBe('hedges');
  expect(resolveFieldBorders('Cfb', 'temperate', 'open')).toBe('open');
  for (const climate of ['BWh', 'BSk', 'ET', 'Af', 'Dfc', 'Cfc'])
    expect(resolveFieldBorders(climate, 'temperate')).toBe('open');
  for (const habitat of ['Tundra', 'Glacier', 'Hot desert', 'Savanna', 'Tropical rainforest', 'Taiga', 'Wetland'])
    expect(resolveFieldBorders('Cfb', habitat, 'trees')).toBe('open');
});

it('follows curved margins with a single row between inset neighbours, respecting exclusion zones', () => {
  const field = (x: number) => [
    { x, y: 0 },
    { x: x + 40, y: 0 },
    { x: x + 40, y: 60 },
    { x, y: 60 },
  ];
  const a = field(0),
    b = field(45);
  for (const mode of ['trees', 'hedges', 'mixed'] as const) {
    const plants = fieldBorderPlants([a, b], 173566, mode);
    expect(plants).toEqual(fieldBorderPlants([b, a], 173566, mode));
    expect(plants.length).toBeGreaterThan(15);
    if (mode !== 'mixed') expect(plants.every((p) => p.tree === (mode === 'trees'))).toBe(true);
    const shared = plants.filter((p) => p.x > 39 && p.x < 46 && p.y > 4 && p.y < 56);
    for (const p of shared) {
      expect(shared.some((q) => Math.abs(p.x - q.x) > 3 && Math.abs(q.y - p.y) < 3)).toBe(false);
    }
    const clipped = fieldBorderPlants([a, b], 173566, mode, (x, y, r) => x + r > 35);
    expect(clipped).toEqual(plants.filter((p) => p.x + p.r <= 35));
  }
  expect(fieldBorderPlants([a], 1, 'open')).toEqual([]);
  expect(fieldBorderPlants([[], a.slice(0, 2)], 1, 'trees')).toEqual([]);
});

it('keeps the same survey and parcel paths across field border changes and exports', async () => {
  const { burg, seedOverride, fieldBorders } = await parseSettlementUrl(
    new URLSearchParams('name=Aldford&seed=173566&pop=300&biome=Grassland&koppen=Cfb&fieldBorders=hedges'),
  );
  const session = createSettlementSession(burg, { seed: seedOverride, farmland: true, fieldBorders });
  const original = session.renderFull();
  const plots = (svg: string) => svg.match(/<path class="plot"[^>]+>/g);
  expect(original).toContain('data-field-borders="hedges"');
  expect(plots(original)?.length).toBeGreaterThan(0);
  const rows = session.renderFull({ theme: 'medieval', fieldBorders: 'trees' });
  expect(rows).toContain('data-field-borders="trees"');
  expect(rows).not.toMatch(/NaN|undefined|Infinity/);
  expect(plots(rows)).toEqual(plots(original));
  expect(session.renderView({ appearance: { fieldBorders: 'open' } })).not.toContain('data-field-borders');
  expect(session.renderFull()).toBe(original);
  await expect(parseSettlementUrl(new URLSearchParams('fieldBorders=invalid'))).rejects.toThrow(/fieldBorders/);
});
