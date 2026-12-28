import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createSkin, generateSettlement, SKIN_SLOTS, SKIN_VERSION } from '../src/index.js';

const index = JSON.parse(readFileSync('artwork/index.json', 'utf8'));
const starter = JSON.parse(readFileSync(index.sets.verdigris.file, 'utf8'));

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
    expect(index.sets.copperline.coverage).toBe(Object.keys(SKIN_SLOTS).length);
  });

  it('uses the current regional houses in the landscape review sheet', () => {
    const sheet = readFileSync('symbols/landscape/scenes.svg', 'utf8');
    for (const suffix of ['', '--desert', '--tropical', '--coastal', '--tundra']) {
      const house = readFileSync('symbols/village/individual/sm-house' + suffix + '.svg', 'utf8');
      const body = house.replace(/^.*?<svg[^>]*>/s, '').replace(/<\/svg>\s*$/, '');
      expect(sheet.includes(body), 'Rebuild landscape after village for sm-house' + suffix).toBe(true);
    }
  });

  it.each(['village', 'city'] as const)('places the starter in a %s without altering geometry', engine => {
    const city = engine === 'city';
    const input = { name: 'Beacon', biome: 'temperate', population: city ? 3000 : 300,
      port: false, citadel: city, walls: false, plaza: true, temple: true, shanty: false,
      capital: city, roadBearings: [18, 142, 267] };
    const options = { engine, seed: 42, farmland: true };
    const before = generateSettlement(input, options);
    const after = generateSettlement(input, { ...options, skin: createSkin(starter) });
    expect(after.geojson).toEqual(before.geojson);
    expect(after.svg).toContain(city ? 'verdigris-row' : 'verdigris-cottage');
    expect(after.svg).toContain(city ? 'href="#glyph-sm-city-row-house-a"' : 'href="#glyph-sm-house-tiled"');
  });
});
