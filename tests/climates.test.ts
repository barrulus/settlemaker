import { settlementLandscape } from '../src/appearance/climates.js';
import { resolveAppearance } from '../src/appearance/resolve.js';
import { describe, expect, it } from 'vitest';
import { createSettlementSession, planStreetSettlement, climateProfile, createSkin, generateSettlement, FMG_BIOMES, KOPPEN_CLASSES, koppenFor,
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
    expect(burg.koppen).toBe('Cwb');
    expect(burg.biome).toBeUndefined();
    const packed = await encodeBurgParam({ ...burg, biome: undefined, koppen: 'Dfc' });
    expect((await parseSettlementUrl(new URLSearchParams({ i: packed }))).burg.koppen).toBe('Dfc');
    const header = { version: 1, id: 'test', name: 'Test' };
    const plain = createSkin(header);
    const mix = resolveSkin(plain, burg.koppen).landscape;
    expect(mix.flora).toEqual(koppenFor('Cwb')?.flora);
    const flora = ['sm-flora-oak-a--temperate'];
    const pack = createSkin({ ...header, biomes: { cwb: { base: 'temperate', flora } } });
    expect(resolveSkin(pack, 'Subtropical highland').landscape.flora).toEqual(flora);
    const layers = generateSettlement({ ...burg, biome: 'Temperate deciduous forest', koppen: 'EF' }, { seed: 42, farmland: true }).model.scene.layers;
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

describe('FMG local vegetation within a climate', () => {
  const forest = 'Temperate deciduous forest';
  const options = { seed: 253415, farmland: true };

  it('keeps both values in flat and packed URLs for every climate', async () => {
    for (const { code, terrain } of KOPPEN_CLASSES) {
      const { burg } = await parseSettlementUrl(new URLSearchParams({ biome: forest, koppen: code }));
      expect(burg).toMatchObject({ biome: forest, koppen: code });
      const i = await encodeBurgParam(burg);
      expect((await parseSettlementUrl(new URLSearchParams({ i }))).burg).toEqual(burg);
      expect(settlementLandscape(code, forest)?.terrain?.paints).toEqual(terrain.paints);
    }
  });

  it('covers every FMG biome and climate with the existing Natural slots', () => {
    expect(FMG_BIOMES.map(b => b.name)).toEqual(['Marine', 'Hot desert', 'Cold desert', 'Savanna', 'Grassland',
      'Tropical seasonal forest', forest, 'Tropical rainforest', 'Temperate rainforest',
      'Taiga', 'Tundra', 'Glacier', 'Wetland']);
    for (const [id, biome] of FMG_BIOMES.entries()) {
      expect(biome.id).toBe(id);
      expect(normaliseBiome(biome.name)).toBe(biome.base);
      expect(biome.color).toMatch(/^#[0-9a-f]{6}$/);
      for (const climate of KOPPEN_CLASSES) {
        const mix = settlementLandscape(climate.code, biome.name)!;
        expect(mix.terrain?.paints).toBe(climate.terrain.paints);
        if (climate.code === 'EF' || biome.name === 'Glacier') {
          expect(mix.flora).toEqual([]);
          expect(mix.fields).toEqual([]);
          expect(mix.terrain?.rate).toBe(0);
          continue;
        }
        expect(mix.fields).toBe(climate.fields);
        expect(mix.flora.length).toBeGreaterThan(0);
        expect(mix.wetFlora?.length).toBeGreaterThan(0);
        for (const slot of [...mix.flora, ...mix.wetFlora!]) {
          expect(SKIN_SLOTS[slot]?.category, slot).toBe('flora');
          expect(slot.endsWith('--' + mix.floraRegion), slot).toBe(true);
        }
      }
    }
    expect(settlementLandscape('Cfc', 'Unmapped')).toBe(koppenFor('Cfc'));
  });

  it.each([
    ['Af', 'broadleaf-fern', 'elephant-ear'], ['Cfb', 'birch', 'willow'],
    ['BWh', 'saltbush', 'oasis-reeds'], ['ET', 'moss-cushion', 'cottongrass'],
  ])('keeps the same wetland density and selects suitable %s vegetation', (code, dry, bank) => {
    const mix = settlementLandscape(code, ' WetLAND ')!;
    expect(mix.terrain?.rate).toBeCloseTo(koppenFor(code)!.terrain.rate * .7);
    expect(mix.flora.some(id => id.includes(dry))).toBe(true);
    expect(mix.wetFlora!.some(id => id.includes(bank))).toBe(true);
    expect(mix.flora.some(id => id.includes(bank))).toBe(false);
  });

  it('uses local plants without inventing a climate and preserves legacy presets', () => {
    const plain = createSkin({ version: 1, id: 'plain', name: 'Plain' });
    expect(settlementLandscape('Taiga')?.flora.some(id => id.includes('spruce'))).toBe(true);
    expect(settlementLandscape('Grassland')?.terrain).toBeUndefined();
    expect(resolveSkin(plain, 'Wetland').landscape.flora).toEqual(settlementLandscape('Wetland')?.flora);
    expect(settlementLandscape('Glacier')?.fields).toEqual([]);
    expect(settlementLandscape('Cfb')).toBe(koppenFor('Cfb'));
    expect(settlementLandscape('tundra')).toBeUndefined();
  });

  it('preserves terrain, survey and layout while changing local plants', async () => {
    const { burg } = await parseSettlementUrl(new URLSearchParams({
      name: 'Aldford', pop: '300', biome: forest, koppen: 'Cfc',
    }));
    const trees = generateSettlement(burg, options);
    const grass = generateSettlement({ ...burg, biome: 'Grassland' }, options);
    const { layers } = trees.model.scene;
    expect(trees.model.scene.climate).toBe('Cfc');
    expect(grass.model.scene.climate).toBe('Cfc');
    expect(layers.roads).toEqual(grass.model.scene.layers.roads);
    expect(layers.buildings).toEqual(grass.model.scene.layers.buildings);
    expect(layers.vegetation.length).toBeGreaterThan(grass.model.scene.layers.vegetation.length);
    expect(grass.model.scene.layers.vegetation.length).toBeGreaterThan(0);
    for (const plant of layers.vegetation) expect(plant.kind).toMatch(/--temperate$/);
    for (const field of layers.fields) expect(koppenFor('Cfc')!.fields).toContain(field.glyph);
    expect(trees.svg.includes('fill="' + koppenFor('Cfc')!.terrain.paints.paper + '"')).toBe(true);
    const skin = createSkin({ version: 1, id: 'plain', name: 'Plain' });
    const session = createSettlementSession(burg, { ...options, skin });
    expect(session.scene.layers.vegetation).toEqual(layers.vegetation);
    expect(session.renderFull().includes('fill="' + koppenFor('Cfc')!.terrain.paints.paper + '"')).toBe(true);
    expect(planStreetSettlement(burg, options)).toMatchObject({ biome: 'Cfc', localBiome: forest });
    expect(burg.biome).toBe(forest);
  });

  it('keeps legacy and invalid-climate inputs on their original regional preset', async () => {
    const { burg } = await parseSettlementUrl(new URLSearchParams('name=Bay&pop=250&biome=tundra'));
    const legacy = planStreetSettlement(burg, options);
    expect(legacy.biome).toBe('tundra');
    expect(planStreetSettlement({ ...burg, koppen: 'unknown' }, options)).toEqual(legacy);
    expect(planStreetSettlement({ ...burg, koppen: 'Tundra' }, options).biome).toBe('ET');
  });
});
