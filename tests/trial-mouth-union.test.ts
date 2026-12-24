import { afterEach, expect, it, vi } from 'vitest';
import type { AzgaarBurgInput } from '../src/input/azgaar-input.js';
import { flareRiverMouth, prepareShore } from '../src/input/river-frontage.js';
import { WaterContextError } from '../src/input/water-context.js';
import { riverPolygons } from '../src/village/rivers.js';
import * as boundary from '../src/village/water-boundary.js';

const channel = { widthM: 40, meander: false, centreline: [{ x: 1000, y: -1200 }, { x: 1000, y: 1500 }] };
const coast = Array.from({ length: 1001 }, (_, i) => {
  const dx = (i - 500.5) * 10;
  return { x: 1000 + dx, y: 65 - Math.min(400, Math.abs(dx)) ** 2 * .001 };
});
const rectangle = (left: number, top: number, right: number, bottom: number) => [
  { x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom },
];
// Four wet pieces enclose a dry island near the mouth. A separate pond
// lies outside the trial square and must remain in the final survey.
const shore = prepareShore([
  [...coast, { x: 6000, y: 100 }, { x: -4000, y: 100 }],
  rectangle(-4000, 100, 1120, 160), rectangle(1150, 100, 6000, 160),
  rectangle(-4000, 160, 6000, 2000), rectangle(7000, 0, 7200, 200),
]);
function banks(trialRadius?: number) {
  const { river, flared } = flareRiverMouth(channel, shore, 8, trialRadius);
  expect(flared).toBe(true);
  return riverPolygons({ rivers: [river] } as AzgaarBurgInput, 1);
}

afterEach(() => vi.restoreAllMocks());

it('keeps the island and both rounded banks while shortening only the trial union', () => {
  const clip = vi.spyOn(boundary, 'clipWater');
  const trial = banks(65), survey = banks();
  expect(survey).toHaveLength(3);
  expect(trial).toEqual(survey);
  const [probe, full] = clip.mock.calls;
  expect(probe[1][0][0].length).toBeLessThan(100);
  expect(full[1][0][0]).toHaveLength(coast.length + 2);
  expect(full[1]).toHaveLength(probe[1].length + 1);
  for (const result of clip.mock.results) {
    expect(result.value.some(polygon => polygon.length === 2)).toBe(true);
  }
});

it('retries a failed shortened union with every original polygon in trial mode', () => {
  const full = banks();
  const clip = vi.spyOn(boundary, 'clipWater').mockImplementationOnce(() => {
    throw new WaterContextError('water-context-invalid', 'Degenerate shortcut');
  });
  expect(banks(65)).toEqual(full);
  expect(clip.mock.calls.map(([, , mode]) => mode)).toEqual(['trial', 'trial']);
  expect(clip.mock.calls[1][1][0][0]).toHaveLength(coast.length + 2);
});
