import { describe, expect, it } from 'vitest';
import { resolveWallType } from '../src/input/wall-type.js';
import { createSettlementModel } from '../src/settlement/generate.js';
import { exportSettlement } from '../src/settlement/output.js';
import { planStreets } from '../src/settlement/street-plan.js';
import { templateSite } from '../src/settlement/template-site.js';
import { parseSettlementUrl } from '../src/url/params.js';

const burg = {
  name: 'Aldford', population: 90, port: false, citadel: false, walls: true, plaza: true,
  temple: false, shanty: false, capital: false, biome: 'temperate', roadBearings: [326, 109],
};
const seed = 777353;

describe('wall materials', () => {
  it('uses the village ceiling and normalises FMG deserts', () => {
    expect(resolveWallType(1000)).toBe('palisade');
    expect(resolveWallType(1000, 'Hot Desert')).toBe('rubble');
    expect(resolveWallType(1001, 'desert')).toBe('curtain');
    expect(resolveWallType(2000, 'desert', 'palisade')).toBe('palisade');
    expect(resolveWallType(90, 'temperate', 'curtain')).toBe('curtain');
  });

  it('changes material without moving walls or enabling them', () => {
    const plan = planStreets(templateSite(burg, seed), seed, burg);
    expect(plan.wallType).toBe('palisade');
    expect(plan.walls.length).toBeGreaterThan(0);
    const stone = { ...burg, wallType: 'rubble' as const };
    const changed = planStreets(templateSite(stone, seed), seed, stone);
    expect(changed.wallType).toBe('rubble');
    expect(changed.walls).toEqual(plan.walls);
    const open = { ...stone, walls: false };
    expect(planStreets(templateSite(open, seed), seed, open).walls).toHaveLength(0);
  });

  it('carries an explicit material into the physical model and GeoJSON', () => {
    const model = createSettlementModel({ ...burg, wallType: 'rubble' }, { seed });
    expect(model.scene.layers.walls[0].material).toBe('rubble');
    const features = exportSettlement(model).features.filter(f => f.properties.layer === 'wall');
    expect(features.length).toBeGreaterThan(0);
    expect(features.every(f => f.properties.material === 'rubble')).toBe(true);
  });

  it('accepts only known materials in flat URLs', async () => {
    const read = async (value: string) =>
      (await parseSettlementUrl(new URLSearchParams('walls=1&wallType=' + value))).burg.wallType;
    expect(await read('palisade')).toBe('palisade');
    expect(await read('invalid')).toBeUndefined();
  });
});
