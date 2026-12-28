import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { readArtPack, createSkin, generateSettlement, SKIN_SLOTS, SKIN_VERSION } from '../src/index.js';

const index = JSON.parse(readFileSync('artwork/index.json', 'utf8'));
const manifest = { version: 1, name: 'Test', id: 'test' };
const drawing = '<path d="M10 40L32 6L54 40Z" fill="#876543"/>';
const icon = '<svg viewBox="0 0 64 64">' + drawing + '</svg>';

describe('artwork directory', () => {
  it('keeps the download and replacement contracts separate', () => {
    expect(index.skinVersion).toBe(SKIN_VERSION);
    expect(Object.keys(index.slots).sort()).toEqual(Object.keys(SKIN_SLOTS).sort());
    expect(Object.keys(index.drawings)).toHaveLength(1277);
    expect(Object.keys(index.drawings).filter(id => id in index.slots)).toHaveLength(671);
    expect(index.slots['sm-well']).toBeDefined();
    expect(index.drawings['sm-well']).toBeUndefined();
    const henge = 'sm-henge-lintelled-ring-a';
    expect(index.drawings[henge].viewBox).toEqual([0, 0, 96, 96]);
    expect(index.slots[henge].viewBox).toEqual([0, 0, 64, 64]);
    expect(index.drawings['sm-house-tiled'].variants).toBe(8);
    expect(index.defaultSet).toBe('natural');
    expect(index.sets).toBeUndefined();
    expect(index.slots['sm-tree-deciduous']).toBeUndefined();
  });

  it('uses the current regional houses in the landscape review sheet', () => {
    const sheet = readFileSync('symbols/landscape/scenes.svg', 'utf8');
    for (const suffix of ['', '--desert', '--tropical', '--coastal', '--tundra']) {
      const house = readFileSync('symbols/village/individual/sm-house' + suffix + '.svg', 'utf8');
      const body = house.replace(/^.*?<svg[^>]*>/s, '').replace(/<\/svg>\s*$/, '');
      expect(sheet.includes(body), 'Rebuild landscape after village for sm-house' + suffix).toBe(true);
    }
  });

  it.each(['village', 'city'] as const)('imports real SVGs into a %s without altering geometry', async engine => {
    const starter = await readArtPack(new Map([
      ['pack.json', JSON.stringify(manifest)],
      ['icons/sm-house-tiled.svg', icon],
      ['icons/sm-city-row-house-a.svg', icon],
    ]));
    const city = engine === 'city';
    const input = { name: 'Beacon', biome: 'temperate', population: city ? 3000 : 300,
      port: false, citadel: city, walls: false, plaza: true, temple: true, shanty: false,
      capital: city, roadBearings: [18, 142, 267] };
    const options = { engine, seed: 42, farmland: true };
    const before = generateSettlement(input, options);
    const after = generateSettlement(input, { ...options, skin: createSkin(starter) });
    expect(after.geojson).toEqual(before.geojson);
    expect(after.svg).toContain(drawing);
    expect(after.svg).toContain(city ? 'href="#glyph-sm-city-row-house-a"' : 'href="#glyph-sm-house-tiled"');
  });
});

describe('biome packs', () => {
  const oak = 'sm-flora-oak-a--temperate';
  const field = 'sm-field-apple-orchard--temperate';
  const bog = { base: 'temperate', aliases: ['peatland'], flora: [oak], wetFlora: [oak], fields: [field] };
  const pack = JSON.stringify({ ...manifest, biomes: { bog } });
  it.each(['village', 'city'] as const)('uses the biome species and field mix in the %s planner', async engine => {
    const source = await readArtPack(new Map([
      ['pack.json', pack], ['biomes/bog/' + oak + '.svg', icon],
    ]));
    const input = { name: 'Beacon', biome: 'peatland', population: engine === 'city' ? 3000 : 300,
      port: false, citadel: false, walls: false, plaza: true, temple: true, shanty: false,
      capital: false, roadBearings: [18, 142, 267] };
    const options = { engine, seed: 42, farmland: true, skin: createSkin(source) };
    const result = generateSettlement(input, options);
    const { vegetation, fields } = result.model.scene.layers;
    expect(new Set(vegetation.map(v => v.kind))).toEqual(new Set([oak]));
    expect(new Set(fields.map(f => f.glyph))).toEqual(new Set([field]));
    expect(result.svg).toContain(drawing);
    expect(generateSettlement({ ...input, biome: 'temperate' }, options).svg.includes(drawing)).toBe(false);
  });

  it('rejects malformed art and pools before installation', async () => {
    for (const [name, svg] of [
      ['icons/sm-house.svg', icon.replace('64', '32')],
      ['icons/sm-house.svg', icon.replace(drawing, '<script/>')],
      ['icons/sm-unknown.svg', icon],
      ['biomes/missing/sm-house.svg', icon],
    ]) await expect(readArtPack(new Map([['pack.json', pack], [name, svg]]))).rejects.toThrow();
    for (const flora of [[], [field], ['unknown']])
      expect(() => createSkin({ ...manifest, biomes: { bog: { ...bog, flora } } })).toThrow(/flora/);
  });
});
