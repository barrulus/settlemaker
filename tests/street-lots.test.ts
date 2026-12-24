import { describe, expect, it } from 'vitest';
import { streetLots } from '../src/settlement/street-lots.js';
import { Point } from '../src/types/point.js';

const square = [new Point(), new Point(32, 0), new Point(32, 32), new Point(0, 32)];
const clipped = [new Point(-15, -5), new Point(9, -16), new Point(20, 3), new Point(13, 13), new Point(-12, 17)];

function houses(block: Point[], seed: number, open: number): Point[][] {
  const packed = streetLots(block, seed, open, Infinity);
  return Array.from({ length: packed.length / 8 }, (_, i) =>
    Array.from({ length: 4 }, (_, j) => new Point(packed[8 * i + 2 * j], packed[8 * i + 2 * j + 1])),
  );
}

function side(a: Point, b: Point, p: Point): number {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}

// Separating axis test for two positive-winding convex footprints.
function separatedByWall(a: Point[], b: Point[]): boolean {
  return a.some((p, i) => b.every(q => side(p, a[(i + 1) % a.length], q) < 0));
}

describe('street lots', () => {
  it('repeats a seed, varies neighbouring seeds and respects the house limit', () => {
    const lots = streetLots(clipped, 51, .3, 5);
    expect(lots).toHaveLength(40);
    expect(lots).toEqual(streetLots(clipped, 51, .3, 5));
    expect(lots).not.toEqual(streetLots(clipped, 52, .3, 5));
    expect(streetLots(square, 51, 0, 0)).toHaveLength(0);
  });

  it('builds rows around all four streets, leaving more garden space at the same house scale', () => {
    const meanArea = (row: Point[][]) => row.reduce((sum, [a, b, c]) => sum + side(a, b, c), 0) / row.length;
    const dense = houses(square, 13, 0);
    const open = houses(square, 13, 1);
    expect(dense.length).toBeGreaterThanOrEqual(10);
    expect(dense.length).toBeLessThanOrEqual(16);
    expect(open.length).toBeLessThan(dense.length);
    expect(meanArea(open) / meanArea(dense)).toBeGreaterThan(.85);
    for (const [i, a] of square.entries()) {
      const b = square[(i + 1) % square.length];
      expect(dense.some(([p, q]) => side(a, b, p) < 32 * .5 && side(a, b, q) < 32 * .5)).toBe(true);
    }
  });

  it('keeps full-sized, disjoint homes inside irregular blocks and sharp corners', () => {
    const triangle = [new Point(-20, 0), new Point(19, -13), new Point(11, 17)];
    for (const block of [clipped, triangle, [...square, square[0]]]) {
      for (let seed = 0; seed < 20; seed++) {
        const row = houses(block, seed, (seed % 5) / 4);
        expect(row.length).toBeGreaterThan(0);
        for (const [i, house] of row.entries()) {
          const [a, b, c] = house;
          expect(Point.distance(a, b)).toBeGreaterThanOrEqual(4.79);
          expect(Point.distance(b, c)).toBeGreaterThanOrEqual(6.69);
          expect(side(a, b, c)).toBeGreaterThan(32);
          expect(block.every((p, j) => house.every(q => side(p, block[(j + 1) % block.length], q) >= 0))).toBe(true);
          for (let j = 0; j < i; j++) {
            expect(separatedByWall(row[j], house) || separatedByWall(house, row[j])).toBe(true);
          }
        }
      }
    }
  });

  it('skips narrow slivers and empty blocks', () => {
    expect(streetLots([new Point(), new Point(36, 0), new Point(33, 3)], 4, 0, 20)).toHaveLength(0);
    expect(streetLots([], 4, 0, 20)).toHaveLength(0);
  });
});
