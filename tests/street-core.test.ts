import { describe, expect, it } from 'vitest';
import { Point } from '../src/types/point.js';
import { assembleCore } from '../src/settlement/street-core.js';
import type { Block } from '../src/settlement/street-plan.js';

function block(coords: number[][], n: number, seed = 5): Block {
  return {
    polygon: coords.map(([x, y]) => new Point(x, y)),
    seed,
    openness: 0,
    fortified: true,
    kind: 'homes',
    lots: new Float32Array(n * 8).fill(NaN),
  };
}

function houses(b: Block) {
  assembleCore(b);
  return Array.from({ length: b.lots.length / 8 }, (_, i) =>
    [0, 2, 4, 6].map((j) => new Point(b.lots[8 * i + j], b.lots[8 * i + j + 1])),
  );
}

describe('historic core assemblies', () => {
  it('joins rows on a common pitch and faces all four streets', () => {
    const b = block(
      [
        [0, 0],
        [30.1, 0],
        [30.1, 18.1],
        [0, 18.1],
      ],
      10,
    );
    const row = houses(b);
    expect(row).toHaveLength(10);
    expect(row.filter(([p, q]) => p.y < 0.1 && q.y < 0.1)).toHaveLength(2);
    expect(row.filter(([p, q]) => p.y > 18 && q.y > 18)).toHaveLength(2);
    expect(row.filter(([p, q]) => p.x < 0.1 && q.x < 0.1)).toHaveLength(3);
    expect(row.filter(([p, q]) => p.x > 30 && q.x > 30)).toHaveLength(3);
    for (const [a, b, c] of row) {
      expect(Point.distance(a, b)).toBeCloseTo(6);
      expect(Point.distance(b, c)).toBeCloseTo(9);
    }
  });

  it('turns four L wings around the court and leaves an open entrance', () => {
    const b = block(
      [
        [0, 0],
        [20, 0],
        [20, 20],
        [0, 20],
      ],
      4,
      3,
    );
    const wings = houses(b);
    expect(b.courtWings).toBe(4);
    // Local lower right of each L is the empty quadrant.
    for (const [inside] of wings) expect(Point.distance(inside, new Point(10, 10))).toBeLessThan(0.81);
    expect(Point.distance(wings[2][0], wings[3][0])).toBeCloseTo(1.6);
  });

  it('keeps rigid houses disjoint and inside a tapered block at different angles', () => {
    const side = (a: Point, b: Point, p: Point) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    const separate = (a: Point[], b: Point[]) =>
      a.some((p, i) => b.every((q) => side(p, a[(i + 1) % 4], q) < 0.001));
    for (let seed = 1; seed <= 20; seed++) {
      const c = Math.cos(seed),
        s = Math.sin(seed);
      const b = block(
        [
          [0, 0],
          [36, 1],
          [42, 17],
          [38, 23],
          [1, 21],
        ].map(([x, y]) => [x * c - y * s, x * s + y * c]),
        10,
        seed,
      );
      const row = houses(b);
      for (const [i, house] of row.entries()) {
        const [a, b1, c] = house;
        expect(b1.subtract(a).dot(c.subtract(b1))).toBeCloseTo(0, 3);
        expect(side(a, b1, c)).toBeGreaterThan(20);
        for (const [j, p] of b.polygon.entries())
          expect(house.every((q) => side(p, b.polygon[(j + 1) % b.polygon.length], q) >= -0.001)).toBe(true);
        for (let j = 0; j < i; j++) expect(separate(row[j], house) || separate(house, row[j])).toBe(true);
      }
    }
  });

  it('retains the existing lots if the whole row cannot fit or the block is outside the wall', () => {
    const b = block(
      [
        [0, 0],
        [20, 0],
        [20, 3],
        [0, 3],
      ],
      4,
    );
    const original = b.lots.slice();
    assembleCore(b);
    expect(b.lots).toEqual(original);
    b.fortified = false;
    b.polygon[2].y = b.polygon[3].y = 20;
    assembleCore(b);
    expect(b.lots).toEqual(original);
  });
});
