import { expect, it } from 'vitest';
import { createSettlementModel, type AzgaarBurgInput } from '../src/index.js';
import { inferWaterfront } from '../src/input/waterfront.js';
import { resolveDevelopment } from '../src/settlement/development.js';

it('tries the other bank when a confluence leaves too little land for a village', () => {
  // Reduced Niermarde survey. The first choice is a narrow spit upstream of
  // the junction. Centimetre rounding puts the two stations 1 cm apart.
  const river = (id: string, widthM: number, stations: number[][]) => ({
    id, widthM, widthSource: 'fmg-local-width-model' as const, meander: false,
    courseSource: 'fmg-catmull-rom-0.1' as const,
    centreline: stations.map(([x, y]) => ({ x, y })), widthsM: stations.map(s => s[2]),
  });
  const input: AzgaarBurgInput = {
    name: 'Niermarde', population: 949, port: false, citadel: false, walls: false, plaza: true,
    temple: false, shanty: false, capital: false, biome: 'Temperate rainforest',
    roadBearings: [
      { bearing_deg: 37.723005812535064, route_id: '1316', kind: 'trail', group: 'trails', through: true, relief: 'ascent', followsRiver: true },
      { bearing_deg: 159.82934658814895, route_id: '1316', kind: 'trail', group: 'trails', through: true, relief: 'descent', followsRiver: false },
    ],
    waterfront: { riverId: '30' },
    waterContext: { version: 1, status: 'measured', coordinateSpace: 'burg-local-metres',
      surveyRadiusM: 6000, geometryErrorM: .5, bodies: [] },
    rivers: [
      river('30', 15.76, [[968.74, 56.19, 14.994062], [933.35, 200.49, 15.447091],
        [907.09, 309.45, 15.90012], [885.14, 402.33, 16.806177]]),
      river('79', 25.81, [[752.87, 7.92, 25.980573], [796.08, 140.11, 26.085132],
        [840.16, 271.61, 26.189691], [885.14, 402.34, 26.294251], [907.77, 468.61, 26.341215],
        [929.77, 535.76, 26.388179], [951.17, 603.75, 26.435143]]),
    ],
  };
  const seed = 1384523527;
  const first = inferWaterfront(input, resolveDevelopment(input.population, false, { preset: 'village' }), seed);
  const attempts: number[] = [];
  const model = createSettlementModel(input, { seed, onStageTiming: t => {
    if (t.stage === 'layout') attempts.push(t.attempt!);
  } });
  expect(model.residents.assigned).toBe(input.population);
  expect(attempts).toEqual([0, 1]);
  const final = model.waterContextResult!.adjustments![0];
  expect(final.sourceId).toBe('30');
  expect(final.offsetM.x).toBeLessThan(first.adjustments[0].offsetM.x - 50);
}, 30000);
