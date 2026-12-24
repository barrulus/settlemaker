import { inAnyWater, footprintTouchesWater } from '../src/village/geometry.js';
import { bankMatcher } from '../src/village/water-context.js';
import { wetRuns } from '../src/village/skeleton/water-routing.js';
import { describe, expect, it } from 'vitest';
import { Point } from '../src/types/point.js';
import { Polygon } from '../src/geom/polygon.js';
import { drySegments, overlapsWater } from '../src/generator/city-frontage.js';
import { inWater, snapshotWaterRings, waterIndex } from '../src/generator/water-index.js';

const box = (x: number, y: number, w: number, h: number) =>
  [new Point(x, y), new Point(x + w, y), new Point(x + w, y + h), new Point(x, y + h)];

function survey() {
  // The outer ring repeats its first point, the island and pond close implicitly.
  const shore = Array.from({ length: 96 }, (_, i) => new Point(i, 2 * Math.sin(i / 8)));
  return [[...shore, new Point(95, 80), new Point(0, 80), shore[0]],
    box(10, 20, 60, 40).reverse(), box(35, 30, .0001, 8)];
}

describe('indexed water queries', () => {
  it('matches the same source banks with and without the site index', () => {
    const raw = survey(), indexed = snapshotWaterRings(raw);
    for (const indices of [[], [0], [1], [0, 2]]) {
      const fullScan = bankMatcher(raw, indices);
      const accelerated = bankMatcher(indexed, indices);
      for (const ring of raw) for (const [i, a] of ring.entries()) {
        const mid = a.add(ring[(i + 1) % ring.length]).scale(.5);
        for (const p of [a, mid, mid.add(new Point(0, .000009)), mid.add(new Point(0, .000011))]) {
          expect(accelerated(p)).toBe(fullScan(p));
        }
      }
    }
    expect(bankMatcher(indexed, [1])(new Point(10, 30))).toBe(true);
    expect(bankMatcher(indexed, [0, 2])(new Point(10, 30))).toBe(false);
  });

  it('agrees with an exhaustive bank scan at vertices, along edges and through holes', () => {
    const raw = survey(), indexed = snapshotWaterRings(raw);
    expect(waterIndex(indexed)).toBeDefined();
    for (const ring of raw) for (const p of ring) {
      expect(inWater(p, indexed)).toBe(inWater(p, raw));
    }
    for (let i = 0; i < 120; i++) {
      const a = new Point(-10, i - 20), b = new Point(106, i - 20);
      const c = new Point(i - 10, -10), d = new Point(i - 10, 100);
      for (const [from, to] of [[a, b], [d, c], [a, d], [b, a], [c, c]]) {
        expect(drySegments(from, to, indexed)).toEqual(drySegments(from, to, raw));
      }
    }
  });

  it('preserves endpoint identity and detects a narrow channel even when enclosed', () => {
    const water = snapshotWaterRings(survey());
    const a = new Point(20, 33), b = new Point(60, 33);
    const dry = drySegments(a, b, water);
    expect(dry).toHaveLength(2);
    expect(dry[0][0]).toBe(a);
    expect(dry[1][1]).toBe(b);
    expect(overlapsWater(new Polygon(box(30, 27, 10, 15)), water)).toBe(true);
    expect(overlapsWater(new Polygon(box(30, 34, 10, 1)), water)).toBe(true);
    expect(overlapsWater(new Polygon(box(20, 34, 5, 5)), water)).toBe(false);
    expect(overlapsWater(new Polygon(box(20, 65, 5, 5)), water)).toBe(true);
  });

  it('preserves raw village overlaps, narrow channels and exact road crossings', () => {
    const raw = [...survey(), box(98, 0, 0.001, 80)];
    const indexed = snapshotWaterRings(raw);
    expect(inAnyWater(new Point(20, 35), indexed)).toBe(true);
    expect(footprintTouchesWater(new Point(99, 10), box(97, 8, 4, 4), indexed)).toBe(true);
    for (let i = -10; i < 110; i++) {
      const p = new Point(i, 35);
      expect(inAnyWater(p, indexed)).toBe(inAnyWater(p, raw));
      const road = [new Point(-5, i), new Point(110, 80 - i)];
      expect(wetRuns(road, indexed)).toEqual(wetRuns(road, raw));
      const corners = box(i - 1, 32, 2, 6);
      expect(footprintTouchesWater(p, corners, indexed)).toBe(footprintTouchesWater(p, corners, raw));
    }
  });

  it('keeps mutable callers independent from each immutable model snapshot', () => {
    const raw = survey(), first = snapshotWaterRings(raw), p = new Point(20, 35);
    expect(waterIndex(raw)).toBeUndefined();
    expect(inWater(p, raw)).toBe(false);
    for (const vertex of raw[1]) vertex.x += 15;
    expect(inWater(p, raw)).toBe(true);
    expect(inWater(p, first)).toBe(false);
    expect(inWater(p, snapshotWaterRings(raw))).toBe(true);
    expect(() => first[1][0].x++).toThrow();
  });
});
