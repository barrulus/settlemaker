import polygonClipping from 'polygon-clipping';
import { describe, expect, it } from 'vitest';
import { Point } from '../src/types/point.js';
import { pointInPolygon } from '../src/geom/point-in-polygon.js';
import { clipWater, prepareWaterBoundary, waterBoundarySegments, waterFillPolygons } from '../src/village/water-boundary.js';

const box = (x: number, y: number, right: number, bottom: number) =>
  [new Point(x, y), new Point(right, y), new Point(right, bottom), new Point(x, bottom)];
const area = (ring: Point[]) => ring.slice(1).reduce((sum, p, i) => sum + ring[i].x * p.y - ring[i].y * p.x, 0) / 2;

// Reduced from the three nearly coincident banks at Millerfield, burg 517.
// Preserve full precision: this reproduces a sweep that fails to close.
function millerfield(): Point[][] {
  return [
    [[18.208825188457695, 11.494190970691562], [48.384025188457656, -60.48620902930844], [169.08482518845767, -329.54840902930846]],
    [[-54.60151830674198, -80.75317687428937], [21.20178208621971, 3.480036208565899],
      [20.985119748533293, 4.980140128125868], [1934.617616908366, 307.90193353099016]],
    [[19.963082987354305, 7.309556632967276], [21.20178208621971, 3.480036208565899], [21.009042070477356, 4.81450927000595]],
  ].map(r => r.map(([x, y]) => new Point(x, y)));
}

// Reduced from Rohanne's Fen, burg 2084. This join needs the reflected
// sweep and exercises restoring both exterior and hole winding.
function rohannesFen(): Point[][] {
  return [
    [[-65.01259723520161, 94.03168075168423], [-29.533197235201442, 49.318980751684194], [6.182002764798426, 5.077680751684284]],
    [[-1.6700293005196807, 14.804186727049354], [1.7112617685087559, 10.62667466089434], [6.182002764798426, 5.077680751684284]],
  ].map(r => r.map(([x, y]) => new Point(x, y)));
}

describe('dissolving measured water', () => {
  it('dissolves survey tile seams at a T-junction but preserves a narrow strip of dry land', () => {
    const y = 643.7375999997805;
    const tiles = [box(0, 0, 5, y), box(5 + 2e-10, 0, 10, y), box(0, 643.7375999999177, 10, 700)];
    const separate = box(10.001, 0, 20, 700);
    for (const water of [[...tiles, separate], [separate, tiles[2], tiles[1], tiles[0]]]) {
      const original = JSON.stringify(water);
      prepareWaterBoundary(water, Infinity);
      expect(waterFillPolygons(water)).toHaveLength(2);
      expect(waterBoundarySegments(water)).toHaveLength(8);
      expect(JSON.stringify(water)).toBe(original);
    }
  });

  it('matches a rounded survey endpoint to a full-precision cut without straightening other banks', () => {
    const top = box(0, -200, 100, -98.06841773447046);
    top[3].y = -98.06842;
    const bottom = box(0, -98.06841773445163, 100, 0);
    bottom.push(bottom[0].clone());
    const lake = box(200, -200, 300, -98.06841773447046);
    lake[3].y = -98.06842;
    const water = [top, bottom, lake];
    prepareWaterBoundary(water, Infinity);
    expect(waterFillPolygons(water)).toHaveLength(2);
    expect(waterBoundarySegments(water)).toHaveLength(8);
    expect(waterBoundarySegments(water).some(([a, b]) =>
      a.x === 300 && a.y === lake[2].y && b.x === 200 && b.y === lake[3].y)).toBe(true);
  });

  it.each([
    { name: 'Millerfield', banks: millerfield, joinedArea: 70742.09582157069 },
    { name: "Rohanne's Fen", banks: rohannesFen, joinedArea: 13.634121909995429 },
  ])('recovers $name without changing input, filling an island or exposing a false bank', ({ banks: source, joinedArea }) => {
    const water = [...source(), box(200, 200, 240, 210), box(200, 210, 210, 230),
      box(230, 210, 240, 230), box(200, 230, 240, 240), box(219, 230, 220, 3000)];
    const original = JSON.stringify(water);
    prepareWaterBoundary(water, 3000);
    const union = waterFillPolygons(water)!;
    expect(union).toHaveLength(2);
    const joined = union.find(p => p.length === 1)!;
    expect(area(joined[0])).toBeCloseTo(joinedArea, 7);
    const [outer, hole] = union.find(p => p.length === 2)!;
    expect(area(outer)).toBe(4360);
    expect(area(hole)).toBe(-400);
    expect(pointInPolygon(new Point(220, 220), hole)).toBe(true);
    for (const ring of union.flat()) expect(ring[0]).toEqual(ring.at(-1));
    const banks = waterBoundarySegments(water);
    expect(banks.some(([a, b]) => a.y === 3000 && b.y === 3000)).toBe(false);
    expect(banks.some(([a, b]) => a.y === 240 && b.y === 240 && Math.min(a.x, b.x) < 219.5
      && Math.max(a.x, b.x) > 219.5)).toBe(false);
    prepareWaterBoundary(water, 3000);
    expect(waterFillPolygons(water)).toEqual(union);
    expect(JSON.stringify(water)).toBe(original);
  });

  it('keeps dry-ground components after clipping a recovered join', () => {
    const polygons: polygonClipping.MultiPolygon =
      [box(-3000, -3000, 3000, 3000), ...millerfield()].map(r => [r.map(p => [p.x, p.y])]);
    const dry = clipWater('difference', polygons);
    expect(dry).toHaveLength(1);
    expect(dry[0]).toHaveLength(2);
    expect(area(dry[0][1].map(([x, y]) => new Point(x, y)))).toBeCloseTo(-70742.09582157069, 7);
  });

  it('still rejects failed trial excavations and invalid input', () => {
    expect(() => prepareWaterBoundary(millerfield(), Infinity, 'trial')).toThrow(/water-context-invalid/);
    expect(() => prepareWaterBoundary([[]], Infinity)).toThrow(/water-context-invalid/);
  });

  it('honours changed river geometry and radius even under the same inferred coast', () => {
    const key = [box(0, 0, 10, 10)];
    const water = [key[0], box(2, 8, 3, 20)];
    const normal: polygonClipping.MultiPolygon = water.map(r => [r.map(p => [p.x, p.y])]);
    prepareWaterBoundary(water, 20, 'survey', key);
    expect(waterFillPolygons(water)).toEqual(polygonClipping.union(normal[0], normal[1])
      .map(poly => poly.map(r => r.map(([x, y]) => new Point(x, y)))));
    const copied = water.map(r => r.map(p => p.clone()));
    prepareWaterBoundary(copied, 30, 'survey', key);
    expect(waterBoundarySegments(copied).some(([a, b]) => a.y === 20 && b.y === 20)).toBe(true);
    for (const p of copied[1]) p.x += 5;
    prepareWaterBoundary(copied, 30, 'survey', key);
    expect(pointInPolygon(new Point(7.5, 15), waterFillPolygons(copied)![0][0])).toBe(true);
    expect(pointInPolygon(new Point(2.5, 15), waterFillPolygons(copied)![0][0])).toBe(false);
  });
});
