import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createSettlementModel, decodeBurgParam } from '../src/index.js';
import { resolveDevelopment } from '../src/settlement/development.js';
import { estimateHousing } from '../src/settlement/layouts.js';

const payload = readFileSync(new URL('./fixtures/five-fords.txt', import.meta.url), 'utf8').trim();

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
  expect(estimate(burg.population, false).land).toBe(1);
  expect(estimate(burg.population, true, burg.waterfront, 1).outer).toBeLessThanOrEqual(2 * 7443 / 4.5);
});
