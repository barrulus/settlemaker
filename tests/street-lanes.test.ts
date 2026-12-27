import { describe, it, expect } from 'vitest';
import { Point } from '../src/types/point.js';
import { createWaterIndex } from '../src/generator/water-index.js';
import { sharedLanes, joinLanes } from '../src/settlement/street-lanes.js';
import { streetLots } from '../src/settlement/street-lots.js';

const box = (x: number, y: number, w: number, h: number) => [
  new Point(x, y),
  new Point(x + w, y),
  new Point(x + w, y + h),
  new Point(x, y + h),
];
describe('street frontages', () => {
  it('does not draw around the outer edge, a solitary garden or a corner contact', () => {
    const a = box(0, 0, 40, 16);
    expect(sharedLanes([a])).toEqual([]);
    expect(sharedLanes([a, box(40, 16, 8, 8)])).toEqual([]);
    expect(sharedLanes([a, box(5, 16, 15, 10), box(22, 16, 7, 7)])).toEqual([5, 16, 20, 16, 22, 16, 29, 16]);
  });
  it('retains only the section where two staggered sides meet', () => {
    expect(sharedLanes([box(0, 0, 12, 30), box(12, -10, 10, 20)])).toEqual([12, 0, 12, 10]);
  });
  it('faces houses onto the occupied part of the street and leaves the back open', () => {
    const lots = streetLots(
      box(0, 0, 50, 30),
      11,
      0.2,
      20,
      false,
      [10, -1.45, 20, -1.45, 20, -1.45, 30, -1.45],
    );
    expect(lots.length).toBeGreaterThan(8);
    for (let i = 0; i < lots.length; i += 8) {
      expect(lots[i]).toBeGreaterThanOrEqual(10);
      expect(lots[i + 2]).toBeLessThanOrEqual(30);
      expect(lots[i + 1]).toBeLessThan(2);
    }
  });
});

describe('lane ends beside a main road', () => {
  const a = new Point(-25, 0),
    b = new Point(25, 0);
  const roads = [{ a, b, course: [a, new Point(0, 2), b] }];
  const lane = Float32Array.from([2, 0, 40, 0, 18]);
  const dry = createWaterIndex([]);
  it('uses the bent centreline and leaves the back of the plot open', () => {
    expect([...joinLanes(lane, roads, [], [], dry)]).toEqual([...lane, 2, 0, 18, 0, 2]);
  });
  it('can reach a junction when a corner plot blocks the closest projection', () => {
    const corner = new Point(4, 0);
    const side = [{ a, b: corner, course: [a, corner] }];
    const short = Float32Array.of(2, 0, 25, 0, 5);
    const plot = { polygon: box(-2, 0, 2.1, 2) };
    expect([...joinLanes(short, side, [plot], [], dry)]).toEqual([...short, 2, 0, 5, 4, 0]);
  });
  it('continues at an angle when the perpendicular would cross the last garden', () => {
    const input = Float32Array.of(2, -5, 20, 0, 10);
    const lot = { polygon: box(-3, 2, 3.5, 3) };
    const street = [{ a, b, course: [a, b] }];
    expect([...joinLanes(input, street, [lot], [], dry)]).toEqual([...input, 2, 0, 10, 5, 0]);
    const wall = [{ a: new Point(1, 4), b: new Point(7, 4) }];
    expect(joinLanes(input, street, [lot], wall, dry)).toBe(input);
  });
  it('respects gardens, walls, banks, bridge decks and existing junctions', () => {
    const lot = box(-3, 8, 6, 4);
    expect(joinLanes(lane, roads, [{ polygon: lot }], [], dry)).toBe(lane);
    expect(joinLanes(lane, roads, [], [{ a: lot[0], b: lot[1] }], dry)).toBe(lane);
    expect(joinLanes(lane, roads, [], [], createWaterIndex([lot]))).toBe(lane);
    expect(joinLanes(lane, [{ a, b, course: [a, b], bridge: [a, b] }], [], [], dry)).toBe(lane);
    const joined = Float32Array.from([...lane, 2, 0, 18, 45, 18]);
    expect(joinLanes(joined, roads, [], [], dry)).toBe(joined);
  });
});

describe('gaps between local lanes', () => {
  const dry = createWaterIndex([]);
  const approach = Float32Array.of(3, -1, -55, 0, -15, 0, 0);
  const pair = (gap: number) => Float32Array.of(...approach, 2, 0, gap, 0, 65);
  it('connects a short break once without a main road and never loops back onto itself', () => {
    const lanes = pair(5);
    expect([...joinLanes(lanes, [], [], [], dry)]).toEqual([...lanes, 2, 0, 5, 0, 0]);
    const bent = Float32Array.of(3, 0, 0, 15, 0, 0, 3);
    expect(joinLanes(bent, [], [], [], dry)).toBe(bent);
  });
  it('requires development on both sides of a longer gap', () => {
    const lanes = pair(25);
    const left = { polygon: box(-10, -5, 8, 40) },
      right = { polygon: box(2, -5, 8, 40) };
    expect(joinLanes(lanes, [], [left], [], dry)).toBe(lanes);
    expect([...joinLanes(lanes, [], [left, right], [], dry)]).toEqual([...lanes, 2, 0, 25, 0, 0]);
  });
  it('leaves a real obstruction between loose ends intact', () => {
    const lanes = pair(6);
    const lot = box(-5, 2, 10, 2);
    expect(joinLanes(lanes, [], [{ polygon: lot }], [], dry)).toBe(lanes);
    expect(joinLanes(lanes, [], [], [{ a: lot[0], b: lot[1] }], dry)).toBe(lanes);
    expect(joinLanes(lanes, [], [], [], createWaterIndex([lot]))).toBe(lanes);
  });
});

describe('loose ends beside a through lane', () => {
  const dry = createWaterIndex([]);
  const cross = [2, -18, 0, 18, 0];
  it('trims a short overshoot to the crossing without altering the source buffer', () => {
    const input = Float32Array.of(...cross, 2, 0, -15, 0, 2);
    const result = joinLanes(input, [], [], [], dry);
    expect([...result]).toEqual([...cross, 2, 0, -15, 0, 0]);
    expect(input.at(-1)).toBe(2);
  });
  it('joins a short gap to the middle of a through lane, but respects walls', () => {
    const input = Float32Array.of(...cross, 2, 0, -20, 0, -4);
    expect([...joinLanes(input, [], [], [], dry)]).toEqual([...input, 2, 0, -4, 0, 0]);
    const wall = [{ a: new Point(-10, -2), b: new Point(10, -2) }];
    expect(joinLanes(input, [], [], wall, dry)).toBe(input);
  });
  it('keeps the occupied stretch beyond a real crossroads', () => {
    const input = Float32Array.of(...cross, 2, 0, -15, 0, 12);
    expect(joinLanes(input, [], [], [], dry)).toBe(input);
  });
});
