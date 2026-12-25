import { describe, expect, it } from 'vitest';
import {
  ARTWORK_GLYPHS, ARTWORK_MANIFEST, BIOMES, SPECIAL_BURG_GROUPS, encodeBurgParam,
  parseSettlementUrl, planSettlement, planStreetSettlement, type AzgaarBurgInput, type SpecialBurgGroup,
} from '../src/index.js';
import { pointInPolygon } from '../src/geom/point-in-polygon.js';
import { overlapsWater } from '../src/generator/city-frontage.js';
import { Point } from '../src/types/point.js';
import { Polygon } from '../src/geom/polygon.js';

const burg = (group?: string): AzgaarBurgInput => ({
  name: 'Gate', population: 95, group, biome: 'desert',
  citadel: group === 'fort', temple: group === 'monastery', plaza: group === 'caravanserai' || group === 'trading_post',
  port: false, walls: false, shanty: false, capital: false,
  roadBearings: [{ kind: 'main', route_id: 'via', bearing_deg: 60 }, 235],
});
const symbols: Record<SpecialBurgGroup, string> = {
  fort: 'sm-fort', monastery: 'sm-monastery', caravanserai: 'sm-caravanserai', trading_post: 'sm-trading-post',
};

describe('special burgs', () => {
  it.each(SPECIAL_BURG_GROUPS)('uses the %s group in both URL formats and the street planner', async group => {
    const input = burg(group);
    const i = await encodeBurgParam(input, 16);
    const flat = await parseSettlementUrl(new URLSearchParams({ group }));
    const packed = await parseSettlementUrl(new URLSearchParams({ group: 'other', i }));
    expect(flat.burg.group).toBe(group);
    expect(flat.random).toBe(false);
    expect(packed.burg).toEqual(input);
    const plan = planStreetSettlement({ ...packed.burg, rivers: [{
      widthM: 10, meander: false, centreline: [{ x: 85, y: -1300 }, { x: 40, y: 1300 }],
    }] }, { seed: packed.seedOverride });
    expect(plan.group).toBe(group);
    expect(plan.unassigned).toBe(0);
    const landmarks = plan.landmarks.filter(l => l.primary);
    expect(landmarks).toHaveLength(1);
    const main = landmarks[0];
    expect(main).toMatchObject({ kind: group, symbol: symbols[group] });
    const u = new Point(Math.cos(main.angle), Math.sin(main.angle));
    const corners = [[1,1],[-1,1],[-1,-1],[1,-1]].map(([x,y]) =>
      main.centre.add(u.scale(x * main.width / 2)).add(u.rotate90().scale(y * main.height / 2)));
    expect(corners.every(p => pointInPolygon(p, plan.blocks[main.block].polygon))).toBe(true);
    expect(overlapsWater(new Polygon(corners), plan.water)).toBe(false);
    for (const biome of BIOMES) {
      const id = main.symbol + (biome === 'temperate' ? '' : '--' + biome);
      expect(ARTWORK_MANIFEST[id].category).toBe('compound');
      expect(ARTWORK_GLYPHS[id].body).toContain('data-roof-sections');
      expect(ARTWORK_GLYPHS[id].sil).toContain('currentColor');
    }
  });

  it.each(SPECIAL_BURG_GROUPS)('links the %s artwork to the same footprint in SVG and GeoJSON', group => {
    const { model, svg, geojson } = planSettlement({ ...burg(group), roadBearings: [] }, { seed: 3, farmland: false });
    const dwellings = model.scene.layers.symbols.filter(s => s.id.startsWith('sm-hut') || s.id === 'sm-tent');
    expect(dwellings.length).toBeGreaterThan(0);
    expect(dwellings.every(s => s.id === (group === 'caravanserai' ? 'sm-tent' : 'sm-hut--desert'))).toBe(true);
    const glyph = symbols[group] + '--desert';
    const main = model.scene.layers.symbols.find(s => s.id === glyph)!;
    expect(svg).toContain(`href="#glyph-${glyph}`);
    expect(geojson.features.find(f => f.id === main.buildingId)?.properties).toMatchObject({ layer: 'building', kind: group });
    expect(model.residents.unassigned).toBe(0);
    expect(model.scene.layers.roads.some(r => r.id === 'access:' + main.buildingId)).toBe(true);
  });

  it.each(SPECIAL_BURG_GROUPS)('reserves a civic site for %s with an explicit city layout', group => {
    const { model } = planSettlement(burg(group), { engine: 'city', seed: 3, farmland: false });
    expect(model.scene.layers.buildings.filter(b => b.kind === group)).toHaveLength(1);
    expect(model.residents.unassigned).toBe(0);
  });

  it('fits a crowded crossroads without losing the only resident', () => {
    for (const group of SPECIAL_BURG_GROUPS) {
      const input = { ...burg(group), population: 1, roadBearings: [15,80,140,190,230,335] };
      const plan = planStreetSettlement(input, { seed: 239 });
      expect(plan.landmarks.filter(s => s.primary)).toHaveLength(1);
      expect(plan.unassigned).toBe(0);
    }
  });

  it('keeps ordinary and custom groups on the existing path, even with citadel enabled', () => {
    const input = { ...burg(), citadel: true };
    const plan = planStreetSettlement(input, { seed: 7 });
    expect(planStreetSettlement({ ...input, group: 'outpost' }, { seed: 7 })).toEqual(plan);
    expect(plan.landmarks.some(s => s.primary)).toBe(false);
  });
});
