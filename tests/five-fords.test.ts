import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createSettlementModel, decodeBurgParam } from '../src/index.js';
import { resolveDevelopment } from '../src/settlement/development.js';
import { estimateHousing } from '../src/settlement/layouts.js';

const payload = readFileSync(new URL('./fixtures/five-fords.txt', import.meta.url), 'utf8').trim();

it('bounds Oobly’s suburbs by land demand before subdividing the large fringe cells', async () => {
  const { burg, seed } = await decodeBurgParam(payload);
  const input = { ...burg, name: 'oobly', population: 134000 };
  const stages: string[] = [];
  const model = createSettlementModel(input, { seed, onStageTiming: t => stages.push(t.stage) });
  expect(model.residents).toMatchObject({ assigned: 134000, unassigned: 0,
    insideWalls: { assigned: 10000 }, outsideWalls: { assigned: 124000 } });
  // Previously 213,245 places and 45,945 rendered buildings. Check both
  // quantities so a change to occupancy alone cannot mask extra rendering.
  expect(model.residents.capacity).toBeLessThan(input.population * 1.1);
  expect(model.scene.layers.buildings.length).toBeLessThan(32000);
  // Rejected fringe cells must not reappear as huge farm districts that
  // stretch the framing of the compact city out to distant farmhouses.
  expect(model.districts.filter(d => d.settlementRole === 'rural')
    .every(d => d.areaM2! < 10000)).toBe(true);
  expect(model.buildings.every(b => b.residents <= b.capacity && b.capacity >= 4 && b.capacity <= 8)).toBe(true);
  expect(model.scene.layers.fields).toHaveLength(0);
  // Two gate crossings and a link between the outer districts.
  expect(model.scene.layers.bridges).toHaveLength(3);
  expect(model.scene.layers.harbours?.[0]?.kind).toBe('protected');
  expect(model.degradedFlags).toEqual([]);
  expect(stages.filter(s => s === 'layout')).toHaveLength(1);
  expect(stages.filter(s => s === 'plots')).toHaveLength(1);
});

it('sizes a second pass from the measured suburb yield without expanding both budgets', async () => {
  const { burg, seed } = await decodeBurgParam(payload);
  const stages: string[] = [];
  const model = createSettlementModel({ ...burg, population: 50000 }, { seed, onStageTiming: t => stages.push(t.stage) });
  expect(model.residents).toMatchObject({ assigned: 50000, unassigned: 0, insideWalls: { assigned: 10000 } });
  expect(model.residents.capacity).toBeLessThan(55000);
  expect(stages.filter(s => s === 'layout').length).toBeLessThanOrEqual(2);
});

it('keeps the viable walled core when only the constrained outskirts need more land', async () => {
  const { burg } = await decodeBurgParam(payload);
  const stages: string[] = [];
  const model = createSettlementModel({ ...burg, population: 134000 }, { seed: 1, onStageTiming: t => stages.push(t.stage) });
  expect(model.degradedFlags).not.toContain('walls');
  expect(model.residents).toMatchObject({ unassigned: 0, insideWalls: { assigned: 10000 }, outsideWalls: { assigned: 124000 } });
  expect(model.residents.capacity).toBeLessThan(134000 * 1.1);
  expect(stages.filter(s => s === 'layout')).toHaveLength(2);
});

it('plans the Five Fords harbour, crossings and housing in one detailed pass', async () => {
  const { burg, seed } = await decodeBurgParam(payload);
  const before = JSON.stringify(burg);
  const stages: string[] = [];
  const model = createSettlementModel(burg, { seed, onStageTiming: t => stages.push(t.stage) });
  expect(model.seed).toBe(306789843);
  expect(model.residents).toMatchObject({ assigned: 17443, unassigned: 0,
    insideWalls: { assigned: 10000 }, outsideWalls: { assigned: 7443 } });
  expect(model.buildings).toHaveLength(3613);
  expect(model.scene.layers.harbours?.[0]?.kind).toBe('protected');
  expect(model.scene.layers.bridges).toHaveLength(3);
  expect(model.degradedFlags).toEqual([]);
  expect(model.waterContextResult?.adjustments).toContainEqual(expect.objectContaining({ kind: 'river', sourceId: '747' }));
  expect(JSON.stringify(burg)).toBe(before);
  // Count work instead of asserting a hardware-dependent wall time.
  for (const stage of ['layout', 'neighbourhoods', 'plots', 'glyphs']) {
    expect(stages.filter(s => s === stage), stage).toHaveLength(1);
  }
});

it('reserves additional sites for constrained bank suburbs only, without changing occupancy', async () => {
  const { burg } = await decodeBurgParam(payload);
  const estimate = (population: number, walls = true, waterfront = burg.waterfront, edgeOccupancy = 4) => {
    const profile = resolveDevelopment(population, walls, { preset: 'city', edgeOccupancy });
    return estimateHousing({ ...burg, population, walls, waterfront }, profile);
  };
  const mixed = estimate(burg.population, true, { shoreKind: 'ocean' });
  const bank = estimate(burg.population);
  expect(bank.core).toBe(mixed.core);
  expect(bank.outer).toBeGreaterThan(mixed.outer);
  expect(bank.land).toBeGreaterThan(mixed.land);
  expect(estimate(10000).land).toBe(1);
  expect(estimate(115490).land).toBe(1);
  expect(estimate(115490).fringeHomes).toBe((115490 - 10000) / 4);
  expect(estimate(115490, true, burg.waterfront, 2).fringeHomes).toBe((115490 - 10000) / 2);
  expect(estimate(115490, false).fringeHomes).toBeUndefined();
  const rural = resolveDevelopment(50000, true, { preset: 'city', ruralPopulation: 5000 });
  expect(estimateHousing({ ...burg, population: 45000 }, rural).fringeHomes).toBeUndefined();
  expect(estimate(burg.population, false).land).toBe(1);
  expect(estimate(burg.population, true, burg.waterfront, 1).outer).toBeLessThanOrEqual(2 * 7443 / 4.5);
});
