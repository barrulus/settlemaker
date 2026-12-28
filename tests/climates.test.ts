import { resolveAppearance } from '../src/appearance/resolve.js';
import { describe, expect, it } from 'vitest';
import { climateProfile, createSkin, generateSettlement, KOPPEN_CLASSES, koppenFor,
  normaliseBiome, encodeBurgParam, parseSettlementUrl, resolveSkin, SKIN_SLOTS } from '../src/index.js';

describe('FMG climate profiles', () => {
  it('resolves every code and label, including classes absent from one survey', () => {
    expect(KOPPEN_CLASSES.map(p => p.code).join(' ')).toBe(
      'Af Am Aw BWh BWk BSh BSk Csa Csb Csc Cwa Cwb Cwc Cfa Cfb Cfc Dsa Dsb Dsc Dsd Dwa Dwb Dwc Dwd Dfa Dfb Dfc Dfd ET EF');
    for (const profile of KOPPEN_CLASSES) {
      expect(koppenFor(profile.name)).toBe(profile);
      expect(climateProfile(profile.code.toLowerCase())).toBe(profile);
      expect(normaliseBiome(profile.code)).toBe(profile.base);
      for (const id of profile.flora) expect(SKIN_SLOTS[id].category).toBe('flora');
      for (const id of profile.fields) expect(SKIN_SLOTS[id].category).toBe('field');
    }
    expect(koppenFor(' Dfc ')?.color).toBe('#007d7d');
    expect(koppenFor('unknown')).toBeUndefined();
  });

  it('keeps profiles with an empty pack and accepts per-class overrides', async () => {
    const { burg } = await parseSettlementUrl(new URLSearchParams('name=Bay&pop=250&koppen=Cwb'));
    expect(burg.biome).toBe('Cwb');
    const packed = await encodeBurgParam({ ...burg, biome: undefined, koppen: 'Dfc' });
    expect((await parseSettlementUrl(new URLSearchParams({ i: packed }))).burg.biome).toBe('Dfc');
    const header = { version: 1, id: 'test', name: 'Test' };
    const plain = createSkin(header);
    const mix = resolveSkin(plain, burg.biome).landscape;
    expect(mix.flora).toEqual(koppenFor('Cwb')?.flora);
    const flora = ['sm-flora-oak-a--temperate'];
    const pack = createSkin({ ...header, biomes: { cwb: { base: 'temperate', flora } } });
    expect(resolveSkin(pack, 'Subtropical highland').landscape.flora).toEqual(flora);
    const layers = generateSettlement({ ...burg, biome: 'EF' }, { seed: 42, farmland: true }).model.scene.layers;
    expect(layers.vegetation).toHaveLength(0);
    expect(layers.fields).toHaveLength(0);
  });
});

it('retains subpolar oceanic terrain through physical planning, re-rendering and skin imports', async () => {
  const { renderSettlement } = await import('../src/index.js');
  const { burg } = await parseSettlementUrl(new URLSearchParams('name=Aldford&pop=300&seed=253415&biome=Cfc'));
  const options = { seed: 253415, farmland: true };
  const { model, svg } = generateSettlement(burg, options);
  const coastal = generateSettlement({ ...burg, biome: 'coastal' }, options).model;
  expect(model.scene.climate).toBe('Cfc');
  expect(model.scene.layers.buildings).toEqual(coastal.scene.layers.buildings);
  expect(model.scene.layers.roads).toEqual(coastal.scene.layers.roads);
  expect(model.scene.layers.fields.length).toBeLessThan(coastal.scene.layers.fields.length);
  expect(model.scene.layers.vegetation.length).toBeLessThan(coastal.scene.layers.vegetation.length);
  expect(model.scene.layers.fields.length).toBeGreaterThan(0);
  for (const field of model.scene.layers.fields) expect(koppenFor('Cfc')?.fields).toContain(field.glyph);
  const { paints } = koppenFor('Cfc')!.terrain;
  expect(svg.includes('fill="' + paints.paper + '"')).toBe(true);
  expect(renderSettlement(model) === svg).toBe(true);
  const skin = createSkin({ version: 1, id: 'plain', name: 'Plain' });
  expect(resolveSkin(skin, 'Subpolar oceanic').landscape.terrain).toEqual(koppenFor('Cfc')?.terrain);
  expect(resolveAppearance('Cfc', undefined, { water: '#305070' }).city.water).toBe('#305070');
  expect(resolveAppearance('Cfc').city.paper).toBe(paints.paper);
  expect(resolveAppearance('Cfb').city.paper).not.toBe(paints.paper);
});

it('defines a consistent, distinct terrain treatment for every FMG profile', () => {
  expect(new Set(KOPPEN_CLASSES.map(p => p.terrain.paints.paper)).size).toBe(30);
  for (const { terrain, fields } of KOPPEN_CLASSES) {
    expect(terrain.cultivation).toBeGreaterThanOrEqual(0);
    expect(terrain.cultivation).toBeLessThanOrEqual(1);
    expect(terrain.cultivation === 0).toBe(fields.length === 0);
    for (const paint of Object.values(terrain.paints)) expect(paint).toMatch(/^#[0-9a-f]{6}$/);
  }
});
