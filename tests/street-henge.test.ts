import { expect, it } from 'vitest';
import { planStreetSettlement as plan, type AzgaarBurgInput } from '../src/index.js';
import { pointInPolygon } from '../src/geom/point-in-polygon.js';
import { inWater } from '../src/generator/water-index.js';
import { near } from '../src/settlement/street-basin.js';
import { wantsHenge } from '../src/settlement/street-henge.js';
import { Point } from '../src/types/point.js';
import { parseSettlementUrl } from '../src/url/params.js';

const village: AzgaarBurgInput = {
  name: 'Stoneford',
  population: 150,
  roadBearings: [30, 195, 265],
  port: false,
  walls: false,
  citadel: false,
  capital: false,
  plaza: false,
  shanty: false,
  temple: false,
};

it('keeps automatic henges occasional, repeatable and independent of temples', () => {
  const rolls = Array.from({ length: 1000 }, (_, i) => wantsHenge(i, true)).filter(Boolean);
  expect(rolls.length).toBeGreaterThan(60);
  expect(rolls.length).toBeLessThan(100);
  const auto = plan(village, { seed: 6 });
  expect(auto.henge).toBeDefined();
  expect(plan({ ...village, henge: true }, { seed: 6 }).henge).toEqual(auto.henge);
  expect(plan({ ...village, henge: false }, { seed: 6 }).henge).toBeUndefined();
  expect(plan({ ...village, engine: 'city' }, { seed: 6 }).henge).toBeUndefined();
  expect(plan({ ...village, population: 1001 }, { seed: 6 }).henge).toBeUndefined();
  expect(plan({ ...village, temple: true }, { seed: 4 }).henge).toBeUndefined();
});

it('round-trips explicit requests and suppression separately from automatic placement', async () => {
  for (const [url, requested] of [
    ['henge=1', true],
    ['henge=0', false],
    ['pop=150', undefined],
  ] as const)
    expect((await parseSettlementUrl(new URLSearchParams(url))).burg.henge).toBe(requested);
});

it.each(['temperate', 'coastal', 'desert', 'tundra', 'tropical'])(
  'reserves a dry %s clearing and faces the approach without moving homes',
  (biome) => {
    const burg = {
      ...village,
      biome,
      river: true,
      walls: true,
      temple: true,
      fishing: true,
      ...(biome === 'coastal' ? { oceanBearing: 75, port: true } : {}),
      population: biome === 'tropical' ? 4500 : 500,
    };
    const opts = { seed: 52, farmland: true };
    const before = plan({ ...burg, henge: false }, opts);
    const map = plan({ ...burg, henge: true }, opts);
    expect(map.blocks).toEqual(before.blocks);
    expect(map.landmarks).toEqual(before.landmarks);
    expect(map.links.slice(0, -1)).toEqual(before.links);
    const { centre, angle, clearance } = map.henge!;
    const path = map.links.at(-1)!;
    expect(path.pathWidth).toBe(1.4);
    expect(Point.distance(path.b, centre)).toBeCloseTo(4);
    expect(
      path.a
        .subtract(centre)
        .norm()
        .dot(new Point(-Math.sin(angle), Math.cos(angle))),
    ).toBeCloseTo(1);
    expect(inWater(centre, map.water)).toBe(false);
    const check = (a: Point, b: Point) => {
      expect(near(centre, centre, a, b, clearance)).toBe(false);
      expect(near(path.a, path.b, a, b, 0.7)).toBe(false);
    };
    for (const ring of [...map.water, ...map.crops, ...map.blocks.map((b) => b.polygon)]) {
      expect(pointInPolygon(centre, ring)).toBe(false);
      ring.forEach((a, i) => check(a, ring[(i + 1) % ring.length]));
    }
    for (const { a, b } of map.walls) check(a, b);
    for (const link of before.links) {
      const line = link.course ?? [link.a, link.b];
      for (let i = 1; i < line.length; i++)
        expect(near(centre, centre, line[i - 1], line[i], clearance)).toBe(false);
    }
  },
);

it('can lead a footpath from a lone house plot when no road was supplied', () => {
  const map = plan({ ...village, population: 10, roadBearings: [], henge: true }, { seed: 7 });
  expect(map.henge).toBeDefined();
  expect(map.links).toHaveLength(1);
  const path = map.links[0];
  expect(path.pathWidth).toBe(1.4);
  for (const { polygon } of map.blocks) {
    expect(pointInPolygon(path.a, polygon)).toBe(false);
    polygon.forEach((p, i) =>
      expect(near(path.a, path.b, p, polygon[(i + 1) % polygon.length], 0.7)).toBe(false),
    );
  }
});
