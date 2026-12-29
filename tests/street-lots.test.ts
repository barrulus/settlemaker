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

describe('shanty clusters', () => {
  const huts = (plot: Point[], seed: number, limit = Infinity, fronts?: number[]) =>
    streetLots(plot, seed, 0.08, limit, false, fronts, true);

  it('grows inwards from the available lane, even for a partial block', () => {
    const lane = [8, -1.45, 24, -1.45];
    const packed = huts(square, 13, Infinity, lane);
    expect(huts(square, 13, 5, lane)).toEqual(packed.slice(0, 40));
    expect(huts(square, 13, 5, [])).toHaveLength(0);
    expect(packed[0]).toBeGreaterThan(8);
    expect(packed[2]).toBeLessThan(24);
    expect(Math.max(packed[1], packed[3])).toBeLessThan(4);
    let interior = 0, angled = 0;
    for (let i = 0; i < packed.length; i += 8) {
      const x = (packed[i] + packed[i + 4]) / 2;
      const y = (packed[i + 1] + packed[i + 5]) / 2;
      if (Math.min(x, y, 32 - x, 32 - y) > 8) interior++;
      const dx = packed[i + 2] - packed[i], dy = packed[i + 3] - packed[i + 1];
      if (Math.min(Math.abs(dx), Math.abs(dy)) > 0.75) angled++;
    }
    expect(interior).toBeGreaterThanOrEqual(4);
    expect(angled).toBeGreaterThan(packed.length / 24);
    expect(packed.length).toBeGreaterThan(1.5 * streetLots(square, 13, 0.08, Infinity).length);
  });

  it('backs shallow lean-tos onto a full side or rear wall of their shack', () => {
    const lots = huts(square, 13);
    const distance = (a: number, b: number) => Math.hypot(lots[a] - lots[b], lots[a + 1] - lots[b + 1]);
    let joined = 0, host = 0, doubles = 0;
    for (let i = 8; i < lots.length; i += 8) {
      const depth = distance(i, i + 6), width = distance(i, i + 2);
      if (depth > 0.7 * width) {
        host = i;
        continue;
      }
      if (i === host + 16) doubles++;
      const walls = [host + 2, host + 4, host + 6];
      expect(walls.some(j => distance(i + 6, j) < 0.05
        && distance(i + 4, j === host + 6 ? host : j + 2) < 0.05)).toBe(true);
      joined++;
    }
    expect(doubles).toBeGreaterThan(0);
    expect(joined).toBeGreaterThan(lots.length / 32);
    expect(joined).toBeLessThan(lots.length / 16);
  });

  it('keeps rotated huts apart and inside clipped plots', () => {
    for (let seed = 0; seed < 20; seed++) {
      const packed = huts(clipped, seed);
      const placed: Point[][] = [];
      for (let i = 0; i < packed.length; i += 8) {
        const hut = Array.from({ length: 4 }, (_, j) => new Point(packed[i + 2 * j], packed[i + 2 * j + 1]));
        expect(side(hut[0], hut[1], hut[2])).toBeGreaterThan(0);
        expect(clipped.every((p, j) => hut.every(q => side(p, clipped[(j + 1) % clipped.length], q) > 0))).toBe(true);
        expect(placed.every(h => separatedByWall(h, hut) || separatedByWall(hut, h))).toBe(true);
        placed.push(hut);
      }
      expect(placed.length).toBeGreaterThan(0);
    }
  });
});
