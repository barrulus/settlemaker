import { expect, it } from 'vitest';
import generate, { planStreetSettlement, type AzgaarBurgInput } from '../src/index.js';

const burg: AzgaarBurgInput = {
  name: 'Orchard End', population: 500, roadBearings: [30, 200],
  walls: false, port: false, shanty: false, capital: false, plaza: true, temple: true, citadel: false,
};

it('uses the street planner by default and preserves occupied lots when farmland changes', () => {
  expect(generate).toBe(planStreetSettlement);
  const auto = generate(burg, { seed: 12 });
  const compact = generate(burg, { seed: 12, farmland: false });
  expect(auto.crops.length).toBeGreaterThan(0);
  expect(compact.crops).toEqual([]);
  expect(auto.blocks).toEqual(compact.blocks);
  expect(auto.capacity).toBe(auto.blocks.reduce((n, b, i) => n + auto.occupancies[i] * b.lots.length / 8, 0));
  expect(auto.unassigned).toBe(0);
});

it('honours explicit household size and reports demand accurately', () => {
  const map = generate(burg, { development: { preset: 'village', edgeOccupancy: 6 } });
  expect(map.capacity).toBe(map.buildings * 6);
  expect(map.unassigned).toBe(0);
  expect(() => generate(burg, { seed: NaN })).toThrow(/seed/);
});
