import { expect, it } from 'vitest';
import { pointInPolygon } from '../src/geom/point-in-polygon.js';
import type { AzgaarBurgInput } from '../src/input/azgaar-input.js';
import { flareRiverMouth, floodsCentre, prepareShore } from '../src/input/river-frontage.js';
import { Point } from '../src/types/point.js';
import { riverPolygons, shapeRiverJunctions } from '../src/village/rivers.js';

function coast(x: number) {
  const curve = Array.from({ length: 81 }, (_, i) => {
    const dx = (i - 40.5) * 10;
    return { x: x + dx, y: 65 - dx ** 2 * .001 };
  });
  return [...curve, { x: x + 400, y: 2000 }, { x: x - 400, y: 2000 }];
}

function mouth(x: number) {
  const channel = { widthM: 40, meander: false, centreline: [{ x, y: -1200 }, { x, y: 1500 }] };
  const shore = prepareShore([coast(x)]);
  return (trial: boolean) => {
    const { river, flared } = flareRiverMouth(channel, shore, 8, trial ? 65 : undefined);
    expect(flared).toBe(true);
    return riverPolygons({ rivers: [river] } as AzgaarBurgInput, 1);
  };
}

it('retains a rounded mouth that floods the trial disk despite a dry channel', () => {
  const banks = mouth(110), full = banks(false);
  expect(full).toHaveLength(3);
  expect(floodsCentre([full[0]], 65)).toBe(false);
  expect(floodsCentre(full, 65)).toBe(true);
  expect(banks(true)).toEqual(full);
});

it('retains even distant mouth patches for trial clipping', () => {
  const banks = mouth(1000), probe = banks(true), full = banks(false);
  expect(full).toHaveLength(3);
  expect(probe).toEqual(full);
  expect(floodsCentre(full, 65)).toBe(false);
});

it('preserves per-ring containment at shared, overlapping and retraced coast edges', () => {
  const rings = [coast(10), coast(100)];
  rings[0].splice(5, 0, { x: 100, y: 200 }, rings[0][4]);
  const shore = prepareShore(rings);
  for (const { x, y } of rings.flat()) for (const dx of [0, -1e-6, 1e-6]) {
    const p = new Point(x + dx, y);
    expect(shore.wet(p)).toBe(rings.some(r => pointInPolygon(p, r)));
  }
});

it('uses the newly narrowed receiving bank when processing a chain of joins', () => {
  const river = (widthM: number, y: number) => ({
    widthM, meander: false, centreline: [{ x: 0, y: -300 }, { x: 0, y }],
  });
  const survey = () => ({
    rivers: [river(20, -150), river(100, 0), river(20, 300), river(60, -5)],
  } as AzgaarBurgInput);
  const joins = [{ tributary: 0, parent: 1 }, { tributary: 1, parent: 2 }, { tributary: 3, parent: 1 }];
  const staged = survey(), combined = survey();
  const original = riverPolygons(combined, 1);
  for (const join of joins) shapeRiverJunctions(staged, [join], 1);
  shapeRiverJunctions(combined, joins, 1);
  const expected = riverPolygons(staged, 1);
  expect(expected[3]).not.toEqual(original[3]);
  expect(riverPolygons(combined, 1)).toEqual(expected);
});
