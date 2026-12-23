import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createSettlementModel, decodeBurgParam, type AzgaarBurgInput } from '../src/index.js';
import { resolveDevelopment } from '../src/settlement/development.js';
import { estimateHousing } from '../src/settlement/layouts.js';
import { reachableDryGround } from '../src/settlement/countryside-access.js';
import { Point } from '../src/types/point.js';

it('connects Telumbosto’s populated banks with real road crossings', async () => {
  const payload = readFileSync(new URL('./fixtures/telumbosto.txt', import.meta.url), 'utf8').trim();
  const { burg, seed } = await decodeBurgParam(payload);
  const model = createSettlementModel(burg, { seed });
  expect(model.residents.assigned).toBe(burg.population);
  expect(model.degradedFlags).toEqual([]);
  const { min_x: x, min_y: y, max_x: X, max_y: Y } = model.scene.bounds;
  const frame = [new Point(x, y), new Point(x, Y), new Point(X, Y), new Point(X, y)];
  const { roads, bridges, water } = model.scene.layers;
  const rings = water.rings.map(r => r.map(p => new Point(p.x, p.y)));
  const origin = new Point(0, 0);
  const mainland = reachableDryGround(frame, rings, origin, []);
  const connected = reachableDryGround(frame, rings, origin, roads, bridges);
  const homes = model.buildings.filter(b => b.residents > 0)
    .map(b => new Point(b.footprint[0].x, b.footprint[0].y));
  expect(homes.some(p => !mainland(p))).toBe(true);
  expect(homes.every(connected)).toBe(true);
}, 30000);

it('reserves extra land when mixed suburban demand exceeds the mesh ceiling', async () => {
  const payload = readFileSync(new URL('./fixtures/osto-larcamo.txt', import.meta.url), 'utf8').trim();
  const { burg } = await decodeBurgParam(payload);
  const estimate = (population: number) => estimateHousing({ ...burg, population },
    resolveDevelopment(population, true, { preset: 'city' }));
  expect(estimate(115490).land).toBe(1);
  const larger = estimate(195414), largest = estimate(259984);
  expect(larger.land).toBeGreaterThan(1);
  expect(largest.land).toBeGreaterThan(larger.land);
  expect(largest.core).toBe(larger.core);
  expect(largest.fringeHomes).toBe((259984 - 10000) / 4);
});

// Original FMG exports from the Five Fords save. Keep the survey, approaches
// and seed together, since changing any one can hide an enclosure failure.
it.each([
  { fixture: 'osto-larcamo', layouts: 1, core: 10000 },
  { fixture: 'donnelfield', layouts: 2, core: 864 },
  { fixture: 'liuwinsfurds', layouts: 1, core: 7728 },
])('fits $fixture without losing the wall or inflating the suburbs', async ({ fixture, layouts, core }) => {
  const payload = readFileSync(new URL(`./fixtures/${fixture}.txt`, import.meta.url), 'utf8').trim();
  const { burg, seed } = await decodeBurgParam(payload);
  const stages: string[] = [];
  const model = createSettlementModel(burg, { seed, onStageTiming: t => stages.push(t.stage) });
  expect(model.degradedFlags).toEqual([]);
  expect(model.residents).toMatchObject({ assigned: burg.population, unassigned: 0, insideWalls: { assigned: core } });
  expect(model.residents.capacity).toBeLessThan(burg.population * 1.3);
  for (const stage of ['layout', 'plots']) {
    expect(stages.filter(s => s === stage).length).toBeLessThanOrEqual(layouts);
  }
  if (burg.port) {
    expect(model.scene.layers.harbours).toHaveLength(1);
    expect(model.waterContextResult?.issues.map(issue => issue.code)).not.toContain('water-harbour-unavailable');
  }
}, 30000);

it('releases an automatic quota after wall fallback but reports an explicit shortfall', () => {
  // Below the wall minimum even if the caller deliberately selects city planning.
  const input: AzgaarBurgInput = { name: 'Test', population: 120, biome: 'temperate', roadBearings: [20, 145, 270],
    walls: true, plaza: true, temple: true, port: false, citadel: false, shanty: false, capital: false };
  for (const corePopulation of [undefined, 96]) {
    const stages: string[] = [];
    const model = createSettlementModel(input, { seed: 2, farmland: false,
      development: { preset: 'city', corePopulation }, onStageTiming: t => stages.push(t.stage) });
    expect(model.degradedFlags).toContain('walls');
    expect(model.development.corePopulation).toBe(corePopulation ?? null);
    expect(model.residents.unassigned).toBe(corePopulation ?? 0);
    expect(model.residents.outsideWalls.assigned).toBe(input.population - (corePopulation ?? 0));
    expect(stages.filter(s => s === 'layout')).toHaveLength(1);
  }
});
