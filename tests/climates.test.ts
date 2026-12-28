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
