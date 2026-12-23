import { expect, it } from 'vitest';
import { pointInPolygon } from '../src/geom/point-in-polygon.js';
import type { AzgaarBurgInput } from '../src/input/azgaar-input.js';
import { Point } from '../src/types/point.js';
import { riverPolygons, shapeRiverJunctions } from '../src/village/rivers.js';
import { prepareWaterBoundary, waterBoundarySegments, waterFillPolygons } from '../src/village/water-boundary.js';
import { closestPointOnSegment } from '../src/village/geometry.js';

const joins = [{ tributary: 0, parent: 1 }];
// Terminal stations of the Cherryrun and the receiving bend of the Hawkwater
// in the Five Fords survey for Bridgeton. Both tips originally protruded.
function bridgeton(): AzgaarBurgInput {
  return { name: 'Bridgeton', population: 1000, rivers: [
    { id: '2018', widthM: 22.84, meander: false,
      centreline: [{ x: 85.61, y: -61.51 }, { x: 22.31, y: -15.83 }, { x: 0, y: 0 }],
      widthsM: [21.653823, 22.246565, 22.839307] },
    { id: '2036', widthM: 18.21, meander: false,
      centreline: [{ x: 40.46, y: -38.85 }, { x: 20.36, y: -19.23 }, { x: 0, y: 0 },
        { x: -20.4, y: 18.65 }, { x: -41.13, y: 37.03 }],
      widthsM: [18.117102, 18.161368, 18.205634, 18.239222, 18.272809] },
  ] } as AzgaarBurgInput;
}

it('submerges the entire terminal seam in the receiving channel and the dissolved water outline', () => {
  const input = bridgeton(), source = JSON.stringify(input);
  const [before, parent] = riverPolygons(input, 0);
  expect(pointInPolygon(before[2], parent)).toBe(false);
  expect(pointInPolygon(before[3], parent)).toBe(false);
  shapeRiverJunctions(input, joins, 0);
  const water = riverPolygons(input, 0), [channel] = water;
  expect(JSON.stringify(input)).toBe(source);
  expect(water[1]).toEqual(parent);
  expect(channel[0]).toEqual(before[0]);
  expect(channel.at(-1)).toEqual(before.at(-1));
  expect(channel.length).toBeGreaterThan(before.length);
  expect(riverPolygons(input, 0, new Set([0]))).toEqual([channel]);

  prepareWaterBoundary(water, Infinity);
  expect(waterFillPolygons(water)).toHaveLength(1);
  const a = channel[channel.length / 2 - 1], b = channel[channel.length / 2];
  for (let i = 0; i <= 20; i++) {
    const p = a.add(b.subtract(a).scale(i / 20));
    expect(pointInPolygon(p, parent)).toBe(true);
    expect(waterBoundarySegments(water).every(([u, v]) =>
      Point.distance(p, closestPointOnSegment(p, u, v)) > .01)).toBe(true);
  }
});

it('leaves unrelated cuts, disconnected channels and already submerged ends alone', () => {
  for (const mode of ['unconfirmed', 'separated', 'covered']) {
    const input = bridgeton();
    const parent = input.rivers![1];
    if (mode === 'separated') parent.centreline.forEach(p => { p.x += 200; });
    if (mode === 'covered') parent.widthsM!.fill(60);
    const before = riverPolygons(input, 0);
    shapeRiverJunctions(input, mode === 'unconfirmed' ? [] : joins, 0);
    expect(riverPolygons(input, 0)).toEqual(before);
  }
});

function sharedEnds(y: number): AzgaarBurgInput {
  return { name: 'Shared bend', population: 500, rivers: [
    { id: 'A', widthM: 20, meander: false, centreline: [{ x: -200, y }, { x: 0, y }] },
    { id: 'B', widthM: 32, meander: false, centreline: [{ x: 200, y: y + 60 }, { x: 0, y }] },
  ] } as AzgaarBurgInput;
}

it('rounds two opposing terminal banks into a single wet bend at the narrower width', () => {
  const input = sharedEnds(200);
  shapeRiverJunctions(input, [], 1, [[0, 1]]);
  const water = riverPolygons(input, 1);
  prepareWaterBoundary(water, Infinity);
  expect(waterFillPolygons(water)).toHaveLength(1);
  const end = new Point(0, 200);
  for (const ring of water) {
    expect(pointInPolygon(end, ring)).toBe(true);
    expect(ring.filter(p => Math.abs(Point.distance(p, end) - 10) < .001).length).toBeGreaterThan(20);
  }
  expect(waterBoundarySegments(water).every(([a, b]) =>
    Point.distance(end, closestPointOnSegment(end, a, b)) > 9.9)).toBe(true);
});

it('keeps the centre dry and avoids new contact with a nearby shore', () => {
  const input = sharedEnds(25);
  input.rivers![1].centreline[0] = { x: 0, y: 200 };
  input.coastlineGeometry = [[{ x: 5, y: 20 }, { x: 5, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 20 }]];
  const clearance = (water: Point[][]) => Math.min(...waterBoundarySegments(water).map(([p, q]) =>
    closestPointOnSegment(new Point(), p, q).length));
  const original = riverPolygons(input, 1);
  shapeRiverJunctions(input, [], 1, [[0, 1]]);
  const rounded = riverPolygons(input, 1);
  expect(rounded).not.toEqual(original);
  expect(clearance(rounded)).toBeGreaterThanOrEqual(clearance(original) - 1e-6);
  expect(rounded.every(r => !pointInPolygon(new Point(), r))).toBe(true);
  expect(rounded.every(r => !pointInPolygon(new Point(5, 20), r))).toBe(true);
});
