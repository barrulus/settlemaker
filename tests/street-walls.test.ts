import { describe, expect, it } from 'vitest';
import { Point } from '../src/types/point.js';
import { streetWalls } from '../src/settlement/street-walls.js';
import { nearestOnSegment } from '../src/generator/city-frontage.js';

function block(x: number, y: number, right: number, bottom: number) {
  return { polygon: [new Point(x, y), new Point(right, y), new Point(right, bottom), new Point(x, bottom)] };
}

function distance(walls: ReturnType<typeof streetWalls>, x: number, y: number) {
  const p = new Point(x, y);
  return Math.min(...walls.map(({ a, b }) => Point.distance(p, nearestOnSegment(p, a, b))));
}

describe('street fortifications', () => {
  it('cancels all internal sides at a T junction but preserves a concave corner', () => {
    const blocks = [block(0, 0, 20, 80), block(22.9, 0, 40, 20), block(22.9, 22.9, 40, 50)];
    const walls = streetWalls(blocks, [], []);
    expect(walls).toHaveLength(6);
    expect(distance(walls, 21.45, 21.45)).toBeGreaterThan(18);
    expect(distance(walls, 21.45, 65)).toBeLessThan(0.1);
    expect(distance(walls, 30, 51.5)).toBeCloseTo(0);
  });

  it('leaves gates on both ends of a main street and retains only its exposed flank', () => {
    const road = { a: new Point(-60, 0), b: new Point(75, 0) };
    const blocks = [block(-45, 3, 60, 23), block(-45, -23, -5, -3), block(-2.1, -23, 25, -3)];
    const walls = streetWalls(blocks, [road], []);
    expect(distance(walls, -3, 0)).toBeGreaterThan(20);
    expect(distance(walls, -46.5, 0)).toBeCloseTo(3.5);
    expect(distance(walls, 45, 0)).toBeGreaterThan(2.25);
    expect(distance(walls, 45, 0)).toBeLessThan(3);
  });

  it('joins staggered frontages beyond a bend without closing either gate', () => {
    const blocks = [block(-40, 4, 40, 24), block(-40, -25, -1, -5), block(1.9, -25, 40, -5)];
    const bend = new Point(0, 0);
    const links = [
      { a: new Point(-60, 0), b: bend },
      { a: bend, b: new Point(60, -1) },
    ];
    const walls = streetWalls(blocks, links, []);
    expect(distance(walls, 0, 0)).toBeGreaterThan(20);
    expect(distance(walls, -41.5, 0)).toBeCloseTo(3.5);
    expect(distance(walls, 41.5, -41.5 / 60)).toBeCloseTo(3.5);
    expect(walls.every(({ a, b }) => Point.distance(a, b) > 3)).toBe(true);
  });

  it('keeps separate circuits on opposite banks of a narrow channel', () => {
    const blocks = [block(0, 0, 20, 40), block(30, 0, 50, 40)];
    const water = [block(24, -20, 24.5, 60).polygon];
    const walls = streetWalls(blocks, [], water);
    expect(distance(walls, 21.5, 20)).toBeCloseTo(0);
    expect(distance(walls, 28.5, 20)).toBeCloseTo(0);
    expect(walls).toHaveLength(8);
  });

  it('keeps the wall intact when a bending road grazes its verge', () => {
    const bend = new Point(20, 0);
    const links = [
      { a: new Point(-20, -0.1), b: bend },
      { a: bend, b: new Point(60, -0.1) },
    ];
    const walls = streetWalls([block(0, 3, 40, 25)], links, []);
    expect(walls).toHaveLength(4);
    expect(distance(walls, 20, 0)).toBeGreaterThanOrEqual(2.6);
    expect(distance(walls, 20, 0)).toBeLessThan(3);
  });

  it('straightens tiny steps while retaining a continuous perimeter', () => {
    const blocks = [block(0, 0, 20, 20), block(22.9, 0.45, 43, 20)];
    const walls = streetWalls(blocks, [], []);
    expect(walls).toHaveLength(4);
    for (const { b } of walls) expect(walls.some(({ a }) => a === b)).toBe(true);
  });

  it('cuts narrow water crossings even when both wall endpoints are dry', () => {
    const water = [block(14, -10, 14.2, -0.3).polygon];
    const walls = streetWalls([block(0, 0, 35, 35)], [], water);
    expect(distance(walls, 14.1, -1.5)).toBeCloseTo(0.1);
    expect(distance(walls, 14.1, 36.5)).toBeCloseTo(0);
  });

  it('preserves the sloping edge of a wedge and opens an oblique gate', () => {
    const polygon = [new Point(0, 0), new Point(80, 0), new Point(0, 60)];
    const road = { a: new Point(5, 30), b: new Point(80, 30) };
    const walls = streetWalls([{ polygon }], [road], []);
    expect(distance(walls, 20, 45)).toBeCloseTo(1.5);
    expect(distance(walls, 42.5, 30)).toBeCloseTo(3.5 / 0.6);
  });

  it('bevels a pointed corner before it can reach the next block', () => {
    const polygon = [new Point(0, 0), new Point(50, -5), new Point(50, 5)];
    const walls = streetWalls([{ polygon }], [], []);
    expect(distance(walls, 0, 0)).toBeGreaterThan(1.45);
    expect(walls.every(({ a, b }) => Math.min(a.x, b.x) >= -2.5)).toBe(true);
  });

  it('keeps both circuits when two blocks touch at a single expanded corner', () => {
    const blocks = [block(0, 0, 20, 20), block(23, 23, 45, 45)];
    const walls = streetWalls(blocks, [], []);
    expect(walls.reduce((sum, { a, b }) => sum + Point.distance(a, b), 0)).toBeCloseTo(4 * (23 + 25));
  });

  it('dissolves a large grid deterministically, including enclosed courts', () => {
    const blocks = Array.from({ length: 140 }, (_, i) => {
      const x = (i % 14) * 30,
        y = Math.floor(i / 14) * 24;
      return block(x, y, x + 27.1, y + 21.1);
    });
    blocks.splice(50, 1);
    const walls = streetWalls(blocks, [], []);
    expect(walls).toHaveLength(4);
    expect(streetWalls(blocks, [], [])).toEqual(walls);
    expect(streetWalls([], [], [])).toEqual([]);
  });
});
