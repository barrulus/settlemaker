import { describe, expect, it } from 'vitest';
import { boundsOfPoints, createBoundsIndex, overlapsBounds } from '../src/geom/bounds.js';
import { SeededRandom } from '../src/utils/random.js';

describe('ordered bounds queries', () => {
  it('matches a full scan including shared corners, repeated extents and elongated roads', () => {
    const random = new SeededRandom(197);
    const point = () => ({ x: random.int(-60, 60), y: random.int(-60, 60) });
    const entries = Array.from({ length: 2400 }, (_, i) => {
      const a = i % 3 ? point() : { x: 0, y: 0 };
      const b = i % 5 ? a : { x: a.x, y: 200 };
      return { value: { i }, bounds: boundsOfPoints([a, b], i % 4) };
    });
    const original = entries.slice();
    const index = createBoundsIndex(entries);
    expect(entries).toEqual(original);
    const queries = [
      boundsOfPoints([]),
      boundsOfPoints([{ x: 0, y: 0 }]),
      boundsOfPoints([{ x: 0, y: 0 }], Infinity),
      ...Array.from({ length: 250 }, (_, i) => boundsOfPoints([point()], i % 12)),
    ];
    for (const bounds of queries) {
      const wanted = original.filter((entry) => overlapsBounds(entry.bounds, bounds));
      const actual = index.query(bounds);
      expect(actual).toHaveLength(wanted.length);
      expect(actual.every((value, i) => value === wanted[i].value)).toBe(true);
    }
  });

  it('handles empty input and one distant outlier among coincident points', () => {
    const near = boundsOfPoints([{ x: 0, y: 0 }]);
    const far = boundsOfPoints([{ x: 1e8, y: -1e8 }]);
    expect(createBoundsIndex([]).query(near)).toEqual([]);
    const values = Array.from({ length: 16384 }, (_, i) => i);
    const entries = values.map((value) => ({ value, bounds: near }));
    entries.splice(1001, 0, { value: -1, bounds: far });
    const index = createBoundsIndex(entries);
    expect(index.query(far)).toEqual([-1]);
    expect(index.query(near)).toEqual(values);
  });
});
