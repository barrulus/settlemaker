import { clipPolylineToRect } from '../src/village/geometry.js';
import { Point } from '../src/types/point.js';
import { describe, expect, it } from 'vitest';
import { createSettlementModel, createSettlementSession, encodeBurgParam, parseSettlementUrl } from '../src/index.js';

const burg = { name: 'Millbank', population: 1001, roadBearings: [20,145,270],
  walls: true, plaza: true, temple: false, port: false, citadel: false, shanty: false, capital: false };

describe('optional countryside', () => {
  it.each([[1000, 'city', true], [1001, 'village', false]] as const)(
    'uses total population %i even with an explicit %s layout', (population, engine, enabled) => {
      const input = { ...burg, population, engine };
      const auto = createSettlementModel(input, { seed: 2 });
      expect(auto.scene.layers.fields.length > 0).toBe(enabled);
      const override = createSettlementModel(input, { seed: 2, farmland: !enabled });
      expect(override.scene.layers.fields.length > 0).toBe(!enabled);
      expect(override.buildings).toEqual(auto.buildings);
      expect(override.scene.layers.greens).toEqual(auto.scene.layers.greens);
      expect(override.scene.layers.walls).toEqual(auto.scene.layers.walls);
    });

  it('omits fields at every zoom and keeps the rural allocation and geography', () => {
    const input = { ...burg, population: 2000, coastlineGeometry: [[
      {x:500,y:-10000},{x:10000,y:-10000},{x:10000,y:10000},{x:500,y:10000},
    ]] };
    const options = { seed: 7, development: { preset: 'city' as const, corePopulation: 1000, ruralPopulation: 400 } };
    const compact = createSettlementSession(input, options);
    const full = createSettlementSession(input, { ...options, farmland: true });
    expect(compact.metadata.residents.rural?.assigned).toBe(400);
    expect(compact.metadata.residents).toEqual(full.metadata.residents);
    const a = compact.scene.layers, b = full.scene.layers;
    expect(a.buildings).toEqual(b.buildings);
    expect(a.water).toEqual(b.water);
    expect(a.symbols).toEqual(b.symbols);
    // Both through roads and approaches end at the edges of the selected frame.
    const { min_x: minX, min_y: minY, max_x: maxX, max_y: maxY } = compact.scene.bounds;
    expect(maxX - minX).toBeLessThan(full.scene.bounds.max_x - full.scene.bounds.min_x);
    const clipped = b.roads.map(road => ({
      ...road,
      path: clipPolylineToRect(road.path.map(p => new Point(p.x, p.y)), { minX, minY, maxX, maxY }),
    })).filter(road => road.path.length > 1);
    expect(a.roads).toEqual(clipped);
    expect(a.vegetation.length).toBeGreaterThan(0);
    expect(a.vegetation.length).toBeLessThan(b.vegetation.length);
    expect(a.fields).toEqual([]);
    expect(compact.exportGeoJson().features.some(f => f.properties?.layer === 'field')).toBe(false);
    expect(compact.renderView({width: 320})).not.toContain('data-field-glyph');
    expect(compact.renderFull()).not.toContain('id="fields"');
    expect(full.renderFull()).toContain('id="fields"');
    expect(compact.renderFull()).toBe(createSettlementSession(input, {...options, farmland: false}).renderFull());
  });

  it('reads a query override independently of the packed burg', async () => {
    const packed = await encodeBurgParam(burg, 17);
    expect(await parseSettlementUrl(new URLSearchParams({ i: packed, farmland: '1' })))
      .toMatchObject({ burg, seedOverride: 17, farmland: true });
    expect((await parseSettlementUrl(new URLSearchParams('pop=10&farmland=0'))).farmland).toBe(false);
    expect((await parseSettlementUrl(new URLSearchParams('pop=10'))).farmland).toBeUndefined();
    await expect(parseSettlementUrl(new URLSearchParams('pop=1001&farmland=no'))).rejects.toMatchObject({reason: 'farmland'});
  });
});
